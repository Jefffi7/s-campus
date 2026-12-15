import { z } from "zod";
import { getSettings, sweepExpired } from "../attendance.ts";
import { AppError, asSystem, audit, type Q } from "../db.ts";
import { hashPassword } from "../password.ts";
import { csv, id, route, text, whole } from "../router.ts";
import { resetDemo } from "../seed.ts";
import { validTimezone } from "../time.ts";
import { createUser, email, password } from "./account.ts";

const admin = { roles: ["admin" as const] };
/** Builds "col = $n" pairs. Column names come from the schemas below, never from the request. */
async function patch(q: Q, table: string, rowId: string, body: object) {
  const entries = Object.entries(body).filter(([, v]) => v !== undefined);
  if (!entries.length) throw new AppError(400, "Nothing to change.");
  const [row] = await q(`update ${table} set ${entries.map(([k], i) => `${k} = $${i + 2}`).join(", ")} where id = $1 returning *`, [rowId, ...entries.map(([, v]) => v)]);
  if (!row) throw new AppError(404, "Not found.");
  return row;
}
async function insert(q: Q, table: string, body: object) {
  const e = Object.entries(body).filter(([, v]) => v !== undefined);
  return (await q(`insert into ${table} (${e.map(([k]) => k).join(",")}) values (${e.map((_, i) => "$" + (i + 1)).join(",")}) returning *`, e.map(([, v]) => v)))[0];
}

const COUNTS = `count(*)::int as total, count(*) filter (where r.attendance_status = 'present')::int as present, count(*) filter (where r.attendance_status = 'late')::int as late, count(*) filter (where r.attendance_status = 'absent')::int as absent`;
route("GET", "/admin/analytics", admin, async ({ db }) => {
  await sweepExpired();
  return db(async (q) => {
    const from = "from attendance_records r join attendance_sessions a on a.id = r.session_id and a.status = 'closed' join timetables t on t.id = a.timetable_id join class_groups g on g.id = t.class_group_id";
    const [totals] = await q(`select (select count(*)::int from buildings) buildings, (select count(*)::int from classrooms) classrooms, (select count(*)::int from users where role='student' and active) students, (select count(*)::int from users where role='teacher' and active) teachers,
      (select count(*)::int from users where not active) inactive_users, (select count(*)::int from resource_requests where status='pending') pending_requests, (select count(*)::int from resource_transfers where status='pending') pending_transfers,
      (select count(*)::int from maintenance_reports where status<>'resolved') open_reports, (select coalesce(sum(quantity),0)::int from resource_transfers where status='completed') moved,
      (select count(*)::int from attendance_sessions where status='open') open_sessions`);
    return {
      totals,
      weeks: await q(`select date_trunc('week', a.session_date)::date::text as week, ${COUNTS} ${from} group by 1 order by 1`),
      groups: await q(`select g.name, ${COUNTS} ${from} group by 1 order by 1`),
      subjects: await q(`select g.name || ': ' || t.subject as name, ${COUNTS} ${from} group by 1 order by 1.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*)`),
      weekdays: await q(`select t.day_of_week, ${COUNTS} ${from} group by 1 order by 1`),
      verification: await q("select verification_status as name, count(*)::int as total from attendance_records where verification_status <> 'not_marked' group by 1 order by 2 desc"),
      maintenance: await q("select status as name, count(*)::int as total from maintenance_reports group by 1"),
      at_risk: await q(`select s.id, u.name, s.student_number, gg.name as class_group, ${COUNTS} ${from} join students s on s.id = r.student_id join users u on u.id = s.user_id join class_groups gg on gg.id = s.class_group_id
        group by s.id, u.name, s.student_number, gg.name having 100.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*) < (select threshold_pct from settings)
        order by 1.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*)`),
    };
  });
});

// Users
route("GET", "/users", admin, ({ db }) => db((q) => q(`select u.id, u.name, u.email, u.role, u.department, u.active, u.is_demo, u.created_at, s.student_number, s.class_group_id, g.name as class_group
  from users u left join students s on s.user_id = u.id left join class_groups g on g.id = s.class_group_id order by u.active, u.role desc, u.name`)));
