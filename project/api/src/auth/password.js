import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Password hashing with scrypt from node:crypto (zero deps). OWASP lists Argon2id first, scrypt next;
// in a real service you might use the argon2 package. Params: OWASP minimum N=2^17, r=8, p=1.
// ponytail: params are stored in the hash string, so raising N later only needs a rehash-on-login.
const scryptAsync = promisify(scrypt); // async: runs on the libuv thread pool, not the main thread
const N = 2 ** 17, r = 8, p = 1, KEYLEN = 32;
const MAXMEM = 256 * 1024 * 1024; // N=2^17,r=8 needs 128 MiB; Node's default maxmem is 32 MiB

export async function hashPassword(password) {
  const salt = randomBytes(16); // unique per user → same password, different hash
  const key = await scryptAsync(password.normalize("NFC"), salt, KEYLEN, { N, r, p, maxmem: MAXMEM });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password, stored) {
  const [alg, n, rr, pp, salt, key] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await scryptAsync(password.normalize("NFC"), Buffer.from(salt, "base64url"), expected.length,
    { N: Number(n), r: Number(rr), p: Number(pp), maxmem: MAXMEM });
  return timingSafeEqual(actual, expected); // constant-time compare
}
