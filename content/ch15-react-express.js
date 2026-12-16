// Chapter 15 — React + Express Integration & Real-time
COURSE.register({
  id: "ch15",
  title: "React + Express Integration & Real-time",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-115</p>
    <p>The API is solid; now the React app has to use it. The last web prototype had every component calling <code>fetch</code> its own way, a "CORS error" every Monday when someone changed ports, the JWT sitting in <code>localStorage</code>, users stuck on a blank list after their token expired, a filter that sometimes showed the <i>previous</i> filter's results, and a "Mark done" checkbox that took a full second to tick. Product also wants teammates' changes to appear without refreshing. Please start <code>project/web</code> (React + Vite) with one API client, fix the dev setup, and add live updates on the API side.</p>`,
  intro: `<p>Full-stack interviews love the seam between the browser and your API, because that's where frontend developers think backend is magic and backend developers think the frontend is "just fetch". You already know React; this chapter is about the <b>contract</b>: one <b>API client</b> with loading/error/empty states, <b>CORS vs a dev proxy</b>, <b>auth in a SPA</b> (where the token lives and what happens on a 401), <b>pagination, filter races and optimistic updates</b>, and <b>real-time</b> with polling, Server-Sent Events and WebSockets. <code>project/web</code> is born (React 19 + Vite) and <code>project/api</code> gets an SSE endpoint. Every Node example ran on Node 22.23.4 with Express 5.3.0 and the output is pasted as printed (times and ids differ on your machine).</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "api-client",
      title: "One API client: base URL, errors and UI states",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "A component calls the API like this. The server answers <code>422</code> with a Problem Details body. What does the user see?",
          code: `async function addTask(title) {
  try {
    const res = await fetch("/v1/tasks", { method: "POST", body: JSON.stringify({ title }) });
    const task = await res.json();
    setTasks((t) => [...t, task]);
  } catch (err) {
    setError("Could not add task");
  }
}`,
          options: ["The error message, because the <code>catch</code> runs on 422", "A broken row: <code>fetch</code> doesn't reject on 4xx/5xx, so the error body is added as if it were a task", "Nothing: <code>res.json()</code> throws on error responses", "A CORS error, because there's no Content-Type"], answer: 1,
          explain: `<b>fetch only rejects on network failure</b> (DNS, connection refused, CORS block, abort). A 422 or 500 is a successful HTTP exchange: <code>res.ok</code> is <code>false</code> but nothing throws, so the Problem Details object (<code>{ title, status, errors }</code>) becomes a "task". There's a second bug too: no <code>Content-Type: application/json</code>, so <code>express.json()</code> leaves <code>req.body</code> undefined and the API answers 422 even for a good title. One client function fixes both, once, for every call.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Scattered <code>fetch</code> calls each forget something different: the auth header, <code>res.ok</code>, the JSON header, the base URL, the 401 handling. The interview question "how do you structure API calls in a React app?" is really asking whether you centralise that contract, and whether your UI has honest <b>loading, error and empty</b> states instead of a blank screen.</p>` },
        { type: "text", html: `<p>An <b>API client</b> is a small module that every component uses instead of calling <code>fetch</code> directly. TaskFlow's lives in <code>project/web/src/api.js</code> and owns five things:</p>
          <ul>
            <li><b>Base URL</b>: one place to say where the API is (<code>""</code> = same origin, which the dev proxy in lesson 2 makes possible).</li>
            <li><b>Headers</b>: <code>Content-Type</code> for JSON bodies, <code>Authorization: Bearer …</code> when logged in.</li>
            <li><b>Errors</b>: turn any non-2xx into a thrown <code>ApiError</code> that carries the status and the Problem Details body (the error shape from ch05/ch07), so components can show <code>errors[].field</code> messages.</li>
            <li><b>401</b>: call one <code>onUnauthorized</code> callback so the app logs out in one place (lesson 3).</li>
            <li><b>Cancellation</b>: pass an <code>AbortSignal</code> through, so a component can cancel a request it no longer needs (lesson 4).</li>
          </ul>
          <p>It has no React in it. That's deliberate: the same file runs in Node, so a test can check it against the real Express app (a <b>contract test</b>: if the API changes a status code or body shape, the test fails before the UI does).</p>` },
        { type: "callout", kind: "analogy", title: "Angular analogy", html: `<p>If you've used Angular's <code>HttpClient</code> with an interceptor that adds the token and a service per resource, this is the same idea without the framework: <code>createApi()</code> is the service, and <code>request()</code> is the interceptor chain squashed into one function. <b>Where it breaks:</b> <code>HttpClient</code> errors on 4xx/5xx by default and returns cancellable Observables; <code>fetch</code> does neither, so you write the <code>res.ok</code> check and the <code>AbortController</code> plumbing yourself.</p>` },
        { type: "diagram", html: `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:14px">
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">React component<br><code>api.createTask(dto)</code></div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>api.js request()</b><br>base URL · JSON · Bearer · signal</div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">Express API<br>201 task / 422 problem / 401</div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>api.js</b><br>2xx → data<br>401 → onUnauthorized()<br>else → throw ApiError</div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">Component state<br>loading · ready · empty · error</div>
</div>`, caption: "Every call goes through one request() function. Components only see data or an ApiError; they never check status codes or build headers themselves." },
        { type: "code", lang: "js", label: "project/web/src/api.js (core)", code: `export class ApiError extends Error {
  constructor(status, problem) {
    super(problem?.detail ?? problem?.title ?? \`HTTP \${status}\`);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;          // RFC 9457 body: title, detail, errors[], requestId
  }
}

export function createApi({ baseUrl = "", getToken = () => null, onUnauthorized = () => {}, fetch = globalThis.fetch } = {}) {
  async function request(method, path, { body, signal, headers = {} } = {}) {
    const h = { Accept: "application/json", ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    const token = getToken();
    if (token) h.Authorization = \`Bearer \${token}\`;
    const res = await fetch(baseUrl + path, { method, headers: h, signal, body: body === undefined ? undefined : JSON.stringify(body) });
    const isJson = (res.headers.get("content-type") ?? "").includes("json"); // json and problem+json
    const data = res.status === 204 || !isJson ? null : await res.json();
    if (!res.ok) {
      if (res.status === 401 && token) onUnauthorized(); // expired/invalid token: log out once, centrally
      throw new ApiError(res.status, data);
    }
    return data;
  }
  return {
    request,
    login: (email, password) => request("POST", "/v1/auth/login", { body: { email, password } }),
    createTask: (dto, { idempotencyKey = crypto.randomUUID() } = {}) =>
      request("POST", "/v1/tasks", { body: dto, headers: { "Idempotency-Key": idempotencyKey } }),
    updateTask: (id, patch) => request("PATCH", \`/v1/tasks/\${id}\`, { body: patch }),
    // listTasks, register, deleteTask, streamTasks: see the full file
  };
}`, note: `Walkthrough: <code>fetch</code> is injectable, so tests can pass a fake or the real one. <code>204 No Content</code> has no body, so calling <code>res.json()</code> on it would throw. The 401 callback only fires when we <i>sent</i> a token (a failed login is also 401, but that's "wrong password", not "session expired"). <code>createTask</code> sends an <code>Idempotency-Key</code> from ch13, so a retried POST can't create a duplicate.` },
        { type: "code", lang: "node", label: "project/web/test/client.test.js (contract test, excerpt)", code: `import { createApp } from "../../api/src/app.js";
import { createApi, ApiError } from "../src/api.js";

test("login, create, list with cursor, Problem Details errors, 401 → onUnauthorized", async (t) => {
  const { server, baseUrl } = await start();          // real Express app on listen(0)
  t.after(() => server.close());
  let token = null, expired = 0;
  const api = createApi({ baseUrl, getToken: () => token, onUnauthorized: () => { expired++; token = null; } });

  token = (await api.register("ana@taskflow.test", "correct horse battery")).accessToken;
  for (const title of ["a", "b", "c"]) await api.createTask({ title });
  const p1 = await api.listTasks({ limit: 2 });
  const p2 = await api.listTasks({ limit: 2, cursor: p1.page.nextCursor });
  assert.deepEqual([...p1.data, ...p2.data].map((x) => x.title), ["a", "b", "c"]);

  const bad = await api.createTask({ title: "" }).catch((e) => e);
  assert.ok(bad instanceof ApiError);
  assert.equal(bad.status, 422);
  assert.equal(bad.problem.errors[0].field, "title");

  token = "not-a-jwt";                                 // what an expired token looks like to the client
  await assert.rejects(api.listTasks(), { status: 401 });
  assert.equal(expired, 1);
});`, output: `$ cd project/web && npm test
# Subtest: login, create, list with cursor, Problem Details errors, 401 → onUnauthorized
ok 1 - login, create, list with cursor, Problem Details errors, 401 → onUnauthorized
# Subtest: SSE stream pushes only my task changes
ok 2 - SSE stream pushes only my task changes
# tests 2
# pass 2
# fail 0`, note: `Output trimmed to the result lines (the API's JSON request logs also print). The test imports the API's <code>createApp</code> directly, so no server has to be running and no port is fixed (ch12 pattern).` },
        { type: "text", html: `<p><b>UI states.</b> Every screen that loads data has at least four states, and each needs something on screen:</p>` },
        { type: "table", head: ["State", "When", "TaskFlow shows"], rows: [
          ["loading", "request in flight, no data yet", "\"Loading…\" (or a skeleton)"],
          ["error", "ApiError or network failure", "an alert with the Problem Details message, and a way to retry"],
          ["empty", "200 with <code>data: []</code>", "\"No tasks yet.\" plus the create form"],
          ["ready", "200 with rows", "the list, plus \"Load more\" if <code>nextCursor</code>"],
        ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Assuming <code>fetch</code> rejects on 404/500. Only network errors and aborts reject; always check <code>res.ok</code>.",
          "Sending JSON without <code>Content-Type: application/json</code>, so <code>express.json()</code> skips the body and <code>req.body</code> is <code>undefined</code>.",
          "Calling <code>res.json()</code> on a 204 or an HTML error page from a proxy (\"Unexpected token &lt;\").",
          "Hard-coding <code>http://localhost:3000</code> in components, so the build breaks in every other environment.",
          "Showing a blank list for loading, error <i>and</i> empty, so users can't tell \"no tasks\" from \"the API is down\".",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know",
          q: "How do you structure API calls in a React app that talks to an Express backend?",
          short: "One API client module that every component uses. It owns the base URL, JSON headers, the auth header, turning non-2xx responses into a typed error with the server's error body, and a single 401 handler that logs the user out. Components call functions like <code>api.createTask(dto)</code> and render loading, error, empty and ready states. Because the client has no React in it, I can contract-test it against the real API.",
          detail: "On top of that I'd usually use a data-fetching library (TanStack Query, SWR or RTK Query) for caching, deduplication, retries and refetch-on-focus; it calls the same client. The client also passes AbortSignals through and adds Idempotency-Keys to POSTs that may be retried.",
          wrong: "\"Each component calls fetch in a useEffect and catches errors.\" That misses that fetch doesn't throw on 4xx/5xx, duplicates the auth header everywhere, and has no single place to handle token expiry.",
          followup: "Where would retries go, and which requests is it safe to retry automatically?" },
        { type: "bughunt", html: `<p>The "Delete" button works but always shows "Something went wrong" even when the task is gone. Why?</p>`,
          code: `async function remove(id) {
  const res = await fetch(\`/v1/tasks/\${id}\`, { method: "DELETE", headers: auth() });
  const body = await res.json();
  if (!res.ok) throw new Error(body.detail);
  setTasks((t) => t.filter((x) => x.id !== id));
}`, hint: "What status does TaskFlow's DELETE return, and what's in its body?",
          answer: `<p>DELETE answers <b>204 No Content</b> with an empty body, so <code>res.json()</code> throws "Unexpected end of JSON input" before the <code>res.ok</code> check. The delete succeeded on the server; the UI just never removed the row. Fix: only parse JSON when the status isn't 204 and the <code>Content-Type</code> is JSON, which is exactly what <code>request()</code> does once for every call.</p>` },
        { type: "exercise", kind: "guided", title: "Show field errors from Problem Details", html: `<p>The API's 422 body looks like <code>{ "title": "Validation failed", "status": 422, "errors": [{ "field": "title", "message": "1-200 characters" }] }</code>. Write <code>messageFor(err)</code> that returns "title: 1-200 characters" (joined with ", " for several errors), falls back to <code>err.message</code> for other errors, and never throws when <code>problem</code> is <code>null</code> (for example a 502 HTML page from a proxy).</p>`,
          solution: `function messageFor(err) {
  const list = err.problem?.errors;
  if (Array.isArray(list) && list.length) return list.map((e) => \`\${e.field}: \${e.message}\`).join(", ");
  return err.message || "Something went wrong";
}` },
        { type: "exercise", kind: "independent", title: "Add a timeout to every request", html: `<p>A hung API leaves "Loading…" on screen forever. Add a default 10-second timeout to <code>request()</code> that still respects a caller's own <code>signal</code>. Hint: <code>AbortSignal.timeout(ms)</code> and <code>AbortSignal.any([...])</code> are both in browsers and Node 20+.</p>`,
          solution: `const timeoutSignal = AbortSignal.timeout(10_000);
const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
const res = await fetch(baseUrl + path, { method, headers: h, signal: combined, body: /* … */ });
// A timeout rejects with a DOMException named "TimeoutError"; a caller abort with "AbortError".
// Show "The server took too long" for the first, ignore the second (the component moved on).` },
        { type: "quiz", questions: [
          { q: "<code>await fetch(url)</code> gets a <code>500</code>. What happens?", options: ["It rejects with a TypeError", "It resolves; <code>res.ok</code> is false", "It retries automatically", "It resolves with <code>null</code>"], answer: 1, explain: "fetch resolves for any HTTP response. It rejects only for network-level failures and aborts." },
          { q: "Why keep the API client free of React?", options: ["React can't call fetch", "It can be unit- and contract-tested in Node and reused by any UI library", "Vite requires it", "It makes bundles smaller"], answer: 1, explain: "A plain module can be imported by node:test and run against the real Express app." },
          { q: "Which response must the client NOT call <code>res.json()</code> on?", options: ["201 with a JSON task", "422 <code>application/problem+json</code>", "204 No Content", "200 with <code>{ data: [] }</code>"], answer: 2, explain: "204 has no body, so parsing throws." },
          { q: "Why only call <code>onUnauthorized</code> when a token was sent?", options: ["To save a request", "A 401 from <code>/login</code> means wrong password, not an expired session", "Browsers drop the header", "Express sends 401 twice"], answer: 1, explain: "Logging out on a failed login attempt would be wrong; show the login error instead." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "One API client owns base URL, headers, auth, error parsing and 401 handling.",
          "<code>fetch</code> doesn't throw on 4xx/5xx: check <code>res.ok</code> and throw a typed error.",
          "Carry the Problem Details body on the error so forms can show field messages.",
          "Every data screen has loading, error, empty and ready states.",
          "Keep the client framework-free and contract-test it against the real API.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a <code>request()</code> wrapper that throws an <code>ApiError</code> with status and problem body",
          "Explain when <code>fetch</code> rejects and when it resolves",
          "Render four distinct states for a list screen",
          "Run <code>npm test</code> in <code>project/web</code> and read the contract test",
        ] },
        { type: "refs", links: [
          { title: "MDN: Using the Fetch API", url: "https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch" },
          { title: "MDN: Response.ok", url: "https://developer.mozilla.org/en-US/docs/Web/API/Response/ok" },
          { title: "MDN: AbortSignal.timeout()", url: "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static" },
          { title: "RFC 9457: Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/rfc/rfc9457" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 2
    {
      id: "cors-proxy",
      title: "CORS locally, the dev proxy, and production origins",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "React runs on <code>http://localhost:5173</code> (Vite), the API on <code>http://localhost:3000</code>. Vite is configured with <code>proxy: { \"/v1\": \"http://localhost:3000\" }</code> and the client calls <code>fetch(\"/v1/tasks\")</code>. Does the browser send a CORS preflight?",
          code: `// vite.config.js
server: { port: 5173, proxy: { "/v1": "http://localhost:3000" } }

// App
fetch("/v1/tasks", { headers: { Authorization: "Bearer …" } })`,
          options: ["Yes: the Authorization header always triggers a preflight", "No: the browser only talks to localhost:5173, which is the same origin; Vite forwards the request server-to-server", "Yes, but Vite answers it", "No, because GET never preflights"], answer: 1,
          explain: `CORS is a <b>browser</b> rule about the page's origin versus the URL it calls. <code>/v1/tasks</code> resolves to <code>http://localhost:5173/v1/tasks</code>: same scheme, host and port as the page, so it's a same-origin request and CORS doesn't apply at all. The Vite dev server then makes its own request to port 3000 from Node, where there is no same-origin policy. (Option A is half right: a cross-origin request with <code>Authorization</code> <i>would</i> be preflighted.)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"I got a CORS error" is the most common full-stack support question, and the classic wrong fix is <code>Access-Control-Allow-Origin: *</code> on everything. Interviewers ask about it to check you know CORS is a browser read-permission, not security for your API, and that you have a clean local setup and a clear production story.</p>` },
        { type: "text", html: `<p>Recap from ch05: an <b>origin</b> is scheme + host + port. A page may only <i>read</i> responses from other origins if the server opts in with <code>Access-Control-Allow-Origin</code>. "Non-simple" requests (JSON body, <code>Authorization</code>, PATCH/DELETE) first send an <code>OPTIONS</code> <b>preflight</b>. CORS is <b>not authentication</b>: curl, Postman and servers ignore it completely.</p>
          <p>You have two clean ways to connect a SPA to an API:</p>
          <ol>
            <li><b>Same origin (recommended when you can).</b> In development a <b>dev proxy</b> (Vite's <code>server.proxy</code>, or Create React App's old <code>proxy</code> field) forwards <code>/v1</code> to the API. In production a reverse proxy (nginx, a cloud load balancer, a CDN rule) serves the built React files and routes <code>/v1</code> to Express on the same domain. No CORS, no preflight round-trips, and cookies (if you use them) just work.</li>
            <li><b>Cross origin with an allowlist.</b> The SPA lives on <code>app.taskflow.example</code> and the API on <code>api.taskflow.example</code>. The API echoes only allowlisted origins (TaskFlow's <code>CORS_ORIGINS</code> from ch11) and answers preflights. Every non-simple request now costs an extra <code>OPTIONS</code> unless <code>Access-Control-Max-Age</code> caches it.</li>
          </ol>` },
        { type: "callout", kind: "analogy", title: "Angular analogy", html: `<p>Angular CLI has the same trick: <code>ng serve --proxy-config proxy.conf.json</code>. Vite's <code>server.proxy</code> is that file inlined into <code>vite.config.js</code>. <b>Where it breaks:</b> both proxies exist only in the dev server. <code>vite build</code> outputs static files with no proxy, so production needs its own answer (reverse proxy or CORS), or the first deploy fails with the error you thought you'd fixed.</p>` },
        { type: "stepper", title: "One request, two setups", note: "Click through: first with the dev proxy, then direct cross-origin.", steps: [
          { label: "Proxy: browser → Vite", html: "<p>The page at <code>localhost:5173</code> fetches <code>/v1/tasks</code>. Same origin: no preflight, no CORS headers needed.</p>", lanes: { "Browser": ["GET /v1/tasks", "Origin check: same"], "Vite :5173": [], "Express :3000": [] } },
          { label: "Proxy: Vite → Express", html: "<p>Vite (Node) forwards the request. Server-to-server: the same-origin policy doesn't exist here.</p>", lanes: { "Browser": ["waiting"], "Vite :5173": ["proxy GET /v1/tasks"], "Express :3000": ["200 JSON"] } },
          { label: "Proxy: response", html: "<p>Vite streams the response back. The browser sees a same-origin 200 and lets JS read it.</p>", lanes: { "Browser": ["200 ✓ readable"], "Vite :5173": ["pipe response"], "Express :3000": [] } },
          { label: "Direct: preflight", html: "<p>Without the proxy, <code>fetch('http://localhost:3000/v1/tasks')</code> with a Bearer header is cross-origin and non-simple, so the browser asks first.</p>", lanes: { "Browser": ["OPTIONS /v1/tasks", "Origin: http://localhost:5173", "Request-Headers: authorization"], "Vite :5173": [], "Express :3000": ["cors(): origin allowlisted?"] } },
          { label: "Direct: allowed", html: "<p>The origin is in <code>CORS_ORIGINS</code>, so the API answers 204 with the allow headers, then the real GET runs.</p>", lanes: { "Browser": ["GET /v1/tasks", "200 + Allow-Origin ✓"], "Vite :5173": [], "Express :3000": ["204 preflight", "200 JSON"] } },
          { label: "Direct: not allowed", html: "<p>Another origin: the API sends no allow headers. <b>The server still ran the handler</b> for simple requests; the browser just hides the response from JS and logs a CORS error.</p>", lanes: { "Browser": ["CORS error in console", "JS can't read body"], "Vite :5173": [], "Express :3000": ["no Allow-Origin header"] } },
        ] },
        { type: "code", lang: "js", label: "project/web/vite.config.js", code: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev proxy: the browser only talks to the Vite origin (localhost:5173); Vite forwards /v1 to the API.
// Same origin → no CORS preflight in development. In production serve the built app and the API
// behind one origin (reverse proxy), or allowlist the SPA origin with CORS_ORIGINS.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/v1": "http://localhost:3000" } },
});`, output: `$ cd project/web && npm install && npx vite build
dist/index.html                  0.29 kB │ gzip:  0.22 kB
dist/assets/index-su4_PI3Q.js  223.88 kB │ gzip: 70.32 kB
✓ built in 131ms`, note: `Run it: start the API (<code>cd project/api && npm start</code>), then <code>cd project/web && npm run dev</code>. The client uses <code>baseUrl = ""</code>, so every call is relative and goes through the proxy. The build output above is real (Vite 8, React 19); hashes and sizes change with the code.` },
        { type: "code", lang: "bash", label: "Production option A: one origin behind nginx (reference, not run)", code: `server {
  listen 443 ssl;
  server_name app.taskflow.example;
  root /srv/taskflow/web/dist;                       # vite build output
  location /v1/ { proxy_pass http://127.0.0.1:3000; } # API on the same origin
  location /    { try_files $uri /index.html; }        # SPA fallback for client-side routes
}`, note: `Option B instead: deploy the SPA anywhere and set <code>CORS_ORIGINS=https://app.taskflow.example</code> on the API. Express then needs no proxy, but every non-simple request pays a preflight (cached for <code>Access-Control-Max-Age</code> seconds).` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Fixing a CORS error with <code>Access-Control-Allow-Origin: *</code>, or echoing any <code>Origin</code> back. With credentials that lets any site read your users' data.",
          "Thinking CORS protects the API: it doesn't stop curl or a server, and for simple requests the handler already ran. Auth and CSRF defences do the protecting.",
          "Forgetting the dev proxy doesn't exist after <code>vite build</code>, then shipping a build that calls a relative <code>/v1</code> on a host with no API.",
          "Running CORS middleware after <code>requireAuth</code>, so the preflight (which never carries the token) gets a 401 and every call fails.",
          "Hard-coding the API URL instead of reading it from build-time config (<code>import.meta.env.VITE_API_URL</code>) when you do go cross-origin.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know",
          q: "Your React app shows a CORS error calling your Express API in development. How do you fix it, and what changes in production?",
          short: "First, CORS is the browser refusing to let my page read a cross-origin response; the API may have run fine. In dev I'd use the Vite (or Angular CLI) proxy so the browser only talks to its own origin. In production I'd either put the SPA and API behind one origin with a reverse proxy, or keep them separate and allowlist the exact SPA origin on the API, making sure preflight OPTIONS requests are answered before auth runs.",
          detail: "Same-origin is simpler: no preflights, and cookie-based auth works without SameSite=None. Cross-origin is fine for separately deployed frontends but needs an explicit allowlist, Vary: Origin, and Max-Age to limit preflight cost. Never reflect arbitrary origins with credentials.",
          wrong: "\"Add the cors package with default options\" (that sends Access-Control-Allow-Origin: * to everyone) or \"CORS protects my API from other sites\".",
          followup: "Why would the preflight fail with a 401 even though the token is correct?" },
        { type: "bughunt", html: `<p>Locally (with the proxy) everything works. In staging, where the SPA is on <code>app.staging…</code> and the API on <code>api.staging…</code>, every request fails with a CORS error, even though <code>CORS_ORIGINS</code> is set correctly. Find it.</p>`,
          code: `const app = express();
app.use(requestId);
app.use(logger);
app.use(express.json());
app.use("/v1/tasks", requireAuth(config), tasksRouter);
app.use(cors({ origins: config.corsOrigins }));
app.use(notFound);
app.use(errorHandler);`, hint: "What does the browser send first, and which middleware answers it?",
          answer: `<p><code>cors()</code> is mounted <b>after</b> the routes. The browser's <code>OPTIONS</code> preflight carries no <code>Authorization</code> header, so <code>requireAuth</code> throws 401 before CORS ever runs, and even real responses never get <code>Access-Control-Allow-Origin</code>. Locally the proxy hid it because nothing was cross-origin. Fix: mount <code>cors()</code> early, before auth (TaskFlow's <code>app.js</code> mounts it right after the security headers).</p>` },
        { type: "exercise", kind: "guided", title: "Prove it's same-origin", html: `<p>Start the API and <code>npm run dev</code> in <code>project/web</code>. Open DevTools → Network, log in, and click a <code>/v1/tasks</code> request. Write down: the request URL's origin, whether there's an <code>Origin</code> header, whether an <code>OPTIONS</code> request appears, and whether the response has <code>Access-Control-Allow-Origin</code>.</p>`,
          solution: `URL: http://localhost:5173/v1/tasks (the Vite origin, not :3000).
No OPTIONS request: same-origin requests are never preflighted.
No Access-Control-Allow-Origin on the response (the browser doesn't need it).
Chrome may still show an Origin header on the POST/PATCH (browsers send it on non-GET requests), but no CORS check uses it here.` },
        { type: "exercise", kind: "independent", title: "Make the build configurable", html: `<p>Product wants to host the SPA on a CDN at <code>app.taskflow.example</code> and the API at <code>api.taskflow.example</code>. Change <code>App.jsx</code> so the base URL comes from <code>import.meta.env.VITE_API_URL</code> (empty in dev, so the proxy still works), and list the API-side setting that must change.</p>`,
          solution: `// App.jsx
const api = createApi({ baseUrl: import.meta.env.VITE_API_URL ?? "", getToken: …, onUnauthorized: … });

// .env.production (read by vite build; VITE_ vars are PUBLIC, never put secrets here)
VITE_API_URL=https://api.taskflow.example

// API side
CORS_ORIGINS=https://app.taskflow.example
// The SSE stream and every Bearer request are now cross-origin and preflighted.` },
        { type: "quiz", questions: [
          { q: "Which pair is cross-origin?", options: ["<code>http://localhost:5173</code> and <code>http://localhost:5173/v1</code>", "<code>http://localhost:5173</code> and <code>http://localhost:3000</code>", "<code>https://a.com/x</code> and <code>https://a.com/y</code>", "None of these"], answer: 1, explain: "Different port means different origin; paths don't matter." },
          { q: "Why does Vite's proxy avoid CORS?", options: ["It adds Allow-Origin: *", "The browser only talks to the Vite origin; Vite calls the API server-to-server", "It disables the same-origin policy", "It converts requests to GET"], answer: 1, explain: "No cross-origin request ever happens in the browser." },
          { q: "After <code>vite build</code>, the dev proxy…", options: ["Is bundled into the JS", "Doesn't exist; production needs a reverse proxy or CORS", "Runs in a service worker", "Is replaced by Express automatically"], answer: 1, explain: "The build is static files. The proxy was a dev-server feature." },
          { q: "A preflight returns 401. The most likely cause is…", options: ["Wrong JWT secret", "Auth middleware runs before CORS and the OPTIONS request has no token", "The browser blocked cookies", "JSON body too large"], answer: 1, explain: "Preflights never carry credentials; answer them before auth." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "CORS is a browser read-permission, not API security.",
          "Dev: use the Vite/Angular proxy so the browser stays same-origin.",
          "Prod: one origin behind a reverse proxy, or an explicit CORS allowlist.",
          "Answer preflights before auth; send <code>Vary: Origin</code> and a <code>Max-Age</code>.",
          "The dev proxy disappears in the build: plan production routing on purpose.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Configure <code>server.proxy</code> in Vite and explain why it removes CORS",
          "Choose between same-origin and cross-origin deployment and say the trade-off",
          "Debug a CORS error by reading the preflight in DevTools",
          "Spot CORS middleware mounted after auth",
        ] },
        { type: "refs", links: [
          { title: "MDN: Cross-Origin Resource Sharing (CORS)", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS" },
          { title: "Vite: server.proxy", url: "https://vite.dev/config/server-options#server-proxy" },
          { title: "Vite: Env variables and modes", url: "https://vite.dev/guide/env-and-mode" },
          { title: "MDN: Same-origin policy", url: "https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 3
    {
      id: "spa-auth",
      title: "Auth in the SPA: where the token lives, 401s and expiry",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "TaskFlow's access token expires after 15 minutes. A user leaves the tab open over lunch and then clicks \"Add\". With the old prototype's code below, what do they see?",
          code: `useEffect(() => {
  fetch("/v1/tasks", { headers: { Authorization: "Bearer " + localStorage.token } })
    .then((r) => r.json())
    .then((body) => setTasks(body.data ?? []));
}, []);`,
          options: ["The login page, because the server redirects on 401", "An empty list and a broken app: the 401 Problem Details has no <code>data</code>, so <code>?? []</code> shows \"no tasks\"", "A CORS error", "The old tasks, because the token auto-refreshes"], answer: 1,
          explain: `An API never redirects a JSON client to a login page; it answers <b>401</b> with <code>WWW-Authenticate: Bearer</code> and a Problem Details body. This code doesn't check <code>res.ok</code>, finds no <code>data</code>, and silently shows an empty list: the "blank list after lunch" bug from the ticket. The fix is the client's central <code>onUnauthorized</code>: drop the token, go to login, and say why.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Where do you store the JWT in a SPA?" is a top-five full-stack question with no single right answer, and interviewers want the trade-off, not a slogan. They also ask what happens when the token expires mid-session, because a broken expiry flow is the most visible auth bug users ever see.</p>` },
        { type: "text", html: `<p>Three places a browser app can keep a token, and what each costs:</p>` },
        { type: "table", head: ["Where", "XSS can steal it?", "CSRF risk?", "Survives refresh?", "Notes"], rows: [
          ["JS memory (a variable / ref)", "Harder: script can still <i>use</i> the app while it runs, but can't read it from storage later", "No (sent by your code, not automatically)", "No", "TaskFlow's choice for the access token. Pair with a refresh cookie to survive reloads."],
          ["<code>localStorage</code> / <code>sessionStorage</code>", "Yes: any injected script can read and send it anywhere", "No", "Yes (session: per tab)", "OWASP advises against storing session identifiers here."],
          ["<code>HttpOnly; Secure; SameSite</code> cookie", "No: JS can't read it (but XSS can still make requests as the user)", "Yes, mitigated by SameSite + CSRF tokens", "Yes", "Best for a refresh token or a server session; easiest when SPA and API share an origin (lesson 2)."],
        ] },
        { type: "text", html: `<p>The common production pattern (taught in ch10, not built into TaskFlow yet): a short-lived <b>access token in memory</b> sent as <code>Authorization: Bearer</code>, plus a long-lived <b>refresh token in an HttpOnly cookie</b> scoped to <code>/v1/auth/refresh</code>. On page load or on a 401, the app calls refresh once; if that fails, it shows the login screen. None of this makes XSS harmless: an attacker running script in your page can act as the user while the tab is open. Storage choice limits <i>theft</i>; output encoding and CSP (ch11) prevent the XSS.</p>
          <p><b>Expiry in the UI.</b> The server is the only judge of a token. The client may read the JWT's <code>exp</code> claim to refresh a bit early (the payload is only base64url-encoded, <b>not encrypted</b>), but must still handle a 401 at any time: clocks drift, tokens get revoked, secrets rotate.</p>` },
        { type: "callout", kind: "analogy", title: "React/Angular analogy", html: `<p>In Angular you'd write an <code>HttpInterceptor</code> that catches 401, and a route guard that redirects to <code>/login</code>. In React the same jobs are the client's <code>onUnauthorized</code> callback and a top-level component that renders <code>&lt;Login&gt;</code> when there's no token. <b>Where it breaks:</b> a route guard is UX, not security. Hiding the "Admin" page in React protects nothing; the API's <code>requireAuth</code> and service-level checks (ch10) are the real gate.</p>` },
        { type: "stepper", title: "Token expires mid-session", steps: [
          { label: "Logged in", html: "<p>Login returns <code>{ accessToken, expiresIn: 900 }</code>. App keeps the token in a ref (memory).</p>", lanes: { "React": ["tokenRef = eyJ…", "show <Tasks>"], "api.js": [], "Express": ["200 login"] } },
          { label: "15 minutes pass", html: "<p>Nothing happens yet: the token is just a string with an <code>exp</code> claim in the past.</p>", lanes: { "React": ["user at lunch"], "api.js": [], "Express": [] } },
          { label: "User clicks Add", html: "<p>The client sends the expired token. <code>requireAuth</code> verifies the signature, sees <code>exp</code> passed, answers 401.</p>", lanes: { "React": ["optimistic row"], "api.js": ["POST /v1/tasks + Bearer"], "Express": ["401 + WWW-Authenticate: Bearer"] } },
          { label: "Central handler", html: "<p><code>request()</code> sees 401 with a token sent, calls <code>onUnauthorized()</code> once, then throws so the caller rolls back its optimistic row.</p>", lanes: { "React": ["rollback row"], "api.js": ["onUnauthorized()", "throw ApiError(401)"], "Express": [] } },
          { label: "Back to login", html: "<p>The app drops the token and shows <code>&lt;Login&gt;</code> with \"Your session expired.\" (With a refresh cookie you'd try <code>/auth/refresh</code> once first, then retry the request.)</p>", lanes: { "React": ["tokenRef = null", "show <Login> + notice"], "api.js": [], "Express": [] } },
        ] },
        { type: "code", lang: "js", label: "project/web/src/App.jsx (auth part)", code: `export function App() {
  const tokenRef = useRef(null);                 // memory only: not in localStorage
  const [loggedIn, setLoggedIn] = useState(false);
  const [notice, setNotice] = useState("");
  const api = useMemo(() => createApi({
    getToken: () => tokenRef.current,
    onUnauthorized: () => {
      tokenRef.current = null;
      setLoggedIn(false);
      setNotice("Your session expired. Please log in again.");
    },
  }), []);

  if (!loggedIn) {
    return <Login api={api} notice={notice}
      onToken={(t) => { tokenRef.current = t; setNotice(""); setLoggedIn(true); }} />;
  }
  return <Tasks api={api} />;
}`, note: `Why a ref and not state: the client reads the token on every call through <code>getToken()</code>, so it always sees the latest value without re-creating the client. The trade-off is written in the file's <code>ponytail:</code> comment: a page refresh logs you out until the refresh-cookie flow from ch10 is added. The contract test in lesson 1 proves the 401 path: <code>assert.equal(expired, 1)</code> passed.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Storing the token in <code>localStorage</code> \"because it's easy\" without saying what XSS then gets.",
          "Treating the JWT as secret: its payload is readable by anyone who has it. Never put private data in claims.",
          "Every component handling 401 itself, so some screens show blank lists and others loop on refresh.",
          "Refreshing on every 401 in parallel: ten failing calls start ten refreshes. Share one in-flight refresh promise.",
          "Believing a hidden route or disabled button is authorization. Only the API decides.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know",
          q: "Where would you store a JWT in a React SPA, and how do you handle expiry?",
          short: "It's a trade-off between XSS and CSRF. My default is a short-lived access token in memory, sent as a Bearer header, and a refresh token in an HttpOnly, Secure, SameSite cookie scoped to the refresh endpoint. localStorage is readable by any injected script, so I avoid it for anything long-lived. For expiry, the API answers 401; one central handler in the API client tries a single refresh, retries the request, and if that fails clears state and sends the user to login with a message.",
          detail: "No storage makes XSS harmless: an attacker in the page can still call the API as the user. That's why XSS prevention (encoding, CSP) matters more than the storage choice. If SPA and API share an origin, a plain HttpOnly session cookie plus CSRF protection is often simpler than JWTs at all.",
          wrong: "\"localStorage is fine because JWTs are encrypted\" (they're signed, not encrypted) or \"cookies are always insecure because of CSRF\" (SameSite and CSRF tokens address that).",
          followup: "Ten requests fail with 401 at the same moment. How do you avoid ten refresh calls?" },
        { type: "bughunt", html: `<p>After adding refresh, users report the app sometimes logs them out right after logging in, and the network tab shows several <code>/auth/refresh</code> calls at once. Find the problem.</p>`,
          code: `async function request(method, path, opts) {
  let res = await send(method, path, opts);
  if (res.status === 401) {
    const ok = await refresh();          // POST /v1/auth/refresh (rotates the refresh cookie)
    if (!ok) return logout();
    res = await send(method, path, opts);
  }
  return handle(res);
}`, hint: "The dashboard fires four requests in parallel when the token has just expired.",
          answer: `<p>Four parallel 401s start four refreshes. With <b>refresh-token rotation</b>, the first refresh invalidates the old cookie, so the other three present a used token: the server treats that as possible theft and revokes the session, so the user is logged out. Fix: keep one shared in-flight promise, e.g. <code>refreshing ??= refresh().finally(() => (refreshing = null))</code>, and have every 401 await it before retrying once.</p>` },
        { type: "exercise", kind: "guided", title: "Read exp without trusting it", html: `<p>Write <code>secondsLeft(token, now = Date.now())</code> that decodes the JWT payload (middle part, base64url) and returns seconds until <code>exp</code>, or <code>0</code> if it can't parse. Then explain in one sentence why the server must still check it.</p>`,
          solution: `function secondsLeft(token, now = Date.now()) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(part));
    return Math.max(0, Math.floor(exp - now / 1000));
  } catch { return 0; }
}
// The client can't verify the signature (it doesn't have the secret), so anyone can edit
// the payload; only the server's verifyToken() decides whether the token is valid.` },
        { type: "exercise", kind: "independent", title: "Single-flight refresh", html: `<p>Sketch <code>withRefresh(request)</code>: on a 401, it awaits a single shared <code>refresh()</code> promise, retries the original request once, and calls <code>logout()</code> if refresh fails. Make sure a request that 401s <i>again</i> after refresh doesn't loop.</p>`,
          solution: `let refreshing = null;
async function withRefresh(doRequest) {
  try { return await doRequest(); }
  catch (err) {
    if (err.status !== 401) throw err;
    refreshing ??= refresh().finally(() => { refreshing = null; }); // one refresh for all callers
    if (!(await refreshing)) { logout(); throw err; }
    return doRequest();            // retry once; a second 401 propagates, no loop
  }
}` },
        { type: "quiz", questions: [
          { q: "What does an Express JSON API do when the token has expired?", options: ["302 redirect to /login", "401 with <code>WWW-Authenticate: Bearer</code>", "403 Forbidden", "200 with <code>{ error }</code>"], answer: 1, explain: "401 means \"authenticate (again)\". Redirects are for HTML pages, not JSON clients." },
          { q: "Which storage can't be read by JavaScript?", options: ["localStorage", "sessionStorage", "An HttpOnly cookie", "IndexedDB"], answer: 2, explain: "HttpOnly cookies are sent by the browser but invisible to <code>document.cookie</code>." },
          { q: "A JWT's payload is…", options: ["Encrypted with the secret", "Base64url-encoded JSON anyone can read; the signature stops tampering", "Hashed with bcrypt", "Only readable by the server"], answer: 1, explain: "JWS tokens are signed, not encrypted." },
          { q: "Hiding the Admin page in React when <code>role !== 'admin'</code> is…", options: ["Authorization", "UX only; the API must enforce roles", "Enough if the token is in memory", "Required by OAuth"], answer: 1, explain: "Anyone can call the API directly; the server decides." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Token storage is an XSS vs CSRF trade-off: say both sides.",
          "Default: access token in memory + refresh token in an HttpOnly, Secure, SameSite cookie.",
          "Handle 401 in one place: refresh once (single-flight), retry once, else log out with a message.",
          "The client can read <code>exp</code>, but only the server can validate the token.",
          "Client-side route guards are UX; the API enforces authorization.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Compare memory, localStorage and HttpOnly cookies for tokens",
          "Wire <code>onUnauthorized</code> into a React app",
          "Explain why parallel refreshes break refresh-token rotation and fix it",
          "Decode a JWT payload and explain why that isn't verification",
        ] },
        { type: "refs", links: [
          { title: "OWASP HTML5 Security Cheat Sheet: Local Storage", url: "https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#local-storage" },
          { title: "OWASP JWT Cheat Sheet (token storage on client side)", url: "https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html" },
          { title: "MDN: Set-Cookie (HttpOnly, Secure, SameSite)", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie" },
          { title: "MDN: 401 Unauthorized", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/401" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 4
    {
      id: "lists-optimistic",
      title: "Pagination, filter races and optimistic updates",
      priority: "Should know",
      crash: false,
      minutes: 17,
      blocks: [
        { type: "predict", question: "The user picks the \"To do\" filter, then quickly \"Done\". The \"To do\" request is slow. Without cancellation, what does the list end up showing?",
          code: `useEffect(() => {
  api.listTasks({ status }).then((r) => setItems(r.data));
}, [status]);
// t=0ms   status="todo"  → request A (takes 300 ms)
// t=50ms  status="done"  → request B (takes 100 ms)`,
          options: ["Done tasks: the last effect wins", "To-do tasks under the \"Done\" filter: A resolves last and overwrites B", "Both lists merged", "An error, because React cancels A"], answer: 1,
          explain: `B resolves at 150 ms and shows done tasks; A resolves at 300 ms and calls <code>setItems</code> with to-do tasks. The dropdown says "Done", the list shows to-do: the "previous filter's results" bug in the ticket. React does not cancel your promises. Fix: abort (or ignore) the old request in the effect's cleanup.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Lists are where API design (cursor pagination, filters, ch05/ch07) meets UI timing. Interviewers probe race conditions in <code>useEffect</code>, how "Load more" works with cursors, and optimistic updates, because each one has a classic bug that only shows up on a slow network.</p>` },
        { type: "text", html: `<p><b>Cursor pagination in the UI.</b> TaskFlow's list returns <code>{ data, page: { limit, nextCursor } }</code>. The client treats the cursor as <b>opaque</b>: it passes back exactly what the server gave, never builds one. "Load more" appends the next page; when <code>nextCursor</code> is <code>null</code>, hide the button. Changing the filter resets to the first page (a cursor belongs to one query).</p>
          <p><b>Races.</b> Each <code>useEffect</code> run creates an <code>AbortController</code>, passes its <code>signal</code> to the client, and aborts it in the cleanup. React runs the cleanup before the next effect (and on unmount), so a stale request is cancelled and can't call <code>setItems</code>. An aborted <code>fetch</code> rejects with an <code>AbortError</code>, which you ignore.</p>
          <p><b>Optimistic update.</b> Change the UI <i>before</i> the server answers, then confirm with the server's response, or <b>roll back</b> and tell the user. Use it for actions that almost always succeed and are easy to undo (toggle done, rename). Don't use it for payments or anything users act on right away. Pair optimistic creates with an <code>Idempotency-Key</code> (ch13) so a retry can't make duplicates. React 19's <code>useOptimistic</code> hook packages the same idea for actions.</p>` },
        { type: "callout", kind: "analogy", title: "Angular analogy", html: `<p>In Angular you'd use <code>switchMap</code>: a new filter value unsubscribes from the previous HTTP Observable, which cancels it. <code>AbortController</code> in an effect cleanup is the hand-written <code>switchMap</code>. <b>Where it breaks:</b> RxJS cancels by default once you choose the operator; with <code>fetch</code> + <code>useEffect</code>, forgetting the cleanup gives you a silent race with no warning.</p>` },
        { type: "code", lang: "js", run: true, label: "Filter race: with and without AbortController (runs in the browser)", code: `// Simulates picking "t", then "to". The first request is slower.
const sleep = (ms, signal) => new Promise((res, rej) => {
  const id = setTimeout(res, ms);
  signal?.addEventListener("abort", () => { clearTimeout(id); rej(new DOMException("Aborted", "AbortError")); });
});
async function fakeFetch(query, signal) {
  await sleep(query === "t" ? 300 : 100, signal);   // "t" is slow
  return \`results for "\${query}"\`;
}

async function run(useAbort) {
  let shown = "";
  let controller;
  async function search(q) {
    controller?.abort();                       // cancel the previous request
    controller = useAbort ? new AbortController() : undefined;
    try { shown = await fakeFetch(q, controller?.signal); }
    catch (e) { if (e.name !== "AbortError") throw e; }
  }
  search("t");
  await search("to");
  await sleep(400);                            // wait for the slow one too
  console.log(useAbort ? "with abort:   " : "without abort:", shown);
}
(async () => {
  await run(false);
  await run(true);
})();`, output: `without abort: results for "t"
with abort:    results for "to"` },
        { type: "code", lang: "js", label: "project/web/src/App.jsx (list part)", code: `useEffect(() => {
  const ac = new AbortController();
  setState("loading");
  api.listTasks({ status, signal: ac.signal })
    .then((r) => { setItems(r.data); setCursor(r.page.nextCursor); setState("ready"); })
    .catch((err) => { if (err.name !== "AbortError") { setError(err.message); setState("error"); } });
  return () => ac.abort();          // runs before the next filter's effect and on unmount
}, [api, status]);

async function loadMore() {
  const r = await api.listTasks({ status, cursor });   // opaque cursor, passed back as-is
  setItems((list) => [...list, ...r.data.filter((t) => !list.some((x) => x.id === t.id))]);
  setCursor(r.page.nextCursor);                         // null → the button disappears
}`, note: `The <code>filter</code> in <code>loadMore</code> drops tasks already on screen (for example one that arrived live over SSE in lesson 5), so React never sees duplicate keys. In dev Strict Mode React runs every effect twice on mount; with the abort cleanup the first request is simply cancelled, which is exactly why Strict Mode does it.` },
        { type: "stepper", title: "Optimistic toggle that fails", steps: [
          { label: "Click", html: "<p>User ticks \"Write tests\". We remember <code>prev = 'todo'</code>.</p>", lanes: { "UI": ["Write tests ☐"], "State": ["status: todo"], "API": [] } },
          { label: "Show it now", html: "<p>State changes immediately; the checkbox ticks with no wait.</p>", lanes: { "UI": ["Write tests ☑"], "State": ["status: done (optimistic)"], "API": ["PATCH /v1/tasks/1 …"] } },
          { label: "Server says no", html: "<p>Someone deleted the task, or the token expired: the API returns an error.</p>", lanes: { "UI": ["Write tests ☑"], "State": ["status: done"], "API": ["404 / 409 / 401"] } },
          { label: "Roll back", html: "<p>Restore <code>prev</code> for that one task (not the whole list: other changes may have happened since) and show a message.</p>", lanes: { "UI": ["Write tests ☐", "toast: could not save"], "State": ["status: todo"], "API": [] } },
        ] },
        { type: "code", lang: "js", run: true, label: "Optimistic update with rollback (runs in the browser)", code: `let tasks = [{ id: 1, title: "Write tests", status: "todo" }];
const render = (label) => console.log(label.padEnd(18), tasks.map((t) => \`\${t.title}=\${t.status}\`).join(", "));

async function fakePatch(id, patch, fail) {
  await new Promise((r) => setTimeout(r, 50));
  if (fail) throw new Error("409 Conflict: task was deleted by someone else");
  return { id, title: "Write tests", ...patch };
}

async function toggle(task, fail) {
  const prev = task.status;
  const next = prev === "done" ? "todo" : "done";
  tasks = tasks.map((t) => (t.id === task.id ? { ...t, status: next } : t)); // 1. show it now
  render("optimistic:");
  try {
    const saved = await fakePatch(task.id, { status: next }, fail);           // 2. ask the server
    tasks = tasks.map((t) => (t.id === saved.id ? saved : t));                 // 3. server wins
    render("confirmed:");
  } catch (err) {
    tasks = tasks.map((t) => (t.id === task.id ? { ...t, status: prev } : t)); // 4. roll back
    render("rolled back:");
    console.log("toast:", err.message);
  }
}
(async () => {
  await toggle(tasks[0], false);
  await toggle(tasks[0], true);
})();`, output: `optimistic:        Write tests=done
confirmed:         Write tests=done
optimistic:        Write tests=todo
rolled back:       Write tests=done
toast: 409 Conflict: task was deleted by someone else` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "No cleanup in data-fetching effects, so a slow old response overwrites the new one.",
          "Building or parsing the cursor on the client. It's opaque; the server may change its format.",
          "Keeping the old cursor when the filter changes, mixing pages from two queries.",
          "Rolling back by restoring a snapshot of the whole list, wiping changes that arrived in between.",
          "Optimistic creates without an Idempotency-Key, so a retried POST makes a duplicate task.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know",
          q: "What is an optimistic update, and when would you not use one?",
          short: "The UI applies the change immediately, sends the request, then reconciles: replace with the server's version on success, or roll back just that item and tell the user on failure. It makes common actions feel instant. I wouldn't use it where failure is likely or costly, or where the user acts on the result right away: payments, sending money, anything with server-side rules the client can't predict.",
          detail: "Details that matter: keep the previous value per item, not a whole-list snapshot; give optimistic creates a temporary id and an Idempotency-Key; disable actions on the temporary row until it's confirmed; let the server's response (or a live event) win. Libraries like TanStack Query and React 19's useOptimistic handle the bookkeeping.",
          wrong: "\"Optimistic means you don't wait for the server, so errors don't matter.\" The rollback path is the whole point.",
          followup: "How does an optimistic create interact with a live SSE event for the same task?" },
        { type: "bughunt", html: `<p>On a slow network, ticking two tasks quickly and having the first PATCH fail un-ticks the <b>second</b> task too. Why?</p>`,
          code: `async function toggle(task) {
  const snapshot = items;                         // remember the list
  setItems(items.map((t) => (t.id === task.id ? { ...t, status: flip(t.status) } : t)));
  try { await api.updateTask(task.id, { status: flip(task.status) }); }
  catch { setItems(snapshot); }                   // roll back
}`, hint: "What does <code>snapshot</code> contain when the first request fails?",
          answer: `<p>The rollback restores a <b>whole-list snapshot</b> taken before the first toggle, so it also erases the second toggle (and anything else that changed meanwhile). There's a stale-closure problem too: <code>items</code> is the value from the render that created this function. Fix: roll back only the one task with a functional update, <code>setItems((list) => list.map((t) => t.id === task.id ? { ...t, status: task.status } : t))</code>, as TaskFlow's <code>toggle</code> does.</p>` },
        { type: "exercise", kind: "guided", title: "Put the filter in the URL", html: `<p>Users want to share "my done tasks" links. Store the status filter in the query string (<code>?status=done</code>) instead of component state: read it on load with <code>URLSearchParams</code>, update it with <code>history.replaceState</code> on change. What else gets better?</p>`,
          solution: `const [status, setStatus] = useState(() => new URLSearchParams(location.search).get("status") ?? "");
function changeStatus(next) {
  const q = new URLSearchParams(location.search);
  next ? q.set("status", next) : q.delete("status");
  history.replaceState(null, "", "?" + q);
  setStatus(next);
}
// Also: refresh keeps the filter, back/forward can work (pushState + popstate), and the UI
// filter maps 1:1 to the API's ?status= (React Router's useSearchParams does this for you).` },
        { type: "exercise", kind: "independent", title: "Optimistic create, reconciled", html: `<p>Explain, step by step, how TaskFlow's <code>add()</code> avoids showing the task twice when the SSE <code>created</code> event (lesson 5) arrives <i>before</i> the POST response, and what happens to the temporary row if the POST fails.</p>`,
          solution: `1. add() inserts { id: tempId, tempId, title, status: "todo" } at once (shown faded, checkbox disabled).
2. If the SSE "created" event arrives first, the stream handler adds the real task (id 42): the list briefly has temp + real.
3. When the POST resolves, add() filters out BOTH tempId and id 42, then appends the server's task: one row.
4. On failure, add() removes tempId only and shows "Could not add …".
The Idempotency-Key header means a retried POST returns the same task 42 instead of creating 43.` },
        { type: "quiz", questions: [
          { q: "How do you stop a stale <code>fetch</code> from updating state after the filter changes?", options: ["useMemo", "Abort it in the effect's cleanup with an AbortController", "Wrap setState in try/catch", "Use async/await instead of then"], answer: 1, explain: "The cleanup runs before the next effect and on unmount." },
          { q: "The filter changes. What should happen to the cursor?", options: ["Keep it", "Reset to the first page (no cursor)", "Decode it and adjust", "Send both"], answer: 1, explain: "A cursor belongs to one query." },
          { q: "Best rollback for a failed optimistic toggle?", options: ["Restore a full-list snapshot", "Restore the previous value of that one item", "Reload the page", "Ignore the error"], answer: 1, explain: "A snapshot wipes other changes made meanwhile." },
          { q: "An aborted fetch…", options: ["Resolves with null", "Rejects with a DOMException named AbortError", "Throws synchronously", "Retries"], answer: 1, explain: "Check <code>err.name === 'AbortError'</code> and ignore it." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Abort stale requests in the effect cleanup; React won't do it for you.",
          "Cursors are opaque; reset them when the filter changes.",
          "Optimistic: apply now, reconcile with the server, roll back one item on failure.",
          "Optimistic creates need a temp id and an Idempotency-Key.",
          "Keep shareable state (filters) in the URL.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Reproduce and fix a filter race with AbortController",
          "Implement \"Load more\" with an opaque cursor",
          "Write an optimistic toggle with per-item rollback",
          "Say when not to use optimistic UI",
        ] },
        { type: "refs", links: [
          { title: "React: Synchronizing with Effects (fetching data, cleanup)", url: "https://react.dev/learn/synchronizing-with-effects#fetching-data" },
          { title: "React: useOptimistic", url: "https://react.dev/reference/react/useOptimistic" },
          { title: "MDN: AbortController", url: "https://developer.mozilla.org/en-US/docs/Web/API/AbortController" },
          { title: "MDN: URLSearchParams", url: "https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 5
    {
      id: "realtime",
      title: "Real-time: polling, Server-Sent Events and WebSockets",
      priority: "Must know",
      crash: false,
      minutes: 20,
      blocks: [
        { type: "predict", question: "TaskFlow needs teammates' task changes to appear live. Changes only flow server → browser; the browser already sends changes with normal POST/PATCH. Which transport fits best?",
          code: `Needs:
- server → browser pushes, a few per minute per user
- browser → server: existing REST calls
- works through the company proxy, reconnects after deploys`,
          options: ["WebSockets: real-time always means WebSockets", "Server-Sent Events: one-way push over plain HTTP with built-in reconnect in EventSource", "Polling every 100 ms", "HTTP/2 server push"], answer: 1,
          explain: `<b>SSE</b> is one long HTTP response with <code>Content-Type: text/event-stream</code> that the server keeps writing events into. It's one-way (server → client), which is all TaskFlow needs, runs through ordinary HTTP infrastructure, and the browser's <code>EventSource</code> reconnects automatically. WebSockets are bidirectional and great for chat or collaborative editing, but you'd be adding a second protocol for no benefit here. (HTTP/2 server push was for pushing <i>assets</i> and has been removed from major browsers.)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"How would you add real-time updates?" appears in full-stack interviews and in every chat or notification system-design round (ch16). The strong answer compares <b>polling, long polling, SSE and WebSockets</b> on direction, infrastructure, reconnects and scaling across instances, then picks the simplest one that fits.</p>` },
        { type: "table", head: ["", "Polling", "Long polling", "SSE", "WebSocket"], rows: [
          ["Direction", "client asks", "client asks, server holds", "server → client", "both ways"],
          ["Protocol", "HTTP", "HTTP", "HTTP (text/event-stream)", "HTTP Upgrade → ws:// / wss://"],
          ["Latency", "up to the interval", "low", "low", "low"],
          ["Reconnect", "n/a", "manual", "built into EventSource (+ <code>Last-Event-ID</code>)", "manual"],
          ["Browser API", "fetch", "fetch", "<code>EventSource</code> (no custom headers)", "<code>WebSocket</code>"],
          ["Node server", "any route", "any route", "a route that writes", "a library (<code>ws</code>, Socket.IO); Node has no built-in WebSocket <i>server</i>"],
          ["Good for", "dashboards, low change rate", "legacy fallback", "feeds, notifications, live lists", "chat, games, collaborative editing"],
        ] },
        { type: "text", html: `<p>Node 22+ ships a browser-compatible <code>WebSocket</code> <b>client</b> as a global, but to <i>accept</i> WebSocket connections in Express you add a library such as <code>ws</code> and handle the HTTP <code>upgrade</code> event. SSE needs nothing: it's an Express route that never calls <code>res.end()</code>.</p>
          <p><b>The SSE wire format</b> is plain text. Each event is a few <code>field: value</code> lines ended by a blank line: <code>event:</code> (the type), <code>data:</code> (the payload), optional <code>id:</code> (sent back as <code>Last-Event-ID</code> on reconnect so you can replay missed events) and <code>retry:</code> (reconnect delay). Lines starting with <code>:</code> are comments, useful as <b>heartbeats</b> so proxies don't close an idle connection.</p>
          <p><b>The auth catch:</b> <code>EventSource</code> can't set an <code>Authorization</code> header. Options: a cookie (same origin, lesson 2), a short-lived single-use ticket in the URL (never the real access token: URLs end up in logs), or read the stream with <code>fetch</code> and parse it yourself. TaskFlow's client does the last one.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>An SSE stream is like an RxJS <code>Observable</code> of server events, or a React subscription you set up in <code>useEffect</code> and tear down in the cleanup. <b>Where it breaks:</b> on the server every subscriber is an <b>open TCP connection</b> held by the process. Forget to remove the listener when the client leaves and you leak memory (ch13); keep one open during a deploy and graceful shutdown hangs (we hit exactly that below).</p>` },
        { type: "code", lang: "node", label: "project/api/src/tasks/stream.js", code: `export function taskStream(events, { heartbeatMs = 15_000 } = {}) {
  return (req, res) => {
    // Connection: close → when the stream ends, the socket ends too, so it can't sit idle in keep-alive and hold server.close().
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "close" });
    res.flushHeaders();                       // send headers now so the client knows the stream is open
    res.write("retry: 3000\\n\\n");              // EventSource reconnect delay hint

    const send = ({ type, task }) => {
      if (req.user.role !== "admin" && task.ownerId !== req.user.id) return; // same rule as GET: only your tasks
      res.write(\`event: \${type}\\ndata: \${JSON.stringify(task)}\\n\\n\`);
    };
    const beat = setInterval(() => res.write(": ping\\n\\n"), heartbeatMs); // keeps proxies from closing an idle stream
    const end = () => res.end();               // graceful shutdown (server.js) ends every open stream
    events.on("task", send);
    events.on("shutdown", end);
    req.on("close", () => {                    // tab closed or network gone: stop leaking listeners and timers
      clearInterval(beat);
      events.off("task", send);
      events.off("shutdown", end);
    });
  };
}`, note: `Wiring: <code>createTaskService(repo, events)</code> now calls <code>events.emit("task", { type, task })</code> after create, update and delete; <code>app.js</code> mounts the stream as <code>GET /v1/tasks/events</code> behind <code>requireAuth</code>, registered <b>before</b> <code>/:id</code> so "events" isn't parsed as a task id. Authorization is per event: Bo's tasks never reach Ana's stream (the contract test checks it).` },
        { type: "code", lang: "node", label: "project/web/sse-raw.mjs: the raw bytes on the wire", code: `const res = await fetch(baseUrl + "/v1/tasks/events", { headers: { Authorization: \`Bearer \${token}\` }, signal: ac.signal });
console.log(res.status, res.headers.get("content-type"));
const reading = (async () => {
  try { for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) process.stdout.write(JSON.stringify(chunk) + "\\n"); } catch {}
})();
const t = await api.createTask({ title: "Write ch15" });
await api.updateTask(t.id, { status: "done" });`, output: `200 text/event-stream; charset=utf-8
"retry: 3000\\n\\n"
"event: created\\ndata: {\\"id\\":1,\\"title\\":\\"Write ch15\\",\\"status\\":\\"todo\\",\\"ownerId\\":1,\\"createdAt\\":\\"2026-12-16T17:06:42.610Z\\"}\\n\\n"
"event: updated\\ndata: {\\"id\\":1,\\"title\\":\\"Write ch15\\",\\"status\\":\\"done\\",\\"ownerId\\":1,\\"createdAt\\":\\"2026-12-16T17:06:42.610Z\\"}\\n\\n"`, note: `Real run of <code>node sse-raw.mjs</code> in <code>project/web</code> (the API's JSON request-log lines are removed here). Each chunk is printed with <code>JSON.stringify</code> so you can see the <code>\\n\\n</code> that ends every event. Notice the stream request itself is never logged: our logger writes on <code>finish</code>, and an aborted stream ends with <code>close</code> instead.` },
        { type: "code", lang: "js", run: true, label: "SSE parser: events split across chunks (runs in the browser)", code: `// Chunks can split an event anywhere, so buffer until a blank line.
function createParser(onEvent) {
  let buf = "";
  return (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\\n\\n")) !== -1) {
      const raw = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let type = "message", data = "";
      for (const line of raw.split("\\n")) {
        if (line.startsWith("event: ")) type = line.slice(7);
        else if (line.startsWith("data: ")) data += line.slice(6);
      }
      if (data) onEvent(type, JSON.parse(data));
    }
  };
}
const feed = createParser((type, task) => console.log(type, "→", task.id, task.status));
// The network delivered these three chunks (note the splits mid-event):
feed('retry: 3000\\n\\nevent: created\\ndata: {"id":7,"sta');
feed('tus":"todo"}\\n\\n: ping\\n\\nevent: upd');
feed('ated\\ndata: {"id":7,"status":"done"}\\n\\n');`, output: `created → 7 todo
updated → 7 done`, note: `Simplified: the full spec also allows <code>\\r\\n</code> line endings, <code>data:</code> without a space, and multi-line data (joined with <code>\\n</code>). <code>EventSource</code> handles all of that for you; TaskFlow's <code>api.streamTasks()</code> uses this same loop because it needs the Bearer header.` },
        { type: "stepper", title: "A change reaches another tab", steps: [
          { label: "Subscribe", html: "<p>Tab B's <code>useEffect</code> calls <code>api.streamTasks()</code>. Express runs <code>requireAuth</code>, then <code>taskStream</code> adds a listener and leaves the response open.</p>", lanes: { "Tab B": ["GET /v1/tasks/events"], "Express": ["200 text/event-stream", "events.on('task')"], "Tab A": [] } },
          { label: "Change", html: "<p>Tab A ticks a task. The normal PATCH goes through controller → service.</p>", lanes: { "Tab B": ["waiting (stream open)"], "Express": ["PATCH /v1/tasks/1", "service.update()"], "Tab A": ["PATCH"] } },
          { label: "Emit", html: "<p>The service saves, then <code>events.emit('task', { type: 'updated', task })</code>. Every open stream's <code>send()</code> runs and checks ownership.</p>", lanes: { "Tab B": [], "Express": ["emit 'task'", "send(): owner ✓"], "Tab A": ["200"] } },
          { label: "Push", html: "<p><code>res.write('event: updated\\ndata: {…}\\n\\n')</code> on Tab B's open response.</p>", lanes: { "Tab B": ["event: updated", "setItems(…)"], "Express": ["write to stream"], "Tab A": [] } },
          { label: "Leave", html: "<p>Tab B closes. <code>req.on('close')</code> clears the heartbeat and removes listeners, so nothing leaks.</p>", lanes: { "Tab B": ["closed"], "Express": ["events.off('task')", "clearInterval"], "Tab A": [] } },
        ] },
        { type: "text", html: `<p><b>Two production problems, one found by running it.</b></p>
          <ol>
            <li><b>Graceful shutdown (ch14).</b> An SSE response never finishes by itself, so <code>server.close()</code> waits forever and the deploy hits its forced-exit timeout. <code>server.js</code> now emits <code>"shutdown"</code> to end every stream. The first test run showed that wasn't enough: the client's connection stayed open in keep-alive after the stream ended. Sending <code>Connection: close</code> on stream responses fixed it. Real output below.</li>
            <li><b>More than one instance.</b> The <code>EventEmitter</code> lives in one process. Behind a load balancer with three API instances, a PATCH handled by instance 1 only reaches streams connected to instance 1. Fix: publish changes through a shared broker (Redis pub/sub, Postgres <code>LISTEN/NOTIFY</code>, or a message queue) and have every instance forward them to its own streams. That's marked as a <code>ponytail:</code> ceiling in <code>stream.js</code>.</li>
          </ol>` },
        { type: "code", lang: "node", label: "project/web/shutdown-sse.mjs", code: `const res = await fetch(base + "/v1/tasks/events", { headers: { Authorization: \`Bearer \${accessToken}\` } });
res.body.pipeTo(new WritableStream()).then(() => console.log("client: stream ended"), () => {});

const t0 = performance.now();
const timer = setTimeout(() => { console.log("still waiting after 3 s: the open stream holds close() forever"); process.exit(1); }, 3000);
server.close(() => { clearTimeout(timer); console.log(\`server closed after \${Math.round(performance.now() - t0)} ms\`); });
server.closeIdleConnections();
if (process.argv[2] === "end") events.emit("shutdown"); // what server.js does on SIGTERM`, output: `$ node shutdown-sse.mjs          # streams not ended
still waiting after 3 s: the open stream holds close() forever

$ node shutdown-sse.mjs end      # before the Connection: close fix
client: stream ended
still waiting after 3 s: the open stream holds close() forever

$ node shutdown-sse.mjs end      # with Connection: close on the stream
server closed after 3 ms
client: stream ended`, note: `All three runs are real (JSON request-log lines removed). The middle one is the bug we found: the stream ended, but the keep-alive socket underneath it stayed open, so <code>close()</code> kept waiting. Clients reconnect after a deploy (our UI waits 3 s and re-subscribes), landing on a healthy instance.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Reaching for WebSockets (and a new library and protocol) when the data only flows server → client.",
          "Not removing listeners and timers on <code>req.on('close')</code>: every closed tab leaks memory and keeps writing to a dead socket.",
          "Putting the real access token in an <code>EventSource</code> URL; it ends up in proxy and server logs.",
          "Forgetting long-lived connections in graceful shutdown, so every deploy waits for the forced-exit timeout.",
          "An in-process EventEmitter behind a load balancer: users on other instances never see the change.",
          "Compression or a buffering proxy on the stream (e.g. nginx <code>proxy_buffering on</code>), so events arrive in bursts minutes late.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know",
          q: "You need live updates in a React + Express app. Compare polling, SSE and WebSockets, and say how it works with several API instances.",
          short: "Polling is simplest and fine when a few seconds of delay is OK. SSE is one-way server push over normal HTTP, with automatic reconnect in EventSource, which fits notifications and live lists. WebSockets are bidirectional and fit chat, games or collaborative editing, but need a library on the Node side and more operational care. With several instances, any instance can receive the write, so I publish change events to a shared broker like Redis pub/sub and each instance forwards them to the clients connected to it.",
          detail: "Also: authorize per event, not just at connect time; add heartbeats; use event ids and Last-Event-ID (or refetch on reconnect) so missed events aren't lost; end streams on shutdown; and watch connection counts, since each client is an open socket. Over HTTP/1.1 browsers allow about six connections per host, which SSE tabs can exhaust; HTTP/2 multiplexes them.",
          wrong: "\"Real-time means WebSockets\" or \"Node is single-threaded so it can't hold thousands of open connections\". Idle connections are cheap for the event loop; it's memory, file descriptors and fan-out that you size.",
          followup: "A client was offline for 30 seconds. How does it catch up on what it missed?" },
        { type: "bughunt", html: `<p>After a day in production, the API logs <code>MaxListenersExceededWarning</code> (before we called <code>setMaxListeners(0)</code>), memory keeps climbing, and the heap snapshot shows thousands of closures. Find the leak.</p>`,
          code: `router.get("/events", (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  res.flushHeaders();
  setInterval(() => res.write(": ping\\n\\n"), 15_000);
  events.on("task", ({ type, task }) => {
    res.write(\`event: \${type}\\ndata: \${JSON.stringify(task)}\\n\\n\`);
  });
});`, hint: "What happens when the user closes the tab? Is there a second problem besides memory?",
          answer: `<p>Nothing is cleaned up when the client disconnects: every connection leaves an interval and an <code>events</code> listener that hold <code>res</code> forever, so memory grows with every page view and each event is written to more and more dead sockets. Fix: keep references and remove them in <code>req.on("close", …)</code>: <code>clearInterval(beat)</code> and <code>events.off("task", send)</code>. Second problem: no ownership check, so <b>every user receives every task</b>. Filter per event with the same rule as <code>GET /v1/tasks</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Catch up after a reconnect", html: `<p>When the stream drops for a few seconds, the client misses events. Without adding event ids to the server, how can the React app make sure its list is correct after reconnecting? Write the change to the stream effect.</p>`,
          solution: `// Simplest correct answer: refetch the first page whenever a (re)connection opens.
(async () => {
  while (!ac.signal.aborted) {
    try {
      const r = await api.listTasks({ status, signal: ac.signal });  // resync
      setItems(r.data); setCursor(r.page.nextCursor);
      await api.streamTasks(apply, { signal: ac.signal });           // then follow live
    } catch {}
    await new Promise((r) => setTimeout(r, 3000));
  }
})();
// Events can arrive between the list and the stream opening; open the stream first and
// buffer events, or accept a tiny window. Event ids + Last-Event-ID replay remove it entirely.` },
        { type: "exercise", kind: "independent", title: "Make it work across instances", html: `<p>TaskFlow will run three API instances. Describe (or sketch code for) the change so a PATCH on instance 1 reaches a stream connected to instance 3, without changing <code>stream.js</code>. Hint: <code>stream.js</code> only knows an object with <code>on</code>/<code>off</code>, and the service only calls <code>emit</code>.</p>`,
          solution: `Keep the local EventEmitter for fan-out inside one process, and bridge it to a broker:
  - service.emit("task", e) → instead publish to Redis: pub.publish("tasks", JSON.stringify(e))
  - each instance on startup: sub.subscribe("tasks"); on message → localEvents.emit("task", JSON.parse(msg))
  - stream.js keeps listening on localEvents: unchanged.
Pass a small adapter as \`events\` to createTaskService whose emit() publishes, and give taskStream()
the local emitter. Postgres LISTEN/NOTIFY works the same way with no extra infrastructure.
Redis pub/sub is fire-and-forget: a disconnected instance misses messages, so clients still resync on reconnect.` },
        { type: "quiz", questions: [
          { q: "Which transport is one-way server → client over plain HTTP?", options: ["WebSocket", "Server-Sent Events", "WebRTC", "Long polling"], answer: 1, explain: "SSE is a long-lived <code>text/event-stream</code> response." },
          { q: "What ends one SSE event on the wire?", options: ["A semicolon", "A blank line (<code>\\n\\n</code>)", "A JSON array close", "The <code>id:</code> field"], answer: 1, explain: "Fields are lines; a blank line dispatches the event." },
          { q: "Why does TaskFlow's client read SSE with fetch instead of EventSource?", options: ["EventSource is deprecated", "EventSource can't send an Authorization header", "fetch is faster", "EventSource needs WebSockets"], answer: 1, explain: "EventSource only sends cookies (withCredentials), not custom headers." },
          { q: "Three API instances, in-process EventEmitter. A change on instance 1 reaches…", options: ["All clients", "Only clients connected to instance 1", "No one", "Only the author"], answer: 1, explain: "Use a shared broker (Redis pub/sub, Postgres NOTIFY) to fan out across instances." },
          { q: "Does Node 22 have a built-in WebSocket server?", options: ["Yes, <code>node:ws</code>", "No: it has a WebSocket client global; servers use a library like ws", "Yes, in Express 5", "Only with --experimental-websocket"], answer: 1, explain: "The global WebSocket is the client API; accepting connections needs a library." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Pick the simplest transport: polling → SSE (one-way push) → WebSocket (two-way).",
          "SSE is a never-ending HTTP response; clean up listeners and timers on <code>close</code>.",
          "Authorize every pushed event, not only the connection.",
          "Long-lived connections must be ended in graceful shutdown.",
          "Multiple instances need a shared broker; clients should resync on reconnect.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write an Express SSE route with heartbeat, per-user filtering and cleanup",
          "Parse an SSE stream and explain the wire format",
          "Choose between polling, SSE and WebSockets and defend it",
          "Explain how to fan out events across several instances",
        ] },
        { type: "refs", links: [
          { title: "MDN: Using server-sent events", url: "https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events" },
          { title: "HTML Standard: Server-sent events", url: "https://html.spec.whatwg.org/multipage/server-sent-events.html" },
          { title: "MDN: WebSocket API", url: "https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API" },
          { title: "Node.js: WebSocket client (globals)", url: "https://nodejs.org/api/globals.html#websocket" },
          { title: "Node.js: http server.close() / closeIdleConnections()", url: "https://nodejs.org/api/http.html#serverclosecallback" },
        ] },
      ],
    },
  ],

  flashcards: [
    { q: "Does <code>fetch</code> reject on a 500?", a: "No. It resolves with <code>res.ok === false</code>. It rejects only on network failure, CORS block or abort." },
    { q: "What does a SPA API client centralise?", a: "Base URL, JSON headers, the auth header, turning non-2xx into a typed error with the Problem Details body, 401 handling, and AbortSignal passthrough." },
    { q: "Why does Vite's dev proxy remove CORS errors?", a: "The browser only talks to the Vite origin; Vite forwards <code>/v1</code> to the API server-to-server, where there's no same-origin policy." },
    { q: "What happens to the dev proxy after <code>vite build</code>?", a: "It doesn't exist. Production needs a reverse proxy (same origin) or a CORS allowlist on the API." },
    { q: "Why must CORS middleware run before auth?", a: "Preflight <code>OPTIONS</code> requests carry no credentials, so auth would answer 401 and the real request never happens." },
    { q: "localStorage vs HttpOnly cookie for tokens?", a: "localStorage is readable by any XSS script; HttpOnly cookies aren't readable by JS but are sent automatically, so they need SameSite/CSRF protection." },
    { q: "Common SPA token pattern?", a: "Short-lived access token in memory (Bearer) + refresh token in an HttpOnly, Secure, SameSite cookie; refresh once on 401 (single-flight), else log out." },
    { q: "How do you stop a stale request overwriting new state in <code>useEffect</code>?", a: "Create an AbortController per effect run, pass its signal to fetch, abort in the cleanup, ignore <code>AbortError</code>." },
    { q: "Optimistic update in one line?", a: "Apply the change now, reconcile with the server's response, roll back that one item and notify on failure." },
    { q: "SSE vs WebSocket?", a: "SSE: one-way server → client over HTTP, auto-reconnect via EventSource. WebSocket: bidirectional, separate protocol after an HTTP Upgrade, needs a server library in Node." },
    { q: "SSE wire format?", a: "<code>event:</code>, <code>data:</code>, optional <code>id:</code> and <code>retry:</code> lines; a blank line ends an event; lines starting with <code>:</code> are comments (heartbeats)." },
    { q: "Why can an open SSE stream block a deploy?", a: "The response never finishes, so <code>server.close()</code> waits forever. End streams on shutdown and make sure their sockets close (<code>Connection: close</code>)." },
    { q: "Live updates with several API instances?", a: "Publish change events to a shared broker (Redis pub/sub, Postgres LISTEN/NOTIFY); each instance forwards to its own connected clients; clients resync on reconnect." },
  ],

  boss: [
    { level: "Beginner", priority: "Must know",
      q: "Your React app's <code>fetch</code> to <code>http://localhost:3000</code> fails with a CORS error. Is the API broken?",
      short: "Not necessarily. CORS is the browser refusing to let my page at localhost:5173 read a response from a different origin. The API may have handled the request fine. I'd use the Vite proxy in development so the browser stays same-origin, and in production either serve both behind one origin or allowlist the SPA origin on the API.",
      wrong: "\"Add Access-Control-Allow-Origin: * and it's fixed.\" That ignores credentials and opens reads to every site.",
      followup: "Which requests trigger a preflight?" },
    { level: "Beginner", priority: "Must know",
      q: "What states should a React screen that lists tasks from an API handle?",
      short: "Loading, error, empty and ready (with data). Each needs different UI: a spinner or skeleton, an error message from the API's Problem Details with a retry, an empty message with a call to action, and the list with paging. Blank-for-everything hides outages.",
      followup: "How do you avoid flashing the spinner on very fast responses?" },
    { level: "Intermediate", priority: "Must know",
      q: "A user switches filters quickly and sees the wrong results. Explain the bug and the fix.",
      short: "A race: two requests are in flight and the older, slower one resolves last and overwrites the newer state. React doesn't cancel promises. Fix: an AbortController per effect run, pass the signal to fetch, abort in the cleanup, and ignore AbortError. A data library like TanStack Query keys requests by filter and does this for you.",
      wrong: "\"Use async/await instead of .then()\" (same race) or \"debounce the dropdown\" (narrows the window, doesn't remove it).",
      followup: "How does Angular's switchMap solve the same problem?" },
    { level: "Intermediate", priority: "Must know",
      q: "Where do you store the access token in a SPA and what happens when it expires?",
      short: "Access token in memory, refresh token in an HttpOnly, Secure, SameSite cookie; avoid localStorage for anything long-lived because XSS can read it. On a 401, one central handler runs a single shared refresh, retries the request once, and otherwise clears state and shows login with a message. The server is the only judge of validity.",
      wrong: "\"JWTs are encrypted so localStorage is fine.\" They're signed, not encrypted.",
      followup: "Why do parallel refresh calls break refresh-token rotation?" },
    { level: "Intermediate", priority: "Should know",
      q: "When is an optimistic update a bad idea?",
      short: "When failure is likely or expensive, or the user acts on the result immediately: payments, transfers, actions with server rules the client can't predict. It works for frequent, almost-always-successful, reversible actions like ticking a task. When I do use it: per-item rollback, temp ids, Idempotency-Keys on creates, and the server's response wins.",
      followup: "How do you reconcile an optimistic create with a live event for the same item?" },
    { level: "Senior", priority: "Must know",
      q: "Design live task updates for TaskFlow running on three API instances. What transport, and what breaks at scale?",
      short: "SSE: changes only flow server → client and writes already use REST. The service publishes change events to Redis pub/sub (or Postgres NOTIFY); every instance subscribes and writes matching events to its connected streams, authorizing per event. Clients resync on reconnect. Operationally: heartbeats through proxies, no response buffering, end streams on SIGTERM so deploys don't hang, watch open connections and memory, and HTTP/2 so tabs don't exhaust the browser's per-host connection limit.",
      detail: "WebSockets would be my pick if clients also sent frequent messages (chat, presence, collaborative editing), with a library like ws and sticky sessions or the same broker fan-out.",
      wrong: "\"Use an EventEmitter\" (works on one instance only) or \"WebSockets because real-time\".",
      followup: "How would you guarantee no missed events instead of resyncing?" },
    { level: "Senior", priority: "Should know",
      q: "During deploys, pods with SSE clients always hit the 10-second forced-exit timeout. Why, and how do you fix it?",
      short: "An SSE response never finishes, so server.close() waits for it forever; closeIdleConnections doesn't help because the socket isn't idle. On SIGTERM, flip readiness, then end every stream (TaskFlow emits a shutdown event each stream listens for) and make sure the sockets close too: we found the client's keep-alive socket kept close() waiting until we sent Connection: close on stream responses. Clients reconnect to a healthy instance.",
      followup: "How do you avoid a thundering herd of reconnects when a pod with 5,000 streams goes down?" },
  ],
});
