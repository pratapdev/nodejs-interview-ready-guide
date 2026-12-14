# Decisions (keep consistent across sessions)

| # | Date | Decision | Why |
|---|---|---|---|
| D1 | 2026-12-14 | Plain static HTML/CSS/JS, no build, no deps, no CDN | Opens anywhere, nothing to break between sessions, Claude can't drift between framework versions. |
| D2 | 2026-12-14 | Content = one JS data file per chapter calling `COURSE.register`; one renderer (`js/app.js`) | Content separated from UI; new chapters never touch UI code. |
| D3 | 2026-12-14 | Progress, quiz misses (weak topics), checklists, flashcard boxes stored in `localStorage` (prefix `nia:`) | No backend needed; private to the learner. |
| D4 | 2026-12-14 | Browser-runnable code only for pure JS, in a sandboxed iframe (`sandbox="allow-scripts"`), labelled "not Node.js". Node-API code shows verified expected output + copy button | Honest: we never pretend Node runs in the browser. |
| D5 | 2026-12-14 | Diagrams as inline SVG/HTML or `stepper` visualizers; no Mermaid | No CDN; steppers are interactive and reusable for event loop, middleware, cache, retry flows. |
| D6 | 2026-12-14 | Storyline: learner joins "TaskFlow" as first backend dev; lead "Priya"; every chapter = a ticket advancing one Task Manager project | Engagement + one coherent project to talk about in interviews. |
| D7 | 2026-12-14 | Retrieval-first lesson design: predict puzzle → content → 60-s spoken drill → quiz → Leitner flashcards; light gamification only (progress, checklists, boss round) | Research: retrieval practice and feedback have strongest evidence; gamification mainly lifts engagement. |
| D8 | 2026-12-14 | Express 5 primary, Express 4 differences noted; Node 22+ LTS (24 LTS current, 26 LTS from Oct 2026) | Current as of Dec 2026. |
| D9 | 2026-12-14 | Added beyond blueprint: TypeScript for Node (ch04), MongoDB lab (ch09), WebSockets/real-time (ch15), System design + NestJS-for-Angular-devs (ch16), behavioural/honest project story (ch17) | Gap analysis: common in 2026 6+ yr Node JDs and senior interview loops. |
| D10 | 2026-12-14 | 2-day crash route is generated from `crash: true` lesson tags (dashboard) | Blueprint's fixed 2-day list was over-scoped; tags stay accurate as chapters grow. |
| D11 | 2026-12-14 | Database: SQLite via built-in `node:sqlite` for zero-install labs where possible (verify availability/stability flag on the installed Node), PostgreSQL as the production-style reference | Dependency-light; verify in ch08 session. |
| D12 | 2026-12-14 | Task Manager project code lives in `project/` (api/ and web/) built incrementally from ch06 onward; course pages show the code and link to the file | Learner can run the real thing. |
| D13 | 2026-12-14 | Quiz question text (`q`) is trusted HTML like other content fields | Authors use <code> in questions; escaping showed raw tags. |
| D14 | 2026-12-14 | TaskFlow code is ESM (`"type": "module"`); TypeScript taught as erasable-only syntax (runs with Node type stripping, `tsc --noEmit` in CI); `--env-file`/`loadEnvFile` instead of dotenv | Matches modern Node 22.18+ defaults, zero extra deps; keeps later project code consistent. |
| D15 | 2026-12-14 | TaskFlow API errors use Problem Details (RFC 9457, `application/problem+json`) with `errors[]` + `requestId` extensions; list endpoints return `{ data, page: { limit, nextCursor } }` with cursor pagination; URL versioning `/v1` | Set in ch05 contract; ch06–07 implementation must match. |
| D16 | 2026-12-14 | `project/api` = `createApp()` in `src/app.js` (no listen) + `src/server.js`; errors carry `status` and go through one Problem Details `errorHandler`; middleware order requestId → logger → json → routes → notFound → errorHandler; Express 5 async errors (no wrappers) | Testable app (ch12), one error path; later chapters extend, not restructure. |
