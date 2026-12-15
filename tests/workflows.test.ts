import assert from "node:assert/strict";
import { test } from "node:test";
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-test-secret-test-secret";
const { asSystem, asUser } = await import("../src/server/db.ts");
const att = await import("../src/server/attendance.ts");
const res = await import("../src/server/resources.ts");
const { campusNow } = await import("../src/server/time.ts");

type A = { id: string; role: "student" | "teacher" | "admin" };
const find = (email: string) => asSystem(async (q) => (await q<A>("select id, role from users where email like $1", [email + "%"]))[0]);
const admin = await find("margaret"), teacher = await find("elena"), other = await find("tomas"), student = await find("arjun"), outsider = await find("oliver");
const line = async (room: string, item: string) => asSystem(async (q) => (await q("select i.* from classroom_inventory i join classrooms c on c.id = classroom_id join resources r on r.id = resource_id where c.name = $1 and r.name = $2", [room, item]))[0]);
const fails = (p: Promise<unknown>, want: RegExp) => assert.rejects(p, (e: Error) => want.test(e.message) || assert.fail(e.message));

test("row-level security limits what each role can read", async () => {
  const count = (a: A, t: string) => asUser(a, async (q) => (await q(`select count(*)::int n from ${t}`))[0].n);
  assert.equal(await count(student, "users"), 1);
  assert.equal(await count(student, "students"), 1);
  assert.equal(await count(teacher, "students"), 12);
  assert.equal(await count(admin, "students"), 36);
  assert.equal(await count(student, "audit_logs"), 0);
  const mine = await count(student, "attendance_records");
  assert.ok(mine > 50 && mine < 300, String(mine));
  for (const t of ["user_credentials", "login_sessions"]) await fails(count(admin, t), /permission denied/);
});
test("students cannot write attendance, stock or their own role", async () => {
  await fails(asUser(student, (q) => q("insert into attendance_records (session_id, student_id, attendance_status, verification_status) select session_id, student_id, 'present','verified' from attendance_records limit 1")), /row-level security/);
  await asUser(student, (q) => q("update classroom_inventory set working_quantity = 999"));
  assert.equal((await line("Classroom 101", "Chair")).working_quantity, 25);
  await asUser(student, (q) => q("update users set role = 'admin'"));
  assert.equal((await find("arjun")).role, "student");
  await fails(asUser(admin, (q) => q("delete from audit_logs")), /permission denied/);
});
test("biometric references are visible to the student only", async () => {
  await asUser(student, (q) => q("insert into biometric_references select my_student_id(), 'simulated', 'demo-1'"));
  const n = (a: A) => asUser(a, async (q) => (await q("select * from biometric_references")).length);
  assert.deepEqual([await n(student), await n(teacher), await n(admin)], [1, 0, 0]);
});

test("the seeded week has no double bookings and a class for the demo accounts each day", async () => {
  const clash = await asSystem((q) => q("select 1 from timetables a join timetables b on a.id < b.id and a.day_of_week = b.day_of_week and a.start_time = b.start_time and (a.teacher_id = b.teacher_id or a.classroom_id = b.classroom_id or a.class_group_id = b.class_group_id)"));
  assert.equal(clash.length, 0);
  const days = await asUser(teacher, (q) => q("select distinct day_of_week from timetables where teacher_id = my_teacher_id() and class_group_id = (select id from class_groups where name = 'BCA-S5')"));
  assert.equal(days.length, 6);
});