route("GET", "/class-groups", {}, ({ db }) => db((q) => q("select g.*, (select count(*)::int from students s where s.class_group_id = g.id) as students from class_groups g order by name")));
route("POST", "/class-groups", { ...admin, body: z.object({ name: text(2, 20), department: text(2, 60), semester: whole(1, 12) }) }, ({ user, body, db }) => db(async (q) => {
  const g = await insert(q, "class_groups", body);
  await audit(q, user.id, "class_group.created", "class_group", g.id, body);
  return g;
}));
route("POST", "/users", { ...admin, body: z.object({ name: text(2, 80), email, password, role: z.enum(["student", "teacher", "admin"]), department: text(0, 60).optional(), class_group_id: id.optional() }) }, async ({ user, body }) => {
  const hash = await hashPassword(body.password);
  return asSystem(async (q) => {
    const u = await createUser(q, { ...body, department: body.department || (body.role === "admin" ? "Administration" : undefined), active: true, hash });
    await audit(q, user.id, "user.created", "user", u.id, { name: body.name, role: body.role });
    return u;
  });
});
route("PATCH", "/users/:id", { ...admin, body: z.object({ name: text(2, 80).optional(), department: text(1, 60).optional(), active: z.boolean().optional(), class_group_id: id.optional() }) }, async ({ user, params, body, db }) => {
  if (params.id === user.id && body.active === false) throw new AppError(400, "You cannot deactivate your own account.");
  return db(async (q) => {
    const { class_group_id, ...rest } = body;
    if (class_group_id) await q("update students set class_group_id = $2 where user_id = $1", [params.id, class_group_id]);
    if (Object.keys(rest).length) await patch(q, "users", params.id, rest);
    if (rest.department) await q("update teachers set department = $2 where user_id = $1", [params.id, rest.department]);
    await audit(q, user.id, "user.updated", "user", params.id, body);
  });
});

// Campus structure
const building = z.object({ name: text(2, 60), code: text(1, 6).transform((s) => s.toUpperCase()), description: text(0, 300), number_of_floors: whole(1, 12), pos_x: z.number().min(-40).max(40), pos_z: z.number().min(-40).max(40), width: z.number().min(6).max(24), depth: z.number().min(6).max(24) });
route("POST", "/buildings", { ...admin, body: building }, ({ user, body, db }) => db(async (q) => {
  const b = await insert(q, "buildings", body);
  await audit(q, user.id, "building.created", "building", b.id, { name: b.name });
  return b;
}));
route("PATCH", "/buildings/:id", { ...admin, body: building.partial() }, ({ user, params, body, db }) => db(async (q) => {
  const [top] = await q("select coalesce(max(floor),0)::int as floor from classrooms where building_id = $1", [params.id]);
  if (body.number_of_floors && body.number_of_floors < top.floor) throw new AppError(409, `There are rooms on floor ${top.floor}. Move them before removing that floor.`);
  const b = await patch(q, "buildings", params.id, body);
  await audit(q, user.id, "building.updated", "building", b.id, body);
  return b;
}));
const remove = (path: string, table: string, label: string) =>
  route("DELETE", `${path}/:id`, admin, ({ user, params, db }) => db(async (q) => {
    const [row] = await q(`delete from ${table} where id = $1 returning *`, [params.id]);
    if (!row) throw new AppError(404, "Not found.");
    await audit(q, user.id, `${label}.deleted`, label, params.id, { name: row.name ?? row.subject });
  }));
remove("/buildings", "buildings", "building");

