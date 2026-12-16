// Prints the raw SSE bytes the API sends (ch15). Run: node sse-raw.mjs
import { createApp } from "../api/src/app.js";
import { loadConfig } from "../api/src/config.js";
import { createApi } from "./src/api.js";

const server = createApp({ config: loadConfig({ NODE_ENV: "test" }) }).listen(0);
await new Promise((r) => server.once("listening", r));
const baseUrl = `http://localhost:${server.address().port}`;
let token;
const api = createApi({ baseUrl, getToken: () => token });
token = (await api.register("ana@taskflow.test", "correct horse battery")).accessToken;

const ac = new AbortController();
const res = await fetch(baseUrl + "/v1/tasks/events", { headers: { Authorization: `Bearer ${token}` }, signal: ac.signal });
console.log(res.status, res.headers.get("content-type"));
const reading = (async () => {
  try { for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) process.stdout.write(JSON.stringify(chunk) + "\n"); } catch {}
})();
const t = await api.createTask({ title: "Write ch15" });
await api.updateTask(t.id, { status: "done" });
await new Promise((r) => setTimeout(r, 100));
ac.abort();
await reading;
server.close();
