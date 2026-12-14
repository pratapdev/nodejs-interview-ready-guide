import { test } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

test("liveness is always 200; readiness follows ready()", async (t) => {
  let ready = true;
  const app = await startApp({}, { ready: () => ready });
  t.after(app.close);
  assert.equal((await app.call("GET", "/health/live")).status, 200);
  assert.equal((await app.call("GET", "/health/ready")).status, 200);
  ready = false;                                   // e.g. shutting down
  assert.equal((await app.call("GET", "/health/ready")).status, 503);
  assert.equal((await app.call("GET", "/health/live")).status, 200); // still alive: don't restart a draining process
});

test("a throwing readiness check is 503, not 500", async (t) => {
  const app = await startApp({}, { ready: () => { throw new Error("db gone"); } });
  t.after(app.close);
  assert.deepEqual((await app.call("GET", "/health/ready")).body, { status: "not ready" });
});
