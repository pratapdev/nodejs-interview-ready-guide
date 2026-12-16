// Does server.close() finish while an SSE stream is open? (ch15) Run: node shutdown-sse.mjs [end]
import { EventEmitter } from "node:events";
import { createApp } from "../api/src/app.js";
import { loadConfig } from "../api/src/config.js";

const events = new EventEmitter();
const server = createApp({ config: loadConfig({ NODE_ENV: "test" }), events }).listen(0);
await new Promise((r) => server.once("listening", r));
const base = `http://localhost:${server.address().port}`;
const { accessToken } = await (await fetch(base + "/v1/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "a@taskflow.test", password: "correct horse battery" }) })).json();
const res = await fetch(base + "/v1/tasks/events", { headers: { Authorization: `Bearer ${accessToken}` } });
res.body.pipeTo(new WritableStream()).then(() => console.log("client: stream ended"), () => {});

const t0 = performance.now();
const timer = setTimeout(() => { console.log("still waiting after 3 s: the open stream holds close() forever"); process.exit(1); }, 3000);
server.close(() => { clearTimeout(timer); console.log(`server closed after ${Math.round(performance.now() - t0)} ms`); });
server.closeIdleConnections();
if (process.argv[2] === "end") events.emit("shutdown"); // what server.js does on SIGTERM
