// Smoke test: node smoke.mjs (SQLite in memory) or node smoke.mjs memory (Map repo). Both must print the same lines.
import { createApp } from "./src/app.js";
import { loadConfig } from "./src/config.js";
import { openDb } from "./src/db.js";
import { createSqliteTaskRepo } from "./src/tasks/sqlite-repository.js";

const config = loadConfig({ NODE_ENV: "test", MAX_PAGE_SIZE: "50" });
const taskRepo = process.argv[2] === "memory" ? undefined : createSqliteTaskRepo(openDb(":memory:"));
const server = createApp({ config, taskRepo }).listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  const call = async (method, path, body) => {
    const r = await fetch(base + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: typeof body === "string" ? body : body && JSON.stringify(body),
    });
    const text = (await r.text()).replace(/"requestId":"[^"]+"/, '"requestId":"…"').replace(/"createdAt":"[^"]+"/g, '"createdAt":"…"');
    console.log(`${method} ${path} → ${r.status} ${text}`);
    return text && JSON.parse(text);
  };
  for (const title of ["Write TF-107", "Split layers", "Add cursor paging"]) await call("POST", "/v1/tasks", { title });
  await call("POST", "/v1/tasks", { title: "", status: "blocked", isAdmin: true });
  await call("POST", "/v1/tasks", "[1,2]");
  const page1 = await call("GET", "/v1/tasks?limit=2");
  await call("GET", `/v1/tasks?limit=2&cursor=${page1.page.nextCursor}`);
  await call("GET", "/v1/tasks?limit=500&status=late");
  await call("GET", "/v1/tasks?cursor=nope");
  await call("PATCH", "/v1/tasks/1", { status: "done" });
  await call("PATCH", "/v1/tasks/1", { title: "Rename a done task" });
  await call("GET", "/v1/tasks?status=done");
  await call("GET", "/v1/tasks/abc");
  await call("DELETE", "/v1/tasks/2");
  await call("DELETE", "/v1/tasks/2");
  server.close();
});
