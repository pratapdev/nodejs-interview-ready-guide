import { test } from "node:test";
import assert from "node:assert/strict";
import { retry } from "../src/lib/retry.js";
import { startApp } from "./helpers.js";

test("retry: backs off with full jitter, then succeeds", async () => {
  const waits = [];
  let calls = 0;
  const result = await retry(async () => { if (++calls < 3) throw new Error("503"); return "ok"; },
    { baseMs: 100, random: () => 0.5, sleep: async (ms) => waits.push(ms) });
  assert.equal(result, "ok");
  assert.deepEqual(waits, [50, 100]); // 0.5 × 100, 0.5 × 200
});

test("retry: stops on non-retryable errors and after the last attempt", async () => {
  let calls = 0;
  const bad = Object.assign(new Error("400"), { status: 400 });
  await assert.rejects(retry(async () => { calls++; throw bad; }, { isRetryable: (e) => e.status >= 500, sleep: async () => {} }), bad);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(retry(async () => { calls++; throw new Error("down"); }, { retries: 2, sleep: async () => {} }), /down/);
  assert.equal(calls, 3);
});

test("Idempotency-Key: a retried POST replays the first response, no duplicate task", async (t) => {
  const app = await startApp();
  t.after(app.close);
  const token = await app.register("idem");
  const post = (title) => fetch(app.base + "/v1/tasks", { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "Idempotency-Key": "k-1" },
    body: JSON.stringify({ title }) });

  const first = await post("Pay invoice");
  const second = await post("Pay invoice");
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(second.headers.get("idempotent-replayed"), "true");
  assert.equal(second.headers.get("location"), first.headers.get("location"));
  assert.deepEqual(await second.json(), await first.json());

  const list = await app.call("GET", "/v1/tasks", { token });
  assert.equal(list.body.data.length, 1);

  const reused = await post("Something else");
  assert.equal(reused.status, 422);
});
