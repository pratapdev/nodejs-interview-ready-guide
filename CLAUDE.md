# Node.js Interview Accelerator — project rules

An interactive, static learning website that takes a 6+ year React/Angular developer to Node.js + Express interview readiness in 7 days (2-day crash route included). Built one chapter per session with `/next`.

**Read first, every session:** `BUILD_STATUS.md` (where we are) → `CONTENT_INDEX.md` (chapter scopes) → `DECISIONS.md` (don't contradict these). `COURSE_BLUEPRINT.md` is the original spec; don't rewrite it.

## Stack (fixed — see DECISIONS.md)
- Plain HTML/CSS/JS. No framework, no build step, no npm dependencies, no CDN.
- `index.html` + `css/style.css` + `js/app.js` (single renderer). Content lives in `content/chNN-slug.js`.
- A chapter becomes visible when its `file` is set in `content/manifest.js`.
- Preview: `node tools/serve.mjs` → http://localhost:5173 (or `preview_start` with name `course`).
- Quality gate: `node tools/check.mjs` must pass before a chapter is called done.

## Content schema
```js
COURSE.register({
  id: "ch05", title, priority: "Must know",
  ticket: "<p>TaskFlow ticket from Priya…</p>",   // story hook, every chapter
  intro: "<p>…</p>",
  lessons: [{ id: "kebab-id", title, priority, crash: true|false, minutes, blocks: [ … ] }],
  flashcards: [{ q, a }],                           // 8–15 per chapter, a = HTML
  boss: [ interviewer-block-fields… ],              // 5–8 mixed-level questions
});
```
Block types (rendered by `js/app.js`; add a new type there only if truly needed, and register it in `tools/check.mjs`):
| type | fields |
|---|---|
| `text` | `html` |
| `heading` | `text` |
| `callout` | `kind` (`why`/`analogy`/`story`/`warn`/`tip`), `title`, `html` |
| `diagram` | `svg` or `html`, `caption` (text explanation is mandatory) |
| `code` | `code`, `lang` (`node`/`bash`/`js`/`json`/`http`/`sql`), `output`, `run` (true = browser-runnable pure JS only), `label`, `note` |
| `predict` | `code`, `question?`, `options[]`, `answer` (index), `explain` |
| `stepper` | `title`, `note?`, `steps[{label, html?, lanes?: {LaneName: [chips]}}]`: use for event loop, request lifecycle, middleware, cache, retry visualizers |
| `interviewer` | `q`, `short` (30–60 s spoken), `detail?`, `wrong?` (common wrong answer), `followup?`, `level`, `priority` |
| `bughunt` | `html`, `code`, `hint?`, `answer` |
| `exercise` | `kind` (`guided`/`independent`), `title`, `html`, `solution?`, `output?` |
| `list` | `style` (`mistakes`/`takeaways`/`checklist`/`followups`), `title`, `items[]` |
| `table` | `head[]`, `rows[][]` |
| `quiz` | `questions[{q, options[], answer, explain}]` (3–6) |
| `refs` | `links[{title, url}]`: official docs only |
| `bank` | `title`, `mock` (count), `questions[]` = interviewer fields + `topic`, `level`: filterable bank with timed mock mode (D29) |

## Lesson template (order)
1. `predict` puzzle **first** (retrieval before reading) when the topic allows
2. `callout why` → simple explanation (`text`) → `callout analogy` (React/Angular, say where it breaks)
3. `diagram` and/or `stepper`
4. `code` with expected output + walkthrough
5. Real-world use → `list mistakes` (≥3)
6. `interviewer` (1–2) → `bughunt` where natural
7. `exercise` guided + `exercise` independent (with solution)
8. `quiz` (3–6, with explanations) → `list takeaways` (5) → `list checklist` (observable skills) → `refs`

Keep lessons short (≈10–20 min). Split big topics into more lessons. 3–6 lessons per chapter.

## Voice & engagement
- Simple English. Define every new term on first use. Short paragraphs.
- Storyline: learner is TaskFlow's new backend dev; lead = **Priya**. Each chapter's ticket advances the one Task Manager project (Express API + React UI).
- Tag `crash: true` only on lessons needed for the 2-day route (≈30–40% of lessons).
- Interview answers teach reasoning and trade-offs, not memorized definitions.

## Accuracy rules (non-negotiable)
- Node.js 22+ LTS (24 LTS current); Express **5** is the default, with Express 4 differences noted where relevant. ES modules for new code; teach CommonJS too.
- One main JS thread in the usual model, but libuv/worker pool and other threads exist. Never say "all async runs on another thread".
- `async/await` does NOT make CPU-heavy code non-blocking. JWT is signed, not encrypted. CORS is not authentication.
- Parameterized SQL only. Hash passwords (bcrypt/argon2). No real secrets anywhere; JWT demos use dummy values.
- Runnable = actually runs. `run: true` only for pure JS that works in a browser iframe; Node APIs get `lang: "node"` + expected output. Mark pseudocode via `label`.
- No fabricated benchmarks, versions or guarantees. Verify version-specific facts against official docs (nodejs.org, expressjs.com, MDN, OWASP, postgresql.org, mongodb.com).
- No "coming soon"/TODO/placeholder text (check.mjs fails on it).

## Done = 
`node tools/check.mjs` passes, chapter renders in the browser with no console errors, runnable code verified, every Node example run locally with `node` (paste real output), status files updated.
