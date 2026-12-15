import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
export type Actor = { id: string; role: "student" | "teacher" | "admin"; is_demo?: boolean };

interface Driver {
  tx<T>(fn: (q: Q, exec: (sql: string) => Promise<void>) => Promise<T>): Promise<T>;
  listen(fn: (table: string) => void): Promise<void>;
}

async function pgliteDriver(): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pg");
  if (!dir.includes("://")) mkdirSync(dir, { recursive: true });
  const db = await PGlite.create(dir);
  return {
    tx: (fn) =>
      db.transaction((t) =>
        fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any[], async (sql) => void (await t.exec(sql))),
      ) as Promise<any>,
    listen: async (fn) => void (await db.listen("campusiq", fn)),
  };
}

async function pgDriver(url: string): Promise<Driver> {
  const { default: pg } = await import("pg");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const options = { connectionString: url, ssl: local ? undefined : { rejectUnauthorized: process.env.DATABASE_SSL_NO_VERIFY !== "true", ca: process.env.DATABASE_CA || undefined } };
  const pool = new pg.Pool({ ...options, max: 8 });
  pool.on("error", (e) => console.error("[db] idle client error:", e.message));
  return {
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(async (sql, params) => (await client.query(sql, params as any[])).rows, async (sql) => void (await client.query(sql)));
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    async listen(fn) {
      const connect = async () => {
        const client = new pg.Client(options);
        const retry = () => setTimeout(() => connect().catch(retry), 5000);
        client.on("notification", (m) => fn(m.payload ?? ""));
        client.on("error", () => { client.end().catch(() => {}); retry(); });
        await client.connect();
        await client.query("listen campusiq");
      };
      await connect();
    },
  };
}

type State = { ready?: Promise<Driver>; listeners: Set<(table: string) => void> };
// One connection per process, kept across hot reloads: the embedded database allows a single owner.
const state: State = ((globalThis as any).__campusiq ??= { listeners: new Set() });

async function init(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (url && process.env.NODE_ENV === "production" && (process.env.APP_SECRET ?? "").length < 32)
    throw new Error("APP_SECRET (32+ characters) is required in production with DATABASE_URL.");
  const driver = url ? await pgDriver(url) : await pgliteDriver();
  const dir = path.join(process.cwd(), "db");
  await driver.tx(async (q, exec) => {
    await q("select pg_advisory_xact_lock(724001)");
    await exec("create schema if not exists campusiq; create table if not exists campusiq.schema_migrations (name text primary key, applied_at timestamptz default now())");
    const done = new Set((await q<{ name: string }>("select name from campusiq.schema_migrations")).map((r) => r.name));
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(file)) continue;
      await exec(readFileSync(path.join(dir, file), "utf8"));
      await q("insert into campusiq.schema_migrations (name) values ($1)", [file]);
    }
    await exec("set local search_path = campusiq, public");
    const { ensureAdmin, seed } = await import("./seed.ts");
    if ((await q("select 1 from settings")).length) await ensureAdmin(q);
    else await seed(q);
  });
  // Vercel freezes idle functions, which would drop the listener. Pages there refresh on a timer instead.
  if (!process.env.VERCEL) await driver.listen((table) => state.listeners.forEach((l) => l(table)));
  return driver;
}

function ready() {
  return (state.ready ??= init().catch((e) => {
    state.ready = undefined;
    throw e;
  }));
}

/** Runs with the caller's identity. Row-level security applies to every statement. */
export async function asUser<T>(actor: Actor, fn: (q: Q) => Promise<T>): Promise<T> {
  return (await ready()).tx(async (q) => {
    await q("select set_config('search_path','campusiq, public',true), set_config('app.user_id',$1,true), set_config('app.role',$2,true), set_config('app.demo_viewer',$3,true)", [actor.id, actor.role, process.env.VERCEL && actor.is_demo ? "on" : "off"]);
    await q("set local role campus_app");
    return fn(q);
  });
}

/** Bypasses row-level security. Only for sign-in, verified attendance marking and seeding. */
export async function asSystem<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  return (await ready()).tx(async (q) => {
    await q("set local search_path = campusiq, public");
    return fn(q);
  });
}

export function onChange(fn: (table: string) => void) {
  state.listeners.add(fn);
  return () => void state.listeners.delete(fn);
}

export async function audit(q: Q, userId: string, action: string, entityType: string, entityId: string | null, details: object = {}) {
  await q("insert into audit_logs (user_id, action, entity_type, entity_id, details) values ($1,$2,$3,$4,$5)", [
    userId, action, entityType, entityId, JSON.stringify(details),
  ]);
}

export class AppError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const newId = () => randomUUID();
