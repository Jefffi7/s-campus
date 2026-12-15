import { z } from "zod";
import * as att from "../attendance.ts";
import { AppError, asSystem, asUser, audit, type Actor, type Q } from "../db.ts";
import { csv, id, route, text } from "../router.ts";
import { sessionCode } from "../secret.ts";
import { campusNow } from "../time.ts";

const ENTRY = `t.id, t.subject, t.day_of_week, t.classroom_id, t.teacher_id, t.class_group_id, to_char(t.start_time,'HH24:MI') as start_time, to_char(t.end_time,'HH24:MI') as end_time,
  c.name as room, b.name as building, c.floor, g.name as class_group, p.name as teacher`;
const ENTRY_FROM = `timetables t join classrooms c on c.id = t.classroom_id join buildings b on b.id = c.building_id join class_groups g on g.id = t.class_group_id
  join teachers te on te.id = t.teacher_id join people p on p.id = te.user_id`;
const COUNTS = `count(r.*)::int as total, count(*) filter (where r.attendance_status = 'present')::int as present,
  count(*) filter (where r.attendance_status = 'late')::int as late, count(*) filter (where r.attendance_status = 'absent')::int as absent`;
// An absence is only final once its session closes.
const FINAL = "(a.status = 'closed' or r.verification_status <> 'not_marked')";

route("GET", "/timetable", {}, ({ db }) => db((q) => q(`select ${ENTRY} from ${ENTRY_FROM} order by t.day_of_week, t.start_time, g.name`)));

async function studentToday(q: Q) {
  const now = campusNow(await att.getSettings(q));
  const classes = await q(`select ${ENTRY}, a.id as session_id, a.status as session_status, a.late_after, a.closes_at, r.code, r.attendance_status, r.verification_status, r.marked_at,
      (select x.status from attendance_corrections x where x.session_id = a.id and x.student_id = my_student_id() order by x.created_at desc limit 1) as request_status
    from ${ENTRY_FROM} left join attendance_sessions a on a.timetable_id = t.id and a.session_date = $2::date
    left join attendance_records r on r.session_id = a.id and r.student_id = my_student_id() and ${FINAL}
    where t.day_of_week = $1 and t.class_group_id = my_group_id() order by t.start_time`, [now.scheduleDow, now.date]);
  return { now, classes };
}
route("GET", "/student/overview", { roles: ["student"] }, async ({ db }) => {
  await att.sweepExpired();
  return db(async (q) => {
    const base = `from attendance_records r join attendance_sessions a on a.id = r.session_id join timetables t on t.id = a.timetable_id where r.student_id = my_student_id() and ${FINAL}`;
    const [overall] = await q(`select ${COUNTS} ${base}`);
    const subjects = await q(`select t.subject, ${COUNTS} ${base} group by 1 order by 1`);
    const months = await q(`select to_char(a.session_date,'YYYY-MM') as month, ${COUNTS} ${base} group by 1 order by 1`);
    const records = await q(`select r.id, r.code, r.session_id, r.attendance_status, r.verification_status, r.marked_at, a.session_date::text as date, t.subject, to_char(t.start_time,'HH24:MI') as start_time,
        c.name as room, p.name as teacher, (select x.status from attendance_corrections x where x.session_id = a.id and x.student_id = r.student_id order by x.created_at desc limit 1) as correction
      from attendance_records r join attendance_sessions a on a.id = r.session_id join timetables t on t.id = a.timetable_id join classrooms c on c.id = t.classroom_id
      join teachers te on te.id = t.teacher_id join people p on p.id = te.user_id where r.student_id = my_student_id() and ${FINAL} order by a.session_date desc, t.start_time desc`);
    return { ...(await studentToday(q)), overall, subjects, months, records };
  });
});

const step = { roles: ["student" as const], limit: [40, 600] as [number, number] };
const location = z.object({
  session_id: id, latitude: z.number().min(-90).max(90).optional(), longitude: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).optional(), simulate: z.enum(["inside", "outside"]).optional(),
});
route("POST", "/attendance/location", { ...step, body: location }, ({ user, body }) => att.verifyLocation(user.id, body));
route("POST", "/attendance/code", { roles: ["student"], limit: [12, 600], body: z.object({ session_id: id, code: text(4, 12) }) }, ({ user, body }) => att.verifyCode(user.id, body.session_id, body.code));
route("POST", "/attendance/identity", { ...step, body: z.object({ session_id: id, simulate: z.enum(["match", "fail"]).optional(), provider_token: z.string().max(4000).optional() }) },
  ({ user, body }) => att.verifyIdentityAndMark(user.id, body));
route("POST", "/attendance/manual", { ...step, body: z.object({ session_id: id, reason: text(5, 400) }) }, ({ user, body }) => att.requestManual(user.id, body.session_id, body.reason));

