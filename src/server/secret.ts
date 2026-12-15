import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

let cached: string | undefined;
function secret() {
  if (cached) return cached;
  if (process.env.APP_SECRET) return (cached = process.env.APP_SECRET);
  const file = path.join(process.cwd(), ".data", "secret");
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return (cached = readFileSync(file, "utf8"));
}
const STEP = 30_000;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeAt = (sessionId: string, bucket: number) =>
  [...createHmac("sha256", secret()).update(`${sessionId}:${bucket}`).digest().subarray(0, 6)].map((b) => LETTERS[b % 32]).join("");

/** A room code that changes every 30 seconds, so a photo of the screen goes stale. */
export function sessionCode(sessionId: string, now = Date.now()) {
  const bucket = Math.floor(now / STEP);
  return { code: codeAt(sessionId, bucket), expires_at: new Date((bucket + 1) * STEP).toISOString() };
}
export function checkSessionCode(sessionId: string, code: string, now = Date.now()) {
  const given = Buffer.from(code.trim().toUpperCase());
  const bucket = Math.floor(now / STEP);
  return [bucket, bucket - 1].some((b) => {
    const want = Buffer.from(codeAt(sessionId, b));
    return want.length === given.length && timingSafeEqual(want, given);
  });
}
