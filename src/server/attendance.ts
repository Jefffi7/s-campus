import { AppError, asSystem, audit, type Actor, type Q } from "./db.ts";
import { getVerifier } from "./identity.ts";
import { checkSessionCode } from "./secret.ts";
import { addMin, campusInstant, campusNow } from "./time.ts";

export type Settings = {
  college_name: string; latitude: number; longitude: number; radius_m: number; max_accuracy_m: number; timezone: string;
  open_early_min: number; late_after_min: number; window_min: number; threshold_pct: number; require_session_code: boolean; demo_mode: boolean;
};
export const getSettings = async (q: Q) => (await q<Settings>("select * from settings"))[0];
const VALID_MIN = 5;

export function haversine(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

export async function closeSessions(q: Q, ids: string[]) {
  if (!ids.length) return;
  await q("update attendance_sessions set status = 'closed' where id = any($1::uuid[])", [ids]);
  await q(`insert into attendance_records (session_id, student_id, attendance_status, verification_status)
    select a.id, s.id, 'absent', 'not_marked' from attendance_sessions a join timetables t on t.id = a.timetable_id
    join students s on s.class_group_id = t.class_group_id join users u on u.id = s.user_id and u.active
    where a.id = any($1::uuid[]) on conflict (session_id, student_id) do nothing`, [ids]);
}
let lastSweep = 0;
/** Closes sessions whose window has ended and records the students who never marked as absent. */
export async function sweepExpired(force = false) {
  if (!force && Date.now() - lastSweep < 5000) return;
  lastSweep = Date.now();
  await asSystem(async (q) => {
    const rows = await q("select id from attendance_sessions where status = 'open' and closes_at < now() for update");
    await closeSessions(q, rows.map((r) => r.id));
  });
}

/** Only the teacher who takes the class can open it, which the database also enforces. */
export async function openSession(q: Q, actor: Actor, timetableId: string, now = new Date()) {
  const s = await getSettings(q);
  const [t] = await q(`select t.*, start_time::text as start_s, end_time::text as end_s from timetables t where id = $1 and teacher_id = my_teacher_id()`, [timetableId]);
  if (!t) throw new AppError(404, "That class is not on your timetable.");
  const at = campusNow(s, now);
  if (t.day_of_week !== at.scheduleDow) throw new AppError(409, "That class is not scheduled for today.");
  const start = campusInstant(at.date, t.start_s, s.timezone);
  const end = campusInstant(at.date, t.end_s, s.timezone);
  const inHours = now >= addMin(start, -s.open_early_min) && now < end;
  if (!inHours && !s.demo_mode)
    throw new AppError(409, `Attendance can be opened from ${s.open_early_min} minutes before class until it ends (${t.start_s.slice(0, 5)} to ${t.end_s.slice(0, 5)}).`);
  const basis = inHours && now < start ? start : now;
  const late = addMin(basis, s.late_after_min);
  const closes = addMin(basis, s.window_min);
  const [existing] = await q("select id, status from attendance_sessions where timetable_id = $1 and session_date = $2::date", [t.id, at.date]);
  if (existing?.status === "open") return existing.id as string;
  const [row] = existing
    ? await q("update attendance_sessions set status = 'open', late_after = $2, closes_at = $3, opened_by = $4 where id = $1 returning id", [existing.id, late, closes, actor.id])
    : await q("insert into attendance_sessions (timetable_id, session_date, late_after, closes_at, opened_by) values ($1,$2::date,$3,$4,$5) returning id", [t.id, at.date, late, closes, actor.id]);
  await audit(q, actor.id, existing ? "attendance.session_reopened" : "attendance.session_opened", "attendance_session", row.id, { subject: t.subject, outside_hours: !inHours });
  return row.id as string;
}

type Student = { id: string; user_id: string; class_group_id: string; consent_status: string };
/** Every rule a student must satisfy before any verification step runs. */
async function eligible(q: Q, userId: string, sessionId: string) {
  const [student] = await q<Student>("select * from students where user_id = $1", [userId]);
  if (!student) throw new AppError(403, "This account has no student record.");
  const [session] = await q(`select a.*, t.class_group_id, t.subject, r.name as room, b.name as building, p.name as teacher
    from attendance_sessions a join timetables t on t.id = a.timetable_id join classrooms r on r.id = t.classroom_id join buildings b on b.id = r.building_id
    join teachers te on te.id = t.teacher_id join users p on p.id = te.user_id where a.id = $1`, [sessionId]);
  if (!session || session.class_group_id !== student.class_group_id) throw new AppError(404, "That class is not on your timetable.");
  const [record] = await q("select verification_status from attendance_records where session_id = $1 and student_id = $2", [sessionId, student.id]);
  if (record && record.verification_status !== "not_marked") throw new AppError(409, "Your attendance is already recorded for this class.", "ALREADY_MARKED");
  if (session.status !== "open" || new Date(session.closes_at) < new Date())
    throw new AppError(409, "Attendance for this class is closed. You can request a correction from your history.", "CLOSED");
  return { student, session };
}
const attempt = (q: Q, sessionId: string, studentId: string, step: string, passed: boolean, simulated: boolean, reason: string, distance: number | null = null) =>
  q("insert into verification_attempts (session_id, student_id, step, passed, simulated, reason, distance_m) values ($1,$2,$3,$4,$5,$6,$7)", [sessionId, studentId, step, passed, simulated, reason, distance]);
/** The most recent attempt decides: a later failure cancels an earlier pass. */
async function lastPass(q: Q, sessionId: string, studentId: string, step: string) {
  const [a] = await q(`select * from verification_attempts where session_id = $1 and student_id = $2 and step = $3
    and created_at > now() - make_interval(mins => $4::int) order by created_at desc limit 1`, [sessionId, studentId, step, VALID_MIN]);
  return a?.passed ? a : undefined;
}

export type LocationInput = { session_id: string; latitude?: number; longitude?: number; accuracy?: number; simulate?: "inside" | "outside" };
export const verifyLocation = (userId: string, input: LocationInput) =>
  asSystem(async (q) => {
    const s = await getSettings(q);
    const { student } = await eligible(q, userId, input.session_id);
    let distance: number, passed: boolean, reason: string;
    if (s.demo_mode) {
      if (!input.simulate) throw new AppError(400, "Demo mode uses simulated locations.");
      passed = input.simulate === "inside";
      distance = passed ? Math.round(s.radius_m * 0.25) : s.radius_m + 850;
      reason = passed ? "Simulated position inside the campus boundary." : `Simulated position ${distance} m from campus. The boundary is ${s.radius_m} m.`;
    } else {
      if (input.latitude == null || input.longitude == null || input.accuracy == null) throw new AppError(400, "Your device did not send a location.");
      distance = haversine(input.latitude, input.longitude, s.latitude, s.longitude);
      const accurate = input.accuracy <= s.max_accuracy_m;
      passed = accurate && distance <= s.radius_m;
      reason = passed ? "Inside the campus boundary."
        : !accurate ? `Your location is only accurate to ${Math.round(input.accuracy)} m. The limit is ${s.max_accuracy_m} m. Move near a window, turn on Wi-Fi and try again.`
        : `You are about ${distance} m from campus. The boundary is ${s.radius_m} m.`;
    }
    await attempt(q, input.session_id, student.id, "location", passed, s.demo_mode, reason, distance);
    return { passed, reason, distance_m: distance, radius_m: s.radius_m, simulated: s.demo_mode };
  });

export const verifyCode = (userId: string, sessionId: string, code: string) =>
  asSystem(async (q) => {
    const { student } = await eligible(q, userId, sessionId);
    const passed = checkSessionCode(sessionId, code);
    const reason = passed ? "Room code accepted." : "That code is wrong or has expired. Use the one on the teacher's screen now.";
    await attempt(q, sessionId, student.id, "code", passed, false, reason);
    return { passed, reason };
  });

export const verifyIdentityAndMark = (userId: string, input: { session_id: string; simulate?: "match" | "fail"; provider_token?: string }) =>
  asSystem(async (q) => {
    const s = await getSettings(q);
    const { student, session } = await eligible(q, userId, input.session_id);
    if (student.consent_status !== "given") throw new AppError(403, "Face verification needs your consent. You can ask for manual verification instead.", "CONSENT");
    const location = await lastPass(q, session.id, student.id, "location");
    if (!location) throw new AppError(409, "Verify your location first. A location check is valid for five minutes.", "LOCATION");
    if (s.require_session_code && !(await lastPass(q, session.id, student.id, "code"))) throw new AppError(409, "Enter the room code first.", "CODE");
    const verifier = getVerifier(s.demo_mode);
    if (!verifier) throw new AppError(409, "No face verification provider is connected. Ask for manual verification instead.", "NO_PROVIDER");
    const result = await verifier.verify({ studentId: student.id, simulate: input.simulate, providerToken: input.provider_token });
    await attempt(q, session.id, student.id, "identity", result.passed, verifier.simulated, result.reason);
    if (!result.passed) return { passed: false as const, reason: result.reason, simulated: verifier.simulated };
    const status = new Date() > new Date(session.late_after) ? "late" : "present";
    const [record] = await q(`insert into attendance_records (session_id, student_id, attendance_status, verification_status, distance_m, marked_at)
      values ($1,$2,$3,$4,$5,now()) on conflict (session_id, student_id) do update
      set attendance_status = excluded.attendance_status, verification_status = excluded.verification_status, distance_m = excluded.distance_m, marked_at = excluded.marked_at
      where attendance_records.verification_status = 'not_marked' returning code, attendance_status, marked_at`,
      [session.id, student.id, status, verifier.simulated ? "simulated" : "verified", location.distance_m]);
    if (!record) throw new AppError(409, "Your attendance is already recorded for this class.", "ALREADY_MARKED");
    return { passed: true as const, reason: result.reason, simulated: verifier.simulated, record: { ...record, subject: session.subject, room: session.room, building: session.building, teacher: session.teacher } };
  });

export const requestManual = (userId: string, sessionId: string, reason: string) =>
  asSystem(async (q) => {
    const { student, session } = await eligible(q, userId, sessionId);
    const status = new Date() > new Date(session.late_after) ? "late" : "present";
    const rows = await q(`insert into attendance_corrections (session_id, student_id, kind, requested_status, reason) values ($1,$2,'manual_verification',$3,$4)
      on conflict do nothing returning id`, [sessionId, student.id, status, reason]);
    if (!rows.length) throw new AppError(409, "Your teacher already has a request from you for this class.");
    return { ok: true };
  });

export async function setRecord(q: Q, actor: Actor, sessionId: string, studentId: string, status: string, reason: string, action = "attendance.corrected") {
  const [ok] = await q(`select u.name, t.subject from attendance_sessions a join timetables t on t.id = a.timetable_id join students s on s.class_group_id = t.class_group_id
    join users u on u.id = s.user_id where a.id = $1 and s.id = $2 and ($3::text = 'admin' or teaches_session(a.id))`, [sessionId, studentId, actor.role]);
  if (!ok) throw new AppError(404, "That student is not in this class.");
  const [before] = await q("select attendance_status, verification_status from attendance_records where session_id = $1 and student_id = $2", [sessionId, studentId]);
  const [row] = await q(`insert into attendance_records (session_id, student_id, attendance_status, verification_status, marked_at) values ($1,$2,$3,'manual',now())
    on conflict (session_id, student_id) do update set attendance_status = excluded.attendance_status, verification_status = 'manual', marked_at = coalesce(attendance_records.marked_at, now())
    returning id, code`, [sessionId, studentId, status]);
  await audit(q, actor.id, action, "attendance_record", row.id, { code: row.code, student: ok.name, subject: ok.subject, from: before?.attendance_status ?? "not marked", to: status, reason });
  return row;
}

export async function decideCorrection(q: Q, actor: Actor, id: string, approve: boolean, note: string) {
  const [c] = await q("select * from attendance_corrections where id = $1 for update", [id]);
  if (!c) throw new AppError(404, "Request not found.");
  if (c.status !== "pending") throw new AppError(409, "This request has already been decided.");
  await q("update attendance_corrections set status = $2, decided_by = $3, decision_note = $4, decided_at = now() where id = $1", [id, approve ? "approved" : "rejected", actor.id, note || null]);
  if (approve) await setRecord(q, actor, c.session_id, c.student_id, c.requested_status, note || c.reason, c.kind === "correction" ? "attendance.correction_approved" : "attendance.manual_verification_approved");
  else await audit(q, actor.id, "attendance.request_rejected", "attendance_correction", id, { reason: note });
  return { ok: true };
}
