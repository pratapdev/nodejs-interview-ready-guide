// Integration tests: real Express app, middleware, validation, service and in-memory repos, over real HTTP.
import { describe, test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

describe("/v1/tasks", () => {
  let api, alice, bob;
  before(async () => {
    mock.method(console, "log", () => {}); // silence the request logger; console.error (5xx) still prints
    api = await startApp();
    [alice, bob] = await Promise.all([api.register("alice"), api.register("bob")]);
  });
  after(() => api.close());

  test("401 Problem Details without a token", async () => {
    const r = await api.call("GET", "/v1/tasks");
    assert.equal(r.status, 401);
    assert.equal(r.headers.get("content-type"), "application/problem+json; charset=utf-8");
    assert.equal(r.headers.get("www-authenticate"), "Bearer");
  });

  test("create returns 201, Location, and ignores ownerId in the body", async () => {
    const r = await api.call("POST", "/v1/tasks", { token: alice, body: { title: "  Write tests  ", ownerId: 99 } });
    assert.equal(r.status, 201);
    assert.equal(r.headers.get("location"), `/v1/tasks/${r.body.id}`);
    assert.equal(r.body.title, "Write tests");
    assert.notEqual(r.body.ownerId, 99);
  });

  test("422 lists every invalid field", async () => {
    const r = await api.call("POST", "/v1/tasks", { token: alice, body: { title: "", status: "later" } });
    assert.equal(r.status, 422);
    assert.deepEqual(r.body.errors.map((e) => e.field), ["title", "status"]);
  });

  test("BOLA: Bob can't read, change or delete Alice's task", async () => {
    const { body: task } = await api.call("POST", "/v1/tasks", { token: alice, body: { title: "Alice only" } });
    for (const [method, body] of [["GET"], ["PATCH", { status: "done" }], ["DELETE"]]) {
      const r = await api.call(method, `/v1/tasks/${task.id}`, { token: bob, body });
      assert.equal(r.status, 404, `${method} should be 404`);
    }
    assert.equal((await api.call("GET", `/v1/tasks/${task.id}`, { token: alice })).body.status, "todo");
  });

  test("cursor pagination walks every task exactly once", async () => {
    const carol = await api.register("carol");
    for (let i = 1; i <= 5; i++) await api.call("POST", "/v1/tasks", { token: carol, body: { title: `t${i}` } });
    const seen = [];
    let cursor = "";
    do {
      const r = await api.call("GET", `/v1/tasks?limit=2${cursor && `&cursor=${cursor}`}`, { token: carol });
      seen.push(...r.body.data.map((t) => t.title));
      cursor = r.body.page.nextCursor;
    } while (cursor);
    assert.deepEqual(seen, ["t1", "t2", "t3", "t4", "t5"]);
  });
});
