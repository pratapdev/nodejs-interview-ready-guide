# Build status

**Next chapter:** none: all 18 chapters (ch00–ch17) are built. Next step: share via GitHub Pages (see memory/plan).

## Session log (newest first)

### Session 17 — 2026-12-16 — ch17 Question Bank, Mock Interviews & Final Revision
- Created `content/ch17-final-revision.js` (5 lessons, 12 flashcards, 7 boss Qs; ⚡ on lessons 1, 3, 4). Ticket TF-117 (sit in on hiring, two mocks with Priya, honest project story, full audit). Manifest `file` set.
- Lessons: Question bank: fundamentals ⚡ (52 Qs) · Senior scenarios: API, data, security and testing (25 senior + 12 API/DB/security/testing) · JavaScript coding drills ⚡ (16 drills + AbortSignal retry extension) · Mock interviews: technical and senior/behavioural ⚡ (run-sheet stepper, mock 2 table, 10 behavioural Qs, honest project story) · Final revision and readiness checklist (17-row cram sheet, last-24-hours stepper, 16-item checklist).
- New block type `bank` (D29) in `js/app.js` + `tools/check.mjs` + `.bank-bar` CSS: text/topic/level filters and a timed mock mode (random N from the current filter, auto-started 60 s drill, Next question).
- Verified: all 17 drill/extension solutions + the runnable block run in Node vm with outputs matching (scratch verify17.mjs); fixed the LRU drill printing bare `undefined` (browser runner drops it). order.mjs/.cjs and lag.mjs run on Node 22.23.4, real output pasted; `npm test` in project/api 18/18.
- Checks: `node tools/check.mjs` passes (all 18 chapters = full audit); browser: 5 lessons + boss render, no console errors, bank filters (Express 8, Express+Senior 0, "jwt" 1), mock runs 8 questions to "Mock done", Run block output matches; mobile 375 px no horizontal overflow on all ch17 pages.

### Session 16 — 2026-12-16 — ch16 System Design Round & NestJS
- Created `content/ch16-system-design-nest.js` (5 lessons, 13 flashcards, 7 boss Qs; ⚡ on lessons 1, 2, 4). Ticket TF-116 (40k-user customer, share links, notifications, multi-instance live updates, "12 microservices" proposal, NestJS question). Manifest `file` set.
- Lessons: How to run a system-design answer ⚡ · Design: URL shortener ⚡ · Design: notification service and chat/real-time · Monolith vs microservices ⚡ · NestJS mapped to Angular. Planned notification and chat lessons merged into one; "design decision trees" = framework stepper + notification stepper + Nest pipeline stepper.
- `project/api/docs/DESIGN.md`: scale-out design (per-process stores → Redis/Postgres, share links, outbox notifications, stay modular monolith, no Nest rewrite). No runtime code changed (D28).
- Ran with node: base62.mjs, notify.mjs, di.mjs (real output pasted); browser calculator `run: true` output checked. NestJS code labelled reference. Verified Nest 11 → Express 5 default via docs.nestjs.com/v11/migration-guide.
- Checks: `node tools/check.mjs` passes; all 5 lessons + boss render at #/ch16, no console errors; Run block, stepper, mobile width OK.