test("attendance: full demo flow, every guard, and no duplicates", async () => {
  const dow = campusNow({ timezone: (await asSystem(att.getSettings)).timezone, demo_mode: true }).scheduleDow;
  const [cls] = await asUser(teacher, (q) => q("select t.id from timetables t join class_groups g on g.id = class_group_id where day_of_week = $1 and teacher_id = my_teacher_id() and g.name = 'BCA-S5'", [dow]));
  await fails(asUser(other, (q) => att.openSession(q, other, cls.id)), /not on your timetable/);
  await fails(asUser(admin, (q) => att.openSession(q, admin, cls.id)), /not on your timetable/);
  const session_id = await asUser(teacher, (q) => att.openSession(q, teacher, cls.id));
  await fails(att.verifyLocation(outsider.id, { session_id, simulate: "inside" }), /not on your timetable/);
  await fails(att.verifyIdentityAndMark(student.id, { session_id, simulate: "match" }), /consent/);
  await asUser(student, (q) => q("update students set consent_status = 'given' where user_id = uid()"));
  await fails(att.verifyIdentityAndMark(student.id, { session_id, simulate: "match" }), /location first/);
  assert.equal((await att.verifyLocation(student.id, { session_id, simulate: "outside" })).passed, false);
  await fails(att.verifyIdentityAndMark(student.id, { session_id, simulate: "match" }), /location first/);
  assert.equal((await att.verifyLocation(student.id, { session_id, simulate: "inside" })).passed, true);
  assert.equal((await att.verifyIdentityAndMark(student.id, { session_id, simulate: "fail" })).passed, false);
  const done = await att.verifyIdentityAndMark(student.id, { session_id, simulate: "match" });
  assert.ok(done.passed && done.simulated && /^ATT-\d{6}$/.test(done.record.code) && done.record.attendance_status === "present");
  await fails(att.verifyLocation(student.id, { session_id, simulate: "inside" }), /already recorded/);

  // Closing marks everyone else absent, and leaves the student who marked alone.
  await asSystem((q) => att.closeSessions(q, [session_id]));
  const tally = await asUser(teacher, (q) => q("select attendance_status s, count(*)::int n from attendance_records where session_id = $1 group by 1 order by 1", [session_id]));
  assert.deepEqual(tally, [{ s: "present", n: 1 }, { s: "absent", n: 11 }]);

  // Corrections need the class's own teacher and leave a trail.
  const [mate] = await asUser(teacher, (q) => q("select student_id from attendance_records where session_id = $1 and attendance_status = 'absent' limit 1", [session_id]));
  await fails(asUser(other, (q) => att.setRecord(q, other, session_id, mate.student_id, "present", "no")), /not in this class/);
  await asUser(teacher, (q) => att.setRecord(q, teacher, session_id, mate.student_id, "late", "Arrived after the bus delay"));
  const [log] = await asUser(admin, (q) => q("select details from audit_logs where action = 'attendance.corrected'"));
  assert.equal(log.details.from, "absent");
  assert.equal(log.details.to, "late");
});

test("live mode checks distance, accuracy and class hours, and never accepts a simulation", async () => {
  await asSystem((q) => q("update settings set demo_mode = false"));
  const s = await asSystem(att.getSettings);
  const [cls] = await asSystem((q) => q("select t.id, day_of_week, start_time::text s from timetables t where teacher_id = (select id from teachers where user_id = $1) and day_of_week = $2 limit 1", [teacher.id, campusNow(s).dow === 7 ? 1 : campusNow(s).dow]));
  const { campusInstant, dowOf, addMin } = await import("../src/server/time.ts");
  let date = campusNow(s).date;
  while (dowOf(date) !== cls.day_of_week) date = new Date(Date.parse(date) + 864e5).toISOString().slice(0, 10);
  await fails(asUser(teacher, (q) => att.openSession(q, teacher, cls.id, addMin(campusInstant(date, cls.s, s.timezone), -30))), /can be opened from/);
  await asSystem((q) => q("delete from attendance_sessions where session_date >= current_date - 1"));
  const id = await asUser(teacher, (q) => att.openSession(q, teacher, cls.id, addMin(campusInstant(date, cls.s, s.timezone), 2)));
  await asSystem((q) => q("update attendance_sessions set closes_at = now() + interval '20 min', late_after = now() - interval '1 min' where id = $1", [id]));
  const group = await asSystem(async (q) => (await q("select u.id from attendance_sessions a join timetables t on t.id = timetable_id join students s on s.class_group_id = t.class_group_id join users u on u.id = s.user_id where a.id = $1 limit 1", [id]))[0]);
  await fails(att.verifyLocation(group.id, { session_id: id, simulate: "inside" }), /did not send a location/);
  assert.equal((await att.verifyLocation(group.id, { session_id: id, latitude: s.latitude + 0.01, longitude: s.longitude, accuracy: 10 })).passed, false);
  assert.equal((await att.verifyLocation(group.id, { session_id: id, latitude: s.latitude, longitude: s.longitude, accuracy: 900 })).passed, false);
  assert.equal((await att.verifyLocation(group.id, { session_id: id, latitude: s.latitude + 0.001, longitude: s.longitude, accuracy: 10 })).passed, true);
  await asSystem((q) => q("update students set consent_status = 'given' where user_id = $1", [group.id]));
  await fails(att.verifyIdentityAndMark(group.id, { session_id: id, simulate: "match" }), /No face verification provider/);
  await att.requestManual(group.id, id, "Camera is broken");
  await fails(att.requestManual(group.id, id, "Camera is broken"), /already has a request/);
  const [c] = await asUser(teacher, (q) => q("select id, requested_status from attendance_corrections where kind = 'manual_verification' and status = 'pending'"));
  assert.equal(c.requested_status, "late");
  await asUser(teacher, (q) => att.decideCorrection(q, teacher, c.id, true, ""));
  await asSystem((q) => q("update settings set demo_mode = true"));
});

