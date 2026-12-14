// Security smoke: node security-smoke.mjs — headers, CORS allowlist, body limit, login rate limit.
import { createApp } from "./src/app.js";
import { loadConfig } from "./src/config.js";

const config = loadConfig({ NODE_ENV: "test", CORS_ORIGINS: "http://localhost:5173", AUTH_RATE_LIMIT: "3" });
const server = createApp({ config }).listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  const show = (label, r, ...h) => console.log(`${label} → ${r.status}`, h.map((n) => `${n}: ${r.headers.get(n)}`).join(" | "));

  show("GET /health", await fetch(base + "/health"), "content-security-policy", "x-content-type-options", "x-powered-by");
  show("preflight from React app", await fetch(base + "/v1/tasks", { method: "OPTIONS", headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "POST" } }), "access-control-allow-origin", "access-control-allow-methods");
  show("GET from evil.example", await fetch(base + "/health", { headers: { Origin: "https://evil.example" } }), "access-control-allow-origin", "vary");
  show("150 KB JSON body", await fetch(base + "/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "x".repeat(150_000) }) }));
  for (let i = 1; i <= 4; i++) {
    const r = await fetch(base + "/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "alice@taskflow.test", password: "guess number " + i }) });
    show(`login attempt ${i}`, r, "ratelimit-remaining", "retry-after");
  }
  server.close();
});
