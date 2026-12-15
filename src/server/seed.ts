import type { Q } from "./db.ts";
import { hashPassword } from "./password.ts";
import { addMin, campusInstant, campusNow, dowOf } from "./time.ts";

async function bulk(q: Q, table: string, cols: Record<string, string>, rows: object[], returning = "id") {
  const names = Object.keys(cols);
  return q(
    `insert into ${table} (${names.join(",")}) select ${names.map((n) => `${n}::${cols[n]}`).join(",")}
     from jsonb_to_recordset($1::jsonb) as r(${names.map((n) => `${n} text`).join(",")}) returning ${returning}`,
    [JSON.stringify(rows)],
  );
}
/** Small deterministic generator, so every demo starts from the same data. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RESOURCES: [string, string, string][] = [
  ["Chair", "Furniture", "chair"], ["Desk", "Furniture", "desk"], ["Bench", "Furniture", "bench"],
  ["Teacher's table", "Furniture", "table"], ["Workbench", "Furniture", "workbench"], ["Bookshelf", "Furniture", "bookshelf"],
  ["Whiteboard", "Teaching", "whiteboard"], ["Blackboard", "Teaching", "blackboard"], ["Projector", "Electronics", "projector"],
  ["Computer", "Electronics", "computer"], ["Speaker", "Electronics", "speaker"], ["Microscope", "Lab equipment", "microscope"],
  ["Ceiling fan", "Electrical", "fan"], ["Light", "Electrical", "light"],
];

// [required, working, damaged, under maintenance]
type Stock = Record<string, [number, number, number?, number?]>;
const room = (n: number, over: Stock = {}): Stock => ({
  Desk: [n, n], Chair: [n, n], "Teacher's table": [1, 1], Whiteboard: [1, 1], Projector: [1, 1], "Ceiling fan": [4, 4], Light: [6, 6], ...over,
});
type Room = { b: string; name: string; floor: number; cap: number; kind?: string; dept: string; stock: Stock; off?: string };
const ROOMS: Room[] = [
  { b: "A", name: "Classroom 101", floor: 1, cap: 30, dept: "Computer Science", stock: room(30, { Chair: [30, 25] }) },
  { b: "A", name: "Classroom 102", floor: 1, cap: 30, dept: "Computer Science", stock: room(30, { Chair: [30, 38] }) },
  { b: "A", name: "Classroom 103", floor: 1, cap: 30, dept: "Computer Science", stock: room(30) },
  { b: "A", name: "Classroom 104", floor: 1, cap: 36, dept: "Computer Science", stock: room(36, { Desk: [36, 32] }) },
  { b: "A", name: "Classroom 105", floor: 1, cap: 30, dept: "Computer Science", stock: room(30, { Projector: [1, 0, 1] }) },
  { b: "A", name: "Classroom 201", floor: 2, cap: 24, dept: "Computer Applications", stock: room(24) },
  { b: "A", name: "Classroom 202", floor: 2, cap: 30, dept: "Computer Applications", stock: room(30, { "Ceiling fan": [4, 6] }) },
  { b: "A", name: "Classroom 203", floor: 2, cap: 30, dept: "Computer Applications", stock: room(30) },
  { b: "A", name: "Classroom 204", floor: 2, cap: 30, dept: "Computer Science", stock: room(30, { Chair: [30, 34], Bench: [15, 15] }) },
  { b: "A", name: "Classroom 301", floor: 3, cap: 32, dept: "Management Studies", stock: room(32, { Blackboard: [1, 1] }) },
  { b: "A", name: "Classroom 302", floor: 3, cap: 24, dept: "Computer Applications", stock: room(24, { Desk: [24, 30], Bench: [8, 15] }) },
  { b: "A", name: "Classroom 303", floor: 3, cap: 30, dept: "Management Studies", stock: room(30) },
  { b: "A", name: "Classroom 401", floor: 4, cap: 30, dept: "Management Studies", off: "Closed for rewiring", stock: { Projector: [0, 1], Whiteboard: [0, 1] } },
  { b: "A", name: "Classroom 402", floor: 4, cap: 24, dept: "Management Studies", stock: room(24) },
  { b: "M", name: "Forensics Laboratory", floor: 1, cap: 24, kind: "laboratory", dept: "Cyber Forensics", stock: { Workbench: [8, 8], Chair: [24, 24], Computer: [12, 9], Microscope: [8, 8], Whiteboard: [1, 1], "Teacher's table": [1, 1], "Ceiling fan": [4, 4], Light: [8, 8] } },
  { b: "M", name: "Classroom M-102", floor: 1, cap: 24, dept: "Cyber Forensics", stock: room(24) },
  { b: "M", name: "Computer Laboratory", floor: 2, cap: 30, kind: "computer_lab", dept: "Computer Science", stock: { Desk: [30, 30], Chair: [30, 30], Computer: [30, 32, 0, 2], Projector: [1, 1], Whiteboard: [1, 1], "Teacher's table": [1, 1], "Ceiling fan": [4, 4], Light: [8, 8] } },
  { b: "M", name: "Classroom M-202", floor: 2, cap: 20, dept: "Computer Science", stock: room(20, { Bench: [5, 10] }) },
  { b: "M", name: "Classroom M-301", floor: 3, cap: 40, dept: "Computer Science", stock: { Bench: [20, 10], "Teacher's table": [1, 1], Blackboard: [1, 1], Projector: [1, 1], "Ceiling fan": [4, 4], Light: [6, 6] } },
  { b: "M", name: "Classroom M-302", floor: 3, cap: 24, dept: "Computer Science", stock: room(24) },
  { b: "P", name: "Central Library", floor: 1, cap: 80, kind: "library", dept: "Library", stock: { Bookshelf: [14, 14], Desk: [20, 20], Chair: [40, 40], Computer: [6, 6], Light: [12, 12], "Ceiling fan": [6, 6] } },
  { b: "P", name: "Seminar Hall", floor: 2, cap: 120, kind: "seminar_hall", dept: "Events", stock: { Chair: [100, 100], "Teacher's table": [1, 1], Projector: [1, 1], Speaker: [4, 4], Whiteboard: [1, 1], Light: [12, 12], "Ceiling fan": [8, 6] } },
  { b: "P", name: "Student Commons", floor: 3, cap: 60, kind: "facility", dept: "Shared", stock: { Desk: [12, 12], Chair: [40, 40], Light: [8, 8], "Ceiling fan": [6, 6] } },
];

const TEACHERS: [string, string][] = [
  ["Elena Marchetti", "Computer Applications"], ["Samuel Okoro", "Computer Science"], ["Priya Raman", "Management Studies"],
  ["Jonas Feldt", "Cyber Forensics"], ["Mei-Ling Zhao", "Computer Science"], ["Tomás Herrera", "Cyber Forensics"],
];
// Programmes and most subjects follow the names on jbasc.ac.in. People, rooms and stock are invented.
// [group, department, [subject, teacher index, room override]]
const GROUPS: [string, string, string, [string, number, string?][]][] = [
  ["BCA-S5", "Computer Applications", "Classroom 204", [["Operating Systems", 0], ["Linux Administration", 0, "Computer Laboratory"], ["C Programming", 1], ["Machine Learning", 2], ["Data Science", 3]]],
  ["CS-S5", "Computer Science", "Classroom 105", [["Data Structures", 4], ["Database Management Systems", 4, "Classroom M-301"], ["Data Analytics", 2], ["Computer Networks", 1, "Computer Laboratory"], ["Web Technologies", 3]]],
  ["CF-S5", "Cyber Forensics", "Classroom 302", [["Ethical Hacking", 5], ["Cryptography", 5, "Classroom 203"], ["Cyber Law", 2], ["Digital Forensics", 3, "Forensics Laboratory"], ["Network Security", 1, "Computer Laboratory"]]],
];
const SLOTS = [["09:00", "10:00"], ["10:10", "11:10"], ["11:30", "12:30"], ["14:00", "15:00"]];
const STUDENTS = [
  "Arjun Mehta", "Sofia Lindgren", "Daniel Osei", "Hana Takahashi", "Lucas Moreau", "Amara Nwosu", "Noah Bennett", "Leila Haddad", "Ivan Petrov", "Grace Kimani", "Mateo Vargas", "Anya Sharma",
  "Oliver Grant", "Zara Siddiqui", "Emil Novak", "Chloe Laurent", "Kofi Mensah", "Yuna Park", "Rafael Costa", "Ingrid Solberg", "Dev Patel", "Maya Cohen", "Omar Farouk", "Lucia Romano",
  "Ethan Walker", "Nadia Rahman", "Felix Braun", "Thandi Dlamini", "Kenji Mori", "Isla Murray", "Pablo Ortega", "Sana Iqbal", "Viktor Hansen", "Ada Eze", "Ravi Nair", "Clara Jensen",
];
const email = (name: string) => name.normalize("NFD").replace(/[^a-zA-Z ]/g, "").toLowerCase().replace(/ +/g, ".") + "@college.example";

/** The real administrator from the environment. Runs at every start, so it can also be added to a running demo later. */
export async function ensureAdmin(q: Q) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return false;
  const [u] = await q("insert into users (name, email, role) values ('Administrator', $1, 'admin') on conflict do nothing returning id", [ADMIN_EMAIL.trim().toLowerCase()]);
  if (u) await q("insert into user_credentials values ($1,$2)", [u.id, await hashPassword(ADMIN_PASSWORD)]);
  return true;
}