route("POST", "/attendance/correction", { ...step, body: z.object({ session_id: id, requested_status: z.enum(["present", "late"]), reason: text(10, 400) }) }, ({ body, db }) =>
  db(async (q) => {
    const [r] = await q("select r.attendance_status, a.status from attendance_records r join attendance_sessions a on a.id = r.session_id where a.id = $1 and r.student_id = my_student_id()", [body.session_id]);
    if (!r) throw new AppError(404, "No attendance record was found for that class.");
    if (r.status === "open") throw new AppError(409, "This class is still open. Mark your attendance instead.");
    if (r.attendance_status === body.requested_status) throw new AppError(409, "Your record already has that status.");
    // The partial unique index allows one pending request per class.
    await q("insert into attendance_corrections (session_id, student_id, kind, requested_status, reason) values ($1, my_student_id(), 'correction', $2, $3)", [body.session_id, body.requested_status, body.reason])
      .catch((e: any) => { throw e.code === "23505" ? new AppError(409, "You already have a request waiting for this class.") : e; });
  }));

const staff = { roles: ["teacher" as const, "admin" as const] };
route("GET", "/teacher/overview", { roles: ["teacher"] }, async ({ db }) => {
  await att.sweepExpired();
  return db(async (q) => {
    const now = campusNow(await att.getSettings(q));
    const classes = await q(`select ${ENTRY}, a.id as session_id, a.status as session_status, a.late_after, a.closes_at,
        (select count(*)::int from attendance_records x where x.session_id = a.id and x.attendance_status <> 'absent') as marked, (select count(*)::int from students s where s.class_group_id = t.class_group_id) as enrolled
      from ${ENTRY_FROM} left join attendance_sessions a on a.timetable_id = t.id and a.session_date = $2::date
      where t.day_of_week = $1 and t.teacher_id = my_teacher_id() order by t.start_time`, [now.scheduleDow, now.date]);
    const groups = await q(`select g.id, g.name, t.subject, (select count(*)::int from students s where s.class_group_id = g.id) as enrolled, ${COUNTS}
      from timetables t join class_groups g on g.id = t.class_group_id left join attendance_sessions a on a.timetable_id = t.id left join attendance_records r on r.session_id = a.id and ${FINAL}
      where t.teacher_id = my_teacher_id() group by g.id, g.name, t.subject order by g.name, t.subject`);
    const rooms = await q("select classroom_id as id from teacher_classrooms where teacher_id = my_teacher_id()");
    const at_risk = await q(`select s.id, u.name, s.student_number, g.name as class_group, t.subject, ${COUNTS}
      from attendance_records r join attendance_sessions a on a.id = r.session_id join timetables t on t.id = a.timetable_id join students s on s.id = r.student_id
      join users u on u.id = s.user_id join class_groups g on g.id = s.class_group_id where t.teacher_id = my_teacher_id() and ${FINAL}
      group by s.id, u.name, s.student_number, g.name, t.subject
      having count(*) >= 4 and 100.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*) < (select threshold_pct from settings)
      order by 1.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*), u.name`);
    return { now, classes, groups, assigned_rooms: rooms.map((r) => r.id as string), at_risk };
  });
});

const CORRECTIONS = `select x.*, u.name as student, s.student_number, t.subject, a.session_date::text as date, to_char(t.start_time,'HH24:MI') as start_time, r.attendance_status as current_status, d.name as decided_by_name,
  (select v.passed from verification_attempts v where v.session_id = x.session_id and v.student_id = x.student_id and v.step = 'location' order by v.created_at desc limit 1) as location_passed
  from attendance_corrections x join students s on s.id = x.student_id join users u on u.id = s.user_id join attendance_sessions a on a.id = x.session_id join timetables t on t.id = a.timetable_id
  left join attendance_records r on r.session_id = x.session_id and r.student_id = x.student_id left join people d on d.id = x.decided_by`;
route("GET", "/corrections", staff, ({ db }) => db((q) => q(`${CORRECTIONS} order by (x.status = 'pending') desc, x.created_at desc limit 100`)));
route("POST", "/corrections/:id/decide", { ...staff, body: z.object({ approve: z.boolean(), note: text(0, 300).default("") }) }, async ({ user, params, body, db }) => {
  if (!body.approve && body.note.length < 3) throw new AppError(400, "Give the student a short reason.");
  return db((q) => att.decideCorrection(q, user, params.id, body.approve, body.note));
});

