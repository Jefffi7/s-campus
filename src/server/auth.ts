import { createHash, randomBytes } from "node:crypto";
import { asSystem, type Actor } from "./db.ts";

export type SessionUser = Actor & { name: string; email: string; department: string; is_demo: boolean };
const COOKIE = "campusiq_session";
const DAYS = 7;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const tokenOf = (req: Request) => req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);

export async function currentUser(req: Request): Promise<SessionUser | null> {
  const token = tokenOf(req);
  if (!token) return null;
  // Demo accounts stop working the moment demo mode is switched off.
  const [u] = await asSystem((q) => q<SessionUser>(`select u.id, u.name, u.email, u.role, u.department, u.is_demo from login_sessions l
    join users u on u.id = l.user_id cross join settings s where l.token_hash = $1 and l.expires_at > now() and u.active and (s.demo_mode or not u.is_demo)`, [hash(token)]));
  return u ?? null;
}
const cookie = (req: Request, value: string, maxAge: number) => {
  const https = (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol).startsWith("https");
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? "; Secure" : ""}`;
};
export async function signIn(req: Request, user: { id: string; role: string }) {
  const token = randomBytes(32).toString("base64url");
  await asSystem(async (q) => {
    await q("delete from login_sessions where expires_at < now()");
    await q("insert into login_sessions values ($1,$2, now() + make_interval(days => $3::int))", [hash(token), user.id, DAYS]);
  });
  return Response.json({ role: user.role }, { headers: { "Set-Cookie": cookie(req, token, DAYS * 86400) } });
}
export async function signOut(req: Request) {
  const token = tokenOf(req);
  if (token) await asSystem((q) => q("delete from login_sessions where token_hash = $1", [hash(token)]));
  return Response.json({ ok: true }, { headers: { "Set-Cookie": cookie(req, "", 0) } });
}
