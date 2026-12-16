// Contract test (ch15): the web client against the REAL API app, in one process.
// If the API changes a status code, header or body shape, this fails before the UI does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../../api/src/app.js";
import { loadConfig } from "../../api/src/config.js";
import { createApi, ApiError } from "../src/api.js";

async function start() {
  const server = createApp({ config: loadConfig({ NODE_ENV: "test" }) }).listen(0);
  await new Promise((r) => server.once("listening", r));
  return { server, baseUrl: `http://localhost:${server.address().port}` };
}

test("login, create, list with cursor, Problem Details errors, 401 → onUnauthorized", async (t) => {
  const { server, baseUrl } = await start();
  t.after(() => server.close());
  let token = null, expired = 0;
  const api = createApi({ baseUrl, getToken: () => token, onUnauthorized: () => { expired++; token = null; } });

  token = (await api.register("ana@taskflow.test", "correct horse battery")).accessToken;
  for (const title of ["a", "b", "c"]) await api.createTask({ title });
  const p1 = await api.listTasks({ limit: 2 });
  const p2 = await api.listTasks({ limit: 2, cursor: p1.page.nextCursor });
  assert.deepEqual([...p1.data, ...p2.data].map((x) => x.title), ["a", "b", "c"]);
  assert.equal(p2.page.nextCursor, null);

  const bad = await api.createTask({ title: "" }).catch((e) => e);
  assert.ok(bad instanceof ApiError);
  assert.equal(bad.status, 422);
  assert.equal(bad.problem.errors[0].field, "title");

  token = "not-a-jwt";                       // what an expired token looks like to the client
  await assert.rejects(api.listTasks(), { status: 401 });
  assert.equal(expired, 1);
});

test("SSE stream pushes only my task changes", async (t) => {
  const { server, baseUrl } = await start();
  t.after(() => { server.closeAllConnections(); server.close(); });
  const tokens = {};
  const as = (who) => createApi({ baseUrl, getToken: () => tokens[who] });
  tokens.ana = (await as("ana").register("ana@taskflow.test", "correct horse battery")).accessToken;
  tokens.bo = (await as("bo").register("bo@taskflow.test", "correct horse battery")).accessToken;

  const seen = [];
  const ac = new AbortController();
  const done = as("ana").streamTasks((e) => seen.push(`${e.type}:${e.task.title ?? e.task.id}`), { signal: ac.signal }).catch(() => {});
  await new Promise((r) => setTimeout(r, 100));          // let the stream open
  const mine = await as("ana").createTask({ title: "ship ch15" });
  await as("bo").createTask({ title: "bo's secret" });   // must NOT reach ana
  await as("ana").updateTask(mine.id, { status: "done" });
  await as("ana").deleteTask(mine.id);
  await new Promise((r) => setTimeout(r, 100));
  ac.abort();
  await done;
  assert.deepEqual(seen, ["created:ship ch15", "updated:ship ch15", `deleted:${mine.id}`]);
});
