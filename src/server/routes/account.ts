import { z } from "zod";
import { signIn, signOut } from "../auth.ts";
import { getSettings } from "../attendance.ts";
import { AppError, asSystem, audit, type Q } from "../db.ts";
import { checkPassword, hashPassword } from "../password.ts";
import { id, PUBLIC_HOST, rateLimit, route, text } from "../router.ts";
import { campusNow } from "../time.ts";

export const email = z.string({ error: "is required" }).trim().toLowerCase().pipe(z.email("is not a valid address").max(120));
export const password = z.string({ error: "is required" }).min(10, "must be at least 10 characters").max(200);

route("GET", "/public", { public: true }, () =>
  asSystem(async (q) => {
    const s = await getSettings(q);
    const groups = await q("select id, name, department, semester from class_groups order by name");
    return { college_name: s.college_name, demo_mode: s.demo_mode, registration: !(PUBLIC_HOST && s.demo_mode), groups };
  }));

route("POST", "/auth/login", { public: true, body: z.object({ email, password: z.string().min(1, "is required").max(200) }) }, async ({ req, body, ip }) => {
  await rateLimit(`login:${ip}`, 30, 600);
  await rateLimit(`login:${body.email}`, 8, 600);
  const [u] = await asSystem((q) => q("select u.id, u.role, u.active, c.password_hash from users u left join user_credentials c on c.user_id = u.id where u.email = $1", [body.email]));
  if (!(await checkPassword(body.password, u?.password_hash ?? null))) throw new AppError(401, "That email and password do not match.");
  if (!u.active) throw new AppError(403, "Your account is waiting for an administrator to activate it.");
  return signIn(req, u);
});

route("POST", "/auth/demo", { public: true, limit: [60, 600], body: z.object({ role: z.enum(["student", "teacher", "admin"]) }) }, async ({ req, body }) => {
  const u = await asSystem(async (q) => {
    if (!(await getSettings(q)).demo_mode) throw new AppError(403, "Demo mode is off.");
    const [row] = await q(`select u.id, u.role from users u left join students s on s.user_id = u.id where u.is_demo and u.active and u.role = $1
      order by s.student_number nulls last, (u.name = 'Elena Marchetti') desc limit 1`, [body.role]);
    return row;
  });
  if (!u) throw new AppError(404, "There is no demo account for that role.");
  return signIn(req, u);
});

const registration = z.object({ name: text(2, 80), email, password, role: z.enum(["student", "teacher"]), class_group_id: id.optional(), department: text(0, 60).optional() });
route("POST", "/auth/register", { public: true, limit: [10, 3600], body: registration }, async ({ body }) => {
  const hash = await hashPassword(body.password);
  await asSystem(async (q) => {
    if (PUBLIC_HOST && (await getSettings(q)).demo_mode) throw new AppError(403, "Accounts cannot be requested while this site is a public demo.");
    // Only members of the college get in, so an administrator activates every account.
    const u = await createUser(q, { ...body, active: false, hash });
    await audit(q, u.id, "user.registered", "user", u.id, { role: body.role });
  });
  return { pending: true };
});

export type NewUser = { name: string; email: string; role: "student" | "teacher" | "admin"; class_group_id?: string; department?: string; active: boolean; hash: string };
export async function createUser(q: Q, n: NewUser) {
  const [group] = n.role === "student" ? await q("select * from class_groups where id = $1", [n.class_group_id ?? null]) : [];
  if (n.role === "student" && !group) throw new AppError(400, "Choose a class.");
  const department = group?.department ?? n.department;
  if (!department) throw new AppError(400, "Enter a department.");
  const [u] = await q("insert into users (name, email, role, department, active) values ($1,$2,$3,$4,$5) returning id, role, active", [n.name, n.email, n.role, department, n.active]);
  await q("insert into user_credentials values ($1,$2)", [u.id, n.hash]);
  if (n.role === "teacher") await q("insert into teachers (user_id, department) values ($1,$2)", [u.id, department]);
  if (group) {
    const prefix = `JB-${group.name.split("-")[0].toUpperCase()}-`;
    await q("select pg_advisory_xact_lock(724002)");
    const [{ n: next }] = await q("select coalesce(max(substring(student_number from '[0-9]+$')::int), 0) + 1 as n from students where student_number like $1", [prefix + "%"]);
    await q("insert into students (user_id, student_number, class_group_id) values ($1,$2,$3)", [u.id, prefix + String(next).padStart(3, "0"), group.id]);
  }
  return u as { id: string; role: string; active: boolean };
}

route("POST", "/auth/logout", { public: true }, ({ req }) => signOut(req));

route("POST", "/auth/password", { limit: [10, 600], body: z.object({ current: z.string().max(200), next: password }) }, async ({ req, user, body }) => {
  if (user.is_demo) throw new AppError(403, "Demo accounts have no password.");
  const [c] = await asSystem((q) => q("select password_hash from user_credentials where user_id = $1", [user.id]));
  if (!(await checkPassword(body.current, c?.password_hash ?? null))) throw new AppError(400, "Your current password is not right.");
  const hash = await hashPassword(body.next);
  await asSystem(async (q) => {
    await q("update user_credentials set password_hash = $2 where user_id = $1", [user.id, hash]);
    await q("delete from login_sessions where user_id = $1", [user.id]);
    await audit(q, user.id, "user.password_changed", "user", user.id);
  });
  return signIn(req, user);
});

route("GET", "/me", {}, ({ user, db }) =>
  db(async (q) => {
    const s = await getSettings(q);
    const [student] = user.role === "student"
      ? await q("select s.id, s.student_number, s.consent_status, s.consent_at, g.name as class_group, g.semester from students s join class_groups g on g.id = s.class_group_id where s.user_id = uid()") : [];
    return { user, student: student ?? null, settings: s, now: campusNow(s) };
  }));

route("POST", "/consent", { roles: ["student"], body: z.object({ given: z.boolean() }) }, ({ user, body, db }) =>
  db(async (q) => {
    await q("update students set consent_status = $1, consent_at = now() where user_id = uid()", [body.given ? "given" : "withdrawn"]);
    await q("delete from biometric_references where student_id = my_student_id()");
    const s = await getSettings(q);
    // Demo mode stores a random token, not anything derived from a face.
    if (body.given && s.demo_mode) await q("insert into biometric_references (student_id, provider, face_reference_id) values (my_student_id(), 'simulated', 'demo-' || gen_random_uuid())");
    await audit(q, user.id, body.given ? "consent.given" : "consent.withdrawn", "student", null);
  }));
