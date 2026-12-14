// Smoke test: node smoke.mjs (SQLite in memory) or node smoke.mjs memory (Map repos). Both must print the same lines.
import { createApp } from "./src/app.js";
import { loadConfig } from "./src/config.js";
import { openDb } from "./src/db.js";
import { createSqliteTaskRepo } from "./src/tasks/sqlite-repository.js";
import { createSqliteUserRepo } from "./src/auth/users.js";

const config = loadConfig({ NODE_ENV: "test", MAX_PAGE_SIZE: "50" });
const db = process.argv[2] === "memory" ? null : openDb(":memory:");
const repos = db ? { taskRepo: createSqliteTaskRepo(db), userRepo: createSqliteUserRepo(db) } : {};
const server = createApp({ config, ...repos }).listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = await fetch(base + path, { method, headers, body: typeof body === "string" ? body : body && JSON.stringify(body) });
    const text = (await r.text())
      .replace(/"requestId":"[^"]+"/, '"requestId":"…"')
      .replace(/"createdAt":"[^"]+"/g, '"createdAt":"…"')
      .replace(/"accessToken":"[^"]+"/, '"accessToken":"…"');
    console.log(`${method} ${path}${token ? " [" + who.get(token) + "]" : ""} → ${r.status} ${text}`);
    return r;
  };
  const who = new Map();
  async function login(name, path = "/v1/auth/register") {
    const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `${name}@taskflow.test`, password: "correct horse battery" }) });
    const { accessToken } = await r.json();
    console.log(`POST ${path} (${name}) → ${r.status}`);
    who.set(accessToken, name);
    return accessToken;
  }

  const alice = await login("alice");
  const bob = await login("bob");
  await login("alice");                                                                  // 409 duplicate email
  await call("POST", "/v1/auth/login", { email: "alice@taskflow.test", password: "wrong password!!" });
  await call("POST", "/v1/auth/login", { email: "nobody@taskflow.test", password: "wrong password!!" });
  await call("POST", "/v1/auth/login", { email: { $ne: null }, password: "short" });
  await login("alice", "/v1/auth/login");

  await call("GET", "/v1/tasks");                                                        // no token → 401
  const tampered = alice.slice(0, -2) + (alice.endsWith("xx") ? "yy" : "xx");
  who.set(tampered, "tampered");
  await call("GET", "/v1/tasks", null, tampered);                                      // bad signature → 401

  await call("POST", "/v1/tasks", { title: "Alice: write TF-110", ownerId: 2 }, alice);   // ownerId in body is ignored
  await call("POST", "/v1/tasks", { title: "Bob: review PR" }, bob);
  await call("GET", "/v1/tasks", null, alice);
  await call("GET", "/v1/tasks", null, bob);
  await call("GET", "/v1/tasks/1", null, bob);                                           // someone else's task → 404
  await call("PATCH", "/v1/tasks/1", { status: "done" }, bob);
  await call("DELETE", "/v1/tasks/1", null, bob);
  await call("PATCH", "/v1/tasks/1", { status: "done" }, alice);
  await call("DELETE", "/v1/tasks/2", null, bob);
  server.close();
});