const room = z.object({ building_id: id, name: text(2, 60), kind: z.enum(["classroom", "laboratory", "computer_lab", "library", "seminar_hall", "facility"]), floor: whole(1, 12), capacity: whole(1, 2000), department: text(0, 60), available: z.boolean(), unavailable_reason: text(0, 120).nullish() });
async function checkFloor(q: Q, buildingId: string, floor: number) {
  const [b] = await q("select name, number_of_floors from buildings where id = $1", [buildingId]);
  if (!b) throw new AppError(400, "Choose a building.");
  if (floor > b.number_of_floors) throw new AppError(400, `${b.name} has ${b.number_of_floors} floors.`);
}
route("POST", "/classrooms", { ...admin, body: room }, ({ user, body, db }) => db(async (q) => {
  await checkFloor(q, body.building_id, body.floor);
  const r = await insert(q, "classrooms", body);
  await audit(q, user.id, "classroom.created", "classroom", r.id, { name: r.name });
  return r;
}));
route("PATCH", "/classrooms/:id", { ...admin, body: room.partial() }, ({ user, params, body, db }) => db(async (q) => {
  const [now] = await q("select building_id, floor from classrooms where id = $1", [params.id]);
  if (!now) throw new AppError(404, "Not found.");
  await checkFloor(q, body.building_id ?? now.building_id, body.floor ?? now.floor);
  const r = await patch(q, "classrooms", params.id, body);
  await audit(q, user.id, "classroom.updated", "classroom", r.id, body);
  return r;
}));
route("DELETE", "/classrooms/:id", admin, ({ user, params, db }) => db(async (q) => {
  const [{ n }] = await q("select coalesce(sum(quantity),0)::int as n from classroom_inventory where classroom_id = $1", [params.id]);
  if (n) throw new AppError(409, `This room still holds ${n} items. Transfer or retire them first.`);
  const [row] = await q("delete from classrooms where id = $1 returning name", [params.id]);
  if (!row) throw new AppError(404, "Not found.");
  await audit(q, user.id, "classroom.deleted", "classroom", params.id, row);
}));

// Inventory
const n = whole(0, 5000);
const stock = z.object({ required_quantity: n, working_quantity: n, damaged_quantity: n, maintenance_quantity: n, unavailable_quantity: n });
route("POST", "/resources", { ...admin, body: z.object({ name: text(2, 40), category: text(2, 40) }) }, ({ user, body, db }) => db(async (q) => {
  const r = await insert(q, "resources", body);
  await audit(q, user.id, "resource.created", "resource", r.id, body);
  return r;
}));
route("POST", "/inventory", { ...admin, body: stock.extend({ classroom_id: id, resource_id: id }) }, ({ user, body, db }) => db(async (q) => {
  const r = await insert(q, "classroom_inventory", body);
  await audit(q, user.id, "inventory.added", "inventory", r.id, { to_quantity: r.working_quantity, required: r.required_quantity });
  return r;
}));
route("PATCH", "/inventory/:id", { ...admin, body: stock.partial().extend({ reason: text(0, 200).optional() }) }, ({ user, params, body: { reason, ...body }, db }) => db(async (q) => {
  const [before] = await q("select * from classroom_inventory where id = $1 for update", [params.id]);
  if (!before) throw new AppError(404, "Not found.");
  if (body.working_quantity !== undefined && body.working_quantity < before.reserved_quantity) throw new AppError(409, `${before.reserved_quantity} of these are reserved for a pending transfer. Decide that transfer first.`);
  const after = await patch(q, "classroom_inventory", params.id, { ...body, updated_at: new Date() });
  const changes = Object.fromEntries(Object.keys(body).filter((k) => before[k] !== after[k]).map((k) => [k.replace("_quantity", ""), [before[k], after[k]]]));
  await audit(q, user.id, "inventory.updated", "inventory", params.id, { changes, reason });
  return after;
}));
route("DELETE", "/inventory/:id", admin, ({ user, params, db }) => db(async (q) => {
  const [busy] = await q(`select 1 from classroom_inventory i where id = $1 and (reserved_quantity > 0
    or exists (select from resource_transfers t where t.status = 'pending' and t.resource_id = i.resource_id and t.destination_classroom = i.classroom_id)
    or exists (select from maintenance_reports m where m.status <> 'resolved' and m.resource_id = i.resource_id and m.classroom_id = i.classroom_id))`, [params.id]);
  if (busy) throw new AppError(409, "This item has a pending transfer or an open maintenance report. Finish that first.");
  const [row] = await q("delete from classroom_inventory where id = $1 returning *", [params.id]);
  if (!row) throw new AppError(404, "Not found.");
  await audit(q, user.id, "inventory.retired", "inventory", params.id, { code: row.code, quantity: row.quantity });
}));
const LOG = "select l.*, p.name as user_name from audit_logs l left join people p on p.id = l.user_id";
route("GET", "/inventory/:id/history", admin, ({ params, db }) => db((q) => q(`${LOG} where entity_type = 'inventory' and entity_id = $1 order by l.id desc limit 100`, [params.id])));
route("GET", "/audit", admin, ({ db, query }) => db((q) => q(`${LOG} where ($1::text = '' or l.action like $1 || '.%') order by l.id desc limit 200`, [(query.get("area") ?? "").replace(/[^a-z_]/g, "")])));

