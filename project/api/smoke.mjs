// Smoke test: node smoke.mjs  (starts the app on a free port and calls it)
import { createApp } from "./src/app.js";

const server = createApp().listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  const call = async (method, path, body) => {
    const r = await fetch(base + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: typeof body === "string" ? body : body && JSON.stringify(body),
    });
    const text = await r.text();
    console.log(`→ ${r.status} ${r.headers.get("content-type") ?? ""} ${text}`);
  };
  await call("POST", "/v1/tasks", { title: "Write TF-106" });
  await call("POST", "/v1/tasks", { title: "" });
  await call("POST", "/v1/tasks", "{bad json");
  await call("GET", "/v1/tasks/1");
  await call("GET", "/v1/tasks/99");
  await call("DELETE", "/v1/tasks/1");
  await call("GET", "/nope");
  server.close();
});
