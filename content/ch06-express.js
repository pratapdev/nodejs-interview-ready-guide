// Chapter 06 — Express Fundamentals (Express 5)
COURSE.register({
  id: "ch06",
  title: "Express Fundamentals (Express 5)",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-106</p>
    <p>The API contract from TF-105 is approved. Now build the first real server: <code>project/api</code> on Express 5. I want <code>POST /v1/tasks</code>, <code>GET /v1/tasks/:id</code> and <code>DELETE /v1/tasks/:id</code> working, every response tagged with a request id, one place that turns errors into our Problem Details format, and a proper 404 for unknown routes. Last time someone wrote an <code>async</code> route that crashed the whole process on a DB error. That must not happen again.</p>`,
  intro: `<p>Express is a thin layer over <code>node:http</code>: a router plus a chain of functions called <b>middleware</b>. Five lessons: why Express exists, routing and the Express 5 path syntax, middleware order and <code>next()</code>, error handling (where Express 5 really differs from 4), and splitting the app into routers. By the end you'll have a running <code>project/api</code>. Express <b>5</b> is the default here (5.3.0 was used to run every example on Node 22); Express 4 differences are called out because many codebases and interviewers still use it.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "express-vs-http",
      title: "Express vs node:http: what Express actually adds",
      priority: "Must know",
      crash: true,
      minutes: 12,
      blocks: [
        { type: "predict", question: "This Express 5 app has <b>no</b> <code>express.json()</code>. A client POSTs <code>{\"title\":\"x\"}</code> with <code>Content-Type: application/json</code>. What is <code>req.body</code>?",
          code: `const app = express();
app.post("/tasks", (req, res) => {
  res.json({ body: req.body });
});`,
          options: ["{ title: 'x' }", "{} (empty object)", "undefined", "The raw string '{\"title\":\"x\"}'"], answer: 2,
          explain: `Express never reads the body on its own: <code>req</code> is still the Node readable stream from Chapter 5. In <b>Express 5</b>, <code>req.body</code> is <code>undefined</code> until a body parser sets it. (In Express 4 it was <code>{}</code>, which hid the bug.) Add <code>app.use(express.json())</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Why Express?" sounds like a soft question, but interviewers use it to check whether you know what's underneath. If you can say exactly what Express adds over <code>node:http</code> (routing, middleware, helpers on <code>req</code>/<code>res</code>) and what it does <i>not</i> add (body parsing by default, validation, structure, security), you'll debug it calmly instead of guessing.</p>` },
        { type: "text", html: `<p>In Chapter 5 you wrote a server with <code>node:http</code>: one callback for every request, where you parse the URL, read the body stream and write the status yourself. Express keeps that model and adds three things:</p>
          <ul><li><b>Routing:</b> match a method + path pattern (<code>app.get("/tasks/:id", …)</code>) to a function, with path parameters parsed into <code>req.params</code>.</li>
          <li><b>Middleware:</b> a list of functions <code>(req, res, next)</code> that run in order for each request. Logging, auth, body parsing and error handling are all middleware.</li>
          <li><b>Helpers:</b> <code>req.query</code>, <code>req.get(header)</code>, <code>res.status()</code>, <code>res.json()</code> (sets <code>Content-Type</code> and stringifies), <code>res.location()</code>, <code>res.sendFile()</code>.</li></ul>
          <p><code>req</code> and <code>res</code> are still the Node objects, with extra methods. <code>app</code> itself is just a request handler function, which is why <code>app.listen(port)</code> is shorthand for <code>http.createServer(app).listen(port)</code>.</p>
          <p><b>Express 5</b> (current major, requires Node 18+) is mostly Express 4 with cleanups: rejected promises from async handlers go to error middleware, a stricter path syntax, <code>req.body</code> is <code>undefined</code> without a parser, <code>req.query</code> is read-only, and old deprecated APIs such as <code>app.del()</code> and <code>res.send(status)</code> are gone.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Middleware is like Angular <b>HTTP interceptors</b> (or an Axios interceptor chain in React): each one sees the request, may change it, and passes it on. Routes are like the Angular router config mapping paths to components. <b>Where it breaks:</b> an interceptor chain is built around one outgoing call and returns an Observable; Express middleware runs on the server for every incoming request, communicates by mutating <code>req</code>/<code>res</code>, and ends the chain by <i>sending a response</i>, not by returning a value.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>node:http only</b><span class="chip">createServer(handler)</span><span class="chip">parse req.url yourself</span><span class="chip">read body stream yourself</span><span class="chip">if/else per method+path</span><span class="chip">writeHead + end</span></div><div class="lane"><b>Express 5</b><span class="chip">express() = handler fn</span><span class="chip">req.query / req.params</span><span class="chip">express.json() middleware</span><span class="chip">app.get('/tasks/:id')</span><span class="chip">res.status(201).json()</span></div></div>`,
          caption: "Same HTTP underneath. Express replaces hand-written URL parsing, if/else routing and header writing with routes, middleware and helpers. It does not add validation, auth, or project structure; you add those as middleware and modules." },
        { type: "code", lang: "node", label: "hello.mjs: the Chapter 5 POST, now in Express 5", code: `import express from "express";

const app = express();
app.use(express.json());

app.post("/tasks/:projectId", (req, res) => {
  console.log("params:", req.params);
  console.log("query:", req.query);
  console.log("body:", req.body);
  res.status(201).json({ id: 42, ...req.body });
});

const server = app.listen(0, async () => {
  const r = await fetch(\`http://localhost:\${server.address().port}/tasks/7?notify=false\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Write TF-106" }),
  });
  console.log(r.status, r.headers.get("content-type"), await r.json());
  server.close();
});`,
          output: `params: [Object: null prototype] { projectId: '7' }
query: [Object: null prototype] { notify: 'false' }
body: { title: 'Write TF-106' }
201 application/json; charset=utf-8 { id: 42, title: 'Write TF-106' }`,
          note: "Run with <code>npm i express</code> first (Express 5.3.0 here). Walkthrough: <code>express.json()</code> read and parsed the stream into <code>req.body</code>; the router filled <code>req.params</code> from <code>:projectId</code>; <code>req.query</code> came from the query string. Both are null-prototype objects, so a key like <code>__proto__</code> can't pollute <code>Object.prototype</code>. Every value is a <b>string</b>: <code>'7'</code>, <code>'false'</code>. <code>res.json()</code> set <code>Content-Type</code> for us." },
        { type: "text", html: `<p><b>Real-world use at TaskFlow:</b> Express is the default choice for a small team's JSON API because it's tiny, stable and everyone knows it. Alternatives you should be able to name: <b>Fastify</b> (schema-based validation and serialization, faster JSON), <b>NestJS</b> (Angular-style modules and DI on top of Express or Fastify, Chapter 16), <b>Hono</b> (runs on many runtimes). Express's trade-off: freedom and a huge ecosystem, but you bring the structure.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Forgetting express.json() and then 'validating' an undefined req.body.",
          "Treating req.params.id or req.query.limit as numbers: they are always strings; convert and validate.",
          "Assuming Express validates input, adds security headers or limits rates: none of that is built in.",
          "Writing to req.query in Express 5 (e.g. a sanitizer middleware that reassigns it): it's a getter now; store cleaned values elsewhere such as res.locals.",
          "Thinking app.listen() is magic: it's http.createServer(app).listen(); you still need the server object for graceful shutdown.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "Why use Express instead of the built-in http module?",
          short: `<p><code>node:http</code> gives you one callback per request; everything else is manual. Express adds a router (method + path patterns, parsed params), a middleware chain for cross-cutting work like logging, auth and body parsing, and helpers like <code>res.json()</code>. It's still the same <code>req</code>/<code>res</code> underneath. The trade-off: it's minimal and unopinionated, so validation, structure and security are my job, and for schema-heavy or very high-throughput APIs I'd also consider Fastify or NestJS.</p>`,
          wrong: `<p>"Express is faster than http" or "Express handles concurrency/threads for you." It adds a little overhead on top of <code>node:http</code> and uses the same single event loop.</p>`,
          followup: "What changed between Express 4 and 5 that would affect an existing codebase?" },
        { type: "exercise", kind: "guided", title: "Port a Chapter 5 handler", html: `<p>Rewrite the Chapter 5 query-string exercise in Express: <code>GET /tasks?status=done&amp;limit=2</code> should return <code>{ status: "done", limit: 2 }</code>, with <code>limit</code> defaulting to 20.</p>`,
          solution: `app.get("/tasks", (req, res) => {
  const status = req.query.status;            // "done" (string or undefined)
  const limit = Number(req.query.limit ?? 20); // query values are strings
  res.json({ status, limit });
});`,
          output: `{"status":"done","limit":2}` },
        { type: "exercise", kind: "independent", title: "Express 4 → 5 audit", html: `<p>An old TaskFlow prototype uses Express 4. List what you'd check when upgrading these lines: <code>app.del("/tasks/:id", …)</code>, <code>app.get("/files/*", …)</code>, <code>if (!req.body.title)</code>, <code>req.query = sanitize(req.query)</code>, <code>res.send(404)</code>.</p>`,
          solution: `<p><code>app.del</code> was removed → <code>app.delete</code>. <code>/files/*</code> must be a <b>named</b> wildcard: <code>/files/*splat</code>. <code>req.body.title</code> throws a TypeError when no parser ran, because <code>req.body</code> is now <code>undefined</code> → ensure <code>express.json()</code> and use <code>req.body?.title</code>. <code>req.query</code> is a getter → keep sanitized values elsewhere. <code>res.send(404)</code> no longer sets a status → <code>res.sendStatus(404)</code> or <code>res.status(404).send(…)</code>. The official migration guide and the <code>@expressjs/codemod</code> tool cover the rest.</p>` },
        { type: "quiz", questions: [
          { q: "What does <code>app.listen(3000)</code> do?", options: ["Starts a new thread pool", "Calls http.createServer(app).listen(3000) and returns the server", "Starts a cluster of workers", "Only works in development"], answer: 1, explain: "The Express app is a request handler function passed to a normal Node HTTP server." },
          { q: "In Express 5, without a body parser, <code>req.body</code> is…", options: ["{}", "undefined", "null", "the raw Buffer"], answer: 1, explain: "Express 5 leaves it undefined; Express 4 defaulted to {}." },
          { q: "<code>GET /tasks/7?limit=5</code>: what is <code>typeof req.query.limit</code>?", options: ["number", "string", "bigint", "object"], answer: 1, explain: "Everything from the URL is a string; convert and validate." },
          { q: "Which is NOT built into Express?", options: ["Routing", "Middleware chain", "Input validation", "res.json()"], answer: 2, explain: "Validation is your job (or a library's), covered in Chapter 7." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Express = router + middleware chain + req/res helpers on top of node:http.",
          "app is a request handler; app.listen wraps http.createServer.",
          "Bodies need a parser (express.json()); without it req.body is undefined in Express 5.",
          "Params and query values are strings; validate and convert.",
          "Express 5: async errors forwarded, stricter paths, read-only req.query, removed deprecated APIs.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Say in one sentence what Express adds over node:http",
          "Write a POST route that reads JSON and returns 201",
          "Name three Express 4 → 5 breaking changes",
        ] },
        { type: "refs", links: [
          { title: "Express: Hello world & installing", url: "https://expressjs.com/en/starter/hello-world.html" },
          { title: "Express 5 API reference", url: "https://expressjs.com/en/5x/api.html" },
          { title: "Express: Migrating to Express 5", url: "https://expressjs.com/en/guide/migrating-5.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "routing",
      title: "Routing, params and the Express 5 path syntax",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "Both routes are registered in this order. What does <code>GET /tasks/stats</code> return?",
          code: `app.get("/tasks/:id", (req, res) => res.send(\`task \${req.params.id}\`));
app.get("/tasks/stats", (req, res) => res.send("stats"));`,
          options: ["stats", "task stats", "404", "An error: ambiguous routes"], answer: 1,
          explain: `Express checks routes <b>in registration order</b> and runs the first match. <code>:id</code> matches any segment, including the word <code>stats</code>, so the second route is never reached. Register specific paths before parameter paths.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Route order, string params and path syntax cause real outages: a stats page that suddenly returns "Task stats not found", or an Express 5 upgrade that crashes at startup because of an old <code>"*"</code> route. These are classic interview bug hunts.</p>` },
        { type: "text", html: `<p>A <b>route</b> = HTTP method + <b>path pattern</b> + one or more handlers: <code>app.get(path, ...handlers)</code>, also <code>post</code>, <code>put</code>, <code>patch</code>, <code>delete</code>, and <code>app.all</code> for any method. <code>app.route("/tasks/:id").get(…).patch(…)</code> groups methods on one path.</p>
          <ul><li><b>Path parameters</b> (<code>:id</code>) capture one segment into <code>req.params.id</code>, always a string.</li>
          <li><b>Query string</b> (<code>?status=done</code>) lands in <code>req.query</code>; it is not part of route matching.</li>
          <li><b>Order:</b> routes and middleware form one list, checked top to bottom. First match that sends a response wins.</li></ul>
          <p><b>Express 5 path syntax</b> (via <code>path-to-regexp</code> v8) is stricter than Express 4:</p>
          <ul><li>Wildcards must have a name: <code>/files/*filepath</code> (Express 4: <code>/files/*</code>). The value is an <b>array</b> of segments.</li>
          <li>Optional parts use braces: <code>/export{.:format}</code> (Express 4: <code>/export.:format?</code>).</li>
          <li>Regex characters inside path strings (<code>?</code>, <code>+</code>, <code>(</code> …) are no longer supported; use a <code>RegExp</code> object if you really need one.</li></ul>
          <p>A bad pattern throws <b>at startup</b> when the route is registered, which is good: you find it in CI, not in production traffic.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Same idea as React Router's <code>/tasks/:id</code> and Angular's <code>path: 'tasks/:id'</code> with <code>ActivatedRoute.params</code>. <b>Where it breaks:</b> React Router v6+ ranks routes by specificity, so <code>/tasks/stats</code> beats <code>/tasks/:id</code> wherever you write it. Express doesn't rank: it's strictly first-registered, first-served (Angular's router also matches in order, so Angular devs have the right instinct).</p>` },
        { type: "stepper", title: "How Express picks a route for GET /tasks/stats", steps: [
          { label: "Request arrives", html: "<p>The router walks its list of layers from the top.</p>", lanes: { "Router stack": ["use(express.json)", "get /tasks/:id", "get /tasks/stats"], "Request": ["GET /tasks/stats"] } },
          { label: "Middleware", html: "<p><code>app.use</code> layers match every path that starts with their mount path (here <code>/</code>), so <code>express.json()</code> runs and calls <code>next()</code>.</p>", lanes: { "Router stack": ["✓ use(express.json)", "get /tasks/:id", "get /tasks/stats"] } },
          { label: "First route check", html: "<p>Method GET matches; <code>/tasks/:id</code> matches with <code>id = 'stats'</code>. Its handler runs and sends <code>task stats</code>.</p>", lanes: { "Router stack": ["✓ use(express.json)", "▶ get /tasks/:id (id='stats')", "get /tasks/stats"] } },
          { label: "Never reached", html: "<p>The response is sent and no handler called <code>next()</code>, so the walk stops. The specific route is dead code. Fix: register <code>/tasks/stats</code> first, or constrain ids (validate <code>/^\\d+$/</code> and call <code>next('route')</code> when it doesn't match).</p>", lanes: { "Router stack": ["✓ use(express.json)", "✓ get /tasks/:id", "✗ get /tasks/stats (skipped)"] } },
        ] },
        { type: "code", lang: "node", label: "routes.mjs: order, named wildcards, optional segments", code: `import express from "express";

const app = express();
app.get("/tasks/:id", (req, res) => res.send(\`task \${req.params.id}\`));
app.get("/tasks/stats", (req, res) => res.send("stats"));          // never reached!
app.get("/files/*filepath", (req, res) => res.json(req.params.filepath));
app.get("/export{.:format}", (req, res) => res.send(\`format=\${req.params.format ?? "json"}\`));

try {
  app.get("/old/*", () => {});                                      // Express 4 style
} catch (e) {
  console.log("Express 5 rejects '/old/*':", e.message.split(";")[0]);
}

const server = app.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  for (const p of ["/tasks/5", "/tasks/stats", "/files/2026/dec/report.csv", "/export", "/export.csv"]) {
    console.log(p.padEnd(28), "→", await (await fetch(base + p)).text());
  }
  server.close();
});`,
          output: `Express 5 rejects '/old/*': Missing parameter name at index 6: /old/*
/tasks/5                     → task 5
/tasks/stats                 → task stats
/files/2026/dec/report.csv   → ["2026","dec","report.csv"]
/export                      → format=json
/export.csv                  → format=csv`,
          note: "Walkthrough: the old <code>*</code> throws when registered; the named wildcard returns an array (join with <code>'/'</code> to get a path, and never pass it straight to the file system: Chapter 3's <code>safeJoin</code>); <code>{.:format}</code> makes the extension optional." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Registering /tasks/:id before /tasks/stats or /tasks/search.",
          "Copying Express 4 patterns (/*, /:id?, regex characters in strings) into Express 5.",
          "Using req.params.id as a number in a lookup: Map.get('5') misses a key stored as 5.",
          "Putting filters in the path (/tasks/status/done) instead of the query string (/tasks?status=done).",
          "Building a file path straight from a wildcard param: path traversal (../../.env).",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How does Express decide which handler runs for a request?",
          short: `<p>The app holds one ordered list of layers: middleware from <code>app.use</code> (matches by path prefix) and routes (match method plus full path pattern). For each request Express walks the list from the top and runs every matching layer until one sends a response without calling <code>next()</code>. There's no "most specific wins" ranking, so I register static paths before parameterised ones and keep the 404 and error handlers last.</p>`,
          wrong: `<p>"Express picks the most specific route." That's React Router's behaviour, not Express's.</p>`,
          followup: "What does next('route') do, and how is it different from next()?" },
        { type: "bughunt", html: `<p>After upgrading to Express 5 the server won't start. The stack trace says <code>Missing parameter name</code>.</p>`,
          code: `app.get("/tasks/:id?", getTaskOrList);
app.get("/assets/*", serveAsset);`,
          hint: "Two Express 4 path features changed syntax.",
          answer: `<p>Express 5 dropped <code>?</code> for optional params and unnamed <code>*</code>. Use <code>app.get("/tasks{/:id}", …)</code> (or, better, two explicit routes <code>/tasks</code> and <code>/tasks/:id</code>) and <code>app.get("/assets/*path", …)</code>. Note <code>req.params.path</code> is now an array of segments.</p>` },
        { type: "exercise", kind: "guided", title: "Route table for TF-106", html: `<p>Write the Express route registrations for: list tasks, task stats, one task, create, update (partial), delete. Get the order right.</p>`,
          solution: `app.get("/v1/tasks", listTasks);
app.get("/v1/tasks/stats", taskStats);   // before :id
app.get("/v1/tasks/:id", getTask);
app.post("/v1/tasks", createTask);
app.patch("/v1/tasks/:id", updateTask);
app.delete("/v1/tasks/:id", deleteTask);`,
          output: "(route table only; no output)" },
        { type: "exercise", kind: "independent", title: "Numeric ids only", html: `<p>Make <code>GET /v1/tasks/:id</code> only handle numeric ids and let anything else fall through to later routes (and eventually the 404). Two approaches: one with a check in the handler, one with a param handler <code>router.param("id", …)</code>.</p>`,
          solution: `// 1) inside the route
app.get("/v1/tasks/:id", (req, res, next) => {
  if (!/^\\d+$/.test(req.params.id)) return next("route"); // skip to the next matching route
  res.json(getTask(Number(req.params.id)));
});
// 2) once for every route that has :id on this router
router.param("id", (req, res, next, id) => {
  if (!/^\\d+$/.test(id)) return next("route");
  req.taskId = Number(id);
  next();
});` },
        { type: "quiz", questions: [
          { q: "Valid Express 5 catch-all for everything under /files?", options: ["/files/*", "/files/*splat", "/files/(.*)", "/files/:path*"], answer: 1, explain: "Wildcards need a name in Express 5." },
          { q: "<code>req.params.filepath</code> for <code>/files/a/b.txt</code> with route <code>/files/*filepath</code>?", options: ["'a/b.txt'", "['a', 'b.txt']", "'b.txt'", "undefined"], answer: 1, explain: "Named wildcards return an array of segments in Express 5." },
          { q: "Where should a filter like status=done go?", options: ["Path: /tasks/done", "Query: /tasks?status=done", "A header", "The body of a GET"], answer: 1, explain: "Filters, sort and pagination are query parameters on the collection." },
          { q: "When is an invalid Express 5 route pattern reported?", options: ["On the first matching request", "When the route is registered (startup)", "Never; it's ignored", "Only in production"], answer: 1, explain: "path-to-regexp parses it at registration and throws." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Routes are checked in registration order; first match that responds wins.",
          "Specific paths before :params; 404 and error handlers last.",
          "Params and query are strings; validate them.",
          "Express 5: named wildcards (*name → array), optional parts in {braces}, no regex chars in strings.",
          "Bad patterns fail at startup, so CI catches them.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Order a route table so nothing is shadowed",
          "Translate Express 4 wildcard/optional paths to Express 5",
          "Use next('route') to skip a non-matching handler",
        ] },
        { type: "refs", links: [
          { title: "Express: Routing guide", url: "https://expressjs.com/en/guide/routing.html" },
          { title: "Express: Migrating to Express 5 (path route matching)", url: "https://expressjs.com/en/guide/migrating-5.html" },
          { title: "path-to-regexp README", url: "https://github.com/pillarjs/path-to-regexp" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "middleware",
      title: "Middleware, next() and why order is everything",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "What order do the logs print for <code>GET /v1/tasks</code>?",
          code: `app.use((req, res, next) => { console.log("A"); next(); console.log("D"); });
app.use("/v1", (req, res, next) => { console.log("B"); next(); });
app.get("/v1/tasks", (req, res) => { console.log("C"); res.json([]); });`,
          options: ["A B C D", "A D B C", "A B C (D never runs)", "C B A D"], answer: 0,
          explain: `<code>next()</code> is a plain function call: it runs the next matching layer <b>synchronously</b> right there, and when that returns, the code after <code>next()</code> continues. So D logs after C. (With async work in the chain, the code after <code>next()</code> may run before the response is sent: don't rely on it for "after" logic; use <code>res.on("finish")</code>.)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Almost every Express bug in production is an ordering bug: auth placed after the route, the JSON parser after the router, CORS after auth (the Chapter 5 preflight bug), a 404 handler above real routes, or middleware that forgets <code>next()</code> and leaves requests hanging until the client times out.</p>` },
        { type: "text", html: `<p><b>Middleware</b> is a function <code>(req, res, next)</code>. For each request it can do exactly one of three things:</p>
          <ul><li><b>Pass on:</b> call <code>next()</code> to run the next matching layer (optionally after changing <code>req</code>, e.g. setting <code>req.user</code>).</li>
          <li><b>Respond:</b> send a response (<code>res.json</code>, <code>res.status(401).end()</code>) and <i>not</i> call <code>next()</code>. This ends the chain.</li>
          <li><b>Fail:</b> call <code>next(err)</code> (or, in Express 5, throw / return a rejected promise) to jump to error middleware.</li></ul>
          <p>If it does none of these, the request <b>hangs</b>: no response, until the client or a proxy times out. Calling <code>next()</code> <i>and</i> responding causes "Cannot set headers after they are sent".</p>
          <p>Where middleware applies: <code>app.use(fn)</code> for all paths; <code>app.use("/v1", fn)</code> for paths starting with <code>/v1</code>; <code>app.get("/x", fn1, fn2)</code> only on that route. Data for later layers goes on <code>req</code> (<code>req.user</code>, <code>req.id</code>) or <code>res.locals</code>.</p>
          <p>A typical order: request id → logging → security headers / CORS → body parsers → rate limit → auth → routes → 404 → error handler.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like Angular interceptors, each step handles the request and hands off with <code>next.handle(req)</code> / <code>next()</code>. A Redux middleware <code>store =&gt; next =&gt; action</code> is even closer: forget to call <code>next(action)</code> and the action silently disappears. <b>Where it breaks:</b> Express has no return value to pass back up; the "result" is a side effect (the response), so "after" logic belongs in <code>res.on("finish")</code>, not after <code>next()</code>.</p>` },
        { type: "stepper", title: "Request lifecycle through TaskFlow's middleware", steps: [
          { label: "requestId", html: "<p>Reads <code>X-Request-Id</code> or creates a UUID, sets <code>req.id</code> and the response header, calls <code>next()</code>.</p>", lanes: { "Chain": ["▶ requestId", "logger", "json", "auth", "route", "404", "error"], "req": ["id=7f3…"] } },
          { label: "logger", html: "<p>Registers <code>res.on('finish')</code> to log method, URL, status and duration later, then <code>next()</code>.</p>", lanes: { "Chain": ["✓ requestId", "▶ logger", "json", "auth", "route", "404", "error"] } },
          { label: "express.json()", html: "<p>Content-Type is JSON, so it reads the stream (max 100 kB by default), parses it and sets <code>req.body</code>. Bad JSON → <code>next(err)</code> with status 400.</p>", lanes: { "Chain": ["✓ requestId", "✓ logger", "▶ json", "auth", "route", "404", "error"], "req": ["id", "body={title}"] } },
          { label: "auth", html: "<p>Checks the token, sets <code>req.user</code>. No token → responds 401 and stops (no <code>next()</code>). Chapter 10 builds this.</p>", lanes: { "Chain": ["✓ requestId", "✓ logger", "✓ json", "▶ auth", "route", "404", "error"], "req": ["id", "body", "user"] } },
          { label: "Route handler", html: "<p><code>POST /v1/tasks</code> matches: validate, save, <code>res.status(201).json(task)</code>. Chain ends; 404 and error handlers are skipped.</p>", lanes: { "Chain": ["✓ requestId", "✓ logger", "✓ json", "✓ auth", "▶ route → 201", "404", "error"] } },
          { label: "finish", html: "<p>The response is flushed; the logger's <code>'finish'</code> listener prints <code>POST /v1/tasks 201 3.1ms id=7f3…</code>.</p>", lanes: { "Chain": ["done"], "Log": ["POST /v1/tasks 201 3.1ms"] } },
        ] },
        { type: "code", lang: "js", run: true, label: "Runnable: a 15-line middleware engine (pure JS, the core idea of Express's router)", code: `function compose(stack) {
  return (req, res) => {
    let i = 0;
    function next(err) {
      const layer = stack[i++];
      if (!layer) return console.log("end of chain:", err ? "500 " + err.message : "404");
      const isErrorHandler = layer.length === 4;          // Express checks fn.length too
      if (err && isErrorHandler) return layer(err, req, res, next);
      if (!err && !isErrorHandler) {
        try { return layer(req, res, next); } catch (e) { return next(e); }
      }
      next(err);                                          // skip layers of the wrong kind
    }
    next();
  };
}

const app = compose([
  (req, res, next) => { req.id = "r1"; console.log("requestId"); next(); },
  (req, res, next) => { console.log("auth for", req.user ?? "nobody"); if (!req.user) throw new Error("no token"); next(); },
  (req, res, next) => { console.log("handler (skipped on error)"); },
  (err, req, res, next) => { console.log("error handler:", err.message, "id=" + req.id); },
]);

app({ user: "priya" }, {});
console.log("---");
app({}, {});`,
          output: `requestId
auth for priya
handler (skipped on error)
---
requestId
auth for nobody
error handler: no token id=r1`,
          note: "This is a simplified model (no path matching), but it's the real trick: <code>next</code> is a closure over an index, error handlers are recognised by having 4 parameters, and a thrown error skips normal layers until an error handler is found." },
        { type: "code", lang: "node", label: "order.mjs: real Express, including a middleware that forgets next()", code: `import express from "express";

const app = express();
app.use((req, res, next) => { console.log("1 requestId"); next(); console.log("6 back in requestId (after next returned)"); });
app.use("/v1", (req, res, next) => { console.log("2 auth"); next(); });
app.get("/v1/tasks", (req, res, next) => { console.log("3 cache check: miss"); next(); },
                      (req, res) => { console.log("4 handler"); res.json([]); console.log("5 response sent"); });
app.get("/v1/hang", (req, res, next) => { console.log("forgot next()"); });

const server = app.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  console.log("status", (await fetch(base + "/v1/tasks")).status);
  try {
    await fetch(base + "/v1/hang", { signal: AbortSignal.timeout(500) });
  } catch (e) {
    console.log("client gave up:", e.name);
  }
  server.closeAllConnections();
  server.close();
});`,
          output: `1 requestId
2 auth
3 cache check: miss
4 handler
5 response sent
6 back in requestId (after next returned)
status 200
1 requestId
2 auth
forgot next()
6 back in requestId (after next returned)
client gave up: TimeoutError`,
          note: "Walkthrough: a route can have several handlers (3 then 4). The hanging route never responds; the server keeps the socket open until the client's 500 ms timeout aborts. In production that's a request stuck until the load balancer's timeout, which looks like a slow API, not an error." },
        { type: "text", html: `<p><b>Real-world use at TaskFlow:</b> <code>project/api/src/app.js</code> wires exactly the chain in the stepper (auth arrives in Chapter 10). Common third-party middleware you'll meet: <code>cors</code>, <code>helmet</code> (security headers), <code>express-rate-limit</code>, <code>morgan</code> or <code>pino-http</code> (logging), <code>compression</code>. Built in: <code>express.json()</code>, <code>express.urlencoded()</code>, <code>express.static()</code>, <code>express.raw()</code>, <code>express.text()</code>.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Forgetting next() (request hangs) or calling next() after responding (headers already sent).",
          "Registering auth, CORS or the body parser after the routes they're meant to protect or feed.",
          "Putting the 404 handler above routers, so every request is 404.",
          "Doing 'after the response' work after next() instead of in res.on('finish').",
          "Running expensive middleware globally (e.g. parsing 50 MB uploads) instead of only on the route that needs it.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What is middleware in Express and why does order matter?",
          short: `<p>Middleware is a function <code>(req, res, next)</code> in an ordered pipeline. Each one either passes control with <code>next()</code>, ends the request by responding, or reports an error with <code>next(err)</code>. Express runs them in the order they're registered, so order is behaviour: the body parser must come before routes that read <code>req.body</code>, CORS before auth so preflights get answered, auth before protected routes, and the 404 and error handlers last. If one forgets both <code>next()</code> and responding, the request hangs.</p>`,
          wrong: `<p>"Middleware runs in parallel" or "Express sorts middleware by type." It's a strict sequence in registration order.</p>`,
          followup: "How would you measure the time each request takes, including the response being sent?" },
        { type: "bughunt", html: `<p><code>POST /v1/tasks</code> always fails validation with "title is required", even though the client sends a correct JSON body.</p>`,
          code: `const app = express();
app.use("/v1/tasks", tasksRouter);
app.use(express.json());
app.use(errorHandler);`,
          hint: "When does req.body get filled?",
          answer: `<p><code>express.json()</code> is registered after the router, so when the route runs <code>req.body</code> is still <code>undefined</code>. Move <code>app.use(express.json())</code> above the routers. In Express 4 the same bug showed up as an empty <code>{}</code>, which was even harder to spot.</p>` },
        { type: "exercise", kind: "guided", title: "Response-time header", html: `<p>Write middleware that adds <code>X-Response-Time: 3.2ms</code> to every response. Hint: headers must be set before they're sent, so you can't do it in <code>'finish'</code>. Look at <code>res.writeHead</code> or measure up to the handler.</p>`,
          solution: `export function responseTime(req, res, next) {
  const start = performance.now();
  const writeHead = res.writeHead;
  res.writeHead = function (...args) {          // runs right before headers go out
    res.setHeader("X-Response-Time", (performance.now() - start).toFixed(1) + "ms");
    return writeHead.apply(this, args);
  };
  next();
}
// The 'response-time' npm package does exactly this.` },
        { type: "exercise", kind: "independent", title: "Require JSON on writes", html: `<p>Write a middleware <code>requireJson</code> for POST/PUT/PATCH that answers <code>415</code> in Problem Details format unless <code>Content-Type</code> is JSON, and mount it only on <code>/v1</code>. Then decide: should it run before or after <code>express.json()</code>? Why?</p>`,
          solution: `export function requireJson(req, res, next) {
  const writes = ["POST", "PUT", "PATCH"];
  if (writes.includes(req.method) && !req.is("application/json")) {
    return res.status(415).type("application/problem+json")
      .json({ type: "about:blank", title: "Unsupported Media Type", status: 415, requestId: req.id });
  }
  next();
}
app.use("/v1", requireJson);
// Before express.json(): it rejects early without reading the body, and express.json()
// silently skips non-JSON content types, which would otherwise leave req.body undefined.` },
        { type: "quiz", questions: [
          { q: "A middleware neither calls next() nor responds. Result?", options: ["Express calls next() automatically", "The request hangs until a timeout", "404", "500"], answer: 1, explain: "Express waits; nothing is sent." },
          { q: "Where do you put data for later middleware?", options: ["Global variables", "req (e.g. req.user) or res.locals", "process.env", "A module-level let"], answer: 1, explain: "Per-request state lives on req/res. Globals are shared by every concurrent request." },
          { q: "<code>app.use('/v1', fn)</code> runs for…", options: ["Only exactly /v1", "Any method on paths starting with /v1", "Only GET /v1", "Every path"], answer: 1, explain: "use() matches by path prefix and any method." },
          { q: "Correct order?", options: ["routes → json → 404 → errors", "json → routes → 404 → errors", "errors → json → routes → 404", "404 → json → routes → errors"], answer: 1, explain: "Parsers before routes; catch-alls last." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Middleware = (req, res, next): pass on, respond, or fail. Never none, never two.",
          "Order of registration is order of execution.",
          "Parsers → security/CORS → auth → routes → 404 → error handler.",
          "Per-request data on req or res.locals, never in module globals.",
          "Use res.on('finish') for after-response work like logging.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Predict the log order of a middleware chain",
          "Explain why a request hangs and find the missing next()",
          "Write a logging middleware with timing",
          "Order TaskFlow's middleware from memory",
        ] },
        { type: "refs", links: [
          { title: "Express: Using middleware", url: "https://expressjs.com/en/guide/using-middleware.html" },
          { title: "Express: Writing middleware", url: "https://expressjs.com/en/guide/writing-middleware.html" },
          { title: "Node.js docs: http.ServerResponse 'finish' event", url: "https://nodejs.org/api/http.html#event-finish" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "error-handling",
      title: "Error middleware: Express 5 async errors vs Express 4",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "<code>findTask</code> rejects with a 404 error. What does the client get in <b>Express 5</b>? And in <b>Express 4</b>?",
          code: `app.get("/tasks/:id", async (req, res) => {
  const task = await findTask(req.params.id); // rejects
  res.json(task);
});
app.use((err, req, res, next) => res.status(err.status ?? 500).json({ error: err.message }));`,
          options: ["Both: 404 JSON", "Express 5: 404 JSON. Express 4: request hangs + unhandled rejection", "Express 5: hangs. Express 4: 404", "Both: process crashes"], answer: 1,
          explain: `Express 5's router checks whether a handler returned a promise and, if it rejects, calls <code>next(err)</code> for you. Express 4 ignored the returned promise: the rejection was unhandled (logged, and since Node 15 the default <code>--unhandled-rejections=throw</code> crashes the process) and the client got no response.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>This is TF-106's crash. "How do you handle errors in async Express routes?" is one of the most asked Express questions, and the right answer depends on the version. Error handling also decides what leaks to clients (stack traces, SQL) and whether one bad request can take down the server for everyone.</p>` },
        { type: "text", html: `<p>An <b>error-handling middleware</b> has <b>four</b> parameters: <code>(err, req, res, next)</code>. Express recognises it by the function's parameter count, so keep all four even if <code>next</code> is unused. It is skipped during normal flow and only runs once an error is raised. Register it <b>last</b>.</p>
          <p>How errors reach it:</p>
          <ul><li><b>Sync throw</b> in a handler: caught by Express (4 and 5).</li>
          <li><b><code>next(err)</code></b>: works in both versions, and is the only way from callback-style code (<code>fs.readFile(p, (e, d) =&gt; e ? next(e) : …)</code>).</li>
          <li><b>Rejected promise / throw inside <code>async</code></b>: Express <b>5</b> forwards it automatically. Express <b>4</b> needs a wrapper (<code>asyncHandler</code>, <code>express-async-errors</code>) or try/catch + <code>next(err)</code> in every route.</li>
          <li>Errors in a callback or timer <i>outside</i> the promise chain (e.g. inside <code>setTimeout</code>) are never caught by Express in any version.</li></ul>
          <p>Without your own handler, Express's default one responds 500 with the stack trace in development (<code>NODE_ENV</code> not <code>production</code>) and a plain message in production. Always add your own, in your API's error format. And if headers were already sent (e.g. mid-stream), delegate with <code>next(err)</code> so Express closes the connection.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like a React <b>error boundary</b> or Angular's global <code>ErrorHandler</code>: one place that catches what components below it throw and shows a fallback. <b>Where it breaks:</b> React error boundaries don't catch errors in async code or event handlers. Express 4 had the same blind spot for promises; Express 5 closed it for rejected promises returned by handlers, but not for callbacks or timers.</p>` },
        { type: "table", head: ["Situation", "Express 4", "Express 5"], rows: [
          ["throw inside a sync handler", "→ error middleware", "→ error middleware"],
          ["next(err)", "→ error middleware", "→ error middleware"],
          ["async handler rejects / throws", "unhandled rejection, request hangs (crash on Node 15+ default)", "→ error middleware"],
          ["throw inside setTimeout / event callback", "process crash (uncaughtException)", "process crash (uncaughtException)"],
          ["express.json() gets bad JSON", "err.status = 400", "err.status = 400"],
        ] },
        { type: "code", lang: "node", label: "errors.mjs: Express 5 forwards sync throws and async rejections", code: `import express from "express";

const app = express();
const findTask = async (id) => { throw Object.assign(new Error(\`Task \${id} not found\`), { status: 404 }); };

app.get("/sync", (req, res) => { throw new Error("sync boom"); });
app.get("/async/:id", async (req, res) => { res.json(await findTask(req.params.id)); });
app.post("/nobody", (req, res) => res.json({ body: req.body ?? "undefined (no parser)" }));

app.use((err, req, res, next) => {
  console.log("error handler got:", err.message);
  res.status(err.status ?? 500).json({ error: err.message });
});

const server = app.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  for (const [m, p] of [["GET", "/sync"], ["GET", "/async/99"], ["POST", "/nobody"]]) {
    const r = await fetch(base + p, { method: m, headers: { "content-type": "application/json" }, body: m === "POST" ? '{"a":1}' : undefined });
    console.log(m, p, "→", r.status, await r.text());
  }
  server.close();
});`,
          output: `error handler got: sync boom
GET /sync → 500 {"error":"sync boom"}
error handler got: Task 99 not found
GET /async/99 → 404 {"error":"Task 99 not found"}
POST /nobody → 200 {"body":"undefined (no parser)"}`,
          note: "Walkthrough: no try/catch anywhere, yet the async 404 reached the error handler. The error carries its own <code>status</code>, so one handler maps errors to HTTP. (This demo echoes <code>err.message</code> for 500s; the TaskFlow handler below doesn't, because internal messages can leak SQL or file paths.)" },
        { type: "code", lang: "js", label: "Express 4 only: the wrapper you no longer need in Express 5", code: `// Express 4: forward async errors yourself
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get("/tasks/:id", asyncHandler(async (req, res) => {
  res.json(await findTask(req.params.id));
}));`,
          note: "You'll see this in older codebases, or the <code>express-async-errors</code> package, which patches Express 4 to do the same. In Express 5, remove them: they still work but add noise." },
        { type: "code", lang: "node", label: "project/api/src/middleware/errors.js: TaskFlow's Problem Details handler", code: `import { STATUS_CODES } from "node:http";

// 404 for unmatched routes + one error handler that answers in Problem Details (RFC 9457, DECISIONS D15).
export function notFound(req, res, next) {
  next(Object.assign(new Error(\`No route for \${req.method} \${req.path}\`), { status: 404 }));
}

// Express spots error handlers by their 4 parameters, so keep \`next\` even if unused.
export function errorHandler(err, req, res, next) {
  // express.json() sets err.status = 400 on bad JSON and 413 on too-large bodies.
  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) console.error(err);
  if (res.headersSent) return next(err); // let Express close the half-sent response
  res.status(status).type("application/problem+json").json({
    type: "about:blank",
    title: STATUS_CODES[status] ?? "Error",
    status,
    ...(status < 500 && { detail: err.message }), // never leak 5xx internals to clients
    ...(err.errors && { errors: err.errors }),
    requestId: req.id,
  });
}`,
          output: `→ 400 application/problem+json; charset=utf-8 {"type":"about:blank","title":"Bad Request","status":400,"detail":"Expected property name or '}' in JSON at position 1 (line 1 column 2)","requestId":"20fde533-c50f-4ddd-b7e2-a28a2b0cce24"}
→ 404 application/problem+json; charset=utf-8 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 99 not found","requestId":"211af9f9-a74c-4466-afb2-fbc73fbdfcb0"}`,
          note: "Output from <code>project/api/smoke.mjs</code> (bad JSON body, then a missing task). 4xx messages are written by us and safe to show; 5xx details stay in the server log, and the <code>requestId</code> lets support find them. Chapter 7 replaces <code>Object.assign(new Error…)</code> with proper error classes." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Error handler with 3 parameters: Express treats it as normal middleware and never passes it the error.",
          "Registering the error handler before the routes.",
          "Sending err.stack or raw DB messages to clients for 500s.",
          "Using an async wrapper on Express 4 for some routes and forgetting it on others.",
          "Throwing inside setTimeout or an event callback and expecting Express to catch it.",
          "Calling process.exit() or ignoring errors in the handler instead of logging with a request id.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How do you handle errors in async route handlers in Express?",
          short: `<p>It depends on the version. In Express 5, if an async handler throws or its promise rejects, the router calls <code>next(err)</code> for me, so I just throw typed errors and let one 4-argument error middleware, registered last, map them to status codes and a consistent body. In Express 4 the returned promise is ignored, so I'd wrap handlers with an <code>asyncHandler</code> that does <code>.catch(next)</code> or use <code>express-async-errors</code>. Either way: never send stack traces for 500s, log them with a request id, and remember errors in timers or callbacks outside the promise chain still aren't caught.</p>`,
          wrong: `<p>"Put try/catch in every route" (works, but duplicates error mapping everywhere) or "Express catches all errors automatically" (not async in v4, never callbacks/timers).</p>`,
          followup: "What should happen when an error occurs after part of a streamed response was already sent?" },
        { type: "bughunt", html: `<p>Errors from routes return Express's default HTML page instead of TaskFlow's JSON, even though this handler is registered last.</p>`,
          code: `app.use((err, req, res) => {
  res.status(err.status ?? 500).json({ title: err.message });
});`,
          hint: "How does Express know a function is an error handler?",
          answer: `<p>It has only <b>3</b> parameters, so Express treats it as normal middleware <code>(req, res, next)</code> (with confusingly named arguments) and skips it while an error is pending. Add the fourth parameter: <code>(err, req, res, next)</code>. Linters often flag the unused <code>next</code>; keep it anyway.</p>` },
        { type: "exercise", kind: "guided", title: "Callback API inside a route", html: `<p>A legacy helper <code>loadAttachment(id, cb)</code> uses Node-style callbacks. Write a route that sends the result or forwards the error correctly in both Express 4 and 5.</p>`,
          solution: `app.get("/v1/attachments/:id", (req, res, next) => {
  loadAttachment(req.params.id, (err, file) => {
    if (err) return next(err);   // a throw here would be uncaught in ANY Express version
    res.type(file.mime).send(file.data);
  });
});
// Or promisify it (util.promisify) and use an async handler in Express 5.` },
        { type: "exercise", kind: "independent", title: "Map database errors", html: `<p>Chapter 8 will throw driver errors such as a unique-constraint violation (SQLite <code>SQLITE_CONSTRAINT_UNIQUE</code>, Postgres code <code>23505</code>). Extend <code>errorHandler</code> so these become <code>409 Conflict</code> with a safe message, without leaking the SQL. Where should this mapping live long term?</p>`,
          solution: `<p>Before computing <code>status</code>: <code>if (err.code === "23505" || err.code === "SQLITE_CONSTRAINT_UNIQUE") { err = Object.assign(new Error("Resource already exists"), { status: 409 }); }</code>. Long term the <b>repository/service layer</b> should translate driver errors into domain errors (e.g. <code>ConflictError</code>) so the HTTP layer doesn't know which database you use; Chapter 7 sets up those layers.</p>` },
        { type: "quiz", questions: [
          { q: "How does Express identify error-handling middleware?", options: ["Its name contains 'error'", "It has exactly 4 parameters", "It's registered with app.error()", "It returns a rejected promise"], answer: 1, explain: "Function arity (fn.length === 4)." },
          { q: "Express 5, async handler throws. What happens?", options: ["Process crashes", "Request hangs", "The rejection is passed to next(err)", "Express retries the handler"], answer: 2, explain: "Express 5 forwards rejected promises to error middleware." },
          { q: "Express 4, async handler throws, no wrapper. What happens?", options: ["Error middleware runs", "Unhandled rejection; client gets no response", "404", "Express 4 doesn't support async functions"], answer: 1, explain: "Express 4 ignores the returned promise." },
          { q: "Which error is NOT caught by Express 5 automatically?", options: ["throw in a sync handler", "rejected await in an async handler", "throw inside setTimeout in a handler", "next(err)"], answer: 2, explain: "A timer callback runs later, outside the handler's promise; it becomes an uncaughtException." },
          { q: "Safe 500 response body?", options: ["err.stack", "The SQL that failed", "Generic title + requestId", "The full err object"], answer: 2, explain: "Details go to logs; the client gets a generic message and an id to quote." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Error middleware has 4 parameters and goes last.",
          "Express 5 forwards async throws/rejections; Express 4 needs a wrapper.",
          "Callbacks and timers are never caught: use next(err) or promisify.",
          "Errors carry a status; one handler maps them to Problem Details.",
          "Log 5xx with a request id; never send stacks or SQL to clients.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain Express 4 vs 5 async error behaviour",
          "Write a Problem Details error handler",
          "Spot a 3-parameter 'error handler' bug",
          "Forward callback errors with next(err)",
        ] },
        { type: "refs", links: [
          { title: "Express: Error handling", url: "https://expressjs.com/en/guide/error-handling.html" },
          { title: "Express: Migrating to Express 5 (rejected promises)", url: "https://expressjs.com/en/guide/migrating-5.html" },
          { title: "Node.js CLI: --unhandled-rejections", url: "https://nodejs.org/api/cli.html#--unhandled-rejectionsmode" },
          { title: "RFC 9457: Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/rfc/rfc9457" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "routers-project",
      title: "Routers, modular routes and the TaskFlow API skeleton",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "A comments router is mounted with <code>tasks.use(\"/:taskId/comments\", comments)</code>, and <code>comments</code> was created with <code>Router()</code> (no options). Inside <code>comments.get(\"/\")</code>, what is <code>req.params.taskId</code> for <code>GET /v1/tasks/5/comments</code>?",
          code: `const comments = Router();
comments.get("/", (req, res) => res.json(req.params.taskId));
tasks.use("/:taskId/comments", comments);
app.use("/v1/tasks", tasks);`,
          options: ["'5'", "5", "undefined", "It throws"], answer: 2,
          explain: `Each router only sees its <b>own</b> params by default. Parent params like <code>:taskId</code> are invisible unless the child router is created with <code>Router({ mergeParams: true })</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>A single <code>app.js</code> with 60 routes is where Express projects go to die. Routers let each feature own its paths and middleware, keep files small, and make tests target one feature. Senior interviews ask "how do you structure an Express app?", and the answer starts here (Chapter 7 adds controllers, services and repositories).</p>` },
        { type: "text", html: `<p>An <b><code>express.Router()</code></b> is a mini app: it has its own middleware and routes but no <code>listen</code>. You <b>mount</b> it at a path with <code>app.use("/v1/tasks", tasksRouter)</code>; inside it, paths are relative (<code>"/"</code>, <code>"/:id"</code>).</p>
          <ul><li><code>req.baseUrl</code> = where it's mounted (<code>/v1/tasks</code>), <code>req.path</code> = the rest, <code>req.originalUrl</code> = the full original URL (use this in logs).</li>
          <li><code>router.use(fn)</code> runs only for requests that entered this router: good for feature-specific auth or validation.</li>
          <li><code>Router({ mergeParams: true })</code> lets a nested router read parent params.</li>
          <li>Separate <b>building</b> the app (<code>createApp()</code> in <code>app.js</code>) from <b>starting</b> it (<code>listen</code> in <code>server.js</code>), so tests can create the app without opening a port.</li></ul>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Routers are Angular's lazy-loaded feature route modules (<code>loadChildren</code>) or nested React Router <code>&lt;Route&gt;</code> trees: each feature owns a sub-tree of URLs. <b>Where it breaks:</b> Express routers aren't lazy, and child routes don't automatically see parent params (Angular's <code>paramsInheritanceStrategy</code> has the same trap). Every router is still checked in order by the parent.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>project/api/src</b><span class="chip">server.js → listen(PORT)</span><span class="chip">app.js → createApp()</span><span class="chip">middleware/requestId.js</span><span class="chip">middleware/logger.js</span><span class="chip">middleware/errors.js</span><span class="chip">routes/tasks.js</span></div><div class="lane"><b>Request path</b><span class="chip">/v1/tasks/5</span><span class="chip">app.use('/v1/tasks', tasksRouter)</span><span class="chip">baseUrl = /v1/tasks</span><span class="chip">router.get('/:id')</span><span class="chip">path = /5, params.id = '5'</span></div></div>`,
          caption: "Left: TaskFlow's first file layout. Right: how a URL is split between the mount path (baseUrl) and the router's own path. server.js only starts the app; app.js builds it so tests can import it." },
        { type: "code", lang: "node", label: "router.mjs: mounting, router-level middleware, mergeParams", code: `import express, { Router } from "express";

const comments = Router({ mergeParams: true });
comments.get("/", (req, res) => res.json({ taskId: req.params.taskId, path: req.path, baseUrl: req.baseUrl }));

const tasks = Router();
tasks.use((req, res, next) => { console.log("tasks router middleware:", req.method, req.originalUrl); next(); });
tasks.get("/:id", (req, res) => res.json({ id: req.params.id }));
tasks.use("/:taskId/comments", comments);

const app = express();
app.use("/v1/tasks", tasks);
app.get("/health", (req, res) => res.send("ok"));

const server = app.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  for (const p of ["/v1/tasks/5", "/v1/tasks/5/comments", "/health"]) console.log(p, "→", await (await fetch(base + p)).text());
  server.close();
});`,
          output: `tasks router middleware: GET /v1/tasks/5
/v1/tasks/5 → {"id":"5"}
tasks router middleware: GET /v1/tasks/5/comments
/v1/tasks/5/comments → {"taskId":"5","path":"/","baseUrl":"/v1/tasks/5/comments"}
/health → ok`,
          note: "Walkthrough: the tasks router's middleware ran only for <code>/v1/tasks…</code>, not <code>/health</code>. Thanks to <code>mergeParams</code> the comments router sees <code>taskId</code>. Inside a mounted router <code>req.path</code> is relative, so logs should use <code>req.originalUrl</code>." },
        { type: "code", lang: "node", label: "project/api/src/app.js: the TF-106 skeleton", code: `import express from "express";
import { requestId } from "./middleware/requestId.js";
import { logger } from "./middleware/logger.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import { tasksRouter } from "./routes/tasks.js";

// Builds the app without listening, so tests (ch12) can use it directly.
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);                        // 1. every later log/error can use req.id
  app.use(logger);                           // 2. logs when the response finishes
  app.use(express.json({ limit: "100kb" })); // 3. parse JSON bodies into req.body
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.use("/v1/tasks", tasksRouter);         // 4. feature routers
  app.use(notFound);                         // 5. nothing matched → 404
  app.use(errorHandler);                     // 6. last: 4-arg error handler
  return app;
}`,
          output: `POST /v1/tasks 201 17.5ms id=59e29610-f79f-4829-9d83-ea1ff06a4fae
→ 201 application/json; charset=utf-8 {"id":1,"title":"Write TF-106","status":"todo"}
→ 422 application/problem+json; charset=utf-8 {"type":"about:blank","title":"Unprocessable Entity","status":422,"detail":"Validation failed","errors":[{"field":"title","message":"title is required"}],"requestId":"a17a8a3a-a51d-4fd8-84ed-be891d8e4c2c"}
→ 200 application/json; charset=utf-8 {"id":1,"title":"Write TF-106","status":"todo"}
→ 204
→ 404 application/problem+json; charset=utf-8 {"type":"about:blank","title":"Not Found","status":404,"detail":"No route for GET /nope","requestId":"513e4f27-610b-4631-ad9b-9bb06e5af9e5"}`,
          note: "Run it yourself: <code>cd project/api &amp;&amp; npm install &amp;&amp; node smoke.mjs</code> (excerpt of the real output above; ids differ every run), or <code>npm run dev</code> and call <code>http://localhost:3000/v1/tasks</code>. <code>routes/tasks.js</code> keeps tasks in a <code>Map</code> for now; Chapter 7 splits it into layers and Chapter 8 moves it to SQLite. <code>app.disable('x-powered-by')</code> stops advertising Express in a response header." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "One giant app.js with every route and helper.",
          "Calling listen() inside the module that tests import, so tests open real ports and clash.",
          "Nested routers without mergeParams, then 'taskId is undefined'.",
          "Logging req.path inside routers (relative) instead of req.originalUrl.",
          "Mounting the 404 handler inside a feature router, so other routers mounted later are unreachable.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "How would you structure a growing Express codebase?",
          short: `<p>Split by feature, not by technical type: each feature (tasks, projects, users) gets a router mounted under a versioned prefix, with its own validation and middleware. Inside a feature, thin route handlers call a service with the business logic, which calls a repository for data access, so HTTP details don't leak into business rules. Cross-cutting middleware (request id, logging, security headers, auth, error handling) lives in one place and is ordered in <code>app.js</code>; <code>createApp()</code> is separate from <code>listen()</code> so integration tests can import the app. Config is validated at startup. If the team wants this enforced by the framework, NestJS gives the same shape with DI.</p>`,
          wrong: `<p>"routes/, controllers/, models/ folders and that's it." Type-based folders scatter one feature across the tree and say nothing about where business logic lives.</p>`,
          followup: "Where do you put validation: in middleware, the controller or the service?" },
        { type: "exercise", kind: "guided", title: "Add PATCH /v1/tasks/:id", html: `<p>In <code>project/api/src/routes/tasks.js</code>, add a PATCH route that lets the client change <code>title</code> and/or <code>status</code> (<code>todo</code>, <code>doing</code>, <code>done</code>). Unknown status → 422 with an <code>errors</code> entry. Reuse <code>findTask</code> and <code>httpError</code>.</p>`,
          solution: `const STATUSES = ["todo", "doing", "done"];
tasksRouter.patch("/:id", async (req, res) => {
  const task = await findTask(req.params.id);
  const { title, status } = req.body ?? {};
  if (status !== undefined && !STATUSES.includes(status)) {
    throw httpError(422, "Validation failed", { errors: [{ field: "status", message: "must be todo, doing or done" }] });
  }
  if (typeof title === "string" && title.trim()) task.title = title.trim();
  if (status) task.status = status;
  res.json(task);
});` },
        { type: "exercise", kind: "independent", title: "Projects router", html: `<p>Add <code>routes/projects.js</code> with <code>GET /v1/projects/:projectId/tasks</code> that reuses the task list filtered by project. Mount it in <code>createApp()</code>. Decide whether to nest a router (with <code>mergeParams</code>) or keep a flat route, and justify it in one sentence.</p>`,
          solution: `<p>Flat is simpler here: <code>projectsRouter.get("/:projectId/tasks", …)</code> mounted with <code>app.use("/v1/projects", projectsRouter)</code>, filtering tasks by <code>projectId</code> (store it on create). Nest a <code>Router({ mergeParams: true })</code> only when the sub-resource has several routes and its own middleware (e.g. project membership checks for every task route). Mount it before <code>notFound</code>.</p>` },
        { type: "quiz", questions: [
          { q: "Router mounted at /v1/tasks, request /v1/tasks/5. Inside the router, req.path is…", options: ["/v1/tasks/5", "/5", "5", "/v1/tasks"], answer: 1, explain: "req.path is relative to the mount point; req.baseUrl is /v1/tasks." },
          { q: "Why separate createApp() from listen()?", options: ["Performance", "Tests can import the app without opening a port", "Express requires it", "To enable HTTP/2"], answer: 1, explain: "Supertest or fetch against an ephemeral server in tests (Chapter 12)." },
          { q: "Nested router can't see :taskId. Fix?", options: ["Use app instead of Router", "Router({ mergeParams: true })", "Read req.query.taskId", "Register it first"], answer: 1, explain: "mergeParams exposes parent params." },
          { q: "Which URL should a request logger print?", options: ["req.path", "req.originalUrl", "req.baseUrl", "req.route.path"], answer: 1, explain: "originalUrl is the full URL as received, regardless of mounting." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Router = mini app with its own middleware and routes, mounted at a path.",
          "baseUrl + path = originalUrl; log originalUrl.",
          "mergeParams for nested routers that need parent params.",
          "Build (createApp) separately from start (listen) for testability.",
          "Group by feature; cross-cutting middleware ordered once in app.js.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Mount a feature router under /v1",
          "Explain baseUrl, path and originalUrl",
          "Run project/api and call its endpoints",
          "Add a new route to the TaskFlow API",
        ] },
        { type: "refs", links: [
          { title: "Express: express.Router", url: "https://expressjs.com/en/5x/api.html#router" },
          { title: "Express: Routing guide (express.Router)", url: "https://expressjs.com/en/guide/routing.html#express-router" },
          { title: "Express: Production best practices: performance", url: "https://expressjs.com/en/advanced/best-practice-performance.html" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "What does Express add over node:http?", a: "Routing (method + path → handler, params), a middleware chain, and req/res helpers. Same req/res underneath." },
    { q: "req.body without express.json() in Express 5?", a: "<code>undefined</code> (Express 4: <code>{}</code>)." },
    { q: "Type of req.params.id and req.query.limit?", a: "Always strings. Convert and validate." },
    { q: "How does Express choose a route?", a: "Walks layers in registration order; first match that responds wins. No specificity ranking." },
    { q: "Express 5 wildcard syntax?", a: "Named: <code>/files/*filepath</code> → array of segments. Optional: <code>/export{.:format}</code>." },
    { q: "Three things a middleware can do?", a: "Call <code>next()</code>, respond (end chain), or <code>next(err)</code>/throw. Doing none = hanging request." },
    { q: "next('route')?", a: "Skips the remaining handlers of the current route and moves to the next matching route." },
    { q: "Typical middleware order?", a: "requestId → logger → security/CORS → body parsers → rate limit → auth → routes → 404 → error handler." },
    { q: "Error middleware signature?", a: "<code>(err, req, res, next)</code>: 4 params (Express checks arity), registered last." },
    { q: "Async errors: Express 4 vs 5?", a: "5: rejected promises go to next(err) automatically. 4: ignored → wrap with asyncHandler / express-async-errors." },
    { q: "Errors Express never catches?", a: "Throws inside timers, event or callback functions outside the handler's promise chain. Use next(err)." },
    { q: "mergeParams?", a: "<code>Router({ mergeParams: true })</code> lets a nested router read parent route params." },
    { q: "Why createApp() separate from listen()?", a: "Tests import the app without binding a port; server.js only starts it." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "What is middleware in Express? Give three examples you'd use in every API.",
      short: `<p>A function <code>(req, res, next)</code> in an ordered pipeline that can modify the request, end it with a response, or pass control or an error on. Every API: a request-id + logging middleware, a body parser (<code>express.json()</code> with a size limit), and a centralised error handler; usually also CORS, security headers (helmet) and auth.</p>` },
    { level: "Beginner", priority: "Must know", q: "GET /tasks/search returns 'Task search not found'. Why?",
      short: `<p><code>/tasks/:id</code> is registered before <code>/tasks/search</code>, and Express runs the first matching route in registration order, so <code>id = "search"</code>. Register static routes first, or validate the id and call <code>next('route')</code>.</p>` },
    { level: "Intermediate", priority: "Must know", q: "An async route throws when the DB is down. What happens in Express 4 vs 5, and how do you design error handling?",
      short: `<p>Express 5 passes the rejection to error middleware. Express 4 ignores the promise: unhandled rejection, no response, and with Node's default the process crashes. Design: throw typed errors with a status from services, one 4-arg error handler last that maps them to Problem Details, logs 5xx with a request id, hides internals, and delegates when headers are already sent; on Express 4 add an async wrapper.</p>`,
      wrong: `<p>"try/catch in every route" as the design, or "process.on('uncaughtException') and keep going" (the process may be in an unknown state; log and restart).</p>` },
    { level: "Intermediate", priority: "Must know", q: "Requests to one endpoint sometimes never get a response. Nothing in the error logs. Where do you look?",
      short: `<p>A code path that neither responds nor calls <code>next()</code>: a middleware branch missing <code>next()</code>, a callback error that's swallowed, a promise that never settles (no timeout on a DB/HTTP call), or on Express 4 an async rejection with no wrapper. I'd log on <code>res 'finish'</code> and <code>'close'</code> with a request id to see which requests never finish, add timeouts to outbound calls, and check each middleware's branches.</p>` },
    { level: "Intermediate", priority: "Should know", q: "What breaks when upgrading an app from Express 4 to 5?",
      short: `<p>Path syntax (named wildcards <code>*name</code>, optional <code>{…}</code>, no regex chars in strings; bad patterns throw at startup), <code>req.body</code> undefined without a parser, read-only <code>req.query</code>, removed APIs (<code>app.del</code>, <code>res.send(status)</code>, <code>req.param()</code>), <code>express.urlencoded</code> defaults to <code>extended: false</code>, and Node 18+ required. The win: async errors forwarded, so wrappers can go. Run the official codemods and the test suite.</p>` },
    { level: "Senior", priority: "Should know", q: "How do you structure an Express API so it stays maintainable with 10 developers?",
      short: `<p>Feature folders with a router each, mounted under <code>/v1</code>; thin handlers → services (business rules) → repositories (data); validation at the edge with shared schemas; typed domain errors mapped in one error handler; cross-cutting middleware ordered in one <code>createApp()</code>; config validated at startup; <code>createApp</code> separate from <code>listen</code> for integration tests; lint rules and a contract (OpenAPI) so routes can't drift. If the team wants enforced structure and DI, NestJS on top of Express.</p>` },
    { level: "Senior", priority: "Advanced awareness", q: "When would you choose Fastify or NestJS over Express?",
      short: `<p>Fastify when throughput and schema-first validation/serialization matter: JSON Schema per route validates input and speeds up output, with a plugin system with encapsulation. NestJS when a large team benefits from enforced modules, DI, decorators, guards and pipes (familiar to Angular devs), at the cost of more abstraction. Express for small/medium APIs, the biggest ecosystem, and teams that already know it. I'd measure with our real workload before claiming performance wins.</p>` },
  ],
});
