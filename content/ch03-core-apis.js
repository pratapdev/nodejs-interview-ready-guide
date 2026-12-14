// Chapter 03 — Core APIs: fs, path, events, Buffers & Streams
COURSE.register({
  id: "ch03",
  title: "Core APIs: fs, path, events, Buffers & Streams",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-103</p>
    <p>Good diagnosis on TF-102. Now let's fix the export properly. The new version must: stream a big tasks CSV instead of building it in memory, gzip it, save it under <code>exports/</code> using a file name the user picks (without letting anyone write outside that folder), read its settings from environment variables, tell the rest of the app when an export finishes, and shut down cleanly when the container is stopped. That's every core Node API in one ticket. Go.</p>`,
  intro: `<p>Five building blocks you'll use in every Node service: the file system and safe paths, the <code>process</code> object (env, args, signals), <code>EventEmitter</code>, <code>Buffer</code> (raw bytes), and streams with <code>pipeline()</code> and backpressure. Every Node example was run on Node 22 and the real output is shown.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "fs-and-path",
      title: "fs/promises and path: files without footguns",
      priority: "Must know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "The export endpoint saves to <code>path.join(\"exports\", req.query.name)</code>. A user sends <code>name=../.env</code>. What happens?",
          options: ["path.join refuses names with \"..\"", "The file is written to .env next to the exports folder", "Node throws EACCES automatically", "The name is URL-encoded, so it's safe"], answer: 1,
          explain: `<code>path.join</code> only joins and normalises. <code>exports/../.env</code> normalises to <code>.env</code>: you just overwrote your config. This is <b>path traversal</b>, and you must check it yourself.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Reading config, writing exports, serving uploads: every backend touches files. Interviewers check two things: do you use the non-blocking API in request handlers, and do you know that user input in a path is an attack vector?</p>` },
        { type: "text", html: `<p><code>node:fs</code> has three styles of the same functions:</p>
          <ul><li><b>Promise API</b> (<code>node:fs/promises</code>): <code>await readFile(...)</code>. Use this in new code.</li>
          <li><b>Callback API</b> (<code>fs.readFile(path, cb)</code>): older style, error-first callbacks.</li>
          <li><b>Sync API</b> (<code>fs.readFileSync</code>): blocks the main thread. Fine at startup (loading config once) or in CLI scripts, never inside a request handler.</li></ul>
          <p>Async file work runs in libuv's thread pool (chapter 2). Errors carry a <code>code</code>: <code>ENOENT</code> (no such file), <code>EACCES</code>/<code>EPERM</code> (permission), <code>EEXIST</code> (already exists), <code>EISDIR</code>.</p>
          <p><code>node:path</code> builds paths that work on every OS (Windows uses <code>\\</code>, Linux/macOS <code>/</code>). <code>path.join</code> glues segments and normalises <code>..</code>; <code>path.resolve</code> turns them into an <b>absolute</b> path (starting from the current working directory if needed). In ES modules, <code>import.meta.dirname</code> (Node 20.11+) is the folder of the current file; in CommonJS it's <code>__dirname</code>.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p><code>path.join</code> is like building a URL with <code>new URL(rel, base)</code>: it resolves <code>..</code> but doesn't care whether the result is somewhere you meant to allow. <b>Where it breaks:</b> in the browser a bad URL just 404s; on the server a bad path can read <code>/etc/passwd</code> or overwrite your code.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>User input</b><span class="chip">"../.env"</span></div><div class="lane"><b>path.resolve(base, input)</b><span class="chip">/app/.env</span></div><div class="lane"><b>Starts with base + sep?</b><span class="chip">/app/exports/ ✗</span></div><div class="lane"><b>Result</b><span class="chip">reject 400</span></div></div>`,
          caption: "Safe path check: resolve the user's path against the allowed base folder to get an absolute path, then verify the result is still inside the base folder (starts with base plus a path separator). Only then touch the disk." },
        { type: "code", lang: "node", label: "paths.mjs (Node): safeJoin", code: `import path from "node:path";
const UPLOADS = path.resolve("uploads");
function safeJoin(base, userPath) {
  const full = path.resolve(base, userPath);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error("path escapes base dir");
  return full;
}
for (const p of ["report.csv", "2026/jan.csv", "../.env", "/etc/passwd"]) {
  try { console.log("ok  ", path.relative(UPLOADS, safeJoin(UPLOADS, p)).split(path.sep).join("/")); }
  catch (e) { console.log("deny", p, "->", e.message); }
}
console.log(path.posix.join("tasks", "..", "users", "a.json"));
console.log(path.extname("export.tar.gz"), path.basename("/data/tasks.csv", ".csv"));`,
          output: "ok   report.csv\nok   2026/jan.csv\ndeny ../.env -> path escapes base dir\ndeny /etc/passwd -> path escapes base dir\nusers/a.json\n.gz tasks",
          note: `<p>Check <code>base + path.sep</code>, not just <code>base</code>: otherwise <code>/app/uploads-evil</code> would pass a <code>startsWith("/app/uploads")</code> test. An absolute input like <code>/etc/passwd</code> makes <code>resolve</code> ignore the base entirely, which the check also catches. Even simpler for downloads: accept only an ID and look up the file name yourself.</p>` },
        { type: "code", lang: "node", label: "fsdemo.mjs (Node): read, write, handle ENOENT", code: `import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
const dir = path.join(import.meta.dirname, "data");
await mkdir(dir, { recursive: true });
const file = path.join(dir, "tasks.json");
await writeFile(file, JSON.stringify([{ id: 1, title: "Ship TF-103" }]));
const tasks = JSON.parse(await readFile(file, "utf8"));
console.log("read", tasks.length, "task:", tasks[0].title);
try { await readFile(path.join(dir, "missing.json"), "utf8"); }
catch (err) { console.log("error code:", err.code); }
await rm(dir, { recursive: true });`,
          output: "read 1 task: Ship TF-103\nerror code: ENOENT",
          note: `<p>Pass <code>"utf8"</code> to get a string; without it you get a <code>Buffer</code> (lesson 4). <code>readFile</code> loads the whole file into memory: fine for a small JSON, wrong for a 2 GB log (use streams, lesson 5).</p>` },
        { type: "text", html: `<p><b>Real-world use:</b> TaskFlow loads <code>config.json</code> once at startup with <code>readFileSync</code> (blocking is fine before the server listens), writes exports with streams, and serves attachments only by ID, never by user-provided path. Check-then-act (<code>access()</code> then <code>readFile()</code>) is a race: just try the operation and handle the error code.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Using <code>readFileSync</code>/<code>writeFileSync</code> inside a request handler: it blocks every user.",
          "Trusting <code>path.join(base, userInput)</code> to stay inside <code>base</code>. It doesn't.",
          "Building paths with string concatenation and <code>/</code>: breaks on Windows and hides <code>..</code> bugs.",
          "Calling <code>fs.access()</code> or <code>existsSync()</code> before reading: the file can change in between. Try it and handle <code>ENOENT</code>.",
          "Using relative paths like <code>\"./data\"</code>: they resolve against the current working directory (where you ran <code>node</code>), not the file's folder.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "A user can download their exported file by name. How do you stop path traversal?",
          short: `<p>Best: don't take a path from the user at all. Take an export ID, look up the stored file name in the database and check the user owns it. If a name must come from the user, resolve it against the allowed folder with <code>path.resolve</code>, then verify the result starts with the folder plus a path separator, and reject anything else with 400. Also restrict the allowed characters, and run the process with a user that can't read secrets anyway.</p>`,
          wrong: `<p>"Strip <code>../</code> from the string." Attackers use encodings, absolute paths, <code>..\\</code> on Windows or <code>....//</code>. Validate the resolved result, not the input text.</p>`,
          followup: `<p>"What about symlinks?" A symlink inside the folder can point outside it. If users can create files, use <code>fs.realpath</code> before the check, or don't follow links.</p>` },
        { type: "bughunt", html: "<p>Spot two problems in this handler.</p>",
          code: `app.get("/exports/:name", (req, res) => {
  const file = "./exports/" + req.params.name;
  const data = fs.readFileSync(file);
  res.send(data);
});`,
          hint: "One is about security, one is about the event loop.",
          answer: `<p>1) Path traversal: the name is concatenated without resolving and checking it stays inside <code>exports</code> (and the relative path depends on the working directory). 2) <code>readFileSync</code> blocks the main thread, and loads the whole file into memory. Fix: validate with <code>safeJoin</code> (or look up by ID) and stream it, e.g. <code>res.sendFile(full)</code> or <code>pipeline(createReadStream(full), res)</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Make the config loader robust", html: `<p>Write <code>async function loadJson(file, fallback)</code>: return the parsed JSON, return <code>fallback</code> if the file doesn't exist, and re-throw any other error (bad JSON, no permission).</p>`,
          solution: `import { readFile } from "node:fs/promises";\n\nexport async function loadJson(file, fallback) {\n  try {\n    return JSON.parse(await readFile(file, "utf8"));\n  } catch (err) {\n    if (err.code === "ENOENT") return fallback;\n    throw err; // SyntaxError or EACCES: don't hide it\n  }\n}` },
        { type: "exercise", kind: "independent", title: "List the newest exports", html: `<p>Using <code>readdir</code> and <code>stat</code> from <code>node:fs/promises</code>, return the 3 most recently modified files in <code>exports/</code> as <code>[{ name, size }]</code>. Stat the files in parallel.</p>`,
          solution: `import { readdir, stat } from "node:fs/promises";\nimport path from "node:path";\n\nexport async function newestExports(dir, n = 3) {\n  const names = await readdir(dir);\n  const infos = await Promise.all(\n    names.map(async (name) => ({ name, ...(await stat(path.join(dir, name))) }))\n  );\n  return infos\n    .filter((f) => f.isFile?.() ?? true)\n    .sort((a, b) => b.mtimeMs - a.mtimeMs)\n    .slice(0, n)\n    .map(({ name, size }) => ({ name, size }));\n}` },
        { type: "quiz", questions: [
          { q: "When is <code>fs.readFileSync</code> acceptable in a server?", options: ["Never", "At startup, before the server starts listening", "In small route handlers"], answer: 1, explain: "Blocking before you accept traffic hurts nobody. In handlers it blocks every request." },
          { q: "<code>path.join(\"/app/exports\", \"../.env\")</code> returns:", options: ["/app/exports/../.env", "/app/.env", "An error"], answer: 1, explain: "join normalises \"..\". It does no security checking." },
          { q: "A missing file makes the promise reject with err.code:", options: ["ENOENT", "EACCES", "404"], answer: 0, explain: "ENOENT = \"error, no entry\". EACCES is a permission problem." },
          { q: "Why check <code>startsWith(base + path.sep)</code> rather than <code>startsWith(base)</code>?", options: ["Performance", "So a sibling like /app/exports-old doesn't pass", "Windows needs it"], answer: 1, explain: "Without the separator, any folder whose name starts with the base name would be allowed." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Use <code>node:fs/promises</code> in request paths; sync APIs only at startup or in scripts.",
          "Handle errors by <code>err.code</code> (ENOENT, EACCES…) instead of checking first.",
          "<code>path.join</code>/<code>resolve</code> build paths; they don't make them safe.",
          "Resolve, then verify the result is inside the allowed folder; or accept IDs, not paths.",
          "Use <code>import.meta.dirname</code>/<code>__dirname</code>, not the working directory, for files next to your code.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a <code>safeJoin</code> from memory and explain the separator check",
          "Read and write JSON with fs/promises and handle ENOENT",
          "Spot sync fs calls and traversal bugs in a code review",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: File system (fs/promises)", url: "https://nodejs.org/api/fs.html" },
          { title: "Node.js docs: Path", url: "https://nodejs.org/api/path.html" },
          { title: "OWASP: Path Traversal", url: "https://owasp.org/www-community/attacks/Path_Traversal" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "process-env-signals",
      title: "process: env, argv, exit codes and signals",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "You start the API with <code>PORT=4000 node server.js</code>. What does <code>process.env.PORT + 1</code> evaluate to?",
          options: ["4001", "\"40001\"", "NaN", "undefined"], answer: 1,
          explain: `Environment variables are <b>always strings</b> (or <code>undefined</code>). <code>"4000" + 1</code> is string concatenation. Convert and validate: <code>Number(process.env.PORT ?? 3000)</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Every deployed Node service is configured by environment variables and stopped by a signal. "How do you handle config?" and "What happens when Kubernetes stops your pod?" are standard questions, and the second is where many candidates lose in-flight requests.</p>` },
        { type: "text", html: `<p><code>process</code> is a global object describing the running Node process:</p>
          <ul><li><code>process.env</code>: environment variables, all strings. Read them once at startup into a validated config object; don't sprinkle <code>process.env.X</code> across the code.</li>
          <li><code>process.argv</code>: command-line arguments. <code>[0]</code> is the node binary, <code>[1]</code> the script, the rest are yours. For real CLIs use <code>util.parseArgs</code> (built in).</li>
          <li><code>process.exitCode = 1</code>: set the exit code and let the process end naturally. <code>process.exit()</code> stops immediately, even if writes are still pending, so avoid it in servers.</li>
          <li><b>Signals</b>: messages from the OS. <code>SIGTERM</code> = "please stop" (sent by Docker, Kubernetes, systemd). <code>SIGINT</code> = Ctrl+C. <code>SIGKILL</code> can't be caught. Windows supports only a subset of signals.</li></ul>
          <p>Node 20.6+ can load a <code>.env</code> file with <code>node --env-file=.env server.js</code>, and Node 21.7+/20.12+ adds <code>process.loadEnvFile()</code>. Never commit real <code>.env</code> files.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p><code>process.env</code> is like <code>import.meta.env</code> in Vite or Angular's <code>environment.ts</code>. <b>Where it breaks:</b> in the frontend those values are baked into a public bundle at build time; on the server they're read at <b>runtime</b> and can hold real secrets that never leave the machine.</p>` },
        { type: "stepper", title: "Graceful shutdown: what SIGTERM should trigger", steps: [
          { label: "Running", html: "<p>API serving traffic. Two requests in flight.</p>", lanes: { "Server": ["accepting"], "In flight": ["GET /tasks", "POST /export"] } },
          { label: "SIGTERM", html: "<p>Orchestrator sends SIGTERM and removes the pod from the load balancer. Your handler runs.</p>", lanes: { "Server": ["server.close(): stop accepting"], "In flight": ["GET /tasks", "POST /export"] } },
          { label: "Drain", html: "<p>New connections are refused; existing requests finish normally.</p>", lanes: { "Server": ["closed"], "In flight": ["POST /export"], "Done": ["GET /tasks 200"] } },
          { label: "Clean up", html: "<p>Last request done. Close DB pool, flush logs.</p>", lanes: { "Server": ["closed"], "Cleanup": ["db.end()", "flush logs"], "Done": ["GET /tasks 200", "POST /export 201"] } },
          { label: "Exit 0", html: "<p>Nothing keeps the event loop alive, so the process exits by itself. Add a safety timer (e.g. 10 s) that forces exit in case something hangs, before the orchestrator's SIGKILL.</p>", lanes: { "Process": ["exit code 0"] } },
        ] },
        { type: "code", lang: "node", label: "proc.mjs (Node): env and argv", code: `const port = Number(process.env.PORT ?? 3000);
const [, , ...args] = process.argv;
console.log("port:", port, "args:", args);
console.log("NODE_ENV set?", process.env.NODE_ENV !== undefined);
console.log("typeof env value:", typeof process.env.PORT);`,
          output: "port: 4000 args: [ '--dry-run', 'export' ]\nNODE_ENV set? false\ntypeof env value: string",
          note: `<p>Run with <code>PORT=4000 node proc.mjs --dry-run export</code> (bash). In PowerShell: <code>$env:PORT=4000; node proc.mjs --dry-run export</code>.</p>` },
        { type: "code", lang: "node", label: "sig.mjs (Node): handle SIGTERM", code: `const timer = setInterval(() => {}, 1000); // keeps the process alive, like a server
process.on("SIGTERM", () => {
  console.log("SIGTERM: stop accepting work, finish in-flight, then exit");
  clearInterval(timer); // nothing left to do -> process exits by itself
});
process.on("exit", (code) => console.log("exit event, code", code));
// Simulate the signal in-process (works on every OS).
// For real: run it and send \`kill -TERM <pid>\` (Linux/macOS) or stop the container.
setTimeout(() => process.emit("SIGTERM"), 50);`,
          output: "SIGTERM: stop accepting work, finish in-flight, then exit\nexit event, code 0",
          note: `<p>Notice there's no <code>process.exit()</code>: once the interval is cleared, the event loop has nothing left and Node exits with code 0. A real server calls <code>server.close()</code> here (chapter 14 builds it fully).</p>` },
        { type: "text", html: `<p><b>Real-world use:</b> TaskFlow's <code>config.js</code> reads <code>PORT</code>, <code>DATABASE_URL</code> and <code>EXPORT_DIR</code> once, converts types, and throws at startup if one is missing: a crash at boot is much better than a crash at 3 a.m. on the first export. The SIGTERM handler closes the server and the DB pool so deploys don't drop requests.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Forgetting env values are strings: <code>\"false\"</code> is truthy, <code>\"4000\" + 1</code> is <code>\"40001\"</code>.",
          "Calling <code>process.exit()</code> in a server: cuts off in-flight responses and unflushed logs.",
          "No SIGTERM handler: every deploy kills requests mid-flight.",
          "Reading <code>process.env</code> everywhere instead of one validated config module.",
          "Committing <code>.env</code> with real secrets, or logging the whole <code>process.env</code>.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How does your Node service handle configuration and shutdown in production?",
          short: `<p>Config comes from environment variables, read once at startup into a typed, validated config object; if something required is missing the app fails fast at boot. Secrets come from the platform's secret store, never the repo. For shutdown, I listen for SIGTERM: stop accepting new connections with <code>server.close()</code>, let in-flight requests finish, close the database pool and flush logs, then let the process exit, with a timeout that forces exit if something hangs, so it finishes before the orchestrator sends SIGKILL.</p>`,
          wrong: `<p>"I call <code>process.exit(0)</code> on SIGTERM." That kills requests mid-response.</p>`,
          followup: `<p>"Difference between SIGTERM and SIGKILL?" SIGTERM can be handled (ask nicely); SIGKILL can't be caught and kills immediately, sent after the grace period (Kubernetes default: 30 s).</p>` },
        { type: "exercise", kind: "guided", title: "Write config.js", html: `<p>Export a frozen <code>config</code> with <code>port</code> (number, default 3000), <code>exportDir</code> (default <code>"exports"</code>) and <code>databaseUrl</code> (required). Throw a clear error at import time if <code>DATABASE_URL</code> is missing or <code>PORT</code> isn't a number.</p>`,
          solution: `const env = process.env;\nconst port = Number(env.PORT ?? 3000);\nif (!Number.isInteger(port)) throw new Error("PORT must be an integer");\nif (!env.DATABASE_URL) throw new Error("DATABASE_URL is required");\n\nexport const config = Object.freeze({\n  port,\n  exportDir: env.EXPORT_DIR ?? "exports",\n  databaseUrl: env.DATABASE_URL,\n});` },
        { type: "exercise", kind: "independent", title: "Parse CLI flags with util.parseArgs", html: `<p>Write <code>export-cli.mjs</code> that accepts <code>--out &lt;file&gt;</code> (string, required) and <code>--gzip</code> (boolean) using <code>parseArgs</code> from <code>node:util</code>, prints the parsed values, and exits with code 1 (via <code>process.exitCode</code>) if <code>--out</code> is missing.</p>`,
          solution: `import { parseArgs } from "node:util";\n\nconst { values } = parseArgs({\n  options: {\n    out: { type: "string" },\n    gzip: { type: "boolean", default: false },\n  },\n});\nif (!values.out) {\n  console.error("--out is required");\n  process.exitCode = 1;\n} else {\n  console.log(values); // [Object: null prototype] { out: 'tasks.csv', gzip: true }\n}` },
        { type: "quiz", questions: [
          { q: "Type of <code>process.env.PORT</code> when set?", options: ["number", "string", "depends on the value"], answer: 1, explain: "Env values are always strings (or undefined when not set)." },
          { q: "Which signal does Kubernetes/Docker send first to stop a container?", options: ["SIGKILL", "SIGTERM", "SIGINT"], answer: 1, explain: "SIGTERM first, then SIGKILL after the grace period." },
          { q: "Why prefer <code>process.exitCode = 1</code> over <code>process.exit(1)</code>?", options: ["It's faster", "Pending work (writes, logs) can finish before the process ends", "exit() is deprecated"], answer: 1, explain: "exit() stops right away; exitCode lets the loop drain naturally." },
          { q: "What is <code>process.argv[2]</code>?", options: ["The script path", "The first user argument", "The node binary"], answer: 1, explain: "[0] node, [1] script, [2] first argument you passed." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Env vars are strings: convert and validate once, at startup, in one config module.",
          "Fail fast at boot on missing config.",
          "SIGTERM = graceful stop: close server, finish requests, close pools, then exit.",
          "Prefer <code>process.exitCode</code> to <code>process.exit()</code>.",
          "<code>--env-file</code> / <code>process.loadEnvFile()</code> load .env without a package; never commit real secrets.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a validated config module",
          "Describe the graceful-shutdown sequence in 4 steps",
          "Explain SIGTERM vs SIGKILL and why exit() is risky",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: process", url: "https://nodejs.org/api/process.html" },
          { title: "Node.js docs: --env-file", url: "https://nodejs.org/api/cli.html#--env-fileconfig" },
          { title: "Node.js docs: util.parseArgs", url: "https://nodejs.org/api/util.html#utilparseargsconfig" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "event-emitter",
      title: "EventEmitter: Node's pub/sub",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", code: `bus.on("task:created", () => console.log("listener"));
console.log("before");
bus.emit("task:created");
console.log("after");`, question: "In what order do the lines print?",
          options: ["before, after, listener", "before, listener, after", "listener, before, after"], answer: 1,
          explain: `<code>emit</code> calls listeners <b>synchronously</b>, in the order they were added, before it returns. EventEmitter is not a queue and does not make anything async.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>HTTP servers, streams, sockets and child processes are all EventEmitters. Knowing that <code>emit</code> is synchronous and that an unhandled <code>'error'</code> event crashes the process explains a whole class of production bugs.</p>` },
        { type: "text", html: `<p><code>EventEmitter</code> (from <code>node:events</code>) is the observer pattern: objects <b>emit</b> named events, and <b>listeners</b> (functions) subscribe with <code>on(name, fn)</code> or <code>once(name, fn)</code> and unsubscribe with <code>off(name, fn)</code>.</p>
          <ul><li><b>Synchronous:</b> <code>emit</code> runs every listener right away, in order. A slow listener blocks the emitter.</li>
          <li><b>The <code>'error'</code> event is special:</b> if you emit <code>'error'</code> and nobody listens, Node <b>throws</b> it, which usually crashes the process.</li>
          <li><b>Leak warning:</b> more than 10 listeners on one event prints <code>MaxListenersExceededWarning</code>, often a sign you add a listener per request and never remove it.</li>
          <li><code>events.once(emitter, name)</code> returns a promise, handy with <code>await</code>.</li></ul>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's <code>addEventListener</code>/<code>dispatchEvent</code>, or Angular's <code>EventEmitter</code>/RxJS <code>Subject</code> with <code>subscribe</code>. <b>Where it breaks:</b> a DOM event that nobody handles is ignored; an <code>'error'</code> event nobody handles in Node kills the server. And unlike RxJS there's no operator chain, no unsubscribe-on-destroy: you must call <code>off</code> yourself.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>exportService</b><span class="chip">emit("export:done", info)</span></div><div class="lane"><b>listener 1</b><span class="chip">notify user</span></div><div class="lane"><b>listener 2</b><span class="chip">write audit log</span></div><div class="lane"><b>'error' listener</b><span class="chip">log + metrics</span></div></div>`,
          caption: "One emitter, many listeners. The export service doesn't know who listens; each listener runs synchronously, in registration order, during emit. Always register an 'error' listener on emitters that can fail." },
        { type: "code", lang: "node", label: "ev.mjs (Node)", code: `import { EventEmitter, once } from "node:events";
class TaskBus extends EventEmitter {}
const bus = new TaskBus();
bus.on("task:created", (t) => console.log("email: new task", t.id));
bus.once("task:created", (t) => console.log("analytics (once):", t.id));
console.log("before emit");
bus.emit("task:created", { id: 7 });
bus.emit("task:created", { id: 8 });
console.log("after emit; listeners:", bus.listenerCount("task:created"));
try { bus.emit("error", new Error("SMTP down")); }
catch (e) { console.log("unhandled 'error' event throws:", e.message); }
setTimeout(() => bus.emit("ready", 42), 10);
const [value] = await once(bus, "ready");
console.log("awaited once():", value);`,
          output: "before emit\nemail: new task 7\nanalytics (once): 7\nemail: new task 8\nafter emit; listeners: 1\nunhandled 'error' event throws: SMTP down\nawaited once(): 42",
          note: `<p>The <code>try/catch</code> is only there to show the throw. In real code you add <code>bus.on("error", handler)</code>. <code>once()</code> resolves with an array of the emitted arguments.</p>` },
        { type: "code", run: true, label: "Build a mini EventEmitter (pure JS, a classic interview drill)", code: `class MiniEmitter {
  #handlers = new Map();
  on(name, fn) { (this.#handlers.get(name) ?? this.#handlers.set(name, []).get(name)).push(fn); return this; }
  off(name, fn) { this.#handlers.set(name, (this.#handlers.get(name) ?? []).filter((h) => h !== fn && h.original !== fn)); return this; }
  once(name, fn) { const w = (...a) => { this.off(name, w); fn(...a); }; w.original = fn; return this.on(name, w); }
  emit(name, ...args) { const hs = [...(this.#handlers.get(name) ?? [])]; hs.forEach((h) => h(...args)); return hs.length > 0; }
}
const e = new MiniEmitter();
e.on("done", (id) => console.log("on:", id));
e.once("done", (id) => console.log("once:", id));
console.log(e.emit("done", 1));
console.log(e.emit("done", 2));
console.log(e.emit("nobody"));`,
          output: "on: 1\nonce: 1\ntrue\non: 2\ntrue\nfalse",
          note: `<p>Two details interviewers look for: <code>emit</code> copies the listener array first (so a <code>once</code> listener removing itself doesn't skip the next one), and <code>once</code> keeps a reference to the original so <code>off(fn)</code> still works.</p>` },
        { type: "text", html: `<p><b>Real-world use:</b> the export service emits <code>export:done</code>; a notifier and an audit logger listen. That keeps the export code unaware of email or logging. But an in-process emitter only reaches listeners <b>in the same process</b>: with 3 API instances, use a queue or Redis pub/sub (chapter 13) for cross-instance events.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Assuming <code>emit</code> is asynchronous; listeners run before <code>emit</code> returns.",
          "No <code>'error'</code> listener on a stream, socket or custom emitter: one failure crashes the process.",
          "Adding a listener inside a request handler and never removing it: memory leak + MaxListeners warning.",
          "Using an <code>async</code> listener and expecting <code>emit</code> to wait for it or catch its rejection (it does neither).",
          "Using an in-process emitter as a message bus between multiple instances.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "What's special about the 'error' event on an EventEmitter?",
          short: `<p>If an emitter emits <code>'error'</code> and there's no listener for it, Node throws the error, which normally becomes an uncaught exception and crashes the process. So any emitter that can fail, like streams, sockets, or my own services, needs an error listener, or should be used through APIs like <code>stream.pipeline</code> or <code>events.once</code> that turn errors into rejected promises. Other events without listeners are just ignored.</p>`,
          wrong: `<p>"Errors in listeners are caught and logged by Node." No: <code>emit</code> is synchronous, so an exception in a listener propagates to whoever called <code>emit</code>.</p>`,
          followup: `<p>"Is emit sync or async?" Sync. If you need async, the listener itself schedules work, or use <code>setImmediate</code> inside it.</p>` },
        { type: "bughunt", html: "<p>After a few hours the server logs <code>MaxListenersExceededWarning</code> and memory grows. Why?</p>",
          code: `app.get("/exports/:id/wait", (req, res) => {
  exportBus.on("export:done", (info) => {
    if (info.id === req.params.id) res.json(info);
  });
});`,
          hint: "How many listeners exist after 1,000 requests?",
          answer: `<p>Every request adds a listener and none are ever removed, even after responding or if the client disconnects. Each keeps <code>req</code>/<code>res</code> alive (leak), and every emit runs all of them. Fix: remove the listener after it fires and on <code>res.on("close")</code>, or better, poll a status endpoint / use SSE (chapter 15) backed by stored export status.</p>` },
        { type: "exercise", kind: "guided", title: "Typed export events", html: `<p>Create <code>class ExportService extends EventEmitter</code> with an async <code>run(id)</code> that emits <code>"start"</code>, then <code>"done"</code> with <code>{ id, rows }</code>, or <code>"error"</code> if something throws. Show the caller code with all three listeners.</p>`,
          solution: `import { EventEmitter } from "node:events";\n\nclass ExportService extends EventEmitter {\n  async run(id) {\n    this.emit("start", id);\n    try {\n      const rows = await buildCsv(id); // your real work\n      this.emit("done", { id, rows });\n    } catch (err) {\n      this.emit("error", err);\n    }\n  }\n}\n\nconst svc = new ExportService();\nsvc.on("start", (id) => console.log("export", id, "started"));\nsvc.on("done", (r) => console.log("export", r.id, "rows", r.rows));\nsvc.on("error", (err) => console.error("export failed", err.message));` },
        { type: "exercise", kind: "independent", title: "Timeout for an event", html: `<p>Write <code>waitFor(emitter, name, ms)</code> that resolves with the event's args or rejects after <code>ms</code>. Hint: <code>events.once</code> accepts <code>{ signal }</code> and <code>AbortSignal.timeout(ms)</code> exists in Node 18+.</p>`,
          solution: `import { once } from "node:events";\n\nexport function waitFor(emitter, name, ms) {\n  return once(emitter, name, { signal: AbortSignal.timeout(ms) });\n}\n// rejects with an error named "AbortError" if the event doesn't arrive in time\n// note: the timeout timer is unref'd, so it won't keep an otherwise idle process alive` },
        { type: "quiz", questions: [
          { q: "When do listeners run relative to <code>emit()</code>?", options: ["On the next tick", "Synchronously, before emit returns", "In the check phase"], answer: 1, explain: "emit calls each listener in order, synchronously." },
          { q: "Emitting 'error' with no 'error' listener:", options: ["Is ignored", "Logs a warning", "Throws the error"], answer: 2, explain: "Node throws it; usually that crashes the process." },
          { q: "MaxListenersExceededWarning usually means:", options: ["Too many events per second", "Listeners added repeatedly and not removed (likely leak)", "The emitter is too slow"], answer: 1, explain: "Default limit is 10 listeners per event; it's a leak detector, not a hard limit." },
          { q: "<code>await events.once(em, \"ready\")</code> resolves to:", options: ["The first argument", "An array of the emitted arguments", "undefined"], answer: 1, explain: "Always an array, so destructure: const [value] = await once(...)." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "EventEmitter = observer pattern; streams, servers and sockets are built on it.",
          "<code>emit</code> is synchronous and runs listeners in registration order.",
          "Unhandled <code>'error'</code> events throw; always listen for them.",
          "Remove per-request listeners or you leak memory.",
          "In-process events don't cross instances; use a queue or pub/sub for that.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Implement on/off/once/emit from scratch",
          "Explain why a missing error listener crashes Node",
          "Diagnose a MaxListeners warning",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Events", url: "https://nodejs.org/api/events.html" },
          { title: "Node.js docs: events.once", url: "https://nodejs.org/api/events.html#eventsonceemitter-name-options" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "buffers",
      title: "Buffer: bytes, encodings and the split-character bug",
      priority: "Should know",
      crash: false,
      minutes: 12,
      blocks: [
        { type: "predict", question: "What is <code>Buffer.from(\"Café ✓\").length</code>?", options: ["6", "7", "9", "12"], answer: 2,
          explain: `A Buffer counts <b>bytes</b>, not characters. In UTF-8, <code>C a f</code> and the space are 1 byte each, <code>é</code> is 2 bytes and <code>✓</code> is 3: 4 + 2 + 3 = 9.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Files, sockets and streams deliver <b>bytes</b>. If you treat them as text at the wrong moment, names with accents turn into <code>�</code>, Content-Length is wrong, and base64 tokens get mangled. Interviewers use this to check you understand what actually travels over the wire.</p>` },
        { type: "text", html: `<p>A <b>Buffer</b> is a fixed-length sequence of bytes (a subclass of <code>Uint8Array</code>), used for binary data: file contents, network packets, images, hashes.</p>
          <ul><li><b>Encoding</b> = the rule that turns text into bytes and back. <code>utf8</code> is the default; others: <code>base64</code>, <code>base64url</code>, <code>hex</code>, <code>latin1</code>.</li>
          <li><code>Buffer.from(str, enc)</code> / <code>buf.toString(enc)</code> convert. <code>Buffer.concat([a, b])</code> joins.</li>
          <li><code>Buffer.alloc(n)</code> gives n zero-filled bytes. <code>Buffer.allocUnsafe(n)</code> is faster but may contain <b>old memory</b> (possibly secrets); only use it if you overwrite every byte.</li>
          <li><code>buf.subarray()</code> shares memory with the original (no copy); changing one changes the other.</li></ul>
          <p>UTF-8 characters can be 1 to 4 bytes, so a chunk boundary can split one character in half. Decoding each chunk separately produces garbage.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You've met this as <code>Uint8Array</code>, <code>TextEncoder</code>/<code>TextDecoder</code>, <code>btoa</code>/<code>atob</code> or <code>response.arrayBuffer()</code>. Buffer is Node's richer version. <b>Where it breaks:</b> <code>btoa</code> only handles Latin-1 text; <code>Buffer.from(s).toString("base64")</code> handles any UTF-8.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>Text</b><span class="chip">C</span><span class="chip">a</span><span class="chip">f</span><span class="chip">é</span><span class="chip">␠</span><span class="chip">✓</span></div><div class="lane"><b>UTF-8 bytes</b><span class="chip">43</span><span class="chip">61</span><span class="chip">66</span><span class="chip">c3 a9</span><span class="chip">20</span><span class="chip">e2 9c 93</span></div><div class="lane"><b>Chunk split at byte 4</b><span class="chip">43 61 66 c3 |</span><span class="chip">| a9 20 e2 9c 93</span></div></div>`,
          caption: "Six characters become nine bytes in UTF-8: é takes two bytes, ✓ takes three. If a stream chunk ends after byte 4, the two halves of é land in different chunks, and decoding each chunk on its own breaks the character." },
        { type: "code", lang: "node", label: "buf.mjs (Node)", code: `const b = Buffer.from("Café ✓", "utf8");
console.log(b.length, "bytes for", "Café ✓".length, "characters");
console.log(b);
console.log(b.toString("base64"));
console.log(Buffer.from("Q2Fmw6kg4pyT", "base64").toString("utf8"));
const parts = [b.subarray(0, 4), b.subarray(4)];
console.log("naive per-chunk decode:", parts.map((p) => p.toString()).join(""));
console.log("concat then decode:   ", Buffer.concat(parts).toString());
const z = Buffer.alloc(4); console.log("alloc zero-filled:", z);`,
          output: "9 bytes for 6 characters\n<Buffer 43 61 66 c3 a9 20 e2 9c 93>\nQ2Fmw6kg4pyT\nCafé ✓\nnaive per-chunk decode: Caf�� ✓\nconcat then decode:    Café ✓\nalloc zero-filled: <Buffer 00 00 00 00>",
          note: `<p>Fixes for the split character: collect chunks and <code>Buffer.concat</code> at the end (small data), call <code>stream.setEncoding("utf8")</code>, or use <code>StringDecoder</code> from <code>node:string_decoder</code>, which holds back incomplete characters until the next chunk.</p>` },
        { type: "text", html: `<p><b>Real-world use:</b> TaskFlow sets <code>Content-Length</code> with <code>Buffer.byteLength(body)</code> (not <code>body.length</code>), encodes attachment previews as base64, and reads uploaded files as streams of Buffers. Base64 is <b>encoding, not encryption</b>: anyone can decode it.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Using <code>string.length</code> for byte sizes (Content-Length, DB column limits).",
          "Decoding each stream chunk with <code>toString()</code> separately: corrupts multi-byte characters.",
          "<code>Buffer.allocUnsafe</code> without filling it: can leak old memory contents.",
          "Thinking base64 hides data. It's reversible by anyone.",
          "Using deprecated <code>new Buffer(...)</code> instead of <code>Buffer.from</code>/<code>Buffer.alloc</code>.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Should know", q: "What is a Buffer and when do you need one?",
          short: `<p>A Buffer is Node's type for raw bytes, a Uint8Array with extra helpers. Anything that crosses I/O, files, sockets, HTTP bodies, is bytes; text is just bytes interpreted with an encoding such as UTF-8. I use Buffers for binary data like images and hashes, for base64 or hex conversions, and whenever byte length matters, like Content-Length. The common trap is that one character can be several bytes, so chunks must be decoded with a streaming decoder or joined before decoding.</p>`,
          wrong: `<p>"A Buffer is a string with a cache." No: it's bytes with no inherent text meaning until you pick an encoding.</p>` },
        { type: "exercise", kind: "guided", title: "base64url token helpers", html: `<p>Write <code>toB64url(obj)</code> and <code>fromB64url(str)</code> that JSON-encode an object to base64url and back (this is exactly how JWT headers/payloads are encoded; chapter 10).</p>`,
          solution: `const toB64url = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");\nconst fromB64url = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));\n\nconst t = toB64url({ sub: "demo-user", role: "member" });\nconsole.log(t);             // eyJzdWIiOiJkZW1vLXVzZXIiLCJyb2xlIjoibWVtYmVyIn0\nconsole.log(fromB64url(t)); // { sub: 'demo-user', role: 'member' }` },
        { type: "exercise", kind: "independent", title: "Safe chunk decoder", html: `<p>Using <code>StringDecoder</code>, decode the two parts of <code>Buffer.from("Café ✓")</code> split at byte 4 and show the output is correct.</p>`,
          solution: `import { StringDecoder } from "node:string_decoder";\nconst b = Buffer.from("Café ✓");\nconst d = new StringDecoder("utf8");\nlet s = d.write(b.subarray(0, 4)); // "Caf" (holds back the half é)\ns += d.write(b.subarray(4));        // "é ✓"\ns += d.end();\nconsole.log(s); // Café ✓` },
        { type: "quiz", questions: [
          { q: "<code>Buffer.byteLength(\"é\")</code> in UTF-8?", options: ["1", "2", "3"], answer: 1, explain: "é (U+00E9) is two bytes in UTF-8: c3 a9." },
          { q: "Why is <code>Buffer.allocUnsafe</code> \"unsafe\"?", options: ["It can crash", "It may contain leftover memory, possibly sensitive", "It isn't zero-indexed"], answer: 1, explain: "It skips zero-filling for speed." },
          { q: "base64 is…", options: ["Encryption", "Hashing", "A reversible encoding of bytes into text"], answer: 2, explain: "No key, no secrecy." },
          { q: "Best fix for decoding a UTF-8 text stream chunk by chunk:", options: ["chunk.toString() each time", "setEncoding('utf8') or StringDecoder", "Use latin1"], answer: 1, explain: "Both buffer incomplete multi-byte characters across chunks." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Buffer = bytes; text = bytes + an encoding (usually UTF-8).",
          "Byte length ≠ character length; use <code>Buffer.byteLength</code>.",
          "Decode streams with setEncoding/StringDecoder, or concat then decode.",
          "<code>Buffer.alloc</code> is safe by default; <code>allocUnsafe</code> only if you overwrite it all.",
          "base64/base64url are encodings, not security.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain why \"Café ✓\" is 9 bytes",
          "Convert between utf8, base64, base64url and hex",
          "Fix a garbled-accents bug in a stream",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Buffer", url: "https://nodejs.org/api/buffer.html" },
          { title: "Node.js docs: String decoder", url: "https://nodejs.org/api/string_decoder.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "streams-backpressure",
      title: "Streams, pipeline() and backpressure",
      priority: "Must know",
      crash: true,
      minutes: 20,
      blocks: [
        { type: "predict", question: "You export 2 GB of tasks with <code>const csv = await readFile(\"tasks.csv\"); res.send(csv)</code>. What's the main problem?",
          options: ["readFile is blocking", "The whole 2 GB is held in memory per request", "res.send can't send files", "Nothing, it's async"], answer: 1,
          explain: `It's async, so it doesn't block the loop, but it loads the entire file into RAM before sending a byte. Three concurrent exports and the container runs out of memory. Streams process data in small chunks instead.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"What are streams and what is backpressure?" is a top-10 Node interview question. It's also the real fix for TF-102/103: memory stays flat no matter how big the export is, and the first bytes reach the user immediately.</p>` },
        { type: "text", html: `<p>A <b>stream</b> is data handled piece by piece (<b>chunks</b>) instead of all at once. Four kinds, all EventEmitters:</p>
          <ul><li><b>Readable</b>: a source. <code>fs.createReadStream</code>, an incoming HTTP request (<code>req</code>), a DB cursor.</li>
          <li><b>Writable</b>: a destination. <code>fs.createWriteStream</code>, the HTTP response (<code>res</code>).</li>
          <li><b>Duplex</b>: both, independently (a TCP socket).</li>
          <li><b>Transform</b>: a Duplex whose output is computed from its input (gzip, CSV formatting, line counting).</li></ul>
          <p><b>Backpressure</b> is how a fast producer is slowed down to a slow consumer's speed. Each stream has a buffer limit, the <code>highWaterMark</code> (in Node 22: 16 KiB for byte streams, 64 KiB for <code>fs</code> read streams, 16 objects in object mode). When a writable's buffer is full, <code>write()</code> returns <code>false</code>: the producer must stop and wait for the <code>'drain'</code> event. Ignore it and data piles up in memory.</p>
          <p><code>pipeline(a, b, c)</code> from <code>node:stream/promises</code> connects streams, <b>handles backpressure for you</b>, forwards errors from any stage, and destroys every stream on failure. Use it instead of chained <code>.pipe()</code>, which doesn't forward errors or clean up.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Think of RxJS: a source, operators, a subscriber. A Transform is like <code>map</code>, and <code>pipeline</code> is like <code>pipe()</code>. Or <code>fetch</code>'s <code>response.body.getReader()</code> (Web Streams, which Node also supports). <b>Where it breaks:</b> a plain RxJS Observable pushes as fast as it likes; Node streams are <b>pull-aware</b>: the consumer's speed controls the producer through backpressure.</p>` },
        { type: "stepper", title: "Backpressure simulator: fast file → slow DB writer (highWaterMark 3)", note: "Matches bp.mjs below: the writer stores at most 3 pending rows; each insert takes 5 ms.", steps: [
          { label: "write 1–2", html: "<p>Producer writes rows 1 and 2. Writer starts inserting row 1; row 2 waits in the buffer. <code>write()</code> returns <code>true</code>: keep going.</p>", lanes: { "Producer": ["writing"], "Writer buffer (max 3)": ["row 1 (inserting)", "row 2"], "DB": [] } },
          { label: "write 3 → false", html: "<p>Row 3 fills the buffer to its highWaterMark. <code>write(3)</code> returns <b>false</b>. The producer stops and registers <code>once('drain')</code>.</p>", lanes: { "Producer": ["paused ⏸"], "Writer buffer (max 3)": ["row 1 (inserting)", "row 2", "row 3"], "DB": [] } },
          { label: "draining", html: "<p>Inserts complete one by one. The producer isn't adding anything, so memory stays bounded.</p>", lanes: { "Producer": ["paused ⏸"], "Writer buffer (max 3)": ["row 3 (inserting)"], "DB": ["row 1", "row 2"] } },
          { label: "'drain'", html: "<p>Buffer empty → writer emits <code>'drain'</code>. Producer resumes with rows 4, 5, 6: false again at 6.</p>", lanes: { "Producer": ["writing"], "Writer buffer (max 3)": ["row 4 (inserting)", "row 5", "row 6"], "DB": ["row 1", "row 2", "row 3"] } },
          { label: "no backpressure", html: "<p>What if the producer ignored <code>false</code>? All rows sit in the writer's memory at once. With 10 rows nobody notices; with 10 million rows the process runs out of memory.</p>", lanes: { "Producer": ["ignoring false"], "Writer buffer (max 3)": ["row 4", "row 5", "…", "row 10,000,000 💥"], "DB": ["row 1", "row 2", "row 3"] } },
          { label: "pipeline()", html: "<p>With <code>pipeline(source, transform, dest)</code> Node does the pause/resume for you, and an error in any stage destroys all of them.</p>", lanes: { "pipeline": ["read", "transform", "write"], "You write": ["one await"] } },
        ] },
        { type: "code", lang: "node", label: "bp.mjs (Node): manual backpressure", code: `import { Writable } from "node:stream";
const slowDb = new Writable({
  highWaterMark: 3, objectMode: true,
  write(row, _enc, cb) { setTimeout(cb, 5); }, // pretend each insert takes 5 ms
});
let i = 0, pauses = 0;
function produce() {
  while (i < 10) {
    const ok = slowDb.write({ id: ++i });
    if (!ok) { pauses++; console.log(\`write(\${i}) returned false -> wait for 'drain'\`); slowDb.once("drain", produce); return; }
  }
  slowDb.end(() => console.log("all 10 rows written, paused", pauses, "times"));
}
produce();`,
          output: "write(3) returned false -> wait for 'drain'\nwrite(6) returned false -> wait for 'drain'\nwrite(9) returned false -> wait for 'drain'\nall 10 rows written, paused 3 times",
          note: `<p>You'll rarely write this loop yourself; it shows what <code>pipeline</code> and <code>.pipe()</code> do under the hood. The <code>write()</code> callback signature <code>(chunk, encoding, callback)</code> is how you build custom Writables.</p>` },
        { type: "code", lang: "node", label: "stream.mjs (Node): TF-103 export = read → count → gzip → write", code: `import { createReadStream, createWriteStream } from "node:fs";
import { writeFile, stat, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { createGzip } from "node:zlib";
const src = "tasks.csv", dest = "tasks.csv.gz";
const rows = ["id,title,done"];
for (let i = 1; i <= 100_000; i++) rows.push(\`\${i},Task \${i},\${i % 3 === 0}\`);
await writeFile(src, rows.join("\\n"));
let lines = 0;
const countLines = new Transform({
  transform(chunk, _enc, cb) {
    for (const byte of chunk) if (byte === 10) lines++;
    cb(null, chunk); // pass data through unchanged
  },
});
await pipeline(createReadStream(src), countLines, createGzip(), createWriteStream(dest));
const [a, b] = await Promise.all([stat(src), stat(dest)]);
console.log("newlines counted:", lines);
console.log("gzip smaller than half:", b.size < a.size / 2);
console.log("heap stayed small (< 100 MB):", process.memoryUsage().heapUsed < 100e6);
await rm(src); await rm(dest);`,
          output: "newlines counted: 100000\ngzip smaller than half: true\nheap stayed small (< 100 MB): true",
          note: `<p>Counting newline <i>bytes</i> (10) is safe even with multi-byte characters, because in UTF-8 byte 10 never appears inside another character. In Express, the destination is just <code>res</code>: <code>await pipeline(source, gzip, res)</code> after setting headers.</p>` },
        { type: "text", html: `<p><b>Real-world use:</b> TaskFlow's export now pipes a DB cursor → CSV Transform → gzip → <code>res</code> (or a file in <code>exports/</code>). Memory stays at a few chunks per export, the download starts instantly, and if the client disconnects, <code>pipeline</code> destroys the DB cursor stream too. Readable streams are also <b>async iterables</b>: <code>for await (const chunk of stream)</code> respects backpressure and is often the simplest consumer.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Reading a whole large file/response into memory (<code>readFile</code>, <code>await res.text()</code>) when you could stream it.",
          "Ignoring <code>write()</code>'s return value: unbounded memory growth.",
          "<code>a.pipe(b).pipe(c)</code> with no error handling: an error in <code>a</code> leaves <code>b</code>/<code>c</code> open (leaks) and may crash on an unhandled 'error'.",
          "Calling the Transform callback twice, or never: the stream hangs or errors.",
          "Thinking streams make CPU work non-blocking. A heavy Transform still runs on the main thread.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What are streams, and what is backpressure?",
          short: `<p>Streams process data in chunks instead of loading it all into memory: readable sources, writable destinations, duplex and transform streams in between. They keep memory flat and let output start before input finishes, which is why I use them for exports, uploads and proxies. Backpressure is the flow control: when the destination's buffer reaches its highWaterMark, <code>write()</code> returns false and the producer should pause until 'drain'. In practice I let <code>stream.pipeline</code> handle that, because it also forwards errors and cleans up every stream if one fails.</p>`,
          detail: `<p>Default highWaterMark in Node 22: 16 KiB for byte streams, 16 objects in object mode, 64 KiB for fs read streams. You can check with <code>stream.getDefaultHighWaterMark()</code>.</p>`,
          wrong: `<p>"Backpressure is when the server gets too many requests." That's load; backpressure is specifically the consumer slowing the producer within a stream chain.</p>`,
          followup: `<p>"pipe vs pipeline?" pipe handles backpressure but not error propagation or cleanup; pipeline does all three and gives you a promise.</p>` },
        { type: "bughunt", html: "<p>Under load, the upload proxy's memory climbs until it crashes, and sometimes failed uploads leave open file handles. Find both bugs.</p>",
          code: `req.on("data", (chunk) => {
  out.write(chunk);           // out = fs.createWriteStream(tmpFile)
});
req.on("end", () => {
  out.end();
  res.status(201).end();
});`,
          hint: "What does out.write return, and what happens if req errors?",
          answer: `<p>1) No backpressure: <code>out.write()</code>'s return value is ignored, so a fast client and a slow disk pile chunks in memory. 2) No error handling: if <code>req</code> aborts or <code>out</code> fails, nothing destroys the other stream (open handle, possible crash on unhandled 'error'). Fix: <code>await pipeline(req, out); res.status(201).end();</code> in a try/catch, also enforcing a size limit.</p>` },
        { type: "exercise", kind: "guided", title: "Uppercase CSV transform", html: `<p>Write a Transform that uppercases the text passing through it and use it with <code>pipeline</code> to copy <code>in.csv</code> to <code>out.csv</code>. Mind the split-character issue from lesson 4.</p>`,
          solution: `import { createReadStream, createWriteStream } from "node:fs";\nimport { pipeline } from "node:stream/promises";\nimport { Transform } from "node:stream";\n\nconst upper = new Transform({\n  decodeStrings: false,\n  transform(chunk, _enc, cb) { cb(null, chunk.toUpperCase()); },\n});\n\nawait pipeline(\n  createReadStream("in.csv", { encoding: "utf8" }), // decodes safely across chunks\n  upper,\n  createWriteStream("out.csv"),\n);` },
        { type: "exercise", kind: "independent", title: "Project A: Node fundamentals lab (export CLI)", html: `<p>Combine the whole chapter into <code>export-cli.mjs</code>: read <code>--out</code> from argv (lesson 2), resolve it safely inside <code>EXPORT_DIR</code> (lesson 1), stream 100k generated CSV rows with a Readable (<code>Readable.from</code> on a generator) through gzip into the file with <code>pipeline</code> (lesson 5), emit <code>"done"</code> on an EventEmitter with the byte size (lessons 3–4), and on SIGINT abort the pipeline cleanly with an <code>AbortController</code>.</p>`,
          solution: `import { createWriteStream } from "node:fs";\nimport { stat } from "node:fs/promises";\nimport { Readable } from "node:stream";\nimport { pipeline } from "node:stream/promises";\nimport { createGzip } from "node:zlib";\nimport { EventEmitter } from "node:events";\nimport { parseArgs } from "node:util";\nimport path from "node:path";\n\nconst base = path.resolve(process.env.EXPORT_DIR ?? "exports");\nconst { values } = parseArgs({ options: { out: { type: "string" } } });\nconst full = path.resolve(base, values.out ?? "tasks.csv.gz");\nif (!full.startsWith(base + path.sep)) throw new Error("out escapes EXPORT_DIR");\n\nfunction* rows() {\n  yield "id,title\\n";\n  for (let i = 1; i <= 100_000; i++) yield \`\${i},Task \${i}\\n\`;\n}\n\nconst events = new EventEmitter();\nevents.on("done", (bytes) => console.log("export done,", bytes, "bytes"));\nconst ac = new AbortController();\nprocess.once("SIGINT", () => ac.abort());\n\ntry {\n  await pipeline(Readable.from(rows()), createGzip(), createWriteStream(full), { signal: ac.signal });\n  events.emit("done", (await stat(full)).size);\n} catch (err) {\n  if (err.name === "AbortError") console.log("export cancelled");\n  else { console.error(err); process.exitCode = 1; }\n}\n// (create the exports folder first: mkdir exports)` },
        { type: "quiz", questions: [
          { q: "<code>writable.write()</code> returns false. You should…", options: ["Retry the write", "Stop writing until 'drain'", "Call end()"], answer: 1, explain: "The chunk was still accepted, but the buffer is at its limit: pause until drain." },
          { q: "Main advantage of <code>pipeline()</code> over <code>.pipe()</code>:", options: ["Faster throughput", "Error forwarding and cleanup of all streams", "It works with objects"], answer: 1, explain: "Both handle backpressure; pipeline also propagates errors and destroys streams." },
          { q: "gzip is which stream type?", options: ["Readable", "Writable", "Transform"], answer: 2, explain: "Bytes in, compressed bytes out." },
          { q: "Does streaming make a CPU-heavy transform non-blocking?", options: ["Yes", "No, each chunk's work still runs on the main thread"], answer: 1, explain: "Streams bound memory and interleave with I/O; heavy CPU per chunk still blocks." },
          { q: "An Express <code>res</code> object is a…", options: ["Readable stream", "Writable stream", "Not a stream"], answer: 1, explain: "It's an http.ServerResponse, a Writable. req is a Readable." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Streams = chunked processing: flat memory, fast first byte.",
          "Readable, Writable, Duplex, Transform; req is Readable, res is Writable.",
          "Backpressure: write() false → wait for 'drain'; highWaterMark sets the limit.",
          "Use <code>pipeline()</code> from <code>node:stream/promises</code>: backpressure + errors + cleanup.",
          "Streams don't fix CPU-heavy work; that's still worker-thread territory.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain backpressure with the drain mechanism",
          "Write a Transform and wire it with pipeline",
          "Find the backpressure and error bugs in a manual data/end handler",
          "Build the Project A export CLI",
        ] },
        { type: "refs", links: [
          { title: "Node.js docs: Stream", url: "https://nodejs.org/api/stream.html" },
          { title: "Node.js: Backpressuring in streams", url: "https://nodejs.org/en/learn/modules/backpressuring-in-streams" },
          { title: "Node.js docs: stream.pipeline", url: "https://nodejs.org/api/stream.html#streampipelinesource-transforms-destination-options" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "fs styles and when to use each?", a: "Promises (default), callbacks (legacy), sync (startup/CLI only, never in handlers)." },
    { q: "Does path.join prevent path traversal?", a: "No. Resolve, then check the result starts with base + path.sep; or accept IDs, not paths." },
    { q: "Type of every process.env value?", a: "String (or undefined). Convert and validate once at startup." },
    { q: "Graceful shutdown on SIGTERM?", a: "server.close(), finish in-flight, close DB pool, flush logs, exit; with a force-exit timeout." },
    { q: "process.exit() vs process.exitCode?", a: "exit() stops immediately (may cut writes); exitCode lets the loop drain." },
    { q: "Is EventEmitter.emit sync or async?", a: "Synchronous: listeners run in order before emit returns." },
    { q: "Unhandled 'error' event?", a: "Node throws it, usually crashing the process. Always add an error listener." },
    { q: "MaxListenersExceededWarning?", a: ">10 listeners on one event; usually a per-request listener leak." },
    { q: "Buffer.from(\"é\").length?", a: "2: Buffers count bytes, UTF-8 é is 2 bytes." },
    { q: "Fix garbled multi-byte chars in streams?", a: "setEncoding('utf8') or StringDecoder, or concat then decode." },
    { q: "Four stream types?", a: "Readable, Writable, Duplex, Transform." },
    { q: "Backpressure in one line?", a: "write() returns false at highWaterMark; producer waits for 'drain'." },
    { q: "pipe() vs pipeline()?", a: "pipeline also forwards errors, destroys all streams on failure, and returns a promise." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "readFile vs readFileSync vs createReadStream: when do you use each?",
      short: `<p><code>readFileSync</code> blocks the main thread, so only at startup or in scripts. <code>fs.promises.readFile</code> is non-blocking but loads the whole file into memory: fine for small files like config or templates. <code>createReadStream</code> reads in chunks with flat memory: for large files, downloads and anything I pipe somewhere, usually with <code>pipeline</code>.</p>` },
    { level: "Beginner", priority: "Should know", q: "Why is process.env.DEBUG === true never true?",
      short: `<p>Environment variables are always strings. <code>"true"</code> isn't <code>true</code>, and <code>"false"</code> is truthy. Parse them once in a config module: <code>env.DEBUG === "true"</code>, <code>Number(env.PORT)</code>, and validate at startup.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Explain backpressure and how Node handles it.",
      short: `<p>When a producer is faster than a consumer, data must be held somewhere. Each writable has a highWaterMark; once its buffer reaches it, <code>write()</code> returns false and the producer should pause until 'drain'. <code>pipe</code> and <code>pipeline</code> do this automatically; <code>pipeline</code> also forwards errors and destroys every stream on failure. Without it, memory grows until the process crashes.</p>`,
      wrong: `<p>"Backpressure is rate limiting incoming requests."</p>` },
    { level: "Intermediate", priority: "Must know", q: "A user-supplied file name is used to read from the uploads folder. Review it.",
      short: `<p>That's a path-traversal risk: <code>../</code> or an absolute path escapes the folder, and <code>path.join</code> doesn't stop it. Prefer looking files up by ID with an ownership check. Otherwise resolve against the base and verify the result starts with base plus separator, restrict characters, consider symlinks with realpath, and stream the file instead of reading it all.</p>` },
    { level: "Intermediate", priority: "Should know", q: "What happens if an EventEmitter emits 'error' and nobody listens? And are listeners async?",
      short: `<p>The error is thrown, normally crashing the process, so every emitter that can fail needs an error listener, or should be consumed via pipeline/once which turn errors into rejections. Listeners are synchronous: emit calls them in order before returning, so a slow listener blocks, and a throwing listener throws into the emitter's caller.</p>` },
    { level: "Senior", priority: "Must know", q: "Design the TaskFlow export so a 5 GB export doesn't hurt the API.",
      short: `<p>Stream end to end: a DB cursor as a Readable, a CSV Transform, gzip, then either straight to <code>res</code> or to object storage, all in one <code>pipeline</code> so backpressure and client disconnects are handled. Memory stays flat. If formatting is CPU-heavy or exports are huge, make it a background job: return 202 with a job ID, run it in a worker or separate service, store the file, notify the user, and let them download via a signed URL. Add limits, timeouts and metrics on event-loop delay.</p>` },
    { level: "Senior", priority: "Should know", q: "How do you shut down a Node API without dropping requests during a deploy?",
      short: `<p>Handle SIGTERM: fail the readiness check so the load balancer stops routing, call <code>server.close()</code> to stop accepting connections, let in-flight requests finish (closing idle keep-alive connections), close DB pools and queues, flush logs, then exit naturally. Add a timeout shorter than the orchestrator's grace period that forces exit. Never <code>process.exit()</code> directly in the signal handler.</p>` },
  ],
});