test("exchange: recommends 102 to 101 and updates both rooms", async () => {
  const recs = await asUser(admin, res.recommendations);
  const r = recs.find((x) => x.classroom.name === "Classroom 101")!;
  assert.deepEqual(r.moves.map((m) => [m.source.name, m.quantity]), [["Classroom 102", 5]]);
  const benches = recs.find((x) => x.classroom.name === "Classroom M-301")!;
  assert.deepEqual([benches.covered, benches.moves.length], [10, 2]);
  await fails(asUser(teacher, (q) => res.createTransfer(q, teacher, r.moves[0])), /row-level security/);
  await asUser(admin, (q) => res.createTransfer(q, admin, r.moves[0]));
  assert.equal((await line("Classroom 101", "Chair")).working_quantity, 30);
  assert.equal((await line("Classroom 102", "Chair")).working_quantity, 33);
  await fails(asUser(admin, (q) => res.createTransfer(q, admin, r.moves[0])), /no longer has 5/);
  assert.equal((await line("Classroom 101", "Chair")).working_quantity, 30);
});
test("reservations hold stock until decided", async () => {
  const src = await line("Classroom 204", "Chair"), dst = await line("Classroom 101", "Chair");
  const move = { source_id: src.classroom_id, destination_id: dst.classroom_id, resource_id: src.resource_id, quantity: 4 };
  const t = await asUser(admin, (q) => res.createTransfer(q, admin, move, { reserve: true }));
  assert.equal((await line("Classroom 204", "Chair")).reserved_quantity, 4);
  await fails(asUser(admin, (q) => res.createTransfer(q, admin, { ...move, quantity: 1 })), /to spare/);
  await asUser(admin, (q) => res.decideTransfer(q, admin, t.id, false));
  assert.equal((await line("Classroom 204", "Chair")).reserved_quantity, 0);
});
test("a request is filled as far as stock allows, and the rest is reported", async () => {
  const [r] = await asUser(admin, (q) => q("select id from resource_requests where status = 'pending'"));
  assert.deepEqual(await asUser(admin, (q) => res.decideRequest(q, admin, r.id, true, "")), { status: "partially_fulfilled", moved: 2 });
  assert.equal((await line("Forensics Laboratory", "Computer")).working_quantity, 11);
  assert.equal((await line("Computer Laboratory", "Computer")).working_quantity, 30);
});
test("maintenance: confirming removes from working stock, repairing returns it", async () => {
  const [r] = await asUser(admin, (q) => q("select m.id from maintenance_reports m join classrooms c on c.id = classroom_id where c.name = 'Classroom 204'"));
  const state = async () => { const l = await line("Classroom 204", "Chair"); return [l.working_quantity, l.damaged_quantity, l.maintenance_quantity]; };
  const go = (p: object) => asUser(admin, (q) => res.updateReport(q, admin, r.id, p));
  await go({ confirm: true, status: "under_review" });
  assert.deepEqual(await state(), [33, 1, 0]);
  await fails(go({ status: "assigned" }), /assigned to/);
  await go({ status: "assigned", assigned_to: "Carpentry" });
  await go({ status: "in_progress" });
  assert.deepEqual(await state(), [33, 0, 1]);
  await fails(go({ status: "resolved" }), /outcome/);
  await go({ status: "resolved", outcome: "repaired" });
  assert.deepEqual(await state(), [34, 0, 0]);
});

test("on a public site, demo accounts never see real people", async () => {
  const [g] = await asSystem((q) => q("select id from class_groups order by name limit 1"));
  const { createUser } = await import("../src/server/routes/account.ts");
  const real = await asSystem((q) => createUser(q, { name: "Real Person", email: "real@person.example", role: "student", class_group_id: g.id, active: true, hash: "x" }));
  await asSystem((q) => q("insert into audit_logs (user_id, action, entity_type, details) values ($1, 'test.real', 'user', '{}')", [real.id]));
  const seen = (a: A & { is_demo?: boolean }) => asUser(a, async (q) => Promise.all([
    q("select 1 from users where id = $1", [real.id]), q("select 1 from students where user_id = $1", [real.id]),
    q("select 1 from people where id = $1", [real.id]), q("select 1 from audit_logs where user_id = $1", [real.id]),
  ]).then((x) => x.map((y) => y.length)));
  process.env.VERCEL = "1";
  try {
    assert.deepEqual(await seen({ ...admin, is_demo: true }), [0, 0, 0, 0]);
    assert.deepEqual(await seen({ ...admin, is_demo: false }), [1, 1, 1, 1]);
  } finally { delete process.env.VERCEL; }
  assert.deepEqual(await seen({ ...admin, is_demo: true }), [1, 1, 1, 1]);
});
