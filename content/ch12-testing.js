// Chapter 12 — Testing & Debugging
COURSE.register({
  id: "ch12",
  title: "Testing & Debugging",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-112</p>
    <p>Last week's security fixes went out with zero automated tests, and on Friday a "small refactor" brought back the BOLA bug: Bob could delete Alice's tasks again for two hours. From now on nothing merges without tests. I want: (1) <code>npm test</code> in <code>project/api</code> using Node's built-in runner (no Jest, we keep dependencies at one); (2) unit tests for the token code and the task rules, integration tests over real HTTP for auth, validation, BOLA and paging; (3) the retry helper for webhooks tested <b>without</b> waiting real seconds; (4) find out why CI says "all green" on a test that should fail; (5) the support team keeps sending me "Report export failed" with no idea why. Make errors debuggable.</p>`,
  intro: `<p>Interviewers ask about testing to find out whether you can ship changes without fear. They probe three things: <b>which kind of test</b> you'd write for a given risk, <b>how</b> you test an Express app (and what you mock), and whether you know the async traps that make tests lie. This chapter adds a real test suite to <code>project/api</code> with <code>node:test</code> (built into Node, stable since Node 20), shows Supertest as the common alternative, covers mocks, fakes and fake timers, and ends with debugging: the inspector, stack traces and <code>error.cause</code>. Every Node example ran on Node 22.23.4 with Express 5.3.0; output is pasted as printed (timings replaced with <code>…</code>).</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "test-types",
      title: "Unit vs integration vs end-to-end: which test for which risk",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "Friday's bug: a refactor moved the ownership check, so Bob could delete Alice's task. Which test would have caught it most reliably and cheaply?",
          code: `A) A unit test of parseUpdateTask() in validation.js
B) An integration test: register Alice and Bob, Alice creates a task,
   Bob sends DELETE /v1/tasks/:id over HTTP, expect 404
