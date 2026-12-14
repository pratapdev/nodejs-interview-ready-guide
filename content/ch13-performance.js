// Chapter 13 — Performance, Scalability & Reliability
COURSE.register({
  id: "ch13",
  title: "Performance, Scalability & Reliability",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-113</p>
    <p>Monday's launch went badly. (1) While one customer exported a big CSV report, <b>every</b> other request took 300 ms+ and health checks timed out. (2) The API's memory grows all week until the container gets killed on Sunday night. (3) The dashboard runs the same "task counts per status" query 40 times a second; the DB is sweating. (4) The mobile app retries <code>POST /v1/tasks</code> on bad Wi-Fi and people get duplicate tasks. (5) When the email provider went down, our requests hung for 30 s each and took us down with it. (6) Ops wants to run 4 instances behind a load balancer. What breaks? Fix what you can in <code>project/api</code> and write up the rest for me.</p>`,
  intro: `<p>Performance questions separate "I've used Node" from "I've run Node in production". Interviewers probe: what blocks the event loop and how you'd <b>prove</b> it, how you'd find a memory leak, how caching works and where it goes wrong, how to retry safely (backoff, jitter, idempotency), how to stop one slow dependency from taking you down (timeouts, circuit breakers), and what changes when you run more than one instance. This chapter adds an <code>Idempotency-Key</code> middleware and a retry helper (with tests) to <code>project/api</code>. Every Node example ran on Node 22.23.4; output is pasted as printed. Timings and memory numbers will differ on your machine.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "event-loop-blocking",
      title: "Event-loop blocking: find it, prove it, fix it",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "The CSV export handler loops over 200 000 tasks synchronously for 300 ms. Meanwhile another user calls <code>GET /health</code>, which does no work at all. Roughly how long does <code>/health</code> take?",
          code: `app.get("/v1/reports/export", async (req, res) => {
  const rows = await repo.allTasks();        // DB call: async, fine
  res.type("text/csv").send(toCsv(rows));    // toCsv: 300 ms of pure JS loops
});

app.get("/health", (req, res) => res.json({ status: "ok" }));`,
          options: ["About 1 ms: health does nothing and the handler is <code>async</code>", "Up to ~300 ms: it waits until <code>toCsv</code> finishes", "About 1 ms: libuv runs <code>toCsv</code> on the thread pool", "It fails with a timeout error"], answer: 1,
          explain: `<b>Up to ~300 ms.</b> <code>toCsv</code> is synchronous JavaScript, so it runs on the one main thread. While it runs, Node can't accept the health request, run its handler or fire any timer. <code>async</code> on the handler only changes what it returns (a promise); it doesn't move the loop to another thread. libuv's thread pool runs some built-in work (file system, <code>crypto.scrypt</code>, <code>zlib</code>, DNS lookup), never your own JS loops.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"What blocks the event loop?" is the most common Node performance question. The senior version is "how would you <b>find</b> what's blocking it in production, and what are your options to fix it?" A blocked loop hurts <b>every</b> user on that process, not just the one who asked for the report.</p>` },
        { type: "text", html: `<p>Recap from chapter 2: your JavaScript runs on one main thread. The <b>event loop</b> picks the next ready callback (a request, a timer, a finished DB query) and runs it to completion. <b>Blocking</b> means one callback runs so long that everything else waits. Common causes in APIs:</p>
          <ul>
            <li>Big synchronous loops: CSV/PDF building, sorting or filtering huge arrays, reports.</li>
            <li><code>JSON.parse</code>/<code>JSON.stringify</code> on multi-megabyte payloads.</li>
            <li>Sync APIs: <code>fs.readFileSync</code>, <code>crypto.pbkdf2Sync</code>, <code>scryptSync</code>, <code>zlib.gzipSync</code> inside a request.</li>
            <li>A bad regular expression on user input (<b>ReDoS</b>: catastrophic backtracking).</li>
          </ul>
          <p><b>Event-loop delay</b> (or lag) is how late timers fire compared to when they were due. It's the number that tells you the loop is blocked. Node measures it for you with <code>perf_hooks.monitorEventLoopDelay()</code>.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You've seen this in the browser: a long synchronous loop freezes the page, clicks don't respond and Chrome shows a "long task". Same main-thread rule. <b>Where it breaks:</b> in the browser one frozen tab hurts one user; on a server, one frozen process hurts every user whose request landed on it, and the load balancer may decide the whole instance is dead.</p>` },
        { type: "stepper", title: "One export request blocks the health check", note: "Main thread vs the queue of ready callbacks. Watch the health request wait.",
          steps: [
            { label: "Export arrives", html: "The export handler awaits the DB. The main thread is free while the query runs.", lanes: { "Main thread": ["idle"], "Waiting": [], "Thread pool / OS": ["DB query (export)"] } },
            { label: "DB answers", html: "The result is ready, so its callback runs: <code>toCsv(rows)</code> starts. 300 ms of loops.", lanes: { "Main thread": ["toCsv (export)"], "Waiting": [], "Thread pool / OS": [] } },
            { label: "Health check arrives", html: "The OS accepted the TCP connection, but the callback that handles it can't run: the main thread is busy.", lanes: { "Main thread": ["toCsv (export)"], "Waiting": ["GET /health"], "Thread pool / OS": [] } },
            { label: "Timers are late too", html: "A 10 ms timer (metrics, a timeout) is due, but it waits too. This lateness is event-loop delay.", lanes: { "Main thread": ["toCsv (export)"], "Waiting": ["GET /health", "10 ms timer"], "Thread pool / OS": [] } },
            { label: "toCsv finishes", html: "Only now do the waiting callbacks run. Health answered ~300 ms late; the timer fired ~290 ms late.", lanes: { "Main thread": ["GET /health", "10 ms timer"], "Waiting": [], "Thread pool / OS": [] } },
            { label: "Fix: offload", html: "Move <code>toCsv</code> to a worker thread (or a job queue). The main thread keeps answering while the worker builds the CSV.", lanes: { "Main thread": ["GET /health ✓", "10 ms timer ✓"], "Waiting": [], "Thread pool / OS": ["worker: toCsv"] } },
          ] },
        { type: "code", lang: "node", label: "block.mjs: measure the delay with monitorEventLoopDelay", code: `import { monitorEventLoopDelay } from "node:perf_hooks";

const h = monitorEventLoopDelay({ resolution: 10 });
h.enable();

// Simulate a CPU-heavy request handler: ~300 ms of synchronous work.
function buildReport() {
  const end = Date.now() + 300;
  let n = 0;
  while (Date.now() < end) n++;
  return n;
}

setTimeout(() => {
  const started = Date.now();
  setTimeout(() => console.log(\`timer wanted 10 ms, ran after \${Date.now() - started} ms\`), 10);
  buildReport(); // a request arrives and blocks the loop
}, 100);

setTimeout(() => {
  h.disable();
  console.log(\`event loop delay p50: \${Math.round(h.percentile(50) / 1e6)} ms, max: \${Math.round(h.max / 1e6)} ms\`);
}, 600);`,
          output: `timer wanted 10 ms, ran after 300 ms
event loop delay p50: 16 ms, max: 315 ms`,
          note: `The histogram values are in nanoseconds, hence <code>/ 1e6</code>. The max shows the 300 ms block. The p50 of 16 ms is mostly Windows timer granularity, not blocking; on Linux it is closer to the 10 ms resolution. In production you'd export p99 and max as metrics (chapter 14) and alert when they climb.` },
        { type: "text", html: `<p><b>How to find the culprit:</b></p>
          <ol>
            <li><b>Confirm it's the loop:</b> high event-loop delay + high CPU on one core + slow responses even for trivial routes. If CPU is low and delay is low but requests are slow, you're waiting on something else (DB, network, pool limits).</li>
            <li><b>Profile:</b> <code>node --cpu-prof src/server.js</code> writes a <code>.cpuprofile</code> when the process exits; open it in Chrome DevTools (Performance tab) and look for the widest bars. Or attach DevTools with <code>--inspect</code> (chapter 12) and record a profile while you send the slow request. Flame-graph tools like Clinic.js or 0x do the same thing with nicer pictures.</li>
            <li><b>Fix it, in this order:</b> do less work (paginate, stream, push the aggregation into SQL), use the async API (<code>scrypt</code> not <code>scryptSync</code>), split the work into chunks with <code>setImmediate</code> between them, move it to a <b>worker thread</b> (<code>node:worker_threads</code>), or make it a background job (lesson 4).</li>
          </ol>` },
        { type: "code", lang: "node", label: "worker.mjs: the same 350 ms of work on a worker thread", code: `import { Worker, isMainThread, parentPort } from "node:worker_threads";

if (isMainThread) {
  const started = Date.now();
  const tick = setInterval(() => console.log(\`main thread still responsive at \${Math.round((Date.now() - started) / 100) * 100} ms\`), 100);
  const worker = new Worker(new URL(import.meta.url));
  worker.once("message", (result) => {
    clearInterval(tick);
    console.log(\`report ready: \${result.rows} rows\`);
    worker.terminate();
  });
} else {
  const end = Date.now() + 350; // same CPU-heavy work, but on a worker thread
  while (Date.now() < end);
  parentPort.postMessage({ rows: 12000 });
}`,
          output: `main thread still responsive at 100 ms
main thread still responsive at 200 ms
main thread still responsive at 300 ms
report ready: 12000 rows`,
          note: `The interval keeps firing while the worker is busy: the main thread is free. Real code would use a small pool of workers (spawning one costs a few ms and memory) and pass rows with <code>postMessage</code>. Copying big data between threads isn't free either, so for very large exports streaming from the DB or a background job is often better.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Believing <code>async</code>/<code>await</code> or wrapping code in a Promise makes CPU work non-blocking. It still runs on the main thread.",
          "Saying \"Node is single-threaded, so it can't use multiple cores\". Worker threads, the libuv pool and multiple processes (cluster, containers) all exist.",
          "Using <code>*Sync</code> APIs (<code>readFileSync</code>, <code>scryptSync</code>) inside request handlers. Fine at startup, harmful per request.",
          "Spawning a new worker per request instead of a pool, then running out of memory under load.",
          "Guessing at the slow function instead of profiling. The hot spot is often a <code>JSON.stringify</code> or a regex you didn't suspect.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "One endpoint is CPU-heavy and makes all other requests slow. How do you diagnose and fix it?",
          short: `<p>First I'd confirm it's the event loop: event-loop delay and CPU on that process go up, and even trivial routes like health get slow. Then I'd profile with <code>--cpu-prof</code> or the inspector while reproducing the request, to find the hot function instead of guessing. The fix depends on what it is: often do less (paginate, push aggregation into SQL, stream), use async APIs instead of <code>*Sync</code> ones, or move the CPU work to a worker-thread pool or a background job so the main thread keeps serving requests.</p>`,
          wrong: `<p>"Make the handler <code>async</code>" or "wrap it in a Promise". The work is still synchronous JavaScript on the main thread.</p>`,
          followup: `<p>When would you pick a worker thread vs a job queue? Worker: the user waits for the result and it takes under a few seconds. Queue: it can finish later (email the CSV link), needs retries, or must survive a restart.</p>` },
        { type: "bughunt", html: `<p>Priya's teammate "fixed" the export. Users still see the whole API freeze during exports. Why?</p>`,
          code: `app.get("/v1/reports/export", async (req, res) => {
  const rows = await repo.allTasks();
  const csv = await new Promise((resolve) => {
    resolve(toCsv(rows)); // "now it's async"
  });
  res.type("text/csv").send(csv);
});`,
          hint: "When does the function passed to <code>new Promise</code> run?",
          answer: `<p>The executor of <code>new Promise(...)</code> runs <b>synchronously</b>, immediately, on the main thread. So <code>toCsv(rows)</code> still blocks for 300 ms; only the <i>result</i> is delivered asynchronously. Fix: run <code>toCsv</code> in a worker thread, stream the CSV row by row from a DB cursor, or generate the file in a background job and return 202 with a link.</p>` },
        { type: "exercise", kind: "guided", title: "Chunk the work with setImmediate", html: `<p>Rewrite <code>toCsv(rows)</code> as <code>toCsvChunked(rows)</code> returning a promise. Process 1000 rows, then yield with <code>await new Promise(setImmediate)</code>, and repeat. Measure event-loop delay before and after with the <code>block.mjs</code> histogram.</p>`,
          solution: `async function toCsvChunked(rows, chunk = 1000) {
  const out = ["id,title,status"];
  for (let i = 0; i < rows.length; i += chunk) {
    for (const r of rows.slice(i, i + chunk)) out.push(\`\${r.id},"\${r.title.replaceAll('"', '""')}",\${r.status}\`);
    await new Promise(setImmediate); // let other callbacks (requests, timers) run between chunks
  }
  return out.join("\\n");
}`,
          output: `Total time is a little longer, but max event-loop delay drops from ~300 ms to the cost of one chunk.` },
        { type: "exercise", kind: "independent", title: "Expose event-loop delay on /health", html: `<p>Add a <code>monitorEventLoopDelay</code> histogram to <code>project/api</code> and include <code>eventLoopDelayP99Ms</code> in the <code>/health</code> JSON. Reset the histogram every minute. Why should a readiness check maybe fail when this is very high? (Chapter 14 builds real health checks.)</p>`,
          solution: `// src/app.js (sketch)
import { monitorEventLoopDelay } from "node:perf_hooks";
const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();
setInterval(() => loop.reset(), 60_000).unref(); // unref: don't keep the process alive
app.get("/health", (req, res) =>
  res.json({ status: "ok", eventLoopDelayP99Ms: Math.round(loop.percentile(99) / 1e6) }));
// A process that's blocked most of the time serves everyone slowly; failing readiness
// lets the load balancer send traffic to healthier instances while it recovers.` },
        { type: "quiz", questions: [
          { q: "Which of these blocks the event loop?", options: ["<code>await fs.promises.readFile()</code>", "<code>crypto.scrypt(pw, salt, 64, cb)</code>", "A <code>for</code> loop sorting 1 million objects", "<code>await fetch(url)</code>"], answer: 2, explain: "Your own synchronous JS runs on the main thread. The others hand the waiting or the work to libuv/the OS." },
          { q: "What does event-loop delay measure?", options: ["Database latency", "How late timers fire compared to when they were due", "Time spent in the thread pool", "Network round-trip time"], answer: 1, explain: "If the loop is busy, callbacks (timers included) run late. That lateness is the delay." },
          { q: "Best first step when \"everything is slow\" in production?", options: ["Add more instances", "Rewrite in Go", "Measure: event-loop delay, CPU, and a profile of the slow path", "Wrap handlers in Promises"], answer: 2, explain: "Measure first. If the loop isn't blocked, the problem is elsewhere (DB, pool limits, a slow dependency)." },
          { q: "<code>new Promise((resolve) => resolve(heavy()))</code>: when does <code>heavy()</code> run?", options: ["Immediately, synchronously", "On the microtask queue", "On a worker thread", "On the libuv thread pool"], answer: 0, explain: "The executor runs synchronously during the <code>new Promise</code> call." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Your JS runs on one main thread; a long synchronous callback delays every request on that process.",
          "<code>async</code>/<code>await</code> and Promises don't make CPU work non-blocking.",
          "Measure event-loop delay (<code>monitorEventLoopDelay</code>) and profile (<code>--cpu-prof</code>, inspector) before fixing.",
          "Fixes: do less, async APIs, chunking with <code>setImmediate</code>, worker threads, background jobs.",
          "Sync APIs are fine at startup, not per request.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "List four things that block the event loop in an API.",
          "Measure event-loop delay with <code>perf_hooks</code>.",
          "Record and read a CPU profile.",
          "Move CPU work to a worker thread and explain the trade-offs.",
        ] },
        { type: "refs", links: [
          { title: "Node.js learn: Don't block the event loop (or the worker pool)", url: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop" },
          { title: "Node.js: perf_hooks.monitorEventLoopDelay", url: "https://nodejs.org/api/perf_hooks.html#perf_hooksmonitoreventloopdelayoptions" },
          { title: "Node.js: Worker threads", url: "https://nodejs.org/api/worker_threads.html" },
          { title: "Node.js: --cpu-prof", url: "https://nodejs.org/api/cli.html#--cpu-prof" },
          { title: "Node.js learn: Profiling Node.js applications", url: "https://nodejs.org/en/learn/getting-started/profiling" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "memory-leaks",
      title: "Memory leaks: why the API dies every Sunday",
      priority: "Should know",
      crash: false,
      minutes: 13,
      blocks: [
        { type: "predict", question: "Which of these leaks memory in a long-running API?",
          code: `// A
app.get("/v1/tasks/:id", async (req, res) => {
  const task = await service.get(req.user, Number(req.params.id));
  res.json(task);
});

// B
const seen = new Map();
app.use((req, res, next) => { seen.set(req.id, Date.now()); next(); });

// C
app.get("/v1/stream", (req, res) => {
  const timer = setInterval(() => res.write("ping\\n"), 1000);
  req.on("close", () => clearInterval(timer));
});`,
          options: ["A", "B", "C", "None of them"], answer: 1,
          explain: `<b>B.</b> Every request adds an entry to a module-level <code>Map</code>, and nothing ever removes it. The map lives as long as the process, so memory only grows. A's objects become unreachable after the response and get garbage-collected. C clears its interval when the client disconnects, which is exactly the cleanup that's often forgotten.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Servers run for days. A leak of 1 KB per request is invisible in testing and fatal at 100 requests per second. Interviewers ask "how would you find a memory leak?" to see if you know the tools and the usual suspects, not just "restart it".</p>` },
        { type: "text", html: `<p>JavaScript has a <b>garbage collector</b> (GC): memory for an object is freed once nothing can <b>reach</b> it any more. A <b>memory leak</b> in JS means you keep a reference to things you no longer need, so the GC can't free them. The usual suspects:</p>
          <ul>
            <li><b>Unbounded caches and maps</b> at module level (the classic).</li>
            <li><b>Event listeners</b> added per request to a long-lived emitter and never removed. Node prints <code>MaxListenersExceededWarning</code> when an emitter gets more than 10 for one event: treat it as a leak alarm.</li>
            <li><b>Timers</b> (<code>setInterval</code>) never cleared.</li>
            <li><b>Closures</b> that capture big objects and are stored somewhere long-lived.</li>
            <li>Arrays used as queues or logs that only grow.</li>
          </ul>
          <p>The <b>heap</b> is where JS objects live. <code>process.memoryUsage()</code> gives <code>heapUsed</code> (JS objects) and <code>rss</code> (everything the process holds, including Buffers and native memory). A leak looks like a <b>sawtooth that keeps rising</b>: GC drops memory a bit each time, but never back to the old floor.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Same bug as a React <code>useEffect</code> that adds a <code>window</code> listener and has no cleanup, or an Angular subscription you never unsubscribe from. <b>Where it breaks:</b> a browser tab gets closed or refreshed and the leak disappears. A server process may run for weeks, and the leak is per <b>request</b>, not per page view.</p>` },
        { type: "code", lang: "node", label: "leak.mjs: an unbounded cache, measured", code: `// A "cache" with no limit: every request adds an entry, nothing is ever removed.
const cache = new Map();
function handleRequest(i) {
  cache.set(\`req-\${i}\`, { payload: "x".repeat(1000) }); // ~1 KB per request
}
const mb = () => Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
console.log(\`start: \${mb()} MB heap\`);
for (let round = 1; round <= 3; round++) {
  for (let i = 0; i < 50_000; i++) handleRequest(round * 1e6 + i);
  globalThis.gc?.();
  console.log(\`after \${round * 50_000} requests: \${mb()} MB heap, \${cache.size} entries\`);
}`,
          output: `$ node --expose-gc leak.mjs
start: 4 MB heap
after 50000 requests: 27 MB heap, 50000 entries
after 100000 requests: 49 MB heap, 100000 entries
after 150000 requests: 74 MB heap, 150000 entries`,
          note: `<code>--expose-gc</code> lets the script force a GC so the numbers show what's really retained. Even after GC, the heap grows ~23 MB per 50 000 requests: reachable from <code>cache</code>, so never freed. Fix: a size limit (LRU), a TTL, or an external cache like Redis (lesson 3).` },
        { type: "stepper", title: "Finding a leak with heap snapshots", note: "The three-snapshot method in Chrome DevTools.",
          steps: [
            { label: "1. See the trend", html: "Graph <code>heapUsed</code>/RSS over hours (metrics, chapter 14). A rising floor after GCs = leak. A spike that comes back down = just load." },
            { label: "2. Reproduce", html: "Run locally with <code>node --inspect src/server.js</code>. Warm up with some requests so caches and lazy modules are loaded." },
            { label: "3. Snapshot A", html: "DevTools → Memory → Heap snapshot. Or from code: <code>v8.writeHeapSnapshot()</code>, or start with <code>--heapsnapshot-signal=SIGUSR2</code> and send the signal (not on Windows)." },
            { label: "4. Load, snapshot B", html: "Send a few thousand requests (a loop with <code>fetch</code> or a load tool), let things settle, take snapshot B." },
            { label: "5. Compare", html: "Select B, view <b>Comparison</b> against A, sort by <b># Delta</b> or size delta. Objects that grew by roughly your request count are the suspects (e.g. 5000 new <code>{ payload }</code> objects)." },
            { label: "6. Follow retainers", html: "Click one object and read its <b>Retainers</b> path: <code>payload ← Map entry ← cache ← module</code>. That path is the line of code to fix." },
          ] },
        { type: "text", html: `<p><b>In production:</b> containers have a memory limit; when the process exceeds it, it gets OOM-killed (out of memory). Node's own heap limit can be set with <code>--max-old-space-size=&lt;MB&gt;</code>; leave room for Buffers and native memory under the container limit. Restarts hide leaks, they don't fix them. Take snapshots with care in production: writing one pauses the process and needs about as much memory again as the heap.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "A module-level <code>Map</code>/object used as a cache with no size limit or TTL.",
          "Adding <code>emitter.on(...)</code> per request on a shared emitter (DB client, process) and never calling <code>off</code>.",
          "Ignoring <code>MaxListenersExceededWarning</code> or silencing it with <code>setMaxListeners(0)</code>.",
          "Diagnosing from one snapshot. You need a comparison over time to see what grows.",
          "\"Fixing\" a leak with a nightly restart cron and never looking for the cause.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Memory on your Node service grows until it gets OOM-killed every few days. How do you find the cause?",
          short: `<p>First confirm it's a leak and not just load: the floor of heap used after GC keeps rising over time. Then reproduce it locally or in staging under a steady load, take a heap snapshot after warm-up, send a few thousand requests, take another, and compare them in DevTools. I look at which object types grew by about the number of requests, then follow the retainer path to the code holding them. The usual suspects are an unbounded module-level cache, listeners added per request, intervals never cleared, or closures stored in a long-lived structure. After the fix I watch the same metric to confirm the floor is flat.</p>`,
          wrong: `<p>"Increase <code>--max-old-space-size</code>" or "add a restart cron". That only delays the crash.</p>` },
        { type: "bughunt", html: `<p>After a week, the API logs <code>MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 job listeners added to [EventEmitter]</code>. Find the bug.</p>`,
          code: `import { EventEmitter } from "node:events";
export const jobs = new EventEmitter(); // shared, lives forever

app.get("/v1/reports/:id/wait", (req, res) => {
  jobs.on("job", (done) => {
    if (done.id === req.params.id) res.json(done);
  });
});`,
          hint: "How many listeners exist after 10 000 requests? What do they keep alive?",
          answer: `<p>Every request adds a listener to a long-lived emitter and never removes it. Each listener's closure keeps <code>req</code> and <code>res</code> alive, and old listeners still run (and try to answer finished responses) on every job. Fix: remove it when done or when the client leaves.</p>
<pre><code>const onJob = (done) =&gt; { if (done.id === req.params.id) { cleanup(); res.json(done); } };
const cleanup = () =&gt; jobs.off("job", onJob);
jobs.on("job", onJob);
req.on("close", cleanup);</code></pre>` },
        { type: "exercise", kind: "guided", title: "Bound the cache", html: `<p>Turn the <code>leak.mjs</code> cache into a tiny LRU (least recently used) cache with a max size: when it's full, drop the oldest entry. Hint: a <code>Map</code> keeps insertion order, and <code>map.keys().next().value</code> is the oldest key. Run the script again and check that the heap stays flat.</p>`,
          solution: `class LruCache {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key); this.map.set(key, value); // move to newest
    return value;
  }
  set(key, value) {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value); // evict oldest
  }
}`,
          output: `With max 10 000, the heap stays around the same size no matter how many requests you send.` },
        { type: "exercise", kind: "independent", title: "Hunt a leak in project/api", html: `<p>Look at <code>project/api/src/middleware/security.js</code> (the rate limiter) and <code>src/middleware/idempotency.js</code>. Both keep per-client data in a <code>Map</code>. What stops each map from growing forever? What would happen under an attack using millions of different IPs or keys?</p>`,
          solution: `Both delete expired entries (the limiter when a window ends, idempotency by sweeping entries past their TTL), so memory is bounded by "clients active within the window". Under an attack with millions of distinct IPs/keys, the maps still grow to millions of entries until those expire. Mitigations: cap the map size (LRU), shorter TTLs, a shared store with its own eviction (Redis with maxmemory + TTL), and rate limiting at the edge (load balancer/WAF) before Node sees the traffic.` },
        { type: "quiz", questions: [
          { q: "In JavaScript, a memory leak usually means…", options: ["Forgetting to call free()", "Keeping references to objects you no longer need", "Using too many Promises", "The GC is turned off"], answer: 1, explain: "GC frees unreachable objects. A leak is something still reachable that shouldn't be." },
          { q: "What does a leak look like on a memory graph?", options: ["One tall spike", "Flat line", "A sawtooth whose floor keeps rising", "Memory going to zero"], answer: 2, explain: "GC cycles create the sawtooth; a rising floor means retained memory grows." },
          { q: "How do you find what's leaking?", options: ["Compare two heap snapshots and read retainers", "Read the code until you spot it", "Increase memory", "Add try/catch"], answer: 0, explain: "Snapshot comparison shows what grew; the retainer path shows who holds it." },
          { q: "<code>MaxListenersExceededWarning</code> usually means…", options: ["Too many HTTP clients", "Listeners are being added repeatedly and not removed", "The event loop is blocked", "A Promise was rejected"], answer: 1, explain: "More than 10 listeners for one event is a hint that something adds them per request or per call." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "A JS leak = references you keep by accident; GC can't free reachable objects.",
          "Usual suspects: unbounded caches, listeners never removed, intervals never cleared, long-lived closures.",
          "Leak signature: heap floor rising after GCs over hours.",
          "Find it with heap snapshot comparison + retainer paths.",
          "Restarts and bigger heaps hide leaks; bound every in-memory collection.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Spot an unbounded collection or listener leak in code review.",
          "Take and compare heap snapshots.",
          "Explain heapUsed vs rss.",
          "Write a small bounded LRU cache.",
        ] },
        { type: "refs", links: [
          { title: "Node.js learn: Memory diagnostics, using heap snapshots", url: "https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot" },
          { title: "Node.js: v8.writeHeapSnapshot()", url: "https://nodejs.org/api/v8.html#v8writeheapsnapshotfilenameoptions" },
          { title: "Node.js: process.memoryUsage()", url: "https://nodejs.org/api/process.html#processmemoryusage" },
          { title: "Node.js: EventEmitter max listeners", url: "https://nodejs.org/api/events.html#eventsdefaultmaxlisteners" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "caching",
      title: "Caching with cache-aside (and Redis)",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "The dashboard counts are cached for 60 s with cache-aside. Alice marks a task done. She refreshes the dashboard right away. What does she see?",
          code: `async function getCounts(userId) {
  const key = \`counts:\${userId}\`;
  const hit = await cache.get(key);
  if (hit) return JSON.parse(hit);
  const counts = await repo.countByStatus(userId);       // slow query
  await cache.set(key, JSON.stringify(counts), { EX: 60 });
  return counts;
}

async function updateTask(user, id, patch) {
  return repo.update(id, patch); // no cache code here
}`,
          options: ["The new counts", "The old counts, for up to 60 s", "An error", "Nothing: the cache is empty after an update"], answer: 1,
          explain: `<b>Old counts, for up to 60 s.</b> The update writes to the DB but nobody removes <code>counts:alice</code>, so reads keep hitting the stale cached value until the TTL expires. Fix: after a successful write, <b>delete</b> the affected key (<code>cache.del(\`counts:\${user.id}\`)</code>) so the next read reloads it. This is the "cache invalidation" in the famous joke.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"How would you speed up this endpoint?" almost always leads to caching, and the follow-ups are where people struggle: what's the pattern, what's the TTL, how do you keep it fresh, what happens when the cache is down or a hot key expires? Cache-aside with Redis is the answer interviewers expect you to explain fluently.</p>` },
        { type: "text", html: `<p>A <b>cache</b> stores the result of slow work so the next request can reuse it. A <b>hit</b> means the value was there; a <b>miss</b> means you had to do the slow work. <b>TTL</b> (time to live) is how long a cached value is kept before it expires.</p>
          <p><b>Cache-aside</b> (also called lazy loading) is the most common pattern: the <i>application</i> manages the cache.</p>
          <ol>
            <li><b>Read:</b> look in the cache. Hit → return it. Miss → read the DB, store the result in the cache with a TTL, return it.</li>
            <li><b>Write:</b> update the DB, then <b>delete</b> the cache key (don't update it; the next read reloads fresh data).</li>
          </ol>
          <p>Other patterns you should be able to name: <b>write-through</b> (every write goes to cache and DB together, so the cache is always warm) and <b>write-behind</b> (write to cache, flush to DB later; fast but you can lose data). Also: HTTP caching with <code>Cache-Control</code> and <code>ETag</code> lets browsers and CDNs cache for you (chapter 5).</p>
          <p><b>Where to cache:</b> an in-process <code>Map</code>/LRU is fastest but each instance has its own copy and loses it on restart. <b>Redis</b> is an in-memory data store shared by all instances, with TTLs built in (<code>SET key value EX 60</code>). With more than one instance (lesson 5), shared state like caches, rate limits and idempotency keys usually lives in Redis.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>You already use this: React Query/SWR or an Angular service with a <code>shareReplay</code> keep fetched data and refetch when it's stale, and after a mutation you call <code>invalidateQueries(['counts'])</code>. That's cache-aside with invalidation. <b>Where it breaks:</b> a frontend cache serves one user; a server cache serves everyone. A wrong key (forgetting the user id) leaks one user's data to another, and a cache stampede hits your database with thousands of requests at once.</p>` },
        { type: "stepper", title: "Cache-aside read and write", note: "Watch where each request goes.",
          steps: [
            { label: "Read #1: miss", html: "<code>counts:alice</code> isn't in Redis. Query the DB (slow), store the result with TTL 60 s, return it.", lanes: { App: ["GET counts:alice → miss", "SELECT … GROUP BY status", "SET counts:alice EX 60"], Redis: ["counts:alice"], DB: ["query #1"] } },
            { label: "Read #2–#40: hits", html: "Same key, still fresh. Served from Redis in ~1 ms. The DB does nothing.", lanes: { App: ["GET counts:alice → hit ×39"], Redis: ["counts:alice"], DB: ["query #1"] } },
            { label: "Write", html: "Alice marks a task done. Update the DB first, then <code>DEL counts:alice</code>.", lanes: { App: ["UPDATE tasks …", "DEL counts:alice"], Redis: [], DB: ["query #1", "update"] } },
            { label: "Read after write: miss", html: "The key is gone, so the next read reloads fresh counts and caches them again.", lanes: { App: ["GET → miss", "SELECT …", "SET EX 60"], Redis: ["counts:alice (fresh)"], DB: ["query #1", "update", "query #2"] } },
            { label: "Redis is down", html: "Cache errors must not break the API: log it and fall back to the DB (slower, still correct). The cache is an optimisation, not the source of truth.", lanes: { App: ["GET → error → fall back", "SELECT …"], Redis: ["✗ unavailable"], DB: ["query #3"] } },
          ] },
        { type: "code", lang: "js", run: true, label: "Cache-aside simulator (runs in the browser)", code: `// Fake DB and cache, so you can watch hits, misses and invalidation.
let dbQueries = 0;
const db = { counts: { todo: 3, doing: 1, done: 5 } };
const cache = new Map(); // key -> { value, expires }
let now = 0;             // fake clock in seconds

async function getCounts(userId) {
  const key = "counts:" + userId;
  const entry = cache.get(key);
  if (entry && entry.expires > now) return { ...entry.value, from: "cache" };
  dbQueries++;
  const value = { ...db.counts };
  cache.set(key, { value, expires: now + 60 }); // TTL 60 s
  return { ...value, from: "db" };
}
async function markDone(userId) {
  db.counts.todo--; db.counts.done++;
  cache.delete("counts:" + userId); // invalidate after the write
}

console.log(await getCounts("alice"));
console.log(await getCounts("alice"));
await markDone("alice");
console.log(await getCounts("alice"));
now = 61; // a minute passes
console.log(await getCounts("alice"));
console.log("DB queries:", dbQueries);`,
          output: `{ todo: 3, doing: 1, done: 5, from: 'db' }
{ todo: 3, doing: 1, done: 5, from: 'cache' }
{ todo: 2, doing: 1, done: 6, from: 'db' }
{ todo: 2, doing: 1, done: 6, from: 'db' }
DB queries: 3`,
          note: `Try deleting the <code>cache.delete</code> line: the third read returns stale counts from the cache. Browser consoles format objects a little differently from Node.` },
        { type: "code", lang: "node", label: "The same with Redis (reference, not run: needs a Redis server and the redis package)", code: `import { createClient } from "redis";
const redis = await createClient({ url: process.env.REDIS_URL }).connect();

export async function getCounts(user) {
  const key = \`counts:v1:\${user.id}\`;            // include the user and a version in every key
  try {
    const hit = await redis.get(key);
    if (hit) return JSON.parse(hit);
  } catch (err) { log.warn({ err }, "cache read failed"); } // cache down → fall back to DB

  const counts = await repo.countByStatus(user.id);
  const ttl = 60 + Math.floor(Math.random() * 10);  // jittered TTL: keys don't all expire together
  redis.set(key, JSON.stringify(counts), { EX: ttl }).catch(() => {});
  return counts;
}

export async function updateTask(user, id, patch) {
  const task = await repo.update(id, patch);        // 1. DB first
  await redis.del(\`counts:v1:\${user.id}\`).catch(() => {}); // 2. then invalidate
  return task;
}`,
          note: `TaskFlow's project code stays cache-free for now: SQLite on one machine answers the counts query in well under a millisecond, and a cache you don't need is just another thing to keep correct. Add one when measurements say so.` },
        { type: "text", html: `<p><b>The hard parts (interview follow-ups):</b></p>
          <ul>
            <li><b>Stale data:</b> TTL bounds how stale it can get; invalidation on write makes it fresh sooner. Choose TTL by how stale the business can accept (counts: a minute is fine; a bank balance: no cache).</li>
            <li><b>Cache stampede</b> (thundering herd): a hot key expires and 1000 concurrent requests all miss and all hit the DB. Fixes: <b>request coalescing</b> (only one request rebuilds, the others await the same promise), a short lock in Redis (<code>SET lock NX EX 5</code>), jittered TTLs, or refreshing popular keys before they expire.</li>
            <li><b>Keys:</b> include everything the result depends on (user id, filters, a version). Forgetting the user id is a data leak.</li>
            <li><b>What not to cache:</b> data that must be exact right now, rarely re-read data, and anything per-request that's cheap anyway.</li>
          </ul>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Writing to the DB and forgetting to invalidate the cache, so users see old data until the TTL ends.",
          "Cache keys without the user/tenant id: one user sees another's data.",
          "Letting a Redis outage take the API down instead of falling back to the DB.",
          "No TTL at all, or the same TTL on millions of keys (they all expire together → stampede).",
          "Adding a cache before measuring. Often an index (chapter 8) fixes the slow query for free.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Explain cache-aside. How do you keep the cache consistent with the database?",
          short: `<p>On read the app checks the cache first; on a miss it reads the database, stores the result with a TTL and returns it. On write it updates the database first, then deletes the cache key, so the next read loads fresh data. The TTL is a safety net that bounds staleness if an invalidation is missed. It's eventually consistent, not perfect: there's a small race where a slow reader can put an old value back after the delete, which the TTL limits. If data has to be exact, I don't cache it or I read it from the database.</p>`,
          wrong: `<p>"Update the cache and the DB on every write so they're always in sync." Two writes can still interleave and leave them different, and you cache data that may never be read.</p>`,
          followup: `<p>What's a cache stampede and how do you prevent it? A hot key expires and many requests rebuild it at once. Coalesce requests per key, use a short lock, jitter TTLs, or refresh ahead of expiry.</p>` },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "Would you use an in-process cache or Redis?",
          short: `<p>In-process (a bounded LRU) is fastest and has no network hop, so it's good for small, rarely changing data like config or feature flags, as long as a little staleness per instance is fine. But each instance has its own copy, invalidation only reaches one instance, and it's lost on restart. Redis is shared by all instances, survives app restarts and has TTLs and atomic operations, so I use it for user data, rate limits, sessions and idempotency keys once there's more than one instance. It costs a network hop and is one more system to run and monitor.</p>` },
        { type: "exercise", kind: "guided", title: "Stop the stampede with request coalescing", html: `<p>In the simulator, make 5 concurrent calls with <code>await Promise.all([...Array(5)].map(() => getCounts("bob")))</code>. Count DB queries: 5. Add a <code>Map</code> of in-flight promises so concurrent misses for the same key share one DB query.</p>`,
          solution: `const inflight = new Map(); // key -> Promise
async function getCountsCoalesced(userId) {
  const key = "counts:" + userId;
  const entry = cache.get(key);
  if (entry && entry.expires > now) return entry.value;
  if (!inflight.has(key)) {
    inflight.set(key, (async () => {
      try {
        dbQueries++;
        const value = { ...db.counts };
        cache.set(key, { value, expires: now + 60 });
        return value;
      } finally { inflight.delete(key); }   // clean up even if the DB call fails
    })());
  }
  return inflight.get(key);
}
// 5 concurrent calls → DB queries: 1`,
          output: `DB queries: 1` },
        { type: "exercise", kind: "independent", title: "Design the cache for GET /v1/tasks", html: `<p>Priya asks you to cache the task list. Decide: the key (remember filters, cursor, limit and user), the TTL, which writes must invalidate which keys, and whether it's worth it at all. Hint: listing keys by pattern to delete them is slow in Redis.</p>`,
          solution: `Key: tasks:v1:{userId}:{status|all}:{cursor|first}:{limit}. Many keys per user, so invalidating "all list pages of user X" by pattern is costly. Common trick: a per-user version number. Store tasksver:{userId}, include it in the key (tasks:v1:{userId}:{ver}:...), and on any create/update/delete INCR the version: old keys are simply never read again and expire by TTL (e.g. 30 s). Is it worth it? Probably not yet: the list query is indexed (status, id) and cheap on SQLite/Postgres. Cache when metrics show the DB is the bottleneck, and start with the hot, expensive queries (dashboard counts).` },
        { type: "quiz", questions: [
          { q: "In cache-aside, what do you do to the cache after updating the DB?", options: ["Nothing", "Delete the key", "Flush the whole cache", "Set a longer TTL"], answer: 1, explain: "Delete (invalidate) it; the next read reloads fresh data." },
          { q: "A cache stampede is…", options: ["Redis running out of memory", "Many requests rebuilding the same expired key at once", "Two caches disagreeing", "A cache with no TTL"], answer: 1, explain: "Fix with coalescing, locks, jittered TTLs or refresh-ahead." },
          { q: "Redis goes down. A well-built cache-aside service should…", options: ["Return 500s", "Fall back to the database and log", "Wait for Redis", "Serve empty data"], answer: 1, explain: "The cache is an optimisation; the DB is the source of truth." },
          { q: "Why include the user id in the cache key for per-user data?", options: ["Faster lookups", "Otherwise one user can get another user's cached data", "Redis requires it", "To make TTLs work"], answer: 1, explain: "Missing key parts is both a correctness and a security bug." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Cache-aside: read → miss → DB → set with TTL; write → DB → delete key.",
          "TTL bounds staleness; invalidation on write makes data fresh sooner.",
          "Redis = shared cache across instances; in-process LRU = fast but per instance.",
          "Guard against stampedes (coalescing, locks, jittered TTL) and Redis outages (fallback).",
          "Measure first; an index often beats a cache.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Implement cache-aside with invalidation.",
          "Choose a key and TTL and justify them.",
          "Explain and prevent a cache stampede.",
          "Argue in-process cache vs Redis.",
        ] },
        { type: "refs", links: [
          { title: "Redis docs: SET (EX, NX options)", url: "https://redis.io/docs/latest/commands/set/" },
          { title: "Redis docs: Client-side caching and invalidation", url: "https://redis.io/docs/latest/develop/reference/client-side-caching/" },
          { title: "MDN: HTTP caching", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "retries-idempotency-queues",
      title: "Retries, backoff + jitter, idempotency and queues",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "The mobile app sends <code>POST /v1/tasks</code>. The server creates the task, but the response is lost on bad Wi-Fi, so the app retries the same request. With no extra protection, what happens?",
          code: `client                      server
POST /v1/tasks {"title":"Pay rent"}  →  INSERT task 41, reply 201
         ✗ response lost
POST /v1/tasks {"title":"Pay rent"}  →  ???`,
          options: ["The server sees it's a duplicate and returns task 41", "A second task (42) is created", "The server returns 409 Conflict", "The second request fails"], answer: 1,
          explain: `<b>A second task.</b> POST isn't idempotent: the server has no way to know the second request is a retry of the first. The client can't tell either: from its side, "request lost" and "response lost" look the same. Fix: the client sends an <code>Idempotency-Key</code> header (a random UUID per logical action, reused on retries), and the server replays the stored response for a key it has already seen. That's what TaskFlow now does.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Networks fail, so clients retry. Retrying the wrong thing creates duplicates (double charges, duplicate tasks); retrying too fast turns a small outage into a big one. "How do you make retries safe?" is a classic senior question: the answer combines <b>idempotency</b>, <b>backoff with jitter</b> and knowing <b>what not to retry</b>.</p>` },
        { type: "text", html: `<p>An operation is <b>idempotent</b> if doing it twice has the same effect as doing it once (chapter 5: GET, PUT, DELETE are; POST and PATCH usually aren't). Safe retries need three things:</p>
          <ol>
            <li><b>Retry only what's safe and might succeed:</b> network errors, timeouts, 429, 502/503/504. Never retry 400/401/403/404/422: the same request will fail the same way. Retry non-idempotent calls only with an idempotency key.</li>
            <li><b>Exponential backoff:</b> wait longer after each failure (100 ms, 200 ms, 400 ms…) up to a cap, and give up after a few attempts.</li>
            <li><b>Jitter:</b> randomise the wait. Without it, 1000 clients that failed together all retry together, in synchronized waves that knock the server down again. <b>Full jitter</b> = wait a random time between 0 and the backoff value.</li>
          </ol>
          <p>If the server sends <code>Retry-After</code> (often with 429/503), respect it.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>React Query retries failed queries 3 times with exponential backoff by default, and you've probably disabled retries on mutations so a form doesn't submit twice. Same ideas. <b>Where it breaks:</b> on the backend you are often the client of other services (email, payments, webhooks), and your retries multiply: 3 retries in each of 3 layers is up to 27 calls to the bottom service.</p>` },
        { type: "code", lang: "js", run: true, label: "Retry storm simulator: 1000 clients, with and without jitter", code: `// 1000 clients failed at t=0 and all retry 4 times. How many hit the server in the same 10 ms window?
function busiestSlot(waitFor) {
  const slots = new Map();
  for (let c = 0; c < 1000; c++) {
    let t = 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      t += waitFor(attempt);
      const slot = Math.floor(t / 10);
      slots.set(slot, (slots.get(slot) || 0) + 1);
    }
  }
  return Math.max(...slots.values());
}
const base = 100, cap = 2000;
const backoff = (n) => Math.min(cap, base * 2 ** n);

console.log("fixed 100 ms:      ", busiestSlot(() => 100), "requests in the busiest 10 ms");
console.log("exponential:       ", busiestSlot(backoff));
console.log("exp + full jitter: ", busiestSlot((n) => Math.random() * backoff(n)), "(varies per run)");`,
          output: `fixed 100 ms:       1000 requests in the busiest 10 ms
exponential:        1000
exp + full jitter:  about 140–180 (varies per run)`,
          note: `Backoff alone spaces out each client's attempts, but all clients still retry at exactly the same moments. Jitter spreads them out. With larger delays and more attempts the effect grows: the server gets a trickle instead of waves.` },
        { type: "code", lang: "node", label: "project/api/src/lib/retry.js (new)", code: `// Retry with capped exponential backoff + full jitter (ch13). Only for idempotent work or calls with an idempotency key.
export async function retry(fn, { retries = 3, baseMs = 100, capMs = 2000, isRetryable = () => true, random = Math.random, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      await sleep(Math.floor(random() * Math.min(capMs, baseMs * 2 ** attempt))); // full jitter: 0..min(cap, base·2^n)
    }
  }
}`,
          note: `<code>random</code> and <code>sleep</code> are parameters so tests run instantly and deterministically (chapter 12's "make time a parameter").` },
        { type: "text", html: `<p><b>Server side: <code>Idempotency-Key</code>.</b> TaskFlow's new middleware stores, per user and key, the request body's fingerprint and the response. A repeat with the same key gets the stored response replayed (header <code>Idempotent-Replayed: true</code>). Same key with a different body → 422. Same key while the first is still running → 409. Server errors (5xx) aren't stored, so a real retry can run.</p>` },
        { type: "code", lang: "node", label: "project/api/src/middleware/idempotency.js (new)", code: `// Idempotency-Key for POST (ch13): a retried request with the same key gets the first response replayed, not a second task.
// ponytail: in-memory Map per process; with several instances move it to Redis/Postgres (SET key NX + TTL), same logic.
import { ConflictError, ValidationError } from "../errors.js";

export function idempotency({ ttlMs = 24 * 60 * 60_000, now = Date.now } = {}) {
  const store = new Map(); // \`\${userId}:\${key}\` → { fingerprint, state, status, body, location, expires }

  return function idempotencyMiddleware(req, res, next) {
    const key = req.get("Idempotency-Key");
    if (!key) return next(); // optional: clients that don't send one get normal behaviour
    if (key.length > 255) throw new ValidationError([{ field: "Idempotency-Key", message: "must be at most 255 characters" }]);

    const id = \`\${req.user?.id ?? "anon"}:\${key}\`; // scope per user: keys from different users never collide
    const fingerprint = JSON.stringify(req.body ?? null);
    for (const [k, v] of store) if (v.expires <= now()) store.delete(k); // ponytail: O(n) sweep per request, fine at this size

    const saved = store.get(id);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new ValidationError([{ field: "Idempotency-Key", message: "reused with a different request body" }]);
      if (saved.state === "in-flight") throw new ConflictError("A request with this Idempotency-Key is still being processed");
      if (saved.location) res.location(saved.location);
      return res.status(saved.status).set("Idempotent-Replayed", "true").json(saved.body);
    }

    store.set(id, { fingerprint, state: "in-flight", expires: now() + ttlMs });
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode < 500) store.set(id, { fingerprint, state: "done", status: res.statusCode, body, location: res.get("Location"), expires: now() + ttlMs });
      else store.delete(id); // server error: let the client retry for real
      return json(body);
    };
    next();
  };
}`,
          note: `Mounted only on <code>POST /v1/tasks</code>, after <code>requireAuth</code> so the key is scoped to <code>req.user</code>: <code>createTasksRouter(tasks, { createGuard: idempotency() })</code>.` },
        { type: "code", lang: "bash", label: "Run the tests (project/api)", code: `npm test`,
          output: `✔ retry: backs off with full jitter, then succeeds (…ms)
✔ retry: stops on non-retryable errors and after the last attempt (…ms)
✔ Idempotency-Key: a retried POST replays the first response, no duplicate task (…ms)
✔ owner comes from the user, never from the DTO (…ms)
…
ℹ tests 16
ℹ pass 16
ℹ fail 0`,
          note: `<code>test/resilience.test.js</code> posts the same body twice with <code>Idempotency-Key: k-1</code>: both 201, same <code>Location</code> and body, the second has <code>Idempotent-Replayed: true</code>, and the list has one task. Reusing the key with another title → 422.` },
        { type: "text", html: `<p><b>Queues for work that can happen later.</b> A <b>message queue</b> (RabbitMQ, SQS, Kafka, or BullMQ on Redis) lets the API save a job ("send welcome email", "build export") and return quickly; separate <b>worker</b> processes pick jobs up and run them with retries. Words to know:</p>
          <ul>
            <li><b>At-least-once delivery:</b> most queues may deliver a job more than once (a worker crashed after doing the work but before acknowledging it). So <b>job handlers must be idempotent</b> too, for example "send email unless <code>emails_sent</code> already has this job id".</li>
            <li><b>Dead-letter queue (DLQ):</b> after N failed attempts the job moves to a separate queue instead of retrying forever. Someone gets alerted, fixes the cause, and replays it.</li>
            <li><b>Outbox pattern:</b> to avoid "saved the task but the job was never queued", write the job into an <code>outbox</code> table in the same DB transaction, and a relay process publishes it.</li>
          </ul>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Retrying POSTs (payments, creates) without an idempotency key → duplicates.",
          "Retrying 4xx errors, which will never succeed.",
          "Immediate or fixed-interval retries with no jitter → synchronized retry storms.",
          "Retries in every layer (client, API, SDK) multiplying the load on a struggling service.",
          "Assuming a queue delivers exactly once and writing non-idempotent job handlers.",
          "No DLQ: one poison message retries forever and blocks or floods the queue.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "How do you make a payment or create endpoint safe to retry?",
          short: `<p>The client generates an idempotency key per logical action and sends it with every retry of that action. The server stores the key, scoped to the user, with a fingerprint of the request and the final response. A repeat gets the stored response; the same key with a different body is rejected; a repeat while the first is still in progress gets a 409 or waits. The store needs an atomic "insert if absent", like a unique constraint in Postgres or <code>SET NX</code> in Redis, so two concurrent retries can't both run, and a TTL, often 24 hours. On the client side I retry only network errors, timeouts, 429 and 5xx, with capped exponential backoff and jitter, and respect <code>Retry-After</code>.</p>`,
          wrong: `<p>"Check if a task with the same title already exists." Two legitimate tasks can have the same title, and two concurrent requests both pass the check.</p>`,
          followup: `<p>Why is jitter needed if you already back off exponentially? Clients that failed at the same moment would retry at the same moments; jitter spreads them out.</p>` },
        { type: "bughunt", html: `<p>This webhook sender caused a 20-minute outage at the receiving service after a 10-second blip. Find three problems.</p>`,
          code: `async function sendWebhook(url, event) {
  for (let i = 0; i < 10; i++) {
    try {
      const res = await fetch(url, { method: "POST", body: JSON.stringify(event) });
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
}`,
          hint: "Look at the wait, what gets retried, and what the receiver can do with duplicates.",
          answer: `<p>(1) Fixed 1 s delay, no backoff, no jitter: every sender retries in lockstep, hammering the receiver as it tries to recover. (2) It retries every non-OK response, including 400/401/404 that can't succeed, and ignores <code>Retry-After</code> on 429/503. (3) No idempotency: the receiver can't tell retries from new events. Send a stable event id (e.g. <code>Idempotency-Key</code> or an <code>id</code> in the body) so it can de-duplicate. Also: no timeout on <code>fetch</code> (lesson 5), and after giving up the event is silently lost: put it in a DLQ.</p>` },
        { type: "exercise", kind: "guided", title: "Use retry() for the webhook", html: `<p>Rewrite <code>sendWebhook</code> using <code>retry()</code> from <code>src/lib/retry.js</code>: retry only network errors, 429 and 5xx; send the event id as <code>Idempotency-Key</code>; give each attempt a 2 s timeout.</p>`,
          solution: `import { retry } from "./lib/retry.js";

export function sendWebhook(url, event) {
  return retry(async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": event.id },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw Object.assign(new Error(\`webhook \${res.status}\`), { status: res.status });
  }, {
    retries: 5, baseMs: 200, capMs: 10_000,
    isRetryable: (err) => err.status === undefined || err.status === 429 || err.status >= 500, // undefined = network error/timeout
  });
}` },
        { type: "exercise", kind: "independent", title: "Make it multi-instance safe", html: `<p>TaskFlow's idempotency store is a per-process <code>Map</code>. With 4 instances behind a load balancer, a retry can land on another instance. Design the Postgres version: table, the atomic "claim the key" step, and what happens if the instance crashes mid-request.</p>`,
          solution: `CREATE TABLE idempotency_keys (
  user_id bigint NOT NULL, key text NOT NULL,
  fingerprint text NOT NULL, status int, body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key));

Claim: INSERT ... ON CONFLICT DO NOTHING RETURNING user_id. One row returned = you own it, run the handler. No row = someone else has it: SELECT it; if status is set, replay; if null (in flight), return 409 (client retries later).
Finish: UPDATE ... SET status, body. Better still, do the task INSERT and this UPDATE in the same transaction, so "task created" and "response stored" can't disagree.
Crash mid-request: the row stays in flight forever. Store a locked_until timestamp and let a later request take over a claim older than, say, 1 minute. Delete rows older than 24 h with a scheduled job.` },
        { type: "quiz", questions: [
          { q: "Which response should a client retry?", options: ["400 Bad Request", "404 Not Found", "503 Service Unavailable", "422 Unprocessable Content"], answer: 2, explain: "Retry transient failures: network errors, timeouts, 429, 502/503/504." },
          { q: "What does jitter prevent?", options: ["Duplicate requests", "Many clients retrying at the same moments", "Timeouts", "Memory leaks"], answer: 1, explain: "Randomised waits spread retries out instead of synchronized waves." },
          { q: "Most queues deliver at-least-once. So job handlers must be…", options: ["Fast", "Idempotent", "Synchronous", "Stateless"], answer: 1, explain: "A job may run twice; running it twice must be harmless." },
          { q: "What is a dead-letter queue for?", options: ["Deleted messages", "Messages that failed too many times, kept for inspection and replay", "High-priority messages", "Encrypted messages"], answer: 1, explain: "Stops poison messages from retrying forever, without losing them." },
          { q: "A retried POST with the same Idempotency-Key and the same body should…", options: ["Create another resource", "Return 409 always", "Return the original response", "Return 404"], answer: 2, explain: "Replaying the stored response is the point. (409 only while the first is still in progress.)" },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Retry only transient failures, with capped exponential backoff + jitter, and respect <code>Retry-After</code>.",
          "Non-idempotent operations need an idempotency key to be retried safely.",
          "The idempotency store needs an atomic claim and a TTL; with many instances it lives in Redis/Postgres.",
          "Queues are at-least-once: idempotent handlers, max attempts, DLQ.",
          "Don't stack retries in every layer.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Write a retry helper with backoff, jitter and a retryable check.",
          "Explain and implement Idempotency-Key on the server.",
          "Say which status codes to retry.",
          "Explain at-least-once delivery, DLQ and the outbox pattern.",
        ] },
        { type: "refs", links: [
          { title: "IETF draft: The Idempotency-Key HTTP header field", url: "https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/" },
          { title: "MDN: Retry-After", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After" },
          { title: "MDN: Idempotent (glossary)", url: "https://developer.mozilla.org/en-US/docs/Glossary/Idempotent" },
          { title: "AWS Builders' Library: Timeouts, retries and backoff with jitter", url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "timeouts-breakers-scaling",
      title: "Timeouts, circuit breakers and horizontal scaling",
      priority: "Should know",
      crash: false,
      minutes: 17,
      blocks: [
        { type: "predict", question: "The email provider hangs (it accepts connections but never answers). Every task creation awaits <code>sendEmail()</code>. What happens to TaskFlow under normal traffic?",
          code: `async function create(user, dto) {
  const task = await repo.create({ ...dto, ownerId: user.id });
  await sendEmail(user.email, \`Task created: \${task.title}\`); // fetch() with no timeout
  return task;
}`,
          options: ["Nothing: Node is async, so hanging calls cost nothing", "Requests pile up waiting; sockets, memory and DB/HTTP pool slots run out; the API slows and fails", "Node automatically times out fetch after 5 s", "Only email is affected"], answer: 1,
          explain: `<b>They pile up.</b> Waiting doesn't block the event loop, but each hanging request holds a socket, memory, maybe a DB pool connection, and the client's patience. Thousands of them exhaust these limits, and your users see failures for a feature (email) that isn't even essential. A dependency failing slowly is worse than one failing fast. Fix: a timeout on every outbound call, and don't make task creation depend on email at all (queue it).` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"What happens when a downstream service is slow?" tests whether you design for failure. Senior answers mention timeouts, circuit breakers, bulkheads, fallbacks and moving non-essential work off the request path. Then "how would you scale this to 4 instances?" checks whether you know which in-memory state breaks.</p>` },
        { type: "text", html: `<p><b>Timeouts:</b> every network call needs an upper bound. Node's <code>fetch</code> has no short default timeout for a slow response, so pass <code>signal: AbortSignal.timeout(ms)</code>. DB drivers have query/statement timeouts; HTTP servers have <code>server.requestTimeout</code> and <code>headersTimeout</code> for slow clients. Set the outbound timeout shorter than your own clients' timeout, or they give up before you do.</p>
          <p><b>Circuit breaker:</b> if a dependency keeps failing, stop calling it for a while and fail fast (or use a fallback). Three states:</p>
          <ul>
            <li><b>Closed:</b> normal, calls go through, failures are counted.</li>
            <li><b>Open:</b> too many failures → calls fail immediately without touching the dependency, for a cool-down period.</li>
            <li><b>Half-open:</b> after the cool-down, let one trial call through. Success → closed. Failure → open again.</li>
          </ul>
          <p>It protects you (no piled-up waiting) and the dependency (no hammering while it recovers). Libraries like <code>opossum</code> implement it; the core is 20 lines. A <b>bulkhead</b> limits concurrency per dependency (e.g. max 10 in-flight email calls), so one slow dependency can't use up everything.</p>` },
        { type: "callout", kind: "analogy", title: "Analogy", html: `<p>A circuit breaker is like the fuse box in your house: when a circuit keeps shorting, it trips so the whole house doesn't burn, and you reset it later. In frontend terms: showing a cached "last known" value with a "service unavailable" banner, instead of a spinner forever, is a fallback. <b>Where it breaks:</b> a household fuse needs a human to reset; a software breaker tests recovery by itself (half-open), and it's per process, so each instance trips on its own.</p>` },
        { type: "code", lang: "node", label: "timeout.mjs: AbortSignal.timeout on fetch", code: `import { createServer } from "node:http";

// A slow dependency: answers after 2 s.
const slow = createServer((req, res) => setTimeout(() => res.end("late"), 2000)).listen(0);
await new Promise((r) => slow.once("listening", r));
const url = \`http://localhost:\${slow.address().port}/\`;

const started = Date.now();
try {
  await fetch(url, { signal: AbortSignal.timeout(500) });
} catch (err) {
  console.log(\`\${err.name} after ~\${Math.round((Date.now() - started) / 100) * 100} ms: \${err.message}\`);
}
slow.closeAllConnections();
slow.close();`,
          output: `TimeoutError after ~500 ms: The operation was aborted due to timeout`,
          note: `<code>err.name === "TimeoutError"</code> lets you tell a timeout apart from a manual abort (<code>AbortError</code>) and treat it as retryable.` },
        { type: "code", lang: "js", run: true, label: "Circuit breaker in 25 lines (runs in the browser)", code: `function circuitBreaker(fn, { failureThreshold = 3, coolDownMs = 1000, now = Date.now } = {}) {
  let state = "closed", failures = 0, openedAt = 0;
  return async (...args) => {
    if (state === "open") {
      if (now() - openedAt < coolDownMs) throw new Error("circuit open: failing fast");
      state = "half-open"; // cool-down over: let one trial call through
    }
    try {
      const result = await fn(...args);
      state = "closed"; failures = 0;
      return result;
    } catch (err) {
      failures++;
      if (state === "half-open" || failures >= failureThreshold) { state = "open"; openedAt = now(); }
      throw err;
    }
  };
}

let t = 0, providerUp = false, providerCalls = 0;
const sendEmail = circuitBreaker(async () => { providerCalls++; if (!providerUp) throw new Error("provider 503"); return "sent"; }, { now: () => t });

for (let i = 1; i <= 5; i++) {
  try { await sendEmail(); } catch (e) { console.log(\`call \${i}: \${e.message}\`); }
}
t = 1500; providerUp = true; // cool-down passed, provider recovered
console.log("call 6:", await sendEmail());
console.log("provider was called", providerCalls, "times for 6 calls");`,
          output: `call 1: provider 503
call 2: provider 503
call 3: provider 503
call 4: circuit open: failing fast
call 5: circuit open: failing fast
call 6: sent
provider was called 4 times for 6 calls`,
          note: `Calls 4–5 never touched the provider. Call 6 was the half-open trial; it succeeded, so the circuit closed. A production breaker also counts timeouts as failures and usually uses a failure <i>rate</i> over a time window.` },
        { type: "stepper", title: "Circuit breaker states", note: "Follow the email provider outage.",
          steps: [
            { label: "Closed", html: "Normal traffic. Calls go through; the breaker counts failures.", lanes: { Breaker: ["CLOSED"], Calls: ["→ provider ✓", "→ provider ✓"] } },
            { label: "Failures pile up", html: "Provider starts returning 503s / timing out. Failures reach the threshold.", lanes: { Breaker: ["CLOSED (3 failures)"], Calls: ["→ provider ✗", "→ provider ✗", "→ provider ✗"] } },
            { label: "Open", html: "Breaker trips. Calls fail in microseconds without a network call. TaskFlow queues the email for later instead of waiting.", lanes: { Breaker: ["OPEN"], Calls: ["✗ fast fail → queue", "✗ fast fail → queue"] } },
            { label: "Half-open", html: "Cool-down over. One trial call is allowed through.", lanes: { Breaker: ["HALF-OPEN"], Calls: ["→ provider (trial)"] } },
            { label: "Closed again", html: "Trial succeeded. Normal traffic resumes. (If it had failed: back to OPEN for another cool-down.)", lanes: { Breaker: ["CLOSED"], Calls: ["→ provider ✓"] } },
          ] },
        { type: "text", html: `<p><b>Horizontal scaling</b> means running more copies (instances) of the app behind a <b>load balancer</b>, instead of a bigger machine (vertical scaling). In Node it's also how you use more CPU cores: one process per core with the <code>node:cluster</code> module (workers share one port), or, more commonly today, one process per container and let Kubernetes/ECS run several. For this to work the app must be <b>stateless</b>: any instance can handle any request. Audit TaskFlow:</p>` },
        { type: "table", head: ["State in TaskFlow", "Per process today", "With 4 instances", "Fix"],
          rows: [
            ["SQLite file (<code>taskflow.db</code>)", "Local file", "Each instance has its own data", "Shared DB: Postgres (chapter 8)"],
            ["Rate limiter <code>Map</code> (ch11)", "Counts per IP", "Limit is effectively ×4, depends on routing", "Redis counter (<code>INCR</code> + <code>EXPIRE</code>) or limit at the gateway"],
            ["Idempotency <code>Map</code> (this chapter)", "Keys per process", "A retry on another instance creates a duplicate", "Postgres table or Redis <code>SET NX</code>"],
            ["JWT auth (ch10)", "Stateless, any instance can verify", "Works (same <code>JWT_SECRET</code> everywhere)", "Nothing"],
            ["In-process caches", "Per process", "Invalidation only reaches one instance", "Redis, or short TTLs"],
            ["Uploaded files on disk", "Local disk", "Only on one instance", "Object storage (S3-compatible)"],
          ] },
        { type: "code", lang: "node", label: "cluster.mjs: two worker processes share one port", code: `import cluster from "node:cluster";
import { createServer } from "node:http";

if (cluster.isPrimary) {
  console.log(\`primary \${process.pid} forking 2 workers\`);
  for (let i = 0; i < 2; i++) cluster.fork();
  let seen = 0;
  cluster.on("message", (w, msg) => {
    console.log(msg);
    if (++seen === 2) setTimeout(() => { for (const w of Object.values(cluster.workers)) w.kill(); }, 100);
  });
} else {
  createServer((req, res) => res.end(\`hello from \${process.pid}\`)).listen(3013, () => {
    process.send(\`worker \${cluster.worker.id} listening on 3013 (shared port)\`);
  });
}`,
          output: `primary 15228 forking 2 workers
worker 1 listening on 3013 (shared port)
worker 2 listening on 3013 (shared port)`,
          note: `Each worker is a separate process with its own memory and event loop: a <code>Map</code> in worker 1 is invisible to worker 2, exactly the problem in the table above. In containers you usually skip cluster and run one process per container.` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "No timeout on outbound HTTP or DB calls; one slow dependency exhausts the whole service.",
          "Putting non-essential work (email, analytics) on the request path instead of a queue.",
          "Scaling out with in-memory sessions, rate limits, idempotency keys or local files, and getting inconsistent behaviour.",
          "Thinking more instances fix event-loop blocking: each instance still blocks for its own users.",
          "Outbound timeouts longer than the client's timeout: you keep working on requests nobody waits for.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "A third-party API you depend on becomes slow. How do you keep your service healthy?",
          short: `<p>First, a timeout on every call to it, shorter than my own clients' timeout, so requests can't pile up. Retries only for transient errors, with backoff and jitter and a small budget. A circuit breaker so that when it keeps failing I fail fast instead of waiting, and it gets room to recover. A concurrency limit, a bulkhead, so it can't take all my sockets or workers. Then the design question: does this call need to be on the request path? If not, I put it on a queue and process it asynchronously. If it does, I serve a fallback like a cached value or a degraded response. And I alert on its latency and error rate.</p>`,
          wrong: `<p>"Node is non-blocking, so slow calls don't matter." They don't block the loop, but they hold sockets, memory and pool slots, and users wait.</p>` },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How do you scale a Node.js API across CPU cores and machines? What must change in the code?",
          short: `<p>Run several processes: <code>node:cluster</code> or PM2 on one machine, or more usually one process per container with the orchestrator running several replicas behind a load balancer. The code must be stateless: no in-memory sessions, rate limits, caches that need invalidating, idempotency keys or local file uploads. Those go to Redis, the database or object storage. Auth with signed tokens or shared session storage works on any instance. Then the database often becomes the bottleneck, so connection-pool sizing (instances × pool size must fit the DB's max connections), read replicas and caching come next.</p>`,
          followup: `<p>Why not just use worker threads? Worker threads are for CPU-heavy tasks inside one process; they don't give you isolation, zero-downtime deploys or more machines.</p>` },
        { type: "exercise", kind: "guided", title: "Add a timeout to the breaker", html: `<p>Combine the two: wrap the provider call in <code>circuitBreaker</code>, and inside it use <code>fetch</code> with <code>AbortSignal.timeout(1000)</code>, so a hanging provider counts as a failure and trips the breaker.</p>`,
          solution: `const sendEmail = circuitBreaker(async (to, subject) => {
  const res = await fetch(EMAIL_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to, subject }),
    signal: AbortSignal.timeout(1000), // TimeoutError → thrown → counted as a failure
  });
  if (!res.ok) throw new Error(\`email \${res.status}\`);
}, { failureThreshold: 5, coolDownMs: 30_000 });` },
        { type: "exercise", kind: "independent", title: "Write the TF-113 scale-out note", html: `<p>Priya's last question: "Ops wants 4 instances. What breaks?" Write a 6-line note for her using the table above, ordered by risk, with the fix for each. Then add one line on connection pools: Postgres <code>max_connections</code> is 100 and each instance has a pool of 20. Is that OK?</p>`,
          solution: `1. SQLite file: each instance gets separate data → move to Postgres first (blocker).
2. Idempotency keys in memory: retries can duplicate tasks → Postgres table with unique (user_id, key).
3. Rate limiter in memory: per-instance limits, weaker brute-force protection → Redis INCR/EXPIRE or gateway limit.
4. In-process caches (none yet): would serve stale data after writes → Redis if/when added.
5. Uploads (ch11 lab): local disk → object storage.
6. JWT: fine, same JWT_SECRET from the secret store on every instance.
Pools: 4 × 20 = 80 of 100 connections, OK, but a rolling deploy briefly runs 8 instances = 160 → too many. Use pool 10, or a pooler (PgBouncer).` },
        { type: "quiz", questions: [
          { q: "Why does a slow dependency hurt even though Node is non-blocking?", options: ["It blocks the event loop", "Waiting requests hold sockets, memory and pool slots until limits run out", "It doesn't hurt", "Node retries automatically"], answer: 1, explain: "Waiting is cheap per request, not free. Without a timeout it piles up." },
          { q: "In which circuit-breaker state do calls fail immediately?", options: ["Closed", "Open", "Half-open", "All of them"], answer: 1, explain: "Open = fail fast during the cool-down. Half-open = one trial call." },
          { q: "How do you put a 2 s timeout on <code>fetch</code> in Node?", options: ["<code>fetch(url, { timeout: 2000 })</code>", "<code>fetch(url, { signal: AbortSignal.timeout(2000) })</code>", "<code>setTimeout(fetch, 2000)</code>", "It isn't possible"], answer: 1, explain: "fetch has no <code>timeout</code> option; it accepts an AbortSignal." },
          { q: "Which TaskFlow state still works unchanged with 4 instances?", options: ["Rate limiter Map", "Idempotency Map", "JWT verification", "SQLite file"], answer: 2, explain: "Signed tokens are verified with the shared secret; no server-side state." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Every outbound call needs a timeout; slow failures are worse than fast ones.",
          "Circuit breaker: closed → open (fail fast) → half-open (trial) → closed.",
          "Move non-essential work off the request path (queue) and use fallbacks.",
          "Horizontal scaling needs stateless instances: shared DB, Redis for shared counters/keys, object storage.",
          "More instances don't fix a blocked event loop or a slow database.",
        ] },
        { type: "list", style: "checklist", title: "I can…", items: [
          "Add a timeout to fetch and recognise a TimeoutError.",
          "Implement and explain a circuit breaker.",
          "List what breaks when an app goes from 1 to N instances.",
          "Size connection pools across instances.",
        ] },
        { type: "refs", links: [
          { title: "MDN: AbortSignal.timeout()", url: "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static" },
          { title: "Node.js: Cluster", url: "https://nodejs.org/api/cluster.html" },
          { title: "Node.js: server.requestTimeout", url: "https://nodejs.org/api/http.html#serverrequesttimeout" },
          { title: "PostgreSQL: max_connections", url: "https://www.postgresql.org/docs/current/runtime-config-connection.html" },
        ] },
      ],
    },
  ],

  flashcards: [
    { q: "Does <code>async</code>/<code>await</code> make CPU-heavy code non-blocking?", a: "<p>No. Synchronous JS still runs on the main thread. Use worker threads, chunking or a background job.</p>" },
    { q: "What is event-loop delay and how do you measure it?", a: "<p>How late callbacks/timers run vs when they were due. <code>perf_hooks.monitorEventLoopDelay()</code> histogram (ns).</p>" },
    { q: "How do you find a CPU hot spot in Node?", a: "<p><code>node --cpu-prof</code> or the inspector's profiler; read the flame chart for the widest frames.</p>" },
    { q: "Four common causes of memory leaks in Node?", a: "<p>Unbounded caches/maps, listeners never removed, intervals never cleared, closures held by long-lived objects.</p>" },
    { q: "How do you find what's leaking?", a: "<p>Compare two heap snapshots (before/after load) and follow the retainer path of objects that grew.</p>" },
    { q: "Cache-aside in two lines?", a: "<p>Read: cache → miss → DB → set with TTL. Write: DB → delete the key.</p>" },
    { q: "What is a cache stampede and two fixes?", a: "<p>Many requests rebuild an expired hot key at once. Request coalescing, locks (<code>SET NX</code>), jittered TTLs, refresh-ahead.</p>" },
    { q: "Which errors should a client retry?", a: "<p>Network errors, timeouts, 429, 502/503/504. Not other 4xx.</p>" },
    { q: "Why add jitter to backoff?", a: "<p>So clients that failed together don't retry together in synchronized waves.</p>" },
    { q: "How does an Idempotency-Key make POST retry-safe?", a: "<p>Server stores key (per user) + request fingerprint + response; a repeat replays the stored response instead of running again.</p>" },
    { q: "At-least-once delivery means…?", a: "<p>A queued job may run more than once, so handlers must be idempotent. Failed-too-often jobs go to a DLQ.</p>" },
    { q: "Circuit breaker states?", a: "<p>Closed (normal) → Open (fail fast during cool-down) → Half-open (one trial) → Closed or Open.</p>" },
    { q: "Timeout on fetch in Node?", a: "<p><code>fetch(url, { signal: AbortSignal.timeout(ms) })</code> → throws <code>TimeoutError</code>.</p>" },
    { q: "What must change to run N instances?", a: "<p>Make them stateless: shared DB, Redis for rate limits/idempotency/cache, object storage for files; size DB pools across instances.</p>" },
  ],

  boss: [
    { level: "Beginner", priority: "Must know", q: "What blocks the event loop? Give three examples from an API.",
      short: `<p>Anything that runs a long time synchronously on the main thread: a big loop building a CSV or sorting a huge array, <code>JSON.parse</code> or <code>stringify</code> on a very large payload, sync APIs like <code>readFileSync</code> or <code>scryptSync</code> inside a request, and a catastrophic regex on user input. While it runs, no other request on that process is handled, not even health checks.</p>` },
    { level: "Beginner", priority: "Must know", q: "What is caching, and what's a TTL?",
      short: `<p>Caching keeps the result of slow work, like a query or an API call, so later requests reuse it instead of redoing it. The TTL, time to live, is how long a cached value is kept before it expires and has to be reloaded. It sets the maximum staleness you accept. You also delete the entry when the underlying data changes.</p>` },
    { level: "Intermediate", priority: "Must know", q: "How do you retry a failed HTTP call correctly?",
      short: `<p>Retry only transient failures: network errors, timeouts, 429 and 5xx, never other 4xx. Use capped exponential backoff with jitter and a small number of attempts, and respect <code>Retry-After</code>. Only retry idempotent calls, or send an idempotency key so the server can de-duplicate. Give each attempt a timeout, and don't stack retries in every layer.</p>`,
      wrong: `<p>"Retry 3 times with a 1-second delay." No jitter means synchronized retry storms, and retrying a POST without a key creates duplicates.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Your Node service's memory keeps growing. What do you do?",
      short: `<p>Check the trend first: is the heap floor rising after GC over hours, or is it just load? Then reproduce with steady traffic, take heap snapshots before and after, compare them, and follow the retainers of the object types that grew. Typical causes are unbounded maps or caches, listeners added per request, intervals never cleared, and closures kept by long-lived objects. Fix it by bounding or cleaning up, and confirm with the same metric. Restarts and a bigger heap only hide it.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Explain cache-aside and its main pitfalls.",
      short: `<p>Read from the cache; on a miss, read the database and store the result with a TTL. On a write, update the database and then delete the key. The pitfalls: stale data if you forget to invalidate, keys that are missing the user or tenant (a data leak), a stampede when a hot key expires (coalesce requests or use a lock), and treating the cache as required, when the API should fall back to the database if Redis is down.</p>` },
    { level: "Senior", priority: "Must know", q: "Design idempotent task creation for a mobile client on a flaky network, across 4 API instances.",
      short: `<p>The client creates a UUID per "create task" action and sends it as <code>Idempotency-Key</code> on every retry. The server keeps a table keyed by user and key, with a request fingerprint, a status and the stored response. It claims the key atomically with an insert that does nothing on conflict. The winner creates the task and stores the response in the same transaction. Repeats replay the response, a different body with the same key gets 422, and an in-flight claim gets 409 so the client retries later. Stale claims expire, and a cleanup job deletes keys older than 24 hours. Because it's in the shared database, any instance gives the same answer.</p>`,
      wrong: `<p>"Keep the keys in a Map in the API process." Works with one instance; with four, a retry on another instance creates a duplicate.</p>` },
    { level: "Senior", priority: "Should know", q: "A downstream service is degraded. Walk me through how your API protects itself and its users.",
      short: `<p>Timeouts on every call, so nothing waits forever. Limited retries with backoff and jitter, only for transient errors. A circuit breaker that opens after repeated failures, so we fail fast and give the service time to recover, with half-open trial calls. A bulkhead, a concurrency limit per dependency. If the call isn't essential I move it to a queue with a DLQ; if it is, I degrade gracefully with cached data or a clear 503 with <code>Retry-After</code>. Plus dashboards and alerts on the dependency's latency, errors and breaker state.</p>` },
  ],
});
