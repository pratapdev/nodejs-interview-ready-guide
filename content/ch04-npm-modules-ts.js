// Chapter 04 — npm, Modules & TypeScript for Node
COURSE.register({
  id: "ch04",
  title: "npm, Modules & TypeScript for Node",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-104</p>
    <p>The export works, nice. Before we start the real API in Express, the repo needs a clean base. Right now it's a mix of <code>require</code> and <code>import</code>, CI installs different package versions than my laptop, someone committed a <code>.env</code> with the dev database password, and the frontend team wants types for our task objects. Please: pick a module system, make installs reproducible, sort out config and secrets, and show me how we'd use TypeScript without slowing everyone down.</p>`,
  intro: `<p>Four lessons on the "plumbing" questions every Node interview touches: CommonJS vs ES modules, <code>package.json</code> + lockfiles + semver, configuration and supply-chain hygiene, and TypeScript in Node (including running <code>.ts</code> files directly in modern Node). Every Node example was run on Node 22 and the real output is shown.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "cjs-vs-esm",
      title: "CommonJS vs ES modules",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "<code>counter.mjs</code> exports <code>let count = 0</code> and <code>inc()</code>. <code>counter.cjs</code> does <code>module.exports = { count, inc }</code> with the same logic. After calling <code>inc()</code> once on each, what do the importers see?",
          code: `import { count, inc } from "./counter.mjs";
const c = require("./counter.cjs"); // via createRequire
inc(); c.inc();
console.log("ESM count:", count, "| CJS count:", c.count);`,
          options: ["ESM 1 | CJS 1", "ESM 0 | CJS 0", "ESM 1 | CJS 0", "ESM 0 | CJS 1"], answer: 2,
          explain: `ES module imports are <b>live bindings</b>: <code>count</code> is a read-only view of the exporting module's variable, so you see 1. CommonJS copied the <i>value</i> 0 into the exports object when it ran; changing the inner variable later doesn't touch that copy.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Almost every real Node codebase has both systems: old packages ship CommonJS, new ones ship ESM-only. "Why does <code>require</code> fail on this package?" and "what is the difference between <code>require</code> and <code>import</code>?" are classic interview questions, and the error messages are a daily reality.</p>` },
        { type: "text", html: `<p>A <b>module</b> is a file with its own scope that shares only what it exports. Node supports two module systems:</p>
          <ul><li><b>CommonJS (CJS)</b>: Node's original system. <code>require()</code> loads a file <b>synchronously</b> and returns <code>module.exports</code>. You get <code>__dirname</code>, <code>__filename</code>, <code>require</code>, <code>module</code> as variables injected by a wrapper function.</li>
          <li><b>ES modules (ESM)</b>: the JavaScript standard you already use in React/Angular. <code>import</code>/<code>export</code> are static (Node reads them before running code), modules load asynchronously, top-level <code>await</code> works, strict mode is always on, and there's no <code>__dirname</code>: use <code>import.meta.dirname</code> / <code>import.meta.filename</code> (Node 20.11+).</li></ul>
          <p><b>How Node decides which one a file is:</b> <code>.mjs</code> → ESM, <code>.cjs</code> → CJS, <code>.js</code> → whatever the nearest <code>package.json</code> <code>"type"</code> says (<code>"module"</code> or <code>"commonjs"</code>, default commonjs). Recent Node versions can also detect ESM syntax in an ambiguous <code>.js</code> file, but set <code>"type"</code> explicitly: it's faster and nobody has to guess.</p>
          <p><b>Interop:</b> ESM can <code>import</code> a CJS file (you get <code>module.exports</code> as the default export, plus named exports Node can detect statically). CJS can load ESM with dynamic <code>import()</code> (returns a promise), and since Node 22.12 / 20.19 also with plain <code>require()</code> as long as the ES module has no top-level <code>await</code>. In ESM, relative imports need the full file extension: <code>import "./db.js"</code>, not <code>"./db"</code>.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>In React/Angular you write <code>import</code> everywhere, and webpack/Vite/esbuild quietly rewrites it and resolves <code>./db</code> to <code>./db.ts</code>. <b>Where it breaks:</b> Node has no bundler in front of it. It runs your files exactly as written, so missing extensions, <code>__dirname</code> in ESM, or a <code>.js</code> file with the wrong <code>"type"</code> are real errors, not things a build tool silently fixes.</p>` },
        { type: "table", head: ["", "CommonJS", "ES modules"], rows: [
          ["Syntax", "<code>require</code> / <code>module.exports</code>", "<code>import</code> / <code>export</code>"],
          ["Loading", "Synchronous, at the line it's called", "Static graph, async loading, top-level await"],
          ["Exports", "A copy of values in an object", "Live read-only bindings"],
          ["File path helpers", "<code>__dirname</code>, <code>__filename</code>", "<code>import.meta.dirname</code>, <code>import.meta.filename</code>"],
          ["Conditional load", "<code>if (x) require(...)</code>", "<code>await import(...)</code>"],
          ["Extension in relative paths", "Optional", "Required"],
          ["Load JSON", "<code>require(\"./a.json\")</code>", "<code>import a from \"./a.json\" with { type: \"json\" }</code> or <code>createRequire</code>"],
        ] },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>.mjs</b><span class="chip">ESM</span></div><div class="lane"><b>.cjs</b><span class="chip">CommonJS</span></div><div class="lane"><b>.js</b><span class="chip">nearest package.json "type"</span><span class="chip">"module" → ESM</span><span class="chip">missing / "commonjs" → CJS</span></div></div>`,
          caption: "How Node picks the module system for a file: the extension wins (.mjs is always ESM, .cjs always CommonJS); a .js file follows the \"type\" field of the closest package.json walking up the folders, and defaults to CommonJS." },
        { type: "code", lang: "node", label: "main.mjs (Node): ESM importing CJS, ESM and JSON", code: `// math.cjs: exports.add = (a, b) => a + b;  (also logs when loaded)
// lib.mjs:  export const version = "1.0.0"; export default function greet(n) {...}
import { add } from "./math.cjs";          // ESM can import CommonJS
import greet, { version } from "./lib.mjs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url); // a require() for this ESM file
const pkg = require("./data.json");
console.log(add(2, 3), greet("Priya"), version, pkg.name);
console.log(typeof __dirname, import.meta.filename.endsWith("main.mjs"));`,
          output: "math.cjs loaded, __filename ends with math.cjs\n5 hi Priya 1.0.0 taskflow\nundefined true",
          note: `<p>The CJS file ran first (its log comes before ours) because imports are resolved and executed before the importing module's body. <code>__dirname</code> doesn't exist in ESM; <code>import.meta.filename</code> does.</p>` },
        { type: "code", lang: "node", label: "old.cjs (Node 22.12+): require() of an ES module", code: `const lib = require("./lib.mjs"); // works if lib.mjs has no top-level await
console.log(Object.keys(lib), lib.default("Sam"));`,
          output: "[ '__esModule', 'default', 'version' ] hi Sam",
          note: `<p>You get the module namespace object: the default export is under <code>.default</code>. On older Node (or if the module uses top-level await) this throws <code>ERR_REQUIRE_ESM</code> / <code>ERR_REQUIRE_ASYNC_MODULE</code>; the fallback is <code>const lib = await import("./lib.mjs")</code>.</p>` },
        { type: "text", html: `<p><b>TaskFlow decision:</b> new code is ESM (<code>"type": "module"</code>), because it's the standard, matches the frontend, and more and more packages are ESM-only. You still need to read CommonJS: most Stack Overflow answers, older services and many Express examples use it.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Using <code>__dirname</code> in an ES module (ReferenceError). Use <code>import.meta.dirname</code>.",
          "Leaving out the extension: <code>import \"./db\"</code> fails in Node ESM with ERR_MODULE_NOT_FOUND.",
          "Mixing <code>module.exports = x</code> and <code>exports.y = ...</code> in one file: reassigning <code>module.exports</code> disconnects the <code>exports</code> shortcut.",
          "Thinking <code>import</code> is \"just sugar for require\": loading, timing and live bindings are different.",
          "Circular imports: in CJS you get a half-filled exports object; in ESM you can hit a TDZ ReferenceError. Break the cycle instead of fighting it.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "What is the difference between require and import in Node?",
          short: `<p><code>require</code> is CommonJS: synchronous, called at runtime anywhere, returns <code>module.exports</code>, which is a copy of values. <code>import</code> is ES modules: static declarations Node analyses before running, async loading, top-level await, live bindings, and it's the language standard shared with the browser. Node decides per file from the extension or <code>package.json</code> "type". ESM can import CJS; CJS loads ESM with dynamic <code>import()</code>, or <code>require()</code> on recent Node if there's no top-level await.</p>`,
          wrong: `<p>"They're the same; import is just newer syntax that Babel turns into require." (That was true with old bundlers, not in Node's native ESM.)</p>`,
          followup: "How do you get __dirname in ESM? Why do relative ESM imports need the .js extension?" },
        { type: "bughunt", html: `<p>After switching TaskFlow to <code>"type": "module"</code>, the server crashes on start. Find two problems.</p>`,
          code: `// src/server.js
import express from "express";
import { router } from "./routes/tasks";
const staticDir = path.join(__dirname, "public");`,
          hint: "Think about what a bundler used to do for you, and which variables CommonJS injected.",
          answer: `<p>1) <code>"./routes/tasks"</code> has no extension: Node ESM needs <code>"./routes/tasks.js"</code>. 2) <code>__dirname</code> doesn't exist in ESM (and <code>path</code> isn't imported): use <code>import path from "node:path"</code> and <code>import.meta.dirname</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Convert a CommonJS module", html: `<p>Convert to ESM: <code>const fs = require("fs"); const path = require("path"); module.exports = { load: () => JSON.parse(fs.readFileSync(path.join(__dirname, "seed.json"), "utf8")) };</code></p>
          <ol><li>Switch to <code>import</code> with the <code>node:</code> prefix.</li><li>Replace <code>__dirname</code>.</li><li>Use a named export.</li></ol>`,
          solution: `<pre>import { readFileSync } from "node:fs";
import path from "node:path";
export const load = () =&gt;
  JSON.parse(readFileSync(path.join(import.meta.dirname, "seed.json"), "utf8"));</pre><p>(Sync read is fine here: it runs once at startup.)</p>` },
        { type: "exercise", kind: "independent", title: "Ship a package for both worlds", html: `<p>You publish <code>@taskflow/validators</code> written in ESM. A legacy CommonJS service on Node 18 must use it. What are your options, and what would you put in <code>package.json</code>?</p>`,
          solution: `<p>Node 18 has no <code>require(esm)</code>, so either (a) the legacy service uses <code>const v = await import("@taskflow/validators")</code>, or (b) you build a CJS copy too and declare both with conditional exports:</p><pre>{
  "type": "module",
  "exports": {
    ".": { "import": "./dist/index.js", "require": "./dist/index.cjs" }
  }
}</pre><p>Watch for the "dual package hazard": two copies of the module can be loaded, each with its own state. Long term, upgrade the service to Node 22+ where <code>require()</code> of a sync ES module works.</p>` },
        { type: "quiz", questions: [
          { q: "A <code>.js</code> file sits in a folder whose nearest <code>package.json</code> has no <code>\"type\"</code>. How is it treated?", options: ["ESM", "CommonJS", "Node refuses to run it", "Depends on the Node version only"], answer: 1, explain: "Default \"type\" is commonjs. (Newer Node can detect ESM syntax as a fallback, but don't rely on it.)" },
          { q: "Which works in an ES module?", options: ["__dirname", "require(\"./a.cjs\") without setup", "import.meta.dirname", "module.exports = x"], answer: 2, explain: "ESM has no CommonJS wrapper variables; use import.meta.dirname or createRequire if you really need require." },
          { q: "Why does <code>import \"./db\"</code> fail in Node ESM?", options: ["Relative imports are banned", "ESM needs the full file name, e.g. ./db.js", "db is a reserved word", "It needs the node: prefix"], answer: 1, explain: "Node's ESM resolver doesn't guess extensions or index files; bundlers do." },
          { q: "How can CommonJS load an ESM-only package on any supported Node version?", options: ["require() always", "await import(\"pkg\")", "It can't", "Rename it to .cjs"], answer: 1, explain: "Dynamic import() works from CJS everywhere; require(esm) needs Node 22.12+/20.19+ and no top-level await." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "CJS = require/module.exports, sync, value copies. ESM = import/export, static, async, live bindings.",
          "Extension or package.json \"type\" decides the system per file.",
          "ESM needs file extensions and has import.meta.dirname instead of __dirname.",
          "ESM imports CJS easily; CJS uses import() (or require(esm) on Node 22.12+).",
          "New TaskFlow code: ESM with \"type\": \"module\".",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain require vs import with three concrete differences",
          "Predict which system a .js file uses",
          "Fix ERR_MODULE_NOT_FOUND and __dirname errors after an ESM migration",
          "Load an ESM package from CommonJS",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Modules: ECMAScript modules", url: "https://nodejs.org/api/esm.html" },
          { title: "Node.js docs: Modules: CommonJS (require(esm))", url: "https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require" },
          { title: "Node.js docs: Modules: Packages (type, exports)", url: "https://nodejs.org/api/packages.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "npm-semver-lockfile",
      title: "package.json, semver, lockfiles and npm ci",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "<code>package.json</code> says <code>\"express\": \"^5.1.0\"</code>. There's no lockfile. Express 5.2.1 and 6.0.0 are both published. What does <code>npm install</code> pick?",
          options: ["5.1.0 exactly", "5.2.1", "6.0.0", "It fails without a lockfile"], answer: 1,
          explain: `Caret <code>^</code> allows any version that doesn't change the left-most non-zero number: <code>&gt;=5.1.0 &lt;6.0.0</code>. npm picks the highest match, 5.2.1. Without a lockfile, your laptop and CI can end up with different versions on different days.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"Works on my machine, fails in CI" is very often a dependency version drift. Interviewers ask what <code>^</code> means, why the lockfile is committed, and <code>npm install</code> vs <code>npm ci</code>, because these show whether you've owned a real pipeline.</p>` },
        { type: "text", html: `<p><b>package.json</b> describes your project: <code>name</code>, <code>version</code>, <code>type</code>, <code>scripts</code> (commands run with <code>npm run x</code>), <code>dependencies</code> (needed at runtime), <code>devDependencies</code> (only for building/testing: TypeScript, test tools, linters), and <code>engines</code> (supported Node versions).</p>
          <p><b>Semantic versioning (semver)</b>: <code>MAJOR.MINOR.PATCH</code>. Major = breaking change, minor = new feature that's backward compatible, patch = bug fix. Ranges:</p>
          <ul><li><code>^1.2.3</code> → <code>&gt;=1.2.3 &lt;2.0.0</code> (default when you <code>npm install x</code>)</li>
          <li><code>~1.2.3</code> → <code>&gt;=1.2.3 &lt;1.3.0</code> (patches only)</li>
          <li><code>1.2.3</code> → exactly that</li>
          <li>Below 1.0 the caret is stricter: <code>^0.2.3</code> → <code>&lt;0.3.0</code>, <code>^0.0.3</code> → only 0.0.3, because 0.x versions may break on any minor.</li></ul>
          <p>Semver is a <i>promise by the author</i>, not a guarantee: a "patch" can still break you.</p>
          <p><b>package-lock.json</b> records the exact version, download URL and integrity hash of <i>every</i> package in the tree, including dependencies of dependencies. Commit it for applications. <b><code>npm ci</code></b> ("clean install") is for CI and Docker: it deletes <code>node_modules</code>, installs exactly what the lockfile says, never edits it, and fails if <code>package.json</code> and the lockfile disagree. <code>npm install</code> is for developers: it may update the lockfile to satisfy <code>package.json</code>.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Same npm you use for React/Angular, so this part transfers directly. The difference: on the frontend a bad transitive version usually breaks the build where you notice it; on the backend it can ship and break at 3 a.m. under a specific request, and server dependencies have access to your secrets and database.</p>` },
        { type: "stepper", title: "From package.json to node_modules", steps: [
          { label: "Range", html: "<p>package.json declares what you accept.</p>", lanes: { "package.json": ["express ^5.1.0"] } },
          { label: "Resolve", html: "<p>npm install (no lockfile) asks the registry for the highest version matching the range, then does the same for every dependency of express.</p>", lanes: { "Registry": ["5.1.0", "5.2.1 ✓", "6.0.0 ✗"] } },
          { label: "Lock", html: "<p>The exact tree, with integrity hashes, is written to package-lock.json. Commit it.</p>", lanes: { "package-lock.json": ["express 5.2.1 sha512-…", "body-parser 2.x …", "…"] } },
          { label: "CI: npm ci", html: "<p>CI ignores ranges and installs the locked tree exactly. If someone edited package.json but not the lock, npm ci fails loudly instead of guessing.</p>", lanes: { "CI": ["rm -rf node_modules", "install from lock", "same tree as laptop"] } },
          { label: "Upgrade on purpose", html: "<p>Updates happen in a PR (npm update / npm install x@latest / Dependabot / Renovate), tests run, the lock diff is reviewed.</p>", lanes: { "PR": ["lock diff", "tests", "merge"] } },
        ] },
        { type: "code", run: true, lang: "js", label: "Semver range checker (simplified: no pre-release tags)", code: `const parse = (v) => v.split(".").map(Number);
function satisfies(version, range) {
  const [M, m, p] = parse(version);
  const op = range[0] === "^" || range[0] === "~" ? range[0] : "";
  const [rM, rm, rp] = parse(op ? range.slice(1) : range);
  const gte = M > rM || (M === rM && (m > rm || (m === rm && p >= rp)));
  if (!op) return M === rM && m === rm && p === rp;
  if (!gte) return false;
  if (op === "~") return M === rM && m === rm;   // patch updates only
  if (rM > 0) return M === rM;                    // ^1.2.3 -> <2.0.0
  if (rm > 0) return M === 0 && m === rm;         // ^0.2.3 -> <0.3.0
  return M === 0 && m === 0 && p === rp;          // ^0.0.3 -> only 0.0.3
}
const cases = [["1.9.0", "^1.2.3"], ["2.0.0", "^1.2.3"], ["1.2.9", "~1.2.3"], ["1.3.0", "~1.2.3"],
  ["0.2.9", "^0.2.3"], ["0.3.0", "^0.2.3"], ["0.0.4", "^0.0.3"], ["5.1.0", "5.1.0"]];
for (const [v, r] of cases) console.log(v.padEnd(6) + r.padEnd(8) + satisfies(v, r));`,
          output: "1.9.0 ^1.2.3  true\n2.0.0 ^1.2.3  false\n1.2.9 ~1.2.3  true\n1.3.0 ~1.2.3  false\n0.2.9 ^0.2.3  true\n0.3.0 ^0.2.3  false\n0.0.4 ^0.0.3  false\n5.1.0 5.1.0   true",
          note: `<p>Real projects use the <code>semver</code> package (what npm itself uses). Add your own cases, e.g. <code>["1.2.2", "^1.2.3"]</code>.</p>` },
        { type: "code", lang: "json", label: "TaskFlow api/package.json (shape)", code: `{
  "name": "taskflow-api",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "start": "node src/server.js",
    "dev": "node --watch --env-file=.env src/server.js",
    "test": "node --test"
  },
  "dependencies": { "express": "^5.1.0" },
  "devDependencies": { "typescript": "^5.9.0" }
}` },
        { type: "text", html: `<p><code>"private": true</code> stops an accidental <code>npm publish</code>. <code>node --watch</code> restarts on file changes (no nodemon needed on modern Node) and <code>node --test</code> is the built-in test runner (chapter 12). Use <code>npx</code> to run a package's CLI without installing it globally.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Not committing package-lock.json (or adding it to .gitignore) in an application.",
          "Using <code>npm install</code> in CI/Docker instead of <code>npm ci</code>.",
          "Putting TypeScript, test runners or linters in <code>dependencies</code>, which bloats production images.",
          "Deleting the lockfile to \"fix\" a conflict: you silently upgrade the whole tree. Resolve the conflict, or regenerate and review the diff.",
          "Assuming semver means safe: pin and test upgrades, especially 0.x packages.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "What's the difference between npm install and npm ci, and why commit the lockfile?",
          short: `<p>The lockfile pins the exact version and integrity hash of every package in the tree, so every machine installs the same code. <code>npm install</code> resolves ranges and may update the lockfile: that's for developers adding or upgrading packages. <code>npm ci</code> wipes node_modules and installs exactly the lockfile, fails if it doesn't match package.json, and never writes to it: that's for CI and Docker, where reproducibility matters more than freshness.</p>`,
          wrong: `<p>"npm ci is just a faster npm install."</p>`,
          followup: "What does ^0.4.2 allow? How do you upgrade dependencies safely?" },
        { type: "exercise", kind: "guided", title: "Read the ranges", html: `<p>For each, write the allowed range: <code>^4.18.2</code>, <code>~2.1.0</code>, <code>^0.9.1</code>, <code>3.x</code>. Then check two of them in the runnable checker above.</p>`,
          solution: `<p><code>&gt;=4.18.2 &lt;5.0.0</code> · <code>&gt;=2.1.0 &lt;2.2.0</code> · <code>&gt;=0.9.1 &lt;0.10.0</code> · <code>&gt;=3.0.0 &lt;4.0.0</code></p>` },
        { type: "exercise", kind: "independent", title: "CI drift incident", html: `<p>CI went red overnight with no code change: a transitive dependency released a broken patch. The repo has no lockfile and CI runs <code>npm install</code>. Write the fix and a short policy (3 bullets) for dependency updates.</p>`,
          solution: `<p>Fix: generate and commit <code>package-lock.json</code>, change CI/Dockerfile to <code>npm ci</code>; if needed, pin the broken package with an <code>overrides</code> entry in package.json until upstream fixes it. Policy: (1) lockfile always committed, CI uses npm ci; (2) upgrades only via PRs (Dependabot/Renovate) with tests and a reviewed lock diff; (3) majors read the changelog/migration guide, run <code>npm audit</code> and <code>npm outdated</code> regularly.</p>` },
        { type: "quiz", questions: [
          { q: "<code>~1.4.2</code> allows…", options: [">=1.4.2 <2.0.0", ">=1.4.2 <1.5.0", "only 1.4.2", ">=1.0.0 <2.0.0"], answer: 1, explain: "Tilde allows patch-level changes when a minor is given." },
          { q: "<code>^0.3.1</code> allows 0.4.0?", options: ["Yes", "No"], answer: 1, explain: "For 0.x, caret locks the minor: <0.4.0." },
          { q: "What does <code>npm ci</code> do if package.json and the lockfile disagree?", options: ["Updates the lockfile", "Ignores package.json", "Fails with an error", "Installs the latest"], answer: 2, explain: "It refuses to guess: that's the point." },
          { q: "Where does <code>jest</code> or <code>typescript</code> belong?", options: ["dependencies", "devDependencies", "peerDependencies", "engines"], answer: 1, explain: "Build/test tools aren't needed at runtime; npm ci --omit=dev skips them in production." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "MAJOR.MINOR.PATCH; ^ allows minor+patch, ~ allows patch, 0.x is stricter.",
          "The lockfile pins the whole tree with hashes: commit it.",
          "npm ci in CI/Docker; npm install while developing.",
          "Runtime deps vs devDependencies keeps production images lean.",
          "Upgrades are PRs with tests, not surprises.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Translate any ^ / ~ range into min and max versions",
          "Explain npm install vs npm ci in one breath",
          "Set up package.json scripts with --watch and --env-file",
          "Diagnose a version-drift CI failure",
        ] },
        { type: "refs", links: [
          { title: "npm docs: package.json", url: "https://docs.npmjs.com/cli/configuring-npm/package-json" },
          { title: "npm docs: npm ci", url: "https://docs.npmjs.com/cli/commands/npm-ci" },
          { title: "npm docs: package-lock.json", url: "https://docs.npmjs.com/cli/configuring-npm/package-lock-json" },
          { title: "npm docs: About semantic versioning", url: "https://docs.npmjs.com/about-semantic-versioning" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "config-secrets-supply-chain",
      title: "Config, secrets and supply-chain hygiene",
      priority: "Should know",
      crash: false,
      minutes: 14,
      blocks: [
        { type: "predict", question: "A teammate committed <code>.env</code> with the dev DB password, then deleted it in the next commit. Is the secret safe now?",
          options: ["Yes, the file is gone", "Yes, if the repo is private", "No: it's still in git history; rotate the password", "Only if you run npm audit"], answer: 2,
          explain: `Git keeps every version. Anyone with a clone (or a fork, CI cache, backup) can read it. The fix is to <b>rotate</b> (change) the secret first, then clean history if needed, and add <code>.env</code> to <code>.gitignore</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Leaked secrets and malicious packages are among the most common real incidents. Senior interviews ask how you manage config across environments, where secrets live, and what you do about npm supply-chain attacks.</p>` },
        { type: "text", html: `<p>Follow the <b>twelve-factor</b> idea: code is the same in every environment; anything that changes between dev, staging and prod (port, DB URL, API keys, feature flags) comes from <b>environment variables</b>.</p>
          <ul><li><b>Local dev</b>: a <code>.env</code> file, git-ignored. Modern Node reads it without the dotenv package: <code>node --env-file=.env app.js</code> (Node 20.6+) or <code>process.loadEnvFile()</code> (Node 20.12+). Commit a <code>.env.example</code> with dummy values so people know what's needed.</li>
          <li><b>Production</b>: the platform injects env vars, ideally from a secret manager (AWS Secrets Manager, GCP Secret Manager, Vault, Kubernetes Secrets). Never bake secrets into Docker images.</li>
          <li><b>Validate at startup</b>: one config module reads <code>process.env</code>, converts strings to numbers/booleans, and crashes immediately if something required is missing. Failing at boot is far better than failing on the first request at night.</li>
          <li>Never log secrets or the full config object.</li></ul>
          <p><b>Supply chain</b> = all the code you didn't write but run: a typical Express app pulls in dozens to hundreds of packages. Risks: typosquatting (<code>expresss</code>), hijacked maintainer accounts, malicious <code>postinstall</code> scripts that run on install. Defences: lockfile + <code>npm ci</code> (integrity hashes), <code>npm audit</code> in CI, fewer dependencies, check a package's maintenance before adding it, Dependabot/Renovate, <code>--ignore-scripts</code> where possible, and least-privilege CI tokens.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like <code>VITE_API_URL</code> or Angular's <code>environment.ts</code>. <b>Where it breaks:</b> frontend env values are baked into a public bundle, so they're never secret. Backend env values really are secret, so the rules about where they live and who can read them actually matter.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>Dev laptop</b><span class="chip">.env (git-ignored)</span><span class="chip">node --env-file</span></div><div class="lane"><b>Repo</b><span class="chip">.env.example (dummy)</span><span class="chip">config.js validation</span></div><div class="lane"><b>Production</b><span class="chip">secret manager</span><span class="chip">→ env vars at runtime</span></div><div class="lane"><b>App start</b><span class="chip">config validated</span><span class="chip">crash if missing</span></div></div>`,
          caption: "Where config lives: real secrets exist only in the developer's git-ignored .env and in the production secret manager; the repo holds only an example file and the validation code; every environment passes the same validation at startup." },
        { type: "code", lang: "node", label: "config.mjs (Node 22): load, convert, validate", code: `process.loadEnvFile(".env.example"); // Node 20.12+; in prod the platform sets env vars
function required(name) {
  const v = process.env[name];
  if (v === undefined || v === "") throw new Error(\`Missing env var \${name}\`);
  return v;
}
export const config = Object.freeze({
  port: Number(required("PORT")),
  dbUrl: required("DB_URL"),
  featureExport: process.env.FEATURE_EXPORT === "true",
});
console.log({ ...config, dbUrl: config.dbUrl.replace(/\\/\\/.*@/, "//***@") });
try { required("JWT_SECRET"); } catch (e) { console.log(e.message); }`,
          output: "{\n  port: 4000,\n  dbUrl: 'postgres://***@localhost/taskflow',\n  featureExport: true\n}\nMissing env var JWT_SECRET",
          note: `<p><code>.env.example</code> contained <code>PORT=4000</code>, <code>DB_URL=postgres://dev:dev@localhost/taskflow</code> (dummy) and <code>FEATURE_EXPORT=true</code>. Note the masked credentials when logging. In bigger apps a schema library (zod, envalid) does the same validation.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Committing <code>.env</code>, or deleting it later and thinking it's safe (rotate!).",
          "<code>if (process.env.DEBUG)</code>: the string \"false\" is truthy.",
          "Reading <code>process.env</code> all over the codebase instead of one validated config module.",
          "Logging the whole config or request headers (Authorization) to the log system.",
          "Installing a package from a blog post without checking its name, downloads and maintainers.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "How do you manage configuration and secrets for a Node service across environments?",
          short: `<p>Same build everywhere, config from environment variables. Locally a git-ignored .env loaded with <code>--env-file</code>, plus a committed .env.example. In production the platform injects values from a secret manager, never baked into the image or repo. One config module parses and validates everything at startup and fails fast. Secrets are rotated, scoped per environment with least privilege, never logged, and if one leaks we rotate first, then clean up.</p>`,
          wrong: `<p>"We keep a config.prod.json with the passwords in the private repo."</p>`,
          followup: "How do you protect against a malicious npm package?" },
        { type: "bughunt", html: `<p>Find three problems in this config code.</p>`,
          code: `// config.js
export const config = {
  port: process.env.PORT || 3000,
  debug: process.env.DEBUG || false,
  jwtSecret: process.env.JWT_SECRET || "dev-secret",
};
console.log("Starting with config", config);`,
          hint: "Types, silent defaults, and where logs go.",
          answer: `<p>1) <code>port</code> is a string when set ("3000"), a number otherwise. 2) <code>debug</code> is the string "false" (truthy) when DEBUG=false. 3) Fallback <code>"dev-secret"</code> means production silently runs with a known JWT secret if the variable is missing: fail fast instead. Bonus: logging the config leaks the secret.</p>` },
        { type: "exercise", kind: "guided", title: "Write TaskFlow's .env.example", html: `<p>List the variables the API needs so far (port, DB URL, export folder, export feature flag) with dummy values and a comment for each.</p>`,
          solution: `<pre># HTTP port
PORT=3000
# Dev database only; real value comes from the secret manager
DB_URL=postgres://dev:dev@localhost:5432/taskflow
# Folder for exports (relative to the api folder)
EXPORT_DIR=exports
# true/false
FEATURE_EXPORT=true</pre>` },
        { type: "exercise", kind: "independent", title: "Leaked key response", html: `<p>A Stripe-style API key was pushed to a public repo 10 minutes ago. Write the ordered response steps.</p>`,
          solution: `<ol><li>Revoke/rotate the key in the provider's dashboard right now (bots scan GitHub within minutes).</li><li>Deploy the new key via the secret manager.</li><li>Check provider logs for misuse in the exposed window.</li><li>Remove from history (git filter-repo / BFG) and force-push, knowing clones may exist.</li><li>Prevent: .gitignore, pre-commit secret scanning, GitHub push protection, short-lived credentials.</li></ol>` },
        { type: "quiz", questions: [
          { q: "Built-in way to load a .env file in Node 22 without packages?", options: ["node --env-file=.env app.js", "require('dotenv')", "process.env.load()", "It isn't possible"], answer: 0, explain: "--env-file (20.6+) and process.loadEnvFile() (20.12+) are built in." },
          { q: "Best place for production secrets?", options: ["Committed .env.production", "Docker image ENV lines", "A secret manager injected at runtime", "Hard-coded constants"], answer: 2, explain: "Secrets stay out of code and images, with access control and rotation." },
          { q: "Why validate config at startup?", options: ["It's faster", "Fail fast with a clear error instead of breaking on a later request", "Node requires it", "To log the secrets"], answer: 1, explain: "A missing DB URL should stop the deploy, not the first user." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Config comes from env vars; the code is the same in every environment.",
          "--env-file / loadEnvFile replace dotenv on modern Node.",
          "One validated config module, fail fast, never log secrets.",
          "Leaked secret = rotate first; history is forever.",
          "Lockfile, npm ci, npm audit and fewer deps cut supply-chain risk.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a config module that converts and validates env vars",
          "Explain where secrets live in dev vs prod",
          "Respond to a leaked secret in the right order",
          "Name three npm supply-chain defences",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: --env-file", url: "https://nodejs.org/api/cli.html#--env-fileconfig" },
          { title: "Node.js docs: process.loadEnvFile", url: "https://nodejs.org/api/process.html#processloadenvfilepath" },
          { title: "npm docs: npm audit", url: "https://docs.npmjs.com/cli/commands/npm-audit" },
          { title: "OWASP: Secrets Management Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "typescript-for-node",
      title: "TypeScript for Node: tsc, type stripping and typing Express",
      priority: "Should know",
      crash: false,
      minutes: 18,
      blocks: [
        { type: "predict", question: "On Node 22.18+ you run <code>node bad.ts</code>. What happens?",
          code: `const x: number = "oops";
console.log("ran anyway:", x);`,
          options: ["Type error, nothing runs", "Prints: ran anyway: oops", "Node can't run .ts files", "Prints NaN"], answer: 1,
          explain: `Node's built-in TypeScript support only <b>strips</b> the type annotations and runs the JavaScript left over. It never type-checks. You still run <code>tsc --noEmit</code> (in your editor and CI) to catch type errors.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Most Node job descriptions in 2026 say "TypeScript". You know TS from Angular; interviewers want to know if you can set it up for Node: what compiles, what runs, what <code>tsconfig</code> settings matter, and how to type request handlers.</p>` },
        { type: "text", html: `<p>Three ways to run TypeScript in Node:</p>
          <ol><li><b>Compile with <code>tsc</code></b>, then run the JavaScript: <code>tsc</code> → <code>dist/*.js</code> → <code>node dist/server.js</code>. The classic production setup. Type checking and output in one tool.</li>
          <li><b>Native type stripping</b>: Node removes type annotations and runs the file. Enabled by default since Node 23.6 and 22.18 (earlier: <code>--experimental-strip-types</code>). Limits: only <b>erasable</b> syntax (types, interfaces, <code>as</code>, generics). Syntax that generates code, like <code>enum</code>, <code>namespace</code> or constructor parameter properties, fails unless you add <code>--experimental-transform-types</code>. No type checking, <code>tsconfig.json</code> is ignored, imports need the real <code>.ts</code> extension, and files inside <code>node_modules</code> aren't stripped.</li>
          <li><b>A loader like <code>tsx</code></b>: fast dev runner that transpiles on the fly (also no type checking).</li></ol>
          <p>In all three, <b>types disappear at runtime</b>. A request body typed as <code>CreateTaskBody</code> is still whatever the client sent. You need runtime validation (chapter 7) at every trust boundary.</p>
          <p>Key <code>tsconfig.json</code> settings for Node: <code>"module": "nodenext"</code> (follows Node's real ESM/CJS rules), <code>"target": "es2022"</code> or newer, <code>"strict": true</code>, <code>"outDir": "dist"</code>; for type-stripping projects also <code>"erasableSyntaxOnly": true</code> (TS 5.8+, errors on enums etc.), <code>"verbatimModuleSyntax": true</code>, and <code>"allowImportingTsExtensions"</code> with <code>"noEmit"</code> (or <code>"rewriteRelativeImportExtensions"</code> if you still emit). Install <code>@types/node</code> and <code>@types/express</code> as devDependencies.</p>` },
        { type: "callout", kind: "analogy", title: "Angular analogy", html: `<p>Angular CLI runs <code>tsc</code> for you and type errors break <code>ng build</code>. <b>Where it breaks:</b> with Node's type stripping, nothing checks types unless <i>you</i> add <code>tsc --noEmit</code> to CI. And Angular-style <code>enum</code> or <code>constructor(private svc: X)</code> parameter properties don't run under plain stripping: use union types / <code>as const</code> objects and explicit fields.</p>` },
        { type: "stepper", title: "What happens to a .ts file", steps: [
          { label: "Source", html: "<p>Your file with types.</p>", lanes: { "task.ts": ["interface Task", "status(t: Task): Status"] } },
          { label: "Type check", html: "<p>tsc --noEmit (editor/CI) reads tsconfig and checks types. Errors stop CI. Node never does this step.</p>", lanes: { "tsc": ["types ok?", "fail CI if not"] } },
          { label: "Strip", html: "<p>Node replaces type annotations with spaces (so line/column numbers stay correct) and runs the JavaScript.</p>", lanes: { "Node": ["interface → removed", ": Task → removed"] } },
          { label: "Run", html: "<p>Plain JavaScript runs. No type info exists any more; bad input at runtime is not caught by types.</p>", lanes: { "Runtime": ["JS only", "validate inputs yourself"] } },
        ] },
        { type: "code", lang: "node", label: "task.ts: run directly with `node task.ts` (Node 22.18+)", code: `interface Task { id: number; title: string; done?: boolean }
type Status = "open" | "done";
function status(t: Task): Status { return t.done ? "done" : "open"; }
const tasks: Task[] = [{ id: 1, title: "Ship TF-104" }, { id: 2, title: "Review PR", done: true }];
for (const t of tasks) console.log(t.id, t.title, status(t));
const n: number = "not a number" as any;
console.log("no type check at runtime:", n);`,
          output: "1 Ship TF-104 open\n2 Review PR done\nno type check at runtime: not a number" },
        { type: "code", lang: "node", label: "en.ts: enums are not erasable", code: `enum Priority { Low, High }
console.log(Priority.High);
// $ node en.ts
// $ node --experimental-transform-types en.ts`,
          output: "SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode\n---- with --experimental-transform-types ----\n1",
          note: `<p>The transform run also prints an ExperimentalWarning. Prefer <code>type Priority = "low" | "high"</code> or a <code>const PRIORITY = { Low: 0, High: 1 } as const</code> object.</p>` },
        { type: "code", lang: "js", label: "Typing an Express 5 handler (TypeScript; needs express + @types/express, not run here)", code: `import express, { type Request, type Response, type NextFunction } from "express";

interface Task { id: number; title: string; done: boolean }
interface CreateTaskBody { title: string }

const app = express();
app.use(express.json());

// Request<Params, ResBody, ReqBody, Query>
app.post("/tasks", (req: Request<{}, Task | { error: string }, CreateTaskBody>, res: Response) => {
  // The type says title is a string; the client may still send anything. Validate!
  if (typeof req.body?.title !== "string" || req.body.title.trim() === "") {
    return res.status(400).json({ error: "title is required" });
  }
  res.status(201).json({ id: 1, title: req.body.title.trim(), done: false });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: "internal" });
});` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Believing types validate request bodies at runtime. They don't exist at runtime.",
          "Relying on type stripping and never running <code>tsc --noEmit</code> in CI.",
          "Using <code>enum</code>/<code>namespace</code>/parameter properties with plain type stripping.",
          "<code>\"module\": \"commonjs\"</code> in tsconfig while package.json says <code>\"type\": \"module\"</code>: use <code>nodenext</code> so TS follows Node's rules.",
          "Sprinkling <code>any</code> on <code>req.body</code> instead of validating into a typed object.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "How would you set up TypeScript for a new Node service in 2026?",
          short: `<p>ESM with <code>"type": "module"</code>, tsconfig with <code>module: nodenext</code>, <code>strict</code>, and erasable-only syntax so the same code can run with Node's native type stripping in dev or tests. CI runs <code>tsc --noEmit</code> because Node never type-checks. For production I either run the .ts directly on a Node version where stripping is on by default, or compile to <code>dist</code> with tsc; compiling is the conservative choice. Types stop at the network boundary, so request bodies and env vars are validated at runtime, often with a schema library that also produces the TS type.</p>`,
          wrong: `<p>"Node now supports TypeScript, so it checks my types when it runs."</p>`,
          followup: "Why can't you use enums with type stripping? What does verbatimModuleSyntax do?" },
        { type: "exercise", kind: "guided", title: "Make it strip-safe", html: `<p>Rewrite so it runs with plain <code>node file.ts</code>: <code>enum Status { Open = "open", Done = "done" }</code> and <code>class TaskService { constructor(private repo: TaskRepo) {} }</code>.</p>`,
          solution: `<pre>const Status = { Open: "open", Done: "done" } as const;
type Status = (typeof Status)[keyof typeof Status];

class TaskService {
  private repo: TaskRepo;
  constructor(repo: TaskRepo) { this.repo = repo; }
}</pre>` },
        { type: "exercise", kind: "independent", title: "Write the tsconfig", html: `<p>Write a <code>tsconfig.json</code> for TaskFlow's API that: follows Node ESM rules, is strict, type-checks only (Node runs the .ts files), allows <code>.ts</code> import extensions and errors on non-erasable syntax.</p>`,
          solution: `<pre>{
  "compilerOptions": {
    "target": "es2023",
    "module": "nodenext",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "types": ["node"]
  },
  "include": ["src"]
}</pre><p>CI script: <code>"typecheck": "tsc"</code> (noEmit is in the config).</p>` },
        { type: "quiz", questions: [
          { q: "What does Node's built-in TypeScript support do?", options: ["Full tsc compile with type checking", "Strips erasable type syntax and runs the JS", "Converts TS to WebAssembly", "Only reads .d.ts files"], answer: 1, explain: "Type stripping, no checking, no tsconfig." },
          { q: "Which fails under plain type stripping?", options: ["interface", "type aliases", "enum", "x as string"], answer: 2, explain: "Enums generate runtime code, so they aren't erasable." },
          { q: "A handler types <code>req.body</code> as <code>{ title: string }</code>. A client sends <code>{ title: 42 }</code>. What happens?", options: ["Express returns 400", "TypeScript throws at runtime", "Your code receives 42: types are gone at runtime", "Node strips the field"], answer: 2, explain: "Always validate input at runtime." },
          { q: "Best tsconfig <code>module</code> setting for a Node project?", options: ["commonjs", "es2015", "nodenext", "umd"], answer: 2, explain: "nodenext models Node's real ESM/CJS resolution rules." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "tsc compiles + checks; Node type stripping only removes types.",
          "Type stripping is on by default in Node 22.18+/23.6+, erasable syntax only.",
          "Always run tsc --noEmit in CI.",
          "Types vanish at runtime: validate requests and env vars.",
          "tsconfig for Node: module nodenext, strict, erasableSyntaxOnly for stripping.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Run a .ts file directly with node and explain what it skips",
          "Rewrite enums and parameter properties into erasable code",
          "Write a Node-ready tsconfig",
          "Type an Express handler's params/body/response",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Modules: TypeScript", url: "https://nodejs.org/api/typescript.html" },
          { title: "Node.js Learn: Running TypeScript natively", url: "https://nodejs.org/en/learn/typescript/run-natively" },
          { title: "TypeScript docs: TSConfig reference", url: "https://www.typescriptlang.org/tsconfig/" },
          { title: "TypeScript 5.8 release notes (erasableSyntaxOnly)", url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-8.html" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "How does Node decide CJS vs ESM for a file?", a: ".mjs = ESM, .cjs = CJS, .js = nearest package.json \"type\" (default commonjs)." },
    { q: "__dirname in ESM?", a: "Doesn't exist. Use <code>import.meta.dirname</code> (Node 20.11+)." },
    { q: "CJS exports vs ESM exports?", a: "CJS: value copies in an object. ESM: live read-only bindings." },
    { q: "Load ESM from CommonJS?", a: "<code>await import()</code> anywhere; <code>require()</code> on Node 22.12+/20.19+ if no top-level await." },
    { q: "^1.2.3 / ~1.2.3 / ^0.2.3?", a: "&lt;2.0.0 / &lt;1.3.0 / &lt;0.3.0 (all from the given version up)." },
    { q: "npm ci vs npm install?", a: "ci: exact lockfile, wipes node_modules, fails on mismatch (CI/Docker). install: resolves ranges, may update lock." },
    { q: "Why commit package-lock.json?", a: "Same exact tree with integrity hashes on every machine." },
    { q: "Load .env without dotenv?", a: "<code>node --env-file=.env</code> or <code>process.loadEnvFile()</code>." },
    { q: "Secret committed then deleted?", a: "Still in history. Rotate it first, then clean history." },
    { q: "Three npm supply-chain defences?", a: "Lockfile + npm ci, npm audit/Dependabot, fewer vetted deps, --ignore-scripts, least-privilege tokens." },
    { q: "Does Node type-check .ts files?", a: "No. It strips types and runs; use tsc --noEmit in CI." },
    { q: "Why does enum fail under type stripping?", a: "It isn't erasable: it generates runtime code. Use unions or as-const objects." },
    { q: "tsconfig module for Node?", a: "<code>nodenext</code>." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "require vs import: give three differences.",
      short: `<p>Sync runtime call vs static declarations analysed before execution; copied values vs live bindings; CJS has __dirname/module wrappers while ESM has import.meta, top-level await, mandatory extensions and always-strict mode.</p>` },
    { level: "Beginner", priority: "Must know", q: "What does ^ mean in package.json and why do we need a lockfile?",
      short: `<p><code>^1.2.3</code> accepts any 1.x at or above 1.2.3, so installs on different days can differ. The lockfile pins the exact resolved tree with hashes so dev, CI and prod run identical code; CI uses <code>npm ci</code> to enforce it.</p>`,
      wrong: `<p>"^ means latest version."</p>` },
    { level: "Intermediate", priority: "Must know", q: "A package you need is ESM-only and your service is CommonJS. What do you do?",
      short: `<p>Short term: <code>const pkg = await import("pkg")</code> inside an async function, or on Node 22.12+ just <code>require()</code> it if it has no top-level await. Long term: migrate the service to ESM with "type": "module", fixing extensions and __dirname, file by file using .mjs/.cjs where needed.</p>` },
    { level: "Intermediate", priority: "Should know", q: "How do you handle config and secrets in a Node API?",
      short: `<p>Env vars, git-ignored .env for dev loaded via --env-file, a committed .env.example, secret manager in production, one config module that parses and validates at startup and fails fast, secrets never logged, rotated on leak.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Does Node's TypeScript support make tsc unnecessary?",
      short: `<p>No. Node only strips erasable types; it never checks them and ignores tsconfig. tsc --noEmit still runs in the editor and CI. And neither one validates runtime data, so request bodies still need schema validation.</p>`,
      wrong: `<p>"Yes, Node checks the types when it loads the file."</p>` },
    { level: "Senior", priority: "Should know", q: "CI broke overnight without code changes, and a security scanner flags a compromised transitive package. Walk me through it.",
      short: `<p>First contain: check whether the bad version is in our lockfile and whether it was deployed; if so, rotate any secrets the CI/runtime could expose and redeploy a known-good lock. Fix drift: commit the lockfile, npm ci everywhere, pin the package via overrides until upstream fixes it. Then prevent: Dependabot/Renovate PRs with tests, npm audit in CI, fewer and better-vetted deps, --ignore-scripts where possible, least-privilege CI tokens, and provenance checks for what we publish.</p>` },
    { level: "Senior", priority: "Nice to know", q: "You're moving a 200-file CommonJS Express app to ESM + TypeScript. How do you plan it?",
      short: `<p>Incrementally, behind green tests. Add tsconfig with allowJs + checkJs or JSDoc types first and get CI type-checking. Switch package "type" to module, rename files that must stay CJS to .cjs, fix extensions, __dirname and JSON imports, use codemods. Convert leaf modules to .ts first, keep erasable syntax so dev can run with type stripping, and choose compiling to dist for production until the team trusts it. Each step ships separately so we can roll back.</p>` },
  ],
});