C) A browser end-to-end test clicking through the React app as two users
D) A snapshot test of the JSON response for GET /v1/tasks`,
          options: ["A) Unit test of validation", "B) HTTP integration test with two users", "C) Browser end-to-end test", "D) Snapshot test"], answer: 1,
          explain: `<b>B.</b> The bug lived in how layers were wired (router → controller → service), so a test that goes through the real wiring catches it no matter where the check moves to. A validation unit test never touches ownership. A browser test would also catch it, but it's slower, flakier and needs the React app running. A snapshot only records whatever the API returned, including a wrong 204.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"How do you test a Node API?" is in almost every backend loop. A senior answer isn't "we have 90% coverage". It's "I put each risk at the cheapest level that can really catch it", and you can name what each level misses.</p>` },
        { type: "text", html: `<p>Three words you'll hear all the time:</p>
          <ul>
            <li><b>Unit test</b>: tests one small piece (a function, a service) in isolation, in memory. No network, no real database. Milliseconds each. Example: <code>verifyToken()</code> rejects an expired token.</li>
            <li><b>Integration test</b>: tests several real pieces working together. For an API that usually means the real Express app with its middleware, validation and service, called over HTTP, with an in-memory or throwaway test database. Tens of milliseconds each.</li>
            <li><b>End-to-end (e2e) test</b>: tests the whole system the way a user does: browser, React app, API, real database. Seconds each, and the most likely to fail for reasons unrelated to your change (timing, network).</li>
          </ul>
          <p>The <b>test pyramid</b> says: many unit tests, fewer integration tests, a handful of e2e tests. For HTTP APIs many teams lean on integration tests more (sometimes called the "testing trophy"), because the bugs that hurt are in the wiring: middleware order, auth, status codes, validation. Both ideas agree on the important part: <b>pick the cheapest test that can actually see the bug</b>.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You already know this from React/Angular: a Jest test of a pure <code>formatDate()</code> helper is a unit test; React Testing Library rendering a form with a mocked API is an integration test; Cypress or Playwright clicking through the deployed app is e2e. <b>Where it breaks:</b> on the backend the "rendered component" is an HTTP response, and you can test it for real (start the app on a random port) without a browser, so backend integration tests are much cheaper than frontend ones.</p>` },
        { type: "diagram", html: `<table class="tbl"><thead><tr><th>Level</th><th>What's real</th><th>What's faked</th><th>Speed</th><th>Catches</th><th>Misses</th></tr></thead><tbody>
          <tr><td><b>Unit</b></td><td>One function/service</td><td>Repo (fake), clock, network</td><td>~1 ms</td><td>Business rules, edge cases, parsing</td><td>Wiring, middleware order, SQL</td></tr>
          <tr><td><b>Integration</b></td><td>Express app, middleware, service, repo (Map or SQLite <code>:memory:</code>)</td><td>External APIs (email, payments)</td><td>~10–50 ms</td><td>Auth, status codes, validation, BOLA, error shape</td><td>Real Postgres quirks, browser, deploy config</td></tr>
          <tr><td><b>E2E</b></td><td>Everything</td><td>Little or nothing</td><td>seconds</td><td>"Does the product work?" on a few key journeys</td><td>Edge cases (too slow to cover them all)</td></tr>
        </tbody></table>`, caption: "Each level trades speed for realism. TaskFlow puts rules in unit tests, every HTTP contract and authorization rule in integration tests, and leaves e2e to the React chapter." },
        { type: "stepper", title: "Where does each TaskFlow risk get tested?", note: "Step through the risks from Priya's ticket. Each lands at the cheapest level that can really catch it.",
          steps: [
            { label: "Expired JWT", html: "Pure function with time as a parameter (<code>now</code>). A unit test can set any time instantly.", lanes: { unit: ["verifyToken expired"], integration: [], e2e: [] } },
            { label: "Done task can't be renamed", html: "A business rule in the service. A unit test with the in-memory repo covers it in 1 ms.", lanes: { unit: ["verifyToken expired", "done → 409 rule"], integration: [], e2e: [] } },
            { label: "Missing token → 401", html: "Depends on <code>requireAuth</code> being mounted on the router: wiring. Integration test over HTTP.", lanes: { unit: ["verifyToken expired", "done → 409 rule"], integration: ["401 without token"], e2e: [] } },
            { label: "Bob deletes Alice's task", html: "Friday's bug. Router + controller + service must line up. Integration test with two real users.", lanes: { unit: ["verifyToken expired", "done → 409 rule"], integration: ["401 without token", "BOLA → 404"], e2e: [] } },
            { label: "Invalid body → 422 Problem Details", html: "Validation + error handler + content type. Integration.", lanes: { unit: ["verifyToken expired", "done → 409 rule"], integration: ["401 without token", "BOLA → 404", "422 shape"], e2e: [] } },
            { label: "User can log in and see tasks in the UI", html: "One happy-path journey across React + API. E2E, run before deploy, not on every save.", lanes: { unit: ["verifyToken expired", "done → 409 rule"], integration: ["401 without token", "BOLA → 404", "422 shape"], e2e: ["login → list"] } },
          ] },
        { type: "code", lang: "node", label: "project/api/test/service.test.js (excerpt): a unit test", code: `import { test } from "node:test";
import assert from "node:assert/strict";
import { createTaskService } from "../src/tasks/service.js";
import { createInMemoryTaskRepo } from "../src/tasks/repository.js";
import { NotFoundError } from "../src/errors.js";

const alice = { id: 1, role: "member" };
const bob = { id: 2, role: "member" };

test("another member's task is NotFound (404), not Forbidden", async () => {
  const service = createTaskService(createInMemoryTaskRepo());
  const task = await service.create(alice, { title: "Private", status: "todo" });
  await assert.rejects(service.get(bob, task.id), NotFoundError);
});`,
          output: `✔ another member's task is NotFound (404), not Forbidden (…ms)`,
          note: `This tests the rule, not the wiring. It passed on Friday too, because the service still had the check: the refactor had made the controller call the repository directly. Only the HTTP test in lesson 2 fails for that.` },
        { type: "text", html: `<p><b>Real world:</b> the layers from chapter 7 are what make this cheap. The service takes a repo as a parameter, so a unit test passes an in-memory repo; <code>createApp({ config, taskRepo, userRepo })</code> takes its dependencies, so an integration test builds a fresh app per test file. Code that creates its own database connection inside a route handler is hard to test at any level below e2e.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Unit-testing every function with everything mocked, and having no test that sends a real HTTP request through the middleware. The suite is green and the 401 is missing.",
          "Writing most checks as e2e browser tests: slow, flaky, and nobody runs them locally.",
          "Treating coverage % as the goal. 100% line coverage with no assertion on status codes catches nothing.",
          "Testing implementation details (\"repo.list was called\") instead of behaviour (\"Bob gets 404\"), so every refactor breaks tests that found no bug.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How do you decide between unit, integration and end-to-end tests for a Node API?",
          short: `<p>By risk and cost. Pure logic like parsing, token checks and business rules gets unit tests because they're fast and cover edge cases. Anything that depends on wiring, like auth middleware, status codes, validation and authorization, gets integration tests that start the real Express app and send HTTP requests, with an in-memory or throwaway database. E2E covers only a few critical journeys, because it's slow and flaky. For APIs I put most weight on integration tests, since that's where the expensive bugs live.</p>`,
          wrong: `<p>"Unit tests for everything with mocks, aim for 100% coverage." Mocked unit tests can't see a router that forgot <code>requireAuth</code>.</p>`,
          followup: `<p>What would you do with a test that fails one run in twenty? (Find the cause: shared state, real time, test order, ports. Quarantine it with a ticket rather than retrying it until green.)</p>` },
        { type: "exercise", kind: "guided", title: "Sort the tests", html: `<p>For each, pick unit, integration or e2e: (a) <code>parseListQuery</code> rejects <code>limit=0</code>; (b) <code>POST /v1/tasks</code> returns <code>Location</code>; (c) CORS preflight from <code>http://localhost:5173</code> gets 204 with the right headers; (d) a new user signs up in the React app and sees an empty task list; (e) cursor decoding rejects garbage.</p>`,
          solution: `<p>(a) unit (pure function). (b) integration (controller + Express response). (c) integration: CORS is middleware, testable over HTTP with an <code>Origin</code> header, no browser needed. (d) e2e (the only one that needs the UI). (e) unit through the service, or integration via <code>?cursor=abc</code> → 422; either is fine.</p>` },
        { type: "exercise", kind: "independent", title: "Write the test plan for TF-112", html: `<p>List 8 tests for <code>project/api</code> that would give you the most confidence for the least time. For each, name the level and the bug it guards against. Then compare with <code>project/api/test/</code>.</p>`,
          solution: `<p>A good list: unit: token valid/expired/tampered/alg none; service owner from user; service done-rename 409; list asks for limit+1. Integration: 401 without token; 201 + Location + ownerId ignored; 422 lists fields; BOLA on GET/PATCH/DELETE → 404; cursor paging walks every task once. That is exactly the 14 tests in the project, which run in about 2 seconds (most of it is scrypt hashing on register).</p>` },
        { type: "quiz", questions: [
          { q: "Which test catches a router that forgot to mount <code>requireAuth</code>?", options: ["A unit test of verifyToken", "An integration test calling the route without a token", "A unit test of the service with a mocked repo", "A lint rule"], answer: 1, explain: "Only a request that goes through the real router can notice the middleware is missing." },
          { q: "What's the main cost of e2e tests?", options: ["They can't find bugs", "They're slow and flaky, so you keep few of them", "They need TypeScript", "They don't work with Express 5"], answer: 1, explain: "They're realistic, which is good, but slow and sensitive to timing, so cover a few critical journeys." },
          { q: "Why can TaskFlow's service be unit-tested without a database?", options: ["It uses a global db variable", "The repo is passed in, so a test passes the in-memory repo", "node:test mocks SQLite automatically", "Services never touch data"], answer: 1, explain: "Dependency injection through a factory parameter is the seam that makes tests cheap." },
          { q: "100% line coverage means…", options: ["No bugs", "Every line ran during tests, not that the results were checked", "All branches are tested", "Integration tests aren't needed"], answer: 1, explain: "Coverage measures execution, not verification. A test without assertions still \"covers\" lines." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Unit = one piece in memory; integration = real pieces together (for APIs: the real app over HTTP); e2e = the whole system like a user.",
          "Put each risk at the cheapest level that can really catch it.",
          "For APIs, authorization, status codes and validation belong in integration tests.",
          "Dependency injection (repos, config, clock passed in) is what makes testing cheap.",
          "Coverage shows what ran, not what was checked.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Classify a test as unit, integration or e2e and say what it can't catch.",
          "Explain why the BOLA bug needs an HTTP-level test.",
          "Sketch a test plan for a CRUD API in under 2 minutes.",
        ] },
        { type: "refs", links: [
          { title: "Node.js: Test runner (node:test)", url: "https://nodejs.org/api/test.html" },
          { title: "Node.js: Assert (node:assert)", url: "https://nodejs.org/api/assert.html" },
          { title: "OWASP Web Security Testing Guide", url: "https://owasp.org/www-project-web-security-testing-guide/" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 2
    {
      id: "node-test-http",
      title: "node:test and HTTP integration tests (fetch or Supertest)",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "<code>project/api/package.json</code> had <code>\"test\": \"node --test\"</code>, and the <code>test/</code> folder holds <code>helpers.js</code> plus three <code>*.test.js</code> files. What did the first run show?",
          code: `test/
  helpers.js          ← exports startApp(), no tests inside
  service.test.js
  tasks.api.test.js
  token.test.js`,
          options: ["Only the three .test.js files ran", "helpers.js also showed up as a passing \"test\"", "Nothing ran: you must list files explicitly", "An error: helpers.js has no tests"], answer: 1,
          explain: `With no arguments, <code>node --test</code> runs every <code>.js/.cjs/.mjs</code> file under any <code>test/</code> folder, plus files named like <code>*.test.js</code> or <code>*-test.js</code>. So <code>helpers.js</code> ran as its own test file and reported <code>✔ test\\helpers.js</code>. Harmless here, but a helper with side effects (opening a DB) would run too. The fix: pass a glob, <code>node --test "test/**/*.test.js"</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Interviewers often ask you to <i>write</i> a test for an endpoint, live. You need the shape in your fingers: start the app without a fixed port, send a request, assert status, headers and body, clean up. Jest + Supertest is the most common stack in job ads; Node's built-in <code>node:test</code> needs no dependencies and is what TaskFlow uses. Knowing both is the safe answer.</p>` },
        { type: "text", html: `<p><b><code>node:test</code></b> is Node's built-in test runner. You import <code>test</code> (or <code>describe</code>/<code>it</code>) from <code>"node:test"</code> and assertions from <code>"node:assert/strict"</code>. Run it with <code>node --test</code>. A test fails if its function throws or if the promise it returns rejects. No config file, no transpiler.</p>
          <p>Lifecycle hooks work like Jest's: <code>before</code>/<code>after</code> run once per suite, <code>beforeEach</code>/<code>afterEach</code> around every test. Each test gets a context <code>t</code> with <code>t.mock</code> (lesson 3) and <code>t.skip()</code>/<code>t.todo()</code>.</p>
          <p>For HTTP tests the key trick is <b>port 0</b>: <code>app.listen(0)</code> asks the OS for any free port, so test files can run in parallel (node:test runs each file in its own process by default) without fighting over 3000. That only works because chapter 6 split <code>createApp()</code> (builds the app) from <code>server.js</code> (listens on the configured port).</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p><code>node:test</code> ↔ Jest/Vitest (<code>describe</code>, <code>test</code>, <code>beforeEach</code>, <code>mock</code>). Supertest ↔ React Testing Library: it drives your app the way a real client does and you assert on what comes out. <b>Where it breaks:</b> there's no <code>expect(x).toBe(y)</code> chain in <code>node:assert</code>; you write <code>assert.equal(x, y)</code> and <code>assert.deepEqual</code>. Also, no automatic module mocking like <code>jest.mock()</code>: you pass fakes in, which is why TaskFlow uses factories.</p>` },
        { type: "code", lang: "node", label: "project/api/test/helpers.js", code: `// Test helpers: start the real app on a random port (listen(0)) and talk to it with built-in fetch.
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";

export async function startApp(env = {}, deps = {}) {
  const config = loadConfig({ NODE_ENV: "test", ...env });
  const server = createApp({ config, ...deps }).listen(0); // 0 = any free port
  await new Promise((resolve) => server.once("listening", resolve));
  const base = \`http://localhost:\${server.address().port}\`;

  async function call(method, path, { body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = \`Bearer \${token}\`;
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  }
  async function register(name) {
    const r = await call("POST", "/v1/auth/register", { body: { email: \`\${name}@taskflow.test\`, password: "correct horse battery" } });
    return r.body.accessToken;
  }
  const close = () => new Promise((resolve) => server.close(resolve));
  return { call, register, close };
}`, note: `Every test file gets a fresh app with fresh in-memory repos: no shared state between files. The default repos come from <code>createApp</code>'s parameters (chapter 7).` },
        { type: "code", lang: "node", label: "project/api/test/tasks.api.test.js (excerpt)", code: `import { describe, test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

describe("/v1/tasks", () => {
  let api, alice, bob;
  before(async () => {
    mock.method(console, "log", () => {}); // silence the request logger
    api = await startApp();
    [alice, bob] = await Promise.all([api.register("alice"), api.register("bob")]);
  });
  after(() => api.close());

  test("401 Problem Details without a token", async () => {
    const r = await api.call("GET", "/v1/tasks");
    assert.equal(r.status, 401);
    assert.equal(r.headers.get("content-type"), "application/problem+json; charset=utf-8");
    assert.equal(r.headers.get("www-authenticate"), "Bearer");
  });

  test("BOLA: Bob can't read, change or delete Alice's task", async () => {
    const { body: task } = await api.call("POST", "/v1/tasks", { token: alice, body: { title: "Alice only" } });
    for (const [method, body] of [["GET"], ["PATCH", { status: "done" }], ["DELETE"]]) {
      const r = await api.call(method, \`/v1/tasks/\${task.id}\`, { token: bob, body });
      assert.equal(r.status, 404, \`\${method} should be 404\`);
    }
    // and Alice's task is untouched
    assert.equal((await api.call("GET", \`/v1/tasks/\${task.id}\`, { token: alice })).body.status, "todo");
  });
  // … 201 + Location, 422 fields, cursor paging: see the file
});`, note: `The last assertion matters: a buggy PATCH that changed the task <i>and then</i> returned 404 would pass the loop alone.` },
        { type: "code", lang: "bash", label: "Run it (project/api)", code: `npm test
# or with the human-readable reporter:
node --test --test-reporter=spec "test/**/*.test.js"`,
          output: `✔ owner comes from the user, never from the DTO (…ms)
✔ another member's task is NotFound (404), not Forbidden (…ms)
✔ a done task can't be renamed without reopening it (…ms)
✔ list asks the repo for limit + 1 rows to detect the next page (…ms)
▶ /v1/tasks
  ✔ 401 Problem Details without a token (…ms)
  ✔ create returns 201, Location, and ignores ownerId in the body (…ms)
  ✔ 422 lists every invalid field (…ms)
  ✔ BOLA: Bob can't read, change or delete Alice's task (…ms)
  ✔ cursor pagination walks every task exactly once (…ms)
✔ /v1/tasks (…ms)
✔ a fresh token verifies and returns its claims (…ms)
✔ an expired token is rejected (…ms)
✔ a tampered payload or a wrong secret is rejected (…ms)
✔ alg "none" is rejected (…ms)
ℹ tests 14
ℹ suites 1
ℹ pass 14
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1605.9074`, note: `In a terminal the spec reporter is the default; in CI (no TTY) <code>node --test</code> prints TAP instead. Add <code>--experimental-test-coverage</code> on Node 22 for a coverage table (TaskFlow: 94% lines).` },
        { type: "stepper", title: "One integration test, step by step", note: "What really happens when the BOLA test runs.",
          steps: [
            { label: "before()", html: "<code>startApp()</code> builds a fresh app with in-memory repos and listens on port 0; the OS picks, say, 53127.", lanes: { test: ["startApp()"], app: ["listen(0) → :53127"], data: ["empty Maps"] } },
            { label: "Register users", html: "Two real <code>POST /v1/auth/register</code> calls: scrypt hashing, JWT signing. The test gets real tokens, no fake auth.", lanes: { test: ["alice, bob tokens"], app: ["auth router"], data: ["users: 1, 2"] } },
            { label: "Alice creates", html: "<code>POST /v1/tasks</code> with Alice's token → 201, task id 1, owner 1.", lanes: { test: ["task.id = 1"], app: ["requireAuth → controller → service"], data: ["task 1 (owner 1)"] } },
            { label: "Bob attacks", html: "GET, PATCH, DELETE <code>/v1/tasks/1</code> with Bob's token. The service's <code>canSee</code> fails → <code>NotFoundError</code> → Problem Details 404.", lanes: { test: ["404 ×3 ✓"], app: ["service: not owner → 404"], data: ["task 1 unchanged"] } },
            { label: "Verify state", html: "Alice reads task 1: still <code>todo</code>. Proves Bob's PATCH didn't half-apply.", lanes: { test: ["status todo ✓"], app: ["GET as Alice"], data: ["task 1 (todo)"] } },
            { label: "after()", html: "<code>server.close()</code>. Without it the open server keeps the process alive and the runner waits.", lanes: { test: ["close()"], app: ["closed"], data: ["gone with the process"] } },
          ] },
        { type: "code", lang: "js", label: "Same test with Jest + Supertest (reference, not run: needs supertest and jest)", code: `import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp(); // Supertest binds an ephemeral port itself; no listen() needed

test("401 without a token", async () => {
  await request(app)
    .get("/v1/tasks")
    .expect("Content-Type", /problem\\+json/)
    .expect(401);
});

test("Bob can't delete Alice's task", async () => {
  const reg = (email) => request(app).post("/v1/auth/register")
    .send({ email, password: "correct horse battery" }).then((r) => r.body.accessToken);
  const [alice, bob] = await Promise.all([reg("alice@taskflow.test"), reg("bob@taskflow.test")]);
  const { body: task } = await request(app).post("/v1/tasks").set("Authorization", \`Bearer \${alice}\`).send({ title: "x" });
  await request(app).delete(\`/v1/tasks/\${task.id}\`).set("Authorization", \`Bearer \${bob}\`).expect(404);
});`, note: `Same idea, nicer chaining. Supertest also works with <code>node:test</code>. TaskFlow uses fetch to stay at one dependency.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Calling <code>app.listen(3000)</code> in <code>app.js</code>: tests can't import the app without starting a server on a fixed port, and parallel test files collide (<code>EADDRINUSE</code>).",
          "Forgetting <code>server.close()</code> (or a DB pool's <code>end()</code>): the test process hangs after all tests pass.",
          "Sharing one database between test files and relying on ids like 1 and 2: works alone, fails in parallel or in a different order.",
          "Asserting only the status code. Check the body and important headers (<code>Content-Type</code>, <code>Location</code>, <code>WWW-Authenticate</code>) too.",
          "Faking authentication with a middleware that sets <code>req.user</code> in tests, so the real <code>requireAuth</code> is never tested.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Walk me through how you'd write an integration test for <code>POST /tasks</code> in Express.",
          short: `<p>First, the app must be exported without listening, so I have <code>createApp()</code> separate from <code>server.js</code>. In the test I build the app with test config and an in-memory or throwaway database, then either use Supertest (<code>request(app).post(...)</code>) or listen on port 0 and use fetch. I get a real token through the register endpoint, send the request, and assert status 201, the <code>Location</code> header and the body, including that fields like <code>ownerId</code> from the client were ignored. Then a failing case: missing title → 422 with the field listed, no token → 401. Each file gets fresh state, and I close the server after.</p>`,
          wrong: `<p>"Start the server with <code>npm start</code> and run Postman against it." That's manual, depends on shared state, and can't run in CI.</p>`,
          followup: `<p>How would you test against Postgres instead? (A throwaway database per run, e.g. a container in CI, run migrations once, then a transaction rolled back after each test or truncate tables between files.)</p>` },
        { type: "bughunt", html: `<p>This test file passes alone but fails or hangs in CI. Find two problems.</p>`,
          code: `import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

const server = createApp().listen(3000);

test("health", async () => {
  const r = await fetch("http://localhost:3000/health");
  assert.equal(r.status, 200);
});`,
          hint: "Think about two files doing this at once, and what keeps the process alive.",
          answer: `<p>(1) Fixed port 3000: a second test file (or a dev server already running) gets <code>EADDRINUSE</code>. Use <code>listen(0)</code> and read <code>server.address().port</code>. (2) The server is never closed, so the event loop stays busy and the file never finishes. Add <code>after(() => server.close())</code>. (Bonus: <code>listen()</code> is async; wait for the <code>listening</code> event before the first request.)</p>` },
        { type: "exercise", kind: "guided", title: "Test the 413 limit", html: `<p>Chapter 11 set <code>express.json({ limit: "100kb" })</code>. Add a test to <code>tasks.api.test.js</code> that sends a 200 kB title and expects 413 with a Problem Details body.</p>`,
          solution: `<pre><code>test("413 for a body over 100kb", async () => {
  const r = await api.call("POST", "/v1/tasks", { token: alice, body: { title: "x".repeat(200_000) } });
  assert.equal(r.status, 413);
  assert.equal(r.body.status, 413);
  assert.equal(r.body.title, "Payload Too Large");
});</code></pre><p>The 413 comes from <code>express.json</code> setting <code>err.status</code>; the error handler shapes it. The JSON parser is mounted before the routers, so an oversized body is rejected before the token is even checked.</p>` },
        { type: "exercise", kind: "independent", title: "Run the same suite on SQLite", html: `<p>Make the integration tests run once with the Map repos and once with SQLite <code>:memory:</code> repos, so both implementations obey the same contract. Hint: <code>startApp(env, deps)</code> already accepts repos.</p>`,
          solution: `<pre><code>import { openDb } from "../src/db.js";
import { createSqliteTaskRepo } from "../src/tasks/sqlite-repository.js";
import { createSqliteUserRepo } from "../src/auth/users.js";

const variants = {
  memory: () => ({}),
  sqlite: () => { const db = openDb(":memory:"); return { taskRepo: createSqliteTaskRepo(db), userRepo: createSqliteUserRepo(db) }; },
};
for (const [name, makeDeps] of Object.entries(variants)) {
  describe(\`/v1/tasks (\${name})\`, () => {
    before(async () => { api = await startApp({}, makeDeps()); /* … */ });
    // same tests as before
  });
}</code></pre><p>This is a <b>contract test</b>: one suite, many implementations. It's how you'd keep a Mongo repo honest too (chapter 9).</p>` },
        { type: "quiz", questions: [
          { q: "Why <code>listen(0)</code> in tests?", options: ["Port 0 is faster", "The OS picks a free port, so parallel test files don't collide", "It disables the network", "Express requires it in test mode"], answer: 1, explain: "Read the real port from <code>server.address().port</code>." },
          { q: "When does a <code>node:test</code> test fail?", options: ["Only when assert is called with false", "When its function throws or its returned promise rejects", "When it logs to console.error", "When it takes longer than 100 ms"], answer: 1, explain: "Assertions just throw <code>AssertionError</code>; any throw or rejection fails the test." },
          { q: "What does Supertest add over fetch?", options: ["Real HTTP; fetch is fake", "It accepts the app directly, binds an ephemeral port itself, and has chainable expectations", "It mocks the database", "It's required by Express 5"], answer: 1, explain: "Convenience. Both send real HTTP requests to the app." },
          { q: "Why does TaskFlow get tokens by calling <code>/register</code> in tests instead of faking <code>req.user</code>?", options: ["It's faster", "So the real <code>requireAuth</code> and token code are part of what's tested", "node:test can't fake middleware", "Tokens can't be created otherwise"], answer: 1, explain: "Faking auth hides exactly the wiring bugs integration tests are for." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "<code>node:test</code> + <code>node:assert/strict</code> is a zero-dependency runner; Jest/Vitest + Supertest is the common alternative.",
          "Export the app without listening; tests use <code>listen(0)</code> or Supertest.",
          "Fresh app and data per test file; close servers and pools in <code>after()</code>.",
          "Get real tokens through the real endpoints; assert status, headers and body.",
          "Pass a glob to <code>node --test</code> so helper files don't run as tests.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Write an Express integration test from memory with node:test or Supertest.",
          "Run <code>npm test</code> in <code>project/api</code> and read the spec output.",
          "Explain why a fixed port and an unclosed server break CI.",
        ] },
        { type: "refs", links: [
          { title: "Node.js: Test runner, running tests from the command line", url: "https://nodejs.org/api/test.html#running-tests-from-the-command-line" },
          { title: "Node.js: net server.listen() (port 0)", url: "https://nodejs.org/api/net.html#serverlisten" },
          { title: "Supertest (npm)", url: "https://www.npmjs.com/package/supertest" },
          { title: "Express: app.listen()", url: "https://expressjs.com/en/5x/api.html#app.listen" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 3
    {
      id: "mocking",
      title: "Mocks, stubs, fakes and fake timers: what to replace and when",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "The webhook sender retries 2 times with a 1-second delay. The test below uses fake timers. Roughly how long does the test take?",
          code: `t.mock.timers.enable({ apis: ["setTimeout"] });
const send = t.mock.fn(async () => "sent");
// first two calls throw ECONNRESET, third succeeds
const p = withRetry(send, { retries: 2, delayMs: 1000 });
// … tick(1000) twice …
assert.equal(await p, "sent");`,
          options: ["About 2 seconds", "About 3 seconds", "A few milliseconds", "It hangs forever"], answer: 2,
          explain: `Fake timers replace <code>setTimeout</code> with a controlled clock. <code>t.mock.timers.tick(1000)</code> fires the due callback immediately, so the two "1-second" waits cost nothing. It would hang if you forgot to tick: the fake timer never fires on its own.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"What do you mock?" is a favourite follow-up. Mocking too little makes tests slow and flaky (real emails, real time). Mocking too much makes tests that pass while the product is broken. Interviewers want your rule, not a library name.</p>` },
        { type: "text", html: `<p><b>Test double</b> is the general name for anything that stands in for a real dependency in a test. The kinds:</p>
          <ul>
            <li><b>Stub</b>: returns canned answers. "<code>getRate()</code> always returns 1.1."</li>
            <li><b>Spy</b>: wraps a function and records calls (arguments, count) so you can assert on them later.</li>
            <li><b>Mock</b>: a stub/spy with expectations about how it's called. People often say "mock" for all of these.</li>
            <li><b>Fake</b>: a small working implementation, like TaskFlow's in-memory task repo or SQLite <code>:memory:</code> standing in for Postgres.</li>
          </ul>
          <p>The rule TaskFlow uses: <b>replace what is slow, non-deterministic or outside your control</b> (email and payment APIs, the clock, random ids), and <b>keep real what you own</b> (your validation, service, middleware). Prefer fakes over call-count mocks: a fake lets you assert on the outcome ("the task exists"), a mock pushes you to assert on implementation ("<code>repo.create</code> was called once").</p>
          <p><code>node:test</code> gives you <code>mock.fn()</code> (spy/stub), <code>mock.method(obj, "name")</code> (spy on an existing method), and <code>mock.timers</code> (fake <code>setTimeout</code>, <code>setInterval</code>, <code>Date</code>). Use <code>t.mock</code> inside a test and everything is restored when the test ends. On Node 22.23, <code>mock.timers</code> prints an ExperimentalWarning; it works, but check the docs for your version.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Same as mocking <code>fetch</code> or an Angular <code>HttpClient</code> in component tests, and <code>jest.useFakeTimers()</code> for debounce. <b>Where it breaks:</b> Jest can replace a whole module with <code>jest.mock("./db")</code>; <code>node:test</code>'s module mocking (<code>t.mock.module</code>) is behind a flag. The Node-friendly way is to pass dependencies in (factories, parameters like <code>now</code>), which also makes the design clearer.</p>` },
        { type: "diagram", html: `<table class="tbl"><thead><tr><th>Dependency in TaskFlow</th><th>In unit tests</th><th>In integration tests</th><th>Why</th></tr></thead><tbody>
          <tr><td>Task/user repository</td><td>Fake (in-memory repo)</td><td>Fake or SQLite <code>:memory:</code></td><td>Fast, deterministic, real behaviour</td></tr>
          <tr><td>Clock (<code>Date.now</code>, timers)</td><td>Pass <code>now</code> in, or <code>mock.timers</code></td><td>Real, short TTLs if needed</td><td>Expiry and retries without waiting</td></tr>
          <tr><td>Email / webhook HTTP</td><td>Stub (<code>mock.fn</code>)</td><td>Stub or a local test server on port 0</td><td>Outside our control; must not send real email</td></tr>
          <tr><td>Validation, service, middleware</td><td>Real</td><td>Real</td><td>That's the code under test</td></tr>
          <tr><td><code>console.log</code></td><td>Real</td><td><code>mock.method</code> to silence</td><td>Noise only; not behaviour</td></tr>
        </tbody></table>`, caption: "What TaskFlow replaces in tests. The pattern: fake what's slow or external, keep your own logic real." },
        { type: "code", lang: "node", label: "mocks.test.mjs: retry with a spy and fake timers", code: `import { test } from "node:test";
import assert from "node:assert/strict";

// Code under test: retries a flaky call with a delay between attempts.
async function withRetry(fn, { retries = 2, delayMs = 1000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); }
    catch (err) {
      if (attempt >= retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

test("retries twice, then succeeds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const send = t.mock.fn(async () => "sent");
  send.mock.mockImplementationOnce(async () => { throw new Error("ECONNRESET") }, 0);
  send.mock.mockImplementationOnce(async () => { throw new Error("ECONNRESET") }, 1);

  const p = withRetry(send, { delayMs: 1000 });
  for (let i = 0; i < 2; i++) {
    await new Promise(setImmediate);   // let the failed attempt reach setTimeout
    t.mock.timers.tick(1000);          // jump 1 s instantly
  }
  assert.equal(await p, "sent");
  assert.equal(send.mock.callCount(), 3);
});`,
          output: `(node:8504) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
(Use \`node --trace-warnings ...\` to show where the warning was created)
✔ retries twice, then succeeds (…ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0`, note: `<code>node --test --test-reporter=spec mocks.test.mjs</code>. The <code>await new Promise(setImmediate)</code> matters: the rejection is handled in microtasks, and <code>setTimeout</code> is only scheduled after that. Ticking before it's scheduled does nothing. Fake timers don't mock <code>setImmediate</code> unless you list it.` },
        { type: "code", lang: "node", label: "project/api/test/token.test.js (excerpt): no mocks needed", code: `const now = Date.UTC(2026, 0, 1);

test("an expired token is rejected", () => {
  const token = signToken({ sub: "1" }, { secret, ttlSec: 900, now });
  assert.equal(verifyToken(token, { secret, now: now + 901_000 }), null);
});`,
          output: `✔ an expired token is rejected (…ms)`, note: `Because chapter 10 made time a parameter (<code>now = Date.now()</code>), the test needs no fake clock. The cheapest mock is the one you designed away.` },
        { type: "code", lang: "js", run: true, label: "Fake vs mock: what each test can notice (runs in your browser)", code: `// A hand-written spy, like mock.fn()
function spy(impl) {
  const f = (...args) => { f.calls.push(args); return impl(...args); };
  f.calls = [];
  return f;
}

// Version A of the service: saves then returns the saved task.
const serviceA = (repo) => ({ create: (title) => repo.save({ title }) });
// Version B (refactor): batches saves, same behaviour for the caller.
const serviceB = (repo) => ({ create: (title) => repo.saveMany([{ title }])[0] });

// Fake repo: really stores things.
function fakeRepo() {
  const rows = [];
  return {
    save: (t) => (rows.push(t), t),
    saveMany: (ts) => (rows.push(...ts), ts),
    all: () => rows,
  };
}

for (const [name, make] of [["A", serviceA], ["B", serviceB]]) {
  // Mock-style test: asserts HOW (save called once)
  const repo1 = fakeRepo();
  repo1.save = spy(repo1.save);
  make(repo1).create("Write tests");
  const mockTest = repo1.save.calls.length === 1 ? "pass" : "FAIL";

  // Fake-style test: asserts WHAT (the task exists)
  const repo2 = fakeRepo();
  make(repo2).create("Write tests");
  const fakeTest = repo2.all().some((t) => t.title === "Write tests") ? "pass" : "FAIL";

  console.log(\`service \${name}: mock-style \${mockTest}, fake-style \${fakeTest}\`);
}`,
          output: `service A: mock-style pass, fake-style pass
service B: mock-style FAIL, fake-style pass`,
          note: `Service B is a correct refactor. The mock-style test fails anyway: it was testing <i>how</i>, not <i>what</i>. That's the "brittle test" interviewers ask about.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Mocking the thing you're testing (stubbing the service in a service test). The test checks the mock.",
          "Asserting call counts and argument orders everywhere: every refactor breaks tests, so people stop trusting them.",
          "Using real <code>setTimeout</code> waits (<code>await sleep(2000)</code>) in tests: slow and flaky on a busy CI machine.",
          "Forgetting to restore a global mock (<code>Date</code>, <code>console</code>) when using the global <code>mock</code> instead of <code>t.mock</code>, so it leaks into the next test.",
          "Mocking the database in integration tests, then shipping a broken SQL query. Use a fake or a real throwaway DB there.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "What do you mock in backend tests, and what do you keep real?",
          short: `<p>I mock what's slow, non-deterministic or not mine: third-party HTTP APIs like email or payments, the clock, randomness. I keep my own code real: validation, services, middleware. For the database I prefer a fake like an in-memory repo for unit tests and a real throwaway database for integration tests, because mocking SQL calls tests nothing. I prefer fakes and outcome assertions over call-count mocks, since those break on every refactor. And I design for it: dependencies and time passed in, so most tests need no mocking library at all.</p>`,
          wrong: `<p>"I mock every dependency so each unit is isolated." Full isolation means the wiring is never tested, and tests mirror the implementation.</p>`,
          followup: `<p>How would you test the webhook sender's real HTTP call? (Start a tiny <code>node:http</code> server on port 0 in the test that records requests, or use a tool like <code>nock</code>/<code>undici</code>'s MockAgent to intercept.)</p>` },
        { type: "exercise", kind: "guided", title: "Spy on the repo without changing behaviour", html: `<p>In <code>project/api/test/service.test.js</code>, the last test uses <code>t.mock.method(repo, "list")</code>. Without a replacement function, does the real <code>list</code> still run? How do you know?</p>`,
          solution: `<p>Yes. <code>mock.method(obj, name)</code> with no implementation wraps the original and records calls; the real method still runs. The proof is in the same test: <code>page.data</code> contains the real titles <code>["a", "b"]</code> and <code>nextCursor</code> is set, which only the real repo could produce. Because it's <code>t.mock</code>, the wrapper is removed when the test ends.</p>` },
        { type: "exercise", kind: "independent", title: "Test an email notification", html: `<p>Priya wants an email when a task is assigned. Design <code>createTaskService(repo, { notify })</code> so the service calls <code>notify(user, task)</code> after create. Write a unit test with <code>t.mock.fn()</code> that checks it's called once with the right task, and a second test that checks a failing <code>notify</code> doesn't lose the task.</p>`,
          solution: `<pre><code>test("notifies after create", async (t) => {
  const notify = t.mock.fn(async () => {});
  const service = createTaskService(createInMemoryTaskRepo(), { notify });
  const task = await service.create(alice, { title: "x", status: "todo" });
  assert.equal(notify.mock.callCount(), 1);
  assert.deepEqual(notify.mock.calls[0].arguments, [alice, task]);
});

test("a failing email doesn't lose the task", async (t) => {
  const repo = createInMemoryTaskRepo();
  const notify = t.mock.fn(async () => { throw new Error("SMTP down"); });
  const service = createTaskService(repo, { notify });
  const task = await service.create(alice, { title: "x", status: "todo" });
  assert.ok(await repo.findById(task.id));
});</code></pre><p>Here a call assertion is right: "an email was sent" <i>is</i> the behaviour, and the email service is outside our control. The second test forces a design decision (catch and log, or queue the email: chapter 13).</p>` },
        { type: "quiz", questions: [
          { q: "TaskFlow's in-memory task repo used in tests is a…", options: ["Spy", "Stub", "Fake", "Mock"], answer: 2, explain: "A fake is a lightweight working implementation." },
          { q: "Why prefer outcome assertions over call-count assertions?", options: ["They run faster", "They survive refactors that keep behaviour the same", "node:test can't count calls", "They need no assert library"], answer: 1, explain: "Call counts test implementation details." },
          { q: "With fake timers enabled, what fires a 1-second <code>setTimeout</code>?", options: ["Waiting 1 second", "<code>t.mock.timers.tick(1000)</code>", "<code>await</code> on the promise", "It fires immediately"], answer: 1, explain: "Fake time only moves when you tick it." },
          { q: "Best way to test code that calls <code>Date.now()</code> for token expiry?", options: ["Sleep until it expires", "Pass the time in as a parameter with a default", "Change the system clock", "Skip the test"], answer: 1, explain: "Injected time makes the test deterministic with no mocking." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Stub = canned answer, spy = records calls, mock = expectations, fake = working light implementation.",
          "Replace slow, non-deterministic and external things; keep your own logic real.",
          "Prefer fakes and outcome assertions; call assertions only when the call is the behaviour (sending an email).",
          "<code>t.mock.fn</code>, <code>t.mock.method</code>, <code>t.mock.timers</code>; <code>t.mock</code> restores automatically.",
          "Designing dependencies and time as parameters removes most mocking.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Name the four kinds of test double with a TaskFlow example each.",
          "Test a retry loop with fake timers without real waiting.",
          "Explain why a mock-heavy test breaks on a correct refactor.",
        ] },
        { type: "refs", links: [
          { title: "Node.js: Mocking in the test runner", url: "https://nodejs.org/api/test.html#mocking" },
          { title: "Node.js: Timers mocking (MockTimers)", url: "https://nodejs.org/api/test.html#class-mocktimers" },
          { title: "Node.js learn: Using Node's test runner, mocking", url: "https://nodejs.org/en/learn/test-runner/mocking" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 4
    {
      id: "async-pitfalls",
      title: "Async test pitfalls: tests that lie, flake or hang",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "<code>getTask(1)</code> <b>resolves</b> (task 1 exists). Both tests expect it to reject, so both should fail. What does <code>node --test</code> report?",
          code: `test("missing task rejects (forgot await)", () => {
  assert.rejects(getTask(1));          // no await, no return
});

test("missing task rejects (awaited)", async () => {
  await assert.rejects(getTask(1));
});`,
          options: ["Both fail", "Both pass", "First passes, second fails", "First fails, second passes"], answer: 2,
          explain: `The first test function returns <code>undefined</code> immediately, so the runner marks it <b>passed</b> before the assertion settles. The failure arrives later as an unhandled rejection, which <code>node:test</code> reports as a warning about "asynchronous activity after the test ended", attached to whatever is running. In Jest, it could pass silently. This is TF-112 item (4): CI said green on a test that should fail.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>A test that can't fail is worse than no test: it gives false confidence. Most of these bugs come from async code, the thing interviewers know trips up developers moving from frontend to Node.</p>` },
        { type: "text", html: `<p>The rules for async tests:</p>
          <ol>
            <li><b>Await or return every promise.</b> The runner can only wait for promises it can see. That includes <code>assert.rejects</code> (which returns a promise) and any request you send.</li>
            <li><b>Never mix <code>done</code> callbacks and <code>async</code>.</b> If the function is <code>async</code>, the returned promise is what counts.</li>
            <li><b>No real time.</b> <code>await sleep(500)</code> "to let things settle" is a flake waiting for a busy CI machine. Wait for the actual event, or use fake timers.</li>
            <li><b>No shared mutable state between tests.</b> A module-level array or a shared database row makes tests depend on order. node:test runs files in parallel (separate processes); tests inside a file run in order by default, but don't rely on it.</li>
            <li><b>Clean up handles.</b> Servers, DB pools, intervals and open sockets keep the process alive: the run "hangs" after the last test passes.</li>
          </ol>
          <p>A <b>flaky test</b> is one that sometimes passes and sometimes fails without code changes. The usual causes, in order: real time, shared state, test order, network or port collisions, and unawaited promises.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Same as forgetting <code>await findByText()</code> in React Testing Library and getting the "not wrapped in act(...)" warning, or an Angular test that needs <code>fakeAsync</code>/<code>flush</code>. <b>Where it breaks:</b> on the server a leftover handle doesn't just warn, it stops the test process from exiting, and an unhandled rejection can crash a real server process (Node's default since v15).</p>` },
        { type: "code", lang: "node", label: "forgot.test.mjs: real output on Node 22.23.4", code: `import { test } from "node:test";
import assert from "node:assert/strict";

async function getTask(id) {
  if (id !== 1) throw new Error("not found");
  return { id, title: "Write tests" };
}

test("missing task rejects (forgot await)", () => {
  assert.rejects(getTask(1));          // no await, no return: test ends first
});

test("missing task rejects (awaited)", async () => {
  await assert.rejects(getTask(1));
});`,
          output: `✔ missing task rejects (forgot await) (…ms)
✖ missing task rejects (awaited) (…ms)
ℹ Error: Test "missing task rejects (forgot await)" at forgot.test.mjs:9:1 generated asynchronous activity after the test ended. This activity created the error "AssertionError [ERR_ASSERTION]: Missing expected rejection." and would have caused the test to fail, but instead triggered an unhandledRejection event.
ℹ tests 2
ℹ suites 0
ℹ pass 1
ℹ fail 1`, note: `The broken test shows a green ✔. The error is reported, but as a diagnostic line that's easy to miss in a long CI log, and the totals say 1 pass. Lint rules like <code>@typescript-eslint/no-floating-promises</code> catch this before it runs.` },
        { type: "code", lang: "js", run: true, label: "A 12-line test runner shows why (runs in your browser)", code: `// Minimal runner: like node:test, it awaits what the test returns.
async function run(name, fn) {
  try { await fn(); console.log("PASS", name); }
  catch (e) { console.log("FAIL", name, "-", e.message); }
}
async function rejects(promise) {
  try { await promise; } catch { return; }
  throw new Error("Missing expected rejection");
}
const getTask = async (id) => ({ id }); // always resolves

(async () => {
  await run("forgot await", () => { rejects(getTask(1)).catch(() => {}); });
  await run("returned", () => rejects(getTask(1)));
  await run("awaited", async () => { await rejects(getTask(1)); });
})();`,
          output: `PASS forgot await
FAIL returned - Missing expected rejection
FAIL awaited - Missing expected rejection`,
          note: `The runner can only see a failure through the value the test function gives back. <code>return</code> and <code>await</code> both hand it the promise; a bare call hands it nothing. (The <code>.catch</code> here just keeps your console free of an unhandled-rejection message.)` },
        { type: "stepper", title: "Timeline of the lying test", note: "Why the runner says PASS before the assertion has even finished.",
          steps: [
            { label: "Runner calls test", html: "The test function starts. <code>getTask(1)</code> returns a pending promise.", lanes: { stack: ["test fn", "getTask(1)"], microtasks: [], runner: ["waiting for return value"] } },
            { label: "assert.rejects starts", html: "<code>assert.rejects</code> returns its own pending promise. Nobody awaits it.", lanes: { stack: ["test fn"], microtasks: ["getTask resolves", "rejects checks"], runner: ["waiting for return value"] } },
            { label: "Function returns", html: "The test function returns <code>undefined</code> (not a promise). Nothing threw synchronously.", lanes: { stack: [], microtasks: ["getTask resolves", "rejects checks"], runner: ["✔ PASS recorded"] } },
            { label: "Microtasks run", html: "Now <code>getTask</code> resolves and <code>assert.rejects</code> discovers there was no rejection: it rejects with <code>AssertionError</code>.", lanes: { stack: [], microtasks: ["AssertionError"], runner: ["already passed"] } },
            { label: "Nobody listening", html: "No <code>await</code>, no <code>.catch</code> → <code>unhandledRejection</code>. node:test prints a diagnostic; the totals still count a pass.", lanes: { stack: [], microtasks: [], runner: ["pass 1 (wrong)", "diagnostic line"] } },
          ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "<code>assert.rejects(...)</code> or <code>expect(...).rejects</code> without <code>await</code>.",
          "<code>array.forEach(async (x) => { await check(x) })</code> inside a test: forEach ignores the promises, so the test ends first. Use <code>for...of</code> with <code>await</code>, or <code>await Promise.all(arr.map(...))</code>.",
          "<code>await sleep(1000)</code> to wait for a background job instead of awaiting the job or polling for the state with a timeout.",
          "Module-level <code>let tasks = []</code> shared by tests; passes in order, fails when run with <code>--test-only</code> or in another order.",
          "Leaving <code>setInterval</code> (e.g. a rate-limiter cleanup) running: the run hangs. Call <code>.unref()</code> on background timers or clear them in <code>after()</code>.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "A test suite passes locally but fails randomly in CI. How do you approach it?",
          short: `<p>Treat it as a real bug, not bad luck. First reproduce: run the failing file alone and repeatedly, then the whole suite in a different order or with more parallelism, and look at what differs on CI (slower CPU, parallel files, timezone, clean database). The usual causes are real time and sleeps, shared state between tests, fixed ports, test-order dependence, and unawaited promises. I fix the cause: fake or injected time, fresh data per test, port 0, await everything, close handles. Retrying until green only hides it.</p>`,
          wrong: `<p>"Add retries to the CI job" or "increase the sleep". Both make the flake rarer and the real bug harder to find.</p>` },
        { type: "bughunt", html: `<p>This test always passes, even when the API returns 500 for every title. Why?</p>`,
          code: `test("all titles are accepted", async () => {
  const titles = ["Write tests", "Fix BOLA", "Ship TF-112"];
  titles.forEach(async (title) => {
    const r = await api.call("POST", "/v1/tasks", { token: alice, body: { title } });
    assert.equal(r.status, 201);
  });
});`,
          hint: "What does forEach do with the promise an async callback returns?",
          answer: `<p><code>forEach</code> ignores return values, so the three async callbacks start and the test function finishes immediately. The assertions fail later, after the test is marked passed. Fix: <code>for (const title of titles) { const r = await …; assert.equal(r.status, 201); }</code> or <code>const rs = await Promise.all(titles.map(…))</code> and assert on each.</p>` },
        { type: "exercise", kind: "guided", title: "Make a failing test actually fail", html: `<p>In a scratch copy of <code>project/api/test/service.test.js</code>, remove the <code>await</code> in front of <code>assert.rejects(service.get(bob, task.id), NotFoundError)</code> and change <code>bob</code> to <code>alice</code> (so it should fail). Run <code>npm test</code>. What do you see? Restore it and confirm it fails properly.</p>`,
          solution: `<p>Without <code>await</code> the test shows ✔ and a diagnostic about "asynchronous activity after the test ended" with "Missing expected rejection". With <code>await</code> it shows ✖ and the AssertionError with a stack pointing at your line. Lesson: when you write a test, see it fail once (red, then green).</p>` },
        { type: "exercise", kind: "independent", title: "Find the leaking handle", html: `<p>Chapter 11's rate limiter stores counters in a Map. Suppose someone adds <code>setInterval(cleanup, 60_000)</code> to purge old entries. Explain what happens to <code>npm test</code>, and give two fixes.</p>`,
          solution: `<p>Each test process creates an app (and the interval) and the interval keeps the event loop alive, so the process never exits after the last test; the runner waits (and in CI times out). Fixes: (1) <code>setInterval(...).unref()</code> so the timer doesn't keep the process alive; (2) expose a <code>close()</code>/<code>stop()</code> that clears the interval, called from <code>after()</code> and on graceful shutdown (chapter 14). Option 1 is enough for a cleanup timer.</p>` },
        { type: "quiz", questions: [
          { q: "A non-async test function calls <code>assert.rejects(p)</code> without await or return. If <code>p</code> resolves, the test…", options: ["Fails", "Passes, and the failure surfaces later as an unhandled rejection", "Hangs", "Is skipped"], answer: 1, explain: "The runner had nothing to wait for." },
          { q: "Which is a valid fix for <code>forEach(async …)</code> in a test?", options: ["Add <code>await</code> before <code>forEach</code>", "Use <code>for…of</code> with <code>await</code>", "Wrap it in <code>setTimeout</code>", "Mark the test <code>only</code>"], answer: 1, explain: "<code>await titles.forEach(...)</code> awaits <code>undefined</code>; it doesn't help." },
          { q: "The test run finishes all tests but the process doesn't exit. Most likely…", options: ["A syntax error", "An open handle: server, DB pool or interval", "Too many tests", "Missing <code>process.exit()</code> in each test"], answer: 1, explain: "Close or unref handles; don't paper over it with process.exit." },
          { q: "Best replacement for <code>await sleep(2000)</code> waiting for a background job?", options: ["sleep(5000)", "Await the job's promise, or poll the state with a deadline, or use fake timers", "Retry the test", "Run the test last"], answer: 1, explain: "Wait for the event, not for a guess at the time." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Await or return every promise in a test, including <code>assert.rejects</code>.",
          "<code>forEach(async …)</code> doesn't wait; use <code>for…of</code> or <code>Promise.all</code>.",
          "Flakes come from real time, shared state, order, ports and unawaited promises: fix the cause.",
          "Close servers, pools and intervals (or <code>unref()</code> them), or the run hangs.",
          "See every new test fail once before trusting it.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Spot a missing <code>await</code> in a test at a glance.",
          "Explain the \"asynchronous activity after the test ended\" diagnostic.",
          "List the five usual causes of flaky tests and the fix for each.",
        ] },
        { type: "refs", links: [
          { title: "Node.js: Test runner, extraneous asynchronous activity", url: "https://nodejs.org/api/test.html#extraneous-asynchronous-activity" },
          { title: "Node.js: assert.rejects()", url: "https://nodejs.org/api/assert.html#assertrejectsasyncfn-error-message" },
          { title: "Node.js: timeout.unref()", url: "https://nodejs.org/api/timers.html#timeoutunref" },
        ] },
      ],
    },

    // ───────────────────────── Lesson 5
    {
      id: "debugging",
      title: "Debugging Node: the inspector, stack traces and error.cause",
      priority: "Should know",
      crash: false,
      minutes: 14,
      blocks: [
        { type: "predict", question: "What does this print?",
          code: `const tasks = [{ id: 1, status: "todo" }, { id: 2, status: "done" }];
const open = tasks.filter((t) => t.status = "todo");
console.log(open.length, tasks.map((t) => t.status).join(","));`,
          options: ["1 todo,done", "2 todo,todo", "1 todo,todo", "0 todo,done"], answer: 1,
          explain: `<code>=</code> is assignment, not comparison. Each callback sets <code>status</code> to <code>"todo"</code> and returns the truthy string, so both items pass the filter <i>and</i> the data was changed. Printing only <code>open.length</code> would hide the second half of the bug. A breakpoint inside the callback shows both at once, which is why we start with the debugger.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Tell me about a hard bug you debugged" is a standard senior question, and support tickets like "Report export failed" with no detail are a daily reality. Interviewers want a method: reproduce, observe with the right tool, narrow down, fix, add a test.</p>` },
        { type: "text", html: `<p>Three tools, in the order you usually reach for them:</p>
          <ul>
            <li><b>Stack traces.</b> An <code>Error</code>'s <code>stack</code> lists the function calls that led to it, newest first. Since Node 12, V8 also shows <b>async stack traces</b> across <code>await</code>: the lines marked <code>at async …</code>. They only work through <code>await</code>; a callback or <code>.then</code> chain loses the trail.</li>
            <li><b><code>error.cause</code></b> (ES2022): when you catch a low-level error and throw a clearer one, pass <code>{ cause: err }</code>. The original error and its stack travel along instead of being swallowed. TaskFlow's <code>AppError</code> already accepts <code>cause</code> (chapter 7).</li>
            <li><b>The inspector.</b> <code>node --inspect app.js</code> opens a debugging port (default 127.0.0.1:9229); attach Chrome DevTools (<code>chrome://inspect</code>) or VS Code and set breakpoints. <code>--inspect-brk</code> pauses on the first line, for bugs at startup. A <code>debugger;</code> statement pauses there when a debugger is attached. Tests too: <code>node --inspect-brk --test test/service.test.js</code>.</li>
          </ul>
          <p><b>Logs</b> are the tool for production, where you can't attach a debugger. Every TaskFlow log line and error response already has a <code>requestId</code>, so a user's support ticket can be matched to the server log. Chapter 14 turns these into structured JSON logs.</p>
          <p>Never expose the inspector to a network: anyone who can connect can run any code in your process. Keep the default <code>127.0.0.1</code> binding.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's the same Chrome DevTools you use for React: Sources panel, breakpoints, watch expressions, the call stack. <code>--inspect</code> just connects DevTools to a Node process instead of a tab. <b>Where it breaks:</b> pausing a server at a breakpoint pauses <i>every</i> request (one main thread), so never do it on a shared or production server. And there's no "view source" for production; you need good logs and error causes.</p>` },
        { type: "code", lang: "node", label: "trace.mjs: async stack trace + error.cause", code: `async function loadTask(id) {
  await null;                       // pretend DB round trip
  throw new Error(\`Task \${id}: row missing\`);
}
async function exportReport(id) {
  try {
    return await loadTask(id);
  } catch (err) {
    throw new Error("Report export failed", { cause: err }); // keep the original error
  }
}
try {
  await exportReport(7);
} catch (err) {
  console.log(err.stack.split("\\n").slice(0, 3).join("\\n"));
  console.log("cause:", err.cause.message);
  console.log(err.cause.stack.split("\\n").slice(0, 3).join("\\n"));
}`,
          output: `Error: Report export failed
    at exportReport (file:///…/trace.mjs:9:11)
    at async file:///…/trace.mjs:13:3
cause: Task 7: row missing
Error: Task 7: row missing
    at loadTask (file:///…/trace.mjs:3:9)
    at async exportReport (file:///…/trace.mjs:7:12)`, note: `This is TF-112 item (5): support saw only "Report export failed". With <code>cause</code>, the server log has the real reason and line. <code>console.error(err)</code> prints the cause chain automatically as <code>[cause]: …</code>. (Paths shortened.)` },
        { type: "code", lang: "bash", label: "Start the inspector (real first lines, uuid shortened)", code: `node --inspect-brk insp.mjs
# then open chrome://inspect → "Open dedicated DevTools for Node", or VS Code "Attach"`,
          output: `Debugger listening on ws://127.0.0.1:9229/<uuid>
For help, see: https://nodejs.org/learn/getting-started/debugging` },
        { type: "stepper", title: "Debugging \"Report export failed\" with a method", note: "Reproduce → observe → narrow → fix → guard.",
          steps: [
            { label: "Collect", html: "Support sends the <code>requestId</code> from the Problem Details body. Search logs for it: 500 on <code>GET /v1/reports/7</code>.", lanes: { info: ["requestId", "route + status"], action: ["read logs"] } },
            { label: "Read the chain", html: "With <code>cause</code> the log shows <code>Report export failed</code> → <code>[cause]: Task 7: row missing</code> at <code>loadTask</code>. Without it, you'd stop here.", lanes: { info: ["requestId", "route + status", "root cause + line"], action: ["read cause"] } },
            { label: "Reproduce", html: "Write a failing integration test: create a report for a deleted task → expect 404, get 500. Red.", lanes: { info: ["root cause + line"], action: ["failing test"] } },
            { label: "Observe", html: "<code>node --inspect-brk --test test/reports.test.js</code>, breakpoint in <code>loadTask</code>: the repo returns <code>null</code> and the code treats it as an internal error.", lanes: { info: ["null from repo"], action: ["breakpoint"] } },
            { label: "Fix + guard", html: "Throw <code>NotFoundError</code> for a missing task. Test goes green and stays in the suite so the bug can't come back.", lanes: { info: ["404 now"], action: ["fix", "test stays"] } },
          ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "<code>catch (e) { throw new Error(\"failed\") }</code>: the original error and its stack are lost. Pass <code>{ cause: e }</code> or rethrow.",
          "<code>console.log(\"here 1\")</code> debugging in a loop when a single breakpoint would show all the state.",
          "Running <code>--inspect=0.0.0.0</code> on a server: remote code execution for anyone who can reach the port.",
          "Logging the error message but not the stack (<code>console.log(err.message)</code>).",
          "Returning stack traces in API responses to make debugging easier: that's API8 from chapter 11. Log them; give the client a <code>requestId</code>.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Users report intermittent 500s in production. How do you debug it?",
          short: `<p>Start from data, not guesses. Get a request id or time window and find the logs; check the error and its cause chain, and whether it correlates with a deploy, a route, a user or load. Look at metrics: latency, event-loop lag, memory, DB errors. Then reproduce locally or in staging with the same input, ideally as a failing test, and use the debugger or added logging to narrow it down. Fix it, keep the test, and if logs weren't enough, improve them: request ids, error causes, structured fields. I'd never attach a debugger to production because a breakpoint pauses every request.</p>`,
          wrong: `<p>"SSH in and add console.logs until I find it." Slow, risky, and it changes production code by hand.</p>`,
          followup: `<p>What if it's a memory leak, not an error? (Heap snapshots via the inspector or <code>--heapsnapshot-signal</code>, compare snapshots over time: chapter 13.)</p>` },
        { type: "exercise", kind: "guided", title: "Debug a test with breakpoints", html: `<p>Put <code>debugger;</code> on the first line of <code>update()</code> in <code>project/api/src/tasks/service.js</code>. Run <code>node --inspect-brk --test test/service.test.js</code>, attach Chrome via <code>chrome://inspect</code>, press resume once, and inspect <code>task</code> and <code>patch</code> when it pauses. Then remove the <code>debugger;</code> line.</p>`,
          solution: `<p>It pauses inside the "done task can't be renamed" test. You'll see <code>task.status === "done"</code>, <code>patch = { title: "Ship v2" }</code> on the first call (which throws <code>ConflictError</code>), and on the second call <code>patch</code> also has <code>status: "doing"</code>. The Call Stack panel shows <code>at async</code> frames back to the test. VS Code: use a "JavaScript Debug Terminal" and run <code>npm test</code>; it attaches automatically.</p>` },
        { type: "exercise", kind: "independent", title: "Keep the cause, hide the details", html: `<p>Change TaskFlow so a database error in the SQLite repo becomes an <code>AppError(500, "Database error", { cause })</code>. The client must still get a generic 500 Problem Details, while the server log shows the SQLite message. Which existing code already makes this work?</p>`,
          solution: `<p>Wrap the call: <code>try { … } catch (err) { throw new AppError(500, "Database error", { cause: err }); }</code>. Nothing else changes: <code>AppError</code> passes <code>cause</code> to <code>super</code>, and <code>errorHandler</code> already does <code>console.error(err)</code> for 5xx (which prints the <code>[cause]</code> chain) and omits <code>detail</code> for 5xx in the response. Verify with an integration test that stubs the repo to throw and asserts the body has no <code>detail</code>.</p>` },
        { type: "quiz", questions: [
          { q: "What does <code>new Error(\"x\", { cause: err })</code> give you?", options: ["A faster error", "The original error attached as <code>.cause</code>, so its message and stack aren't lost", "Automatic retry", "An HTTP status"], answer: 1, explain: "Standard since ES2022; supported in Node 16.9+." },
          { q: "Async stack traces (<code>at async …</code>) follow…", options: ["Any callback", "<code>await</code> chains", "Only synchronous code", "setTimeout callbacks"], answer: 1, explain: "V8 reconstructs the chain through awaits; callbacks and .then chains lose it." },
          { q: "Why not set breakpoints on a production server?", options: ["DevTools can't connect", "Pausing the main thread pauses every request", "It's illegal", "Breakpoints only work in tests"], answer: 1, explain: "One main thread: a paused process serves nobody." },
          { q: "Default inspector address?", options: ["0.0.0.0:9229", "127.0.0.1:9229", "localhost:3000", "Random port"], answer: 1, explain: "Loopback only, by design. Exposing it allows remote code execution." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Method: reproduce (as a failing test), observe, narrow, fix, keep the test.",
          "<code>--inspect</code>/<code>--inspect-brk</code> + Chrome DevTools or VS Code; works for tests too.",
          "Async stack traces follow <code>await</code>; prefer async/await for debuggability.",
          "Wrap errors with <code>{ cause }</code>; never swallow the original.",
          "Production debugging = logs with request ids and causes, never a live debugger.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Attach Chrome DevTools to a Node process and step through a test.",
          "Read an async stack trace and a cause chain.",
          "Describe my debugging method for an intermittent production 500.",
        ] },
        { type: "refs", links: [
          { title: "Node.js learn: Debugging Node.js", url: "https://nodejs.org/en/learn/getting-started/debugging" },
          { title: "Node.js: Errors, error.cause and error.stack", url: "https://nodejs.org/api/errors.html#errorcause" },
          { title: "MDN: Error cause", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/cause" },
          { title: "Node.js: Command-line options (--inspect)", url: "https://nodejs.org/api/cli.html#--inspecthostport" },
        ] },
      ],
    },
  ],

  flashcards: [
    { q: "Unit vs integration vs e2e test?", a: "<p>Unit: one piece in memory. Integration: real pieces together (for an API: the real app over HTTP with a test DB). E2E: the whole system like a user, browser included.</p>" },
    { q: "Which test catches a router missing <code>requireAuth</code>?", a: "<p>An integration test sending a request without a token. Unit tests of the token code can't see wiring.</p>" },
    { q: "Why <code>listen(0)</code> in tests?", a: "<p>The OS picks a free port, so parallel test files don't collide. Read it from <code>server.address().port</code>.</p>" },
    { q: "How does <code>node:test</code> decide a test failed?", a: "<p>Its function throws, or the promise it returns rejects. Assertions just throw.</p>" },
    { q: "What does <code>node --test</code> run with no arguments?", a: "<p>Files matching patterns like <code>**/*.test.js</code>, <code>**/*-test.js</code> and every JS file in a <code>test/</code> folder. Pass a glob to skip helpers.</p>" },
    { q: "Stub vs spy vs mock vs fake?", a: "<p>Stub: canned answers. Spy: records calls. Mock: expectations on calls. Fake: lightweight working implementation (in-memory repo).</p>" },
    { q: "What should you mock in backend tests?", a: "<p>Slow, non-deterministic or external things: third-party APIs, clock, randomness. Keep your own validation, services and middleware real.</p>" },
    { q: "How to test a 1-second retry delay without waiting?", a: "<p><code>t.mock.timers.enable({ apis: ['setTimeout'] })</code> then <code>t.mock.timers.tick(1000)</code>, or inject the delay/clock.</p>" },
    { q: "Why can a non-awaited <code>assert.rejects</code> pass?", a: "<p>The test returns before the assertion settles; the failure becomes an unhandled rejection after the test was marked passed.</p>" },
    { q: "Why doesn't <code>forEach(async …)</code> work in tests?", a: "<p>forEach ignores returned promises. Use <code>for…of</code> + <code>await</code> or <code>await Promise.all(map(...))</code>.</p>" },
    { q: "Test run passes but never exits. Why?", a: "<p>An open handle: server, DB pool, interval, socket. Close it in <code>after()</code> or <code>unref()</code> background timers.</p>" },
    { q: "What is <code>error.cause</code> for?", a: "<p>Wrapping a low-level error in a clearer one without losing it: <code>new Error('Export failed', { cause: err })</code>.</p>" },
    { q: "<code>--inspect</code> vs <code>--inspect-brk</code>?", a: "<p>Both open the inspector (127.0.0.1:9229). <code>-brk</code> also pauses on the first line, for startup bugs.</p>" },
    { q: "Five causes of flaky tests?", a: "<p>Real time/sleeps, shared state, test order, port/network collisions, unawaited promises.</p>" },
  ],

  boss: [
    { level: "Beginner", priority: "Must know", q: "What's the difference between a unit test and an integration test for an Express API?",
      short: `<p>A unit test checks one piece alone, like the token verifier or a service rule, in memory with fakes, in milliseconds. An integration test runs the real Express app with its middleware, validation and service, sends real HTTP requests, and uses an in-memory or throwaway database. Unit tests cover edge cases cheaply; integration tests catch wiring bugs like missing auth, wrong status codes or middleware order.</p>` },
    { level: "Beginner", priority: "Must know", q: "Why should <code>app.js</code> export the app instead of calling <code>listen()</code>?",
      short: `<p>So tests can import the app and start it on a random port, or hand it to Supertest, without a server already bound to port 3000. It also lets each test file build an app with its own config and fake repos. <code>server.js</code> is the only place that reads the real port and listens.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Write, out loud, a test proving one user can't delete another user's task.",
      short: `<p>Start the app with fresh in-memory data. Register Alice and Bob through the real endpoint to get real tokens. Alice creates a task and I keep its id. Bob sends <code>DELETE /tasks/:id</code> with his token; I expect 404, not 204 or 403, since we don't reveal other users' ids. Then Alice fetches the task and it still exists, which proves nothing was half-applied. I'd do the same for GET and PATCH.</p>`,
      wrong: `<p>Testing it with a mocked <code>req.user</code> and a mocked repo: the bug from the ticket was in the wiring, which that test never touches.</p>` },
    { level: "Intermediate", priority: "Should know", q: "How do you test code that depends on time, like token expiry or retry delays?",
      short: `<p>The best option is to make time a parameter, like <code>verifyToken(token, { now })</code>, so tests pass any time with no mocking. For timers inside code I don't control, I use fake timers (<code>t.mock.timers</code> in node:test, <code>jest.useFakeTimers</code>) and advance them with <code>tick</code>. I never use real sleeps, because they're slow and flaky on busy CI machines.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Your test is green but the feature is broken. What are the likely reasons?",
      short: `<p>Most likely an unawaited promise: an assertion like <code>assert.rejects</code> or a request inside <code>forEach(async…)</code> that settles after the test ended. Then over-mocking, where the test checks a mock instead of real behaviour. Then weak assertions, like status only or no assertion at all, or a test that never ran because of a wrong glob or a leftover <code>.only</code>. The habit that prevents all of this is to see every new test fail once.</p>` },
    { level: "Senior", priority: "Should know", q: "How would you set up the test strategy for a team's Node API with Postgres?",
      short: `<p>Fast unit tests for pure logic and services with fake repos. The bulk in integration tests against the real app and a real Postgres in a container, with migrations run once per CI job, isolated data per test (transactions rolled back, or schemas per worker), and third-party APIs stubbed at the HTTP boundary. A shared contract suite for each repository implementation. A few e2e journeys before deploy. Everything runs on every PR in a few minutes; flaky tests get a ticket and get fixed, not retried. Coverage is a signal, and authorization tests for every id route are mandatory.</p>` },
    { level: "Senior", priority: "Should know", q: "Tell me how you'd debug a production error that support can only describe as \"export failed\".",
      short: `<p>Get a request id or timestamp from the user; our error responses include one. Find the log line and read the whole cause chain. If the cause was swallowed, that's the first fix: wrap errors with <code>{ cause }</code> and log 5xx with stacks. Check whether it correlates with a deploy or specific data. Reproduce it as a failing test with that data, use the inspector locally to narrow it, fix it and keep the test. I'd never attach a debugger to production, since a breakpoint stops every request on the main thread.</p>` },
  ],
});
