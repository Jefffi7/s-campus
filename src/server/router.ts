import { z, type ZodType } from "zod";
import { AppError, asSystem, asUser, type Actor, type Q } from "./db.ts";
import { currentUser, type SessionUser } from "./auth.ts";

type Role = Actor["role"];
type Ctx<B> = {
  user: SessionUser; body: B; params: Record<string, string>; query: URLSearchParams; req: Request; ip: string;
  /** Runs queries as the signed-in user, under row-level security. */
  db: <T>(fn: (q: Q) => Promise<T>) => Promise<T>;
};
type Options<B> = { roles?: Role[]; public?: boolean; body?: ZodType<B>; limit?: [max: number, seconds: number] };
type Route = { method: string; parts: string[]; opts: Options<any>; run: (c: Ctx<any>) => Promise<unknown> };
const routes: Route[] = [];

/** Every route needs a signed-in user unless it says otherwise. */
export function route<B = undefined>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, opts: Options<B>, run: (c: Ctx<B>) => Promise<unknown>) {
  routes.push({ method, parts: path.split("/").filter(Boolean), opts, run });
}

export async function rateLimit(key: string, max: number, seconds: number) {
  const hits = await asSystem(async (q) => {
    const [r] = await q(`insert into rate_limits (key, hits, resets_at) values ($1, 1, now() + make_interval(secs => $2::int))
      on conflict (key) do update set hits = case when rate_limits.resets_at < now() then 1 else rate_limits.hits + 1 end,
      resets_at = case when rate_limits.resets_at < now() then excluded.resets_at else rate_limits.resets_at end returning hits`, [key, seconds]);
    if (Math.random() < 0.01) await q("delete from rate_limits where resets_at < now() - interval '1 hour'");
    return r.hits as number;
  });
  if (hits > max) throw new AppError(429, "Too many attempts. Wait a little and try again.", "RATE_LIMIT");
}

/** On the public internet anyone can press a demo button, so demo accounts there cannot touch accounts or settings, or upload photos. */
export const PUBLIC_HOST = !!process.env.VERCEL;
const DEMO_LOCKED = new Set(["users", "settings", "demo", "images"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PG: Record<string, [number, string]> = {
  "23505": [409, "That already exists. Use a different name, code or email."],
  "23503": [409, "Other records depend on this, so it cannot be removed or changed."],
  "23514": [400, "One of the values is outside the allowed range."],
  "22P02": [400, "One of the values has the wrong format."],
  "42501": [403, "You do not have permission to do that."],
  "40P01": [409, "Someone else changed this at the same moment. Try again."],
};

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origin).host === host; } catch { return false; }
}

export async function handle(req: Request, path: string[]) {
  try {
    let found: Route | undefined;
    let params: Record<string, string> = {};
    for (const r of routes) {
      if (r.method !== req.method || r.parts.length !== path.length) continue;
      const p: Record<string, string> = {};
      if (r.parts.every((part, i) => (part[0] === ":" ? ((p[part.slice(1)] = path[i]), true) : part === path[i]))) { found = r; params = p; break; }
    }
    if (!found || Object.values(params).some((v) => !UUID.test(v))) throw new AppError(404, "Not found.");
    if (req.method !== "GET" && !sameOrigin(req)) throw new AppError(403, "Cross-site requests are not allowed.");

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const user = found.opts.public ? null : await currentUser(req);
    if (!found.opts.public && !user) throw new AppError(401, "Please sign in.", "AUTH");
    if (found.opts.roles && !found.opts.roles.includes(user!.role)) throw new AppError(403, "Your role does not have access to this.");
    if (PUBLIC_HOST && user?.is_demo && req.method !== "GET" && DEMO_LOCKED.has(found.parts[0])) throw new AppError(403, "The public demo cannot change accounts or settings, or upload photos.");
    if (found.opts.limit) await rateLimit(`${found.method}:${found.parts.join("/")}:${user?.id ?? ip}`, ...found.opts.limit);

    let body: unknown;
    if (found.opts.body) {
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new AppError(415, "Send JSON.");
      const parsed = found.opts.body.safeParse(await req.json().catch(() => null));
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = String(issue.path.at(-1) ?? "").replace(/_/g, " ").replace(/ id$/, "");
        throw new AppError(400, field ? `${field[0].toUpperCase()}${field.slice(1)} ${issue.message}.` : issue.message, "INVALID");
      }
      body = parsed.data;
    }
    const out = await found.run({ user: user as SessionUser, body, params, query: new URL(req.url).searchParams, req, ip, db: (fn) => asUser(user!, fn) });
    return out instanceof Response ? out : Response.json(out ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: any) {
    if (e instanceof AppError) return Response.json({ error: e.message, code: e.code }, { status: e.status });
    const known = PG[e?.code];
    if (known) return Response.json({ error: known[1] }, { status: known[0] });
    console.error("[api]", req.method, path.join("/"), e);
    return Response.json({ error: "Something went wrong on the server. Try again." }, { status: 500 });
  }
}

export const text = (min: number, max: number) =>
  z.string({ error: "is required" }).trim().min(min, min === 1 ? "is required" : `must be at least ${min} characters`).max(max, `must be at most ${max} characters`);
export const id = z.string({ error: "is required" }).regex(UUID, "is required");
export const whole = (min: number, max: number) => z.number({ error: "must be a number" }).int("must be a whole number").min(min, `must be ${min} or more`).max(max, `must be ${max} or less`);
export const csv = (name: string, rows: (string | number | null)[][]) => {
  // A leading = + - @ would run as a formula in a spreadsheet.
  const cell = (v: string | number | null) => {
    let s = String(v ?? "");
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return new Response("﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "-")}"`, "Cache-Control": "no-store" },
  });
};
