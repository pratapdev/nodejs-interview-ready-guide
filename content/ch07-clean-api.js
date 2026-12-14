// Chapter 07 — Clean REST API: TaskFlow Task Manager
COURSE.register({
  id: "ch07",
  title: "Clean REST API: TaskFlow Task Manager",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-107</p>
    <p>TF-106 works, but <code>routes/tasks.js</code> already mixes HTTP, validation, rules and storage in one file, and next sprint we swap the <code>Map</code> for a real database. Before that: split tasks into layers so the database change touches one file, validate every input properly (QA sent <code>{"title":"", "isAdmin":true}</code> and it half-worked), use real error classes instead of <code>Object.assign(new Error…)</code>, add cursor pagination and a <code>status</code> filter to <code>GET /v1/tasks</code>, and make the server refuse to start with a broken <code>.env</code>. New rule from product: a <b>done</b> task can't be renamed until it's reopened.</p>`,
  intro: `<p>Chapter 6 gave you a working Express app. This chapter makes it <b>maintainable</b>: the shape interviewers mean when they ask "how do you structure a Node API?". Five lessons: layers (route → controller → service → repository), validation and DTOs, error classes, pagination and filtering, and config validation plus assembling <b>Project B</b> (the full in-memory TaskFlow API in <code>project/api</code>). Every example ran on Node 22 with Express 5.3.0.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "layers",
      title: "Layers: route → controller → service → repository",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "Priya's rule: <i>a done task can't be renamed</i>. TaskFlow will also get a CLI and a nightly job that edit tasks. Where should the rule live so all three obey it?",
          code: `HTTP  → route → controller → service → repository → DB
CLI   ─────────────────────→ service
Job   ─────────────────────→ service`,
          options: ["In the Express route handler", "In a middleware before the route", "In the service", "In the repository (data layer)"], answer: 2,
          explain: `The CLI and the job never go through Express, so a route or middleware rule would be skipped. The repository should only store and fetch data; putting rules there ties them to one database. The <b>service</b> is the one place every entry point calls, so business rules live there.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"How would you structure this API?" is one of the most common senior Node questions, and the follow-up is always "why?". Layers let you change one thing (the database, the transport, the validation library) without touching the rest, and let you test business rules without starting a server. Without them, every change is a scary edit to one huge route file.</p>` },
        { type: "text", html: `<p>A <b>layer</b> is a group of code with one job that only talks to the layer below it. The usual four in an Express API:</p>
          <ul><li><b>Route</b>: the route table. Method + path → controller function. No logic.</li>
          <li><b>Controller</b>: the HTTP adapter. Reads <code>req</code> (params, query, body), validates it into a clean object, calls the service, shapes <code>res</code> (status code, <code>Location</code> header). Knows HTTP, knows nothing about storage.</li>
          <li><b>Service</b>: business rules ("a done task can't be renamed", "max 50 open tasks per user"). Takes plain objects, returns plain objects, throws domain errors. Knows nothing about <code>req</code>/<code>res</code>.</li>
          <li><b>Repository</b>: data access. <code>create</code>, <code>findById</code>, <code>list</code>, <code>update</code>, <code>remove</code>. Hides whether it's a <code>Map</code>, SQLite or MongoDB.</li></ul>
          <p>Each layer receives the one below it as an argument (<code>createTaskService(repo)</code>) instead of importing it directly. That is <b>dependency injection</b> (DI) by hand: plain functions, no framework. It's what lets Chapter 8 pass in a SQLite repository and Chapter 12 pass in a fake one.</p>
          <p>Don't over-do it: a 3-route internal tool doesn't need four files per feature. Add layers when the code has rules worth isolating or a second entry point.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>In Angular, a <b>component</b> handles the template and user events, calls an <b>injectable service</b> for logic, and the service uses <code>HttpClient</code> for data. Here the controller is the component, the service is the service, and the repository plays <code>HttpClient</code>'s role. In React: component → custom hook → API client. <b>Where it breaks:</b> Angular injects services for you via its DI container; in plain Express you wire them by hand in <code>createApp()</code> (NestJS adds an Angular-style container, Chapter 16). And a backend service must never trust its caller the way a UI service often does.</p>` },
        { type: "stepper", title: "PATCH /v1/tasks/1 through the layers", note: "Click through one request. Watch which layer does what, and where the 409 comes from.",
          steps: [
            { label: "Route matches", html: "<code>router.patch('/:id', controller.update)</code>. The route table only points at the controller.", lanes: { Route: ["PATCH /:id"], Controller: [], Service: [], Repository: [] } },
            { label: "Controller validates input", html: "<code>parseId('1')</code> → <code>1</code>; <code>parseUpdateTask(req.body)</code> → <code>{ title: 'Rename' }</code>. Unknown fields are dropped here.", lanes: { Route: ["PATCH /:id"], Controller: ["parseId → 1", "DTO {title}"], Service: [], Repository: [] } },
            { label: "Service loads the task", html: "<code>service.update(1, {title})</code> calls <code>repo.findById(1)</code>.", lanes: { Route: [], Controller: ["await service.update"], Service: ["get(1)"], Repository: ["findById(1)"] } },
            { label: "Repository returns a copy", html: "Repository returns <code>{ id: 1, status: 'done', … }</code>, a copy, never the stored object.", lanes: { Route: [], Controller: ["await service.update"], Service: ["task.status = done"], Repository: ["→ copy"] } },
            { label: "Service applies the rule", html: "Done task + title change → <code>throw new ConflictError(…)</code>. The repository is never asked to update.", lanes: { Route: [], Controller: ["await rejects"], Service: ["throw ConflictError 409"], Repository: [] } },
            { label: "Error handler answers", html: "Express 5 forwards the rejection to <code>errorHandler</code>, which reads <code>err.status</code> and sends <code>409 application/problem+json</code>. No layer wrote a try/catch.", lanes: { Route: [], Controller: [], Service: [], Repository: [], "Error handler": ["409 Problem Details"] } },
          ] },
        { type: "code", lang: "node", label: "project/api/src/tasks/service.js (excerpt) + calling it with no HTTP at all", code: `// service.js: business rules, no req/res
export function createTaskService(repo) {
  async function get(id) {
    const task = await repo.findById(id);
    if (!task) throw new NotFoundError(\`Task \${id}\`);
    return task;
  }
  return {
    get,
    create: (dto) => repo.create(dto),
    async update(id, patch) {
      const task = await get(id);
      // Rule from Priya: a done task is frozen; reopen it (status) before renaming it.
      if (task.status === "done" && patch.title !== undefined && patch.status === undefined) {
        throw new ConflictError(\`Task \${id} is done; reopen it before editing the title\`);
      }
      return repo.update(id, patch);
    },
    // list() and remove() in lessons 4 and 5
  };
}

// svc-demo.mjs (run from project/api)
import { createInMemoryTaskRepo } from "./src/tasks/repository.js";
import { createTaskService } from "./src/tasks/service.js";

const service = createTaskService(createInMemoryTaskRepo()); // no Express, no HTTP
const t = await service.create({ title: "Call the service directly", status: "todo" });
await service.update(t.id, { status: "done" });
try {
  await service.update(t.id, { title: "Sneaky rename" });
} catch (err) {
  console.log(err.name, err.status, err.message);
}
console.log((await service.list({ limit: 10 })).data.map((x) => \`\${x.id}:\${x.status}\`));`,
          output: `ConflictError 409 Task 1 is done; reopen it before editing the title
[ '1:done' ]`,
          note: "Walkthrough: the service ran without Express, a port or a request. That's the payoff: a CLI, a queue worker or a unit test can call the same rules. The error carries <code>status: 409</code>, but the service doesn't send a response; mapping errors to HTTP is the error handler's job (lesson 3)." },
        { type: "table", head: ["Concern", "Layer", "Why"], rows: [
          ["Path <code>/v1/tasks/:id</code>, method PATCH", "Route", "Pure wiring"],
          ["<code>req.params.id</code> → number, body → DTO", "Controller (validation helpers)", "Input arrives over HTTP"],
          ["Status 201 + <code>Location</code> header", "Controller", "HTTP-specific response shape"],
          ["\"Done tasks can't be renamed\"", "Service", "Every entry point must obey it"],
          ["\"Title must be ≤ 200 chars\"", "Validation (edge)", "Shape of input, not a business decision"],
          ["SQL / Map / Mongo calls", "Repository", "Swap storage in one place"],
          ["Turning a 409 error into JSON", "Error middleware", "One place for every error"],
        ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Passing <code>req</code> or <code>res</code> into the service, so it can't be used outside HTTP or unit-tested without mocks.",
          "Business rules in the repository (\"if done, refuse update\" inside SQL) so the rule disappears when storage changes.",
          "Fat controllers that query the database directly: the service layer exists on paper only.",
          "A service that returns HTTP status codes or calls <code>res.status()</code>. Throw a domain error; let the error handler map it.",
          "Creating four files per feature for a tiny CRUD app with no rules (layers cost indirection).",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Why separate controllers, services and repositories in an Express API? Isn't it over-engineering?",
          short: `<p>Each layer has one reason to change. Controllers change when the HTTP contract changes, services when business rules change, repositories when storage changes. That gives me three things: business rules are testable without HTTP or a database, the same rules serve HTTP, a CLI or a queue consumer, and swapping the <code>Map</code> for Postgres touches one file. It is over-engineering for a 3-endpoint CRUD with no rules; I add layers when there are real rules or more than one entry point, and keep them thin.</p>`,
          wrong: `<p>"Because it's MVC / best practice." Naming a pattern without the reason (independent change, testability, reuse) sounds memorised, and "always use all layers" ignores the cost.</p>`,
          followup: "Where does validation go, and where does authorization (\"only the owner can edit\") go?" },
        { type: "bughunt", html: "This controller works, but Priya rejects the PR. Find the layering problems.",
          code: `export async function update(req, res) {
  const task = tasks.get(Number(req.params.id));          // (a)
  if (task.status === "done" && req.body.title) {          // (b)
    return res.status(409).json({ error: "done" });        // (c)
  }
  Object.assign(task, req.body);                           // (d)
  res.json(task);
}`,
          hint: "Look for: storage access, a business rule, an ad-hoc error shape, and what gets copied from the body.",
          answer: `<p>(a) The controller reads storage directly: no repository, so the DB swap touches this file, and a missing task crashes with a <code>TypeError</code> instead of a 404. (b) The business rule lives in HTTP code, so the CLI and jobs skip it. (c) A one-off error shape instead of throwing <code>ConflictError</code> for the central Problem Details handler. (d) <code>Object.assign(task, req.body)</code> copies <i>any</i> field the client sends (<code>id</code>, <code>isAdmin</code>, <code>__proto__</code> tricks): mass assignment. Validate into a DTO first (lesson 2).</p>` },
        { type: "exercise", kind: "guided", title: "Add a rule in the right layer", html: `<p>Product adds a rule: "at most 3 tasks can be in <code>doing</code> at the same time." Add it to <code>service.update</code> so it throws a <code>ConflictError</code>. Hint: the repository already has <code>list({ status, limit })</code>.</p>`,
          solution: `async update(id, patch) {
  const task = await get(id);
  if (patch.status === "doing" && task.status !== "doing") {
    const doing = await repo.list({ status: "doing", limit: 3 });
    if (doing.length >= 3) throw new ConflictError("At most 3 tasks can be in progress");
  }
  // …existing done-task rule…
  return repo.update(id, patch);
}
// ponytail: check-then-write is a race under concurrency; a DB constraint or transaction fixes it (ch08).` },
        { type: "exercise", kind: "independent", title: "Second entry point", html: `<p>Write <code>project/api/cli.mjs</code> that marks a task done: <code>node cli.mjs done 3</code>. Reuse the service and repository, no Express. Then answer: which code did you <i>not</i> have to duplicate, and why is the in-memory repo useless for this CLI (hint: separate processes)?</p>`,
          solution: `<p><code>const service = createTaskService(createInMemoryTaskRepo()); await service.update(Number(process.argv[3]), { status: "done" })</code> plus error printing. You reused every business rule and error class. But the CLI process has its own empty <code>Map</code>: two processes don't share memory, so the CLI can't see the API's tasks. That's exactly why Chapter 8 moves the repository to a database both processes can open.</p>` },
        { type: "quiz", questions: [
          { q: "Which layer should know about <code>res.status(201)</code>?", options: ["Repository", "Service", "Controller", "All of them"], answer: 2, explain: "Status codes and headers are HTTP concerns: controller (or the error handler for errors)." },
          { q: "\"An invoice can't be edited after it's paid.\" Which layer?", options: ["Route", "Controller", "Service", "Repository"], answer: 2, explain: "A business rule: service, so every entry point obeys it." },
          { q: "What does <code>createTaskService(repo)</code> (passing the repo in) buy you?", options: ["Faster queries", "You can pass a SQLite or fake repo without editing the service", "Automatic validation", "Nothing; importing is identical"], answer: 1, explain: "Dependency injection by hand: the caller chooses the implementation." },
          { q: "Why return a copy from the in-memory repository?", options: ["Speed", "So callers can't mutate stored data behind the service's back", "Express requires it", "JSON needs it"], answer: 1, explain: "Otherwise a controller doing <code>task.title = x</code> silently changes the store, skipping all rules, unlike a real DB." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Route = wiring, controller = HTTP adapter, service = business rules, repository = data access.",
          "The service never sees req/res; it throws domain errors instead of sending responses.",
          "Pass dependencies in (factories) so storage can be swapped and faked.",
          "Rules belong where every entry point passes: the service.",
          "Layers cost indirection; add them when there are rules or multiple entry points.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Place any piece of API code in the right layer and say why",
          "Call a service from a script with no Express",
          "Spot business logic or storage access hiding in a controller",
          "Explain manual dependency injection with factory functions",
        ] },
        { type: "refs", links: [
          { title: "Express: Routing (express.Router)", url: "https://expressjs.com/en/guide/routing.html" },
          { title: "Express: Writing middleware", url: "https://expressjs.com/en/guide/writing-middleware.html" },
          { title: "NestJS: Providers (DI for comparison)", url: "https://docs.nestjs.com/providers" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "validation-dtos",
      title: "Validation and DTOs: never trust req.body",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "The old TF-106 code checked only the title. QA sends this. What does the API store?",
          code: `// old: if (!title) 422; else store { ...req.body, id, status: "todo" }
POST /v1/tasks
{ "title": "Hi", "status": "done", "id": 999, "isAdmin": true }`,
          options: ["Only { title: 'Hi' } plus defaults", "A task with status 'done', id 999 and isAdmin: true", "A 422 error", "A 400 error"], answer: 1,
          explain: `Spreading <code>req.body</code> copies <b>every</b> field the client sent, overwriting the defaults: <code>status</code>, <code>id</code>, even <code>isAdmin</code>. This is <b>mass assignment</b> (OWASP API3:2023, Broken Object Property Level Authorization). The fix is to build a new object from only the fields you allow.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Everything in <code>req.body</code>, <code>req.query</code>, <code>req.params</code> and headers is <b>untrusted</b>: typed by a stranger, maybe a script. TypeScript types don't help here, because types vanish at runtime. Missing validation causes crashes (<code>title.trim</code> on a number), bad data in the DB, and security bugs (mass assignment, injection). Interviewers ask where you validate and how you avoid trusting the client.</p>` },
        { type: "text", html: `<p><b>Validation</b> = checking that input has the right shape and values. A <b>DTO</b> (Data Transfer Object) = a plain object with exactly the fields one operation accepts, e.g. <code>CreateTaskDto = { title, status }</code>. The pattern is <b>parse, don't validate</b>: a function takes unknown input and either returns a clean DTO or throws, so code after it can trust the result.</p>
          <ul><li><b>Allow-list fields:</b> build the DTO field by field; never spread the body.</li>
          <li><b>Report all problems at once:</b> collect errors and return a 422 with an <code>errors[]</code> list (DECISIONS D15) so the form can highlight every field.</li>
          <li><b>Normalise:</b> trim strings, convert query strings to numbers, apply defaults (<code>status = "todo"</code>).</li>
          <li><b>Query and params are strings:</b> <code>?limit=10</code> is <code>"10"</code>. In Express 5 the default "simple" query parser also turns <code>?status=a&amp;status=b</code> into an array <code>["a","b"]</code>, so check types, not just values.</li>
          <li><b>Shape vs rules:</b> "title is required, ≤200 chars" is validation at the edge. "Done tasks can't be renamed" needs the stored task, so it's a business rule in the service.</li></ul>
          <p>In real projects you'd usually use a schema library such as <b>Zod</b>, <b>Joi</b>, <b>Valibot</b> or JSON Schema with <b>Ajv</b>: one schema gives validation, a TypeScript type, and (with JSON Schema) OpenAPI docs. TaskFlow hand-writes it to stay dependency-free and show what those libraries do.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's Angular <b>Reactive Forms validators</b> or React Hook Form + Zod: rules per field, all errors shown together. <b>Where it breaks:</b> frontend validation is a UX convenience the user can bypass with DevTools or <code>curl</code>. Server validation is the real gate. Keep both, and share the schema if you can, but never rely on the client's.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>Untrusted</b><span class="chip">req.body: unknown</span><span class="chip">req.query: strings/arrays</span><span class="chip">req.params: strings</span></div><div class="lane"><b>Parse at the edge</b><span class="chip">parseCreateTask(body)</span><span class="chip">parseListQuery(query, max)</span><span class="chip">parseId(params.id)</span><span class="chip">→ 422 errors[] or DTO</span></div><div class="lane"><b>Trusted</b><span class="chip">{ title, status }</span><span class="chip">{ limit: number, status?, cursor? }</span><span class="chip">service + repo</span></div></div>`,
          caption: "Input is untrusted until a parse function turns it into a DTO with only allowed fields and correct types. Everything after the controller works with trusted DTOs, so the service never re-checks types." },
        { type: "code", lang: "js", run: true, label: "Runnable: a tiny parse-don't-validate function (pure JS)", code: `const STATUSES = ["todo", "doing", "done"];

function parseCreateTask(body) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, errors: [{ field: "body", message: "must be a JSON object" }] };
  }
  const { title, status = "todo" } = body; // pick only what we allow
  const errors = [];
  if (typeof title !== "string" || !title.trim()) errors.push({ field: "title", message: "title is required" });
  else if (title.trim().length > 200) errors.push({ field: "title", message: "max 200 characters" });
  if (!STATUSES.includes(status)) errors.push({ field: "status", message: "must be one of " + STATUSES.join(", ") });
  return errors.length ? { ok: false, errors } : { ok: true, dto: { title: title.trim(), status } };
}

console.log(parseCreateTask({ title: "  Ship TF-107 ", isAdmin: true, id: 999 }));
console.log(parseCreateTask({ title: "", status: "blocked" }));
console.log(parseCreateTask([1, 2]));
console.log(parseCreateTask({ title: 42 }));`,
          output: `{"ok":true,"dto":{"title":"Ship TF-107","status":"todo"}}
{"ok":false,"errors":[{"field":"title","message":"title is required"},{"field":"status","message":"must be one of todo, doing, done"}]}
{"ok":false,"errors":[{"field":"body","message":"must be a JSON object"}]}
{"ok":false,"errors":[{"field":"title","message":"title is required"}]}`,
          note: "Walkthrough: <code>isAdmin</code> and <code>id</code> vanish because the DTO is built from named fields. Both errors of the second call come back together. <code>[1,2]</code> is valid JSON but not an object, which <code>typeof</code> alone would miss. In <code>project/api/src/tasks/validation.js</code> the same function throws a <code>ValidationError</code> instead of returning <code>ok: false</code>." },
        { type: "code", lang: "node", label: "smoke.mjs excerpt: validation through the real API", code: `await call("POST", "/v1/tasks", { title: "", status: "blocked", isAdmin: true });
await call("POST", "/v1/tasks", "[1,2]");
await call("GET", "/v1/tasks?limit=500&status=late");`,
          output: `POST /v1/tasks → 422 {"type":"about:blank","title":"Unprocessable Entity","status":422,"detail":"Validation failed","errors":[{"field":"title","message":"title is required"},{"field":"status","message":"must be one of todo, doing, done"}],"requestId":"…"}
POST /v1/tasks → 422 {"type":"about:blank","title":"Unprocessable Entity","status":422,"detail":"Validation failed","errors":[{"field":"body","message":"must be a JSON object"}],"requestId":"…"}
GET /v1/tasks?limit=500&status=late → 422 {"type":"about:blank","title":"Unprocessable Entity","status":422,"detail":"Validation failed","errors":[{"field":"limit","message":"integer 1-50"},{"field":"status","message":"must be one of todo, doing, done"}],"requestId":"…"}`,
          note: "Real output (<code>requestId</code> shortened). The smoke test runs with <code>MAX_PAGE_SIZE=50</code>, so the limit message comes from config (lesson 5). Malformed JSON (<code>{bad</code>) never reaches the validator: <code>express.json()</code> rejects it with 400 first." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "<code>{ ...req.body }</code> or <code>Object.assign(entity, req.body)</code>: mass assignment.",
          "Trusting TypeScript types (<code>req.body as CreateTaskDto</code>) as if they were runtime checks.",
          "<code>Number(req.query.limit)</code> without checking for <code>NaN</code>, negatives, decimals or a huge value.",
          "Returning only the first error, so users fix forms one field at a time.",
          "Validating only in the frontend.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Where and how do you validate input in an Express API?",
          short: `<p>At the edge, before the service: body, query, params and relevant headers are parsed into DTOs with only allowed fields, right types and defaults, usually with a schema library like Zod or Ajv (often as middleware per route, or a parse call in the controller). Invalid input gets a 422 (or 400) with every field error in one response. Shape checks happen at the edge; rules that need stored data (ownership, state transitions) are in the service. Validation also prevents mass assignment because I never spread the body into an entity.</p>`,
          wrong: `<p>"We use TypeScript, so the types guarantee it." Types are erased at runtime; the client can send anything.</p>`,
          followup: "400 or 422 for a validation error? How do you share the schema with the React app?" },
        { type: "exercise", kind: "guided", title: "Add a dueDate field", html: `<p>Extend <code>parseCreateTask</code> to accept an optional <code>dueDate</code> as an ISO date string (<code>"2026-12-31"</code>). Reject invalid dates and dates in the past. Keep the error list style.</p>`,
          solution: `const { title, status = "todo", dueDate } = bodyOrFail(body);
if (dueDate !== undefined) {
  const d = new Date(dueDate);
  if (typeof dueDate !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(dueDate) || Number.isNaN(d.getTime())) {
    errors.push({ field: "dueDate", message: "must be YYYY-MM-DD" });
  } else if (d < new Date(new Date().toISOString().slice(0, 10))) {
    errors.push({ field: "dueDate", message: "must not be in the past" });
  }
}
return { title: title.trim(), status, ...(dueDate !== undefined && { dueDate }) };` },
        { type: "exercise", kind: "independent", title: "Validation middleware", html: `<p>Write <code>validate(parseFn, source = "body")</code> that returns an Express middleware which runs <code>parseFn(req[source])</code> and stores the result on <code>req.dto</code>. Use it as <code>router.post("/", validate(parseCreateTask), controller.create)</code>. Why can't you write the result back into <code>req.query</code> in Express 5?</p>`,
          solution: `<pre>export const validate = (parse, source = "body") => (req, res, next) => {
  req.dto = parse(req[source]); // throws ValidationError → Express forwards it
  next();
};</pre><p>A synchronous throw inside middleware already goes to the error handler. In Express 5 <code>req.query</code> is a getter (read-only), so assigning to it doesn't stick; store parsed values on a new property like <code>req.dto</code>.</p>` },
        { type: "quiz", questions: [
          { q: "In Express 5, <code>GET /tasks?status=todo&amp;status=done</code> gives <code>req.query.status</code> =", options: ["'done'", "'todo'", "['todo', 'done']", "undefined"], answer: 2, explain: "Repeated keys become an array with the default simple parser. Check the type." },
          { q: "Mass assignment is…", options: ["Assigning many tasks at once", "Copying client-supplied fields onto an object without an allow-list", "A SQL injection variant", "Batch insert"], answer: 1, explain: "The client sets fields it shouldn't (<code>isAdmin</code>, <code>ownerId</code>)." },
          { q: "\"title ≤ 200 chars\" vs \"done tasks can't be renamed\": where do they go?", options: ["Both in the service", "Edge validation; service", "Service; edge validation", "Both in the repository"], answer: 1, explain: "Shape checks need no stored data; the rule needs the current task." },
          { q: "Why return all validation errors together?", options: ["Smaller responses", "The client can show every invalid field at once", "HTTP requires it", "It's faster"], answer: 1, explain: "Better UX and fewer round trips." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "All request input is untrusted; TypeScript types don't exist at runtime.",
          "Parse into DTOs with only allowed fields: this blocks mass assignment.",
          "Query and params are strings (or arrays); convert and range-check them.",
          "Return 422 with every field error in errors[].",
          "Shape checks at the edge; rules needing stored data in the service.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a parse function that returns a clean DTO or throws",
          "Explain and prevent mass assignment",
          "Validate query strings, including repeated keys",
          "Decide whether a check is validation or a business rule",
        ] },
        { type: "refs", links: [
          { title: "OWASP API3:2023 Broken Object Property Level Authorization", url: "https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/" },
          { title: "OWASP Input Validation Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html" },
          { title: "Express 5 API: req.query", url: "https://expressjs.com/en/5x/api.html#req.query" },
          { title: "Express: Migrating to Express 5", url: "https://expressjs.com/en/guide/migrating-5.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "error-classes",
      title: "Error classes, 404s and one error path",
      priority: "Must know",
      crash: true,
      minutes: 12,
      blocks: [
        { type: "predict", question: "What does this print?",
          code: `class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
class NotFoundError extends AppError {
  constructor(what) { super(404, what + " not found"); }
}
const e = new NotFoundError("Task 7");
console.log(e instanceof AppError, e.name, e.status);`,
          options: ["true NotFoundError 404", "true Error 404", "false Error 404", "true AppError undefined"], answer: 1,
          explain: `<code>instanceof</code> follows the class chain, so it's <code>true</code>. But <code>name</code> is inherited from <code>Error.prototype</code> and stays <code>"Error"</code> unless you set it; logs then say <code>Error: Task 7 not found</code>. TaskFlow sets <code>this.name = new.target.name</code> in the base class so every subclass gets its own name automatically.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Without error classes, every layer invents its own way to say "not found": <code>return null</code>, <code>res.status(404)</code>, <code>throw "missing"</code>. Error classes let the service say <i>what</i> went wrong in domain terms while one error handler decides <i>how</i> it looks over HTTP. Interviewers probe this with "how do you handle errors across layers?" and "operational vs programmer errors".</p>` },
        { type: "text", html: `<p>TaskFlow's <code>src/errors.js</code> defines a base <b><code>AppError</code></b> with a <code>status</code> and optional <code>errors[]</code>, plus small subclasses: <code>ValidationError</code> (422), <code>NotFoundError</code> (404), <code>ConflictError</code> (409). Services throw them; the existing <code>errorHandler</code> from Chapter 6 already reads <code>err.status</code> and <code>err.errors</code>, so it needed no change.</p>
          <ul><li><b>Operational errors</b> are expected failures in a correct program: not found, invalid input, conflict, a timeout calling another service. Answer them with a 4xx (or 502/503) and keep running.</li>
          <li><b>Programmer errors</b> are bugs: <code>TypeError: cannot read properties of undefined</code>. They have no <code>status</code>, so the handler answers a generic <b>500</b>, logs the stack, and hides details from the client.</li>
          <li><b>Wrap, don't lose:</b> <code>new AppError(502, "Billing failed", { cause: err })</code> keeps the original error in <code>err.cause</code> (standard since ES2022) for logs.</li>
          <li><b>Two kinds of 404:</b> the route doesn't exist (the <code>notFound</code> middleware) and the route exists but the task doesn't (<code>NotFoundError</code> from the service). Both end as the same Problem Details shape.</li>
          <li>An invalid id like <code>/tasks/abc</code> is answered as 404 too: that resource can't exist. (Some teams prefer 400; pick one and be consistent.)</li></ul>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like an Angular <code>ErrorHandler</code> or a React <b>error boundary</b>: components throw, one place decides what the user sees. <b>Where it breaks:</b> a React error boundary only catches render errors and shows fallback UI; the Express handler catches errors from every request and must also choose a status code, hide secrets, and log with a request id. And it only catches errors that reach <code>next(err)</code> or a rejected handler promise.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>Thrown</b><span class="chip">ValidationError (parse)</span><span class="chip">NotFoundError (service)</span><span class="chip">ConflictError (service)</span><span class="chip">SyntaxError (express.json)</span><span class="chip">TypeError (bug)</span></div><div class="lane"><b>errorHandler reads</b><span class="chip">err.status ?? 500</span><span class="chip">err.errors?</span><span class="chip">status ≥ 500 → log stack</span></div><div class="lane"><b>Client gets</b><span class="chip">422 + errors[]</span><span class="chip">404 detail</span><span class="chip">409 detail</span><span class="chip">400 detail</span><span class="chip">500, no detail</span></div></div>`,
          caption: "Every error, expected or not, flows into one handler. Errors with a status become 4xx Problem Details with a detail message; errors without one are treated as bugs: 500, stack logged on the server, no internals sent to the client." },
        { type: "code", lang: "node", label: "project/api/src/errors.js + err-demo.mjs", code: `// src/errors.js
export class AppError extends Error {
  constructor(status, message, { errors, cause } = {}) {
    super(message, { cause });
    this.name = new.target.name; // "NotFoundError", not "Error"
    this.status = status;
    if (errors) this.errors = errors;
  }
}
export class ValidationError extends AppError {
  constructor(errors) { super(422, "Validation failed", { errors }); }
}
export class NotFoundError extends AppError {
  constructor(what) { super(404, \`\${what} not found\`); }
}
export class ConflictError extends AppError {
  constructor(message) { super(409, message); }
}

// err-demo.mjs
import { AppError, NotFoundError, ValidationError } from "./src/errors.js";

const e = new NotFoundError("Task 7");
console.log(e instanceof NotFoundError, e instanceof AppError, e instanceof Error);
console.log(e.name, e.status, e.message);
console.log(e.stack.split("\\n")[0]);

try {
  JSON.parse("{oops");
} catch (cause) {
  const wrapped = new AppError(502, "Billing service sent bad JSON", { cause });
  console.log(wrapped.status, wrapped.message, "| cause:", wrapped.cause.name);
}
console.log(new ValidationError([{ field: "title", message: "title is required" }]).errors);`,
          output: `true true true
NotFoundError 404 Task 7 not found
NotFoundError: Task 7 not found
502 Billing service sent bad JSON | cause: SyntaxError
[ { field: 'title', message: 'title is required' } ]`,
          note: "Walkthrough: <code>new.target</code> is the class actually being constructed, so one line names every subclass. The stack's first line now says <code>NotFoundError</code>, which makes logs searchable. <code>cause</code> keeps the original <code>SyntaxError</code> for debugging without exposing it to clients." },
        { type: "code", lang: "node", label: "smoke.mjs excerpt: the three 4xx paths", code: `await call("PATCH", "/v1/tasks/1", { title: "Rename a done task" }); // task 1 is done
await call("GET", "/v1/tasks/abc");
await call("DELETE", "/v1/tasks/2");
await call("DELETE", "/v1/tasks/2");`,
          output: `PATCH /v1/tasks/1 → 409 {"type":"about:blank","title":"Conflict","status":409,"detail":"Task 1 is done; reopen it before editing the title","requestId":"…"}
GET /v1/tasks/abc → 404 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task abc not found","requestId":"…"}
DELETE /v1/tasks/2 → 204
DELETE /v1/tasks/2 → 404 {"type":"about:blank","title":"Not Found","status":404,"detail":"Task 2 not found","requestId":"…"}`,
          note: "Note the second DELETE: 404, not 204. DELETE is still <i>idempotent</i> (Chapter 5): the server state is the same after one or two calls; only the response differs. Some teams return 204 for both; TaskFlow reports the truth." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Throwing strings or plain objects (<code>throw { status: 404 }</code>): no stack trace, <code>instanceof Error</code> fails.",
          "Forgetting <code>this.name</code>, so every log line says <code>Error:</code>.",
          "Sending <code>err.message</code> of a 500 to the client (leaks SQL, file paths, internal hostnames).",
          "Catching an error in the service and returning <code>null</code>, so the controller has to guess what happened.",
          "Wrapping errors and dropping the original (no <code>cause</code>), losing the real reason in logs.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "How do you design error handling across layers in a Node API?",
          short: `<p>Services throw typed domain errors (an <code>AppError</code> hierarchy with a status or code: not found, validation, conflict, forbidden). Nothing catches them on the way up unless it can add context; then it wraps with <code>cause</code>. One error middleware maps them to a consistent format like Problem Details, adds the request id, and treats anything without a known type as a 500: log the stack, return a generic message. I separate operational errors (expected, handled) from programmer errors (bugs; crash-and-restart for truly unknown process state, alert on them). On Express 5, async rejections reach the handler without wrappers.</p>`,
          wrong: `<p>"try/catch in every controller and <code>res.status(500).json(err)</code>." Duplicated, inconsistent, and leaks internals.</p>`,
          followup: "Would you ever catch an error in the service? What's in the 500 response vs the log?" },
        { type: "bughunt", html: "Customer support reports a 500 page that showed <code>connect ECONNREFUSED 10.2.0.14:5432</code>. And NotFound errors are logged as 500s. Find both bugs.",
          code: `class NotFoundError extends Error {
  constructor(msg) { super(msg); this.statusCode = 404; }
}
app.use((err, req, res, next) => {
  const status = err.status || 500;
  console.error(err);
  res.status(status).json({ title: "Error", detail: err.message });
});`,
          hint: "Compare the property name set by the class with the one the handler reads. Then look at what's sent for a 500.",
          answer: `<p>1) The class sets <code>statusCode</code> but the handler reads <code>status</code>, so every <code>NotFoundError</code> becomes a 500. Use one name (or read <code>err.status ?? err.statusCode</code>, like TaskFlow does to also handle <code>express.json()</code>'s errors). 2) <code>detail: err.message</code> is sent for 5xx too, leaking an internal database address. Only include <code>detail</code> for status &lt; 500; log the full error server-side with the request id.</p>` },
        { type: "exercise", kind: "guided", title: "Add ForbiddenError", html: `<p>Chapter 10 will need "you can't edit someone else's task". Add <code>ForbiddenError</code> (403) to <code>src/errors.js</code> in one line of class body, then throw it from a fake check in <code>service.update</code> and confirm the response with <code>smoke.mjs</code>.</p>`,
          solution: `export class ForbiddenError extends AppError {
  constructor(message = "Not allowed") { super(403, message); }
}
// errorHandler needs no change: it reads err.status.` },
        { type: "exercise", kind: "independent", title: "Stable error codes", html: `<p>The React team wants to show translated messages, so they need a machine-readable code (<code>TASK_DONE_LOCKED</code>), not English text. Add an optional <code>code</code> to <code>AppError</code> and include it in Problem Details. Where should the code be chosen, and how does this relate to the RFC 9457 <code>type</code> field?</p>`,
          solution: `<p>Add <code>code</code> to the options in the <code>AppError</code> constructor and to the handler's JSON (<code>...(err.code &amp;&amp; { code: err.code })</code>). The service chooses it, because it knows the domain reason. RFC 9457 intends <code>type</code> to be a URI that identifies the problem kind (e.g. <code>https://taskflow.example/problems/task-done-locked</code>); a short <code>code</code> extension is a common, simpler alternative. Pick one and document it in the API contract.</p>` },
        { type: "quiz", questions: [
          { q: "Without setting <code>this.name</code>, a subclass error's <code>name</code> is…", options: ["The subclass name", "'Error'", "undefined", "'AppError'"], answer: 1, explain: "It's inherited from Error.prototype." },
          { q: "Which is a programmer error?", options: ["Task not found", "Invalid email", "TypeError reading undefined.title", "Upstream timeout"], answer: 2, explain: "A bug: fix the code; respond 500 and alert." },
          { q: "What should a 500 Problem Details response include?", options: ["The stack trace", "err.message", "Generic title + requestId", "The SQL query"], answer: 2, explain: "Details go to logs, linked by requestId." },
          { q: "<code>{ cause: err }</code> in the Error constructor…", options: ["Is a TaskFlow invention", "Is standard (ES2022) and keeps the original error", "Only works in browsers", "Replaces the message"], answer: 1, explain: "Standard <code>Error.prototype.cause</code>." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "A small AppError hierarchy lets services speak in domain errors.",
          "Set name via new.target.name; keep the original via cause.",
          "One handler maps errors to HTTP; unknown errors are 500 with no details.",
          "Operational errors are handled; programmer errors are bugs to fix and alert on.",
          "Route-not-found and resource-not-found both end in the same 404 shape.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write an error class hierarchy with status, name and cause",
          "Explain operational vs programmer errors",
          "Make sure 5xx responses leak nothing",
          "Trace any error from service to Problem Details response",
        ] },
        { type: "refs", links: [
          { title: "MDN: Error() constructor (options.cause)", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/Error" },
          { title: "MDN: new.target", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/new.target" },
          { title: "Express: Error handling", url: "https://expressjs.com/en/guide/error-handling.html" },
          { title: "RFC 9457: Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/rfc/rfc9457" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "pagination-filtering",
      title: "Pagination and filtering in the service and repository",
      priority: "Should know",
      crash: false,
      minutes: 12,
      blocks: [
        { type: "predict", question: "Page size 2. The client asks for 2 rows, gets exactly 2. Does a next page exist?",
          code: `rows = repo.list({ limit: 2 })   // → [task1, task2]
nextCursor = ???`,
          options: ["Yes, always when the page is full", "No", "You can't tell without asking for more", "Only if total > 2, so run COUNT(*) every time"], answer: 2,
          explain: `A full page doesn't prove more rows exist: there may be exactly 2 tasks. The cheap trick is to ask the repository for <b><code>limit + 1</code></b> rows: if you get the extra one, there's a next page; return only <code>limit</code> rows. No <code>COUNT(*)</code> needed.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Chapter 5 designed the contract: <code>{ data, page: { limit, nextCursor } }</code>. Now you implement it. "Return everything" works with 10 tasks and falls over with 100 000 (memory, JSON size, slow React rendering). Interviewers ask offset vs cursor, and the details: stable ordering, the <code>limit + 1</code> trick, and capping the page size.</p>` },
        { type: "text", html: `<p>TaskFlow uses <b>cursor pagination</b>: the cursor marks "the last item I saw", here the last task id. The next page is "tasks with <code>id &gt;</code> cursor, in id order". Who does what:</p>
          <ul><li><b>Controller/validation:</b> <code>limit</code> is an integer from 1 to <code>MAX_PAGE_SIZE</code> (default 20), <code>status</code> is a known value, <code>cursor</code> is a single string.</li>
          <li><b>Service:</b> decodes the cursor, asks the repo for <code>limit + 1</code>, builds <code>nextCursor</code> from the last returned row. The cursor is <b>opaque</b>: base64url of <code>{"id":2}</code>. Clients pass it back unchanged and must not build it, so you can later change it (e.g. to <code>{createdAt, id}</code>) without breaking them. Opaque doesn't mean secret; anyone can decode base64.</li>
          <li><b>Repository:</b> filter + order + limit. With a database that's <code>WHERE status = ? AND id &gt; ? ORDER BY id LIMIT ?</code> (Chapter 8, with an index).</li></ul>
          <p>Filtering and pagination must agree: the cursor is applied <i>after</i> the filter, and the client must send the same filter with the next cursor. A bad cursor is a 422, not a 500.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's the backend half of an infinite scroll or a TanStack Query <code>useInfiniteQuery</code>: <code>getNextPageParam: (last) =&gt; last.page.nextCursor</code>. <b>Where it breaks:</b> the UI only stores the token; the server must guarantee a stable order and that a cursor still works after rows are inserted or deleted, which offset pagination can't.</p>` },
        { type: "stepper", title: "Paging 3 tasks with limit=2", note: "Follow the limit + 1 trick and the cursor across two requests.",
          steps: [
            { label: "Page 1 request", html: "<code>GET /v1/tasks?limit=2</code>. No cursor → <code>afterId = 0</code>.", lanes: { Client: ["limit=2"], Service: ["afterId 0, ask 3"], Repository: [] } },
            { label: "Repo returns 3", html: "Repository scans in id order and stops after 3 rows: tasks 1, 2, 3.", lanes: { Client: [], Service: ["got 3 > 2"], Repository: ["1", "2", "3"] } },
            { label: "Trim + cursor", html: "Service returns tasks 1–2 and <code>nextCursor = base64url({id:2}) = eyJpZCI6Mn0</code>.", lanes: { Client: ["data [1,2]", "next eyJpZCI6Mn0"], Service: ["slice(0,2)"], Repository: [] } },
            { label: "Page 2 request", html: "<code>GET /v1/tasks?limit=2&amp;cursor=eyJpZCI6Mn0</code> → <code>afterId = 2</code>.", lanes: { Client: ["cursor"], Service: ["afterId 2, ask 3"], Repository: [] } },
            { label: "Last page", html: "Repo returns only task 3. 1 ≤ 2, so <code>nextCursor = null</code>: the client stops.", lanes: { Client: ["data [3]", "next null"], Service: ["1 ≤ 2 → null"], Repository: ["3"] } },
          ] },
        { type: "code", lang: "js", run: true, label: "Runnable: limit + 1 cursor paging over an array (pure JS)", code: `const tasks = [1, 2, 3, 4, 5].map((id) => ({ id, status: id % 2 ? "todo" : "done" }));

function repoList({ status, afterId, limit }) {
  return tasks.filter((t) => t.id > afterId && (!status || t.status === status)).slice(0, limit);
}

function listPage({ status, cursor = 0, limit }) {
  const rows = repoList({ status, afterId: cursor, limit: limit + 1 });
  const data = rows.slice(0, limit);
  return { ids: data.map((t) => t.id), nextCursor: rows.length > limit ? data.at(-1).id : null };
}

let page = listPage({ limit: 2 });
console.log("all:", page);
page = listPage({ limit: 2, cursor: page.nextCursor });
console.log("all:", page);
page = listPage({ limit: 2, cursor: page.nextCursor });
console.log("all:", page);
console.log("todo:", listPage({ status: "todo", limit: 3 }));`,
          output: `all: {"ids":[1,2],"nextCursor":2}
all: {"ids":[3,4],"nextCursor":4}
all: {"ids":[5],"nextCursor":null}
todo: {"ids":[1,3,5],"nextCursor":null}`,
          note: "Walkthrough: the cursor here is a plain id to keep it readable; the real service wraps it in base64url JSON. The last line shows the edge case from the puzzle: exactly 3 todo tasks with limit 3 → no false 'next page'." },
        { type: "code", lang: "node", label: "project/api/src/tasks/service.js (list) + smoke.mjs output", code: `async list({ status, cursor, limit }) {
  const afterId = cursor ? decodeCursor(cursor) : 0;
  const rows = await repo.list({ status, afterId, limit: limit + 1 }); // one extra row tells us if there is a next page
  const data = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? encodeCursor(data.at(-1).id) : null;
  return { data, page: { limit, nextCursor } };
},

// Opaque cursor: clients pass it back, they must not build or parse it.
const encodeCursor = (id) => Buffer.from(JSON.stringify({ id })).toString("base64url");
function decodeCursor(cursor) {
  try {
    const { id } = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (Number.isInteger(id) && id >= 0) return id;
  } catch {}
  throw new ValidationError([{ field: "cursor", message: "invalid cursor" }]);
}`,
          output: `GET /v1/tasks?limit=2 → 200 {"data":[{"id":1,"title":"Write TF-107","status":"todo","createdAt":"…"},{"id":2,"title":"Split layers","status":"todo","createdAt":"…"}],"page":{"limit":2,"nextCursor":"eyJpZCI6Mn0"}}
GET /v1/tasks?limit=2&cursor=eyJpZCI6Mn0 → 200 {"data":[{"id":3,"title":"Add cursor paging","status":"todo","createdAt":"…"}],"page":{"limit":2,"nextCursor":null}}
GET /v1/tasks?cursor=nope → 422 {"type":"about:blank","title":"Unprocessable Entity","status":422,"detail":"Validation failed","errors":[{"field":"cursor","message":"invalid cursor"}],"requestId":"…"}`,
          note: "Real output from <code>node smoke.mjs</code> (timestamps and request ids shortened). <code>base64url</code> is URL-safe (no <code>+ / =</code>), so the cursor needs no extra encoding in a query string." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "No maximum page size: <code>?limit=1000000</code> loads the whole table.",
          "Paginating without a stable, unique order (e.g. <code>ORDER BY createdAt</code> alone, with ties) so rows repeat or vanish between pages.",
          "Using a full page as proof of a next page, giving a final empty page.",
          "Running <code>COUNT(*)</code> on every request for a 'total' nobody needs (expensive on big tables).",
          "Letting a malformed cursor throw a 500.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "Implement pagination for GET /tasks. Offset or cursor, and how exactly?",
          short: `<p>Cursor for feeds and large or changing tables: order by a unique, indexed key (or a tie-broken pair like <code>createdAt, id</code>), the cursor encodes the last key, the query is <code>WHERE key &gt; cursor ORDER BY key LIMIT n+1</code>, and the extra row tells me if <code>nextCursor</code> is needed. Validate and cap <code>limit</code>, keep the cursor opaque, return 422 on a bad cursor. Offset is fine for small admin tables where users jump to page 7; it gets slow with big offsets and skips or repeats rows when data changes.</p>`,
          wrong: `<p>"Return the total count and page numbers always." Works for small data; on large tables both COUNT and big OFFSETs get slow, and inserts shift pages.</p>`,
          followup: "How would you paginate by createdAt descending when two tasks have the same timestamp?" },
        { type: "exercise", kind: "guided", title: "Add a ?q= title search", html: `<p>Add an optional <code>q</code> query parameter (1–100 chars) that filters tasks whose title contains it, case-insensitive. Validate it in <code>parseListQuery</code>, pass it through the service, and apply it in the repository's <code>list</code>. Check that paging still works with the filter.</p>`,
          solution: `// validation.js
if (q !== undefined && (typeof q !== "string" || q.length < 1 || q.length > 100)) errors.push({ field: "q", message: "1-100 characters" });
return { limit: n, status, cursor, q };
// service.list: pass q through → repo.list({ status, q, afterId, limit: limit + 1 })
// repository.list
if (q && !t.title.toLowerCase().includes(q.toLowerCase())) continue;` },
        { type: "exercise", kind: "independent", title: "Newest first", html: `<p>The React list should show newest tasks first. Change the ordering to descending id. What changes in the repository's condition, in the cursor, and does the <code>limit + 1</code> trick still work?</p>`,
          solution: `<p>The repository iterates newest-first and the condition becomes <code>id &lt; beforeId</code> (start with no upper bound when there's no cursor). The cursor still holds the last id returned, now the smallest on the page. <code>limit + 1</code> works unchanged, because it only depends on "is there one more row in this order". If ordering were by <code>createdAt</code>, the cursor must hold <code>{createdAt, id}</code> to break ties.</p>` },
        { type: "quiz", questions: [
          { q: "Why fetch <code>limit + 1</code> rows?", options: ["To pre-cache the next page", "To know whether a next page exists without COUNT", "Off-by-one bug", "Databases need it"], answer: 1, explain: "The extra row is never returned; it only decides nextCursor." },
          { q: "An opaque cursor means…", options: ["Encrypted", "The client treats it as a token and doesn't build or parse it", "A random UUID", "Stored server-side"], answer: 1, explain: "Opaque ≠ secret. base64 is not encryption." },
          { q: "A client sends a garbage cursor. Correct response?", options: ["500", "200 with first page", "422/400 with a cursor error", "404"], answer: 2, explain: "It's invalid input." },
          { q: "Cursor pagination needs the ordering key to be…", options: ["A string", "Unique (or tie-broken) and stable", "A UUIDv4", "Encrypted"], answer: 1, explain: "Otherwise rows repeat or disappear across pages." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Validate and cap limit; default page size from config.",
          "Fetch limit + 1 to compute nextCursor; return only limit rows.",
          "Cursor = last key seen, opaque to clients, validated on the way back in.",
          "Order by a unique, stable key; tie-break when sorting by time.",
          "Filters apply before the cursor and must be repeated on every page.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Implement cursor pagination with limit + 1",
          "Encode and safely decode an opaque cursor",
          "Combine filters with pagination",
          "Explain offset vs cursor trade-offs with examples",
        ] },
        { type: "refs", links: [
          { title: "Node.js: Buffer encodings (base64url)", url: "https://nodejs.org/api/buffer.html#buffers-and-character-encodings" },
          { title: "PostgreSQL: LIMIT and OFFSET", url: "https://www.postgresql.org/docs/current/queries-limit.html" },
          { title: "OWASP API4:2023 Unrestricted Resource Consumption", url: "https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "config-project-b",
      title: "Config validation at startup + Project B assembled",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "<code>.env</code> has <code>PORT=3OOO</code> (letter O, not zero). Old code: <code>app.listen(Number(process.env.PORT) || 3000)</code>. What happens in production?",
          code: `const port = Number(process.env.PORT) || 3000; // Number("3OOO") → NaN
app.listen(port);`,
          options: ["Crash at startup", "Listens on 3000 silently, not the port the load balancer expects", "Listens on a random port", "Throws on the first request"], answer: 1,
          explain: `<code>NaN || 3000</code> is <code>3000</code>. The app starts "fine" on the wrong port, health checks fail, and someone loses an hour. A <b>silent fallback</b> hides config mistakes. Validate config at startup and refuse to start: <b>fail fast</b>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Config errors (typos, missing variables, wrong types) are among the most common causes of failed deployments. Finding them at startup, with a clear message, is far cheaper than finding them at 2 a.m. when the first request reads <code>undefined</code>. It's also part of every "production-ready Node app" answer (Chapter 14 goes further).</p>` },
        { type: "text", html: `<p><code>src/config.js</code> exports <code>loadConfig(env = process.env)</code>. It reads every setting <b>once</b>, converts types, checks ranges and allowed values, collects <b>all</b> problems, and throws one error listing them. It returns a frozen object, so nothing changes config at runtime. The rest of the code receives <code>config</code> as an argument and never reads <code>process.env</code> directly.</p>
          <ul><li><code>server.js</code> catches the error, prints it, and exits with code 1 (Chapter 3: non-zero exit = failure), so Docker/Kubernetes/systemd sees a failed start.</li>
          <li>Taking <code>env</code> as a parameter makes it testable: <code>loadConfig({ PORT: "abc" })</code> without touching the real environment.</li>
          <li>Secrets (DB passwords, JWT keys from Chapter 10) are config too: required in production, never logged, never committed (Chapter 4).</li>
          <li>Libraries like <b>Zod</b> or <b>envalid</b> do the same with less code; the idea is what matters.</li></ul>
          <p><b>Project B</b> is now complete: <code>createApp({ config, taskRepo })</code> wires repository → service → controller → router. Passing <code>taskRepo</code> in is the seam Chapter 8 uses to plug in SQLite, and Chapter 12 to plug in test data.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Angular's <code>environment.ts</code> or Vite's <code>import.meta.env</code>. <b>Where it breaks:</b> frontend env values are baked into a public bundle at build time, so they're never secret. Backend config is read at runtime from the server's environment, can hold real secrets, and can differ per deployment of the same build.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>server.js</b><span class="chip">loadConfig(process.env)</span><span class="chip">invalid → print + exit(1)</span><span class="chip">createApp({ config })</span><span class="chip">listen(config.port)</span></div><div class="lane"><b>createApp()</b><span class="chip">repo = createInMemoryTaskRepo()</span><span class="chip">service = createTaskService(repo)</span><span class="chip">controller = createTaskController(service, config)</span><span class="chip">app.use('/v1/tasks', createTasksRouter(controller))</span></div><div class="lane"><b>src/tasks/</b><span class="chip">routes.js</span><span class="chip">controller.js</span><span class="chip">validation.js</span><span class="chip">service.js</span><span class="chip">repository.js</span></div></div>`,
          caption: "Startup order for Project B: validate config first, then build each layer and hand it to the one above (composition root). One feature folder holds all task files; cross-cutting code (errors, middleware, config) sits at src/ level." },
        { type: "code", lang: "node", label: "project/api/src/config.js + server.js", code: `// src/config.js
export function loadConfig(env = process.env) {
  const errors = [];
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) errors.push(\`PORT must be an integer 0-65535, got "\${env.PORT}"\`);
  const nodeEnv = env.NODE_ENV ?? "development";
  if (!["development", "test", "production"].includes(nodeEnv)) errors.push(\`NODE_ENV must be development, test or production, got "\${nodeEnv}"\`);
  const maxPageSize = Number(env.MAX_PAGE_SIZE ?? 100);
  if (!Number.isInteger(maxPageSize) || maxPageSize < 1 || maxPageSize > 1000) errors.push(\`MAX_PAGE_SIZE must be an integer 1-1000, got "\${env.MAX_PAGE_SIZE}"\`);
  if (errors.length) throw new Error("Invalid config:\\n  " + errors.join("\\n  "));
  return Object.freeze({ port, nodeEnv, maxPageSize });
}

// src/server.js
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1); // fail fast: never start half-configured
}

createApp({ config }).listen(config.port, (err) => {
  if (err) throw err;
  console.log(\`TaskFlow API on http://localhost:\${config.port} (\${config.nodeEnv})\`);
});`,
          output: `$ PORT=abc NODE_ENV=prod node src/server.js
Invalid config:
  PORT must be an integer 0-65535, got "abc"
  NODE_ENV must be development, test or production, got "prod"
$ echo $?
1`,
          note: "Real output (Git Bash on Windows; in PowerShell set <code>$env:PORT='abc'</code> first). Both problems are reported in one go. <code>Number(\"\")</code> is <code>0</code>, so an empty <code>PORT=</code> would pass as port 0 (random port); a stricter version would reject empty strings too." },
        { type: "code", lang: "node", label: "project/api/src/app.js: the composition root", code: `import express from "express";
import { loadConfig } from "./config.js";
import { requestId } from "./middleware/requestId.js";
import { logger } from "./middleware/logger.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import { createInMemoryTaskRepo } from "./tasks/repository.js";
import { createTaskService } from "./tasks/service.js";
import { createTaskController } from "./tasks/controller.js";
import { createTasksRouter } from "./tasks/routes.js";

// Builds the app without listening. Dependencies are passed in, so tests (ch12) and SQLite (ch08) can swap the repo.
export function createApp({ config = loadConfig(), taskRepo = createInMemoryTaskRepo() } = {}) {
  const tasks = createTaskController(createTaskService(taskRepo), config);

  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);
  app.use(logger);
  app.use(express.json({ limit: "100kb" }));
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.use("/v1/tasks", createTasksRouter(tasks));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}`,
          output: `POST /v1/tasks → 201 {"id":1,"title":"Write TF-107","status":"todo","createdAt":"…"}
PATCH /v1/tasks/1 → 200 {"id":1,"title":"Write TF-107","status":"done","createdAt":"…"}
GET /v1/tasks?status=done → 200 {"data":[{"id":1,"title":"Write TF-107","status":"done","createdAt":"…"}],"page":{"limit":20,"nextCursor":null}}`,
          note: "Excerpt of <code>cd project/api &amp;&amp; node smoke.mjs</code> (15 calls in total, covering every status code in this chapter). Run <code>npm run dev</code> to try it with curl or the React app later. Each layer is a factory function; <code>createApp</code> is the only place that knows how they fit together." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "<code>process.env.X || default</code> everywhere: typos silently fall back.",
          "Reading <code>process.env</code> deep inside services, so config is scattered and untestable.",
          "Validating config lazily on first use instead of at startup.",
          "Logging the whole config object, including secrets.",
          "Starting the server and then discovering the DB URL is missing on the first request.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "How do you manage configuration in a Node service?",
          short: `<p>Twelve-factor style: config comes from environment variables (a <code>.env</code> file only for local dev, loaded with <code>--env-file</code> or <code>process.loadEnvFile</code>). One module reads it once at startup, converts types, validates required values and ranges with a schema, and exits non-zero with every problem listed if anything is wrong. The result is a frozen object injected into the app, so nothing else reads <code>process.env</code>. Secrets come from a secret manager or the platform, are never committed or logged, and the same build runs in every environment with different config.</p>`,
          wrong: `<p>"<code>process.env.DB_URL || 'localhost'</code>." A silent default in production points the app at the wrong place instead of failing loudly.</p>`,
          followup: "How would you rotate a secret without downtime?" },
        { type: "exercise", kind: "guided", title: "Require DATABASE_URL in production", html: `<p>Chapter 8 needs a database path. Add <code>DATABASE_URL</code> to <code>loadConfig</code>: optional in development/test (default <code>":memory:"</code>), <b>required</b> when <code>NODE_ENV=production</code>. Make sure the error message never prints the value itself (it may contain a password).</p>`,
          solution: `const databaseUrl = env.DATABASE_URL ?? (nodeEnv === "production" ? undefined : ":memory:");
if (!databaseUrl) errors.push("DATABASE_URL is required in production");
// never echo env.DATABASE_URL into the message: it may include credentials
return Object.freeze({ port, nodeEnv, maxPageSize, databaseUrl });` },
        { type: "exercise", kind: "independent", title: "Prove the layers with a fake repo", html: `<p>In a scratch script, call <code>createApp({ config, taskRepo: fakeRepo })</code> where <code>fakeRepo.findById</code> always returns <code>{ id: 1, title: "Fake", status: "done" }</code>, start it on port 0 and request <code>GET /v1/tasks/1</code> and <code>PATCH /v1/tasks/1</code> with a new title. What do you expect, and which files did you <i>not</i> touch?</p>`,
          solution: `<p><code>GET</code> returns the fake task (200). <code>PATCH</code> with a title returns 409 because the service rule runs against the fake data. You didn't touch routes, controller, service, validation or error handling: only the repository was swapped. That is the whole point of injecting it, and exactly how Chapter 12's integration tests and Chapter 8's SQLite repo plug in.</p>` },
        { type: "quiz", questions: [
          { q: "<code>Number('3OOO') || 3000</code> is…", options: ["3", "NaN", "3000", "It throws"], answer: 2, explain: "NaN is falsy, so the fallback hides the typo." },
          { q: "Why does <code>loadConfig</code> take <code>env</code> as a parameter?", options: ["Speed", "Testable without changing process.env", "Required by Node", "To encrypt it"], answer: 1, explain: "Pass any object in a test." },
          { q: "Best exit code when config is invalid?", options: ["0", "1 (non-zero)", "No exit; keep running with defaults", "404"], answer: 1, explain: "Non-zero tells the orchestrator the start failed." },
          { q: "What's the composition root in Project B?", options: ["server.js listen()", "createApp(), where layers are wired together", "routes.js", "errors.js"], answer: 1, explain: "The one place that knows how repo, service, controller and router fit." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Read config once, validate everything, fail fast with exit code 1.",
          "No silent fallbacks for values that must be right in production.",
          "Inject a frozen config object; don't read process.env deep in the code.",
          "createApp() is the composition root: repo → service → controller → router.",
          "Injected repo = the seam for SQLite (ch08) and tests (ch12).",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a config loader that reports all problems and exits non-zero",
          "Run project/api and its smoke test",
          "Swap the repository without touching other layers",
          "Explain the full TaskFlow request path from route to repository",
        ] },
        { type: "refs", links: [
          { title: "Node.js: process.env", url: "https://nodejs.org/api/process.html#processenv" },
          { title: "Node.js: --env-file", url: "https://nodejs.org/api/cli.html#--env-filefile" },
          { title: "Node.js: process.exit()", url: "https://nodejs.org/api/process.html#processexitcode" },
          { title: "Object.freeze() (MDN)", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/freeze" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "The four layers and their jobs?", a: "Route (wiring) → controller (HTTP in/out, validation) → service (business rules) → repository (data access)." },
    { q: "Why must the service not see req/res?", a: "So rules work from any entry point (HTTP, CLI, queue) and are testable without HTTP." },
    { q: "Dependency injection without a framework?", a: "Factory functions that receive their dependencies: <code>createTaskService(repo)</code>, wired in <code>createApp()</code>." },
    { q: "What is a DTO?", a: "A plain object with exactly the fields one operation accepts, built from validated input." },
    { q: "Mass assignment?", a: "Copying client fields onto an entity without an allow-list (<code>{...req.body}</code>), letting clients set <code>isAdmin</code>, <code>id</code>, <code>ownerId</code>. OWASP API3." },
    { q: "Express 5 <code>?status=a&amp;status=b</code>?", a: "<code>req.query.status = ['a','b']</code>. Query values are strings or arrays; validate types." },
    { q: "Validation vs business rule?", a: "Validation = input shape (needs no stored data). Business rule = needs domain state (\"done tasks can't be renamed\") → service." },
    { q: "Why <code>this.name = new.target.name</code>?", a: "Otherwise subclass errors are named 'Error' in logs and stacks." },
    { q: "Operational vs programmer error?", a: "Operational: expected (404, 422, timeout) → handle. Programmer: bug (TypeError) → 500, log, fix, alert." },
    { q: "What does a 500 response contain?", a: "Generic title, status, requestId. No message, stack or SQL; details go to logs." },
    { q: "The limit + 1 trick?", a: "Fetch one extra row; if present there's a next page. Return only <code>limit</code> rows. No COUNT needed." },
    { q: "Opaque cursor?", a: "Token the client passes back unchanged (e.g. base64url JSON). Not secret; lets the server change its format." },
    { q: "Fail fast config?", a: "Validate all env at startup, list every problem, exit 1. No silent <code>|| default</code> for must-be-right values." },
    { q: "Composition root?", a: "The one place that builds and wires the layers: <code>createApp({ config, taskRepo })</code>." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "What's the difference between a controller and a service?",
      short: `<p>The controller is the HTTP adapter: it reads params, query and body, validates them, calls the service and sets status codes and headers. The service holds business rules and works with plain objects, with no <code>req</code> or <code>res</code>, so the same rules serve HTTP, CLIs, jobs and tests.</p>` },
    { level: "Beginner", priority: "Must know", q: "A client sends <code>{\"title\":\"x\",\"role\":\"admin\"}</code> to create a task and the role gets saved. What's the bug and the fix?",
      short: `<p>Mass assignment: the code spreads or assigns <code>req.body</code> straight into the entity. Fix: parse input into a DTO with an allow-list of fields (<code>{ title, status }</code>), ideally with a schema library, and set sensitive fields (owner, role, id) only on the server side.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Walk me through what happens when a service throws NotFoundError in your Express 5 app.",
      short: `<p>The service's promise rejects; the async controller's promise rejects too; Express 5 catches the rejected handler promise and calls <code>next(err)</code>. The router skips normal middleware to the 4-argument error handler, which reads <code>err.status</code> (404), builds a Problem Details body with the message and request id, and sends <code>application/problem+json</code>. No try/catch in between. In Express 4 I'd need an async wrapper.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Design GET /tasks with filtering by status and pagination. What do you validate and how do you paginate?",
      short: `<p>Validate <code>status</code> against the enum (and reject arrays from repeated keys), <code>limit</code> as an integer 1–max with a default, <code>cursor</code> as one opaque string. The service decodes the cursor, asks the repo for <code>limit + 1</code> rows with <code>WHERE status = ? AND id &gt; ? ORDER BY id</code>, returns <code>limit</code> rows and a <code>nextCursor</code> if the extra row came back. Bad cursor = 422. Index <code>(status, id)</code> in the database.</p>`,
      wrong: `<p>"Load all tasks and slice in JavaScript." Works in a demo, not with 100k rows.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Your API started on the wrong port in production because of a typo in PORT. How do you prevent this class of bug?",
      short: `<p>Central config loader run at startup: parse and validate every variable with types and ranges, no silent <code>||</code> fallbacks for production-critical values, report every problem at once, exit non-zero so the deployment fails visibly. Inject the frozen config; never read <code>process.env</code> elsewhere. Add a readiness check so the orchestrator won't route traffic to an instance that isn't healthy.</p>` },
    { level: "Senior", priority: "Must know", q: "Where do validation, authorization and business rules each live, and why?",
      short: `<p>Validation of input shape at the edge (controller or validation middleware), because it needs only the request. Authentication in middleware (who is calling). Coarse authorization (role can access this route) in middleware; fine-grained, data-dependent authorization (owner of this task) in the service, because it needs the loaded resource and must apply on every entry point. Business rules in the service. The repository only does data access, though database constraints back up critical rules (unique, foreign keys) against races.</p>`,
      wrong: `<p>"All checks in middleware." Ownership checks need the resource, and middleware is skipped by non-HTTP callers.</p>` },
    { level: "Senior", priority: "Advanced awareness", q: "When is layered architecture the wrong choice for a Node service?",
      short: `<p>For tiny services, proxies or scripts with no domain rules: four files per endpoint add indirection and slow everyone down. Also when layers become pass-throughs (controller → service → repo all one-liners): that's ceremony, not design. I start with routes + one module, extract a service when rules or a second entry point appear, and a repository when storage needs to be swappable or tested. Structure should follow change, not a template.</p>` },
  ],
});
