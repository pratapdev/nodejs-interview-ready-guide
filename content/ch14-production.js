// Chapter 14 — Production Readiness & Deployment
COURSE.register({
  id: "ch14",
  title: "Production Readiness & Deployment",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-114</p>
    <p>We're moving TaskFlow from "runs on my laptop" to containers behind a load balancer. Last week's incident review found: (1) our logs are free text, so nobody could find all the lines for the failing request; (2) the load balancer's <code>/health</code> check said "ok" while the database was down; (3) every deploy drops a few requests with "connection reset"; (4) the container image is 1.2 GB and runs as root; (5) a migration renamed a column and the old pods crashed mid-deploy, and we had no rollback plan. Fix the API side in <code>project/api</code> and give me the checklist for the rest.</p>`,
  intro: `<p>"Is it production ready?" is a senior interview favourite because it has no single answer: it tests whether you've been on call. This chapter covers what interviewers probe: <b>structured logs and request ids</b>, the <b>metrics</b> and <b>traces</b> that tell you something is wrong, <b>liveness vs readiness</b> health checks, <b>graceful shutdown</b> on SIGTERM, <b>config and Docker</b> basics, and <b>CI/CD with safe migrations and rollback</b>. <code>project/api</code> gets JSON logs, <code>/health/live</code> + <code>/health/ready</code>, graceful shutdown and a Dockerfile. Every Node example ran on Node 22.23.4; output is pasted as printed (times and ids differ on your machine). Docker and Kubernetes snippets are labelled: Docker isn't installed on the machine this course was built on, so they were not run.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "observability",
      title: "Observability: structured logs, request ids, metrics and traces",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "Three API instances write these log lines. A user reports \"my task save failed at 14:02\". Which logging style lets you find every line for that one request fastest?",
          code: `// A
console.log("Saving task for user " + userId + "...");
console.log("Error!!! " + err);

// B
{"time":"2026-12-14T14:02:11Z","level":"error","msg":"task save failed",
 "requestId":"93958d53-…","userId":42,"path":"/v1/tasks","status":500}`,
          options: ["A: humans read logs, so plain sentences are clearest", "B: JSON with a <code>requestId</code> field you can filter on across all instances", "Either: grep works the same on both", "Neither: you need a debugger in production"], answer: 1,
          explain: `<b>B.</b> A log platform (CloudWatch, Loki, Elasticsearch, Datadog…) parses JSON into fields, so you can query <code>requestId = "93958d53-…"</code> or <code>status >= 500 AND path = "/v1/tasks"</code> across every instance. Free text needs fragile regexes, and the line in A doesn't even say which request it belongs to. The user's error response already carries the same <code>requestId</code> (Problem Details from ch07), so support can paste it straight into the search.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>When production breaks, you can't attach a debugger or add a <code>console.log</code> and redeploy. You only have what the system already records. <b>Observability</b> means you can answer "what is happening and why?" from the outside, using three kinds of signal: <b>logs</b>, <b>metrics</b> and <b>traces</b>. Interviewers ask "how would you debug a slow endpoint in production?" to see whether you know which signal to reach for.</p>` },
        { type: "text", html: `<p>The three signals, in one sentence each:</p>
          <ul>
            <li><b>Logs</b>: timestamped events ("request finished", "payment failed"). Rich detail about <i>one</i> thing. Write them as <b>structured</b> logs: one JSON object per line, with fixed field names.</li>
            <li><b>Metrics</b>: numbers aggregated over time (requests per second, error rate, p95 latency, event-loop delay, memory). Cheap to store, great for dashboards and <b>alerts</b>. They tell you <i>that</i> something is wrong.</li>
            <li><b>Traces</b>: the path of one request through every service and database call, as a tree of timed <b>spans</b>. They tell you <i>where</i> the time went.</li>
          </ul>
          <p>A <b>request id</b> (also called a correlation id) ties them together: generated at the edge (or taken from the incoming <code>X-Request-Id</code>), put on every log line, returned in the response header and error body, and forwarded to downstream calls. In tracing, the W3C <code>traceparent</code> header plays the same role across services.</p>
          <p><b>Log levels</b> (<code>debug</code>, <code>info</code>, <code>warn</code>, <code>error</code>) let you turn noise down in production. Log to <b>stdout</b> and let the platform collect it; don't manage log files inside the app (a twelve-factor rule).</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You've used Sentry or the browser's Network tab: an error with a stack trace and the request that caused it. Structured logs are the server-side version, and a trace is the Network tab's waterfall, but spanning your API, the DB and other services. <b>Where it breaks:</b> in the browser you debug one user's session live; on the server you debug thousands of interleaved requests after the fact, so every line must carry its request id or it's useless.</p>` },
        { type: "diagram", html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:14px">
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>Metrics</b><br>error rate jumped to 8% at 14:02<br><i>→ something is wrong (alert fires)</i></div>
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>Traces</b><br>POST /v1/tasks: 2.1 s, 1.9 s in <code>INSERT tasks</code><br><i>→ where the time went</i></div>
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>Logs</b><br>requestId=93958d53 "SQLITE_BUSY: database is locked"<br><i>→ why it failed</i></div>
</div>`, caption: "Typical incident flow: a metric alert tells you something is wrong, a trace shows which step is slow, and the logs for that request id explain why." },
        { type: "code", lang: "node", label: "project/api/src/middleware/logger.js", code: `// One JSON line per request when the response finishes.
export function log(level, msg, fields = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields });
  (level === "error" ? console.error : console.log)(line);
}

export function logger(req, res, next) {
  const start = performance.now();
  res.on("finish", () => {
    log("info", "request", {
      requestId: req.id, method: req.method, path: req.originalUrl, status: res.statusCode,
      ms: Number((performance.now() - start).toFixed(1)), userId: req.user?.id, // never log tokens, passwords or bodies
    });
  });
  next();
}`, output: `{"time":"2026-12-14T16:59:41.303Z","level":"info","msg":"listening","port":3999,"nodeEnv":"development","pid":53280}
{"time":"2026-12-14T16:59:41.598Z","level":"info","msg":"request","requestId":"a4c53563-5276-4835-9cb8-c1887fb1d4c2","method":"GET","path":"/health/ready","status":200,"ms":8.5}
{"time":"2026-12-14T16:59:41.617Z","level":"info","msg":"request","requestId":"93958d53-3127-4481-970a-93b49c9e6d79","method":"GET","path":"/v1/tasks","status":401,"ms":2.7}`,
          note: `Output from starting the real <code>src/server.js</code> and calling two endpoints. Walkthrough: <code>res.on("finish")</code> fires after the response is sent, so the status and duration are final. <code>requestId</code> comes from the <code>requestId</code> middleware (ch06). <code>userId</code> is only there after <code>requireAuth</code>, so the 401 line has none (<code>JSON.stringify</code> drops <code>undefined</code>). In real projects use <b>pino</b>: same idea, faster, with levels, child loggers and redaction built in.` },
        { type: "text", html: `<p><b>Getting the request id everywhere without passing <code>req</code> around.</b> The service and repository layers don't see <code>req</code>. Node's <code>AsyncLocalStorage</code> (from <code>node:async_hooks</code>) keeps a value for the whole async chain started inside <code>als.run()</code>, even across <code>await</code> and timers. Logging libraries and OpenTelemetry use it for exactly this.</p>` },
        { type: "code", lang: "node", label: "als.mjs", code: `import { AsyncLocalStorage } from "node:async_hooks";

const als = new AsyncLocalStorage();
const log = (msg) => console.log(JSON.stringify({ requestId: als.getStore()?.requestId, msg }));

async function loadTasks() {          // deep in the service: no req passed in
  await new Promise((r) => setTimeout(r, als.getStore().requestId === "req-A" ? 20 : 5));
  log("loaded tasks");
}

for (const id of ["req-A", "req-B"]) {
  als.run({ requestId: id }, async () => { log("start"); await loadTasks(); log("end"); });
}`, output: `{"requestId":"req-A","msg":"start"}
{"requestId":"req-B","msg":"start"}
{"requestId":"req-B","msg":"loaded tasks"}
{"requestId":"req-B","msg":"end"}
{"requestId":"req-A","msg":"loaded tasks"}
{"requestId":"req-A","msg":"end"}`, note: `The two "requests" interleave (B finishes first), yet every line has the right id. In Express you'd call <code>als.run({ requestId: req.id }, next)</code> in a middleware.` },
        { type: "text", html: `<p><b>Metrics worth having from day one</b> (often called the RED method: Rate, Errors, Duration): requests per second, error rate (5xx), latency percentiles (p50/p95/p99, not just the average), plus Node-specific ones: <b>event-loop delay</b> (<code>perf_hooks.monitorEventLoopDelay()</code>, ch13), heap used, and pool/queue sizes. They're usually exposed on a <code>/metrics</code> endpoint in Prometheus format (with <code>prom-client</code>) or pushed via <b>OpenTelemetry</b>, the vendor-neutral standard for metrics and traces. OpenTelemetry's Node SDK auto-instruments <code>http</code>, Express and common DB drivers, so you get spans without editing every handler.</p>` },
        { type: "code", run: true, lang: "js", label: "Redact secrets before logging (pure JS)", code: `const SECRET = /pass(word)?|token|authorization|secret|cookie/i;
function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET.test(k) ? "[REDACTED]" : redact(v)]));
  return value;
}
const entry = { msg: "login failed", email: "ana@taskflow.test",
  body: { password: "hunter2" }, headers: { authorization: "Bearer abc.def.ghi", "user-agent": "curl/8" } };
console.log(JSON.stringify(redact(entry), null, 2));`, output: `{
  "msg": "login failed",
  "email": "ana@taskflow.test",
  "body": {
    "password": "[REDACTED]"
  },
  "headers": {
    "authorization": "[REDACTED]",
    "user-agent": "curl/8"
  }
}`, note: "Logs are copied to many systems and kept for months, so a leaked token in a log is a leaked token. Better still: don't log bodies or auth headers at all; redaction is the safety net. Email may also count as personal data under your privacy rules." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Free-text logs with no request id: you can't group lines by request across instances.",
          "Logging whole request bodies or the <code>Authorization</code> header: passwords and tokens end up in the log store (OWASP Logging Cheat Sheet: never log secrets).",
          "Only watching the average latency: a fine average can hide a terrible p99.",
          "Writing log files inside the container: they vanish with it and fill the disk. Log to stdout.",
          "<code>debug</code> level on in production: costs money and hides the important lines.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "A user says the API was slow for them 10 minutes ago. How do you investigate in production?",
          short: `<p>I start with metrics: is p95 latency or the error rate up for everyone or one endpoint, and did it line up with a deploy or a traffic spike? Then I take the request id from their error response or find their requests in the logs by user id and time, and open the trace to see which span was slow: the DB, an external API, or our own code. If it's our code, I check event-loop delay and CPU, since one blocking handler slows everyone. Without request ids and traces you're guessing, so those are the first things I'd add.</p>`,
          wrong: `<p>"I'd add console.logs and redeploy." That changes the system you're debugging and loses the incident's data. You need the signals in place before the incident.</p>`,
          followup: "What would you alert on? (Symptoms users feel: error rate and latency SLOs, not CPU at 70%.)" },
        { type: "bughunt", html: "Logs from this middleware are useless during incidents and once leaked a customer's password. Find two problems.",
          code: `app.use((req, res, next) => {
  console.log(\`\${new Date()} \${req.method} \${req.url} body=\${JSON.stringify(req.body)}\`);
  next();
});`, hint: "What does the line contain, and what doesn't it?",
          answer: `<p>(1) It logs the full body, so <code>POST /v1/auth/login</code> writes the password into the logs. Log only safe fields, and redact as a safety net. (2) It's free text with no request id, status or duration: it logs when the request <i>starts</i>, so you don't know how it ended. Log once on <code>res.on("finish")</code> as JSON with <code>requestId</code>, <code>status</code> and <code>ms</code>. (Also: it runs before <code>express.json()</code>? Then <code>req.body</code> is <code>undefined</code> anyway.)</p>` },
        { type: "exercise", kind: "guided", title: "Add the request id to error logs", html: `<p>Open <code>project/api/src/middleware/errors.js</code>. Make sure every 5xx is logged as one JSON line with <code>requestId</code> and the stack, using the <code>log()</code> helper. Then force a 500 (temporarily throw in a route) and find the line by the <code>requestId</code> from the response body.</p>`,
          solution: `if (status >= 500) log("error", err.message, { requestId: req.id, stack: err.stack });`, output: `{"time":"…","level":"error","msg":"boom","requestId":"…same id as the response body…","stack":"Error: boom\\n    at …"}` },
        { type: "exercise", kind: "independent", title: "Request context with AsyncLocalStorage", html: `<p>Write a middleware <code>requestContext</code> that runs the rest of the request inside <code>als.run({ requestId: req.id }, …)</code>, and change <code>log()</code> to add <code>requestId</code> from the store automatically when the caller didn't pass one. Prove it by logging from the task service without passing <code>req</code>.</p>`,
          solution: `import { AsyncLocalStorage } from "node:async_hooks";
export const als = new AsyncLocalStorage();
export const requestContext = (req, res, next) => als.run({ requestId: req.id }, next);
export function log(level, msg, fields = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, requestId: als.getStore()?.requestId, ...fields });
  (level === "error" ? console.error : console.log)(line);
}
// mount right after requestId: app.use(requestId); app.use(requestContext);` },
        { type: "quiz", questions: [
          { q: "Which signal tells you <i>where</i> the time went in one slow request across services?", options: ["Logs", "Metrics", "Traces", "Heap snapshots"], answer: 2, explain: "A trace is a tree of timed spans for one request, across services and DB calls." },
          { q: "Why log JSON instead of sentences?", options: ["It's smaller", "Log platforms can filter and aggregate by field (requestId, status, path)", "Node requires it", "It's encrypted"], answer: 1, explain: "Structured fields make queries like <code>status >= 500 AND path = …</code> possible across all instances." },
          { q: "What does <code>AsyncLocalStorage</code> give you?", options: ["A per-request value available across awaits without passing it down", "Thread-local storage on the libuv pool", "Encrypted storage for secrets", "A cache shared across instances"], answer: 0, explain: "It carries a store through the async chain started in <code>run()</code>, within one process." },
          { q: "What should an alert usually fire on?", options: ["CPU above 50%", "Every single error log line", "User-facing symptoms: error rate or latency over the target", "Heap used above 100 MB"], answer: 2, explain: "Alert on symptoms users feel (SLOs); use causes like CPU on dashboards for diagnosis." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Logs say why, metrics say that, traces say where.",
          "One JSON line per event, to stdout, with a request id on every line.",
          "Return the request id to the client so support can find the logs.",
          "Never log passwords, tokens, cookies or full bodies; redact as a safety net.",
          "Track rate, errors, p95/p99 latency and event-loop delay; alert on user-facing symptoms.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Explain logs vs metrics vs traces with one example each",
          "Write a request-logging middleware that logs JSON on finish",
          "Use AsyncLocalStorage to carry a request id into the service layer",
          "Name three things that must never appear in logs",
        ] },
        { type: "refs", links: [
          { title: "Node.js: AsyncLocalStorage", url: "https://nodejs.org/api/async_context.html#class-asynclocalstorage" },
          { title: "Node.js: perf_hooks.monitorEventLoopDelay", url: "https://nodejs.org/api/perf_hooks.html#perf_hooksmonitoreventloopdelayoptions" },
          { title: "OpenTelemetry: JavaScript / Node.js", url: "https://opentelemetry.io/docs/languages/js/" },
          { title: "W3C Trace Context (traceparent)", url: "https://www.w3.org/TR/trace-context/" },
          { title: "OWASP Logging Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "health-checks",
      title: "Health checks: liveness vs readiness",
      priority: "Must know",
      crash: true,
      minutes: 13,
      blocks: [
        { type: "predict", question: "TaskFlow's liveness probe checks the database. The database goes down for 2 minutes. What does Kubernetes do?",
          code: `app.get("/health/live", async (req, res) => {
  await db.query("SELECT 1");          // throws while the DB is down
  res.json({ status: "ok" });
});
// livenessProbe: GET /health/live every 10 s, restart after 3 failures`,
          options: ["Nothing: the probe just reports the DB is down", "Restarts every API pod, again and again, though restarting can't fix the database", "Stops sending traffic to the pods until the DB is back", "Scales the database up"], answer: 1,
          explain: `<b>It restarts all the pods</b>, repeatedly. A failing <b>liveness</b> probe means "this process is broken, kill it". Restarting can't fix a database outage, and now pods are also cold-starting and reconnecting at once, which can make the recovery worse. Dependency checks belong in the <b>readiness</b> probe, whose failure only means "don't send me traffic right now".` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Load balancers and orchestrators (Kubernetes, ECS, a cloud load balancer) decide two things using your health endpoints: <b>should I restart this process?</b> and <b>should I send it traffic?</b> One endpoint can't answer both well. Mixing them up causes restart storms or traffic sent to pods that can't serve it. It's a very common senior interview question.</p>` },
        { type: "table", head: ["Probe", "Question it answers", "On failure", "Should check"], rows: [
          ["<b>Liveness</b>", "Is this process stuck beyond repair?", "Restart the container", "Only the process itself: can it answer HTTP at all? No dependency checks"],
          ["<b>Readiness</b>", "Can it serve requests right now?", "Remove from the load balancer (no restart)", "Critical dependencies (DB ping with a short timeout), not shutting down, warm-up done"],
          ["<b>Startup</b> (Kubernetes)", "Has it finished starting?", "Keep waiting; liveness/readiness don't run until it passes", "Slow start work: migrations, cache warm-up"],
        ] },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Think of a React route guard vs a full page reload. Readiness is the guard: "not now, show something else" (send traffic elsewhere). Liveness is the reload: drastic, only when the app is truly wedged. You wouldn't reload the whole app because one API call failed. <b>Where it breaks:</b> on a server, the "reload" hits every replica at once if they all share the failing check.</p>` },
        { type: "code", lang: "node", label: "project/api/src/app.js (excerpt)", code: `app.get(["/health", "/health/live"], (req, res) => res.json({ status: "ok" })); // liveness: no DB check
app.get("/health/ready", (req, res) => {     // readiness: should the load balancer send traffic here?
  let ok = false;
  try { ok = ready(); } catch {}             // a throwing check means "not ready", never a 500 crash
  res.status(ok ? 200 : 503).json({ status: ok ? "ready" : "not ready" });
});

// src/server.js passes the real check:
const ready = () => !shuttingDown && db.prepare("SELECT 1 AS ok").get().ok === 1;`, output: `$ npm test   (test/health.test.js)
✔ liveness is always 200; readiness follows ready()
✔ a throwing readiness check is 503, not 500`,
          note: "<code>ready</code> is injected into <code>createApp</code> (same seam as the repos, D17), so the test flips it without a real database. The old <code>/health</code> path stays as an alias for liveness so existing checks keep working. Health endpoints sit before <code>requireAuth</code>: probes don't carry tokens. Keep their response minimal (no versions or hostnames) if they're reachable from the internet." },
        { type: "code", lang: "bash", label: "Kubernetes probes (reference, not run here)", code: `livenessProbe:
  httpGet: { path: /health/live, port: 3000 }
  periodSeconds: 10
  failureThreshold: 3
readinessProbe:
  httpGet: { path: /health/ready, port: 3000 }
  periodSeconds: 5
  failureThreshold: 2` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Checking the database (or any dependency) in the liveness probe: one DB blip restarts every pod.",
          "One <code>/health</code> that always returns 200: traffic goes to pods that can't reach the DB or are shutting down.",
          "A readiness check with no timeout: a hung DB makes the probe hang instead of failing fast.",
          "Readiness that checks non-critical dependencies (an email provider): the whole API goes out of rotation for an optional feature.",
          "Health endpoints behind auth or rate limiting: probes fail for the wrong reason.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What's the difference between liveness and readiness probes, and what would you check in each?",
          short: `<p>Liveness answers "is this process broken beyond repair?", and failing it gets the container restarted, so it should only check that the process can respond, no dependencies. Readiness answers "can I take traffic right now?", and failing it just takes the pod out of the load balancer, so it checks critical dependencies like a fast DB ping, and returns 503 while starting up or shutting down. Checking the DB in liveness turns a database blip into a restart storm.</p>`,
          wrong: `<p>"They're the same, both just return 200." Or "liveness checks the DB so we restart when it's down": restarts don't fix the DB.</p>`,
          followup: "What does a startup probe add? (It holds off liveness during slow starts so a slow boot isn't killed.)" },
        { type: "exercise", kind: "guided", title: "Readiness during warm-up", html: `<p>Imagine TaskFlow loads a 5-second cache at startup. Change <code>server.js</code> so <code>ready()</code> returns false until warm-up finishes. Hint: a <code>let warm = false</code> flag set after the warm-up promise resolves.</p>`,
          solution: `let warm = false;
warmUp().then(() => { warm = true; });
const ready = () => warm && !shuttingDown && db.prepare("SELECT 1 AS ok").get().ok === 1;` },
        { type: "exercise", kind: "independent", title: "Readiness with a timeout", html: `<p>With an async database (Postgres pool), a hung DB would make the probe hang. Write <code>async function ready()</code> that fails if <code>pool.query("SELECT 1")</code> takes over 1 second. Change the route to <code>await</code> it.</p>`,
          solution: `async function ready() {
  if (shuttingDown) return false;
  await Promise.race([
    pool.query("SELECT 1"),
    new Promise((_, reject) => setTimeout(() => reject(new Error("db ping timeout")), 1000).unref()),
  ]);
  return true;
}
app.get("/health/ready", async (req, res) => {
  let ok = false;
  try { ok = await ready(); } catch {}
  res.status(ok ? 200 : 503).json({ status: ok ? "ready" : "not ready" });
});` },
        { type: "quiz", questions: [
          { q: "What happens when a <b>readiness</b> probe fails?", options: ["The container restarts", "The pod stops receiving traffic but keeps running", "The node is drained", "Nothing"], answer: 1, explain: "Readiness controls traffic; liveness controls restarts." },
          { q: "Where should a database ping go?", options: ["Liveness", "Readiness", "Both", "Neither, ever"], answer: 1, explain: "A dependency outage should take the pod out of rotation, not restart it." },
          { q: "What status should readiness return when not ready?", options: ["200 with <code>{ok:false}</code>", "404", "503", "500"], answer: 2, explain: "Probes look at the status code; 503 Service Unavailable is the conventional signal." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Liveness failure = restart; readiness failure = no traffic.",
          "Liveness checks only the process; never dependencies.",
          "Readiness checks critical dependencies with a short timeout and flips to 503 on shutdown.",
          "Startup probes protect slow boots from liveness kills.",
          "Health endpoints: no auth, no rate limit, minimal response.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Explain what an orchestrator does when each probe fails",
          "Implement /health/live and /health/ready in Express",
          "Explain why a DB check in liveness causes restart storms",
        ] },
        { type: "refs", links: [
          { title: "Kubernetes: Liveness, readiness and startup probes", url: "https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/" },
          { title: "Kubernetes: Configure probes", url: "https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "graceful-shutdown",
      title: "Graceful shutdown: SIGTERM, draining and timeouts",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "During a deploy the platform stops the old process. This server has no signal handlers. What happens to a request that's halfway through?",
          code: `const server = http.createServer(handler);   // handler takes 300 ms
server.listen(3000);
// deploy: platform sends SIGTERM to the old process`,
          options: ["Node waits for it to finish, then exits", "The process exits right away; the client gets a connection reset", "Node finishes it on another thread", "SIGTERM is ignored by default"], answer: 1,
          explain: `<b>It dies mid-request.</b> With no listener, SIGTERM's default action terminates the process immediately. The client sees "socket hang up" / ECONNRESET, and any work half-done (a write without a transaction) stays half-done. That's the "few requests dropped on every deploy" from the ticket. You fix it by handling SIGTERM yourself.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Every deploy, scale-down and node maintenance stops processes. Docker (<code>docker stop</code>) and Kubernetes send <b>SIGTERM</b>, wait a grace period (Docker 10 s, Kubernetes 30 s by default), then send <b>SIGKILL</b>, which can't be caught. Graceful shutdown means: use that grace period to finish what you started and leave cleanly. Interviewers ask it to see whether you've deployed something that serves real traffic.</p>` },
        { type: "text", html: `<p>A <b>signal</b> is a message from the OS to a process. SIGTERM = "please stop", SIGINT = Ctrl+C, SIGKILL = "stop now" (no handler runs). The steps, in order:</p>
          <ol>
            <li><b>Fail readiness</b> so the load balancer stops sending new requests.</li>
            <li><b>Stop accepting</b> new connections: <code>server.close()</code>. Its callback runs when all existing connections have ended.</li>
            <li><b>Let in-flight requests finish</b>. Tell keep-alive clients to drop the socket (<code>Connection: close</code>) and close idle sockets (<code>server.closeIdleConnections()</code>), or <code>close()</code> can wait on idle connections.</li>
            <li><b>Release resources</b>: DB pools, queue consumers, timers.</li>
            <li><b>Exit</b>, with a <b>forced-exit timer</b> as a safety net, shorter than the platform's grace period.</li>
          </ol>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like a component's cleanup in <code>useEffect</code> or Angular's <code>ngOnDestroy</code>: unsubscribe, clear intervals, abort fetches. Shutdown is the cleanup for the whole process. <b>Where it breaks:</b> the browser waits for your cleanup; the OS doesn't. If you're not done before the grace period ends, SIGKILL wins.</p>` },
        { type: "stepper", title: "Graceful shutdown of one TaskFlow instance", note: "What the load balancer, the server and the in-flight request do at each step.",
          steps: [
            { label: "Serving", html: "Normal traffic. Readiness answers 200.", lanes: { "Load balancer": ["sends traffic"], "Server": ["accepting"], "Requests": ["POST /v1/tasks (in flight)"] } },
            { label: "SIGTERM arrives", html: "The handler sets <code>shuttingDown = true</code>. Readiness now answers 503, and new responses carry <code>Connection: close</code>.", lanes: { "Load balancer": ["next probe → 503"], "Server": ["shuttingDown = true"], "Requests": ["POST /v1/tasks (in flight)"] } },
            { label: "server.close()", html: "No new connections are accepted. <code>closeIdleConnections()</code> drops idle keep-alive sockets. The in-flight request keeps running.", lanes: { "Load balancer": ["stops routing here"], "Server": ["not accepting", "draining"], "Requests": ["POST /v1/tasks (in flight)"] } },
            { label: "Request finishes", html: "The response is sent with <code>Connection: close</code>, so the client closes the socket. No connections remain.", lanes: { "Load balancer": [], "Server": ["0 connections"], "Requests": ["201 sent ✔"] } },
            { label: "Cleanup and exit", html: "<code>close()</code>'s callback runs: close the DB, then let the event loop empty and exit with code 0. The forced-exit timer was <code>unref()</code>'d, so it doesn't keep the process alive.", lanes: { "Load balancer": [], "Server": ["db.close()", "exit 0"], "Requests": [] } },
            { label: "If something hangs", html: "A request that never ends (or a stuck socket) would block <code>close()</code> forever. After <code>SHUTDOWN_TIMEOUT_MS</code> the timer logs and exits with code 1, before the platform's SIGKILL.", lanes: { "Load balancer": [], "Server": ["timeout → exit 1"], "Requests": ["stuck request cut"] } },
          ] },
        { type: "code", lang: "node", label: "shutdown.mjs (simulates SIGTERM with process.emit; on Linux/macOS you can send a real one with kill)", code: `import http from "node:http";

const t0 = Date.now();
const log = (msg) => console.log(\`\${String(Date.now() - t0).padStart(4)} ms  \${msg}\`);

const server = http.createServer((req, res) => {
  log(\`start \${req.url}\`);
  setTimeout(() => { res.end("done"); log(\`finish \${req.url}\`); }, 300); // a 300 ms request
});

function shutdown(signal) {
  log(\`\${signal}: stop accepting, wait for in-flight\`);
  server.close(() => log("all requests finished, exiting"));
  server.closeIdleConnections();
  setTimeout(() => { log("forced exit"); process.exit(1); }, 5000).unref();
}
process.on("SIGTERM", shutdown);

server.listen(3998, async () => {
  const inFlight = fetch("http://localhost:3998/slow").then((r) => r.text());
  setTimeout(() => process.emit("SIGTERM", "SIGTERM"), 50); // simulate the orchestrator
  setTimeout(async () => {
    try { await fetch("http://localhost:3998/new"); }
    catch (e) { log(\`new request refused: \${e.cause.code}\`); }
  }, 100);
  log(\`in-flight got: \${await inFlight}\`);
});`, output: `  80 ms  start /slow
 114 ms  SIGTERM: stop accepting, wait for in-flight
 182 ms  new request refused: ECONNREFUSED
 394 ms  finish /slow
 407 ms  in-flight got: done
3419 ms  all requests finished, exiting`,
          note: `The in-flight request finished and the new one was refused: good. But look at the last line: <b>3.4 s</b> to exit. The socket became idle <i>after</i> we called <code>closeIdleConnections()</code>, and the client (fetch) kept it open for keep-alive. Fix: while shutting down, send <code>Connection: close</code> on every response. With that one line (<code>if (closing) res.setHeader("Connection", "close")</code>) the same run printed <code>400 ms  all requests finished, exiting</code>. TaskFlow's <code>server.js</code> does this with a <code>server.on("request")</code> listener.` },
        { type: "code", lang: "node", label: "project/api/src/server.js (shutdown part)", code: `let shuttingDown = false;
server.on("request", (req, res) => { if (shuttingDown) res.setHeader("Connection", "close"); });

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;                       // 1. readiness now answers 503
  log("info", "shutdown started", { signal });
  const force = setTimeout(() => {           // 4. safety net, below the platform's grace period
    log("error", "shutdown timed out, forcing exit");
    process.exit(1);
  }, config.shutdownTimeoutMs);
  force.unref();
  server.close(() => {                       // 2. stop accepting; runs when in-flight requests are done
    db.close();                              // 3. release resources last
    log("info", "shutdown complete");
    process.exitCode = 0;                    // let the event loop drain instead of process.exit()
  });
  server.closeIdleConnections();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);`, output: `{"time":"2026-12-14T17:00:15.146Z","level":"info","msg":"shutdown started","signal":"SIGTERM"}
{"time":"2026-12-14T17:00:15.150Z","level":"info","msg":"shutdown complete"}`,
          note: "Real run of <code>src/server.js</code> with <code>SHUTDOWN_TIMEOUT_MS</code> at its default of 10 s (validated at startup: <code>SHUTDOWN_TIMEOUT_MS=abc</code> exits 1 with \"must be a non-negative integer\"). Behind Kubernetes, the pod is removed from the endpoints at about the same time SIGTERM arrives, so a few requests may still be routed for a moment: add a short delay (or a <code>preStop</code> sleep) before <code>server.close()</code>. On Windows, Ctrl+C gives SIGINT; SIGTERM handlers don't run for <code>taskkill</code>." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "No SIGTERM handler: every deploy drops in-flight requests.",
          "Calling <code>process.exit()</code> immediately in the handler: same result, with extra steps.",
          "No forced-exit timeout: one stuck request keeps the process alive until SIGKILL, and you lose the cleanup logs.",
          "Running <code>npm start</code> as the container's main process: the signal may go to npm, not node, so your handler never runs. Run <code>node</code> directly (or use <code>--init</code>/tini).",
          "Forgetting keep-alive connections: <code>server.close()</code> waits on idle sockets unless you close them.",
          "Closing the DB before in-flight requests finish: they fail with \"pool is closed\".",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "How do you implement graceful shutdown in a Node.js API running in Kubernetes?",
          short: `<p>Listen for SIGTERM. First flip readiness to 503 so no new traffic is routed, and optionally wait a few seconds for endpoints to update. Then call <code>server.close()</code> to stop accepting connections, close idle keep-alive sockets and send <code>Connection: close</code> so in-flight requests can finish and clients drop the socket. When close's callback fires, stop queue consumers and close DB pools, then exit 0. Add an unref'd timer that force-exits a bit before the grace period (30 s default), so SIGKILL never cuts us off mid-cleanup. And run <code>node</code> as PID 1 directly, so the signal actually reaches it.</p>`,
          wrong: `<p>"<code>process.on('SIGTERM', () => process.exit(0))</code>." That's an immediate exit with a nicer exit code; in-flight requests still die.</p>`,
          followup: "What about long jobs, like a 2-minute export? (Don't run them in the request; use a queue with acks so an unfinished job is retried by another worker.)" },
        { type: "bughunt", html: "Deploys still drop requests and sometimes the DB file is left locked. Find the bugs.",
          code: `process.on("SIGTERM", async () => {
  await db.close();
  server.close();
  process.exit(0);
});`, hint: "Order, and what <code>server.close()</code> returns.",
          answer: `<p>(1) Wrong order: the DB is closed while requests are still running, so they fail. (2) <code>server.close()</code> doesn't wait (it takes a callback), so <code>process.exit(0)</code> runs right away and kills in-flight requests. (3) No timeout. Fix: set the flag, <code>server.close(() => { db.close(); ... })</code>, close idle connections, and an unref'd forced-exit timer.</p>` },
        { type: "exercise", kind: "guided", title: "Prove it with a slow route", html: `<p>Add a temporary <code>GET /slow</code> route to TaskFlow that waits 2 s. Start the server, call <code>/slow</code>, and press Ctrl+C (SIGINT) while it runs. You should see the response arrive and then <code>"shutdown complete"</code>. Then set <code>SHUTDOWN_TIMEOUT_MS=500</code> and repeat: you should see <code>"shutdown timed out, forcing exit"</code>.</p>`,
          solution: `app.get("/slow", async (req, res) => { await new Promise((r) => setTimeout(r, 2000)); res.json({ ok: true }); });` },
        { type: "exercise", kind: "independent", title: "Delay before close", html: `<p>Add a <code>SHUTDOWN_DELAY_MS</code> config (default 0, validated) and wait that long between flipping readiness and calling <code>server.close()</code>, so the load balancer sees the 503 first. Make sure the forced-exit timer still covers the whole thing.</p>`,
          solution: `function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  setTimeout(() => process.exit(1), config.shutdownTimeoutMs).unref(); // covers delay + drain
  setTimeout(() => {
    server.close(() => { db.close(); process.exitCode = 0; });
    server.closeIdleConnections();
  }, config.shutdownDelayMs);
}` },
        { type: "quiz", questions: [
          { q: "Which signal can't be handled by your code?", options: ["SIGTERM", "SIGINT", "SIGKILL", "SIGHUP"], answer: 2, explain: "SIGKILL ends the process immediately; no handler runs." },
          { q: "What does <code>server.close(cb)</code> do?", options: ["Kills all connections immediately", "Stops accepting new connections; <code>cb</code> runs when existing ones have ended", "Exits the process", "Closes the database"], answer: 1, explain: "It stops the listener and waits for open connections to end." },
          { q: "Why <code>unref()</code> the forced-exit timer?", options: ["So it runs faster", "So it doesn't keep the process alive if everything else finishes first", "So it runs on another thread", "It's required by Node"], answer: 1, explain: "An unref'd timer doesn't hold the event loop open; a clean drain exits without waiting for it." },
          { q: "Why can a container's Node app miss SIGTERM?", options: ["Node ignores SIGTERM", "It was started via <code>npm start</code>/a shell, which may not forward the signal", "Docker sends SIGINT", "Containers don't use signals"], answer: 1, explain: "Run node directly (exec form <code>CMD [\"node\", …]</code>) so it's PID 1 and receives the signal." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Platforms send SIGTERM, wait a grace period, then SIGKILL.",
          "Order: fail readiness → stop accepting → drain in-flight → close resources → exit.",
          "Handle keep-alive: closeIdleConnections plus Connection: close while draining.",
          "Always add an unref'd forced-exit timer shorter than the grace period.",
          "Run node as PID 1 so the signal reaches your handler.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "List the five shutdown steps in order",
          "Write a SIGTERM handler with server.close and a forced-exit timer",
          "Explain why keep-alive sockets can delay shutdown and how to fix it",
          "Explain why npm start as PID 1 is a problem",
        ] },
        { type: "refs", links: [
          { title: "Node.js: server.close()", url: "https://nodejs.org/api/http.html#serverclosecallback" },
          { title: "Node.js: server.closeIdleConnections()", url: "https://nodejs.org/api/http.html#servercloseidleconnections" },
          { title: "Node.js: Signal events", url: "https://nodejs.org/api/process.html#signal-events" },
          { title: "Kubernetes: Pod termination", url: "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination" },
          { title: "Express: Health checks and graceful shutdown", url: "https://expressjs.com/en/advanced/healthcheck-graceful-shutdown.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "config-docker",
      title: "Config, secrets and Docker basics",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "This Dockerfile works, but the ticket says the image is 1.2 GB, runs as root and reinstalls every package when you change one line of code. Which change fixes the reinstall problem?",
          code: `FROM node:22
WORKDIR /app
COPY . .
RUN npm install
CMD ["npm", "start"]`,
          options: ["Use <code>npm ci</code> instead of <code>npm install</code>", "Copy <code>package*.json</code> and install <i>before</i> copying the rest of the code", "Add <code>EXPOSE 3000</code>", "Use <code>CMD node src/server.js</code>"], answer: 1,
          explain: `<b>Layer caching.</b> Docker caches each instruction's result and reuses it until an input changes. <code>COPY . .</code> first means any code change invalidates the copy, so <code>npm install</code> runs again. Copy only <code>package.json</code> + <code>package-lock.json</code>, run <code>npm ci</code>, then copy the code: the install layer is reused until dependencies change. (<code>npm ci</code> is also right, for reproducible installs, but it's not what fixes caching.)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>The same image should run in staging and production, with only <b>config</b> changing. That's how you avoid "works in staging" surprises. Interviewers ask how you handle config and secrets, and expect you to read a Dockerfile and spot the problems.</p>` },
        { type: "text", html: `<p><b>Config</b> is everything that changes between environments: ports, DB URLs, secrets, feature flags. The <b>twelve-factor</b> rule: keep it in <b>environment variables</b>, not in code. TaskFlow already does the important part (ch07): <code>loadConfig()</code> reads <code>process.env</code> once, validates every value, and <b>refuses to start</b> on bad config (<i>fail fast</i>), so you find out at deploy time, not at 3 a.m.</p>
          <p><b>Secrets</b> (JWT key, DB password) are config that must never be in git, the image, or logs. Locally: a git-ignored <code>.env</code> loaded with <code>node --env-file=.env</code> (ch04). In production: the platform's secret store (Kubernetes Secrets, AWS Secrets Manager, Vault) injects them as env vars or files.</p>
          <p><b>Docker basics</b>: an <b>image</b> is a read-only package of your app plus its runtime, built from a <b>Dockerfile</b> in layers. A <b>container</b> is a running instance of an image. Build once, run anywhere with different env vars.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like <code>import.meta.env.VITE_API_URL</code> or Angular's <code>environment.prod.ts</code>, except that frontend values are baked in at <b>build</b> time and end up public in the bundle. On the server, config is read at <b>run</b> time, so one image serves every environment, and secrets stay private. <b>Where it breaks:</b> never put a server secret in a <code>VITE_</code>/frontend variable; it ships to every browser.</p>` },
        { type: "code", lang: "bash", label: "project/api/Dockerfile (not built here: no Docker on the course machine)", code: `FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY migrations ./migrations
USER node
ENV DB_PATH=/tmp/taskflow.db
EXPOSE 3000
# exec form: node is PID 1 and receives SIGTERM directly
CMD ["node", "src/server.js"]

# project/api/.dockerignore
node_modules
*.db
*.db-*
test
*.mjs
.env*` },
        { type: "table", head: ["Line", "Why"], rows: [
          ["<code>node:22-slim</code>", "Smaller base than the full image (fewer packages = smaller attack surface). Pin the major version; pin a digest for fully reproducible builds."],
          ["<code>COPY package*.json</code> → <code>npm ci</code> → <code>COPY src</code>", "Dependency layer is cached until the lockfile changes. <code>npm ci</code> installs exactly the lockfile; <code>--omit=dev</code> skips test tools."],
          ["<code>.dockerignore</code>", "Keeps local <code>node_modules</code>, databases and <code>.env</code> files out of the image (and out of the build context)."],
          ["<code>USER node</code>", "Don't run as root: a compromised process has fewer powers. The official Node images include a <code>node</code> user."],
          ["<code>CMD [\"node\", …]</code>", "Exec form, no shell, no npm: node gets SIGTERM (lesson 3)."],
          ["No secrets", "<code>JWT_SECRET</code> is passed at run time: <code>docker run -e JWT_SECRET=… </code> or the orchestrator's secret store."],
        ] },
        { type: "text", html: `<p><b>Multi-stage builds</b>: when you have a build step (TypeScript <code>tsc</code>, bundling), use one stage with dev dependencies to build, and copy only the output into a slim final stage. TaskFlow runs plain JS, so one stage is enough. SQLite in a container is a teaching shortcut: the file lives inside the container and disappears with it. In production you'd point <code>DB_PATH</code> at a mounted volume, or (more usually) use a managed Postgres.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "<code>COPY . .</code> before installing: every code change reinstalls all packages.",
          "No <code>.dockerignore</code>: local <code>node_modules</code> (built for your OS) and <code>.env</code> secrets end up in the image.",
          "Secrets in the Dockerfile (<code>ENV JWT_SECRET=…</code>) or committed <code>.env</code>: anyone with the image or repo has them.",
          "Running as root in the container.",
          "Reading <code>process.env</code> all over the code instead of one validated config module: typos become runtime bugs.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "How do you manage configuration and secrets for a Node.js service across environments?",
          short: `<p>One build artifact for all environments, with config in environment variables read at startup. I load and validate it in one module, with types, ranges and required values, and the app refuses to start if it's invalid. Secrets never go into git, images or logs: locally a git-ignored <code>.env</code> with <code>--env-file</code>, and in production the platform's secret manager injects them. I also plan for rotation, for example accepting two JWT keys during a key change.</p>`,
          wrong: `<p>"config.prod.json committed in the repo with the DB password." Secrets in git live forever in its history.</p>` },
        { type: "bughunt", html: "Find three problems in this Dockerfile.",
          code: `FROM node:latest
COPY . /app
WORKDIR /app
ENV JWT_SECRET=super-secret-key-1234567890-abcdefgh
RUN npm install
CMD npm start`, hint: "Reproducibility, secrets, signals, user.",
          answer: `<p>(1) <code>node:latest</code> changes under you: pin a version (<code>node:22-slim</code>). (2) The secret is baked into the image, visible to anyone who pulls it (<code>docker history</code>). Pass it at run time. (3) <code>COPY . </code> before install breaks layer caching and copies <code>.env</code>/<code>node_modules</code>; and <code>npm install</code> ignores the exact lockfile, use <code>npm ci</code>. (4) Shell-form <code>CMD npm start</code>: the signal goes to the shell/npm, not node, so graceful shutdown never runs. (5) Runs as root: add <code>USER node</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Read the config error", html: `<p>Run TaskFlow with a broken value and read the error: it should name the variable and exit with code 1 before listening.</p>`,
          solution: `$ SHUTDOWN_TIMEOUT_MS=abc node src/server.js
Invalid config:
  SHUTDOWN_TIMEOUT_MS must be a non-negative integer, got "abc"
$ echo $?
1` },
        { type: "exercise", kind: "independent", title: "Multi-stage Dockerfile for TypeScript", html: `<p>Suppose TaskFlow moved to TypeScript compiled with <code>tsc</code> into <code>dist/</code>. Write a two-stage Dockerfile: a build stage that installs all deps and runs <code>npm run build</code>, and a slim runtime stage with production deps only and <code>dist/</code>.</p>`,
          solution: `FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]` },
        { type: "quiz", questions: [
          { q: "Why validate config at startup?", options: ["It's faster", "Bad config fails the deploy immediately instead of failing a request hours later", "Docker requires it", "To encrypt it"], answer: 1, explain: "Fail fast: the new version never becomes ready, and the old one keeps serving." },
          { q: "Where should a production JWT secret come from?", options: ["The Dockerfile", "A committed .env file", "The platform's secret store, injected at run time", "A frontend env variable"], answer: 2, explain: "Never in images, git, or frontend bundles." },
          { q: "What does <code>npm ci --omit=dev</code> do?", options: ["Installs latest versions", "Installs exactly the lockfile, without devDependencies", "Runs tests", "Updates package.json"], answer: 1, explain: "Reproducible, smaller production install." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "One image, many environments: config in env vars, read and validated at startup.",
          "Secrets never in git, images or logs.",
          "Copy lockfile → npm ci → copy code, for layer caching.",
          "Slim pinned base, .dockerignore, USER node.",
          "Exec-form CMD with node so signals arrive.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Write a small production Dockerfile for an Express API",
          "Spot secrets, root and caching problems in a Dockerfile",
          "Explain build-time vs run-time config",
        ] },
        { type: "refs", links: [
          { title: "Docker: Containerize a Node.js application", url: "https://docs.docker.com/guides/nodejs/containerize/" },
          { title: "Docker: Build cache", url: "https://docs.docker.com/build/cache/" },
          { title: "Node.js: --env-file", url: "https://nodejs.org/api/cli.html#--env-fileconfig" },
          { title: "The Twelve-Factor App: Config", url: "https://12factor.net/config" },
          { title: "OWASP Secrets Management Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "cicd-migrations-rollback",
      title: "CI/CD, safe migrations and rollback",
      priority: "Should know",
      crash: false,
      minutes: 16,
      blocks: [
        { type: "predict", question: "A rolling deploy replaces 4 pods one at a time. The new version's migration runs first: <code>ALTER TABLE tasks RENAME COLUMN title TO name</code>. What happens to the 3 old pods still running?",
          code: `-- 004_rename_title.sql (runs before the new pods start)
ALTER TABLE tasks RENAME COLUMN title TO name;

-- old code, still serving traffic:
SELECT id, title, status FROM tasks WHERE owner_id = ?`,
          options: ["Nothing: old pods keep working", "Their queries fail (no column <code>title</code>) until they're replaced", "The migration waits for old pods to finish", "The database keeps both names"], answer: 1,
          explain: `<b>The old pods break.</b> During a rolling deploy, old and new code run <b>at the same time</b> against the <b>same</b> database. A rename is a breaking change for the old code. That's the ticket's mid-deploy crash. The fix is the <b>expand/contract</b> pattern: make every schema change compatible with both versions.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Deploying should be boring and reversible. Interviewers ask "how do you deploy a schema change with zero downtime?" and "how do you roll back?" because the honest answer involves the database, which you can't simply roll back like code.</p>` },
        { type: "text", html: `<p><b>CI</b> (continuous integration): every push runs the checks automatically: install with <code>npm ci</code>, lint, type-check, <code>npm test</code>, <code>npm audit</code>, build the image. <b>CD</b> (continuous delivery/deployment): the same, tested artifact is promoted to staging and then production, usually with a <b>rolling</b> deploy (replace instances gradually, readiness gates each one), <b>blue/green</b> (switch traffic between two full environments) or <b>canary</b> (send a small share of traffic to the new version first and watch the metrics).</p>
          <p><b>Rollback</b> for code is easy: redeploy the previous image tag. The database is the hard part, because data written by the new version stays. So schema changes use <b>expand/contract</b> (also called parallel change):</p>
          <ol>
            <li><b>Expand</b>: add the new thing, don't remove anything (add column <code>name</code>, nullable). Old code keeps working.</li>
            <li><b>Migrate</b>: deploy code that writes both, backfill old rows, then reads the new column.</li>
            <li><b>Contract</b>: once no running version uses the old column, a later release drops it.</li>
          </ol>
          <p>Every step is a separate, backward-compatible deploy, so you can roll back the code at any point. Run migrations as a separate step (a CI job or a one-off task) before the new code starts, not in every replica at once. TaskFlow runs them at startup because it's one SQLite file; with many replicas, use the migration tool's lock or a single job.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like changing a shared API contract between your React app and the backend: you don't rename a JSON field in one go, because old cached bundles in users' browsers still read it. You add the new field, ship the UI that reads it, then remove the old one. <b>Where it breaks:</b> a frontend can bust its cache; data written to a database can't be "un-deployed".</p>` },
        { type: "stepper", title: "Expand/contract: rename tasks.title → tasks.name with no downtime", note: "Each step is its own deploy; every step is safe to roll back.",
          steps: [
            { label: "Start", html: "v1 reads and writes <code>title</code>.", lanes: { "Schema": ["title"], "Running code": ["v1: title"] } },
            { label: "1. Expand", html: "Migration adds nullable <code>name</code>. v1 ignores it.", lanes: { "Schema": ["title", "name (nullable)"], "Running code": ["v1: title"] } },
            { label: "2. Dual write", html: "Deploy v2: writes both columns, still reads <code>title</code>. Backfill copies <code>title</code> into <code>name</code> for old rows, in batches. Rolling back to v1 is safe.", lanes: { "Schema": ["title", "name"], "Running code": ["v1 → v2: writes both"] } },
            { label: "3. Switch reads", html: "Deploy v3: reads <code>name</code>, still writes both. Rolling back to v2 is safe.", lanes: { "Schema": ["title", "name"], "Running code": ["v3: reads name"] } },
            { label: "4. Contract", html: "Deploy v4 (writes only <code>name</code>); a later migration drops <code>title</code>. Done.", lanes: { "Schema": ["name"], "Running code": ["v4: name"] } },
          ] },
        { type: "code", lang: "bash", label: ".github/workflows/ci.yml (reference sketch, not run here)", code: `name: ci
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: project/api } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: project/api/package-lock.json }
      - run: npm ci
      - run: npm test
      - run: npm audit --omit=dev --audit-level=high
      - run: docker build -t taskflow-api:\${{ github.sha }} .   # tag with the commit, never only "latest"` },
        { type: "table", head: ["Production-readiness checklist (TaskFlow)", "Where"], rows: [
          ["Config validated at startup, secrets from env/secret store", "<code>src/config.js</code> (ch07, ch10, ch14)"],
          ["JSON logs with request id, no secrets", "<code>src/middleware/logger.js</code>, <code>errors.js</code>"],
          ["Liveness and readiness endpoints", "<code>/health/live</code>, <code>/health/ready</code>"],
          ["Graceful shutdown with timeout", "<code>src/server.js</code>"],
          ["Security headers, CORS allowlist, auth rate limit", "<code>src/middleware/security.js</code> (ch11)"],
          ["Tests in CI with <code>npm ci</code>", "<code>npm test</code> (ch12)"],
          ["Timeouts and retries on outbound calls, idempotent POST", "<code>src/lib/retry.js</code>, <code>idempotency.js</code> (ch13)"],
          ["Container: slim pinned base, non-root, exec CMD", "<code>Dockerfile</code>"],
          ["Still to do in a real deploy", "metrics endpoint + alerts, tracing (OpenTelemetry), shared stores (Redis/Postgres) for rate limit and idempotency, backups"],
        ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Renaming or dropping a column in the same release as the code change: old instances break mid-deploy.",
          "Deploying <code>latest</code>: you can't tell what's running or roll back to an exact version. Tag images with the commit SHA.",
          "Assuming you can roll back by reverting a migration: \"down\" migrations lose data written since. Prefer roll-forward fixes and backward-compatible changes.",
          "Every replica running migrations at startup at the same time.",
          "Building a different artifact per environment: what you tested isn't what you ship.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "How do you deploy a breaking database schema change with zero downtime, and how would you roll back?",
          short: `<p>I avoid a breaking change in one step and use expand/contract instead. First add the new column or table without removing anything. Then deploy code that writes both and backfill in batches, then switch reads, and only in a later release drop the old column. Because each deploy is compatible with the previous version, rolling back is just redeploying the previous image. I don't rely on down migrations in production, since they can lose data written since. For big tables I watch for locking: add nullable columns, build indexes concurrently in Postgres, and backfill in batches.</p>`,
          wrong: `<p>"Put it in a maintenance window" or "run the down migration if it breaks". Both work against zero downtime, and down migrations can destroy new data.</p>`,
          followup: "How do migrations run with 4 replicas? (One job before rollout, or a tool with a DB lock; never all replicas racing.)" },
        { type: "exercise", kind: "guided", title: "Write the expand migration", html: `<p>Write <code>004_add_task_name.sql</code> for the first step of renaming <code>title</code> → <code>name</code> in TaskFlow (SQLite), including the backfill. Don't drop anything.</p>`,
          solution: `ALTER TABLE tasks ADD COLUMN name TEXT;
UPDATE tasks SET name = title WHERE name IS NULL;  -- for big tables: batch this in a job` },
        { type: "exercise", kind: "independent", title: "Plan a canary", html: `<p>Write a short plan (5–6 bullet points) for releasing TaskFlow v2 as a canary: what share of traffic, which metrics you'd watch and for how long, what triggers an automatic rollback, and what makes rollback safe.</p>`,
          solution: `<ul><li>Send 5% of traffic to v2 (load balancer weight or a separate deployment).</li><li>Watch for 15–30 min: 5xx rate, p95/p99 latency, event-loop delay, readiness failures, business metric (tasks created/min).</li><li>Automatic rollback if 5xx or p99 is clearly above v1 over the same window.</li><li>Increase to 25%, 50%, 100% with the same checks.</li><li>Rollback is safe because the schema change was expand-only (v1 still works with it) and both versions are idempotent for retried POSTs.</li></ul>` },
        { type: "quiz", questions: [
          { q: "During a rolling deploy, what's true?", options: ["Only new code runs", "Old and new code run at the same time against the same DB", "The DB is locked", "Traffic stops"], answer: 1, explain: "That's why every schema change must work with both versions." },
          { q: "What's the safe first step to rename a column?", options: ["RENAME COLUMN", "Add the new column, keep the old one", "Drop the old column", "Create a new database"], answer: 1, explain: "Expand first; contract in a later release." },
          { q: "How do you roll back application code most safely?", options: ["Hot-patch the running container", "Redeploy the previous image tag", "Run all down migrations", "Restart the pods"], answer: 1, explain: "Immutable, tagged images make rollback a redeploy." },
          { q: "What's a canary release?", options: ["A full second environment", "A small share of traffic goes to the new version first while you watch metrics", "A deploy at night", "A test suite"], answer: 1, explain: "Limits the blast radius of a bad release." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "CI runs npm ci, tests, audit and builds one tagged image; CD promotes that same image.",
          "Rolling deploys mean two versions share the DB: changes must be backward compatible.",
          "Expand → migrate → contract, each in its own release.",
          "Code rollback = redeploy previous tag; prefer roll-forward for data.",
          "Run migrations once, before rollout, not in every replica at once.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Explain rolling vs blue/green vs canary",
          "Plan a column rename with expand/contract",
          "Write a minimal CI workflow for a Node API",
          "Walk through TaskFlow's production-readiness checklist",
        ] },
        { type: "refs", links: [
          { title: "GitHub Actions: Building and testing Node.js", url: "https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing/building-and-testing-nodejs" },
          { title: "npm ci", url: "https://docs.npmjs.com/cli/commands/npm-ci" },
          { title: "Kubernetes: Rolling update deployment", url: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment" },
          { title: "PostgreSQL: CREATE INDEX CONCURRENTLY", url: "https://www.postgresql.org/docs/current/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY" },
          { title: "Express: Production best practices (performance and reliability)", url: "https://expressjs.com/en/advanced/best-practice-performance.html" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "Logs vs metrics vs traces?", a: "<p>Logs: why (detailed events). Metrics: that (aggregated numbers, alerts). Traces: where (timed spans of one request across services).</p>" },
    { q: "What is a request id for?", a: "<p>Ties every log line, the response (<code>X-Request-Id</code>, error body) and downstream calls of one request together, across instances.</p>" },
    { q: "How do you get the request id into the service layer without passing <code>req</code>?", a: "<p><code>AsyncLocalStorage</code>: <code>als.run({ requestId }, next)</code> in a middleware, <code>als.getStore()</code> anywhere in that async chain.</p>" },
    { q: "Three things never to log?", a: "<p>Passwords, tokens/Authorization headers/cookies, secrets (and usually full request bodies).</p>" },
    { q: "Liveness vs readiness?", a: "<p>Liveness fails → restart; checks only the process. Readiness fails → no traffic; checks critical deps, 503 while shutting down.</p>" },
    { q: "Why not check the DB in liveness?", a: "<p>A DB outage would restart every pod repeatedly, which can't fix the DB and slows recovery.</p>" },
    { q: "Graceful shutdown order?", a: "<p>Fail readiness → <code>server.close()</code> → drain in-flight (close idle, <code>Connection: close</code>) → close DB/consumers → exit, with an unref'd forced-exit timer.</p>" },
    { q: "Docker/Kubernetes default grace periods?", a: "<p><code>docker stop</code>: 10 s then SIGKILL. Kubernetes: <code>terminationGracePeriodSeconds</code> 30 s.</p>" },
    { q: "Why <code>CMD [\"node\", \"src/server.js\"]</code> rather than <code>CMD npm start</code>?", a: "<p>Exec form makes node PID 1, so it receives SIGTERM; npm/shell may not forward it.</p>" },
    { q: "Dockerfile layer-caching order?", a: "<p>Copy <code>package.json</code> + lockfile → <code>npm ci --omit=dev</code> → copy source.</p>" },
    { q: "Where do production secrets live?", a: "<p>Platform secret store, injected at run time. Never git, images, logs or frontend bundles.</p>" },
    { q: "Expand/contract?", a: "<p>Add new schema (expand) → dual-write + backfill → switch reads → drop old (contract), each a separate backward-compatible release.</p>" },
    { q: "Rolling vs blue/green vs canary?", a: "<p>Rolling: replace instances gradually. Blue/green: switch traffic between two full environments. Canary: small share of traffic first, watch metrics.</p>" },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "Why should a Node API log JSON to stdout?",
      short: `<p>JSON has fields the log platform can filter and aggregate, like requestId, status and path, across all instances. stdout lets the container platform collect and ship logs; the app doesn't manage files that would vanish with the container or fill its disk.</p>` },
    { level: "Beginner", priority: "Must know", q: "What happens to in-flight requests if a Node server has no SIGTERM handler?",
      short: `<p>SIGTERM's default action ends the process immediately, so in-flight requests are cut and clients see connection resets. Half-done work stays half-done unless it was in a transaction.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Design the health endpoints for TaskFlow.",
      short: `<p><code>/health/live</code> returns 200 if the process can answer, with no dependency checks, used for restarts. <code>/health/ready</code> pings the DB with a short timeout and returns 503 while starting, shutting down or when the DB is unreachable, used for routing. Both have no auth and minimal output. Optionally a startup probe for slow boots.</p>`,
      wrong: `<p>One <code>/health</code> that checks the DB, used for liveness: a DB blip restarts everything.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Review this Dockerfile: <code>FROM node:latest</code>, <code>COPY . .</code>, <code>RUN npm install</code>, <code>ENV API_KEY=…</code>, <code>CMD npm start</code>.",
      short: `<p>Pin a slim version. Copy the lockfile and run <code>npm ci --omit=dev</code> before copying the code, for caching and reproducible installs. Add a <code>.dockerignore</code>. Remove the secret and inject it at run time. Use exec-form <code>CMD ["node", …]</code> so signals reach node. Add <code>USER node</code>.</p>` },
    { level: "Intermediate", priority: "Must know", q: "How would you debug intermittent 5xx errors in production with no repro?",
      short: `<p>Metrics first: which endpoint, since when, correlated with a deploy, traffic or one instance? Then filter logs for those 5xx by status and path, take a request id, and read its trace to see which dependency or span failed. Check event-loop delay and memory on the affected instances. Form a hypothesis, add targeted logging or a test that reproduces it, then fix and confirm the metric recovers.</p>` },
    { level: "Senior", priority: "Must know", q: "Walk me through a zero-downtime deploy of TaskFlow, including a column rename.",
      short: `<p>CI builds one image tagged with the commit after tests and audit. The rename ships as expand/contract over several releases: add the column, dual-write and backfill, switch reads, drop later. Migrations run once as a job before rollout. The rolling deploy starts new pods, which only get traffic after readiness passes. Old pods get SIGTERM, fail readiness, drain in-flight requests and exit before the grace period. I watch error rate and latency, possibly as a canary first, and roll back by redeploying the previous tag, which is safe because every schema step is backward compatible.</p>` },
    { level: "Senior", priority: "Should know", q: "What would you add before calling TaskFlow production ready, beyond what's in the repo?",
      short: `<p>Metrics with dashboards and SLO-based alerts on error rate and latency, OpenTelemetry tracing, and log shipping with retention and redaction. Move the in-memory rate limit and idempotency stores to Redis or Postgres so they work across instances. A managed Postgres with backups and tested restores, secrets in a secret manager with rotation, dependency scanning in CI, resource limits, and a runbook and on-call rotation.</p>` },
  ],
});