### Session 15 — 2026-12-16 — ch15 React + Express Integration & Real-time
- Created `content/ch15-react-express.js` (5 lessons, 13 flashcards, 7 boss Qs; ⚡ on lessons 1–3). Ticket TF-115 (scattered fetch, Monday CORS errors, JWT in localStorage, blank list after expiry, filter race, slow checkbox, live updates). Manifest `file` set.
- Lessons: One API client: base URL, errors and UI states ⚡ · CORS locally, the dev proxy, and production origins ⚡ · Auth in the SPA: where the token lives, 401s and expiry ⚡ · Pagination, filter races and optimistic updates · Real-time: polling, SSE and WebSockets. Planned "end-to-end request walkthrough" = lesson 2 stepper (proxy vs direct) + lesson 5 stepper.
- `project/api`: `src/tasks/stream.js` (`GET /v1/tasks/events` SSE: per-user filter, heartbeat, cleanup on close, `Connection: close`), service emits `task` events via injected EventEmitter (`createApp({ events })`), route before `/:id`, `server.js` emits `shutdown` to end streams. 18/18 API tests still pass.
- `project/web` started (Project C): Vite 8 + React 19, `src/api.js` (framework-free client: ApiError w/ Problem Details, 401 → onUnauthorized, Idempotency-Key, fetch-based SSE reader), `src/App.jsx` (in-memory token, login/register, filter w/ AbortController, cursor "Load more", optimistic create/toggle with rollback, live SSE with reconnect), `vite.config.js` proxy `/v1` → :3000, `test/client.test.js` contract test vs real API (2/2 pass), `sse-raw.mjs`, `shutdown-sse.mjs`. `.claude/launch.json` gains `api` and `web` (port 5174 so it doesn't clash with the course). `project/.gitignore` ignores dist/.
- Found by running: ended SSE stream left a keep-alive socket holding `server.close()` → `Connection: close` on stream responses (3 real runs pasted).
- Verified: `npx vite build` OK; React app in browser via Vite proxy: register, optimistic add, toggle, task created from another client appeared live via SSE, no console errors. Runnable blocks (race, optimistic, SSE parser) verified in Node and browser; outputs match.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run blocks match, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch15 pages.

### Session 14 — 2026-12-14 — ch14 Production Readiness & Deployment
- Created `content/ch14-production.js` (5 lessons, 13 flashcards, 7 boss Qs; ⚡ on lessons 1–3). Ticket TF-114 (free-text logs, /health "ok" while DB down, dropped requests on deploy, 1.2 GB root image, rename migration crashed old pods). Manifest `file` set.
- Lessons: Observability: structured logs, request ids, metrics and traces ⚡ · Health checks: liveness vs readiness ⚡ · Graceful shutdown: SIGTERM, draining and timeouts ⚡ · Config, secrets and Docker basics · CI/CD, safe migrations and rollback (incl. prod-readiness checklist table). "config & env validation" folded into lesson 4.
- `project/api`: JSON logger (`log()` + request logger with requestId/status/ms/userId; errors.js logs 5xx as JSON), `/health/live` (+ `/health` alias) and `/health/ready` (injected `ready()`, 503 when false/throwing), graceful shutdown in `server.js` (readiness flip, `Connection: close` while draining, `server.close` + `closeIdleConnections`, unref'd forced exit, `SHUTDOWN_TIMEOUT_MS` validated config), `Dockerfile` + `.dockerignore`, `test/health.test.js`. 18/18 tests pass; smoke.mjs passes.
- Node examples run on v22.23.4, real output pasted: real server.js logs + simulated SIGTERM (process.emit; Windows can't deliver SIGTERM to a child), shutdown.mjs (found keep-alive keeps close() waiting 3.4 s → Connection: close fix → 0.4 s), als.mjs (AsyncLocalStorage), redact (run block), bad SHUTDOWN_TIMEOUT_MS exit 1, expand migration SQL on node:sqlite. Docker/K8s/GitHub Actions snippets labelled not run (no Docker here).
- Steppers: graceful shutdown, expand/contract rename. Bug hunts: body-logging middleware, SIGTERM handler order, Dockerfile.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run block matches, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch14 pages.

### Session 12 — 2026-12-14 — ch12 Testing & Debugging
- Created `content/ch12-testing.js` (5 lessons, 14 flashcards, 7 boss Qs; ⚡ on lessons 1, 2, 4). Ticket TF-112 (BOLA regression shipped untested, `npm test` with node:test, retry tested without real waits, green-but-broken test, "Report export failed" with no cause). Manifest `file` set.
- Lessons: Unit vs integration vs e2e ⚡ · node:test and HTTP integration tests (fetch or Supertest) ⚡ · Mocks, stubs, fakes and fake timers · Async test pitfalls ⚡ · Debugging: inspector, stack traces, error.cause. "Which test type?" = lesson 1 stepper + guided exercise + quiz.
- `project/api`: `npm test` = `node --test "test/**/*.test.js"` (glob so `test/helpers.js` isn't run as a test file: found by running bare `node --test`). `test/helpers.js` (startApp: listen(0) + fetch, register helper), `token.test.js` (unit, injected `now`), `service.test.js` (unit, in-memory repo fake + `t.mock.method` spy), `tasks.api.test.js` (integration: 401, 201+Location, 422, BOLA GET/PATCH/DELETE, cursor walk). 14/14 pass (~1.6 s); coverage 94% lines via `--experimental-test-coverage`. No new dependencies (Supertest shown as labelled reference). smoke.mjs still passes.
- Node examples run on v22.23.4, real output pasted: spec reporter run, mocks.test.mjs (MockTimers prints ExperimentalWarning on 22.23), forgot.test.mjs (missing await → ✔ + "asynchronous activity after the test ended"), trace.mjs (async stack + cause), `--inspect-brk` banner; 413 exercise solution run as a test.
- Steppers: risk → test level, one integration test, lying-test timeline, debugging method. Runnable: fake vs mock, 12-line runner (verified in Node vm and browser; output matches). Bug hunts: fixed port + unclosed server; forEach(async).
- Fixed renderer bug (all chapters): quiz/predict option text was HTML-escaped, so `<code>` showed literally (ch11, ch12) and ch11's `&lt;` showed as text → options rendered as trusted HTML (D23); checked ch04 `<2.0.0` options still render.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run blocks match, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch12 pages.

### Session 9 — 2026-12-14 — ch09 MongoDB & Mongoose Lab
- Created `content/ch09-mongodb.js` (5 lessons, 14 flashcards, 7 boss Qs; ⚡ on lessons 1, 2, 5). Ticket TF-109 (acquired NoteHub runs Mongo: SQL vs Mongo answer for the CTO, unbounded embedded activity, missing list index, `$ne` login injection). Manifest `file` set.
- Lessons: Documents vs rows: when to choose MongoDB ⚡ · Embedding vs referencing ⚡ · Indexes and query shape: ESR and explain() · Mongoose schemas, validation and the gotchas · NoSQL injection ⚡. Schema design exercise = lesson 2 exercises.
- No project code change (D20): TaskFlow stays on SQLite; Mongo/Mongoose code is labelled reference, not run (no MongoDB server on this machine).
- Steppers: embed-or-reference decision, login request unsafe vs fixed. Runnable: two shapes, ESR index model, schema cast (verified in Node vm and browser; output matches). Node examples run on v22.23.4, real output pasted: shape.mjs, inject.mjs. Bug hunts: unbounded activity array; update validators + CastError; raw $regex + filter spreading.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run blocks match, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch09 pages.

### Session 8 — 2026-12-14 — ch08 SQL Databases & Persistence
- Created `content/ch08-sql.js` (5 lessons, 15 flashcards, 7 boss Qs; ⚡ on lessons 1–4). Ticket TF-108 (data lost on deploy, migrations, parameterized SQL, fast status filter, task+activity atomic, N+1 assignee screen). Manifest `file` set.
- Lessons: From Map to SQL: driver vs ORM, keys and joins ⚡ · Indexes and EXPLAIN ⚡ · Transactions, ACID and isolation levels ⚡ · Parameterized queries, pooling and the N+1 problem ⚡ · Migrations and Project B on SQLite. Planned "pooling/N+1/parameterized" and "DB vs driver vs ORM" folded into lessons 4 and 1.
- `project/api` on SQLite: `migrations/001_create_tasks.sql`, `002_tasks_status_index.sql`, `src/db.js` (openDb + 20-line migration runner, schema_migrations, WAL), `src/tasks/sqlite-repository.js` (same interface as Map repo, prepared parameterized statements, RETURNING). `config.dbPath` (env DB_PATH, default taskflow.db); `server.js` uses the SQLite repo; `smoke.mjs` runs on SQLite :memory: (or `memory` arg for the Map repo): identical output. `project/.gitignore` ignores *.db files. Service/controller/routes unchanged.
- Steppers: LEFT JOIN nested loop, lost update + fixes, migration runner at startup. Runnable: JS join, N+1 vs batch (both verified in Node vm and browser; output matches). Bug hunts: pool.query transaction, sort injection + N+1.
- Node examples run on v22.23.4 (node:sqlite, SQLite 3.53.4; prints ExperimentalWarning without --no-warnings), real output pasted: joins.mjs (FK enforced by default), explain.mjs (SCAN → SEARCH USING INDEX; comparisons not ms), tx.mjs, inject.mjs, nplus1.mjs, persist.mjs (two runs), smoke.mjs; exercise plans (status,id index, lower(title) expression index) verified. pg examples labelled not run.
- Fixed renderer bug (all chapters): interviewer/boss `q` and flashcard `q` were HTML-escaped, so `<code>` showed literally (e.g. ch07 boss) → rendered as trusted HTML like D13; search results strip tags.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run blocks match, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch08 pages.

### Session 7 — 2026-12-14 — ch07 Clean REST API: TaskFlow Task Manager
- Created `content/ch07-clean-api.js` (5 lessons, 14 flashcards, 7 boss Qs; ⚡ on lessons 1–3). Ticket TF-107 (split layers, validation/mass assignment, error classes, cursor paging + status filter, fail-fast config, "done tasks can't be renamed" rule). Manifest `file` set.
- Lessons: Layers route → controller → service → repository ⚡ · Validation and DTOs ⚡ · Error classes, 404s and one error path ⚡ · Pagination and filtering · Config validation at startup + Project B assembled. "Which layer owns this?" sorter = layer table + quiz + bug hunt.
- `project/api` refactored (Project B): `src/config.js` (loadConfig, exit 1 on bad env), `src/errors.js` (AppError/ValidationError/NotFoundError/ConflictError), `src/tasks/{routes,controller,validation,service,repository}.js` (factories, repo injected via `createApp({ config, taskRepo })`), removed `src/routes/tasks.js`. `errorHandler` unchanged. `smoke.mjs` now 15 calls (validation, paging, bad cursor, 409, 404s).
- Steppers: PATCH through the layers, limit+1 cursor paging. Runnable: parseCreateTask, cursor pager (both verified in Node vm and browser; output matches).
- Node examples run on v22.23.4 + Express 5.3.0, real output pasted: smoke.mjs, svc-demo.mjs (service without HTTP), err-demo.mjs (name/cause), bad-config startup (exit 1). Verified Express 5 simple query parser: repeated keys → array, `filter[x]` not nested.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run blocks match, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch07 pages.

### Session 6 — 2026-12-14 — ch06 Express Fundamentals (Express 5)
- Created `content/ch06-express.js` (5 lessons, 13 flashcards, 7 boss Qs; ⚡ on lessons 1–4). Ticket TF-106 (first Express server, request ids, Problem Details errors, 404, async crash). Manifest `file` set.
- Lessons: Express vs node:http ⚡ · Routing, params and the Express 5 path syntax ⚡ · Middleware, next() and order ⚡ · Error middleware: Express 5 async errors vs 4 ⚡ · Routers, modular routes and the TaskFlow API skeleton. "Start project/api" folded into lesson 5.
- Started `project/api` (ESM, Express 5.3.0): `src/app.js` (createApp), `src/server.js`, `src/middleware/{requestId,logger,errors}.js`, `src/routes/tasks.js` (in-memory Map: POST/GET/GET :id/DELETE), `smoke.mjs`. `project/.gitignore` ignores node_modules. Run: `cd project/api && npm install && node smoke.mjs`.
- Steppers: route matching for /tasks/stats, request lifecycle through TaskFlow middleware. Runnable: 15-line middleware engine (verified in Node vm and browser; output matches).
- Node examples run on v22.23.4 + Express 5.3.0, real output pasted: hello, routes (incl. Express 5 rejecting '/old/*'), order (hanging route + AbortSignal.timeout), errors (sync + async forwarded, req.body undefined), router (mergeParams), smoke.mjs; exercise solutions for query parsing and next('route') also run.
- Fixed checker bug: `tools/check.mjs` placeholder regex was case-insensitive, so the task status "todo" failed the gate → TODO/TBD now matched case-sensitively.
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run block matches, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch06 pages.

### Session 5 — 2026-12-14 — ch05 HTTP & REST API Design
- Created `content/ch05-http-rest.js` (5 lessons, 14 flashcards, 7 boss Qs; ⚡ on methods/idempotency and status codes). Ticket TF-105 (200-with-error, RPC URLs, duplicate tasks from retries, React CORS error). Manifest `file` set.
- Lessons: Request and response anatomy · Methods: safe, idempotent and the retry problem ⚡ · Status codes and one consistent error shape (RFC 9457) ⚡ · Resources, versioning, pagination and filtering · CORS and preflight, without the myths. "Consistent error shape" folded into lesson 3.
- Steppers: life of one API request, Idempotency-Key retry, CORS preflight. Runnable: retry simulator, offset-vs-cursor (both verified in Node vm and in the browser; output matches).
- Node examples run on v22.23.4 with node:http + built-in fetch, real output pasted: anatomy.mjs, problem.mjs, cors.mjs (content code verified byte-identical to the run files).
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, run blocks match, stepper reaches end, quiz feedback works, no console errors; mobile 375 px no horizontal overflow on all ch05 pages.

### Session 4 — 2026-12-14 — ch04 npm, Modules & TypeScript for Node
- Created `content/ch04-npm-modules-ts.js` (4 lessons, 13 flashcards, 7 boss Qs; ⚡ on CJS vs ESM and package.json/semver/npm ci). Ticket TF-104 (mixed modules, CI drift, committed .env, TS for shared task types). Manifest `file` set.
- Lessons: CommonJS vs ES modules ⚡ · package.json, semver, lockfiles and npm ci ⚡ · Config, secrets and supply-chain hygiene · TypeScript for Node: tsc, type stripping and typing Express.
- Steppers: package.json → node_modules (lock + npm ci), what happens to a .ts file. Runnable semver range checker (verified in Node vm, output matches).
- Node examples run on v22.23.4, real output pasted: main.mjs (ESM importing CJS/ESM/JSON), old.cjs (require(esm)), live-binding vs CJS copy, config.mjs (process.loadEnvFile + validation), --env-file, task.ts (type stripping on by default, no warning), en.ts (ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX; 1 with --experimental-transform-types). Express typing example is labelled not-run (needs packages).
- Fixed renderer CSS bug (all chapters): long inline `<code>` overflowed at 375 px → `:not(pre) > code { overflow-wrap: anywhere }` in `css/style.css`.
- Checks: `node tools/check.mjs` passed; browser: 4 lessons + boss render, runnable block output matches, stepper reaches end, quiz feedback works, no console errors; mobile 375 px: no horizontal overflow on ch01–ch04 pages checked.

### Session 3 — 2026-12-14 — ch03 Core APIs: fs, path, events, Buffers & Streams
- Created `content/ch03-core-apis.js` (5 lessons, 13 flashcards, 7 boss Qs; ⚡ on process/env/signals and streams). Ticket TF-103 (streaming gzip export, safe file names, env config, export events, graceful shutdown). Manifest `file` set.
- Lessons: fs/promises + path (safeJoin) · process: env, argv, exit codes, signals ⚡ · EventEmitter · Buffer & split-character bug · Streams, pipeline() & backpressure ⚡. Planned "Project A lab" folded into lesson 5's independent exercise (export CLI combining all APIs).
- Steppers: graceful shutdown, **backpressure simulator** (matches bp.mjs).
- Node examples run on v22.23.4, real output pasted: paths.mjs, fsdemo.mjs, proc.mjs, sig.mjs (SIGTERM simulated with process.emit, because process.kill SIGTERM on Windows terminates without running handlers), ev.mjs, buf.mjs, bp.mjs, stream.mjs. Also ran: Project A solution, base64url, StringDecoder, parseArgs, once + AbortSignal. Node 22 default highWaterMark verified: 16384 bytes / 16 objects; fs read stream 65536.
- Fixed renderer bug (all chapters): quiz question text was HTML-escaped, so `<code>` showed literally in ch01/ch02/ch03 quizzes → `js/app.js` R.quiz renders q.q as HTML (D13).
- Checks: `node tools/check.mjs` passed; browser: 5 lessons + boss render, runnable MiniEmitter output matches, stepper reaches the end, quiz feedback works, no console errors, mobile 375 px no horizontal overflow.

### Session 2 — 2026-12-14 — ch02 Node.js Architecture & the Event Loop
- Created `content/ch02-event-loop.js` (5 lessons, 13 flashcards, 7 boss Qs; ⚡ on lessons 1–3). Ticket TF-102 (sync CSV export froze the API). Manifest `file` set.
- Lessons: What Node is (and isn't): V8 + libuv ⚡ · Blocking vs non-blocking ⚡ · Event-loop phases, nextTick & microtasks ⚡ · Worker pool vs worker threads vs child process vs cluster · When (not) to use Node. Merged planned "What Node is" and "V8 + libuv" into lesson 1 (5 lessons).
- Steppers: blocking timeline (CSV incident), event-loop phase visualizer (order.cjs).
- Node examples run on v22.23.4, real output pasted: pool.mjs (4-thread pool), blocking.mjs, order.cjs, CJS vs ESM nextTick/promise order, worker.mjs, worker round-trip solution. Timing-dependent scripts print comparisons, not ms.

## Checks (latest session)
- `node tools/check.mjs`: passed (ch02 5 lessons/13 cards/7 boss).
- All `run: true` blocks and pure-JS exercise solutions executed in Node vm: outputs match.
- Browser: all 5 lessons + boss render, stepper steps to the end, runnable block output matches, no console errors; mobile 375 px: no horizontal overflow on any ch02 page.

### Session 1 — 2026-12-14 — ch01 JavaScript Bridge for Backend
- Created `content/ch01-js-bridge.js` (6 lessons, 14 flashcards, 7 boss Qs; ⚡ on callbacks→promises, async/await, combinators). Ticket TF-101 (sequential-fetch + lost-update bugs).
- Lessons: runtime vs language + closures/this · value vs reference · callbacks → promises ⚡ · async/await & errors ⚡ · Promise combinators + concurrency limit ⚡ · race conditions & shared state. Merged planned "runtime" and "closures" items into lesson 1 to stay within 6 lessons.
- Steppers: promise chain, await-frees-thread, **promise concurrency visualizer**, lost update.
- Fixed renderer bugs: tables and predict/bughunt `pre.codebox` overflowed on mobile → `.table-wrap`/`pre.codebox` overflow-x auto (`js/app.js` R.table, `css/style.css`).

### Session 0 — 2026-12-14 — App shell + Start Here
- Researched engagement (retrieval practice, feedback, light gamification) and 2026 senior Node interview topics; gap analysis added TS, MongoDB lab, WebSockets, system design, NestJS, behavioural (see DECISIONS D9).
- Created: `index.html`, `css/style.css`, `js/app.js` (renderer: dashboard, 7-day + crash routes, chapter/lesson/boss pages, search, Leitner flashcards, weak topics, progress, dark mode, sandboxed JS runner, 14 block types), `content/manifest.js`, `content/ch00-start-here.js`, `tools/serve.mjs`, `tools/check.mjs`, `.claude/launch.json`, `.claude/skills/next/SKILL.md`, `CLAUDE.md`, `DECISIONS.md`, `CONTENT_INDEX.md`, `COURSE_BLUEPRINT.md` (copy of original blueprint).
- Verified: see "Checks" below.

## Checks (session 1)
- See session 1 entry.

## Known issues / notes
- Weak-topics only tracks quiz misses (not drill self-ratings); add if learners want it.
- Runnable JS output window is 4 s (`js/app.js` runJS); raise if a lesson needs longer timers.
