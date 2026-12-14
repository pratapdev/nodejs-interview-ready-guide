# Build status

**Next chapter:** ch05 (HTTP & REST API Design). Run `/next`.

## Session log (newest first)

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
