// Unit tests: pure functions, no server, no database. Time is injected through `now`, so no fake timers needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { signToken, verifyToken } from "../src/auth/token.js";

const secret = "test-only-dummy-secret-32-characters!!";
const now = Date.UTC(2026, 0, 1);

test("a fresh token verifies and returns its claims", () => {
  const token = signToken({ sub: "1", role: "member" }, { secret, ttlSec: 900, now });
  const claims = verifyToken(token, { secret, now });
  assert.equal(claims.sub, "1");
  assert.equal(claims.exp - claims.iat, 900);
});

test("an expired token is rejected", () => {
  const token = signToken({ sub: "1" }, { secret, ttlSec: 900, now });
  assert.equal(verifyToken(token, { secret, now: now + 901_000 }), null);
});

test("a tampered payload or a wrong secret is rejected", () => {
  const [h, , s] = signToken({ sub: "1", role: "member" }, { secret, ttlSec: 900, now }).split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "1", role: "admin", exp: 9e9 })).toString("base64url");
  assert.equal(verifyToken(`${h}.${forged}.${s}`, { secret, now }), null);
  const token = signToken({ sub: "1" }, { secret, ttlSec: 900, now });
  assert.equal(verifyToken(token, { secret: "another-dummy-secret-of-32-chars!!", now }), null);
});

test('alg "none" is rejected', () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  assert.equal(verifyToken(`${b64({ alg: "none" })}.${b64({ sub: "1", exp: 9e9 })}.`, { secret, now }), null);
});
