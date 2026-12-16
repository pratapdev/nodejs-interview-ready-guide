// Content quality gate: node tools/check.mjs
// Loads every built chapter, validates the schema (see CLAUDE.md) and fails on placeholders.
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(import.meta.dirname, "..");
const ctx = { window: {}, console };
ctx.COURSE = { chapters: {}, register(ch) { this.chapters[ch.id] = ch; } };
vm.createContext(ctx);
vm.runInContext(await readFile(path.join(root, "content/manifest.js"), "utf8"), ctx);

const errors = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const BLOCKS = ["text", "heading", "callout", "diagram", "code", "predict", "quiz", "interviewer", "bughunt", "exercise", "list", "stepper", "table", "refs", "bank"];
const PRIORITIES = ["Must know", "Should know", "Advanced awareness"];
const isPlaceholder = (s) => /coming soon|lorem ipsum/i.test(s) || /\bTODO\b|\bTBD\b/.test(s); // TODO case-sensitive: "todo" is a task status

function checkChoice(where, options, answer) {
  if (!Array.isArray(options) || options.length < 2) err(where, "needs >= 2 options");
  else if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) err(where, `answer index ${answer} out of range`);
}
function checkInterviewer(where, b) {
  if (!b.q || !b.short) err(where, "interviewer needs q and short");
}

for (const m of ctx.window.MANIFEST) {
  if (!m.file) continue;
  const src = await readFile(path.join(root, "content", m.file), "utf8");
  if (isPlaceholder(src)) err(m.file, "contains placeholder text");
  vm.runInContext(src, ctx, { filename: m.file });
  const ch = ctx.COURSE.chapters[m.id];
  if (!ch) { err(m.file, `did not register id ${m.id}`); continue; }
  if (!ch.lessons?.length) err(m.id, "no lessons");
  if (!ch.flashcards?.length) err(m.id, "no flashcards");
  if (!ch.boss?.length) err(m.id, "no boss questions");
  (ch.boss || []).forEach((b, i) => checkInterviewer(`${m.id} boss#${i}`, b));
  const ids = new Set();
  for (const l of ch.lessons || []) {
    const w = `${m.id}/${l.id}`;
    if (ids.has(l.id)) err(w, "duplicate lesson id"); ids.add(l.id);
    if (!PRIORITIES.includes(l.priority)) err(w, `bad priority "${l.priority}"`);
    const types = (l.blocks || []).map((b) => b.type);
    for (const [i, b] of (l.blocks || []).entries()) {
      const bw = `${w} block#${i}(${b.type})`;
      if (!BLOCKS.includes(b.type)) err(bw, "unknown block type");
      if (b.type === "predict") checkChoice(bw, b.options, b.answer);
      if (b.type === "quiz") b.questions.forEach((q, n) => checkChoice(`${bw} q${n}`, q.options, q.answer));
      if (b.type === "interviewer") checkInterviewer(bw, b);
      if (b.type === "stepper" && !b.steps?.length) err(bw, "no steps");
      if (b.type === "bank") b.questions.forEach((q, n) => { checkInterviewer(`${bw} q${n}`, q); if (!q.topic || !q.level) err(`${bw} q${n}`, "bank question needs topic and level"); });
      if (b.type === "code" && !b.run && b.output == null && b.lang !== "bash" && !b.label) err(bw, "non-runnable code needs expected output or a label (mark pseudocode via label)");
    }
    if (!types.includes("quiz")) err(w, "missing quiz");
    if (!types.includes("list")) err(w, "missing takeaways/checklist list");
  }
  console.log(`✓ ${m.id} ${ch.title}: ${ch.lessons.length} lessons, ${ch.flashcards.length} cards, ${ch.boss.length} boss Qs`);
}

if (errors.length) { console.error("\n✗ " + errors.length + " problem(s):\n  " + errors.join("\n  ")); process.exit(1); }
console.log("\nAll content checks passed.");
