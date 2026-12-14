import { createHmac, timingSafeEqual } from "node:crypto";

// Minimal HS256 JWT (RFC 7519) with node:crypto. A JWT is SIGNED, not encrypted: anyone can read the payload.
// ponytail: hand-rolled to show the anatomy; a team would use a vetted library (e.g. jose) for key rotation, RS256/EdDSA, kid.
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
const sign = (data, secret) => createHmac("sha256", secret).update(data).digest();
const HEADER = b64({ alg: "HS256", typ: "JWT" });

export function signToken(claims, { secret, ttlSec, now = Date.now() }) {
  const iat = Math.floor(now / 1000);
  const body = `${HEADER}.${b64({ ...claims, iat, exp: iat + ttlSec })}`;
  return `${body}.${sign(body, secret).toString("base64url")}`;
}

// Returns the payload, or null for anything wrong (bad shape, wrong alg, bad signature, expired).
export function verifyToken(token, { secret, now = Date.now() }) {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  try {
    if (JSON.parse(Buffer.from(h, "base64url")).alg !== "HS256") return null; // pin the algorithm: never trust "none"
    const given = Buffer.from(s, "base64url");
    const expected = sign(`${h}.${p}`, secret);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(p, "base64url"));
    if (!Number.isInteger(payload.exp) || payload.exp <= Math.floor(now / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}
