// Chapter 05 — HTTP & REST API Design
COURSE.register({
  id: "ch05",
  title: "HTTP & REST API Design",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-105</p>
    <p>Before we write a single Express route, I want the Task API <i>designed</i>. The old prototype returns <code>200</code> with <code>{"error": "not found"}</code>, uses <code>POST /getTasks</code>, and a flaky mobile network created three copies of the same task last week. The React team also can't call it from <code>localhost:5173</code> ("CORS error"). Please write the API contract: URLs, methods, status codes, one error format, pagination, and how the browser is allowed to call us.</p>`,
  intro: `<p>Five lessons on HTTP itself, the layer every Node interview assumes you know: what is actually on the wire, which methods are safe and idempotent, how to pick status codes, how to design resources and pagination, and what CORS really does. The servers here use only the built-in <code>node:http</code> module and Node's built-in <code>fetch</code>, so you can see HTTP without a framework in between. Every Node example was run on Node 22 and the real output is shown.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "http-anatomy",
      title: "Request and response anatomy",
      priority: "Must know",
      crash: false,
      minutes: 14,
      blocks: [
        { type: "predict", question: "The React app sends <code>POST /tasks?notify=false</code> with a JSON body. Inside a plain <code>node:http</code> handler, what is <code>req.url</code>?",
          code: `http.createServer((req, res) => {
  console.log(req.url);
});`,
          options: ["http://localhost:3000/tasks?notify=false", "/tasks?notify=false", "/tasks", "{ path: '/tasks', query: { notify: 'false' } }"], answer: 1,
          explain: `<code>req.url</code> is the raw <b>request target</b> from the first line of the request: path plus query string, no scheme or host. Parsing it (<code>new URL(req.url, "http://x")</code>) is your job, or the framework's. Express does it for you in <code>req.path</code> and <code>req.query</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Frameworks hide HTTP, but interviews and production bugs don't. "What happens when the browser calls your API?", "where does the body come from?", "why is my header missing?" all need a clear picture of the raw message. Once you see it, Express is just a convenient way to read and write it.</p>` },
        { type: "text", html: `<p><b>HTTP</b> is a text-based (in HTTP/1.1) request/response protocol. A client sends one <b>request</b>; the server sends back one <b>response</b>. Both have the same shape:</p>
          <ul><li><b>Start line.</b> Request: <code>METHOD target HTTP/1.1</code>, e.g. <code>POST /tasks?notify=false HTTP/1.1</code>. Response: <code>HTTP/1.1 201 Created</code> (status code + reason phrase).</li>
          <li><b>Headers.</b> <code>Name: value</code> lines with metadata: <code>Content-Type</code> (format of the body), <code>Content-Length</code>, <code>Authorization</code>, <code>Accept</code> (formats the client wants), <code>Location</code> (where a new resource lives), <code>Cache-Control</code>. Header names are case-insensitive; Node lowercases them in <code>req.headers</code>.</li>
          <li><b>Blank line</b>, then an optional <b>body</b> (bytes: JSON, form data, a file…).</li></ul>
          <p>In Node, <code>req</code> is a <b>readable stream</b> (Chapter 3): the body arrives in chunks and you must collect it. <code>res</code> is a writable stream: set status and headers first, then write the body and <code>end()</code>. HTTP/2 and HTTP/3 change the bytes on the wire (binary frames, multiplexing), but methods, status codes and headers mean the same thing, so API design doesn't change.</p>
          <p>HTTP is <b>stateless</b>: each request must carry everything the server needs (auth token, ids). Sessions and cookies are built on top of that.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You've seen all of this in the DevTools Network tab: method, status, request and response headers, payload. <code>fetch</code> in React or <code>HttpClient</code> in Angular builds the request for you. <b>Where it breaks:</b> on the server nobody parses the body for you by default. Forget to read the stream (or to add <code>express.json()</code> later) and <code>req.body</code> is simply empty.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>Request</b><span class="chip">POST /tasks?notify=false HTTP/1.1</span><span class="chip">Host: api.taskflow.local</span><span class="chip">Content-Type: application/json</span><span class="chip">Authorization: Bearer …</span><span class="chip">(blank line)</span><span class="chip">{"title":"Write TF-105"}</span></div><div class="lane"><b>Response</b><span class="chip">HTTP/1.1 201 Created</span><span class="chip">Content-Type: application/json</span><span class="chip">Location: /tasks/42</span><span class="chip">(blank line)</span><span class="chip">{"id":42,"title":"Write TF-105"}</span></div></div>`,
          caption: "Both messages are start line + headers + blank line + optional body. The status line, not the body, tells the client whether it worked." },
        { type: "stepper", title: "Life of one API request", steps: [
          { label: "DNS + TCP (+TLS)", html: "<p>The browser resolves the host name, opens a TCP connection, and for HTTPS does a TLS handshake. Keep-alive lets later requests reuse this connection.</p>", lanes: { "Network": ["DNS lookup", "TCP connect", "TLS handshake"] } },
          { label: "Send request", html: "<p>Start line and headers go first, then the body bytes.</p>", lanes: { "Client → Server": ["POST /tasks", "headers", "body chunks"] } },
          { label: "Node parses", html: "<p>Node's HTTP parser reads the start line and headers, creates <code>req</code> and <code>res</code>, and emits <code>'request'</code>. The body is not read yet.</p>", lanes: { "Node": ["req.method/url/headers ready", "body = stream"] } },
          { label: "Handler", html: "<p>Your code reads the body stream, validates it, talks to the database (async I/O), and builds the answer.</p>", lanes: { "Your code": ["collect body", "validate", "save"] } },
          { label: "Respond", html: "<p>Status line and headers are written once (you can't change them after the body starts), then the body, then <code>end()</code>.</p>", lanes: { "Server → Client": ["201 Created", "Location: /tasks/42", "JSON body"] } },
        ] },
        { type: "code", lang: "node", label: "anatomy.mjs: a raw node:http server and a fetch client in one file", code: `import http from "node:http";

const server = http.createServer((req, res) => {
  let body = "";
  req.setEncoding("utf8");
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    console.log("SERVER got:", req.method, req.url);
    console.log("  content-type:", req.headers["content-type"]);
    console.log("  body:", body);
    const task = { id: 42, ...JSON.parse(body) };
    res.writeHead(201, { "Content-Type": "application/json", Location: "/tasks/42" });
    res.end(JSON.stringify(task));
  });
});

server.listen(0, async () => {
  const { port } = server.address();
  const r = await fetch(\`http://localhost:\${port}/tasks?notify=false\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Write TF-105" }),
  });
  console.log("CLIENT got:", r.status, r.statusText);
  console.log("  location:", r.headers.get("location"));
  console.log("  body:", await r.json());
  server.close();
});`,
          output: `SERVER got: POST /tasks?notify=false
  content-type: application/json
  body: {"title":"Write TF-105"}
CLIENT got: 201 Created
  location: /tasks/42
  body: { id: 42, title: 'Write TF-105' }`,
          note: "<code>listen(0)</code> asks the OS for any free port, so the demo never clashes. Walkthrough: the body arrives as <code>'data'</code> events and is complete only on <code>'end'</code>; <code>writeHead</code> sets status + headers before the body; the client reads status and headers before it reads the JSON body. (No error handling for bad JSON here on purpose; that's lesson 3.)" },
        { type: "text", html: `<p><b>Real-world use at TaskFlow:</b> you will rarely write raw <code>node:http</code> handlers in production (Express is next chapter), but you'll debug with exactly this model: "did the client send <code>Content-Type: application/json</code>?", "did we send the status before streaming the export?", "is this header lowercase in <code>req.headers</code>?"</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Expecting req.body to exist in plain Node: the body is a stream you must read (or a body-parser middleware must read).",
          "Sending JSON without Content-Type: application/json, so clients and proxies treat it as text.",
          "Trying to set a header after the body started: Node throws ERR_HTTP_HEADERS_SENT.",
          "Putting secrets or personal data in the URL query string: URLs end up in logs, history and proxies.",
          "Reading req.headers['Content-Type'] with capitals: Node lowercases incoming header names.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "What happens, end to end, when a React app calls fetch('/api/tasks')?",
          short: `<p>The browser resolves DNS, opens or reuses a TCP (and TLS) connection, and sends a request: method, path, headers like Accept and Authorization, optional body. Node's HTTP parser creates <code>req</code>/<code>res</code>; middleware and the route handler run, do async I/O like a DB query, and write a status line, headers and a body. The browser hands the response to <code>fetch</code>, which resolves as soon as headers arrive; reading <code>.json()</code> waits for the body.</p>`,
          wrong: `<p>"fetch rejects if the server returns 404 or 500." It doesn't: fetch only rejects on network failure. You must check <code>res.ok</code>/<code>res.status</code>.</p>`,
          followup: "Where would CORS fit in this flow if the API is on another origin?" },
        { type: "bughunt", html: `<p>This handler sometimes crashes with <code>ERR_HTTP_HEADERS_SENT</code>. Why?</p>`,
          code: `http.createServer(async (req, res) => {
  const task = await findTask(req.url);
  if (!task) res.writeHead(404).end("not found");
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(task));
});`,
          hint: "What runs after the 404 branch?",
          answer: `<p>There's no <code>return</code> after the 404, so execution continues and tries to write a second status line. Fix: <code>if (!task) return res.writeHead(404).end("not found");</code>. The same bug in Express shows up as "Cannot set headers after they are sent to the client".</p>` },
        { type: "exercise", kind: "guided", title: "Read the query string", html: `<p>Extend the anatomy server so <code>GET /tasks?status=done&amp;limit=2</code> logs <code>{ status: 'done', limit: 2 }</code>. Hint: <code>new URL(req.url, "http://localhost")</code> and <code>url.searchParams</code>.</p>`,
          solution: `const url = new URL(req.url, "http://localhost");
const status = url.searchParams.get("status");      // "done"
const limit = Number(url.searchParams.get("limit") ?? 20); // query values are always strings
console.log({ status, limit });`,
          output: "{ status: 'done', limit: 2 }" },
        { type: "exercise", kind: "independent", title: "Reject bad bodies", html: `<p>Make the anatomy server answer <code>415</code> if <code>Content-Type</code> isn't JSON, <code>400</code> if the body isn't valid JSON, and refuse bodies larger than 1 MB. Why must the size check happen while reading the stream, not after?</p>`,
          solution: `<p>Check <code>req.headers["content-type"]?.startsWith("application/json")</code> before reading (415 otherwise). While collecting chunks, keep a byte count; once it passes 1 MB, answer <code>413 Content Too Large</code> and <code>req.destroy()</code>. Wrap <code>JSON.parse</code> in try/catch → 400. The size check must be streaming because waiting for <code>'end'</code> means you've already buffered an attacker's 2 GB body in memory. (Express's <code>express.json()</code> does all three; its default limit is 100 kB.)</p>` },
        { type: "quiz", questions: [
          { q: "Which part of an HTTP response tells the client whether the request succeeded?", options: ["The body", "The status code in the start line", "The Content-Type header", "The Content-Length header"], answer: 1, explain: "The status code. A body saying <code>{ok:false}</code> with status 200 lies to every client, cache and monitoring tool." },
          { q: "In node:http, how do you get the request body?", options: ["req.body", "req.json()", "Read the req stream ('data' / 'end' or for await)", "res.body"], answer: 2, explain: "<code>req</code> is a readable stream. <code>req.body</code> only exists after a body-parsing middleware sets it." },
          { q: "Does HTTP/2 change which status code you'd return for a missing task?", options: ["Yes, HTTP/2 has new codes", "No, semantics are the same; only the wire format changes", "Yes, 404 becomes a frame type", "HTTP/2 has no status codes"], answer: 1, explain: "HTTP/2 and /3 change framing, multiplexing and header compression. Methods, status codes and header meanings are shared (RFC 9110)." },
          { q: "fetch() to an API that returns 500. What happens?", options: ["The promise rejects", "The promise resolves with res.ok === false", "It retries automatically", "It throws a TypeError"], answer: 1, explain: "fetch rejects only on network errors (and aborts). HTTP errors resolve; check <code>res.ok</code>." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Request = method + target + headers + optional body; response = status + headers + optional body.",
          "In Node, req and res are streams; the body must be read.",
          "Status and headers are sent once, before the body.",
          "HTTP is stateless: each request carries its own auth and context.",
          "HTTP/2/3 change transport, not API semantics.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write the raw text of a POST request and its 201 response",
          "Build a node:http server that reads a JSON body",
          "Explain why fetch doesn't reject on 404",
          "Fix an ERR_HTTP_HEADERS_SENT bug",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: HTTP", url: "https://nodejs.org/api/http.html" },
          { title: "Node.js docs: Anatomy of an HTTP transaction", url: "https://nodejs.org/en/learn/modules/anatomy-of-an-http-transaction" },
          { title: "MDN: An overview of HTTP", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview" },
          { title: "RFC 9110: HTTP Semantics", url: "https://www.rfc-editor.org/rfc/rfc9110" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "methods-idempotency",
      title: "Methods: safe, idempotent and the retry problem",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "A phone sends <code>POST /tasks</code>, the server saves the task, but the response is lost on a bad network. The client retries twice. How many tasks exist? And if it had sent <code>PUT /tasks/10</code> instead?",
          options: ["POST: 1, PUT: 1", "POST: 3, PUT: 3", "POST: 3, PUT: 1", "POST: 1, PUT: 3"], answer: 2,
          explain: `POST is <b>not idempotent</b>: each call creates a new task. PUT is <b>idempotent</b>: "set task 10 to this" three times leaves the same single task. That's exactly TaskFlow's "three copies" bug.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Networks fail, clients and proxies retry. Whether a retry is harmless depends on the method's semantics. "Which methods are idempotent?" and "how do you make a payment POST safe to retry?" are among the most common API-design interview questions.</p>` },
        { type: "text", html: `<p><b>Safe</b> = the method only reads; the client isn't asking to change anything (GET, HEAD, OPTIONS). Crawlers, prefetchers and caches assume this, so never delete things on a GET link.</p>
          <p><b>Idempotent</b> = sending the same request once or N times has the <i>same intended effect on the server</i>. The response may differ (DELETE returns 204 then 404), but the state ends up the same. Safe methods are idempotent, plus PUT and DELETE.</p>
          <p><b>Cacheable</b>: GET and HEAD responses can be cached by browsers and CDNs (controlled by <code>Cache-Control</code>).</p>
          <p>Idempotency is a <i>promise your implementation must keep</i>. If your <code>PUT</code> handler does <code>count = count + 1</code>, it isn't idempotent, whatever the spec says.</p>` },
        { type: "table", head: ["Method", "Use for", "Safe", "Idempotent", "Body"], rows: [
          ["GET", "Read a resource or collection", "✓", "✓", "No"],
          ["HEAD", "Same as GET, headers only", "✓", "✓", "No"],
          ["OPTIONS", "Ask what's allowed (CORS preflight)", "✓", "✓", "Rare"],
          ["POST", "Create in a collection, or run an action", "✗", "✗", "Yes"],
          ["PUT", "Replace the whole resource at this URL", "✗", "✓", "Yes"],
          ["PATCH", "Partial update", "✗", "Not guaranteed", "Yes"],
          ["DELETE", "Remove the resource", "✗", "✓", "Usually no"],
        ] },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Think of a React <code>setState({ done: true })</code> vs <code>setCount(c =&gt; c + 1)</code>. Calling the first twice gives the same state (idempotent, like PUT); the second adds 2 (like POST). <b>Where it breaks:</b> in React a double call is a render glitch; on a server it's a duplicate order or a double charge, written permanently to the database.</p>` },
        { type: "code", run: true, lang: "js", label: "Retry simulator: POST vs PUT vs POST with an Idempotency-Key", code: `const db = new Map(); let nextId = 1;
function post(body) { const id = nextId++; db.set(id, { id, ...body }); return id; }
function put(id, body) { db.set(id, { id, ...body }); return id; }

// response lost, client retries: 3 identical requests
for (let i = 0; i < 3; i++) post({ title: "Pay invoice" });
console.log("after 3x POST:", db.size, "tasks");

db.clear();
for (let i = 0; i < 3; i++) put(10, { title: "Pay invoice" });
console.log("after 3x PUT /tasks/10:", db.size, "task");

// fix for POST: client sends the same unique key on every retry
const seen = new Map(); db.clear();
function postWithKey(key, body) {
  if (seen.has(key)) return seen.get(key); // replay the first result
  const id = post(body); seen.set(key, id); return id;
}
for (let i = 0; i < 3; i++) postWithKey("a1b2-c3", { title: "Pay invoice" });
console.log("after 3x POST with Idempotency-Key:", db.size, "task");`,
          output: `after 3x POST: 3 tasks
after 3x PUT /tasks/10: 1 task
after 3x POST with Idempotency-Key: 1 task`,
          note: "Walkthrough: the client generates one key (e.g. <code>crypto.randomUUID()</code>) per <i>user action</i> and reuses it on retries. The server stores key → result and replays it. In production the store is Redis or a DB table with a unique constraint and an expiry, and you also handle two retries arriving at the same time (a lock or the unique constraint)." },
        { type: "stepper", title: "Idempotency-Key on a retried POST", steps: [
          { label: "First try", html: "<p>Client sends POST /tasks with header <code>Idempotency-Key: a1b2-c3</code>.</p>", lanes: { "Client": ["POST /tasks", "key a1b2-c3"], "Server": [] } },
          { label: "Store + create", html: "<p>Server checks the key store: unseen. It creates task 7 and saves <code>a1b2-c3 → 201, task 7</code>.</p>", lanes: { "Server": ["key unseen", "INSERT task 7", "save key → result"] } },
          { label: "Response lost", html: "<p>The 201 never reaches the phone. The client only sees a timeout.</p>", lanes: { "Network": ["201 ✗ dropped"] } },
          { label: "Retry", html: "<p>Client retries with the <b>same</b> key.</p>", lanes: { "Client": ["POST /tasks", "key a1b2-c3"] } },
          { label: "Replay", html: "<p>Server finds the key and returns the stored 201 with task 7. No second insert.</p>", lanes: { "Server": ["key seen", "return saved 201 task 7"], "DB": ["1 task"] } },
        ] },
        { type: "text", html: `<p><b>Real-world use:</b> Stripe-style APIs accept an <code>Idempotency-Key</code> header on POST (an IETF draft standardises it). TaskFlow's mobile client will send one on "create task". Other options: let the client choose the id and use <code>PUT /tasks/{uuid}</code>, or a unique constraint on a natural key. PATCH can be made idempotent if it sets values (<code>{"done": true}</code>) rather than applying deltas (<code>{"increment": 1}</code>).</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Using GET for actions (GET /tasks/5/delete): crawlers and link prefetchers will trigger it.",
          "Saying 'idempotent means same response every time'. It means same server state.",
          "Automatically retrying POST in an HTTP client or gateway without an idempotency mechanism.",
          "Implementing PUT as a partial update (missing fields should be cleared or rejected, otherwise use PATCH).",
          "POST /getTasks style RPC endpoints that hide reads behind a non-cacheable method.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Which HTTP methods are idempotent, and why does it matter?",
          short: `<p>GET, HEAD, OPTIONS, PUT and DELETE are idempotent: repeating the request leaves the server in the same state. POST isn't, and PATCH isn't guaranteed. It matters because networks fail after the server has acted, so clients, proxies and retry libraries need to know when a retry is safe. For non-idempotent operations like creating an order, I make retries safe with an Idempotency-Key the server deduplicates on, or a client-generated id with PUT.</p>`,
          wrong: `<p>"Idempotent means it returns the same response." DELETE returns 204 then 404, and it's still idempotent.</p>`,
          followup: "Two retries with the same key arrive at the same millisecond. What happens in your design?" },
        { type: "bughunt", html: `<p>TaskFlow's "mark as done" endpoint is called <code>PUT /tasks/:id/complete</code>. Ops reports the "completed tasks" counter is higher than the number of completed tasks. Find the bug.</p>`,
          code: `// PUT /tasks/:id/complete
async function complete(id) {
  await db.query("UPDATE tasks SET done = true WHERE id = $1", [id]);
  await db.query("UPDATE stats SET completed = completed + 1");
}`,
          hint: "PUT promises idempotency. Is the second query idempotent?",
          answer: `<p>The client (or a proxy) retries PUTs because they're declared idempotent, but the counter increments on every call. Fix: only count a real transition, e.g. <code>UPDATE tasks SET done = true WHERE id = $1 AND done = false RETURNING id</code> and increment only if a row came back (both in one transaction), or compute the count with <code>SELECT count(*)</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Classify TaskFlow's endpoints", html: `<p>For each, say safe? idempotent?: <code>GET /tasks</code>, <code>POST /tasks</code>, <code>PATCH /tasks/5 {"done":true}</code>, <code>PATCH /tasks/5 {"op":"increment","field":"priority"}</code>, <code>DELETE /tasks/5</code>, <code>POST /tasks/5/comments</code>.</p>`,
          solution: `<p>GET: safe + idempotent. POST /tasks: neither. PATCH done:true: idempotent in practice (sets a value). PATCH increment: not idempotent. DELETE: idempotent, not safe. POST comments: neither, so needs an Idempotency-Key if mobile retries.</p>` },
        { type: "exercise", kind: "independent", title: "Concurrent retries", html: `<p>Two requests with the same Idempotency-Key reach two different Node instances at the same time. Both see "key unseen". Design the server side so only one task is created.</p>`,
          solution: `<p>Make the key store atomic: <code>INSERT INTO idempotency_keys(key, status) VALUES ($1, 'processing')</code> with a unique constraint on <code>key</code> (or Redis <code>SET key value NX EX 86400</code>). Whoever wins the insert does the work and stores the response; the loser gets a conflict and either waits/polls for the stored result or answers <code>409</code> (retry later). Also store a hash of the request body and reject the same key with a different body (<code>422</code>).</p>` },
        { type: "quiz", questions: [
          { q: "Which method is safe?", options: ["POST", "PUT", "HEAD", "DELETE"], answer: 2, explain: "GET, HEAD and OPTIONS (and TRACE) are safe: read-only by definition." },
          { q: "DELETE /tasks/5 twice returns 204 then 404. Is DELETE idempotent here?", options: ["No, the responses differ", "Yes, the server state is the same after 1 or 2 calls", "Only if it returns 204 both times", "Only with an Idempotency-Key"], answer: 1, explain: "Idempotency is about the effect on server state, not identical responses." },
          { q: "Best way to make 'create payment' safe to retry?", options: ["Use GET instead", "Client sends a unique Idempotency-Key; server deduplicates", "Never retry", "Return 200 instead of 201"], answer: 1, explain: "Dedup on a client-generated key (or client-chosen id with PUT)." },
          { q: "Which PATCH body is naturally idempotent?", options: ["{\"done\": true}", "{\"op\": \"increment\"}", "{\"append\": \"comment\"}", "None can be"], answer: 0, explain: "Setting a value gives the same result each time; deltas don't." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Safe = read-only (GET, HEAD, OPTIONS).",
          "Idempotent = same server state after 1 or N calls (safe methods + PUT + DELETE).",
          "POST isn't idempotent; PATCH isn't guaranteed.",
          "Retries happen; make non-idempotent writes safe with an Idempotency-Key or client ids.",
          "Your implementation must actually honour the method's promise.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "List safe vs idempotent methods from memory",
          "Pick PUT vs PATCH vs POST for a given operation",
          "Explain and sketch an Idempotency-Key implementation",
          "Spot a non-idempotent side effect in a PUT handler",
        ] },
        { type: "refs", links: [
          { title: "RFC 9110 §9.2: Common method properties (safe, idempotent)", url: "https://www.rfc-editor.org/rfc/rfc9110#name-common-method-properties" },
          { title: "MDN: HTTP request methods", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods" },
          { title: "MDN: Idempotent", url: "https://developer.mozilla.org/en-US/docs/Glossary/Idempotent" },
          { title: "IETF draft: The Idempotency-Key HTTP header field", url: "https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "status-codes-errors",
      title: "Status codes and one consistent error shape",
      priority: "Must know",
      crash: true,
      minutes: 17,
      blocks: [
        { type: "predict", question: "A user sends <code>{\"title\": \"\"}</code> to create a task, and title is required. The old prototype answers <code>200 {\"error\": \"title required\"}</code>. What breaks?",
          options: ["Nothing, the client can read the error", "Clients, monitoring and retry logic all treat it as a success", "The browser shows a CORS error", "The server crashes"], answer: 1,
          explain: `Every tool in the chain keys off the status: <code>res.ok</code> in fetch, Angular's error callback, React Query's error state, dashboards counting 4xx/5xx, alerting, caches. A 200 with an error body hides the failure from all of them. Use a 4xx code (400 or 422).` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Status codes are the API's first sentence. Interviewers love "401 vs 403?", "400 vs 422?", "what do you return when a POST creates something?", and "what's your error format?", because the answers show whether you've designed APIs other teams consume.</p>` },
        { type: "text", html: `<p>The first digit is the class: <b>2xx</b> success, <b>3xx</b> redirection, <b>4xx</b> the client must change something, <b>5xx</b> the server failed (client may retry later). The ones you need:</p>` },
        { type: "table", head: ["Code", "Meaning", "TaskFlow example"], rows: [
          ["200 OK", "Success with a body", "GET /tasks/5"],
          ["201 Created", "New resource; send <code>Location</code>", "POST /tasks → Location: /tasks/42"],
          ["202 Accepted", "Queued, not done yet", "POST /exports (job started)"],
          ["204 No Content", "Success, no body", "DELETE /tasks/5"],
          ["304 Not Modified", "Client's cached copy is still valid (ETag)", "GET with If-None-Match"],
          ["400 Bad Request", "Malformed request (bad JSON, wrong types)", "Body isn't valid JSON"],
          ["401 Unauthorized", "Not <b>authenticated</b>: no/invalid credentials", "Missing or expired token"],
          ["403 Forbidden", "Authenticated but not <b>allowed</b>", "Editing another team's task"],
          ["404 Not Found", "No such resource (also used to hide existence)", "GET /tasks/999"],
          ["405 Method Not Allowed", "Method not supported; send <code>Allow</code>", "PUT on a read-only route"],
          ["409 Conflict", "Clashes with current state", "Duplicate project name"],
          ["412 Precondition Failed", "If-Match/ETag didn't match", "Someone else edited the task first"],
          ["415 Unsupported Media Type", "Body format not accepted", "Sent XML to a JSON API"],
          ["422 Unprocessable Content", "Well-formed but fails validation", "title is empty"],
          ["429 Too Many Requests", "Rate limited; send <code>Retry-After</code>", "Login brute force"],
          ["500 Internal Server Error", "Unexpected bug", "Unhandled exception"],
          ["502 / 504", "Bad gateway / gateway timeout from a proxy", "Upstream service down/slow"],
          ["503 Service Unavailable", "Temporarily can't serve; may send Retry-After", "Draining during deploy"],
        ] },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You already branch on these in an Angular <code>HttpInterceptor</code> or React Query: 401 → redirect to login, 403 → "no access" page, 422 → show field errors, 5xx → toast + retry. Now you're the one sending them. <b>Where it breaks:</b> the frontend can only behave well if the backend is consistent. One endpoint returning 400 and another 422 for the same kind of problem means special cases in every client.</p>` },
        { type: "text", html: `<p><b>One error shape.</b> Pick a single JSON format for every error and use it everywhere. The standard one is <b>Problem Details</b> (RFC 9457, which replaced RFC 7807), sent as <code>Content-Type: application/problem+json</code>:</p>
          <ul><li><code>type</code>: a URI identifying the problem kind (<code>"about:blank"</code> when the status says it all)</li>
          <li><code>title</code>: short human summary of that kind; <code>status</code>: the HTTP status repeated; <code>detail</code>: what happened this time; <code>instance</code>: optional id of this occurrence</li>
          <li>Plus your own extension fields, e.g. <code>errors: [{ field: "title", message: "required" }]</code> or a <code>requestId</code>.</li></ul>
          <p>Never put stack traces or SQL errors in the response; log them server-side with the request id.</p>` },
        { type: "code", lang: "node", label: "problem.mjs: status codes + Problem Details with node:http", code: `import http from "node:http";

const tasks = new Map([[1, { id: 1, title: "Ship TF-105", version: 3 }]]);

function problem(res, status, title, detail, extra = {}) {
  res.writeHead(status, { "Content-Type": "application/problem+json" });
  res.end(JSON.stringify({ type: "about:blank", title, status, detail, ...extra }));
}

const server = http.createServer((req, res) => {
  const m = req.url.match(/^\\/tasks\\/(\\d+)$/);
  if (!m) return problem(res, 404, "Not Found", \`No route for \${req.url}\`);
  const task = tasks.get(Number(m[1]));
  if (!task) return problem(res, 404, "Not Found", \`Task \${m[1]} does not exist\`);
  if (req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(task));
  }
  if (req.method === "DELETE") { tasks.delete(task.id); res.writeHead(204); return res.end(); }
  res.setHeader("Allow", "GET, DELETE");
  return problem(res, 405, "Method Not Allowed", \`\${req.method} is not supported here\`);
});

server.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  for (const [method, path] of [["GET", "/tasks/1"], ["PUT", "/tasks/1"], ["DELETE", "/tasks/1"], ["DELETE", "/tasks/1"], ["GET", "/nope"]]) {
    const r = await fetch(base + path, { method });
    const text = await r.text();
    console.log(method.padEnd(6), path.padEnd(9), r.status, r.headers.get("allow") ?? "", text);
  }
  server.close();
});`,
          output: `GET    /tasks/1  200  {"id":1,"title":"Ship TF-105","version":3}
PUT    /tasks/1  405 GET, DELETE {"type":"about:blank","title":"Method Not Allowed","status":405,"detail":"PUT is not supported here"}
DELETE /tasks/1  204
DELETE /tasks/1  404  {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 1 does not exist"}
GET    /nope     404  {"type":"about:blank","title":"Not Found","status":404,"detail":"No route for /nope"}`,
          note: "Walkthrough: one <code>problem()</code> helper means every error has the same shape. 405 carries an <code>Allow</code> header. The second DELETE shows idempotency from lesson 2: 204 then 404, same final state. In Express (ch06–07) this helper becomes one error-handling middleware." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "200 with { error } in the body.",
          "401 when the user is logged in but lacks permission (that's 403).",
          "500 for validation errors: it pages on-call for a user typo and invites retries.",
          "Leaking stack traces, SQL or internal hostnames in error bodies.",
          "Different error shapes per endpoint (message vs error vs errors[]).",
          "201 without a Location header or the created resource.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "401 vs 403? And 400 vs 422?",
          short: `<p>401 means we don't know who you are: missing, invalid or expired credentials, so log in or refresh the token. 403 means we know who you are and you're not allowed; re-authenticating won't help. Some APIs return 404 instead of 403 to avoid revealing that a resource exists. 400 is for requests we can't even parse (bad JSON, wrong types); 422 is for well-formed requests that fail validation rules, like an empty title. The key is consistency, documented in the API contract, so clients can branch on it.</p>`,
          wrong: `<p>"401 is for wrong password and 403 is for missing token." Both of those are 401.</p>`,
          followup: "What error format do you return, and what do you never put in it?" },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Two users edit the same task at the same time. How does the API prevent lost updates?",
          short: `<p>Optimistic concurrency. GET returns an <code>ETag</code> (or a version field). The client sends <code>If-Match: "v3"</code> with its PATCH/PUT; the server updates <code>WHERE id = $1 AND version = 3</code>. If no row matched, someone else changed it: return <code>412 Precondition Failed</code> (or 409 when using a body version), and the client re-fetches and merges. No locks held across requests.</p>` },
        { type: "bughunt", html: `<p>The React team says "every failed login shows 'Server error, please retry'" and on-call got paged 40 times overnight. Look at the handler.</p>`,
          code: `app.post("/login", async (req, res) => {
  const user = await users.findByEmail(req.body.email);
  if (!user || !(await verify(user.hash, req.body.password))) {
    throw new Error("Invalid credentials");
  }
  res.json({ token: sign(user) });
});`,
          hint: "What status does an uncaught error become?",
          answer: `<p>A thrown error reaches the default error handler and becomes <b>500</b>: the client shows "server error", retries, and 5xx alerts fire. Bad credentials are the client's problem: return <code>401</code> with a Problem Details body and a generic message ("Invalid email or password", not which one was wrong). Pattern: throw typed errors (<code>new HttpError(401, ...)</code>) that the error middleware maps to a status; only truly unexpected errors become 500.</p>` },
        { type: "exercise", kind: "guided", title: "Pick the code", html: `<p>Choose a status for: (a) GET /tasks/abc where ids are numbers, (b) POST /tasks succeeded, (c) a free-plan team creates its 101st task and the limit is 100, (d) DB is down, (e) the token expired, (f) a viewer tries to DELETE.</p>`,
          solution: `<p>(a) 400 (or 404 if you treat any unknown id as not found; be consistent). (b) 201 + Location. (c) 409 or 403 with a clear <code>type</code> like <code>/problems/plan-limit</code>; teams also use 402 but it's reserved/rare. (d) 503 (maybe with Retry-After), log the cause. (e) 401. (f) 403.</p>` },
        { type: "exercise", kind: "independent", title: "Design TaskFlow's validation error", html: `<p>Write the full response (status, headers, body) for a POST /tasks where <code>title</code> is empty and <code>dueDate</code> isn't a date. Include something support can use to find the server log.</p>`,
          solution: `HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json

{
  "type": "https://taskflow.example/problems/validation",
  "title": "Your request has invalid fields",
  "status": 422,
  "detail": "2 fields failed validation",
  "errors": [
    { "field": "title", "message": "must not be empty" },
    { "field": "dueDate", "message": "must be an ISO 8601 date" }
  ],
  "requestId": "req_7f3c9a"
}` },
        { type: "quiz", questions: [
          { q: "Logged-in user tries to delete another team's project. Status?", options: ["401", "403", "400", "500"], answer: 1, explain: "Known identity, not permitted: 403 (or 404 to hide existence)." },
          { q: "What header should accompany 201 Created?", options: ["Allow", "Location", "Retry-After", "WWW-Authenticate"], answer: 1, explain: "<code>Location</code> points to the new resource." },
          { q: "Which status suggests the client may retry later?", options: ["400", "404", "422", "503"], answer: 3, explain: "5xx (esp. 503 with Retry-After) and 429 signal 'try again later'. 4xx validation errors won't fix themselves." },
          { q: "Content-Type for RFC 9457 error bodies?", options: ["application/json+error", "application/problem+json", "text/problem", "application/error"], answer: 1, explain: "<code>application/problem+json</code>." },
          { q: "Validation passes but a project with that name already exists. Best fit?", options: ["409 Conflict", "500", "204", "301"], answer: 0, explain: "The request conflicts with current state." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "The status code, not the body, says success or failure.",
          "401 = who are you? 403 = I know you, and no.",
          "4xx = client must change something; 5xx = server problem, maybe retry.",
          "One error format everywhere; Problem Details (RFC 9457) is the standard.",
          "Log internals with a request id; never return them.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Pick status codes for 10 common API situations without hesitating",
          "Explain 401 vs 403 and 400 vs 422 with trade-offs",
          "Write a Problem Details error response",
          "Explain optimistic concurrency with ETag/If-Match and 412",
        ] },
        { type: "refs", links: [
          { title: "MDN: HTTP response status codes", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status" },
          { title: "RFC 9457: Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/rfc/rfc9457" },
          { title: "RFC 9110 §15: Status codes", url: "https://www.rfc-editor.org/rfc/rfc9110#name-status-codes" },
          { title: "MDN: ETag", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/ETag" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "resources-pagination",
      title: "Resources, versioning, pagination and filtering",
      priority: "Should know",
      crash: false,
      minutes: 16,
      blocks: [
        { type: "predict", question: "The React list shows page 1 (tasks 1–3) using <code>?page=2&amp;limit=3</code> for the next page. While the user reads page 1, someone deletes task 2. What does page 2 show?",
          options: ["Tasks 4, 5, 6", "Tasks 5, 6, 7: task 4 is silently skipped", "Tasks 3, 4, 5", "An error"], answer: 1,
          explain: `Offset pagination counts rows: page 2 = skip 3. After the delete, the list is 1,3,4,5,6,7, so skipping 3 rows starts at 5. Task 4 was never shown. Cursor pagination ("after id 3") doesn't have this problem.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>URL design is the part of your API that other teams live with for years. Pagination is where performance and correctness bugs hide (skipped/duplicated rows, slow <code>OFFSET 100000</code>). Interviewers often ask you to design endpoints on the spot.</p>` },
        { type: "text", html: `<p><b>REST</b> (Representational State Transfer) in practice means: URLs name <b>resources</b> (nouns), HTTP methods are the verbs, status codes report results, and each request is stateless.</p>
          <ul><li>Plural nouns for collections: <code>/tasks</code>, one item: <code>/tasks/42</code>.</li>
          <li>Nest only for real ownership, one level deep: <code>/projects/7/tasks</code>. Avoid <code>/teams/1/projects/7/tasks/42/comments/3</code>; use <code>/comments/3</code>.</li>
          <li>No verbs in paths (<code>/getTasks</code>, <code>/createTask</code>). For actions that aren't CRUD, model a sub-resource: <code>POST /tasks/42/archive</code> or <code>POST /exports</code>.</li>
          <li>Lowercase, hyphenated paths; JSON field names in one style (camelCase is common for JS clients).</li></ul>
          <p><b>Filtering, sorting, field selection</b> go in the query string: <code>GET /tasks?status=open&amp;assignee=me&amp;sort=-dueDate&amp;fields=id,title</code>. Whitelist allowed fields and sorts: never pass them straight into SQL.</p>
          <p><b>Versioning:</b> most common is the URL (<code>/v1/tasks</code>): obvious, easy to route and cache. Alternatives: a header (<code>Accept: application/vnd.taskflow.v2+json</code>) or date-based versions. Better still, avoid breaking changes: adding fields is safe; removing/renaming fields or changing types needs a new version and a deprecation period (the <code>Deprecation</code> and <code>Sunset</code> headers announce it).</p>` },
        { type: "table", head: ["", "Offset (page / limit)", "Cursor (after / limit)"], rows: [
          ["Request", "<code>?page=3&amp;limit=20</code>", "<code>?after=eyJpZCI6NjB9&amp;limit=20</code>"],
          ["SQL", "<code>ORDER BY id LIMIT 20 OFFSET 40</code>", "<code>WHERE id &gt; 60 ORDER BY id LIMIT 20</code>"],
          ["Jump to page N", "Yes", "No (next/prev only)"],
          ["Inserts/deletes while paging", "Skips or duplicates rows", "Stable"],
          ["Deep pages", "Slow: DB still walks the skipped rows", "Fast with an index"],
          ["Good for", "Admin tables, small data", "Feeds, infinite scroll, large/changing data, exports"],
        ] },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A Material/AG Grid table with "page 7 of 40" wants offset. An infinite-scroll feed with React Query's <code>useInfiniteQuery</code> wants a cursor (<code>getNextPageParam</code> returns <code>nextCursor</code>). <b>Where it breaks:</b> on the frontend you see a list; on the backend the cost of <code>OFFSET</code> grows with the page number on every request.</p>` },
        { type: "code", run: true, lang: "js", label: "Offset vs cursor when a row is deleted between pages", code: `const tasks = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }));
function offsetPage(list, page, size) {
  const start = (page - 1) * size;
  return list.slice(start, start + size).map((t) => t.id);
}
function cursorPage(list, after, size) {
  const items = list.filter((t) => t.id > after).slice(0, size);
  const nextCursor = items.length === size ? items[items.length - 1].id : null;
  return { ids: items.map((t) => t.id), nextCursor };
}
console.log("offset page 1:", JSON.stringify(offsetPage(tasks, 1, 3)));
const c1 = cursorPage(tasks, 0, 3);
console.log("cursor page 1:", JSON.stringify(c1));

tasks.splice(1, 1); // someone deletes task 2

console.log("offset page 2:", JSON.stringify(offsetPage(tasks, 2, 3)), "<- task 4 skipped");
console.log("cursor page 2:", JSON.stringify(cursorPage(tasks, c1.nextCursor, 3)));`,
          output: `offset page 1: [1,2,3]
cursor page 1: {"ids":[1,2,3],"nextCursor":3}
offset page 2: [5,6,7] <- task 4 skipped
cursor page 2: {"ids":[4,5,6],"nextCursor":6}`,
          note: "Walkthrough: the cursor remembers <i>where you were</i> (last id seen), not <i>how many you skipped</i>. Real APIs encode the cursor (often base64 JSON of the sort key + id, so ties on <code>dueDate</code> are broken by <code>id</code>) and treat it as opaque to clients." },
        { type: "code", lang: "http", label: "TaskFlow list response (contract, not a run)", code: `GET /v1/tasks?status=open&sort=dueDate&limit=20&after=eyJpZCI6NjB9

HTTP/1.1 200 OK
Content-Type: application/json

{
  "data": [ { "id": 61, "title": "Write TF-105", "status": "open", "dueDate": "2026-12-16" } ],
  "page": { "limit": 20, "nextCursor": "eyJpZCI6ODB9" }
}` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Verbs in URLs (/createTask, POST /getTasks).",
          "Unbounded lists: no default and no maximum limit, so one request loads 1 million rows.",
          "Passing ?sort= or ?fields= straight into SQL (injection and slow queries).",
          "Breaking changes (renaming a field) without a new version or deprecation window.",
          "Cursor pagination on a non-unique sort key without a tiebreaker (rows repeat or vanish).",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "Offset or cursor pagination for TaskFlow's activity feed? Why?",
          short: `<p>Cursor. The feed is large and changes constantly, so offset pages would skip or repeat items as new activity arrives, and deep offsets get slower because the database still walks the skipped rows. A cursor on <code>(createdAt, id)</code> with an index is stable and fast. The trade-off is no "jump to page 37"; for an admin table where users need page numbers and data is small, offset is fine.</p>`,
          wrong: `<p>"Cursor is always better." It loses random page access and is harder to implement for arbitrary sorts.</p>` },
        { type: "exercise", kind: "guided", title: "Fix the prototype's URLs", html: `<p>Redesign: <code>POST /getTasks</code>, <code>POST /createTask</code>, <code>GET /deleteTask?id=5</code>, <code>POST /updateTaskStatus</code>, <code>GET /getTasksForProject?projectId=7</code>.</p>`,
          solution: `<p><code>GET /tasks</code> · <code>POST /tasks</code> · <code>DELETE /tasks/5</code> · <code>PATCH /tasks/5 {"status":"done"}</code> · <code>GET /projects/7/tasks</code> (or <code>GET /tasks?projectId=7</code>).</p>` },
        { type: "exercise", kind: "independent", title: "Write the Task API contract", html: `<p>Write TaskFlow's v1 contract: endpoints for projects, tasks and comments; query params for listing tasks (filter by status/assignee/due before, sort, cursor); request/response examples; and which status codes each endpoint returns. Keep it to one page; we'll implement it in ch07.</p>`,
          solution: `<p>Example outline: <code>GET/POST /v1/projects</code>, <code>GET/PATCH/DELETE /v1/projects/:id</code>, <code>GET/POST /v1/projects/:id/tasks</code>, <code>GET/PATCH/DELETE /v1/tasks/:id</code>, <code>GET/POST /v1/tasks/:id/comments</code>. List: <code>?status=open|done&amp;assignee=&lt;userId|me&gt;&amp;dueBefore=2026-12-31&amp;sort=dueDate|-dueDate|createdAt&amp;limit=1..100 (default 20)&amp;after=&lt;cursor&gt;</code>. Responses: list → 200 <code>{data, page}</code>; create → 201 + Location; update → 200 with the resource; delete → 204; errors in Problem Details: 400/422 validation, 401, 403, 404, 409 duplicate, 412 stale ETag, 429.</p>` },
        { type: "quiz", questions: [
          { q: "Most RESTful URL to list tasks of project 7?", options: ["POST /getProjectTasks", "GET /projects/7/tasks", "GET /tasks/list?project=7&action=get", "GET /project/tasks/7/list"], answer: 1, explain: "Plural nouns, nested once for ownership, GET for reading." },
          { q: "Why does OFFSET 100000 get slow?", options: ["JSON gets bigger", "The DB still reads and discards the skipped rows", "HTTP limits URL length", "It doesn't"], answer: 1, explain: "Offsets are counted, not jumped to; cursors use an index seek." },
          { q: "Which change is non-breaking for v1 clients?", options: ["Rename title → name", "Add an optional 'labels' field to responses", "Change id from number to string", "Remove the 'status' field"], answer: 1, explain: "Adding fields is safe if clients ignore unknown fields." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "URLs are plural nouns; methods are verbs; nest one level for ownership.",
          "Filtering/sorting in the query string, whitelisted.",
          "Always paginate with a default and a max limit.",
          "Offset = page numbers but unstable and slow when deep; cursor = stable and fast.",
          "Version for breaking changes (URL /v1 is simplest); prefer additive changes.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Turn RPC-style URLs into resource URLs",
          "Choose offset vs cursor pagination and defend it",
          "Explain why offset pages skip rows",
          "Write a one-page API contract with status codes",
        ] },
        { type: "refs", links: [
          { title: "MDN: REST (glossary)", url: "https://developer.mozilla.org/en-US/docs/Glossary/REST" },
          { title: "PostgreSQL docs: LIMIT and OFFSET", url: "https://www.postgresql.org/docs/current/queries-limit.html" },
          { title: "RFC 9745: The Deprecation HTTP response header field", url: "https://www.rfc-editor.org/rfc/rfc9745" },
          { title: "RFC 8594: The Sunset HTTP header field", url: "https://www.rfc-editor.org/rfc/rfc8594" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "cors-preflight",
      title: "CORS and preflight, without the myths",
      priority: "Must know",
      crash: false,
      minutes: 16,
      blocks: [
        { type: "predict", question: "TaskFlow's API only allows origin <code>http://localhost:5173</code>. A script on <code>https://evil.example</code> calls <code>GET /tasks</code> (no cookies, no auth). What happens on the <b>server</b>?",
          options: ["The server blocks the request", "The server runs the handler and sends the response; the browser refuses to give it to the script", "The request never leaves the browser", "The server returns 403 automatically"], answer: 1,
          explain: `CORS is enforced by the <b>browser</b>, not the server. For a simple GET, the request is sent and your handler runs; the browser just hides the response from the page because <code>Access-Control-Allow-Origin</code> doesn't match. That's why CORS is not authentication or access control.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"CORS error" is the most common message between React and backend devs. Interviewers check whether you know who enforces it, when a preflight happens, why <code>*</code> fails with cookies, and that CORS doesn't protect your API from curl or other servers.</p>` },
        { type: "text", html: `<p>An <b>origin</b> is scheme + host + port: <code>http://localhost:5173</code> and <code>http://localhost:3000</code> are different origins. The browser's <b>same-origin policy</b> stops a page's JavaScript from reading responses from other origins. <b>CORS</b> (Cross-Origin Resource Sharing) is how a server opts in, with response headers:</p>
          <ul><li><code>Access-Control-Allow-Origin</code>: the allowed origin (or <code>*</code>). Echo a specific origin only if it's on your allow-list, and add <code>Vary: Origin</code> so caches don't serve one origin's answer to another.</li>
          <li><code>Access-Control-Allow-Credentials: true</code>: needed if the request sends cookies (<code>credentials: "include"</code>). Then the origin can't be <code>*</code>.</li></ul>
          <p><b>Preflight.</b> For requests a plain HTML form couldn't send, the browser first sends <code>OPTIONS</code> with <code>Access-Control-Request-Method</code> and <code>-Headers</code>, and only sends the real request if the answer allows it. A request is "simple" (no preflight) only if it's GET/HEAD/POST, uses only safelisted headers, and its Content-Type is one of <code>text/plain</code>, <code>multipart/form-data</code>, <code>application/x-www-form-urlencoded</code>. So <b>JSON bodies, PUT/PATCH/DELETE, and an Authorization header all trigger a preflight</b>. <code>Access-Control-Max-Age</code> lets the browser cache the preflight answer.</p>
          <p>Server-to-server calls, curl, Postman and Node's <code>fetch</code> don't enforce CORS at all.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>In Angular you added <code>proxy.conf.json</code>, in Vite <code>server.proxy</code>, and the "CORS error" vanished. That works because the browser now talks to <i>one</i> origin (the dev server), which forwards to the API server-to-server, where CORS doesn't exist. <b>Where it breaks:</b> the proxy is dev-only. In production you either serve the UI and API from the same origin (reverse proxy) or configure CORS on the API.</p>` },
        { type: "stepper", title: "PATCH /tasks/1 from localhost:5173 to localhost:3000", steps: [
          { label: "fetch()", html: "<p>React calls <code>fetch('http://localhost:3000/tasks/1', { method: 'PATCH', headers: { 'Content-Type': 'application/json' } })</code>. Different port = different origin, and PATCH + JSON aren't 'simple'.</p>", lanes: { "Browser": ["cross-origin?", "yes", "simple?", "no → preflight"] } },
          { label: "Preflight", html: "<p>The browser sends OPTIONS by itself. No body, no cookies.</p>", lanes: { "Browser → API": ["OPTIONS /tasks/1", "Origin: http://localhost:5173", "Access-Control-Request-Method: PATCH", "Access-Control-Request-Headers: content-type"] } },
          { label: "API answers", html: "<p>The server says what it allows. 204, no body.</p>", lanes: { "API → Browser": ["204", "Allow-Origin: http://localhost:5173", "Allow-Methods: GET, POST, PATCH, DELETE", "Allow-Headers: Content-Type, Authorization", "Max-Age: 600"] } },
          { label: "Real request", html: "<p>Everything matched, so the browser sends the actual PATCH.</p>", lanes: { "Browser → API": ["PATCH /tasks/1", "Origin: …5173", "JSON body"] } },
          { label: "Response check", html: "<p>The API answers 200 with <code>Access-Control-Allow-Origin</code> again. The browser checks it and hands the response to your code. If it were missing, you'd see a 'CORS error' in the console even though the server returned 200.</p>", lanes: { "Browser": ["ACAO matches ✓", "resolve fetch()"] } },
        ] },
        { type: "code", lang: "node", label: "cors.mjs: allow-list CORS with node:http (Node's fetch can set Origin; browsers can't)", code: `import http from "node:http";

const ALLOWED = new Set(["http://localhost:5173"]);

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  console.log("SERVER", req.method, req.url, "origin:", origin ?? "(none)");
  res.setHeader("Vary", "Origin");
  if (origin && ALLOWED.has(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "600",
    });
    return res.end();
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify([{ id: 1, title: "Ship TF-105" }]));
});

server.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  // 1. what a browser sends first for a JSON PATCH from another origin
  const pre = await fetch(base + "/tasks/1", { method: "OPTIONS", headers: {
    Origin: "http://localhost:5173",
    "Access-Control-Request-Method": "PATCH",
    "Access-Control-Request-Headers": "content-type" } });
  console.log("preflight:", pre.status, pre.headers.get("access-control-allow-origin"), "|", pre.headers.get("access-control-allow-methods"));
  // 2. request from an origin we did not allow
  const evil = await fetch(base + "/tasks", { headers: { Origin: "https://evil.example" } });
  console.log("evil origin:", evil.status, "ACAO =", evil.headers.get("access-control-allow-origin"), "| body still sent:", await evil.text());
  server.close();
});`,
          output: `SERVER OPTIONS /tasks/1 origin: http://localhost:5173
preflight: 204 http://localhost:5173 | GET, POST, PATCH, DELETE
SERVER GET /tasks origin: https://evil.example
evil origin: 200 ACAO = null | body still sent: [{"id":1,"title":"Ship TF-105"}]`,
          note: "Walkthrough: the second call proves the point of the predict puzzle. The handler ran and returned data to a disallowed origin; only a <i>browser</i> would hide it from the page. Protection comes from authentication/authorization (ch10), not CORS. In Express you'd use the <code>cors</code> package with an origin allow-list, which sets the same headers." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Treating CORS as security: it doesn't stop curl, servers or attackers; it only controls what browsers let pages read.",
          "Access-Control-Allow-Origin: * together with cookies: browsers reject it.",
          "Reflecting any Origin header back (\"allow all, but with credentials\"): any site can now read logged-in users' data.",
          "Handling OPTIONS after the auth middleware, so preflights get 401 (preflights never carry credentials).",
          "Forgetting Vary: Origin when the allowed origin is dynamic.",
          "Trying to 'fix CORS' in the React code: only the server (or a same-origin proxy) can.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What is CORS, and does it protect your API?",
          short: `<p>CORS is a browser mechanism that relaxes the same-origin policy: the server uses <code>Access-Control-Allow-*</code> headers to say which other origins' JavaScript may read its responses. For non-simple requests, like JSON bodies or an Authorization header, the browser sends an OPTIONS preflight first. It doesn't protect the API: non-browser clients ignore it, and even in the browser simple requests still reach the server. Protection is authentication, authorization, and CSRF defences for cookie-based auth. I configure CORS with an explicit origin allow-list, <code>Vary: Origin</code>, and credentials only when needed.</p>`,
          wrong: `<p>"CORS prevents other websites from calling our API." The request can still arrive; CORS only stops the browser page from reading the response.</p>`,
          followup: "If CORS isn't protection, what stops evil.example from making a logged-in user's browser POST to us with cookies?" },
        { type: "bughunt", html: `<p>The React app works in Postman but the browser shows "Response to preflight request doesn't pass access control check". Login uses a Bearer token.</p>`,
          code: `app.use(requireAuth); // 401 if no Authorization header
app.use(cors({ origin: "http://localhost:5173" }));
app.use("/tasks", tasksRouter);`,
          hint: "Does a preflight OPTIONS request carry the Authorization header?",
          answer: `<p>No: preflights never include credentials. <code>requireAuth</code> runs first and answers the OPTIONS with 401 and no CORS headers, so the browser blocks the real request. Postman doesn't preflight, so it "works". Fix: put <code>cors()</code> before auth (the <code>cors</code> middleware answers preflights itself), or skip auth for OPTIONS.</p>` },
        { type: "exercise", kind: "guided", title: "Preflight or not?", html: `<p>From <code>http://localhost:5173</code> to <code>http://localhost:3000</code>: (a) <code>GET /tasks</code> no headers, (b) <code>POST /tasks</code> JSON body, (c) <code>GET /tasks</code> with <code>Authorization: Bearer …</code>, (d) <code>DELETE /tasks/5</code>, (e) <code>POST /upload</code> with a <code>FormData</code> body.</p>`,
          solution: `<p>(a) No preflight (simple). (b) Preflight: application/json isn't a safelisted content type. (c) Preflight: Authorization isn't safelisted. (d) Preflight: DELETE isn't simple. (e) No preflight: multipart/form-data with POST is simple (still needs Access-Control-Allow-Origin on the response to be readable).</p>` },
        { type: "exercise", kind: "independent", title: "CORS for staging and production", html: `<p>TaskFlow will run the UI at <code>https://app.taskflow.example</code> and the API at <code>https://api.taskflow.example</code>, plus preview UIs at <code>https://pr-123.preview.taskflow.example</code>. Auth moves to an httpOnly cookie. Write the CORS policy (which headers, which values) and one risk to avoid. Bonus: how could you avoid CORS entirely?</p>`,
          solution: `<p>Allow-list: the exact production origin, plus a strict regex for previews anchored at both ends (<code>^https:\\/\\/pr-\\d+\\.preview\\.taskflow\\.example$</code>) only in staging. Echo the matching origin, <code>Access-Control-Allow-Credentials: true</code>, <code>Vary: Origin</code>, allowed methods/headers listed, <code>Max-Age</code> to cut preflights. Risk: a loose check like <code>origin.endsWith("taskflow.example")</code> also matches <code>evil-taskflow.example</code>. With cookies, add CSRF protection (SameSite cookies + a CSRF token or Origin check). Avoid CORS entirely: serve the API under the same origin, e.g. <code>https://app.taskflow.example/api</code> via a reverse proxy.</p>` },
        { type: "quiz", questions: [
          { q: "Who enforces CORS?", options: ["The server", "The browser", "The load balancer", "Node.js"], answer: 1, explain: "Browsers. Servers only send headers that browsers interpret." },
          { q: "Which request triggers a preflight?", options: ["GET with no custom headers", "POST with Content-Type: application/json", "HEAD", "POST with a form-urlencoded body"], answer: 1, explain: "application/json isn't a CORS-safelisted Content-Type." },
          { q: "Why can't you use Access-Control-Allow-Origin: * with cookies?", options: ["It's slower", "Browsers reject credentialed responses with a wildcard origin", "Cookies need HTTP/2", "It works fine"], answer: 1, explain: "Credentialed requests need an explicit origin and Allow-Credentials: true." },
          { q: "Vite's dev proxy removes CORS errors because…", options: ["It disables browser security", "The browser talks to one origin; the proxy calls the API server-to-server", "It adds * headers", "It uses WebSockets"], answer: 1, explain: "Same-origin from the browser's view; no CORS for server-to-server calls." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Origin = scheme + host + port; CORS lets a server opt in to cross-origin reads.",
          "The browser enforces it; servers, curl and Node's fetch don't.",
          "JSON bodies, Authorization headers and PUT/PATCH/DELETE trigger an OPTIONS preflight.",
          "Allow-list origins, add Vary: Origin, no * with credentials, handle OPTIONS before auth.",
          "CORS is not authentication or authorization.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Predict whether a request needs a preflight",
          "Read a CORS error and say which header is missing",
          "Configure an allow-list CORS policy with credentials",
          "Explain why a dev proxy avoids CORS",
        ] },
        { type: "refs", links: [
          { title: "MDN: Cross-Origin Resource Sharing (CORS)", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS" },
          { title: "MDN: Same-origin policy", url: "https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy" },
          { title: "Fetch Standard: CORS protocol", url: "https://fetch.spec.whatwg.org/#http-cors-protocol" },
          { title: "Express: cors middleware", url: "https://expressjs.com/en/resources/middleware/cors.html" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "Parts of an HTTP request?", a: "Start line (method, target, version), headers, blank line, optional body." },
    { q: "Where is the body in node:http?", a: "<code>req</code> is a readable stream; collect chunks until <code>'end'</code>." },
    { q: "Safe methods?", a: "GET, HEAD, OPTIONS (and TRACE): read-only." },
    { q: "Idempotent methods?", a: "Safe ones + PUT + DELETE. Same server state after 1 or N calls." },
    { q: "Make POST safe to retry?", a: "Client sends an <code>Idempotency-Key</code>; server stores key → result atomically and replays it." },
    { q: "401 vs 403?", a: "401: not authenticated (who are you?). 403: authenticated but not allowed." },
    { q: "400 vs 422?", a: "400: malformed (bad JSON/types). 422: well-formed but fails validation." },
    { q: "201 must come with…?", a: "A <code>Location</code> header (and usually the created resource)." },
    { q: "Standard error body format?", a: "Problem Details, RFC 9457, <code>application/problem+json</code>: type, title, status, detail, instance + extensions." },
    { q: "Prevent lost updates over HTTP?", a: "ETag + If-Match → 412 Precondition Failed when stale (optimistic concurrency)." },
    { q: "Offset vs cursor pagination?", a: "Offset: page numbers, but skips/dupes on changes and slow deep. Cursor: stable, index-fast, next/prev only." },
    { q: "What triggers a CORS preflight?", a: "Non-simple method (PUT/PATCH/DELETE), non-safelisted headers (Authorization), or Content-Type like application/json." },
    { q: "Does CORS protect the API?", a: "No. Browsers enforce it; other clients ignore it. Use authn/authz (+ CSRF defences with cookies)." },
    { q: "* with cookies?", a: "Not allowed: echo an allow-listed origin + Allow-Credentials: true + Vary: Origin." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "Design the endpoints for a task manager: list, create, read, update, delete tasks within projects.",
      short: `<p><code>GET /v1/projects/:id/tasks</code> (paginated, filterable), <code>POST /v1/projects/:id/tasks</code> → 201 + Location, <code>GET /v1/tasks/:id</code> → 200/404, <code>PATCH /v1/tasks/:id</code> → 200 (or PUT for full replace), <code>DELETE /v1/tasks/:id</code> → 204. Plural nouns, no verbs, errors in one Problem Details format, 401/403 for auth, 422 for validation.</p>`,
      wrong: `<p>"POST /createTask, POST /getTasks…" (RPC over HTTP, uncacheable, ambiguous semantics).</p>` },
    { level: "Beginner", priority: "Must know", q: "PUT vs PATCH vs POST?",
      short: `<p>POST creates in a collection (server picks the id) or triggers an action; not idempotent. PUT replaces the whole resource at a known URL; idempotent. PATCH changes part of a resource; not guaranteed idempotent, but setting values (<code>{"done":true}</code>) behaves idempotently in practice.</p>` },
    { level: "Intermediate", priority: "Must know", q: "The mobile app created duplicate orders on a flaky network. Explain and fix.",
      short: `<p>The server committed the POST but the response was lost, so the client retried, and POST isn't idempotent. Fix: the client generates an Idempotency-Key per user action and resends it on retries; the server records the key atomically (unique constraint or Redis SET NX) with the response and replays it; same key + different body → 422. Also a DB unique constraint as a final guard.</p>` },
    { level: "Intermediate", priority: "Must know", q: "React shows 'CORS error' calling your API. Walk me through debugging it.",
      short: `<p>Open the Network tab: is there an OPTIONS preflight and what did it return? Common causes: the preflight hits auth middleware and gets 401; the response lacks Access-Control-Allow-Origin (often because the request actually failed with 500 and the error path skipped CORS headers); * used with credentials; a missing header in Allow-Headers. Fix on the server with an allow-list, cors before auth, CORS headers on error responses too, or a same-origin proxy. Never "fix" it client-side.</p>`,
      wrong: `<p>"Add mode: 'no-cors' to fetch." That gives an opaque response you can't read.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Which status codes does your API return for validation errors, auth failures and server errors, and what does the body look like?",
      short: `<p>422 (or 400 for unparseable input) with field-level errors; 401 when unauthenticated, 403 when forbidden; 404, 409 for conflicts, 429 with Retry-After; 500/503 for server problems. Every error is application/problem+json with type, title, status, detail, an errors array for validation, and a requestId; stack traces only in logs.</p>` },
    { level: "Senior", priority: "Should know", q: "You must rename a field and change pagination from offset to cursor on an API used by three mobile app versions. How do you roll it out?",
      short: `<p>Additive first: return both old and new field names, add cursor support (<code>nextCursor</code>) while still accepting <code>page</code>. Announce deprecation with docs plus Deprecation/Sunset headers, measure usage of the old field/param per client version, and only remove them in /v2 or after old app versions fall below an agreed threshold. Mobile apps can't be force-updated, so the old contract may live for months; contract tests keep both working.</p>` },
    { level: "Senior", priority: "Should know", q: "Two support agents edit the same task. One's change silently disappears. Design the API fix.",
      short: `<p>Optimistic concurrency: responses carry an ETag/version; writes require If-Match. The update runs <code>WHERE id = $1 AND version = $2</code>, incrementing version; zero rows → 412 Precondition Failed with the current version, and the UI shows a merge/refresh prompt. Optionally require If-Match (428 Precondition Required if missing). No long-held locks, works across instances.</p>` },
  ],
});
