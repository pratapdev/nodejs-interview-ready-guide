---
name: next
description: Build the next chapter of the Node.js Interview Accelerator website. Use when the user types /next or asks to build/continue the next chapter.
---

# /next — build the next chapter

You are continuing a multi-session build. One `/next` = one chapter, fully finished. Do not touch other chapters except to fix real bugs you notice (log them).

## 1. Orient (read, don't skim)
1. `CLAUDE.md` (schema, lesson template, accuracy rules).
2. `BUILD_STATUS.md` (next chapter + known issues) and `CONTENT_INDEX.md` (that chapter's planned lessons and interactive).
3. `DECISIONS.md`: never contradict it; append a new row if you make a lasting decision.
4. `content/ch00-start-here.js` as the format reference, plus the previous chapter file to keep continuity (storyline, project code state, terminology).
5. If the user typed `/next chNN`, build that chapter instead.

## 2. Research before writing
- For every version-sensitive or easily-misremembered fact (event-loop phases, Express 5 behaviour, `node:sqlite`/`node:test` status, TypeScript type stripping, cookie attributes, OWASP list…), check the official docs (nodejs.org, expressjs.com, MDN, OWASP, postgresql.org, mongodb.com, docs.nestjs.com) with WebSearch/web-fetch. Cite them in `refs`.
- Ask: what do interviewers actually probe on this topic, and what is the common wrong answer? Put that in `interviewer.wrong` and `bughunt`.

## 3. Write the chapter
- Create `content/chNN-slug.js` following the lesson template in CLAUDE.md: 3–6 lessons, ≈10–20 min each, every lesson with predict (where possible), why, explanation, analogy, diagram/stepper, code + expected output, mistakes, interviewer, exercises, quiz, takeaways, checklist, refs.
- Chapter: `ticket` from Priya advancing the TaskFlow project, 8–15 `flashcards`, 5–8 `boss` questions mixing Beginner/Intermediate/Senior.
- Tag `crash: true` on lessons essential for the 2-day route.
- From ch06 on: add or extend real project code under `project/api` (and `project/web` from ch15). Keep it minimal and runnable.
- Make it interesting: a concrete TaskFlow scenario in each lesson, puzzles before explanations, at least one stepper visualizer per chapter, at least one bug hunt.

## 4. Verify (don't claim untested)
1. Run every Node example with `node` in the scratchpad (or `project/`) and paste the **real** output into `output`.
2. `node tools/check.mjs` must pass.
3. Set `file` for the chapter in `content/manifest.js`.
4. `preview_start` with name `course`, open `http://localhost:5173/#/chNN`, click through every lesson; check the console for errors (`read_console_messages`); run each `run: true` block; try one quiz, the stepper, the boss round, and mobile width (`resize_window` preset mobile, then back to desktop).
5. Fix anything broken.

## 5. Log
- `BUILD_STATUS.md`: new session entry at the top (date, chapter, files, checks run + results, issues), and set **Next chapter**.
- `CONTENT_INDEX.md`: mark the chapter ✅ (with actual lesson titles if they changed), the next one ⏳.
- `DECISIONS.md`: append any lasting decision.

## 6. Report
Brief: what was built (lessons list), what was verified, any known issues, and "Run `/next` for chNN+1".
