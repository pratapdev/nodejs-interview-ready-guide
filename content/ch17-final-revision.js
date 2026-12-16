// Chapter 17 — Question Bank, Mock Interviews & Final Revision
(() => {
  // Bank question helper: topic, level, question, spoken answer, common wrong answer, follow-up.
  const Q = (topic, level, q, short, wrong, followup) => ({ topic, level, q, short: `<p>${short}</p>`, wrong: wrong ? `<p>${wrong}</p>` : undefined, followup: followup ? `<p>${followup}</p>` : undefined });

  // ───────────── Fundamentals bank (52)
  const FUNDAMENTALS = [
    // JavaScript
    Q("JavaScript", "Beginner", "What is a closure, and where do you use one in a Node backend?", "A closure is a function that keeps access to the variables of the scope it was created in, even after that scope has returned. In a backend I use them all the time: Express middleware factories like <code>rateLimit({ max })</code> return a function that closes over its options, and the TaskFlow layers are factories that close over their repository. The trade-off: anything a long-lived closure references can't be garbage collected, which is a classic leak source.", "\"A closure is a function inside a function.\" That describes the syntax, not the behaviour: the point is the captured scope that outlives the call.", "How can a closure cause a memory leak?"),
    Q("JavaScript", "Beginner", "<code>let</code> vs <code>const</code> vs <code>var</code>?", "<code>var</code> is function-scoped and hoisted as <code>undefined</code>; <code>let</code> and <code>const</code> are block-scoped and sit in the temporal dead zone until declared. <code>const</code> stops re-assignment of the binding, not mutation of the object. I default to <code>const</code>, use <code>let</code> when I really re-assign, and never <code>var</code> in new code.", "\"const makes the object immutable.\" No: <code>const task = {}; task.done = true</code> works. Use <code>Object.freeze</code> (shallow) for that."),
    Q("JavaScript", "Intermediate", "How does <code>this</code> work, and why do arrow functions matter for callbacks?", "<code>this</code> is decided by how a normal function is called: method call, plain call (undefined in strict mode), <code>new</code>, or <code>call/apply/bind</code>. Arrow functions don't have their own <code>this</code>; they use the one from the surrounding scope. That's why passing <code>service.create</code> as a bare callback loses <code>this</code>, and why factories with closures (no <code>this</code> at all) avoid the whole problem.", "\"this is the object the function was defined in.\" For normal functions it depends on the call site, not the definition."),
    Q("JavaScript", "Beginner", "Value vs reference: what happens when you pass an object to a function and change it?", "Primitives are copied; objects are passed as a copy of the reference, so both names point at the same object and a mutation is visible to the caller. In a backend that bites when a repository returns its internal object and a controller mutates it; that's why the TaskFlow repo returns copies. <code>structuredClone</code> gives a deep copy; spread is shallow.", "\"JavaScript passes objects by reference.\" Close, but re-assigning the parameter doesn't change the caller's variable; it's a copied reference."),
    Q("JavaScript", "Intermediate", "Promise.all vs allSettled vs race vs any?", "<code>all</code> resolves with every value or rejects on the first rejection. <code>allSettled</code> waits for everything and gives status/value/reason for each, good for best-effort fan-out. <code>race</code> settles with the first one to settle either way, the classic timeout pattern. <code>any</code> resolves with the first success and rejects with an AggregateError only if all fail, good for redundant mirrors.", "\"Promise.all cancels the others when one fails.\" It doesn't cancel anything; the other operations keep running. Cancellation needs an AbortSignal."),
    Q("JavaScript", "Intermediate", "Sequential vs parallel awaits: what's wrong with <code>for (const id of ids) await getUser(id)</code>?", "Each request waits for the previous one, so 20 calls of 50 ms take about a second. If they're independent, start them together with <code>Promise.all(ids.map(getUser))</code>. But unbounded parallelism can overload a database or an API, so for big lists I use a concurrency limit, for example 5 at a time.", "\"Always use Promise.all, it's faster.\" Not with 10,000 items: you open 10,000 connections at once. Sequential is right when order or rate matters."),
    Q("JavaScript", "Intermediate", "What happens to an error thrown inside an <code>async</code> function nobody awaits?", "It becomes a rejected promise. If nothing handles it, Node emits <code>unhandledRejection</code>, and since Node 15 the default is to crash the process. That's correct behaviour: the fix is to await or attach <code>.catch</code>, and to have a top-level handler that logs and exits so the orchestrator restarts a clean process.", "\"The try/catch around the call will catch it.\" Only if you <code>await</code> inside the try."),
    Q("JavaScript", "Beginner", "<code>==</code> vs <code>===</code>, and <code>null</code> vs <code>undefined</code>?", "<code>===</code> compares without type coercion, so I use it everywhere; the one common exception is <code>x == null</code> to mean null-or-undefined. <code>undefined</code> means not set; <code>null</code> is an explicit 'no value'. In JSON APIs <code>undefined</code> properties disappear from <code>JSON.stringify</code>, while <code>null</code> is kept, which matters for PATCH semantics.", null),
    // Node core / event loop
    Q("Node core", "Beginner", "What is Node.js, really?", "Node is a runtime that runs JavaScript outside the browser: Google's V8 engine executes the JS, and libuv gives it an event loop plus non-blocking I/O for files, network, timers and DNS. It's not a language and not a framework. Its sweet spot is I/O-heavy services like APIs and real-time servers, because one process can juggle thousands of waiting connections.", "\"Node is a JavaScript framework.\" Express is a framework; Node is the runtime underneath."),
    Q("Event loop", "Beginner", "Is Node single-threaded?", "Your JavaScript runs on one main thread in the usual model, so only one callback runs at a time. But Node itself uses more threads: libuv has a worker pool (4 by default) for things like file system calls, DNS lookup, some crypto and zlib, and you can start worker threads yourself. Network sockets mostly use OS async APIs, not threads. So: single-threaded JavaScript, multi-threaded runtime.", "\"Yes, everything is one thread\" or the opposite, \"async functions run on other threads.\" Both are wrong."),
    Q("Event loop", "Intermediate", "Walk me through the event loop phases.", "After the main script runs, the loop cycles through phases: <b>timers</b> (expired setTimeout/setInterval), <b>pending callbacks</b>, internal idle/prepare, <b>poll</b> (wait for and run I/O callbacks), <b>check</b> (setImmediate), and <b>close callbacks</b>. Between each callback Node drains the <code>process.nextTick</code> queue and then the promise microtask queue. The practical point: a long synchronous callback stalls every phase.", "Listing microtasks as a phase. They aren't a phase; they drain between callbacks."),
    Q("Event loop", "Intermediate", "<code>process.nextTick</code> vs <code>setImmediate</code> vs <code>setTimeout(fn, 0)</code>?", "<code>nextTick</code> runs right after the current operation, before promise callbacks in CommonJS code, and can starve the loop if it recurses. <code>setImmediate</code> runs in the check phase after poll. <code>setTimeout(fn, 0)</code> runs in the timers phase after at least 1 ms. At top level timeout vs immediate order isn't guaranteed; inside an I/O callback immediate always comes first.", "\"nextTick runs on the next loop iteration.\" The name is misleading: it runs before the loop continues at all."),
    Q("Event loop", "Intermediate", "Does <code>async/await</code> make CPU-heavy code non-blocking?", "No. <code>await</code> only gives control back while you wait on something that is already async, like I/O. A 2-second loop inside an async function still blocks the main thread for 2 seconds and every other request waits. Fixes: move it to a worker thread or a job queue, split it into chunks, or use a native async API.", "\"Wrap it in a Promise and it runs in the background.\" The executor runs synchronously on the same thread."),
    Q("Event loop", "Senior", "How do you detect that the event loop is blocked in production?", "Measure event-loop delay with <code>perf_hooks.monitorEventLoopDelay</code> or <code>eventLoopUtilization</code> and export it as a metric; alert on p99. Correlate with latency on all routes rising together, which is the signature of blocking rather than one slow dependency. Then take a CPU profile (<code>--cpu-prof</code> or the inspector) to find the hot synchronous function.", "\"Look at CPU usage.\" A blocked loop often shows one core at 100% but low overall CPU on a multi-core box."),
    Q("Node core", "Intermediate", "Worker threads vs child processes vs cluster?", "Worker threads run JS on extra threads in the same process with separate heaps; good for CPU-heavy work like image resizing, communicating by messages or SharedArrayBuffer. Child processes run another program, good for isolation or non-JS tools. Cluster forks several copies of the same server sharing a port, to use all cores; in containers most teams run one process per container and scale replicas instead.", "\"Use cluster for CPU-heavy tasks.\" Cluster spreads requests across processes; one heavy request still blocks its process."),
    Q("Node core", "Beginner", "What are the exit code conventions and why do they matter?", "Exit code 0 means success; anything else means failure. CI, Docker and Kubernetes decide what to do from it: a failed migration script must exit non-zero or the pipeline continues. Set <code>process.exitCode = 1</code> and let Node finish, rather than calling <code>process.exit()</code> mid-write, which can cut off pending output.", null),
    Q("Node core", "Intermediate", "What is the EventEmitter and what is special about the <code>'error'</code> event?", "EventEmitter is Node's pub/sub base class: <code>on</code> registers listeners, <code>emit</code> calls them <b>synchronously</b> in order. Streams, servers and sockets are emitters. If you emit <code>'error'</code> with no listener, Node throws it, which usually crashes the process, so always attach an error listener to streams and sockets.", "\"emit is asynchronous.\" Listeners run synchronously during emit."),
    Q("Node core", "Intermediate", "What is a Buffer, and what's the split multi-byte character bug?", "A Buffer is a fixed-size chunk of raw bytes. Network and file data arrive as Buffers in chunks, and a UTF-8 character like an emoji can be split across two chunks. Calling <code>chunk.toString()</code> on each chunk then produces replacement characters. Fix: collect and concat, use <code>setEncoding('utf8')</code>, or a <code>StringDecoder</code> / <code>TextDecoder</code> with streaming.", null),
    Q("Streams", "Intermediate", "Why use streams instead of <code>readFile</code>?", "<code>readFile</code> loads the whole file into memory; a 2 GB export would blow the heap and delay the first byte. Streams process data in chunks with constant memory and start sending immediately. For an API that exports CSV or proxies uploads, I pipe streams with <code>stream.pipeline</code> so backpressure and errors are handled.", null),
    Q("Streams", "Intermediate", "What is backpressure?", "Backpressure is the signal that the consumer is slower than the producer. <code>writable.write()</code> returns false when its buffer passes <code>highWaterMark</code>; the producer should pause until <code>'drain'</code>. <code>pipeline()</code> and <code>pipe()</code> do that for you. Ignoring it means memory grows until the process dies.", "\"Streams are always memory-safe.\" Only if you respect the write() return value or use pipeline."),
    Q("Streams", "Intermediate", "<code>pipe()</code> vs <code>stream.pipeline()</code>?", "Both connect streams with backpressure. <code>pipe()</code> doesn't forward errors or destroy the other streams when one fails, so you can leak file handles. <code>pipeline()</code> (callback or the <code>node:stream/promises</code> version) destroys all streams on error and gives one place to handle it, so I use pipeline.", null),
    Q("Node core", "Beginner", "How do you build safe file paths from user input?", "Never concatenate user input into a path. Resolve it with <code>path.resolve(baseDir, input)</code> and check the result still starts with the base directory plus a separator; reject otherwise. Better still, don't use user input as a path at all: store uploads under generated IDs.", "\"path.join removes ../ so it's safe.\" join normalises <code>..</code> and happily walks out of the folder."),
    // Modules / npm / TS
    Q("Modules & npm", "Beginner", "CommonJS vs ES modules?", "CommonJS uses <code>require</code>/<code>module.exports</code>, loads synchronously, and is the historic Node default. ES modules use <code>import</code>/<code>export</code>, are statically analysable, support top-level await, and are the standard. You pick per package with <code>\"type\": \"module\"</code> or the <code>.mjs/.cjs</code> extensions. Recent Node versions (22.12+) can also <code>require()</code> synchronous ESM, which eases interop.", "\"ESM is just new syntax for require.\" Loading, hoisting and <code>__dirname</code> differ (use <code>import.meta.dirname</code>)."),
    Q("Modules & npm", "Beginner", "What do <code>^1.4.2</code> and <code>~1.4.2</code> mean, and why commit the lockfile?", "Caret allows minor and patch updates (>=1.4.2 <2.0.0); tilde allows only patches (>=1.4.2 <1.5.0). Ranges mean two installs on different days can differ, so the lockfile pins the exact tree, and CI uses <code>npm ci</code>, which installs exactly the lockfile and fails if it disagrees with package.json.", "\"^ means latest.\" It never crosses a major version."),
    Q("Modules & npm", "Intermediate", "dependencies vs devDependencies, and what goes in the production image?", "Runtime code needs <code>dependencies</code>; test runners, linters and build tools are <code>devDependencies</code>. The production image runs <code>npm ci --omit=dev</code>, so it's smaller and has less attack surface. A wrong placement shows up as a crash at boot in production only, which is why the Docker build should run the app's smoke test.", null),
    Q("Modules & npm", "Intermediate", "How do you protect a Node project from supply-chain attacks?", "Commit the lockfile and use <code>npm ci</code>; review new dependencies (maintainers, install scripts, size); run <code>npm audit</code> or a scanner in CI; update regularly in small batches; consider <code>--ignore-scripts</code> where possible; never put secrets in code. And prefer fewer dependencies: the TaskFlow API has one runtime dependency.", null),
    Q("Modules & npm", "Intermediate", "How do you run TypeScript on Node today?", "Two options. Compile with <code>tsc</code> to JS and run the output, the long-standing approach. Or use Node's built-in type stripping, unflagged in recent releases (Node 22.18+ and 24), which erases type annotations at load time but doesn't type-check and doesn't support syntax that needs code generation like enums. Either way, run <code>tsc --noEmit</code> in CI for the actual type checking.", "\"Node now type-checks TypeScript.\" Stripping removes types; it never checks them."),
    // HTTP / REST
    Q("HTTP & REST", "Beginner", "PUT vs PATCH vs POST?", "POST creates or triggers something and isn't idempotent. PUT replaces the whole resource at a known URL and is idempotent. PATCH changes part of a resource; it's not guaranteed idempotent. In TaskFlow, <code>POST /v1/tasks</code> creates, <code>PATCH /v1/tasks/:id</code> updates fields.", null),
    Q("HTTP & REST", "Intermediate", "What does idempotent mean and why does it matter for retries?", "Idempotent means doing the request twice has the same effect on the server as doing it once. GET, PUT and DELETE are idempotent by definition, so clients and proxies can retry them after a timeout. POST isn't, so a retried 'create payment' could charge twice; the fix is an <code>Idempotency-Key</code> header the server remembers and replays.", "\"Idempotent means it returns the same response.\" DELETE twice returns 204 then 404; the server state is still the same."),
    Q("HTTP & REST", "Beginner", "401 vs 403 vs 404 for a task you don't own?", "401 means we don't know who you are (missing or invalid credentials). 403 means we know you but you're not allowed. For another user's task, TaskFlow returns 404, so an attacker can't learn which IDs exist. Use 403 when the resource's existence isn't secret, like an admin-only page.", null),
    Q("HTTP & REST", "Beginner", "Which status codes would you use for create, validation error and conflict?", "201 Created with a <code>Location</code> header for create; 400 for malformed requests or 422 for a well-formed body that fails validation (TaskFlow uses 422 with a Problem Details <code>errors[]</code> list); 409 Conflict when the request clashes with current state, like editing a finished task. Always return one consistent error shape.", null),
    Q("HTTP & REST", "Intermediate", "Offset vs cursor pagination?", "Offset (<code>?page=40</code>) is simple and allows jumping to a page, but the database still scans the skipped rows, and inserts shift items between pages. A cursor (<code>?after=opaque</code>) points at the last item seen and uses the index, so it's fast at any depth and stable while data changes, but you can't jump to page 40. TaskFlow uses an opaque cursor with limit+1 to know if there's a next page.", null),
    Q("HTTP & REST", "Intermediate", "What is CORS, and does it protect your API?", "CORS is a browser rule: a page from one origin can't read responses from another origin unless the server allows it with <code>Access-Control-Allow-Origin</code>. For non-simple requests the browser sends a preflight OPTIONS first. It doesn't protect the API: curl, Postman and servers ignore it. Authentication and authorization protect the API.", "\"CORS is a security feature that stops attackers calling my API.\" It only stops browsers from reading responses."),
    Q("HTTP & REST", "Beginner", "How do you version a REST API?", "Most common is a URL prefix like <code>/v1</code>, which is explicit and easy to route and cache; header or media-type versioning is cleaner but harder to debug. More important than the style: don't break clients. Additive changes (new optional fields) need no new version; removals and renames do, with a deprecation period.", null),
    Q("HTTP & REST", "Intermediate", "What makes caching work over HTTP?", "<code>Cache-Control</code> tells browsers and CDNs whether and how long to cache (<code>private</code> for per-user data, <code>no-store</code> for sensitive data). <code>ETag</code> plus <code>If-None-Match</code> lets a client revalidate and get a cheap 304. Authenticated API responses usually shouldn't be cached by shared caches.", null),
    // Express
    Q("Express", "Beginner", "What is middleware in Express?", "A function <code>(req, res, next)</code> that runs in order for matching requests. It can read or change req/res, end the response, or call <code>next()</code> to pass control on. Order is the whole game: body parser before routes, auth before protected routers, 404 handler after all routes, error handler last.", null),
    Q("Express", "Intermediate", "How do errors reach the error handler in Express 5 vs Express 4?", "Error-handling middleware has four arguments <code>(err, req, res, next)</code>. In Express 5, a rejected promise or a throw inside an async handler is forwarded automatically. In Express 4 async errors were not caught: you needed <code>next(err)</code> in a try/catch or a wrapper, otherwise you got an unhandled rejection and a hanging request.", "\"Express 5 removed the need for an error handler.\" It forwards errors; you still need one handler to format them."),
    Q("Express", "Intermediate", "What changed in Express 5 that could break an Express 4 app?", "Async errors are forwarded; path syntax changed (path-to-regexp 8: no regex chars in strings, wildcards must be named like <code>/*splat</code>, optional parts use braces); <code>req.query</code> is a getter and the default query parser is 'simple'; removed methods like <code>res.send(status)</code> and <code>app.del</code>; <code>req.body</code> is undefined when no parser ran; Node 18+ required.", null),
    Q("Express", "Beginner", "Why separate <code>app</code> from <code>server.listen</code>?", "Exporting a <code>createApp()</code> without listening lets tests create a fresh app on a random port, lets you inject fake dependencies, and keeps startup concerns (ports, signals, shutdown) in one place. TaskFlow's <code>server.js</code> is the only file that listens.", null),
    Q("Express", "Intermediate", "How would you structure a medium-size Express API?", "Feature folders (tasks, auth) with layers: routes map URLs, controllers translate HTTP to calls, services hold business rules, repositories talk to the database. Dependencies are passed in from one composition root, so services are testable without HTTP. One error class hierarchy and one error handler.", "\"Put the SQL in the route handler, it's simpler.\" Fine for a demo, painful once you need tests or a second DB."),
    Q("Express", "Intermediate", "How do you validate request bodies?", "At the boundary, before the service: check types, required fields, lengths and allowed values, and build a new object from only the allowed fields (a DTO) to stop mass assignment like a client setting <code>ownerId</code>. Return 422 with field-level errors. Libraries like Zod or Joi help; TaskFlow hand-rolls it to stay dependency-free.", null),
    Q("Express", "Beginner", "Why must a handler always send exactly one response?", "If no response is sent the client hangs until it times out; if two are sent Express throws <code>ERR_HTTP_HEADERS_SENT</code>. The usual causes are a missing <code>return</code> after an early <code>res.status(404).json(...)</code> and calling <code>next()</code> after responding.", null),
    Q("Express", "Intermediate", "<code>app.use</code> vs <code>app.get</code>, and what does a Router give you?", "<code>app.use(path, fn)</code> matches any method and any path that starts with the prefix; <code>app.get</code> matches GET for an exact path pattern. A Router is a mini-app with its own middleware and routes you mount under a prefix, so a feature (e.g. <code>/v1/tasks</code> with <code>requireAuth</code>) is self-contained.", null),
    // Data
    Q("Databases", "Beginner", "SQL or MongoDB: how do you choose?", "Start from the data and queries. Relational data with joins, constraints and multi-row transactions (users, tasks, assignments, money) fits Postgres. Documents read and written as a unit with flexible shape (event logs, product catalogs) can fit MongoDB well. Both can do the other's job to a point; team skill and operations matter too.", "\"MongoDB scales, SQL doesn't.\" Both scale; the access pattern decides."),
    Q("Databases", "Intermediate", "What is an index and what does it cost?", "An index is a sorted structure (usually a B-tree) that lets the database find rows without scanning the whole table. It speeds up reads on the indexed columns, but every insert and update must also update it, and it uses storage. Index for real query patterns, check with EXPLAIN, and drop unused ones.", null),
    Q("Databases", "Intermediate", "What is the N+1 query problem?", "Loading a list with one query and then running one more query per item, e.g. 50 tasks then 50 'get assignee' queries. Latency adds up per round trip. Fix with a JOIN, or one batched query using <code>WHERE id = ANY($1)</code> / <code>IN</code>, or a DataLoader in GraphQL.", null),
    Q("Databases", "Intermediate", "Explain transactions and ACID in one minute.", "A transaction groups statements so they all commit or none do. ACID: <b>A</b>tomic (all or nothing), <b>C</b>onsistent (constraints hold), <b>I</b>solated (concurrent transactions don't see each other's half-done work, to a configurable level), <b>D</b>urable (committed data survives a crash). TaskFlow creating a task plus its activity row is one transaction.", null),
    Q("Databases", "Beginner", "How do you prevent SQL injection?", "Parameterized queries, always: the SQL text and the values travel separately, so input can't change the query. For things that can't be parameters, like a sort column, use an allowlist. ORMs parameterize by default, but raw-query escape hatches can reintroduce the bug.", "\"Escape quotes in the input.\" Fragile; parameters solve it structurally."),
    Q("Databases", "Intermediate", "Why use a connection pool?", "Opening a DB connection is slow (TCP, TLS, auth), and the database allows only so many. A pool keeps a few open and lends them out. Size it so that pool size times number of app instances stays under the DB's limit, and always release connections, including on errors.", null),
    // Auth & testing basics
    Q("Auth", "Beginner", "Is a JWT encrypted?", "A normal JWT (JWS) is signed, not encrypted: anyone can base64-decode the header and payload. The signature only proves it wasn't changed and who issued it. So never put secrets in it, keep it short-lived, and pin the algorithm when verifying.", "\"Yes, it's encrypted so it's safe to store user data in it.\""),
    Q("Auth", "Beginner", "How should passwords be stored?", "Never plain or with a fast hash like SHA-256. Use a slow, salted password hash: Argon2id, scrypt or bcrypt, with parameters from OWASP's cheat sheet, and compare with a constant-time function. TaskFlow uses Node's built-in scrypt.", null),
    Q("Testing", "Beginner", "Unit vs integration vs end-to-end tests?", "Unit tests check one function or class in isolation, fast and many. Integration tests check pieces together, for an API usually real HTTP into the app with a real or in-memory database. E2E tests drive the whole system like a user, slow and few. For APIs, integration tests through HTTP give the best confidence per test.", null),
  ];

  // ───────────── Senior + API/DB/security/testing scenarios (37)
  const SCENARIOS = [
    Q("Senior scenario", "Senior", "p99 latency jumped from 80 ms to 2 s on every route after a deploy. Walk me through it.", "Every route at once points to something shared: event-loop blocking, GC pressure, a saturated pool, or a shared dependency. First, mitigate: roll back if the deploy is the clear trigger. Then look: event-loop delay metric, CPU and heap per instance, DB pool wait time, dependency latency in traces. If loop delay is up, take a CPU profile on one instance to find the sync hot path. Afterwards add the alert and a regression test.", "Jumping straight to \"add more servers.\" If the loop is blocked, more instances just spread the pain.", "What if rollback doesn't fix it?"),
    Q("Senior scenario", "Senior", "Memory grows steadily until the container is OOM-killed every 6 hours. How do you find it?", "Confirm it's the heap (process.memoryUsage, heap metrics) and not external buffers. Reproduce under load, take two or three heap snapshots minutes apart and compare, looking at what retains growing objects. Usual suspects: an unbounded in-memory Map cache, listeners added per request, closures in timers that are never cleared, global arrays. Fix the retention, add a size limit or TTL, and keep a memory alert.", "\"Increase --max-old-space-size.\" That only delays the crash."),
    Q("Senior scenario", "Senior", "A downstream payments API is timing out and your service is now failing too. What do you do?", "Contain it: every outbound call gets a timeout, so requests don't pile up. Retry only idempotent calls, with capped exponential backoff and jitter, and cap retries. A circuit breaker stops calling while it's failing and fails fast. Return a clear degraded response or queue the work. Then make sure their recovery isn't hammered by our retry storm.", "\"Retry until it works.\" Retries multiply load on a struggling dependency."),
    Q("Senior scenario", "Senior", "A user was charged twice because the client retried a POST. How do you fix it end to end?", "Client sends a unique Idempotency-Key per logical action and reuses it on retry. Server stores the key with a fingerprint of the body and the result; a repeat returns the stored response, a different body with the same key is rejected, a concurrent duplicate gets 409. Store it in a shared store like Postgres or Redis with a TTL, and pass a key to the payment provider too.", null),
    Q("Senior scenario", "Senior", "How would you run TaskFlow on 3 instances behind a load balancer? What breaks?", "Anything kept in process memory: the rate limiter, idempotency store, caches, and SSE fan-out (an event on instance A doesn't reach a client on B). Move shared state to Redis or Postgres, use a pub/sub or a broker for events, keep sessions stateless (JWT) or in a shared store, make health checks real, and make shutdown graceful so rolling deploys don't drop requests.", "\"Turn on sticky sessions and you're done.\" Sticky sessions hide the problem until an instance restarts."),
    Q("Senior scenario", "Senior", "A list endpoint got slow as the table grew to 20 million rows. Approach?", "Get the actual query and run EXPLAIN (ANALYZE) on realistic data. Common causes: missing composite index matching filter plus sort, offset pagination scanning skipped rows, N+1 queries, selecting huge columns. Fix with the right index, cursor pagination, and selecting only needed fields. Verify with the plan and latency metrics, not intuition.", null),
    Q("Senior scenario", "Senior", "You need to rename a column without downtime.", "Expand and contract. Add the new column; deploy code that writes both and reads old; backfill in batches; deploy code that reads new; stop writing old; drop the old column in a later release. Each step is backward compatible with the previous version, because during a rolling deploy old and new code run at the same time.", "\"ALTER TABLE RENAME in the deploy migration.\" Old pods still running crash."),
    Q("Senior scenario", "Senior", "Requests are dropped every time you deploy. Why, and how do you fix it?", "The process is killed while requests are in flight, or it keeps receiving traffic after it starts shutting down. Handle SIGTERM: flip readiness to failing so the load balancer stops sending traffic, stop accepting new connections with <code>server.close</code>, let in-flight requests finish, close idle keep-alive sockets, close DB pools, then exit, with a forced timeout below the platform's grace period. Also make sure the Docker CMD uses exec form so Node actually receives the signal.", null),
    Q("Senior scenario", "Senior", "A teammate proposes splitting the monolith into 12 microservices. Your response?", "Ask what problem it solves: deploy independence, team scaling, different scaling needs, fault isolation? Microservices add network calls, distributed transactions, versioning and ops cost. With one small team, a modular monolith with clear boundaries gives most of the benefit. Extract a service when a module has a real reason: different scale, team, or release cadence.", "Either \"microservices are best practice\" or \"never microservices.\" Show the trade-off."),
    Q("Senior scenario", "Senior", "Design rate limiting for a public API.", "Clarify: per user, per API key, per IP, per route? Pick an algorithm: fixed window is simple but bursty at the edges; sliding window or token bucket is smoother. With several instances, keep counters in Redis with atomic increments and TTL. Return 429 with <code>Retry-After</code> and rate-limit headers. Have a stricter limit on login, and decide whether to fail open or closed if Redis is down.", null),
    Q("Senior scenario", "Senior", "How do you add caching without serving stale or wrong data?", "Measure first: cache only hot, expensive, read-mostly data. Use cache-aside with a TTL, invalidate or update on writes, and include everything that changes the result in the key, especially the user or tenant for per-user data. Protect against stampedes (request coalescing or early refresh). Accept and document the staleness window.", "Caching per-user responses under a key without the user ID: one user sees another's data."),
    Q("Senior scenario", "Senior", "How do you make a Node service observable?", "Structured JSON logs with a request ID on every line; metrics (request rate, errors, duration histograms, event-loop delay, heap, pool usage) with alerts on symptoms users feel; distributed tracing (OpenTelemetry) across services; and health endpoints for liveness and readiness. Never log secrets, tokens or full bodies.", null),
    Q("Senior scenario", "Senior", "You inherit an Express 4 API with no tests. How do you upgrade it to Express 5 safely?", "First add integration tests through HTTP for the critical routes, as a safety net. Read the migration guide and grep for the known breakers: regex-ish route strings, <code>*</code> wildcards, <code>req.param</code>, <code>res.send(status)</code>, query parsing assumptions, custom async wrappers. Upgrade on a branch, fix, run the tests, canary deploy, watch errors.", null),
    Q("Senior scenario", "Senior", "A CPU-heavy PDF report is freezing the API. Options?", "Move it off the request path. Short-term: run it in a worker thread pool so the main loop stays responsive. Better: enqueue a job, return 202 with a job URL, process in a separate worker service, notify or let the client poll. Also limit concurrency so reports can't starve the box.", "\"Make the function async.\""),
    Q("Senior scenario", "Senior", "How do you handle secrets in a Node app?", "Inject them at runtime from a secret manager or the platform (environment variables or mounted files), never commit them, and keep <code>.env</code> out of git and images. Validate config at startup and fail fast. Use separate secrets per environment, rotate them, give each service the least privilege it needs, and redact them from logs.", null),
    Q("Senior scenario", "Senior", "Two users edit the same task at once and one change is lost. Fix?", "That's a lost update. Options: optimistic concurrency with a version column or ETag, where the update includes <code>WHERE version = $n</code> and a mismatch returns 409 or 412 for the client to merge; atomic updates (<code>SET count = count + 1</code>) for counters; or row locks (<code>SELECT ... FOR UPDATE</code>) in a transaction for short critical sections.", null),
    Q("Senior scenario", "Senior", "How do you send 'task assigned' emails reliably when the email provider is flaky?", "Don't send inside the request. Write the task and an outbox row in the same transaction; a worker reads the outbox and sends, with retries, backoff and a dead-letter after N failures. The send must be idempotent (dedupe key) because a worker can crash after sending and before marking done. The request stays fast and nothing is lost.", null),
    Q("Senior scenario", "Senior", "How would you add real-time updates for 50,000 connected users?", "Pick the transport: SSE for server-to-client updates, WebSockets if clients send frequently. Connections are long-lived, so plan file descriptor limits, heartbeats, and load balancer timeouts. Fan out across instances via Redis pub/sub or a broker; authorize per subscription; support reconnect with last-event ID; and keep a polling fallback.", null),
    Q("Senior scenario", "Senior", "Your team asks: should we rewrite the API in NestJS?", "Ask what's hurting. Nest gives structure, DI, decorators and conventions, attractive for an Angular team and many contributors. But a rewrite stops feature work and adds risk. If the current Express code is already layered with injected dependencies, the gain is small. A middle path: new services in Nest, or adopt its patterns without rewriting.", null),
    Q("Senior scenario", "Senior", "How would you review a junior's PR that adds a new endpoint?", "Correctness and contract first (status codes, validation, error shape), then security (authz/ownership, injection, mass assignment), then data (indexes, N+1, transactions), then tests through HTTP, then observability. Explain why on each comment, separate must-fix from nits, and suggest rather than rewrite.", null),
    Q("Senior scenario", "Senior", "The Node process restarts randomly with no error in the logs. Where do you look?", "Exit code and the orchestrator's reason first: OOMKilled (memory limit), liveness probe failing (often from a blocked loop), or a signal. Then check for <code>process.exit</code> calls in libraries, unhandled rejections without logging, and native crashes. Add handlers that log fatal errors before exiting and ship stdout/stderr somewhere persistent.", null),
    Q("Senior scenario", "Senior", "How do you roll out a risky change safely?", "Small reversible steps: feature flag, canary to a small share of traffic, watch error rate and latency against a baseline, then widen. Database changes must be backward compatible so rollback of code doesn't need rollback of data. Know the rollback command before you start.", null),
    Q("Senior scenario", "Senior", "How would you design multi-tenancy for TaskFlow?", "Choose isolation: shared tables with a <code>tenant_id</code> column (cheapest, needs strict filtering, Postgres row-level security helps), schema per tenant, or database per tenant (strongest isolation, costly). Put tenant ID in the auth context, enforce it in the repository layer for every query, index by tenant, and test cross-tenant access explicitly.", null),
    Q("Senior scenario", "Senior", "How do you decide timeouts for an API that calls three services?", "Start from the user-facing budget, e.g. 2 seconds. Each downstream gets a timeout below the remaining budget, based on its normal p99 plus margin, and the total includes retries. Propagate a deadline or AbortSignal so work stops when the caller gave up. A missing timeout is the most common cause of cascading failure.", null),
    Q("Senior scenario", "Senior", "How do you protect a public endpoint from a sudden traffic spike?", "Layers: CDN or edge caching and rate limits; per-client limits returning 429; body size limits; timeouts; autoscaling with sane max; a queue for expensive work; and load shedding (fail fast with 503 when event-loop delay or queue depth crosses a threshold) so the service survives instead of collapsing for everyone.", null),
    // API / DB / security / testing scenarios
    Q("API scenario", "Intermediate", "Design the endpoint for 'mark many tasks done at once'.", "<code>PATCH /v1/tasks</code> with a list of IDs, or a dedicated action like <code>POST /v1/tasks/bulk-complete</code>. Decide all-or-nothing (one transaction) vs partial success (207-style per-item results). Cap the batch size, check ownership of every ID, make it idempotent, and return what changed.", null),
    Q("API scenario", "Intermediate", "A mobile client on an old version breaks when you rename a field. How do you evolve the API?", "Additive changes only within a version: add the new field, keep the old one, mark it deprecated in docs and with a <code>Deprecation</code>/<code>Sunset</code> header, track usage, remove it after clients migrate or in <code>/v2</code>. Contract tests stop accidental breaks.", null),
    Q("API scenario", "Intermediate", "How do you return errors in a REST API?", "One consistent shape for every error, e.g. RFC 9457 Problem Details: <code>type</code>, <code>title</code>, <code>status</code>, <code>detail</code>, plus field errors and a request ID. Map domain errors to status codes in one error handler. Never leak stack traces or SQL in production responses.", null),
    Q("DB scenario", "Intermediate", "Creating a task and its activity log entry sometimes leaves a task with no log. Fix?", "Both writes must be in one transaction on the same connection: BEGIN, insert task, insert activity, COMMIT, and ROLLBACK on any error. A common bug is running them on different pooled connections, or not awaiting the first insert, so they aren't actually in the same transaction.", null),
    Q("DB scenario", "Intermediate", "The tasks list filters by status and sorts by created date, and it's slow. What index?", "A composite index matching equality then sort: <code>(owner_id, status, created_at)</code> if queries are per owner. Equality columns first, then the sort column, so the database can read the rows already in order. Confirm with EXPLAIN that it uses the index and avoids a sort step.", null),
    Q("DB scenario", "Intermediate", "Your MongoDB login endpoint accepts <code>{\"password\": {\"$ne\": null}}</code>. What's the bug?", "NoSQL operator injection: the JSON body is passed straight into the query filter, so an object with an operator matches any password. Validate types at the boundary (password must be a string), never pass raw request objects into filters, and compare a hashed password in code rather than in the query.", null),
    Q("Security scenario", "Intermediate", "Any logged-in user can read any task by changing the ID in the URL. Name it and fix it.", "That's Broken Object Level Authorization (BOLA), number one in the OWASP API Security Top 10. Every data access must check ownership, ideally in the query itself (<code>WHERE id = $1 AND owner_id = $2</code>) in the service or repository layer, return 404 for others' objects, and have an integration test that tries it.", null),
    Q("Security scenario", "Intermediate", "Where should a SPA keep its auth token?", "Trade-off. localStorage is easy but any XSS can read it. An HttpOnly, Secure, SameSite cookie can't be read by JS, but then you need CSRF protection for state-changing requests. A common setup: short-lived access token in memory, refresh token in an HttpOnly cookie scoped to the refresh path. Whatever you choose, XSS prevention is still the main defence.", null),
    Q("Security scenario", "Intermediate", "A feature fetches a URL the user supplies to generate a preview. Risk?", "SSRF: an attacker makes your server request internal addresses like cloud metadata (169.254.169.254) or internal admin services. Allowlist schemes and hosts, resolve DNS and block private ranges (and re-check after redirects), set timeouts and size limits, and run fetches from a network-restricted place.", null),
    Q("Security scenario", "Intermediate", "What security headers and limits do you set on a JSON API?", "<code>X-Content-Type-Options: nosniff</code>, a strict CSP like <code>default-src 'none'</code> for API responses, HSTS behind HTTPS, no <code>X-Powered-By</code>; a JSON body size limit; CORS allowlist, not <code>*</code> with credentials; rate limits on auth routes; and timeouts. Helmet sets most headers in one line.", null),
    Q("Testing scenario", "Intermediate", "A test passes even though the code is broken. How can that happen?", "Common causes: a missing <code>await</code> so the assertion runs after the test finished, asserting on a mock instead of the behaviour, a <code>try/catch</code> that swallows the assertion error, or testing the happy path only. Make sure the test fails first (break the code and watch it go red), await everything, and assert on outputs.", null),
    Q("Testing scenario", "Intermediate", "How do you test code that retries with a 30-second backoff without slow tests?", "Inject time: pass the sleep/delay function or clock in, so tests use a fake that resolves immediately and records the delays; or use fake timers (<code>mock.timers</code> in node:test, Jest fake timers) and advance them. Then assert the number of attempts and the delay sequence.", null),
  ];

  // ───────────── Mock interview 2: senior / behavioural (10)
  const BEHAVIOURAL = [
    Q("Behavioural", "Senior", "Tell me about a backend project you built.", "Use TaskFlow honestly: what it does (Express 5 API, SQLite, JWT auth, tests, SSE, React client), the decisions you made and why (layered factories for testability, Problem Details errors, cursor pagination, idempotency keys), one problem you hit and fixed (the keep-alive socket that held up graceful shutdown), and what you'd do next for production (Postgres, Redis for shared state). Say clearly it's a learning project if it is.", "Presenting a course project as years of production experience. Interviewers probe two levels deep and it shows."),
    Q("Behavioural", "Senior", "Tell me about a production incident you handled.", "STAR, short: Situation (what broke, impact on users), Task (your role), Action (how you diagnosed: metrics, logs, rollback decision; what you fixed), Result (numbers: recovery time, what changed after, e.g. new alert or test). From a frontend background, a real frontend incident is fine; connect it to what you'd check on the backend.", null),
    Q("Behavioural", "Senior", "You're moving from React/Angular to backend. Why should we hire you for a Node role?", "Be specific: years of shipping production JavaScript and TypeScript, deep knowledge of the API contracts from the client side (I know what bad error shapes and pagination cost a UI), plus the backend fundamentals I've built and tested: event loop, Express 5, SQL, auth, testing, deployment. Then name the gap honestly and how you're closing it.", null),
    Q("Behavioural", "Senior", "Tell me about a disagreement with a colleague on a technical decision.", "Pick a real one with a constructive ending. Show that you understood their reasons, used data or a small experiment instead of opinion, agreed on criteria, and either changed your mind or committed to the team's decision. End with what you learned.", null),
    Q("Behavioural", "Senior", "Describe a time you made a mistake that reached production.", "Own it without drama: what happened, how you found out, how you limited the impact, how you fixed it, and the process change that stops it happening again (a test, a check, a review rule). Interviewers want accountability and learning, not perfection.", null),
    Q("Behavioural", "Senior", "How do you approach a task you don't know how to do?", "Clarify the goal and constraints, read the official docs and the existing code, build a tiny spike to learn, ask a teammate early with a specific question rather than after a wasted day, and write down what I learned for the next person.", null),
    Q("Behavioural", "Senior", "How do you balance speed and quality under a deadline?", "Separate what's reversible from what isn't. I'll cut scope or polish, but not tests on the risky path, security checks, or data migrations safety. Make the trade-off explicit with the lead, and write a ticket for the debt so 'later' happens.", null),
    Q("Behavioural", "Senior", "How do you mentor or unblock a junior developer?", "Pair on the first task, ask questions that lead them to the answer, review with explanations, give them ownership of something small end to end, and make it safe to ask. Measure by how independent they become.", null),
    Q("Behavioural", "Senior", "What would you do in your first 30 days on our backend team?", "Get the system running locally, read the architecture and runbooks, ship a small fix in week one to learn the deploy path, join on-call shadowing, read the incident history, and ask where the pain is. Then pick one improvement with the lead.", null),
    Q("Behavioural", "Senior", "Do you have questions for us?", "Always yes. Ask about how they deploy and roll back, on-call expectations, how incidents are reviewed, test culture, how the team decides architecture, and what success looks like in the first six months. It shows you think like a backend engineer.", null),
  ];

  // ───────────── Coding drills (16): runnable pure JS, outputs verified in Node and the browser
  const DRILLS = [
    { title: "debounce(fn, ms)", html: `<p>Return a function that waits until calls stop for <code>ms</code> before calling <code>fn</code> with the latest arguments. Use case: search-as-you-type hitting <code>GET /v1/tasks?q=</code>.</p>`,
      solution: `function debounce(fn, ms) {
  let t;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), ms);
  };
}
const search = debounce((q) => console.log("search:", q), 50);
search("n"); search("no"); search("node");
setTimeout(() => search("nodejs"), 100);`, output: "search: node\nsearch: nodejs" },
    { title: "throttle(fn, ms)", html: `<p>Call <code>fn</code> at most once per <code>ms</code> (leading edge). Use case: progress events or scroll handlers. Mention that a trailing call is a common follow-up.</p>`,
      solution: `function throttle(fn, ms) {
  let last = 0;
  return function (...args) {
    const now = Date.now();
    if (now - last >= ms) { last = now; fn.apply(this, args); }
  };
}
const report = throttle((n) => console.log("progress", n), 1000);
for (let i = 1; i <= 5; i++) report(i);`, output: "progress 1" },
    { title: "once(fn)", html: `<p>Return a function that runs <code>fn</code> only the first time and returns that first result afterwards. Use case: lazy DB connection init.</p>`,
      solution: `function once(fn) {
  let done = false, result;
  return function (...args) {
    if (!done) { done = true; result = fn.apply(this, args); }
    return result;
  };
}
const init = once(() => { console.log("connecting to DB"); return 42; });
console.log(init(), init(), init());`, output: "connecting to DB\n42 42 42" },
    { title: "memoize(fn)", html: `<p>Cache results by arguments. Say the ceiling out loud: an unbounded cache is a memory leak in a long-running server (see the LRU drill).</p>`,
      solution: `function memoize(fn, key = (...a) => JSON.stringify(a)) {
  const cache = new Map();
  return (...args) => {
    const k = key(...args);
    if (!cache.has(k)) cache.set(k, fn(...args));
    return cache.get(k);
  };
}
let calls = 0;
const square = memoize((n) => { calls++; return n * n; });
console.log(square(9), square(9), square(3), "calls:", calls);`, output: "81 81 9 calls: 2" },
    { title: "promisify(fn)", html: `<p>Turn an error-first callback function into one that returns a promise (what <code>util.promisify</code> does).</p>`,
      solution: `function promisify(fn) {
  return (...args) => new Promise((resolve, reject) => {
    fn(...args, (err, value) => (err ? reject(err) : resolve(value)));
  });
}
function readConfig(name, cb) {
  setTimeout(() => name === "app" ? cb(null, { port: 3000 }) : cb(new Error("no config " + name)), 10);
}
const read = promisify(readConfig);
read("app").then((c) => console.log("ok port", c.port));
read("db").catch((e) => console.log("failed:", e.message));`, output: "ok port 3000\nfailed: no config db" },
    { title: "withTimeout(promise, ms)", html: `<p>Reject if the promise doesn't settle in time, and clear the timer either way. Follow-up: this doesn't stop the slow work; real cancellation passes an <code>AbortSignal</code> (e.g. <code>AbortSignal.timeout(ms)</code> to <code>fetch</code>).</p>`,
      solution: `const sleep = (ms, v) => new Promise((r) => setTimeout(r, ms, v));
function withTimeout(promise, ms) {
  let t;
  const timeout = new Promise((_, reject) => {
    t = setTimeout(() => reject(new Error("Timed out after " + ms + " ms")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
}
withTimeout(sleep(20, "fast"), 100).then((v) => console.log("got", v));
withTimeout(sleep(200, "slow"), 50).catch((e) => console.log(e.message));`, output: "got fast\nTimed out after 50 ms" },
    { title: "retry(fn) with backoff and jitter", html: `<p>Retry a failing async function up to N times with exponential backoff and full jitter. Only retry idempotent operations.</p>`,
      solution: `async function retry(fn, { retries = 3, base = 10 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries) throw err;
      console.log("attempt " + (attempt + 1) + " failed: " + err.message);
      const delay = Math.random() * base * 2 ** attempt; // full jitter
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
let n = 0;
retry(async () => { if (++n < 3) throw new Error("ECONNRESET"); return "ok after " + n + " tries"; })
  .then((v) => console.log(v));`, output: "attempt 1 failed: ECONNRESET\nattempt 2 failed: ECONNRESET\nok after 3 tries" },
    { title: "mapLimit(items, limit, fn): concurrency limit", html: `<p>Run an async function over a list with at most <code>limit</code> in flight, results in input order. This is the most asked async drill for Node roles.</p>`,
      solution: `async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
let active = 0, peak = 0;
async function fetchUser(id) {
  active++; peak = Math.max(peak, active);
  await new Promise((r) => setTimeout(r, 10 + (id % 3) * 5));
  active--;
  return "user" + id;
}
mapLimit([1, 2, 3, 4, 5, 6, 7], 3, fetchUser)
  .then((r) => console.log(r.join(","), "peak:", peak));`, output: "user1,user2,user3,user4,user5,user6,user7 peak: 3" },
    { title: "promiseAll(values)", html: `<p>Implement <code>Promise.all</code>: results in input order, reject on first rejection, accept plain values, resolve <code>[]</code> for empty input. Predict the print order before you run it.</p>`,
      solution: `function promiseAll(values) {
  return new Promise((resolve, reject) => {
    const out = [];
    let left = values.length;
    if (left === 0) return resolve(out);
    values.forEach((v, i) => {
      Promise.resolve(v).then((val) => {
        out[i] = val;
        if (--left === 0) resolve(out);
      }, reject);
    });
  });
}
const later = (ms, v) => new Promise((r) => setTimeout(r, ms, v));
promiseAll([later(30, "a"), "b", later(10, "c")]).then((r) => console.log(r.join(" ")));
promiseAll([later(10, 1), Promise.reject(new Error("boom"))]).catch((e) => console.log("rejected:", e.message));
promiseAll([]).then((r) => console.log("empty:", r.length));`, output: "empty: 0\nrejected: boom\na b c" },
    { title: "allSettled(values)", html: `<p>Implement <code>Promise.allSettled</code> on top of <code>Promise.all</code>: never rejects, one result object per input.</p>`,
      solution: `function allSettled(values) {
  return Promise.all(values.map((v) => Promise.resolve(v).then(
    (value) => ({ status: "fulfilled", value }),
    (reason) => ({ status: "rejected", reason }),
  )));
}
allSettled([Promise.resolve(1), Promise.reject(new Error("nope")), 3])
  .then((rs) => rs.forEach((r) => console.log(r.status, r.status === "fulfilled" ? r.value : r.reason.message)));`, output: "fulfilled 1\nrejected nope\nfulfilled 3" },
    { title: "A tiny EventEmitter: on, off, once, emit", html: `<p>Listeners run synchronously in order. <code>once</code> must be removable with <code>off(original)</code>. Copy the listener array before calling, so a listener removing itself doesn't skip the next one.</p>`,
      solution: `class Emitter {
  #handlers = new Map();
  on(evt, fn) {
    if (!this.#handlers.has(evt)) this.#handlers.set(evt, []);
    this.#handlers.get(evt).push(fn);
    return this;
  }
  off(evt, fn) {
    const hs = this.#handlers.get(evt) || [];
    this.#handlers.set(evt, hs.filter((h) => h !== fn && h.orig !== fn));
    return this;
  }
  once(evt, fn) {
    const wrapper = (...args) => { this.off(evt, wrapper); fn(...args); };
    wrapper.orig = fn;
    return this.on(evt, wrapper);
  }
  emit(evt, ...args) {
    const hs = this.#handlers.get(evt) || [];
    [...hs].forEach((h) => h(...args));
    return hs.length > 0;
  }
}
const bus = new Emitter();
const log = (t) => console.log("assigned:", t);
bus.on("task", log);
bus.once("task", (t) => console.log("first only:", t));
console.log(bus.emit("task", "T-1"));
bus.emit("task", "T-2");
bus.off("task", log);
console.log(bus.emit("task", "T-3"));`, output: "assigned: T-1\nfirst only: T-1\ntrue\nassigned: T-2\nfalse" },
    { title: "LRU cache with Map", html: `<p>A <code>Map</code> keeps insertion order, so delete-and-set moves a key to the newest end and <code>keys().next()</code> is the oldest. O(1) get and set.</p>`,
      solution: `class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k);
    this.map.delete(k); this.map.set(k, v); // mark as most recent
    return v;
  }
  set(k, v) {
    this.map.delete(k); this.map.set(k, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
    return this;
  }
}
const c = new LRU(2);
c.set("a", 1).set("b", 2);
c.get("a");      // a is now most recent
c.set("c", 3);   // evicts b
console.log([...c.map.keys()].join(","), "b:", String(c.get("b")));`, output: "a,c b: undefined" },
    { title: "deepEqual(a, b)", html: `<p>Structural equality for plain objects and arrays. Name the limits: no cycles, Dates, Maps or Sets. In tests use <code>assert.deepStrictEqual</code>.</p>`,
      solution: `function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}
console.log(deepEqual({ id: 1, tags: ["x", { y: 2 }] }, { tags: ["x", { y: 2 }], id: 1 }));
console.log(deepEqual([1, 2], { 0: 1, 1: 2 }), deepEqual(NaN, NaN), deepEqual({ a: undefined }, { b: undefined }));`, output: "true\nfalse true false" },
    { title: "chunk and groupBy", html: `<p>Split into batches (e.g. 500 IDs per DB query) and group by a key. Mention that <code>Object.groupBy</code> is built in since Node 21 and returns a null-prototype object.</p>`,
      solution: `const chunk = (arr, size) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));
const groupBy = (arr, keyFn) =>
  arr.reduce((acc, x) => { (acc[keyFn(x)] ??= []).push(x); return acc; }, {});
console.log(JSON.stringify(chunk([1, 2, 3, 4, 5], 2)));
const tasks = [{ id: 1, status: "todo" }, { id: 2, status: "done" }, { id: 3, status: "todo" }];
const g = groupBy(tasks, (t) => t.status);
console.log(Object.keys(g).join(","), g.todo.map((t) => t.id).join(","));`, output: "[[1,2],[3,4],[5]]\ntodo,done 1,3" },
    { title: "Token-bucket rate limiter", html: `<p>Capacity N, refills R tokens per second, each request takes one. Inject the clock so it's testable (and so the demo is deterministic).</p>`,
      solution: `function tokenBucket({ capacity, refillPerSec }, now = () => Date.now()) {
  let tokens = capacity, last = now();
  return function take() {
    const t = now();
    tokens = Math.min(capacity, tokens + ((t - last) / 1000) * refillPerSec);
    last = t;
    if (tokens >= 1) { tokens -= 1; return true; }
    return false;
  };
}
let fakeNow = 0;
const take = tokenBucket({ capacity: 3, refillPerSec: 1 }, () => fakeNow);
const burst = [take(), take(), take(), take()];
fakeNow = 1500; // 1.5 s later: 1.5 tokens refilled
console.log(burst.join(" "), "|", take(), take());`, output: "true true true false | true false" },
    { title: "pipe and pipeAsync", html: `<p>Compose functions left to right; the async version chains promises. This is how middleware-like pipelines are built.</p>`,
      solution: `const pipe = (...fns) => (x) => fns.reduce((v, f) => f(v), x);
const pipeAsync = (...fns) => (x) => fns.reduce((p, f) => p.then(f), Promise.resolve(x));
const slug = pipe((s) => s.trim(), (s) => s.toLowerCase(), (s) => s.replace(/\\s+/g, "-"));
console.log(slug("  Fix Login Bug "));
pipeAsync(async (id) => ({ id }), (t) => ({ ...t, title: "Ship ch17" }))(17)
  .then((t) => console.log(t.id, t.title));`, output: "fix-login-bug\n17 Ship ch17" },
  ];

  COURSE.register({
    id: "ch17",
    title: "Question Bank, Mock Interviews & Final Revision",
    priority: "Must know",
    ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-117</p>
      <p>You've shipped a lot in a week: the API, SQLite, auth, tests, health checks, live updates and a design doc. Next Tuesday you're on the other side of the table: you'll sit in on interviews for our second backend hire, and before that I'll run two mock interviews with you, one technical and one senior/behavioural. Please work through the question bank, do the coding drills without looking, and bring an honest two-minute story about what you built on TaskFlow. Last item: run the full quality audit so the course and the project are clean.</p>`,
    intro: `<p>This is the final chapter: practice, not new theory. You get a <b>filterable question bank</b> (52 fundamentals, 37 senior and API/DB/security/testing scenarios, 10 behavioural) with a <b>timed mock mode</b>, <b>16 coding drills</b> that run in your browser, a script for two <b>mock interviews</b>, and a <b>final revision sheet and readiness checklist</b>. Every answer points back to the chapter that teaches it. Node examples ran on Node 22.23.4; drill outputs were checked in Node and in the browser.</p>`,
    lessons: [
      // ───────────────────────── Lesson 1
      {
        id: "fundamentals-bank",
        title: "Question bank: fundamentals",
        priority: "Must know",
        crash: true,
        minutes: 20,
        blocks: [
          { type: "predict", question: "Saved as <code>order.mjs</code> (ES module) and run with <code>node order.mjs</code>. Which part of the output is <b>not</b> guaranteed?",
            code: `setTimeout(() => console.log("timeout"), 0);
setImmediate(() => console.log("immediate"));
process.nextTick(() => console.log("nextTick"));
Promise.resolve().then(() => console.log("promise"));
console.log("sync");`,
            options: ["That <code>sync</code> prints first", "Whether <code>promise</code> prints before <code>nextTick</code>", "Whether <code>timeout</code> prints before <code>immediate</code>", "Nothing: the order is fully fixed"], answer: 2,
            explain: `<code>sync</code> is always first. In an ES module, <code>promise</code> comes before <code>nextTick</code> (in CommonJS it's the other way round), and that is deterministic. Only <code>timeout</code> vs <code>immediate</code> at the top level depends on whether the 1 ms timer has expired when the loop starts. This one question checks four chapter-2 ideas at once, which is why interviewers love it.` },
          { type: "callout", kind: "why", title: "Why this matters", html: `<p>Most Node screening rounds are 30–45 minutes of fundamentals: event loop, async, Express, HTTP, data, auth. Interviewers aren't checking definitions; they listen for <b>how it works, a real example, and a trade-off</b>. Saying answers aloud, against a clock, is the fastest way to find the gaps you can't see while reading.</p>` },
          { type: "text", html: `<p>How to use the bank: filter by topic or level, press <b>⏱ 60-second drill</b>, and answer <b>out loud</b> before revealing the model answer. Compare your answer with the <i>common wrong answer</i> too: if you said it, that's your weak spot. The <b>Timed mock</b> button picks random questions from the current filter and starts the timer for you.</p>
            <p>A good fundamentals answer has four beats: <b>define</b> it in one sentence, explain <b>how it works</b>, give a <b>TaskFlow example</b>, and name a <b>trade-off or pitfall</b>. Forty seconds is plenty.</p>` },
          { type: "callout", kind: "analogy", title: "Analogy: code review, not an exam", html: `<p>As a React/Angular dev you already answer "why did you use <code>useMemo</code> here?" in PR reviews: you explain the problem, the fix and the cost. Interview answers work the same way. Where it breaks: in a PR you can scroll back to the code; in an interview the example must come from memory, so pick your TaskFlow examples in advance.</p>` },
          { type: "stepper", title: "Answering one fundamentals question in 40 seconds", note: "Question: \"Is Node single-threaded?\"", steps: [
            { label: "Define (1 sentence)", html: `<p>"Your JavaScript runs on one main thread, so one callback runs at a time."</p>`, lanes: { Said: ["definition"] } },
            { label: "How it works", html: `<p>"Node uses libuv: OS async APIs for sockets, plus a worker pool of 4 threads for file system, DNS lookup, some crypto and zlib."</p>`, lanes: { Said: ["definition", "mechanism"] } },
            { label: "Example", html: `<p>"In TaskFlow, password hashing uses async <code>crypto.scrypt</code>, which runs on the pool, so logins don't block other requests."</p>`, lanes: { Said: ["definition", "mechanism", "TaskFlow example"] } },
            { label: "Trade-off", html: `<p>"But my own CPU-heavy JS, like a big report loop, still blocks the main thread, even inside an async function; that goes to a worker thread or a queue."</p>`, lanes: { Said: ["definition", "mechanism", "TaskFlow example", "trade-off"] } },
            { label: "Stop", html: `<p>Stop and let the interviewer pick the follow-up. Rambling past 60 seconds hides the good parts.</p>` },
          ] },
          { type: "bank", title: "Fundamentals bank (52)", mock: 8, questions: FUNDAMENTALS },
          { type: "code", lang: "node", label: "order.mjs vs order.cjs (Node 22.23.4)", code: `// same five lines as the puzzle, saved twice
setTimeout(() => console.log("timeout"), 0);
setImmediate(() => console.log("immediate"));
process.nextTick(() => console.log("nextTick"));
Promise.resolve().then(() => console.log("promise"));
console.log("sync");`,
            output: "$ node order.mjs\nsync\npromise\nnextTick\ntimeout\nimmediate\n\n$ node order.cjs\nsync\nnextTick\npromise\ntimeout\nimmediate",
            note: `<p>Walkthrough: sync code first; then the ESM module body finishes inside a promise job, so the promise queue drains before nextTick (CommonJS: nextTick first). The last two lines came out as timeout then immediate on this run, but that pair can swap at the top level. Saying "this part isn't guaranteed" is worth more than a confident wrong order.</p>` },
          { type: "list", style: "mistakes", title: "Common mistakes in fundamentals rounds", items: [
            "Reciting a definition with no example or trade-off.",
            "Absolute claims: \"Node is single-threaded\", \"CORS secures the API\", \"JWTs are encrypted\", \"async makes it non-blocking\".",
            "Mixing up Express 4 and 5 behaviour (async errors, path syntax) without saying which version.",
            "Talking for three minutes: the interviewer has eight more questions to ask.",
            "Bluffing instead of saying \"I haven't used that, here's how I'd reason about it.\"",
          ] },
          { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What's the difference between <code>process.nextTick</code> and a resolved promise's <code>.then</code>?",
            short: `<p>Both run before the event loop moves on, but they're separate queues. In CommonJS code, after the current operation Node drains the nextTick queue first, then the promise microtask queue. In an ES module's top-level code the promise runs first, because the module body itself runs inside a promise job. In practice I use promises; <code>nextTick</code> is for library code that must run a callback before any I/O, and recursive nextTick can starve the loop.</p>`,
            wrong: `<p>"nextTick runs on the next tick of the event loop, so after promises and timers." It runs before the loop continues at all.</p>` },
          { type: "exercise", kind: "guided", title: "Ten-question timed round", html: `<ol><li>Filter the bank to <b>Event loop</b> and press Timed mock.</li><li>Answer each one aloud; don't reveal until the timer ends.</li><li>For each question, note: did you give an example? a trade-off?</li><li>Repeat with <b>Express</b> and <b>HTTP &amp; REST</b>.</li></ol><p>Goal: at least 8 of 10 with all four beats.</p>` },
          { type: "exercise", kind: "independent", title: "Write your own weak-spot cards", html: `<p>Pick the three questions you answered worst. For each, write a 3-sentence answer in your own words with one TaskFlow example, and add the chapter number to re-read. Then check against the model answer.</p>`,
            solution: `Example for "Does async/await make CPU-heavy code non-blocking?":
1. No: await only yields while waiting on something already async, like I/O.
2. TaskFlow: a report loop over 1M rows inside an async handler still freezes
   every other request (ch02 blocking demo, ch13 loop-delay metric).
3. Fix: worker thread or a job queue; await doesn't move code off the main thread.
Re-read: ch02 lesson 2, ch13 lesson 1.`, lang: "bash" },
          { type: "quiz", questions: [
            { q: "Which is the strongest structure for a 40-second fundamentals answer?", options: ["Definition only", "Define, how it works, example, trade-off", "Everything you know about the topic", "A code sample read aloud"], answer: 1, explain: "Four beats show understanding and judgement, and leave room for follow-ups." },
            { q: "In an ES module's top-level code, which prints first: a nextTick callback or a promise <code>.then</code>?", options: ["nextTick", "The promise", "Random", "Neither runs"], answer: 1, explain: "The ESM body runs inside a promise job, so the promise queue drains first. In CommonJS, nextTick is first." },
            { q: "Which statement is accurate?", options: ["CORS stops attackers calling your API", "A JWT payload is encrypted", "Express 5 forwards rejected promises from handlers to error middleware", "await moves CPU work to another thread"], answer: 2, explain: "That's the Express 5 change. The other three are the classic myths." },
            { q: "Best response to a question about a tool you've never used?", options: ["Bluff confidently", "Say you haven't used it, then reason from what you know", "Change the subject", "Say it's not important"], answer: 1, explain: "Honesty plus reasoning is what senior interviewers want to see." },
          ] },
          { type: "list", style: "takeaways", title: "Takeaways", items: [
            "Fundamentals answers: define → how → example → trade-off, under a minute.",
            "Know the myths and say the precise version (threads, CORS, JWT, async).",
            "Have a TaskFlow example ready for every topic.",
            "Answer aloud with a timer; reading answers is not practice.",
            "Saying what isn't guaranteed is a strong signal, not a weakness.",
          ] },
          { type: "list", style: "checklist", title: "I can…", items: [
            "Answer 8 of 10 random fundamentals questions aloud within 60 s each.",
            "Explain the event loop phases and the two microtask queues without notes.",
            "Name the Express 5 changes that break Express 4 apps.",
            "Correct the four big myths in one sentence each.",
          ] },
          { type: "refs", links: [
            { title: "Node.js: The event loop, timers and process.nextTick()", url: "https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick" },
            { title: "Express: Migrating to Express 5", url: "https://expressjs.com/en/guide/migrating-5.html" },
            { title: "MDN: Promise", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise" },
            { title: "MDN: Cross-Origin Resource Sharing (CORS)", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS" },
          ] },
        ],
      },
      // ───────────────────────── Lesson 2
      {
        id: "senior-scenarios",
        title: "Senior scenarios: API, data, security and testing",
        priority: "Must know",
        crash: false,
        minutes: 20,
        blocks: [
          { type: "predict", question: "Interviewer: \"p99 latency on <b>every</b> route went from 80 ms to 2 s after a deploy.\" What's the most likely category of cause?",
            code: `GET /v1/tasks        p99 2.1 s   (was 80 ms)
GET /health/live     p99 1.9 s   (was 2 ms)
POST /v1/auth/login  p99 2.3 s   (was 120 ms)
DB query time        unchanged`,
            options: ["The tasks table needs an index", "Something blocking the event loop or starving the process (CPU, GC)", "The database is slow", "The network to the client is slow"], answer: 1,
            explain: `Even <code>/health/live</code>, which touches nothing, got slow, and DB time is unchanged. When every route slows together and dependencies look fine, suspect the process itself: a synchronous hot path, GC pressure or CPU starvation. A missing index would hit only the routes that use that query.` },
          { type: "callout", kind: "why", title: "Why this matters", html: `<p>For 5+ year roles, the deciding questions are scenarios: "this broke, what do you do?" They test whether you <b>mitigate before you investigate</b>, use <b>evidence</b>, and <b>prevent recurrence</b>. Your frontend incidents count as experience; the backend reasoning is what you show here.</p>` },
          { type: "text", html: `<p>Use one shape for every scenario answer:</p>
            <ol><li><b>Clarify and size</b>: who is affected, since when, what changed?</li>
            <li><b>Mitigate</b>: roll back, scale, shed load, disable the feature flag. Users first.</li>
            <li><b>Diagnose with evidence</b>: metrics → traces → logs → profile. Name the specific tool.</li>
            <li><b>Fix the root cause</b>, not the symptom.</li>
            <li><b>Prevent</b>: test, alert, runbook, design change.</li></ol>
            <p>The bank below has 25 senior scenarios plus 12 API, database, security and testing scenarios. Filter by topic to drill one area.</p>` },
          { type: "callout", kind: "analogy", title: "Analogy: a production bug in your React app", html: `<p>When a release broke checkout, you didn't start by reading code: you checked Sentry, the release diff, maybe toggled a flag off. Backend incidents follow the same order. Where it breaks: on the backend one bad process can slow <b>every</b> user at once (shared event loop, shared pool), so "it's slow everywhere" is a strong clue that doesn't exist in a browser.</p>` },
          { type: "stepper", title: "Scenario walkthrough: every route slow after a deploy", steps: [
            { label: "Clarify", html: `<p>"All routes, all instances, started at the 14:05 deploy, error rate normal." That rules out one bad dependency.</p>`, lanes: { Evidence: ["all routes", "started at deploy"] } },
            { label: "Mitigate", html: `<p>Roll back the deploy. Latency recovers in 3 minutes: the change is the trigger. Users are fine; now there's time to investigate.</p>`, lanes: { Evidence: ["all routes", "started at deploy", "rollback fixes it"] } },
            { label: "Measure", html: `<p>Deploy the new version to one canary instance. Event-loop delay p99 climbs to 1.8 s; DB time flat; heap stable.</p>`, lanes: { Evidence: ["all routes", "started at deploy", "rollback fixes it", "loop delay ↑"] } },
            { label: "Profile", html: `<p><code>node --cpu-prof</code> on the canary: 70% of time in a synchronous <code>JSON.parse</code> of a 30 MB config blob that a new middleware reloads on every request.</p>`, lanes: { Evidence: ["loop delay ↑", "sync JSON.parse per request"] } },
            { label: "Fix and prevent", html: `<p>Load the config once at startup. Add an alert on event-loop delay p99 and a load test in CI for the hot routes. Write it up blameless.</p>`, lanes: { Done: ["root cause fixed", "alert", "load test", "postmortem"] } },
          ] },
          { type: "bank", title: "Senior and scenario bank (37)", mock: 5, questions: SCENARIOS },
          { type: "code", lang: "node", label: "lag.mjs: prove a blocked loop with a number (Node 22.23.4)", code: `import { monitorEventLoopDelay } from "node:perf_hooks";
const h = monitorEventLoopDelay({ resolution: 10 });
h.enable();
// simulate a CPU-heavy handler (e.g. a big sync JSON/regex job) at 50 ms
setTimeout(() => { const end = Date.now() + 200; while (Date.now() < end); }, 50);
setTimeout(() => {
  h.disable();
  console.log("p50 ms:", (h.percentile(50) / 1e6).toFixed(0));
  console.log("max ms:", (h.max / 1e6).toFixed(0));
}, 500);`,
            output: "p50 ms: 17\nmax ms: 201",
            note: `<p>Walkthrough: the histogram samples how late the loop is. The 200 ms busy loop shows up as a ~200 ms max delay. Your numbers will differ slightly; the point is that "the loop was blocked for 200 ms" becomes a metric you can alert on (ch13), instead of a guess.</p>` },
          { type: "list", style: "mistakes", title: "Common mistakes in scenario answers", items: [
            "Investigating for 20 minutes while users are down, instead of rolling back first.",
            "Guessing a cause without naming the evidence that would confirm it.",
            "\"Add more servers\" for a problem that more servers don't fix (blocked loop, DB lock, retry storm).",
            "Fixing the symptom (bigger heap, longer timeout) and calling it done.",
            "Forgetting the prevention step: test, alert, or design change.",
          ] },
          { type: "interviewer", level: "Senior", priority: "Must know", q: "Tell me how you'd investigate a memory leak in a Node API.",
            short: `<p>First confirm it's a leak: heap used climbs across GCs and never returns, not just a big but stable heap. Reproduce under load locally or on a canary, take heap snapshots a few minutes apart and compare what grew and what retains it. Usual suspects in Express apps: a module-level Map used as a cache with no limit, listeners added per request, timers or closures holding request objects. Fix the retention, bound the cache, and add a heap alert.</p>`,
            wrong: `<p>"Restart the pods every few hours" or "raise --max-old-space-size." Both hide it.</p>`,
            followup: `<p>How do you take a heap snapshot in production safely? (It pauses the process and can be large: do it on one instance taken out of rotation, or use <code>--heapsnapshot-near-heap-limit</code>.)</p>` },
          { type: "bughunt", html: `<p>A reviewer approved this "per-user cache" for <code>GET /v1/me/summary</code>. Two bugs, one is a data leak.</p>`,
            code: `const cache = new Map();
router.get("/me/summary", requireAuth, async (req, res) => {
  const key = "summary";
  if (!cache.has(key)) cache.set(key, await service.summary(req.user));
  res.json(cache.get(key));
});`,
            hint: "What's in the key? What removes entries?",
            answer: `<p>1) The key doesn't include the user, so the first user's summary is served to everyone: a data leak. Use <code>"summary:" + req.user.id</code>. 2) Nothing ever expires or evicts entries, so data is stale forever and the Map grows with users: add a TTL and a size bound (LRU), or a shared cache like Redis with expiry. Also: invalidate on writes, and measure before caching at all.</p>` },
          { type: "exercise", kind: "guided", title: "Answer one scenario with the five steps", html: `<p>Take "A downstream payments API is timing out and your service is now failing too." Write one line for each step: clarify, mitigate, diagnose, fix, prevent. Then compare with the bank answer.</p>` },
          { type: "exercise", kind: "independent", title: "Write a scenario from your own past", html: `<p>Pick a real incident from your frontend work. Rewrite it in the five-step shape and add one sentence on what the backend side would have looked like. This becomes your behavioural incident story in lesson 4.</p>`,
            solution: `Clarify:  checkout button spinner forever for ~8% of users after release 4.12
Mitigate: rolled back the frontend; spinner gone in 10 min
Diagnose: Sentry showed unhandled rejection; API returned 422 with a new error
          shape our client didn't parse
Fix:      client handles any non-2xx via one ApiError; API kept the old shape
Prevent:  contract test between client and API (like ch15's client.test.js),
          alert on frontend error rate
Backend view: the API team changed the error format without versioning;
          Problem Details from day one would have avoided it.`, lang: "bash" },
          { type: "quiz", questions: [
            { q: "What comes first in a production incident?", options: ["Root-cause analysis", "Mitigation (rollback, flag off, shed load)", "Writing the postmortem", "Refactoring"], answer: 1, explain: "Stop the user impact first; investigate once it's contained." },
            { q: "Every route is slow, including a health route that touches nothing. Most likely?", options: ["Missing DB index", "Blocked event loop or CPU/GC starvation", "Slow client network", "CORS"], answer: 1, explain: "A shared process-level problem slows everything; a missing index hits only some queries." },
            { q: "Per-user data cached under the key \"summary\" causes…", options: ["Slightly stale data", "One user's data shown to others", "Nothing, Map is per request", "A syntax error"], answer: 1, explain: "The cache key must include everything that changes the result, especially user/tenant." },
            { q: "Which scaling change doesn't fix a retry storm against a struggling dependency?", options: ["Backoff with jitter", "A circuit breaker", "More app instances", "Capping retries"], answer: 2, explain: "More instances send even more retries." },
          ] },
          { type: "list", style: "takeaways", title: "Takeaways", items: [
            "Scenario shape: clarify → mitigate → diagnose with evidence → fix → prevent.",
            "\"Everything slow at once\" points at the process: loop, CPU, GC, pool.",
            "Name the tool: loop-delay metric, CPU profile, heap snapshot, EXPLAIN, traces.",
            "Per-process memory (caches, rate limits, idempotency, SSE) breaks at 2+ instances.",
            "Your frontend incidents are valid stories; add the backend view.",
          ] },
          { type: "list", style: "checklist", title: "I can…", items: [
            "Answer three random senior scenarios in under two minutes each using the five steps.",
            "List what breaks when TaskFlow runs on three instances, and the fix for each.",
            "Explain BOLA and show the query that prevents it.",
            "Explain how I'd test retry logic without waiting.",
          ] },
          { type: "refs", links: [
            { title: "Node.js: perf_hooks.monitorEventLoopDelay", url: "https://nodejs.org/api/perf_hooks.html#perf_hooksmonitoreventloopdelayoptions" },
            { title: "Node.js: Diagnostics: memory", url: "https://nodejs.org/en/learn/diagnostics/memory" },
            { title: "OWASP API Security Top 10 (2023)", url: "https://owasp.org/API-Security/editions/2023/en/0x11-t10/" },
            { title: "PostgreSQL: Using EXPLAIN", url: "https://www.postgresql.org/docs/current/using-explain.html" },
          ] },
        ],
      },
      // ───────────────────────── Lesson 3
      {
        id: "coding-drills",
        title: "JavaScript coding drills",
        priority: "Must know",
        crash: true,
        minutes: 20,
        blocks: [
          { type: "predict", question: "A user types \"n\", \"no\", \"node\" quickly. Which helper makes the search API get called <b>once</b> with \"node\"?",
            code: `input.addEventListener("input", helper((e) => api.search(e.target.value), 300));`,
            options: ["throttle", "debounce", "once", "memoize"], answer: 1,
            explain: `Debounce waits until the calls stop for 300 ms, then fires with the latest value. Throttle fires at most once per interval, so it would send "n" right away. Both come up constantly in live coding.` },
          { type: "callout", kind: "why", title: "Why this matters", html: `<p>Node live-coding rounds rarely ask for algorithms puzzles; they ask for <b>async utilities</b>: debounce, retry, concurrency limit, Promise.all, an event emitter, an LRU cache. They test closures, promises and timing, exactly the skills a backend needs. You've built most of these in earlier chapters; now do them from a blank editor.</p>` },
          { type: "text", html: `<p>How to run a live-coding answer:</p>
            <ol><li><b>Restate</b> the task and ask about edge cases (empty input? errors? order of results?).</li>
            <li><b>Write the signature and one usage example first</b>, so you and the interviewer agree on behaviour.</li>
            <li>Write the simplest version that works; <b>talk while you type</b>.</li>
            <li><b>Run it</b> on your example, then on an edge case.</li>
            <li>Name the limits and the next step ("this doesn't cancel the slow call; I'd pass an AbortSignal").</li></ol>
            <p>Each drill below has a task, a solution that runs, and the real output. Try it in a blank file first (or edit the runnable block), then compare.</p>` },
          { type: "callout", kind: "analogy", title: "Analogy: writing a custom hook", html: `<p>Writing <code>useDebounce</code> in React is the same closure-plus-timer idea as <code>debounce</code> here. Where it breaks: in React, cleanup runs on unmount for you; on a server nothing unmounts, so a forgotten timer or listener lives as long as the process. Always say how your utility cleans up.</p>` },
          { type: "stepper", title: "Live coding mapLimit, step by step", steps: [
            { label: "Restate", html: `<p>"Run <code>fn</code> over <code>items</code>, at most <code>limit</code> at once, results in input order. If one rejects, reject like Promise.all?" Interviewer: "yes".</p>` },
            { label: "Signature and example", html: `<pre><code>mapLimit([1..7], 3, fetchUser) // → ["user1",...,"user7"], never more than 3 in flight</code></pre>` },
            { label: "Idea", html: `<p>Start <code>limit</code> workers. Each worker loops: take the next index, await <code>fn</code>, store the result at that index.</p>`, lanes: { "In flight": ["1", "2", "3"], Waiting: ["4", "5", "6", "7"] } },
            { label: "One finishes", html: `<p>When item 1 resolves, that worker takes index 3 (item 4). Shared <code>next++</code> is safe because JS runs one callback at a time.</p>`, lanes: { "In flight": ["2", "3", "4"], Waiting: ["5", "6", "7"], Done: ["1"] } },
            { label: "Test and edge cases", html: `<p>Track active count and assert peak ≤ limit. Edge cases: empty list, limit bigger than list, a rejection (Promise.all rejects; the other workers keep running).</p>`, lanes: { Done: ["1", "2", "3", "4", "5", "6", "7"] } },
          ] },
          { type: "code", run: true, lang: "js", label: "Warm-up: run, then change the delays", code: DRILLS[0].solution, output: DRILLS[0].output },
          ...DRILLS.map((d, i) => ({ type: "exercise", kind: "independent", title: `Drill ${i + 1}: ${d.title}`, html: d.html, solution: d.solution, output: d.output, lang: "js" })),
          { type: "list", style: "mistakes", title: "Common mistakes in live coding", items: [
            "Starting to type before agreeing on behaviour and edge cases.",
            "Losing <code>this</code> or the latest arguments in debounce/throttle.",
            "Using <code>forEach(async ...)</code> and expecting it to wait.",
            "Promise.all clone that pushes results in completion order instead of input order.",
            "Never running the code; or never mentioning cleanup and limits.",
          ] },
          { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Implement <code>Promise.all</code>. What edge cases would you test?",
            short: `<p>Return a new promise; for each input, wrap it with <code>Promise.resolve</code> so plain values work, store each result at its index (not push, to keep input order), count down remaining, resolve when it hits zero, and pass <code>reject</code> as the error handler so the first rejection wins. Edge cases: empty array must resolve to <code>[]</code> immediately, non-promise values, results finishing out of order, and a rejection while others are pending.</p>`,
            wrong: `<p>Using <code>results.push(value)</code>: results come back in completion order, not input order.</p>` },
          { type: "bughunt", html: `<p>This "send reminders with a limit" helper sends all 1,000 at once, and the log line prints before any are sent. Why?</p>`,
            code: `async function sendAll(users) {
  const batch = [];
  users.forEach(async (u) => {
    await sendReminder(u);   // must not run more than 5 at once
  });
  console.log("all reminders sent");
}`,
            hint: "What does forEach do with the promise your callback returns?",
            answer: `<p><code>forEach</code> ignores returned promises: it starts all 1,000 async callbacks synchronously and returns immediately, so nothing is awaited and there's no limit. Use <code>await mapLimit(users, 5, sendReminder)</code> (drill 8), or a <code>for...of</code> loop with <code>await</code> if one at a time is fine. Also: the unused <code>batch</code> array is a hint the author meant to batch.</p>` },
          { type: "exercise", kind: "guided", title: "Two-pass drill routine", html: `<ol><li>Day 6 evening: do drills 1, 6, 7, 8, 9, 11 in a blank file, 10 minutes each, talking aloud.</li><li>Run each against the example in the drill. If the output differs, compare with the solution.</li><li>Day 7 morning: redo only the ones that took over 10 minutes.</li></ol>` },
          { type: "exercise", kind: "independent", title: "Extend: retry that respects an AbortSignal", html: `<p>Change drill 7 so <code>retry(fn, { signal })</code> stops immediately (no further attempts or waits) when the signal is aborted, rejecting with the signal's reason.</p>`, lang: "js",
            solution: `async function retry(fn, { retries = 3, base = 10, signal } = {}) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || signal?.aborted) throw signal?.aborted ? signal.reason : err;
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, Math.random() * base * 2 ** attempt);
        signal?.addEventListener("abort", () => { clearTimeout(t); reject(signal.reason); }, { once: true });
      });
    }
  }
}
const ac = new AbortController();
setTimeout(() => ac.abort(new Error("user cancelled")), 30);
retry(async () => { throw new Error("down"); }, { retries: 10, base: 20, signal: ac.signal })
  .catch((e) => console.log("stopped:", e.message));`, output: "stopped: user cancelled" },
          { type: "quiz", questions: [
            { q: "Your Promise.all clone uses <code>results.push(v)</code>. What's wrong?", options: ["Nothing", "Results are in completion order, not input order", "It never resolves", "It rejects on success"], answer: 1, explain: "Store by index: <code>results[i] = v</code>." },
            { q: "Why can workers in mapLimit share <code>next++</code> safely?", options: ["It's atomic in V8", "JavaScript runs one callback at a time on the main thread", "Promises lock variables", "It isn't safe"], answer: 1, explain: "No two workers run that line at the same moment; they interleave only at awaits." },
            { q: "A Map-based LRU evicts which key?", options: ["The largest value", "<code>map.keys().next().value</code>, the least recently used", "A random key", "The last inserted"], answer: 1, explain: "Map iterates in insertion order, and get() re-inserts to mark recent use." },
            { q: "withTimeout via Promise.race rejects after 50 ms. What happens to the slow operation?", options: ["It's cancelled", "It keeps running; you need an AbortSignal to stop it", "It throws", "Node kills it"], answer: 1, explain: "race only stops waiting; cancellation must be built in." },
          ] },
          { type: "list", style: "takeaways", title: "Takeaways", items: [
            "Agree on behaviour and edge cases before writing code.",
            "Closures + timers (debounce, throttle, once) and promises (all, race, retry, limit) are the core set.",
            "Keep input order by index; never forEach(async).",
            "Run your code on the example, then an edge case.",
            "Name the limits: cleanup, cancellation, memory bounds.",
          ] },
          { type: "list", style: "checklist", title: "I can…", items: [
            "Write debounce, retry with backoff and mapLimit from a blank file in under 10 minutes each.",
            "Implement Promise.all and explain its empty-array and ordering cases.",
            "Build an EventEmitter with once/off and explain why I copy the listener list.",
            "Explain why my withTimeout doesn't cancel work, and fix it with AbortSignal.",
          ] },
          { type: "refs", links: [
            { title: "Node.js: Events (EventEmitter)", url: "https://nodejs.org/api/events.html" },
            { title: "Node.js: util.promisify", url: "https://nodejs.org/api/util.html#utilpromisifyoriginal" },
            { title: "MDN: AbortSignal.timeout()", url: "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static" },
            { title: "MDN: Object.groupBy()", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/groupBy" },
          ] },
        ],
      },
      // ───────────────────────── Lesson 4
      {
        id: "mock-interviews",
        title: "Mock interviews: technical and senior/behavioural",
        priority: "Must know",
        crash: true,
        minutes: 20,
        blocks: [
          { type: "predict", question: "\"Tell me about a backend project you've built.\" You've built TaskFlow while preparing. Which opening is best?",
            code: `A) "I've been building Node backends in production for years..."
B) "It's a learning project, so it doesn't really count."
C) "This week I built TaskFlow, a task API in Express 5 with SQLite, JWT auth,
    integration tests and SSE. It's a learning project, but every part runs
    and has tests. Let me tell you one decision and one bug I fixed."
D) "I mostly do frontend, so I haven't built much backend."`,
            options: ["A", "B", "C", "D"], answer: 2,
            explain: `C is honest and concrete, and it invites the follow-up. A is a claim that falls apart at the second "why". B and D undersell real work you can defend in detail. Interviewers hire people who can explain decisions and trade-offs; you can, for every part of TaskFlow.` },
          { type: "callout", kind: "why", title: "Why this matters", html: `<p>Knowing the answers isn't the same as giving them under pressure. A full mock exposes the real problems: freezing on the first question, running long, no stories ready. Two mocks before the real thing is the cheapest improvement you can make in the last day.</p>` },
          { type: "text", html: `<p><b>Mock 1, technical (60 min):</b> fundamentals rapid-fire, one live-coding drill, one API design discussion, one scenario. <b>Mock 2, senior/behavioural (45 min):</b> your project story, an incident, a disagreement, a mistake, why backend, and your questions for them.</p>
            <p>For behavioural answers use <b>STAR</b>: <b>S</b>ituation, <b>T</b>ask (your part), <b>A</b>ction (what <i>you</i> did, the longest part), <b>R</b>esult (with a number if possible, and what you learned). Keep each story to about two minutes.</p>
            <p><b>The honest project story.</b> Separate what you <b>built and ran</b> (TaskFlow: Express 5 API, SQLite with migrations, scrypt + JWT, BOLA checks, node:test suite, health checks and graceful shutdown, SSE, React client) from what you <b>studied</b> (Postgres in production, Redis, Kubernetes, NestJS). Say both clearly. It's the strongest position you can take, because you can go deep on the first list.</p>` },
          { type: "callout", kind: "analogy", title: "Analogy: a dress rehearsal", html: `<p>Like a staging deploy before production: same steps, same timing, lower stakes. Where it breaks: a staging bug is fixed in code; a mock-interview bug (rambling, no example) is fixed only by repeating the mock. Record yourself or have a friend use the bank's timed mode.</p>` },
          { type: "stepper", title: "Mock 1 run-sheet (technical, 60 min)", steps: [
            { label: "0–5 min: intro", html: `<p>Your 60-second introduction: frontend years, what you built in TaskFlow, what role you want.</p>`, lanes: { Done: ["intro"] } },
            { label: "5–20: fundamentals rapid-fire", html: `<p>Timed mock from lesson 1's bank: 8 questions, mixed topics, 60 s each plus follow-ups.</p>`, lanes: { Done: ["intro", "fundamentals"] } },
            { label: "20–35: live coding", html: `<p>One drill picked by the interviewer (mapLimit, retry or Promise.all). Restate, example, code, run, limits.</p>`, lanes: { Done: ["intro", "fundamentals", "coding"] } },
            { label: "35–50: API design", html: `<p>"Design the endpoints for comments on tasks": resources, methods, status codes, pagination, auth and ownership, validation, error shape, indexes.</p>`, lanes: { Done: ["intro", "fundamentals", "coding", "API design"] } },
            { label: "50–60: one scenario + your questions", html: `<p>A random senior scenario from lesson 2, then two questions for the interviewer. Afterwards: write down three things to improve.</p>`, lanes: { Done: ["intro", "fundamentals", "coding", "API design", "scenario", "debrief"] } },
          ] },
          { type: "table", head: ["Mock 2 (senior/behavioural)", "Time", "What a strong answer shows"], rows: [
            ["Project story (TaskFlow)", "5 min", "Decisions + trade-offs, one real bug, honest scope"],
            ["Production incident", "5 min", "Mitigate first, evidence, prevention"],
            ["Disagreement", "4 min", "Listening, data over opinion, commitment"],
            ["Mistake that reached prod", "4 min", "Ownership, fix, process change"],
            ["Why backend / why us", "3 min", "Specific strengths, honest gap, plan"],
            ["Design follow-up from ch16", "15 min", "Clarify, estimate, simple design, trade-offs"],
            ["Your questions", "5 min", "Deploys, on-call, incidents, tests, success criteria"],
          ] },
          { type: "bank", title: "Mock 2 bank: behavioural (10)", mock: 5, questions: BEHAVIOURAL },
          { type: "code", lang: "bash", label: "Proof for your project story: the TaskFlow API test suite (Node 22.23.4)", code: `cd project/api
npm test --silent`, output: "# tests 18\n# suites 1\n# pass 18\n# fail 0",
            note: `<p>Being able to say "18 integration and unit tests pass, including BOLA checks for GET, PATCH and DELETE" is a concrete detail interviewers remember. Run it yourself before the interview so the number is current (output trimmed to the summary lines).</p>` },
          { type: "list", style: "mistakes", title: "Common mistakes in mock and real interviews", items: [
            "Overclaiming experience; it collapses at the second follow-up question.",
            "Underselling: \"it's just a course project\" instead of explaining real decisions.",
            "STAR stories that are all Situation and no Action.",
            "Saying \"we\" for everything, so the interviewer can't tell what you did.",
            "No questions for the interviewer.",
          ] },
          { type: "interviewer", level: "Senior", priority: "Must know", q: "Walk me through one technical decision in TaskFlow you'd defend, and one you'd change.",
            short: `<p>Defend: errors as RFC 9457 Problem Details through one error handler. Every client, the React app and the tests, parses one shape, and Express 5 forwards async errors so there's no try/catch in handlers. Change: rate limiting and idempotency keys live in process memory. That's fine on one instance, but on three instances limits and replays break, so in production I'd move both to Redis or Postgres. I documented that ceiling in DESIGN.md.</p>`,
            followup: `<p>Why SQLite and not Postgres? (Zero-install for the course via <code>node:sqlite</code>; same repository interface, so swapping to <code>pg</code> touches one file.)</p>` },
          { type: "exercise", kind: "guided", title: "Run Mock 1", html: `<p>Set a 60-minute timer. Follow the run-sheet stepper above with a friend as interviewer, or alone using the timed mock buttons and a blank editor. Record audio. Afterwards list three moments you hesitated and the chapter to revisit for each.</p>` },
          { type: "exercise", kind: "independent", title: "Write your two-minute project story", html: `<p>Write your TaskFlow story in STAR-like form: what it is, two decisions with trade-offs, one bug you found by running it, what you'd do for production, and what is study vs built. Read it aloud and time it.</p>`, lang: "bash",
            solution: `What: TaskFlow, a task-manager REST API (Express 5, node:sqlite, JWT, node:test)
      plus a React client with live updates over SSE. Learning project, all runnable.
Decision 1: layered factories with injected repos -> unit tests without HTTP,
      swapped the Map repo for SQLite without touching services.
Decision 2: cursor pagination (limit+1) instead of offset -> stable pages, uses index.
Bug: graceful shutdown waited 3.4 s because keep-alive sockets stayed open;
      fixed with Connection: close while draining + closeIdleConnections -> 0.4 s.
Production next: Postgres, Redis for rate limit/idempotency/SSE fan-out, OpenTelemetry.
Built vs studied: built everything above; studied Postgres ops, Kubernetes, NestJS.` },
          { type: "quiz", questions: [
            { q: "In STAR, which part should be the longest?", options: ["Situation", "Task", "Action", "Result"], answer: 2, explain: "Action is what you personally did: the part they're hiring for." },
            { q: "Best way to present a learning project?", options: ["As production experience", "Honestly, with real decisions, bugs and trade-offs", "Don't mention it", "Only list the technologies"], answer: 1, explain: "Depth on what you built beats breadth you can't defend." },
            { q: "\"We migrated to Postgres\" in a story. What's the risk?", options: ["None", "The interviewer can't tell what you did", "It's too technical", "It's too short"], answer: 1, explain: "Say \"I\" for your actions; credit the team separately." },
            { q: "Which is a good question to ask the interviewer?", options: ["What does the company do?", "How do you deploy and roll back, and how are incidents reviewed?", "How much vacation is there? (first question)", "None, to save time"], answer: 1, explain: "It shows backend thinking and tells you about the team's maturity." },
          ] },
          { type: "list", style: "takeaways", title: "Takeaways", items: [
            "Do two full mocks: technical (60 min) and senior/behavioural (45 min).",
            "STAR, two minutes, mostly Action, with a number in the Result.",
            "Built vs studied, said clearly, is a strength.",
            "Have one decision to defend and one to change in TaskFlow.",
            "Always bring questions about deploys, on-call, incidents and tests.",
          ] },
          { type: "list", style: "checklist", title: "I can…", items: [
            "Give a 60-second intro and a 2-minute TaskFlow story without notes.",
            "Tell an incident, a disagreement and a mistake story in STAR form.",
            "Finish Mock 1 within 60 minutes and list three improvements.",
            "Answer \"why backend?\" with specific strengths and an honest gap.",
          ] },
          { type: "refs", links: [
            { title: "Node.js: Test runner (node:test)", url: "https://nodejs.org/api/test.html" },
            { title: "RFC 9457: Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/rfc/rfc9457" },
            { title: "Express: Production best practices: performance and reliability", url: "https://expressjs.com/en/advanced/best-practice-performance.html" },
          ] },
        ],
      },
      // ───────────────────────── Lesson 5
      {
        id: "final-revision",
        title: "Final revision and readiness checklist",
        priority: "Must know",
        crash: false,
        minutes: 15,
        blocks: [
          { type: "predict", question: "The night before the interview, which plan gives the best result?",
            code: `A) Learn Kubernetes and GraphQL from scratch, 4 hours
B) Re-read all 17 chapters
C) Due flashcards, one timed mock, re-drill weak topics, sleep
D) Build a new project`,
            options: ["A", "B", "C", "D"], answer: 2,
            explain: `New topics the night before add stress, not skill. Retrieval practice (flashcards, timed answers) on your weak spots is what moves your score, and sleep consolidates it.` },
          { type: "callout", kind: "why", title: "Why this matters", html: `<p>After a week of material, the risk isn't missing knowledge; it's not being able to <b>retrieve</b> it quickly. A one-page map and a checklist tell you exactly where you stand and what to fix with the time left.</p>` },
          { type: "text", html: `<p>Use the cram sheet below as your one-page revision. For each row, say the one-liner aloud and explain it for 30 seconds. If you can't, follow the chapter link. Then work through the readiness checklist at the end and be honest: an unchecked box is a plan, not a failure.</p>` },
          { type: "callout", kind: "analogy", title: "Analogy: a release checklist", html: `<p>Before a frontend release you run the checklist: tests green, bundle size, feature flags, rollback plan. Interview readiness is the same: observable checks, not a feeling. Where it breaks: there's no rollback for an interview, but there's always a next one, and each one is practice.</p>` },
          { type: "table", head: ["Topic", "One-liner to say aloud", "Chapter"], rows: [
            ["Runtime", "V8 runs JS, libuv gives the loop and async I/O; one main JS thread, more threads underneath.", `<a href="#/ch02">ch02</a>`],
            ["Event loop", "timers → poll → check → close; nextTick + microtasks drain between callbacks.", `<a href="#/ch02">ch02</a>`],
            ["Async", "await yields only on real async work; CPU work blocks; limit concurrency.", `<a href="#/ch01">ch01</a>`],
            ["Streams", "pipeline() handles backpressure and errors; constant memory.", `<a href="#/ch03">ch03</a>`],
            ["Modules", "ESM default for new code; lockfile + npm ci; type stripping doesn't type-check.", `<a href="#/ch04">ch04</a>`],
            ["HTTP", "Idempotency decides retry safety; 401/403/404; one error shape; cursor pages.", `<a href="#/ch05">ch05</a>`],
            ["Express 5", "Middleware order; async errors forwarded; new path syntax.", `<a href="#/ch06">ch06</a>`],
            ["Structure", "routes → controller → service → repository; inject dependencies; validate at the edge.", `<a href="#/ch07">ch07</a>`],
            ["SQL", "Parameterized queries; indexes for real queries; transactions; avoid N+1.", `<a href="#/ch08">ch08</a>`],
            ["MongoDB", "Embed what's read together and bounded; reference otherwise; ESR indexes; block operator injection.", `<a href="#/ch09">ch09</a>`],
            ["Auth", "Slow salted hash; JWT is signed not encrypted; authz on every object (BOLA).", `<a href="#/ch10">ch10</a>`],
            ["Security", "OWASP API Top 10; headers, limits, rate limits; CORS isn't auth; SSRF.", `<a href="#/ch11">ch11</a>`],
            ["Testing", "Integration through HTTP; inject time; await everything; see it fail first.", `<a href="#/ch12">ch12</a>`],
            ["Performance", "Measure loop delay; cache-aside with TTL; retries with jitter + idempotency; timeouts.", `<a href="#/ch13">ch13</a>`],
            ["Production", "JSON logs with request ID; liveness vs readiness; graceful SIGTERM; expand/contract.", `<a href="#/ch14">ch14</a>`],
            ["React + API", "One client, token in memory, abort stale requests, SSE for push.", `<a href="#/ch15">ch15</a>`],
            ["System design", "Clarify → estimate → simple design → deep dive → trade-offs; modular monolith first.", `<a href="#/ch16">ch16</a>`],
          ] },
          { type: "stepper", title: "The last 24 hours", steps: [
            { label: "Evening before (90 min)", html: `<p>Due flashcards (Review page). One timed mock of 8 questions. Re-drill the two weakest topics from the Dashboard's weak-topics list.</p>` },
            { label: "Evening before (15 min)", html: `<p>Read your project story and three STAR stories aloud once. Prepare two questions for the interviewer. Stop. Sleep.</p>` },
            { label: "Morning (30 min)", html: `<p>One coding drill from a blank file (mapLimit or retry) to warm up. Run <code>npm test</code> in <code>project/api</code> so your numbers are current.</p>` },
            { label: "During", html: `<p>Clarify before answering. Think aloud. Say "I don't know, here's how I'd find out" when true. Ask for the follow-up rather than guessing what they want.</p>` },
            { label: "After", html: `<p>Write down every question you were asked and how you answered within the hour. Add the misses to your flashcards. That list is your best preparation for the next round.</p>` },
          ] },
          { type: "code", lang: "bash", label: "Full audit: the course quality gate (run on this machine)", code: `node tools/check.mjs`, output: "✓ ch00 Start Here: Welcome to TaskFlow: 3 lessons, 4 cards, 2 boss Qs\n...\n✓ ch17 Question Bank, Mock Interviews & Final Revision: 5 lessons, 12 cards, 7 boss Qs\n\nAll content checks passed.",
            note: `<p>The same habit as a CI gate before a release: one command that says the whole thing is consistent. Lines for ch01–ch16 trimmed.</p>` },
          { type: "list", style: "mistakes", title: "Common last-day mistakes", items: [
            "Starting a big new topic the night before.",
            "Re-reading instead of recalling (reading feels productive; recall is what works).",
            "Skipping sleep for one more chapter.",
            "Not re-running the project, then quoting stale numbers or features.",
            "Treating one bad interview as a verdict instead of data for the next.",
          ] },
          { type: "interviewer", level: "Beginner", priority: "Must know", q: "What would you like to learn next in backend development?",
            short: `<p>Be specific and connected to the role: "Running Postgres in production: query plans on real data, connection pooling with PgBouncer, and zero-downtime migrations. I've done the basics on SQLite in TaskFlow with migrations and EXPLAIN, and I want to see them at scale." It shows self-awareness and a plan.</p>`,
            wrong: `<p>"Everything!" or naming something unrelated to the job.</p>` },
          { type: "exercise", kind: "guided", title: "Cram-sheet pass", html: `<p>Go down the table. For each row, cover the one-liner, say it from memory, and add a 30-second explanation. Tick rows you nailed; for the rest, open the chapter's boss round.</p>` },
          { type: "exercise", kind: "independent", title: "Your own readiness score", html: `<p>Count the checklist below. Under 12 of 16: spend tomorrow on the weak chapters' boss rounds and one more mock. 12 or more: do drills and stories only. Write the plan in three lines.</p>`, lang: "bash",
            solution: `Score: 11/16 (missing: Postgres EXPLAIN reading, graceful shutdown order,
       STAR mistake story, mapLimit under 10 min, system design estimate)
Tomorrow AM: ch08 L2 + ch14 L3 boss rounds; mapLimit + retry drills from blank
Tomorrow PM: write mistake story; Mock 2 with a friend; ch16 L1 estimate drill` },
          { type: "quiz", questions: [
            { q: "Which revision method works best in the last day?", options: ["Re-reading chapters", "Retrieval: flashcards and timed answers aloud", "Watching videos", "Highlighting notes"], answer: 1, explain: "Recalling under light pressure strengthens memory more than re-reading." },
            { q: "An interviewer asks about a tool you never used. Best move?", options: ["Bluff", "Say so, then reason from related experience", "Say you'll learn it later and stop", "Ask to skip"], answer: 1, explain: "Honesty plus reasoning beats a bluff that gets caught." },
            { q: "Right after an interview you should…", options: ["Forget it", "Write down the questions and your answers, add misses to flashcards", "Email the interviewer your corrections immediately", "Start a new course"], answer: 1, explain: "That list is the best preparation for the next round." },
          ] },
          { type: "list", style: "takeaways", title: "Takeaways", items: [
            "One page, seventeen one-liners: say them aloud.",
            "Recall beats re-reading; sleep beats one more chapter.",
            "Re-run the project so your numbers are current.",
            "Be honest about built vs studied.",
            "Every interview is data for the next one.",
          ] },
          { type: "list", style: "checklist", title: "Interview readiness checklist", items: [
            "Explain the event loop, microtasks and what blocks it, with a demo I can describe.",
            "Explain worker pool vs worker threads vs cluster and when to use each.",
            "Build and explain an Express 5 API: middleware order, routers, one error handler.",
            "Choose status codes, idempotency and pagination for a new endpoint and defend them.",
            "Write parameterized SQL, pick an index from a query, use a transaction.",
            "Explain embed vs reference in MongoDB and NoSQL injection.",
            "Explain password hashing, JWT (signed, not encrypted), sessions vs JWT, and BOLA.",
            "Name five OWASP API risks and the TaskFlow fix for each.",
            "Write an integration test with node:test and explain how to test time-based code.",
            "Diagnose a blocked loop and a memory leak, naming the tools.",
            "Explain retries with backoff + jitter, idempotency keys, timeouts and circuit breakers.",
            "Explain liveness vs readiness, graceful shutdown and expand/contract migrations.",
            "Connect a React client: CORS vs proxy, token storage trade-off, SSE vs WebSockets.",
            "Run a system-design answer for a URL shortener in 35 minutes.",
            "Write debounce, retry and mapLimit from a blank file.",
            "Tell my TaskFlow story and three STAR stories in two minutes each.",
          ] },
          { type: "refs", links: [
            { title: "Node.js: Previous releases (LTS schedule)", url: "https://nodejs.org/en/about/previous-releases" },
            { title: "Express: Security best practices", url: "https://expressjs.com/en/advanced/best-practice-security.html" },
            { title: "OWASP Cheat Sheet Series: Node.js Security", url: "https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html" },
          ] },
        ],
      },
    ],
    flashcards: [
      { q: "Four beats of a fundamentals answer?", a: "Define, how it works, a (TaskFlow) example, a trade-off or pitfall. Under 60 seconds." },
      { q: "Five steps of a scenario answer?", a: "Clarify and size → mitigate → diagnose with evidence → fix the root cause → prevent recurrence." },
      { q: "Every route slow, including a no-dependency health route. First suspect?", a: "The process itself: blocked event loop, CPU or GC starvation. Check event-loop delay and take a CPU profile." },
      { q: "What breaks when TaskFlow runs on 3 instances?", a: "Per-process state: rate limiter, idempotency store, caches, SSE fan-out. Move to Redis/Postgres and a pub/sub." },
      { q: "Debounce vs throttle?", a: "Debounce: fire once after calls stop for <i>ms</i> (search box). Throttle: fire at most once per <i>ms</i> (scroll, progress)." },
      { q: "Promise.all clone: two classic bugs?", a: "Pushing results (wrong order) instead of <code>out[i] = v</code>; not resolving <code>[]</code> for empty input." },
      { q: "Why is <code>forEach(async ...)</code> a bug?", a: "forEach ignores returned promises: nothing is awaited and there's no concurrency limit. Use for...of with await, Promise.all or mapLimit." },
      { q: "How does a Map-based LRU find the oldest key?", a: "<code>map.keys().next().value</code>: Map iterates in insertion order; get() deletes and re-sets to mark recent use." },
      { q: "Does Promise.race-based timeout cancel the slow work?", a: "No, it only stops waiting. Cancel with an AbortSignal (e.g. <code>AbortSignal.timeout(ms)</code> passed to fetch)." },
      { q: "STAR?", a: "Situation, Task (your part), Action (what <i>you</i> did, the longest part), Result (with a number and the lesson)." },
      { q: "How to present TaskFlow honestly?", a: "A learning project where everything runs and is tested; name decisions, a real bug you fixed, and separate built from studied." },
      { q: "Best last-24-hours plan?", a: "Due flashcards, one timed mock, re-drill weak topics, stories aloud once, sleep. No new big topics." },
    ],
    boss: [
      { level: "Beginner", priority: "Must know", q: "Explain the Node.js event loop to a frontend developer in one minute.",
        short: `<p>It's the same idea as the browser's loop: one main JS thread runs one callback at a time, and async work finishes in the background and queues a callback. Node's version uses libuv and has phases: timers, poll for I/O, check for setImmediate, close callbacks; between callbacks it drains nextTick and promise microtasks. The consequence: anything synchronous and slow blocks every request, so CPU-heavy work goes to worker threads or a queue.</p>`,
        wrong: `<p>"Node runs each request on its own thread."</p>` },
      { level: "Intermediate", priority: "Must know", q: "Implement a concurrency limit for an array of async tasks and explain it.",
        short: `<p>Start <code>limit</code> workers; each loops taking the next index from a shared counter, awaits the task, and stores the result at that index, so order is kept. Sharing the counter is safe because JS runs one callback at a time. Wait for all workers with Promise.all. Edge cases: empty array, limit larger than the list, and what to do on rejection: fail fast like Promise.all, or collect errors like allSettled.</p>` },
      { level: "Intermediate", priority: "Must know", q: "Design the endpoints for comments on TaskFlow tasks.",
        short: `<p><code>GET /v1/tasks/:id/comments</code> with cursor pagination, <code>POST /v1/tasks/:id/comments</code> returning 201 + Location, <code>PATCH</code> and <code>DELETE /v1/comments/:id</code> for the author only. Check the caller can see the task (404 otherwise), validate body length, sanitize on output to avoid XSS, Problem Details errors, index <code>(task_id, id)</code>, and emit an SSE event for live updates.</p>`,
        followup: `<p>Who can delete a comment: the author, the task owner, or both? (A rule for the service layer, plus a test for each role.)</p>` },
      { level: "Senior", priority: "Must know", q: "Your API's p99 latency doubled after a deploy, only on <code>GET /v1/tasks</code>. Walk me through it.",
        short: `<p>One route only, so look at what changed for it, not the process. Mitigate by rolling back if it's user-visible. Compare the deploy diff for that route's code path: a new query, a removed index in a migration, N+1 from a new field, a bigger payload. Check traces for where the time goes, run EXPLAIN on the query, fix, and add a latency check or query-count test for that route.</p>` },
      { level: "Senior", priority: "Must know", q: "How do you make a retried POST safe?",
        short: `<p>The client sends an Idempotency-Key per logical action and reuses it on retry. The server stores key, user, body fingerprint and response in a shared store with a TTL; a repeat returns the stored response, a different body with the same key is rejected, and a concurrent duplicate gets 409. Combine with retries using backoff and jitter, and only automatically retry what's idempotent.</p>` },
      { level: "Senior", priority: "Should know", q: "Tell me about a technical decision you'd change in your last project.",
        short: `<p>In TaskFlow I kept rate-limit counters and idempotency keys in process memory. It was the right call for one instance with zero dependencies, and I documented the ceiling. With three instances, limits multiply and replays miss, so I'd move both to Redis (or Postgres for idempotency, since it should be durable) and add a test that runs two app instances against the same store.</p>` },
      { level: "Beginner", priority: "Should know", q: "Why do you want to move from frontend to backend, and what's your gap?",
        short: `<p>I've spent years consuming APIs and I know what good contracts save a UI team; I want to own that side. I've built and tested a real Express 5 API with SQL, auth, tests, health checks and live updates. My gap is operating databases and services at production scale; I've studied it, and I'd close it by pairing on on-call and owning a service end to end.</p>` },
    ],
  });
})();