route("POST", "/sessions", { roles: ["teacher"], body: z.object({ timetable_id: id }) }, ({ user, body, db }) => db(async (q) => ({ id: await att.openSession(q, user, body.timetable_id) })));
route("GET", "/sessions", staff, async ({ db }) => {
  await att.sweepExpired();
  return db((q) => q(`select a.id, a.status, a.session_date::text as date, a.closes_at, t.subject, g.name as class_group, c.name as room, p.name as teacher, to_char(t.start_time,'HH24:MI') as start_time, ${COUNTS}
    from attendance_sessions a join ${ENTRY_FROM.replace("timetables t join", "timetables t on t.id = a.timetable_id join")}
    left join attendance_records r on r.session_id = a.id group by a.id, t.id, g.name, c.name, p.name order by a.session_date desc, t.start_time desc limit 200`));
});

const roster = (q: Q, sessionId: string) => q(`select s.id as student_id, u.name, s.student_number, r.code, r.marked_at, r.distance_m, coalesce(r.verification_status::text, 'not_marked') as verification_status,
    case when r.id is null or (a.status = 'open' and r.verification_status = 'not_marked') then 'unmarked' else r.attendance_status::text end as status
  from attendance_sessions a join timetables t on t.id = a.timetable_id join students s on s.class_group_id = t.class_group_id join users u on u.id = s.user_id
  left join attendance_records r on r.session_id = a.id and r.student_id = s.id where a.id = $1 and (u.active or r.id is not null) order by s.student_number`, [sessionId]);
async function sessionInfo(q: Q, sessionId: string) {
  const [s] = await q(`select a.id, a.status, a.session_date::text as date, a.opened_at, a.late_after, a.closes_at, t.subject, t.id as timetable_id, g.name as class_group, c.name as room, b.name as building, p.name as teacher,
    to_char(t.start_time,'HH24:MI') as start_time, to_char(t.end_time,'HH24:MI') as end_time
    from attendance_sessions a join ${ENTRY_FROM.replace("timetables t join", "timetables t on t.id = a.timetable_id join")} where a.id = $1`, [sessionId]);
  if (!s) throw new AppError(404, "Session not found.");
  return s;
}
route("GET", "/sessions/:id", staff, async ({ params, db }) => {
  await att.sweepExpired();
  return db(async (q) => {
    const session = await sessionInfo(q, params.id);
    const failures = await q(`select v.id, v.step, v.reason, v.simulated, v.created_at, u.name from verification_attempts v join students s on s.id = v.student_id join users u on u.id = s.user_id
      where v.session_id = $1 and not v.passed order by v.created_at desc limit 50`, [params.id]);
    const corrections = await q(`${CORRECTIONS} where x.session_id = $1 and x.status = 'pending' order by x.created_at`, [params.id]);
    return { session, roster: await roster(q, params.id), failures, corrections, code: session.status === "open" ? sessionCode(params.id) : null };
  });
});
route("POST", "/sessions/:id/close", staff, ({ user, params, db }) =>
  db(async (q) => {
    const s = await sessionInfo(q, params.id);
    if (s.status === "closed") throw new AppError(409, "This session is already closed.");
    await att.closeSessions(q, [params.id]);
    await audit(q, user.id, "attendance.session_closed", "attendance_session", params.id, { subject: s.subject });
  }));
route("POST", "/sessions/:id/records", { ...staff, body: z.object({ student_id: id, status: z.enum(["present", "late", "absent"]), reason: text(3, 300) }) }, ({ user, params, body, db }) =>
  db((q) => att.setRecord(q, user, params.id, body.student_id, body.status, body.reason)));

route("GET", "/sessions/:id/export", staff, ({ params, db }) =>
  db(async (q) => {
    const s = await sessionInfo(q, params.id);
    const rows = await roster(q, params.id);
    return csv(`attendance-${s.class_group}-${s.subject}-${s.date}.csv`, [["Student number", "Name", "Status", "Verification", "Marked at", "Record ID"],
      ...rows.map((r) => [r.student_number, r.name, r.status, r.verification_status === "simulated" ? "simulated (demo)" : r.verification_status, r.marked_at ? new Date(r.marked_at).toISOString() : "", r.code])]);
  }));
route("GET", "/reports/attendance", staff, ({ db }) =>
  db(async (q) => {
    const rows = await q(`select s.student_number, u.name, g.name as class_group, t.subject, ${COUNTS} from attendance_records r join attendance_sessions a on a.id = r.session_id join timetables t on t.id = a.timetable_id
      join students s on s.id = r.student_id join users u on u.id = s.user_id join class_groups g on g.id = s.class_group_id where ${FINAL} group by 1,2,3,4 order by 3,4,1`);
    return csv("attendance-summary.csv", [["Student number", "Name", "Class", "Subject", "Classes held", "Present", "Late", "Absent", "Attendance %"],
      ...rows.map((r) => [r.student_number, r.name, r.class_group, r.subject, r.total, r.present, r.late, r.absent, Math.round((1000 * (r.present + r.late)) / r.total) / 10])]);
  }));