// Timetable
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be a time");
const entry = z.object({ classroom_id: id, teacher_id: id, class_group_id: id, subject: text(2, 80), day_of_week: whole(1, 7), start_time: time, end_time: time });
async function checkClash(q: Q, e: z.infer<typeof entry>, self: string | null) {
  if (e.end_time <= e.start_time) throw new AppError(400, "The class must end after it starts.");
  await q("select pg_advisory_xact_lock(724003)");
  const [c] = await q(`select t.*, r.name as room, g.name as grp from timetables t join classrooms r on r.id = t.classroom_id join class_groups g on g.id = t.class_group_id
    where t.day_of_week = $1 and t.start_time < $3::time and t.end_time > $2::time and t.id is distinct from $7::uuid and (t.classroom_id = $4 or t.teacher_id = $5 or t.class_group_id = $6) limit 1`,
    [e.day_of_week, e.start_time, e.end_time, e.classroom_id, e.teacher_id, e.class_group_id, self]);
  if (!c) return;
  const what = c.classroom_id === e.classroom_id ? c.room : c.teacher_id === e.teacher_id ? "That teacher" : c.grp;
  throw new AppError(409, `${what} already has ${c.subject} from ${c.start_time.slice(0, 5)} to ${c.end_time.slice(0, 5)}.`);
}
route("GET", "/teachers", admin, ({ db }) => db((q) => q("select t.id, u.name, t.department from teachers t join users u on u.id = t.user_id where u.active order by u.name")));
route("POST", "/timetable", { ...admin, body: entry }, ({ user, body, db }) => db(async (q) => {
  await checkClash(q, body, null);
  const t = await insert(q, "timetables", body);
  await q("insert into teacher_classrooms values ($1,$2) on conflict do nothing", [body.teacher_id, body.classroom_id]);
  await audit(q, user.id, "timetable.created", "timetable", t.id, { subject: body.subject });
  return t;
}));
route("PATCH", "/timetable/:id", { ...admin, body: entry }, ({ user, params, body, db }) => db(async (q) => {
  await checkClash(q, body, params.id);
  const t = await patch(q, "timetables", params.id, body);
  await q("insert into teacher_classrooms values ($1,$2) on conflict do nothing", [body.teacher_id, body.classroom_id]);
  await audit(q, user.id, "timetable.updated", "timetable", t.id, { subject: body.subject });
  return t;
}));
remove("/timetable", "timetables", "timetable");

// Settings
const settings = z.object({
  college_name: text(2, 80), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), radius_m: whole(25, 10000), max_accuracy_m: whole(10, 5000),
  timezone: z.string().max(60).refine(validTimezone, "is not a known time zone"), open_early_min: whole(0, 60), late_after_min: whole(0, 120), window_min: whole(5, 240), threshold_pct: whole(0, 100),
  require_session_code: z.boolean(), demo_mode: z.boolean(),
}).partial();
route("PATCH", "/settings", { ...admin, body: settings }, ({ user, body, db }) => db(async (q) => {
  const before: any = await getSettings(q);
  const next = { ...before, ...body };
  if (next.late_after_min > next.window_min) throw new AppError(400, "The late limit must be shorter than the attendance window.");
  if (before.demo_mode && body.demo_mode === false && user.is_demo)
    throw new AppError(409, "Demo accounts stop working when demo mode is off. Add an administrator with a password in Users, sign in as them, and turn demo mode off from there.");
  await patch(q, "settings", "1", body);
  const changes = Object.fromEntries(Object.entries(body).filter(([k, v]) => before[k] !== v).map(([k, v]) => [k, [before[k], v]]));
  await audit(q, user.id, "settings.updated", "settings", null, { changes });
}));
route("POST", "/demo/reset", { ...admin, limit: [5, 600], body: z.object({ confirm: z.literal("RESET") }) }, () => asSystem(async (q) => {
  if (!(await getSettings(q)).demo_mode) throw new AppError(403, "Reset is only available in demo mode.");
  await resetDemo(q);
}));