export async function seedBase(q: Q, demo: boolean) {
  const timezone = "Asia/Kolkata";
  // Arackappady junction, from OpenStreetMap. The college itself is not mapped there, so an admin sets the exact point.
  await q("insert into settings (college_name, latitude, longitude, radius_m, timezone, demo_mode) values ($1, 10.0601, 76.4596, 300, $2, $3)", [
    demo ? "Jai Bharath Arts and Science College" : "My College", timezone, demo,
  ]);
  await bulk(q, "resources", { name: "text", category: "text", model: "text" }, RESOURCES.map(([name, category, model]) => ({ name, category, model })));
  if (!(await ensureAdmin(q)) && !demo) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD when SEED_DEMO is false, otherwise nobody can sign in.");
  return timezone;
}

export async function seed(q: Q) {
  const demo = process.env.SEED_DEMO !== "false";
  const timezone = await seedBase(q, demo);
  if (!demo) return;
  const rand = rng(20);

  // People. Demo accounts have no password: they open only through the demo buttons, and only in demo mode.
  const [admin] = await q("insert into users (name, email, role, department, is_demo) values ('Margaret Ellison', 'margaret.ellison@college.example', 'admin', 'Administration', true) returning id");
  const addUsers = (rows: { name: string; role: string; department: string }[]) =>
    bulk(q, "users", { name: "text", email: "text", role: "user_role", department: "text", is_demo: "boolean" }, rows.map((r) => ({ ...r, email: email(r.name), is_demo: true })), "id, name") as Promise<{ id: string; name: string }[]>;
  const tUsers = await addUsers(TEACHERS.map(([name, department]) => ({ name, role: "teacher", department })));
  const tUser = (i: number) => tUsers.find((u) => u.name === TEACHERS[i][0])!.id;
  const tRows = await bulk(q, "teachers", { user_id: "uuid", department: "text" }, TEACHERS.map(([, department], i) => ({ user_id: tUser(i), department })), "id, user_id");
  const teacher = (i: number) => tRows.find((t) => t.user_id === tUser(i)).id as string;
  const groups = await bulk(q, "class_groups", { name: "text", department: "text", semester: "int" }, GROUPS.map(([name, department]) => ({ name, department, semester: 5 })), "id, name");
  const group = (name: string) => groups.find((g) => g.name === name).id as string;
  const sUsers = await addUsers(STUDENTS.map((name, i) => ({ name, role: "student", department: GROUPS[Math.floor(i / 12)][1] })));
  const students = (await bulk(q, "students", { user_id: "uuid", student_number: "text", class_group_id: "uuid" },
    STUDENTS.map((name, i) => {
      const g = GROUPS[Math.floor(i / 12)][0];
      return { user_id: sUsers.find((u) => u.name === name)!.id, student_number: `JB-${g.split("-")[0]}-${String((i % 12) + 1).padStart(3, "0")}`, class_group_id: group(g) };
    }), "id, student_number, class_group_id, user_id")) as { id: string; student_number: string; class_group_id: string; user_id: string }[];

  // Campus
  const buildings = await bulk(q, "buildings", { name: "text", code: "text", description: "text", number_of_floors: "int", pos_x: "real", pos_z: "real", width: "real", depth: "real" }, [
    { name: "Academic Block", code: "A", description: "Four floors of lecture classrooms behind blue glass corners.", number_of_floors: 4, pos_x: -10, pos_z: -9, width: 17, depth: 8 },
    { name: "Main Block", code: "M", description: "The columned entrance, with laboratories and teaching rooms.", number_of_floors: 3, pos_x: 9, pos_z: 9, width: 14, depth: 8 },
    { name: "Palm Court Block", code: "P", description: "Library, seminar hall and student space beside the paved court.", number_of_floors: 3, pos_x: 11, pos_z: -9, width: 14, depth: 8 },
  ], "id, code");
  const rooms = await bulk(q, "classrooms", { building_id: "uuid", name: "text", kind: "room_kind", floor: "int", capacity: "int", department: "text", available: "boolean", unavailable_reason: "text" },
    ROOMS.map((r) => ({ building_id: buildings.find((b) => b.code === r.b).id, name: r.name, kind: r.kind ?? "classroom", floor: r.floor, capacity: r.cap, department: r.dept, available: !r.off, unavailable_reason: r.off ?? null })), "id, name");
  const roomId = (name: string) => rooms.find((r) => r.name === name).id as string;
  const resources = await q("select id, name from resources");
  const res = (name: string) => resources.find((r) => r.name === name).id as string;
  await bulk(q, "classroom_inventory", { classroom_id: "uuid", resource_id: "uuid", required_quantity: "int", working_quantity: "int", damaged_quantity: "int", maintenance_quantity: "int" },
    ROOMS.flatMap((r) => Object.entries(r.stock).map(([name, [req, ok, bad = 0, fix = 0]]) => ({
      classroom_id: roomId(r.name), resource_id: res(name), required_quantity: req, working_quantity: ok, damaged_quantity: bad, maintenance_quantity: fix,
    }))));

  // Timetable: four classes a day per group, never double-booking a teacher or a room.
  const slots: { classroom_id: string; teacher_id: string; class_group_id: string; subject: string; day_of_week: number; start_time: string; end_time: string }[] = [];
  const assigned = new Set<string>();
  for (let day = 1; day <= 6; day++)
    SLOTS.forEach(([start_time, end_time], s) => {
      if (day === 6 && s > 1) return;
      const busy = new Set<string>();
      GROUPS.forEach(([name, , home, subjects], g) => {
        const today = slots.filter((t) => t.day_of_week === day && t.class_group_id === group(name)).map((t) => t.subject);
        const first = g === 0 && s === 0 ? day % 2 : (day + s * 2 + g) % subjects.length;
        const pick = subjects.map((_, i) => subjects[(first + i) % subjects.length])
          .find(([subject, t, r]) => !today.includes(subject) && !busy.has("t" + t) && !busy.has(r ?? home));
        if (!pick) return;
        const [subject, t, r = home] = pick;
        busy.add("t" + t).add(r);
        assigned.add(`${t}|${r}`);
        slots.push({ classroom_id: roomId(r), teacher_id: teacher(t), class_group_id: group(name), subject, day_of_week: day, start_time, end_time });
      });
    });
  const tt = await bulk(q, "timetables", { classroom_id: "uuid", teacher_id: "uuid", class_group_id: "uuid", subject: "text", day_of_week: "int", start_time: "time", end_time: "time" }, slots, "id, class_group_id, day_of_week, start_time::text as start_time");
  await bulk(q, "teacher_classrooms", { teacher_id: "uuid", classroom_id: "uuid" }, [...assigned, "0|Classroom 101"].map((a) => ({ teacher_id: teacher(+a.split("|")[0]), classroom_id: roomId(a.split("|")[1]) })), "teacher_id");

  // Eight weeks of past attendance
  const today = campusNow({ timezone, demo_mode: true }).date;
  const past: { timetable_id: string; session_date: string; status: string; opened_at: string; late_after: string; closes_at: string; group: string }[] = [];
  for (let back = 56; back >= 1; back--) {
    const date = new Date(Date.parse(today + "T00:00:00Z") - back * 864e5).toISOString().slice(0, 10);
    for (const t of tt.filter((x) => x.day_of_week === dowOf(date))) {
      const start = campusInstant(date, t.start_time, timezone);
      past.push({ timetable_id: t.id, session_date: date, status: "closed", opened_at: start.toISOString(), late_after: addMin(start, 10).toISOString(), closes_at: addMin(start, 30).toISOString(), group: t.class_group_id });
    }
  }
  const sessions = await bulk(q, "attendance_sessions", { timetable_id: "uuid", session_date: "date", status: "text", opened_at: "timestamptz", late_after: "timestamptz", closes_at: "timestamptz" }, past, "id, timetable_id, session_date::text as session_date");
  const sid = new Map(sessions.map((s) => [s.timetable_id + s.session_date, s.id as string]));
  const rate = new Map(students.map((s, i) => [s.id, s.student_number === "JB-BCA-001" ? 0.87 : i % 9 === 4 ? 0.66 : 0.8 + rand() * 0.18]));
  const records: object[] = [];
  for (const p of past)
    for (const s of students.filter((x) => x.class_group_id === p.group)) {
      const came = rand() < rate.get(s.id)!;
      const late = came && rand() < 0.09;
      records.push({
        session_id: sid.get(p.timetable_id + p.session_date), student_id: s.id,
        attendance_status: !came ? "absent" : late ? "late" : "present",
        verification_status: !came ? "not_marked" : rand() < 0.04 ? "manual" : "simulated",
        distance_m: came ? Math.round(20 + rand() * 180) : null,
        marked_at: came ? addMin(new Date(p.opened_at), late ? 11 + rand() * 17 : 1 + rand() * 8).toISOString() : null,
      });
    }
  for (let i = 0; i < records.length; i += 1500)
    await bulk(q, "attendance_records", { session_id: "uuid", student_id: "uuid", attendance_status: "attendance_status", verification_status: "verification_status", distance_m: "int", marked_at: "timestamptz" }, records.slice(i, i + 1500), "null");

  // A correction waiting for the first teacher
  const demoStudent = students.find((s) => s.student_number === "JB-BCA-001")!;
  await q(`insert into attendance_corrections (session_id, student_id, kind, requested_status, reason)
    select r.session_id, r.student_id, 'correction', 'present', 'I was in class. My phone ran out of battery before I could mark attendance.'
    from attendance_records r join attendance_sessions a on a.id = r.session_id join timetables t on t.id = a.timetable_id
    where r.student_id = $1 and t.teacher_id = $2 and r.attendance_status = 'absent' order by a.session_date desc limit 1`, [demoStudent.id, teacher(0)]);

  // Maintenance
  const report = (where: string, what: string, by: string, text: string, status: string, confirmed: boolean, days: number, extra: { qty?: number; to?: string; outcome?: string; note?: string } = {}) =>
    q(`insert into maintenance_reports (classroom_id, resource_id, reported_by, description, status, confirmed, quantity, assigned_to, outcome, resolution_note, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now() - make_interval(days => $11::int), now() - make_interval(days => ($11::int / 2)))`,
      [roomId(where), res(what), by, text, status, confirmed, extra.qty ?? 1, extra.to ?? null, extra.outcome ?? null, extra.note ?? null, days]);
  await report("Classroom 103", "Light", tUser(4), "Light above the back row flickers constantly.", "resolved", false, 18, { to: "Electrical team", outcome: "repaired", note: "Replaced the driver." });
  await report("Classroom 105", "Projector", tUser(4), "Projector shows a pink tint and shuts down after ten minutes.", "assigned", true, 5, { to: "AV support" });
  await report("Computer Laboratory", "Computer", tUser(1), "Two machines will not boot. Both stop at a disk error.", "in_progress", true, 4, { qty: 2, to: "IT services" });
  await report("Classroom 203", "Ceiling fan", tUser(5), "Fan nearest the door makes a grinding noise on high speed.", "under_review", false, 2);
  await report("Classroom 204", "Chair", demoStudent.user_id, "Back leg of a chair in the third row is cracked. It tips when you lean back.", "reported", false, 1);

  // Requests and past transfers
  await q("insert into resource_requests (requested_by, classroom_id, resource_id, quantity, priority, reason, created_at) values ($1,$2,$3,3,'high','Three lab groups share machines during the disk imaging practical.', now() - interval '1 day')", [tUser(3), roomId("Forensics Laboratory"), res("Computer")]);
  for (const [from, to, what, n, status, days] of [
    ["Classroom 303", "Classroom 201", "Chair", 4, "completed", 21], ["Central Library", "Student Commons", "Desk", 2, "completed", 12], ["Classroom 301", "Classroom M-302", "Blackboard", 1, "rejected", 9],
  ] as const)
    await q("insert into resource_transfers (source_classroom, destination_classroom, resource_id, quantity, requested_by, approved_by, status, created_at, decided_at) values ($1,$2,$3,$4,$5,$6,$7, now() - make_interval(days => $8::int), now() - make_interval(days => $8::int))",
      [roomId(from), roomId(to), res(what), n, tUser(4), admin.id, status, days]);
  await q("insert into audit_logs (user_id, action, entity_type, details) values ($1, 'demo.seeded', 'system', $2)", [admin.id, JSON.stringify({ note: "Sample data created" })]);
}

const TABLES = "settings, users, user_credentials, login_sessions, rate_limits, class_groups, students, biometric_references, teachers, buildings, classrooms, teacher_classrooms, resources, classroom_inventory, timetables, attendance_sessions, attendance_records, verification_attempts, attendance_corrections, resource_requests, resource_transfers, maintenance_images, maintenance_reports, audit_logs";
export async function resetDemo(q: Q) {
  await q(`truncate ${TABLES} restart identity cascade`);
  for (const s of ["inventory", "attendance", "request", "transfer", "report"]) await q(`alter sequence ${s}_code_seq restart`);
  await seed(q);
}
