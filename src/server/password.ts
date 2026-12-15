import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
const derive = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(pw.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await derive(pw, salt)).toString("base64")}`;
}
const DUMMY = `scrypt$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(64).toString("base64")}`;
/** Does the same work when there is no account, so timing does not reveal which emails exist. */
export async function checkPassword(pw: string, stored: string | null) {
  const [, salt, key] = (stored ?? DUMMY).split("$");
  const expected = Buffer.from(key, "base64");
  const same = timingSafeEqual(await derive(pw, Buffer.from(salt, "base64")), expected);
  return same && stored !== null;
}
