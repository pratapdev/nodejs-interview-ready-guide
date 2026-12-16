// Chapter 16 — System Design Round & NestJS (for Angular devs)
COURSE.register({
  id: "ch16",
  title: "System Design Round & NestJS (for Angular devs)",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-116</p>
    <p>Two things before the architecture review on Friday. First, sales signed a customer with 40,000 users, so leadership wants a written design for how TaskFlow scales: short share links for tasks, "you were assigned" notifications by email and push, and the live updates you built last week running on more than one instance. Someone already proposed "split it into twelve microservices"; I'd like a reasoned answer. Second, the Angular team that is joining us asked whether we should rewrite the API in NestJS. Please write up both in <code>project/api/docs/DESIGN.md</code> and be ready to whiteboard it.</p>`,
  intro: `<p>The system-design round is not a test of whether you know the "right" architecture. It checks whether you can <b>clarify a vague problem, estimate its size, draw a simple design that works, and then reason about what breaks and what it costs</b>. This chapter gives you a repeatable framework, applies it to three classic prompts (URL shortener, notification service, chat/real-time), settles the <b>monolith vs microservices</b> question with trade-offs instead of fashion, and maps <b>NestJS</b> onto the Angular concepts you already know. Node examples ran on Node 22.23.4; output is pasted as printed. NestJS code is labelled reference: it needs npm packages this course doesn't install.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "design-framework",
      title: "How to run a system-design answer",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "The interviewer says: \"Design a URL shortener.\" What should your <b>first</b> two minutes be spent on?",
          code: `Interviewer: "Design a URL shortener like the ones in tweets."
You: ...`,
          options: ["Drawing the boxes: load balancer, API, Redis, Cassandra", "Asking questions: who uses it, how many links per day, custom aliases?, expiry?, analytics?, how fast must redirects be?", "Picking the hashing algorithm (MD5 vs SHA-256)", "Explaining why you'd use microservices"], answer: 1,
          explain: `Requirements first. "URL shortener" for an internal tool (100 links a day) and for a social network (100 million a day) are different systems. Jumping to boxes is the most common reason candidates fail: you end up defending choices for a problem nobody asked about. Two minutes of questions also show the interviewer you work like a senior engineer.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Senior Node roles almost always include a design round. Interviewers have a checklist: did you <b>scope</b> it, <b>size</b> it, produce a <b>working</b> baseline, find the <b>bottleneck</b>, and talk about <b>trade-offs and failure</b>? A framework means you never freeze, and you cover the checklist even when nervous.</p>` },
        { type: "text", html: `<p>Use the same six steps every time (about 45 minutes in total):</p>
          <ol>
            <li><b>Clarify requirements</b> (≈5 min). <b>Functional</b> requirements: what the system does ("create short link", "redirect"). <b>Non-functional</b> requirements: how well it must do it (latency, availability, consistency, durability). Write them down where the interviewer can see them.</li>
            <li><b>Estimate</b> (≈3 min). Back-of-the-envelope numbers: requests per second (RPS), read/write ratio, storage per year. Round hard; the goal is the order of magnitude (10 RPS vs 10,000 RPS changes the design, 1,150 vs 1,200 doesn't).</li>
            <li><b>API and data model</b> (≈5 min). The endpoints (you know REST from ch05) and the main tables or documents.</li>
            <li><b>High-level design</b> (≈10 min). The simplest boxes that meet the requirements: client → load balancer → stateless Node instances → database. Walk one request through it.</li>
            <li><b>Deep dive</b> (≈15 min). The interviewer picks, or you pick the riskiest part: the bottleneck, the hot key, the consistency question. Add caches, queues, replicas or sharding <i>only</i> with a reason.</li>
            <li><b>Wrap up</b> (≈5 min). Failure modes, monitoring (ch14), what you'd do next with more time.</li>
          </ol>
          <p>Two terms you'll use constantly: <b>scale up</b> (bigger machine) vs <b>scale out</b> (more machines, which needs <b>stateless</b> app servers: no session or cache that only lives in one process's memory, the ceiling we kept documenting in ch11, ch13 and ch15).</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's like a good feature kickoff for a React/Angular screen: you ask about the user stories and the data before you pick components, you sketch the component tree before writing CSS, and you only reach for a state library once props drilling actually hurts. <b>Where it breaks:</b> in the frontend one user's browser is the whole "system"; here thousands of users share every box, so a slow database query is everyone's problem and "it works on my machine" means nothing until you've done the numbers.</p>` },
        { type: "stepper", title: "One design round, step by step", note: "Click through what you say and draw at each stage.",
          steps: [
            { label: "1. Clarify", html: "Functional: create link, redirect, optional custom alias, expiry. Non-functional: redirect p99 &lt; 50 ms, 99.9% availability, links never wrong.", lanes: { Whiteboard: ["requirements list"], You: ["questions"] } },
            { label: "2. Estimate", html: "100 M new links/month ≈ 40 writes/s; 100:1 read ratio ≈ 4,000 reads/s average, maybe 10× at peak. 500 bytes/row × 1.2 B/year ≈ 600 GB/year.", lanes: { Whiteboard: ["requirements", "numbers"], You: ["read-heavy!"] } },
            { label: "3. API + data", html: "<code>POST /v1/links {url}</code> → 201 <code>{code}</code>; <code>GET /:code</code> → 301/302. Table <code>links(code PK, url, owner_id, created_at, expires_at)</code>.", lanes: { Whiteboard: ["requirements", "numbers", "API", "table"] } },
            { label: "4. High level", html: "Client → load balancer → N stateless Node instances → Postgres. Walk a redirect through it.", lanes: { Whiteboard: ["LB", "Node ×N", "Postgres"] } },
            { label: "5. Deep dive", html: "Reads dominate → cache code→url in Redis (cache-aside, ch13). Code generation → counter + base62 (lesson 2). Hot links → CDN/edge cache for 301s.", lanes: { Whiteboard: ["LB", "Node ×N", "Redis", "Postgres", "ID allocator"] } },
            { label: "6. Wrap up", html: "Failure: Redis down → fall back to DB (slower, still correct). Monitor redirect latency, cache hit rate, 404 rate. Next: abuse/spam checks, analytics via a queue.", lanes: { Whiteboard: ["final diagram", "failure notes"], You: ["trade-offs"] } },
          ] },
        { type: "code", lang: "js", run: true, label: "Back-of-the-envelope calculator (runs in the browser)", code: `// Round hard: the order of magnitude is what changes the design.
const perMonth = 100e6;                 // new links per month
const secondsPerMonth = 30 * 24 * 3600; // ≈ 2.6 million
const writesPerSec = perMonth / secondsPerMonth;
const readsPerSec = writesPerSec * 100; // 100:1 read:write
const bytesPerYear = perMonth * 12 * 500;
console.log("writes/s ≈", Math.round(writesPerSec));
console.log("reads/s  ≈", Math.round(readsPerSec), "(peak ×10 ≈", Math.round(readsPerSec * 10) + ")");
console.log("storage/year ≈", (bytesPerYear / 1e9).toFixed(0), "GB");`,
          output: `writes/s ≈ 39
reads/s  ≈ 3858 (peak ×10 ≈ 38580)
storage/year ≈ 600 GB`,
          note: `Walkthrough: 40 writes/s is easy for one Postgres. ~4,000 reads/s (40,000 at peak) is where a cache earns its place. 600 GB/year fits one database for years; sharding is not step one. Saying this out loud is exactly what interviewers want: numbers that justify (or kill) each box.` },
        { type: "text", html: `<p><b>Real-world use at TaskFlow:</b> the 40,000-user customer gives maybe 2,000 concurrent users and a few hundred requests per second. One Postgres with a read replica and three API instances behind a load balancer handles that comfortably. The design work is mostly about the parts that were per-process: rate limits, idempotency keys, SSE fan-out.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Drawing boxes before asking a single question.",
          "Starting with microservices, Kafka and sharding for a problem that fits on one database.",
          "Never doing numbers, so every component is a guess.",
          "Talking for 40 minutes without checking in: ask \"Should I go deeper on caching or on ID generation?\"",
          "Ignoring failure: what happens when the cache, the queue or one instance dies?",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know",
          q: "Walk me through how you approach a system-design question.",
          short: "I clarify functional and non-functional requirements first, then do rough numbers: requests per second, read/write ratio, storage. Then the API and data model, then the simplest high-level design that works, and I walk one request through it. Then I deep-dive on the bottleneck the numbers point to, adding caches or queues only with a reason, and finish with failure modes and monitoring.",
          wrong: "\"I'd start with a load balancer, Kafka, Redis and microservices.\" Components without requirements.",
          followup: "What would make you choose strong consistency over availability here?" },
        { type: "exercise", kind: "guided", title: "Scope TaskFlow's scale-out", html: `<p>Write the step-1 and step-2 notes for TaskFlow with the 40,000-user customer: list 4 functional and 3 non-functional requirements, then estimate peak requests/second assuming 5% of users are active at peak and each makes one request every 10 seconds.</p>`,
          solution: `<p>Functional: CRUD tasks, assign tasks, share link to a task, notifications on assignment, live updates. Non-functional: p95 API latency &lt; 200 ms, 99.9% availability, no lost assignments (durability), notifications within a minute (eventual is fine).</p><p>Peak: 40,000 × 5% = 2,000 active users × 0.1 req/s = <b>200 RPS</b>. One well-indexed Postgres handles that; the work is making the app instances stateless.</p>` },
        { type: "exercise", kind: "independent", title: "Size a photo-sharing feed", html: `<p>10 M daily active users, each views 50 feed items and uploads 0.2 photos (2 MB) per day. Estimate average read RPS, write RPS and storage per year. What does the number tell you about where photos must live?</p>`,
          solution: `<p>Reads: 10 M × 50 / 86,400 ≈ <b>5,800/s</b>. Writes: 10 M × 0.2 / 86,400 ≈ <b>23/s</b>. Storage: 2 M photos/day × 2 MB = 4 TB/day ≈ <b>1.5 PB/year</b>. Photos go in object storage (S3-style) behind a CDN, never in the database; the DB stores metadata and keys.</p>` },
        { type: "quiz", questions: [
          { q: "Which is a non-functional requirement?", options: ["Users can create short links", "Redirects respond in under 50 ms at p99", "Links can have custom aliases", "Admins can delete links"], answer: 1, explain: "Non-functional requirements describe qualities (latency, availability, durability), not features." },
          { q: "Your estimate says 30 writes/s and 300 reads/s. What's the right first design?", options: ["Shard the database by user id", "One database, stateless app servers, maybe a read replica", "Kafka between every service", "A NoSQL database because it scales"], answer: 1, explain: "That load fits a single relational database comfortably. Add complexity when numbers demand it." },
          { q: "Why must app servers be stateless to scale out?", options: ["Stateless servers use less CPU", "Any instance can serve any request, so the load balancer can spread traffic and instances can die", "Node can't store state", "Load balancers require it by law"], answer: 1, explain: "If state lives in one process (sessions, in-memory rate limits), users break when they hit a different instance or the process restarts." },
          { q: "When should you add a cache in a design round?", options: ["Always, first", "When numbers show a read-heavy hot path, and you can explain invalidation", "Never, caches cause bugs", "Only for writes"], answer: 1, explain: "Every box needs a reason. A cache without an invalidation story is a liability." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Clarify → estimate → API/data → high level → deep dive → wrap up.",
          "Numbers decide the design; round to the order of magnitude.",
          "Start with the simplest design that works, then fix the bottleneck.",
          "Stateless app servers are the precondition for scaling out.",
          "Always end with failure modes and what you'd monitor.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Run the six steps out loud on any prompt within 45 minutes.",
          "Convert \"N per day/month\" into requests per second and storage per year.",
          "Justify each component with a requirement or a number.",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Don't block the event loop", url: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop" },
          { title: "PostgreSQL docs: High availability, load balancing and replication", url: "https://www.postgresql.org/docs/current/high-availability.html" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 2
    {
      id: "url-shortener",
      title: "Design: URL shortener",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "You generate short codes by taking the first 7 characters of <code>md5(url)</code>. What goes wrong at scale?",
          code: `const code = createHash("md5").update(longUrl).digest("base64url").slice(0, 7);
await db.query("INSERT INTO links (code, url) VALUES ($1, $2)", [code, longUrl]);`,
          options: ["Nothing: MD5 is unique", "Two different URLs can get the same 7-char prefix (a collision), so you need a check-and-retry; and the same URL always gives the same code, so you can't have two links with different owners or expiry", "MD5 is too slow for Node", "base64url isn't valid in URLs"], answer: 1,
          explain: `Truncating any hash to 7 characters makes collisions likely once you have billions of links (the birthday problem). You'd need a unique constraint plus retry with a salt. A counter-based ID encoded in base62 never collides by construction, which is why it's the usual interview answer.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>The URL shortener is the most common design warm-up because it's small enough to finish yet touches every core topic: ID generation, read-heavy caching, redirects (301 vs 302), and analytics. TaskFlow needs the same thing for "share this task" links.</p>` },
        { type: "text", html: `<p><b>Requirements:</b> create a short code for a long URL; redirect <code>GET /:code</code>; optional custom alias and expiry. Redirects must be fast and always correct.</p>
          <p><b>ID generation options:</b></p>
          <ul>
            <li><b>Counter + base62</b>: a database sequence (or ranges of IDs handed to each instance, e.g. instance A takes 1–10,000) encoded with the 62 characters <code>0-9a-zA-Z</code>. Never collides; 7 characters cover 3.5 trillion links. Downside: codes are guessable in sequence (fine for public links; for private TaskFlow shares we still check permissions).</li>
            <li><b>Random</b>: 7–8 random base62 characters with a <code>UNIQUE</code> constraint and retry on conflict. Not guessable; tiny collision chance you handle.</li>
            <li><b>Hash of the URL</b>: dedupes identical URLs but collides when truncated (the predict).</li>
          </ul>
          <p><b>Redirect status:</b> <code>301 Moved Permanently</code> lets browsers and CDNs cache the redirect (less load, but you lose click counts and can't change the target); <code>302 Found</code> (or <code>307</code>) hits your server every time, so you can count clicks and expire links.</p>
          <p><b>Read path:</b> cache-aside in Redis (<code>code → url</code>), DB on a miss. Analytics are written to a queue, not inline, so a slow analytics store never slows the redirect.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Base62 is like React's <code>key</code> prop: a short stable identifier that maps to a bigger thing. The cache is like memoising a selector: the first call does the work, the rest return the stored answer. <b>Where it breaks:</b> a memoised selector lives in one tab; a Redis cache is shared by every instance, so invalidation (deleting a link must delete the cache entry) is a real distributed problem.</p>` },
        { type: "diagram", html: `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:14px">
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">Browser<br><code>GET /8sud2</code></div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">Load balancer</div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">Node ×N<br>(stateless)</div>→
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px">Redis<br>hit → 302</div>
  <div style="border:1px dashed var(--border,#ccc);border-radius:8px;padding:8px">miss → Postgres<br>then fill cache</div>
  <div style="border:1px dashed var(--border,#ccc);border-radius:8px;padding:8px">click event → queue → analytics</div>
</div>`, caption: "Redirect path: the load balancer sends the request to any instance; the instance checks Redis, falls back to Postgres on a miss and fills the cache, answers 302, and publishes a click event to a queue so analytics never slow the redirect." },
        { type: "code", lang: "node", label: "base62.mjs: counter → short code and back", code: `const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
function encode(n) {
  if (n === 0n) return "0";
  let s = "";
  while (n > 0n) { s = ALPHABET[Number(n % 62n)] + s; n /= 62n; }
  return s;
}
function decode(s) {
  let n = 0n;
  for (const ch of s) n = n * 62n + BigInt(ALPHABET.indexOf(ch));
  return n;
}
for (const id of [1n, 61n, 62n, 125_000_000n, 62n ** 7n - 1n]) {
  const code = encode(id);
  console.log(id.toString().padStart(14), "->", code.padEnd(8), "->", decode(code).toString());
}
console.log("7-char codes:", (62n ** 7n).toLocaleString("en-US"));`,
          output: `             1 -> 1        -> 1
            61 -> Z        -> 61
            62 -> 10       -> 62
     125000000 -> 8sud2    -> 125000000
 3521614606207 -> ZZZZZZZ  -> 3521614606207
7-char codes: 3,521,614,606,208`,
          note: `Walkthrough: base62 is ordinary base conversion with a 62-character alphabet. <code>BigInt</code> avoids precision loss past 2^53 (ch01). Codes are short because 62^7 ≈ 3.5 trillion. In production the id comes from a Postgres sequence (<code>INSERT … RETURNING id</code>) and the code is computed from it, or stored in its own <code>UNIQUE</code> column.` },
        { type: "code", lang: "js", label: "Redirect route (reference, Express 5)", code: `app.get("/:code", async (req, res) => {
  const { code } = req.params;
  let url = await redis.get(\`link:\${code}\`);
  if (!url) {
    const row = await db.query(
      "SELECT url FROM links WHERE code = $1 AND (expires_at IS NULL OR expires_at > now())", [code]);
    if (!row.rows[0]) return res.status(404).type("text").send("Link not found");
    url = row.rows[0].url;
    await redis.set(\`link:\${code}\`, url, { EX: 3600 });
  }
  queue.publish("link.clicked", { code, at: Date.now() }); // fire-and-forget; never await analytics here
  res.redirect(302, url);
});`, note: `Parameterized SQL (ch08), cache-aside with a TTL (ch13), and Express 5 forwards async errors to the error handler automatically (ch06). Validate the target URL on <i>create</i> (only <code>http:</code>/<code>https:</code>) or you've built an open redirect for phishing.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Truncated hashes without a uniqueness check.",
          "301 when the product needs click analytics or link expiry.",
          "Writing analytics synchronously in the redirect path.",
          "Accepting <code>javascript:</code> or internal URLs as targets (open redirect / SSRF risk).",
          "Sharding on day one for 600 GB/year.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know",
          q: "How do you generate unique short codes across multiple app instances?",
          short: "The simplest correct option is a database sequence encoded in base62: unique by construction, 7 characters cover trillions. If the DB becomes a bottleneck, each instance reserves a range of IDs at a time. If codes must not be guessable I use random base62 with a unique constraint and retry on conflict. I'd avoid truncated hashes because they collide.",
          wrong: "\"Use Date.now() in each instance.\" Two instances in the same millisecond produce the same code.",
          followup: "301 or 302 for the redirect, and why?" },
        { type: "bughunt", html: "Links created by users sometimes redirect visitors to a fake login page on another domain, and the security team calls it an open redirect. Find the problem.",
          code: `app.post("/v1/links", requireAuth, async (req, res) => {
  const code = encode(await nextId());
  await db.query("INSERT INTO links (code, url, owner_id) VALUES ($1, $2, $3)", [code, req.body.url, req.user.id]);
  res.status(201).json({ code });
});`,
          hint: "What is stored in <code>url</code>?",
          answer: `Nothing validates <code>req.body.url</code>. Parse it with <code>new URL()</code> (reject on throw), allow only <code>http:</code>/<code>https:</code>, cap the length, and optionally check it against a malware/phishing list. A shortener is an open redirect by design, so the abuse controls are part of the system: rate limits per user, reporting, and disabling links.` },
        { type: "exercise", kind: "guided", title: "TaskFlow share links", html: `<p>Design <code>POST /v1/tasks/:id/share</code> and <code>GET /s/:code</code> for TaskFlow. Which ID scheme, which redirect status, and what check happens on redirect?</p>`,
          solution: `<p>Random 8-char base62 with a <code>UNIQUE</code> column (share links shouldn't be enumerable). <code>GET /s/:code</code> answers <b>302</b> to <code>/tasks/:id</code> in the web app; the task route still runs <code>requireAuth</code> and the owner/assignee check, so the link grants no access by itself. Store <code>expires_at</code> and <code>revoked_at</code>.</p>` },
        { type: "exercise", kind: "independent", title: "Custom aliases", html: `<p>Users want <code>/q4-launch</code> as a custom alias. How do custom aliases and generated codes avoid clashing?</p>`,
          solution: `<p>One <code>code</code> column with a <code>UNIQUE</code> constraint for both; insert the alias and treat a unique-violation as "alias taken" (409). Keep generated codes in a shape aliases can't take (e.g. aliases need ≥ 4 chars and a hyphen, or a separate prefix <code>/c/</code>), or simply rely on the constraint and regenerate a code on the rare conflict. Never check-then-insert: that races.</p>` },
        { type: "quiz", questions: [
          { q: "Why base62 instead of base64 for codes?", options: ["It's faster", "Base64 uses <code>+</code> and <code>/</code>, which need escaping in URLs", "Base62 is encrypted", "Browsers reject base64"], answer: 1, explain: "Base62 is only letters and digits, safe in any URL path. (base64url also works by swapping those characters.)" },
          { q: "Which redirect lets you count every click?", options: ["301", "302", "Both equally", "Neither"], answer: 1, explain: "301 is cached by browsers and CDNs, so repeat clicks never reach you." },
          { q: "Redis is down. What should the redirect do?", options: ["Return 503 for everything", "Fall back to Postgres: slower, still correct", "Redirect to the homepage", "Crash so Kubernetes restarts it"], answer: 1, explain: "A cache is an optimisation; correctness lives in the database. Use timeouts so a dead Redis doesn't hang requests." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Counter + base62 never collides; random + UNIQUE + retry isn't guessable.",
          "302 for analytics/expiry, 301 for maximum cacheability.",
          "Read-heavy → cache-aside; DB stays the source of truth.",
          "Analytics go through a queue, off the hot path.",
          "Validate targets: a shortener is an abuse magnet.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Implement base62 encode/decode from memory.",
          "Explain three ID strategies and their trade-offs.",
          "Draw the redirect path with cache, DB fallback and analytics queue.",
        ] },
        { type: "refs", links: [
          { title: "MDN: Redirections in HTTP", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Redirections" },
          { title: "PostgreSQL docs: Sequence manipulation functions", url: "https://www.postgresql.org/docs/current/functions-sequence.html" },
          { title: "OWASP Unvalidated Redirects and Forwards Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 3
    {
      id: "notifications-chat",
      title: "Design: notification service and chat/real-time",
      priority: "Should know",
      crash: false,
      minutes: 20,
      blocks: [
        { type: "predict", question: "This handler assigns a task and emails the assignee. The email provider times out for 30 seconds. What happens?",
          code: `app.post("/v1/tasks/:id/assign", requireAuth, async (req, res) => {
  const task = await tasks.assign(req.params.id, req.body.userId);
  await email.send(task.assignee.email, "You were assigned a task");
  res.json(task);
});`,
          options: ["The email is queued automatically by Node", "The user waits 30 s and probably sees an error, even though the assignment was saved; retrying may assign and email twice", "Express 5 sends the email in the background", "Nothing, await makes it non-blocking"], answer: 1,
          explain: `<code>await</code> doesn't block the event loop, but it does block <i>this response</i>. The slow third party is now on the user's critical path, and if the email fails after the DB write the client can't tell what happened. Notifications belong <b>after</b> the response, in a worker that can retry.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Design a notification system" and "design a chat app" are the next most common prompts. Both test the same ideas: <b>queues</b> to decouple slow work, <b>at-least-once delivery</b> with <b>idempotent</b> consumers, <b>fan-out</b>, and the real-time transport choice you met in ch15.</p>` },
        { type: "text", html: `<p><b>Notification service:</b> the API records <i>that something happened</i>; workers decide <i>who to tell and how</i>.</p>
          <ul>
            <li><b>Outbox pattern</b>: in the same database transaction as the task change, insert a row into an <code>outbox</code> table. A worker reads pending rows and publishes them. This avoids the "saved the task but crashed before publishing" gap (a <b>dual write</b>).</li>
            <li><b>Queue</b> (e.g. a Redis-backed job queue, RabbitMQ, SQS, Kafka): workers pull jobs, retry with backoff (ch13), and move a job to a <b>dead-letter queue</b> after N failures for a human to inspect.</li>
            <li><b>At-least-once</b>: queues may deliver a message more than once (a worker crashes after sending but before acknowledging). So consumers are <b>idempotent</b>: dedupe by <code>eventId</code>. "Exactly-once" end-to-end is not something you can promise with external email/push providers.</li>
            <li><b>Preferences and channels</b>: one event fans out to email, push, in-app; respect user settings, quiet hours and rate limits (don't send 200 emails when someone bulk-assigns).</li>
          </ul>
          <p><b>Chat / real-time:</b> clients hold a persistent connection (WebSocket for two-way chat; SSE for TaskFlow's one-way updates, ch15). Each instance only knows its own connections, so a message posted on instance A must reach users connected to B and C: publish to a <b>broker</b> (Redis pub/sub, NATS, Kafka) that every instance subscribes to. Store messages in a database first (durable, ordered per conversation by an id), then push. On reconnect, the client asks "messages after id X" so nothing is lost even if pub/sub dropped something.</p>` },
        { type: "callout", kind: "analogy", title: "Angular/RxJS analogy", html: `<p>A queue is like a <code>Subject</code> between a producer and subscribers that are allowed to be slow, and the broker fan-out is a shared <code>Subject</code> across servers. <b>Where it breaks:</b> RxJS delivers in memory exactly once, synchronously ordered; a real queue persists messages, may redeliver them, and orders them only within a partition or conversation.</p>` },
        { type: "stepper", title: "\"You were assigned\" from click to inbox",
          steps: [
            { label: "1. Request", html: "API updates the task <b>and</b> inserts an outbox row in one transaction, then answers 200 immediately.", lanes: { API: ["UPDATE tasks", "INSERT outbox"], Queue: [], Worker: [] } },
            { label: "2. Relay", html: "A relay reads pending outbox rows and publishes <code>task.assigned {eventId}</code>.", lanes: { API: [], Queue: ["task.assigned"], Worker: [] } },
            { label: "3. Worker", html: "Worker loads preferences: email on, push on. Fans out to two channel jobs.", lanes: { Queue: ["email job", "push job"], Worker: ["prefs"] } },
            { label: "4. Failure", html: "Email provider returns 503. Retry with exponential backoff + jitter.", lanes: { Queue: ["email job (retry 1)"], Worker: ["push sent ✓"] } },
            { label: "5. Duplicate", html: "The job is redelivered after a crash. Consumer sees eventId already sent → skip.", lanes: { Worker: ["dedupe by eventId"], Queue: [] } },
            { label: "6. Give up", html: "After 5 failures the job goes to the dead-letter queue and an alert fires.", lanes: { Queue: ["DLQ: 1"], Worker: ["alert"] } },
          ] },
        { type: "code", lang: "node", label: "notify.mjs: outbox + retry + idempotent consumer (in-memory model)", code: `const outbox = [];                       // rows written in the SAME transaction as the task change
const sent = new Set();                  // consumer-side dedupe by eventId
let emailCalls = 0;
function assignTask(taskId, userId) {
  // db.transaction(() => { updateTask(...); insertOutbox(...) })
  outbox.push({ eventId: \`evt-\${taskId}\`, type: "task.assigned", userId, attempts: 0, status: "pending" });
}
async function sendEmail(evt) {
  emailCalls++;
  if (emailCalls === 1) throw new Error("SMTP 503");   // first call fails
  console.log(\`  email sent for \${evt.eventId}\`);
}
async function worker() {
  for (const evt of outbox.filter((e) => e.status === "pending")) {
    if (sent.has(evt.eventId)) { evt.status = "done"; console.log(\`  skip duplicate \${evt.eventId}\`); continue; }
    try { evt.attempts++; await sendEmail(evt); sent.add(evt.eventId); evt.status = "done"; }
    catch (err) { console.log(\`  attempt \${evt.attempts} failed: \${err.message}\`); if (evt.attempts >= 5) evt.status = "dead"; }
  }
}
assignTask(42, "u1");
outbox.push({ ...outbox[0] });           // the same event delivered twice (at-least-once)
for (let tick = 1; tick <= 3; tick++) { console.log(\`tick \${tick}\`); await worker(); }
console.log("statuses:", outbox.map((e) => e.status).join(","), "| emails attempted:", emailCalls);`,
          output: `tick 1
  attempt 1 failed: SMTP 503
  email sent for evt-42
tick 2
  skip duplicate evt-42
tick 3
statuses: done,done | emails attempted: 2`,
          note: `Walkthrough: the first copy fails and stays pending; the duplicate copy (same <code>eventId</code>) succeeds. On tick 2 the retry finds the eventId already sent and skips it, so the user gets <b>one</b> email despite a failure and a duplicate. In production <code>sent</code> is a DB table with a unique key on <code>event_id</code>, not process memory, and backoff (ch13) spaces the retries.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Calling email/push providers inside the request handler.",
          "Writing to the DB and publishing to the queue separately (lost or phantom events).",
          "Assuming the queue delivers exactly once; consumers without dedupe.",
          "No dead-letter queue, so poison messages retry forever.",
          "Chat with in-process fan-out only: works on one instance, breaks on two.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know",
          q: "Design a notification service for TaskFlow that sends email and push when a task is assigned.",
          short: "The API writes the task change and an outbox event in one transaction and returns. A relay publishes events to a queue; workers apply user preferences and fan out per channel, calling providers with timeouts and exponential backoff, and dead-lettering after N attempts. Delivery is at-least-once, so consumers dedupe by event id. I'd monitor queue depth, age of oldest message, failure rate per provider and DLQ size.",
          wrong: "\"Await the email send in the route, it's async so it doesn't block.\" It blocks the response and couples availability to the email provider.",
          followup: "How would you batch 200 assignment notifications from a bulk import into one email?" },
        { type: "interviewer", level: "Senior", priority: "Should know",
          q: "How does a chat message reach a user connected to a different server?",
          short: "Persist the message first with an ordered id per conversation, then publish it to a broker like Redis pub/sub that every instance subscribes to; each instance pushes it to its local sockets for members of that conversation. Pub/sub is fire-and-forget, so clients reconnect with their last seen id and fetch what they missed from the database.",
          followup: "What changes for a group with 50,000 members?" },
        { type: "exercise", kind: "guided", title: "Add a dead-letter step", html: `<p>Change <code>notify.mjs</code> so <code>sendEmail</code> always fails. How many ticks until the status is <code>dead</code>, and what should happen then?</p>`,
          solution: `<p>Five ticks (attempts 1–5), then <code>status = "dead"</code> and the worker stops retrying. In production: move it to a DLQ, alert, and give an operator a way to inspect and replay it once the provider is fixed.</p>` },
        { type: "exercise", kind: "independent", title: "Typing indicators", html: `<p>For a chat app, would you store "Alex is typing…" events in the database? Which delivery guarantee do they need?</p>`,
          solution: `<p>No. They're ephemeral and losing one is harmless, so publish them over pub/sub only, at-most-once, throttled (e.g. one per 3 s) and expired client-side. Only real messages need persistence and resync.</p>` },
        { type: "quiz", questions: [
          { q: "What problem does the outbox pattern solve?", options: ["Slow SQL queries", "The dual write: DB change committed but the event never published (or vice versa)", "Email spam", "CORS"], answer: 1, explain: "Writing the event in the same transaction makes the change and the intent-to-publish atomic." },
          { q: "Why must queue consumers be idempotent?", options: ["Queues deliver at-least-once, so duplicates happen", "To make them faster", "Because Node is single-threaded", "Idempotency is required by HTTP"], answer: 0, explain: "A crash between doing the work and acknowledging the message causes redelivery." },
          { q: "Which transport fits two-way chat best?", options: ["Polling every 30 s", "SSE", "WebSocket", "Email"], answer: 2, explain: "Chat sends frequent messages both ways; SSE is server → client only (ch15)." },
          { q: "Redis pub/sub dropped a message while a client was reconnecting. How is it recovered?", options: ["It can't be", "Client re-fetches messages after its last seen id from the database", "Redis replays it automatically", "The server retries forever"], answer: 1, explain: "Pub/sub has no persistence; the DB is the durable log, pub/sub is just the fast path." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Slow third parties go behind a queue, never in the request path.",
          "Outbox makes 'save + publish' atomic.",
          "At-least-once delivery + idempotent consumers is the practical guarantee.",
          "Retries with backoff, then a dead-letter queue and an alert.",
          "Multi-instance real-time = persist, broker fan-out, resync on reconnect.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Draw the outbox → queue → worker → channel pipeline.",
          "Explain why exactly-once is not promised and what you do instead.",
          "Explain how chat messages cross instances and survive reconnects.",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Events (EventEmitter)", url: "https://nodejs.org/api/events.html" },
          { title: "MDN: The WebSocket API", url: "https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API" },
          { title: "MDN: Using server-sent events", url: "https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 4
    {
      id: "monolith-vs-microservices",
      title: "Monolith vs microservices",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "A team of 5 splits TaskFlow into 12 microservices, each with its own database. Listing a user's tasks with assignee names now takes 3 network calls. What's the most likely outcome?",
          code: `GET /tasks  → tasks-service
  → users-service   (assignee names)
  → labels-service  (labels)`,
          options: ["Faster, because services run in parallel", "Slower and more fragile: more network hops, partial failures, and deploys that need coordination, with no team-scaling benefit at 5 people", "Exactly the same", "Cheaper hosting"], answer: 1,
          explain: `Every in-process function call became a network call that can be slow or fail. Microservices solve an <b>organisational</b> problem (many teams deploying independently) at a technical cost. A team of five rarely has that problem.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Monolith or microservices?" is a favourite senior question because there's no right answer, only trade-offs. Interviewers listen for whether you know the costs, not whether you like the buzzword.</p>` },
        { type: "text", html: `<p>A <b>monolith</b> is one deployable app (TaskFlow's <code>project/api</code>). A <b>modular monolith</b> is a monolith with strict internal boundaries: feature folders (ch07's <code>src/tasks/</code>) that only talk through their public functions. <b>Microservices</b> are separately deployed apps, each owning its data, talking over the network (HTTP or messages).</p>
          <table><thead><tr><th></th><th>Modular monolith</th><th>Microservices</th></tr></thead><tbody>
          <tr><td>Deploy</td><td>One pipeline</td><td>Independent per service</td></tr>
          <tr><td>Calls</td><td>Function calls (ns)</td><td>Network calls (ms, can fail)</td></tr>
          <tr><td>Data</td><td>One DB, real transactions/joins</td><td>DB per service; joins become API calls; consistency is eventual (sagas, outbox)</td></tr>
          <tr><td>Scaling</td><td>Scale the whole app out</td><td>Scale hot services separately</td></tr>
          <tr><td>Ops</td><td>One thing to monitor</td><td>Tracing, service discovery, versioned contracts, many pipelines</td></tr>
          <tr><td>Fits</td><td>Small/medium teams, unclear boundaries</td><td>Many teams, stable boundaries, different scaling or tech needs</td></tr>
          </tbody></table>
          <p>The usual senior answer: <b>start with a modular monolith</b>, keep boundaries clean, and extract a service when there's a concrete reason (a team needs to ship independently, one part needs very different scaling such as image processing, or a different runtime). Extraction is easy when the boundary already exists.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's the micro-frontends debate: a single Angular app with lazy-loaded feature modules vs separately deployed micro-frontends. Feature modules give you boundaries for free; micro-frontends give independent deploys at the cost of shared-state pain, version drift and a heavier runtime. <b>Where it breaks:</b> on the backend, splitting also splits the <i>data</i>, and you lose database transactions, which is a much bigger cost than duplicated bundles.</p>` },
        { type: "diagram", html: `<div style="display:flex;flex-wrap:wrap;gap:16px;font-size:14px">
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>Modular monolith</b><br>[ tasks | users | notifications ]<br>one process · one DB<br>boundaries = folders + exports</div>
  <div style="border:1px solid var(--border,#ccc);border-radius:8px;padding:8px"><b>Extract one service</b><br>[ tasks | users ] ──queue──▶ [ notifications ]<br>notifications: own deploy, own DB<br>reason: different scaling + retries</div>
</div>`, caption: "TaskFlow's path: keep tasks and users together (they join constantly), extract notifications first because it's already asynchronous, has its own failure modes, and talks through the queue from lesson 3." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Microservices sharing one database (all the coupling, none of the independence).",
          "Splitting by technical layer (\"auth service\", \"DB service\") instead of business capability.",
          "Synchronous chains of HTTP calls: availability multiplies down (three 99.9% services in a chain ≈ 99.7%).",
          "No distributed tracing or correlation ids (ch14) before splitting.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know",
          q: "Should TaskFlow move to microservices?",
          short: "Not yet. One team, one product, and boundaries that are still changing: a modular monolith gives us transactions, simple deploys and easy refactoring. I'd enforce module boundaries now and extract a service when there's a concrete driver, like a separate team or a part with different scaling. Notifications would be my first candidate because it's already async behind a queue.",
          wrong: "\"Yes, microservices scale better.\" You can scale a stateless monolith out horizontally; microservices mainly scale teams.",
          followup: "How do you keep data consistent across services without distributed transactions?" },
        { type: "bughunt", html: "After the split, creating a task with an invalid assignee sometimes leaves a task with no notification and sometimes a notification for a task that doesn't exist. Why?",
          code: `// tasks-service
const task = await tasksDb.insert(dto);
await fetch("http://notifications/v1/events", { method: "POST", body: JSON.stringify({ type: "task.created", task }) });
return task;`,
          hint: "Two systems, two writes, no transaction.",
          answer: `A dual write over the network. If the POST fails after the insert, the task exists without a notification; if the insert is rolled back later (or the request is retried with a new id), notifications sees an event for a task that's gone. Fix: write an outbox row in the same transaction as the insert and let a relay deliver it (lesson 3), with an idempotent consumer.` },
        { type: "exercise", kind: "guided", title: "Find the boundaries", html: `<p>List TaskFlow's modules and, for each, what it reads from the others. Which pair would hurt most to split?</p>`,
          solution: `<p>tasks (reads users for owner/assignee), users/auth (nothing), notifications (reads tasks + users via events), share links (reads tasks). Splitting tasks from users hurts most: every list needs names and every permission check needs the user.</p>` },
        { type: "exercise", kind: "independent", title: "Availability math", html: `<p>A request goes through 4 services in sequence, each 99.9% available. What's the combined availability, and what are two ways to improve it?</p>`,
          solution: `<p>0.999^4 ≈ <b>99.6%</b> (about 35 hours of downtime a year vs 9). Improve by making calls asynchronous (queue instead of sync chain), caching/denormalising data so fewer calls are needed, timeouts + fallbacks, or merging services that always change together.</p>` },
        { type: "quiz", questions: [
          { q: "What do microservices primarily scale?", options: ["CPU", "Teams and independent deployments", "Database size", "Bundle size"], answer: 1, explain: "Horizontal scaling works for monoliths too; independent ownership is the main benefit." },
          { q: "What's a modular monolith?", options: ["A monolith with no folders", "One deployable with enforced internal module boundaries", "Microservices in one repo", "A monolith using modules from npm"], answer: 1, explain: "It keeps deploy simplicity while making later extraction possible." },
          { q: "Two services share one database. What's the main problem?", options: ["It's slower", "Schema changes couple them, so they can't deploy independently", "Postgres forbids it", "No problem"], answer: 1, explain: "A shared database is a hidden shared contract." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Microservices trade technical complexity for team independence.",
          "Start with a modular monolith; extract with a concrete reason.",
          "Each service owns its data; cross-service consistency is eventual.",
          "Prefer async messaging over long synchronous call chains.",
          "You need tracing and correlation ids before you split.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Argue both sides with concrete costs.",
          "Name TaskFlow's first extraction candidate and why.",
          "Compute availability of a synchronous call chain.",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Cluster (scaling one app across cores)", url: "https://nodejs.org/api/cluster.html" },
          { title: "PostgreSQL docs: Transactions", url: "https://www.postgresql.org/docs/current/tutorial-transactions.html" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 5
    {
      id: "nestjs-for-angular",
      title: "NestJS mapped to Angular",
      priority: "Should know",
      crash: false,
      minutes: 18,
      blocks: [
        { type: "predict", question: "This Nest app throws at startup: <code>Nest can't resolve dependencies of the TasksService (?)</code>. Why?",
          code: `@Module({
  controllers: [TasksController],
  providers: [TasksService],
})
export class TasksModule {}

@Injectable()
export class TasksService {
  constructor(private readonly repo: TasksRepository) {}
}`,
          options: ["<code>@Injectable()</code> is missing on the controller", "<code>TasksRepository</code> isn't registered as a provider in this module (or exported from an imported module)", "Nest doesn't support constructor injection", "The module must be called AppModule"], answer: 1,
          explain: `Exactly like Angular: a class can only be injected if some provider for its token is visible in the module's injector. Add <code>TasksRepository</code> to <code>providers</code>, or import a module that <code>exports</code> it. The <code>?</code> in the message marks the missing argument position.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Many Node job descriptions list NestJS, and Angular developers are hired partly because Nest feels familiar. Interviewers check that you understand what Nest adds on top of Express (structure, DI, a request pipeline) and that it's still Node underneath: same event loop, same blocking rules.</p>` },
        { type: "text", html: `<p><b>NestJS</b> is a framework that runs on top of an HTTP library (Express by default; Fastify via an adapter). Nest 11 moved its default Express adapter to Express 5, so the Express 5 routing rules you learned in ch06 apply. It uses TypeScript decorators and metadata to wire things up, so Nest projects are compiled with <code>tsc</code>/SWC rather than run with Node's type stripping (which only supports erasable syntax, ch04).</p>
          <table><thead><tr><th>Angular</th><th>NestJS</th><th>Express equivalent (TaskFlow)</th></tr></thead><tbody>
          <tr><td><code>@NgModule</code></td><td><code>@Module({ imports, controllers, providers, exports })</code></td><td>feature folder + <code>createApp()</code> wiring</td></tr>
          <tr><td><code>@Injectable()</code> service</td><td><code>@Injectable()</code> provider</td><td>factory <code>createTaskService(repo)</code></td></tr>
          <tr><td>Component</td><td><code>@Controller('tasks')</code> + <code>@Get()</code>, <code>@Post()</code></td><td>router + controller</td></tr>
          <tr><td>Route guard (<code>CanActivate</code>)</td><td>Guard (<code>CanActivate</code>)</td><td><code>requireAuth</code> middleware</td></tr>
          <tr><td>Pipe (transform in templates)</td><td>Pipe: validate/transform input (<code>ValidationPipe</code>, <code>ParseIntPipe</code>)</td><td>validation middleware (ch07)</td></tr>
          <tr><td>HTTP interceptor</td><td>Interceptor: wrap handler (logging, mapping, timeouts)</td><td>logger middleware</td></tr>
          <tr><td>ErrorHandler</td><td>Exception filter</td><td>Problem Details <code>errorHandler</code></td></tr>
          </tbody></table>
          <p><b>Request pipeline order:</b> middleware → guards → interceptors (before) → pipes → handler → interceptors (after) → exception filters on any throw. Providers are singletons by default; request scope exists but creates instances per request (slower), so use it sparingly.</p>` },
        { type: "callout", kind: "analogy", title: "Angular analogy", html: `<p>Modules, <code>@Injectable</code>, constructor injection, guards and interceptors will feel like home. <b>Where it breaks:</b> Nest pipes validate <i>input</i> (they're not template formatters), there's no change detection or component tree, providers are shared by every concurrent request (so never store per-request data on a singleton field), and a CPU-heavy method still blocks the whole server: DI doesn't add threads.</p>` },
        { type: "stepper", title: "A POST /tasks through Nest's pipeline",
          steps: [
            { label: "Middleware", html: "Request id, raw logging (same as Express middleware).", lanes: { Request: ["POST /tasks"] } },
            { label: "Guard", html: "<code>JwtAuthGuard.canActivate()</code> verifies the token; false → 403, or throws 401.", lanes: { Request: ["user attached"] } },
            { label: "Interceptor (before)", html: "Starts a timer / adds a timeout.", lanes: { Request: ["timer started"] } },
            { label: "Pipe", html: "<code>ValidationPipe</code> turns the body into a <code>CreateTaskDto</code> and rejects bad input with 400.", lanes: { Request: ["dto validated"] } },
            { label: "Handler", html: "<code>TasksController.create(dto, user)</code> → <code>TasksService.create()</code>.", lanes: { Request: ["task created"] } },
            { label: "Interceptor (after) / filter", html: "Maps the result or logs duration; any thrown <code>HttpException</code> goes to the exception filter.", lanes: { Response: ["201 JSON"] } },
          ] },
        { type: "code", lang: "js", label: "TaskFlow tasks in NestJS (reference TypeScript, not run: needs @nestjs packages)", code: `@Injectable()
export class TasksService {
  constructor(private readonly repo: TasksRepository) {}
  list(user: User, status?: string) { return this.repo.list({ ownerId: user.id, status }); }
  create(user: User, dto: CreateTaskDto) { return this.repo.create({ ...dto, ownerId: user.id }); }
}

@Controller("v1/tasks")
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService) {}
  @Get() list(@CurrentUser() user: User, @Query("status") status?: string) { return this.tasks.list(user, status); }
  @Post() create(@CurrentUser() user: User, @Body() dto: CreateTaskDto) { return this.tasks.create(user, dto); }
}

@Module({ controllers: [TasksController], providers: [TasksService, TasksRepository] })
export class TasksModule {}`, note: `Same layers as ch07 (controller → service → repository) and same rule from ch10 (owner comes from the token, never the body). <code>@CurrentUser()</code> is a small custom param decorator you'd write; <code>ValidationPipe</code> with class-validator decorators on <code>CreateTaskDto</code> replaces our hand-written validation.` },
        { type: "code", lang: "node", label: "di.mjs: what Nest's injector does, in plain JS", code: `class Container {
  #providers = new Map(); #instances = new Map();
  register(token, { useClass, useValue, deps = [] }) { this.#providers.set(token, { useClass, useValue, deps }); }
  get(token, path = []) {
    if (this.#instances.has(token)) return this.#instances.get(token);
    if (path.includes(token)) throw new Error("Circular dependency: " + [...path, token].join(" -> "));
    const p = this.#providers.get(token);
    if (!p) throw new Error(\`No provider for \${token} (resolving \${path.join(" -> ") || "root"})\`);
    const instance = p.useValue ?? new p.useClass(...p.deps.map((d) => this.get(d, [...path, token])));
    this.#instances.set(token, instance);          // default scope = singleton
    return instance;
  }
}
class TasksRepository { list() { return [{ id: 1, title: "Ship ch16" }]; } }
class TasksService { constructor(repo, config) { this.repo = repo; this.config = config; }
  list() { return this.repo.list().slice(0, this.config.pageSize); } }
class TasksController { constructor(service) { this.service = service; } getAll() { return { data: this.service.list() }; } }

const c = new Container();
c.register("CONFIG", { useValue: { pageSize: 20 } });
c.register("TasksRepository", { useClass: TasksRepository });
c.register("TasksService", { useClass: TasksService, deps: ["TasksRepository", "CONFIG"] });
c.register("TasksController", { useClass: TasksController, deps: ["TasksService"] });
console.log(JSON.stringify(c.get("TasksController").getAll()));
console.log("same service instance:", c.get("TasksService") === c.get("TasksController").service);
const c2 = new Container();
c2.register("TasksService", { useClass: TasksService, deps: ["TasksRepository", "CONFIG"] });
try { c2.get("TasksService"); } catch (e) { console.log(e.message); }`,
          output: `{"data":[{"id":1,"title":"Ship ch16"}]}
same service instance: true
No provider for TasksRepository (resolving TasksService)`,
          note: `Walkthrough: providers map a <b>token</b> to a recipe (<code>useClass</code>/<code>useValue</code>, as in Angular and Nest). Resolving a class first resolves its dependencies, recursively, then caches the instance (singleton scope). The last line is the predict's error in miniature. Nest reads <code>deps</code> from TypeScript's emitted constructor metadata instead of a list you write, which is why it needs decorators and a compiler.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Storing per-request data (current user) on a singleton service field: concurrent requests overwrite each other.",
          "Forgetting to <code>exports</code> a provider that another module imports.",
          "Thinking Nest makes CPU work non-blocking; it's the same event loop.",
          "Circular module imports patched with <code>forwardRef</code> instead of fixing the boundary.",
          "Request-scoped providers everywhere, multiplying object creation per request.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know",
          q: "Express or NestJS for a new TaskFlow-style API? What does Nest give you?",
          short: "Nest gives an opinionated structure: modules, DI, guards, pipes, interceptors and filters, plus first-party integrations, which helps bigger teams and is familiar to Angular developers. Express gives less magic and fewer dependencies; with discipline (feature folders, factories, one error handler, like TaskFlow) you get similar structure. Both run on the same Node event loop. I'd pick Nest for a large team or an Angular-heavy org, Express for a small focused service.",
          wrong: "\"Nest is faster than Express.\" It runs on Express (or Fastify) and adds a layer; performance depends on your code and the adapter.",
          followup: "In what order do guards, pipes and interceptors run?" },
        { type: "bughunt", html: "Under load, users occasionally see each other's tasks in a Nest app. Find the bug.",
          code: `@Injectable()
export class TasksService {
  private currentUser: User;
  setUser(u: User) { this.currentUser = u; }
  async list() {
    const team = await this.teams.forUser(this.currentUser.id);
    return this.repo.list({ ownerId: this.currentUser.id, teamId: team.id });
  }
}
// controller: this.tasks.setUser(req.user); return this.tasks.list();`,
          hint: "How many instances of TasksService exist?",
          answer: `The service is a singleton shared by every request. Request A sets the user and awaits <code>forUser</code>; while it waits, request B calls <code>setUser</code>. When A resumes, the second <code>this.currentUser.id</code> is B's id, so A gets B's tasks. Pass the user as a parameter (<code>list(user)</code>), the same rule TaskFlow follows (service methods take <code>user</code> first, D21).` },
        { type: "exercise", kind: "guided", title: "Map TaskFlow to Nest", html: `<p>For each TaskFlow piece, name the Nest building block: <code>requireAuth</code>, <code>validateTask</code>, <code>errorHandler</code>, request logger, <code>createApp({ taskRepo })</code>.</p>`,
          solution: `<p>requireAuth → Guard · validateTask → Pipe (ValidationPipe + DTO) · errorHandler → Exception filter · logger → Interceptor (or middleware) · createApp composition root → root <code>AppModule</code> with providers (and <code>useValue</code>/<code>useClass</code> overrides in tests).</p>` },
        { type: "exercise", kind: "independent", title: "Detect circular dependencies", html: `<p>In <code>di.mjs</code>, register A depending on B and B depending on A. What does <code>get("A")</code> print, and what's the design fix (not the <code>forwardRef</code> workaround)?</p>`,
          solution: `<p><code>Circular dependency: A -> B -> A</code>. Fix: extract the shared logic both need into a third provider C, or invert one dependency with an event, so the graph is acyclic.</p>` },
        { type: "quiz", questions: [
          { q: "What is a Nest Pipe used for?", options: ["Formatting dates in templates", "Validating/transforming handler input", "Streaming files", "Logging"], answer: 1, explain: "Unlike Angular pipes, Nest pipes run before the handler on arguments." },
          { q: "Default provider scope in Nest?", options: ["Per request", "Singleton", "Transient", "Per module import"], answer: 1, explain: "One instance shared app-wide, hence no per-request state on fields." },
          { q: "Which runs first for a request?", options: ["Pipe", "Interceptor", "Guard", "Exception filter"], answer: 2, explain: "Middleware → guards → interceptors → pipes → handler." },
          { q: "Does NestJS make CPU-heavy handlers non-blocking?", options: ["Yes, via DI", "Yes, via decorators", "No, it's the same Node event loop; use worker threads or a job queue", "Only with Fastify"], answer: 2, explain: "Frameworks don't change Node's threading model." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Nest = Angular-style modules + DI + pipeline on top of Express/Fastify.",
          "Guards ≈ auth middleware, pipes ≈ validation, interceptors ≈ wrappers, filters ≈ error handler.",
          "Providers are singletons: pass per-request data as arguments.",
          "DI resolves a token graph; missing exports and cycles are the classic errors.",
          "Still one event loop: blocking rules from ch02 apply unchanged.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Translate an Express feature folder into a Nest module.",
          "State the Nest request pipeline order.",
          "Explain and debug \"can't resolve dependencies\".",
        ] },
        { type: "refs", links: [
          { title: "NestJS docs: Providers", url: "https://docs.nestjs.com/providers" },
          { title: "NestJS docs: Request lifecycle", url: "https://docs.nestjs.com/faq/request-lifecycle" },
          { title: "NestJS docs: Migration guide (v11, Express 5)", url: "https://docs.nestjs.com/v11/migration-guide" },
          { title: "NestJS docs: Injection scopes", url: "https://docs.nestjs.com/fundamentals/injection-scopes" },
        ] },
      ],
    },
  ],

  flashcards: [
    { q: "Six steps of a design answer?", a: "Clarify requirements → estimate → API/data model → high-level design → deep dive on the bottleneck → wrap up with failures and monitoring." },
    { q: "Functional vs non-functional requirement?", a: "Functional = what it does (create link). Non-functional = how well (p99 latency, availability, durability)." },
    { q: "100 M/month in requests per second?", a: "≈ 40/s (a month ≈ 2.6 M seconds)." },
    { q: "Why stateless app servers?", a: "Any instance can serve any request, so you can scale out and lose instances safely. State goes to the DB/Redis." },
    { q: "Counter + base62 vs random codes?", a: "Counter: never collides, guessable. Random + UNIQUE + retry: not guessable, rare collisions handled." },
    { q: "301 vs 302 for short links?", a: "301 is cached by browsers/CDNs (less load, no click counts, can't change). 302 hits you every time (analytics, expiry)." },
    { q: "Outbox pattern?", a: "Insert the event in the same transaction as the data change; a relay publishes it. Fixes the dual-write gap." },
    { q: "Delivery guarantee you can actually rely on?", a: "At-least-once with idempotent consumers (dedupe by event id). Not end-to-end exactly-once." },
    { q: "Dead-letter queue?", a: "Where a message goes after N failed attempts, for inspection and replay, instead of retrying forever." },
    { q: "Chat across instances?", a: "Persist message → publish to broker (Redis pub/sub) → each instance pushes to its local sockets; clients resync by last id." },
    { q: "What do microservices mainly scale?", a: "Teams and independent deploys. A stateless monolith already scales horizontally." },
    { q: "Nest request pipeline order?", a: "Middleware → guards → interceptors (before) → pipes → handler → interceptors (after); exception filters on throw." },
    { q: "Nest 'can't resolve dependencies of X (?)'?", a: "The token at ? has no provider visible in X's module: add it to providers or import a module that exports it." },
  ],

  boss: [
    { level: "Beginner", priority: "Must know",
      q: "Why ask questions before drawing in a system-design interview?",
      short: "Because scale and requirements decide the design. A link shortener for an intranet and for a social network differ by six orders of magnitude. Clarifying functional and non-functional requirements and doing rough numbers lets me justify every component instead of guessing.",
      followup: "Which numbers do you always estimate?" },
    { level: "Beginner", priority: "Should know",
      q: "What's the difference between scaling up and scaling out?",
      short: "Scaling up means a bigger machine; simple, but there's a ceiling and it's one failure point. Scaling out means more instances behind a load balancer, which needs stateless servers and shared state in a database or Redis. Node apps usually scale out, and use cluster or multiple containers to use all cores.",
      followup: "What state in TaskFlow was per-process and had to move?" },
    { level: "Intermediate", priority: "Must know",
      q: "Design the read path for a URL shortener handling 40,000 redirects per second at peak.",
      short: "Stateless Node instances behind a load balancer, Redis cache-aside for code → url with a TTL, Postgres as source of truth, CDN/edge caching for the hottest links if 301 is acceptable, analytics published to a queue off the hot path. If Redis fails, fall back to the DB with timeouts. Monitor p99 latency and cache hit rate.",
      wrong: "\"Query Postgres for every redirect and add more DB replicas.\" Works for a while but ignores the 100:1 read ratio that makes caching the obvious lever.",
      followup: "How do you invalidate when a link is deleted?" },
    { level: "Intermediate", priority: "Must know",
      q: "Why shouldn't the API call the email provider inside the request handler?",
      short: "It puts a slow, flaky third party on the user's critical path and couples our availability to theirs; and if the email fails after the DB write, the client can't tell what happened and a retry may duplicate work. Instead: outbox row in the same transaction, a worker sends with retries and backoff, idempotent by event id, DLQ after N attempts.",
      followup: "How would you test that a notification is sent exactly once to the user?" },
    { level: "Senior", priority: "Must know",
      q: "Your team proposes splitting TaskFlow into microservices. How do you respond?",
      short: "I'd ask what problem it solves. With one team and changing boundaries, a modular monolith keeps transactions, simple deploys and refactoring. I'd enforce module boundaries, add tracing, and extract a service only with a concrete driver: independent team, different scaling, or different runtime. Notifications is the natural first extraction since it's already async. Each service owns its data and integrates through events with an outbox.",
      wrong: "\"Microservices are best practice for scalability.\"",
      followup: "What's a saga and when would you need one?" },
    { level: "Senior", priority: "Should know",
      q: "Design real-time chat for 1 million concurrent connections.",
      short: "WebSocket gateway instances that only hold connections, behind a load balancer; messages go through an API that persists them with a per-conversation ordered id, then publishes to a broker partitioned by conversation; gateways subscribe and push to local sockets. Presence and typing are ephemeral pub/sub. Clients resync from the DB by last id after reconnect. Watch connection counts, memory per socket, broker lag; use jittered reconnects to avoid a thundering herd when a gateway dies.",
      followup: "How do you handle a 100,000-member channel?" },
    { level: "Intermediate", priority: "Should know",
      q: "Angular developer here: how does NestJS map to what I know, and where does the analogy fail?",
      short: "Modules, @Injectable providers and constructor DI, guards and interceptors are nearly identical. Controllers replace components. Pipes differ: they validate input before the handler. Exception filters are the error handler. The analogy fails because providers are singletons shared by concurrent requests, so no per-request state on fields, and it's still one Node event loop, so CPU work blocks everyone.",
      followup: "When would you use a request-scoped provider?" },
  ],
});
