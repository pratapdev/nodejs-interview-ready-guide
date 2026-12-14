// Test helpers: start the real app on a random port (listen(0)) and talk to it with built-in fetch.
// ponytail: fetch instead of Supertest keeps project/api at one dependency; Supertest does the same in-process.
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";

export async function startApp(env = {}, deps = {}) {
  const config = loadConfig({ NODE_ENV: "test", ...env });
  const server = createApp({ config, ...deps }).listen(0); // 0 = any free port, so test files can run in parallel
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://localhost:${server.address().port}`;

  async function call(method, path, { body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  }
  async function register(name) {
    const r = await call("POST", "/v1/auth/register", { body: { email: `${name}@taskflow.test`, password: "correct horse battery" } });
    return r.body.accessToken;
  }
  const close = () => new Promise((resolve) => server.close(resolve));
  return { base, call, register, close };
}
