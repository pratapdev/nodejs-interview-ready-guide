// Chapter 08 — SQL Databases & Persistence
COURSE.register({
  id: "ch08",
  title: "SQL Databases & Persistence",
  priority: "Must know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-108</p>
    <p>Every deploy wipes all tasks, because they live in a <code>Map</code>. Move TaskFlow to a real database: SQLite for now (built into Node, zero install), with SQL we could port to PostgreSQL later. Requirements: schema changes go through <b>migrations</b>, never hand edits; every query is <b>parameterized</b> (security review is next sprint); <code>GET /v1/tasks?status=…</code> must stay fast at 200k tasks; completing a task and writing its activity entry must succeed or fail <b>together</b>. Also, the "who's on each task" screen fires one query per task. Arjun calls it N+1. Please fix that too.</p>`,
  intro: `<p>This is the chapter where TaskFlow stops forgetting. Five lessons: SQL basics from Node (database vs driver vs ORM, keys, joins), indexes and <code>EXPLAIN</code>, transactions and isolation, safe and efficient queries (parameters, pools, N+1), and migrations plus the SQLite repository that plugs into the seam from Chapter 7. Examples use Node's built-in <code>node:sqlite</code> (ran on Node 22.23.4, SQLite 3.53.4); notes say where PostgreSQL differs, because most interview questions assume Postgres or MySQL.</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "sql-basics",
      title: "From Map to SQL: driver vs ORM, keys and joins",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "TaskFlow has 4 tasks; <i>Triage</i> has no assignee (<code>assignee_id</code> is NULL). How many rows does this return?",
          code: `SELECT t.title, u.name
FROM tasks t
JOIN users u ON u.id = t.assignee_id;`,
          options: ["4: every task, Triage with name NULL", "3: Triage disappears", "4 × 3 = 12", "An error, because of the NULL"], answer: 1,
          explain: `Plain <code>JOIN</code> is an <b>INNER JOIN</b>: it keeps only rows that have a match on both sides. <code>NULL = 1</code> is never true, so the unassigned task drops out. To keep every task use <code>LEFT JOIN</code>, which fills the missing side with NULL. This exact surprise is behind many "where did my rows go?" bugs.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Almost every backend interview has a database part: "SQL or NoSQL?", "what's an index?", "explain a JOIN", "ORM or raw SQL?". As a frontend developer you've consumed APIs that hide the database; now you own it. Data outlives code: a bad schema is much harder to fix than a bad component.</p>` },
        { type: "text", html: `<p>Three words people mix up:</p>
          <ul><li><b>Database</b> (DBMS): the program that stores data and runs queries: PostgreSQL, MySQL, SQLite, MongoDB. SQLite is a library inside your process that writes one file; Postgres is a separate server you connect to over the network.</li>
          <li><b>Driver</b>: the Node library that talks to the database: <code>pg</code> for Postgres, <code>mysql2</code>, or the built-in <code>node:sqlite</code>. You write SQL; it sends it and returns rows.</li>
          <li><b>Query builder / ORM</b>: a layer on top of a driver. A <b>query builder</b> (Knex, Kysely) builds SQL from JS calls. An <b>ORM</b> (Object-Relational Mapper: Prisma, Sequelize, TypeORM, Drizzle) maps tables to objects and writes most SQL for you.</li></ul>
          <p>A <b>relational</b> database stores <b>tables</b> (rows and typed columns). Key ideas:</p>
          <ul><li><b>Primary key</b> (PK): column that uniquely identifies a row (<code>id</code>).</li>
          <li><b>Foreign key</b> (FK): column that must match a PK in another table (<code>tasks.assignee_id → users.id</code>). The database refuses rows pointing at nothing. In SQLite, FK checks are off by default, but <code>node:sqlite</code> turns them on by default (option <code>enableForeignKeyConstraints</code>); Postgres always enforces them.</li>
          <li><b>Constraints</b>: <code>NOT NULL</code>, <code>UNIQUE</code>, <code>CHECK (status IN (…))</code>. They guard data even when app code has a bug or a second app writes to the same DB.</li>
          <li><b>JOIN</b>: combine rows of two tables where a condition matches. INNER keeps matches only; LEFT keeps every left row.</li>
          <li><b>GROUP BY</b> + <code>COUNT</code>/<code>SUM</code>: one result row per group ("open tasks per user").</li></ul>
          <p><b>ORM or raw SQL?</b> ORMs give speed of writing, typed models and migrations; the cost is hidden queries (N+1, lesson 4) and awkward complex queries. Many teams use an ORM or query builder for CRUD and raw parameterized SQL for reports. Whatever you pick, you must still read SQL to debug it.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A normalised schema is like a normalised Redux/NgRx store: <code>tasksById</code> and <code>usersById</code>, linked by id, instead of copying the user into every task. A JOIN is the selector that combines them. <b>Where it breaks:</b> a store selector runs in your browser over data already in memory; a JOIN runs inside the database over data on disk, with a query planner choosing how (lesson 2), and foreign keys are enforced rules, not conventions.</p>` },
        { type: "stepper", title: "How the database answers a LEFT JOIN (nested loop)", note: "The simplest join plan: for each task, look for matching users. Watch Triage.",
          steps: [
            { label: "Read task 1", html: "<code>Fix login</code>, <code>assignee_id = 1</code>. Look in users for <code>id = 1</code>.", lanes: { tasks: ["▶ Fix login (1)", "Deploy (2)", "Triage (NULL)"], users: ["Priya 1", "Arjun 2"], result: [] } },
            { label: "Match found", html: "Priya matches, so output one combined row.", lanes: { tasks: ["✓ Fix login", "Deploy (2)", "Triage (NULL)"], users: ["▶ Priya 1", "Arjun 2"], result: ["Fix login → Priya"] } },
            { label: "Task 2 matches Arjun", html: "Same again for Deploy.", lanes: { tasks: ["✓", "✓ Deploy", "Triage (NULL)"], users: ["Priya 1", "▶ Arjun 2"], result: ["Fix login → Priya", "Deploy → Arjun"] } },
            { label: "Task 3: no match", html: "<code>NULL = id</code> is never true. INNER JOIN would drop the row here. LEFT JOIN keeps it with <code>name = NULL</code>.", lanes: { tasks: ["✓", "✓", "▶ Triage (NULL)"], users: ["✗", "✗"], result: ["Fix login → Priya", "Deploy → Arjun", "Triage → NULL"] } },
            { label: "Why indexes matter", html: "Scanning all users for every task is tasks × users steps. With an index on <code>users.id</code> (a PK has one automatically) each lookup is a quick tree search. Lesson 2.", lanes: { tasks: ["3 rows"], users: ["PK index → 1 lookup each"], result: ["3 rows"] } },
          ] },
        { type: "code", lang: "node", label: "joins.mjs: tables, a foreign key and joins with node:sqlite", code: `import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:"); // or a file path: new DatabaseSync("taskflow.db")
db.exec(\`
  CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    assignee_id INTEGER REFERENCES users(id)   -- foreign key; NULL = unassigned
  );
  INSERT INTO users (id, name) VALUES (1, 'Priya'), (2, 'Arjun'), (3, 'Mei');
  INSERT INTO tasks (title, assignee_id) VALUES ('Fix login', 1), ('Write docs', 1), ('Deploy', 2), ('Triage', NULL);
\`);
console.log("INNER JOIN");
console.table(db.prepare(\`SELECT t.title, u.name FROM tasks t JOIN users u ON u.id = t.assignee_id ORDER BY t.id\`).all());
console.log("LEFT JOIN");
console.table(db.prepare(\`SELECT t.title, u.name FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id ORDER BY t.id\`).all());
console.log("GROUP BY");
console.table(db.prepare(\`SELECT u.name, COUNT(t.id) AS open FROM users u LEFT JOIN tasks t ON t.assignee_id = u.id GROUP BY u.id ORDER BY u.id\`).all());
try {
  db.prepare("INSERT INTO tasks (title, assignee_id) VALUES (?, ?)").run("Ghost", 99);
} catch (err) { console.log(err.code, err.message); }`,
          output: `INNER JOIN
┌─────────┬──────────────┬─────────┐
│ (index) │ title        │ name    │
├─────────┼──────────────┼─────────┤
│ 0       │ 'Fix login'  │ 'Priya' │
│ 1       │ 'Write docs' │ 'Priya' │
│ 2       │ 'Deploy'     │ 'Arjun' │
└─────────┴──────────────┴─────────┘
LEFT JOIN
┌─────────┬──────────────┬─────────┐
│ (index) │ title        │ name    │
├─────────┼──────────────┼─────────┤
│ 0       │ 'Fix login'  │ 'Priya' │
│ 1       │ 'Write docs' │ 'Priya' │
│ 2       │ 'Deploy'     │ 'Arjun' │
│ 3       │ 'Triage'     │ null    │
└─────────┴──────────────┴─────────┘
GROUP BY
┌─────────┬─────────┬──────┐
│ (index) │ name    │ open │
├─────────┼─────────┼──────┤
│ 0       │ 'Priya' │ 2    │
│ 1       │ 'Arjun' │ 1    │
│ 2       │ 'Mei'   │ 0    │
└─────────┴─────────┴──────┘
ERR_SQLITE_ERROR FOREIGN KEY constraint failed`,
          note: "Walkthrough: run with <code>node --no-warnings joins.mjs</code>; without the flag Node 22 prints <code>ExperimentalWarning: SQLite is an experimental feature</code> (<code>node:sqlite</code> works without a flag since 22.13 but is still marked experimental, so check the docs for your version). <code>prepare()</code> compiles SQL once; <code>.all()</code> returns rows, <code>.get()</code> the first row, <code>.run()</code> returns <code>{ changes, lastInsertRowid }</code>. Mei has 0 tasks only because of the LEFT JOIN and <code>COUNT(t.id)</code> (<code>COUNT(*)</code> would say 1). The last insert is refused by the foreign key." },
        { type: "code", lang: "js", run: true, label: "Runnable: a join written in plain JS (pure JS, not a real database)", code: `const users = [{ id: 1, name: "Priya" }, { id: 2, name: "Arjun" }];
const tasks = [
  { id: 1, title: "Fix login", assignee_id: 1 },
  { id: 2, title: "Deploy", assignee_id: 2 },
  { id: 3, title: "Triage", assignee_id: null },
];

// What a database does for a JOIN, in the simplest way (a "nested loop join")
function join(left, right, on, { leftJoin = false } = {}) {
  const out = [];
  for (const l of left) {
    const matches = right.filter((r) => on(l, r));
    for (const r of matches) out.push({ ...l, ...r });
    if (!matches.length && leftJoin) out.push({ ...l, name: null });
  }
  return out;
}
const on = (t, u) => u.id === t.assignee_id;
const show = (rows) => rows.map((r) => r.title + " → " + r.name).join(" | ");

console.log("INNER: " + show(join(tasks, users, on)));
console.log("LEFT:  " + show(join(tasks, users, on, { leftJoin: true })));

// With an index (a Map from id to row) each lookup is one step instead of a scan
const usersById = new Map(users.map((u) => [u.id, u]));
console.log("INDEX: " + tasks.map((t) => t.title + " → " + (usersById.get(t.assignee_id)?.name ?? null)).join(" | "));`,
          output: `INNER: Fix login → Priya | Deploy → Arjun
LEFT:  Fix login → Priya | Deploy → Arjun | Triage → null
INDEX: Fix login → Priya | Deploy → Arjun | Triage → null`,
          note: "Try it: add <code>{ id: 2, name: \"Arjun again\" }</code> to users and watch Deploy appear twice. A JOIN returns one row per <i>match</i>, which is how duplicated rows sneak into list endpoints." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Using INNER JOIN where optional relations exist, silently dropping rows (unassigned tasks vanish from the list).",
          "<code>COUNT(*)</code> with a LEFT JOIN: counts the NULL row, so users with no tasks show 1.",
          "No foreign keys or constraints (\"the app validates it\"): a bug or second writer creates orphans and invalid statuses.",
          "Storing lists as comma-separated strings (<code>tags = 'a,b'</code>) instead of a separate table.",
          "Treating the ORM as magic and never looking at the SQL it sends.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "ORM or raw SQL in a Node service? What do you choose and why?",
          short: `<p>It depends on the team and the queries. An ORM or a typed query builder (Prisma, Drizzle, Kysely) speeds up CRUD, gives types and migrations, and lowers the bar for the team. The cost: hidden or inefficient queries like N+1, and complex reports that fight the abstraction. I usually use a query builder or ORM for everyday CRUD, drop to raw parameterized SQL for reports and hot paths, keep data access behind a repository so the choice is local, and always log or inspect the generated SQL. Either way the team must know SQL; the ORM doesn't remove that.</p>`,
          wrong: `<p>"ORMs are always slow" or "raw SQL is always better". Both are slogans. Also wrong: "an ORM prevents SQL injection, so I don't need to think about it". Most ORMs have raw-query escape hatches that are injectable.</p>`,
          followup: "How would you notice an ORM causing an N+1 problem in production?" },
        { type: "exercise", kind: "guided", title: "Open tasks per user", html: `<p>Using the tables from <code>joins.mjs</code>, add a <code>status</code> column to tasks and write one query that returns <b>every</b> user with their number of tasks that are not <code>done</code> (0 included). Hint: put the status condition in the <code>ON</code> clause, not in <code>WHERE</code>.</p>`,
          solution: `SELECT u.name, COUNT(t.id) AS open
FROM users u
LEFT JOIN tasks t ON t.assignee_id = u.id AND t.status <> 'done'
GROUP BY u.id
ORDER BY u.id;
-- In WHERE, "t.status <> 'done'" is false for the NULL rows of users with no tasks,
-- so those users disappear and the LEFT JOIN acts like an INNER JOIN.` },
        { type: "exercise", kind: "independent", title: "Tags, the relational way", html: `<p>Product wants tags on tasks (a task can have many tags, a tag many tasks). Design the tables, then write a query for "all tasks tagged <code>urgent</code>". Why not a <code>tags TEXT</code> column with <code>'urgent,bug'</code>?</p>`,
          solution: `<p>Many-to-many needs a join table:</p><pre><code>CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE task_tags (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id),
  PRIMARY KEY (task_id, tag_id)
);
SELECT t.* FROM tasks t
JOIN task_tags tt ON tt.task_id = t.id
JOIN tags g ON g.id = tt.tag_id
WHERE g.name = ?;</code></pre><p>A comma string can't be indexed or constrained, makes "rename a tag" a text search across every row, and <code>LIKE '%urgent%'</code> also matches <code>not-urgent</code>. (Postgres arrays or JSONB are valid alternatives there, with their own indexes.)</p>` },
        { type: "quiz", questions: [
          { q: "What is <code>pg</code> (node-postgres)?", options: ["A database", "A driver", "An ORM", "A migration tool"], answer: 1, explain: "It sends your SQL to a Postgres server and returns rows. Prisma/Sequelize/TypeORM are ORMs on top of drivers." },
          { q: "LEFT JOIN users to tasks: a task with no assignee…", options: ["Is dropped", "Appears with user columns NULL", "Causes an error", "Appears once per user"], answer: 1, explain: "LEFT keeps every row of the left table." },
          { q: "What does a foreign key guarantee?", options: ["Faster reads", "The value matches an existing row in the referenced table (or is NULL)", "Uniqueness", "Encryption"], answer: 1, explain: "Referential integrity. Note: SQLite needs it switched on; node:sqlite does that by default." },
          { q: "Which statement returns <code>{ changes, lastInsertRowid }</code> in node:sqlite?", options: ["stmt.all()", "stmt.get()", "stmt.run()", "db.exec()"], answer: 2, explain: "run() is for writes; all()/get() return rows; exec() runs SQL text with no parameters and returns nothing." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Database ≠ driver ≠ ORM: know which layer a tool sits in.",
          "Primary keys identify rows; foreign keys and constraints keep data valid even when code is buggy.",
          "INNER JOIN keeps matches only; LEFT JOIN keeps every left row with NULLs.",
          "A join returns one row per match: duplicates come from one-to-many joins.",
          "Use an ORM or query builder if you like, but read the SQL it sends.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Create tables with PK, FK and CHECK constraints in node:sqlite",
          "Predict the row count of INNER vs LEFT JOIN",
          "Write a GROUP BY count that includes zero rows",
          "Explain driver vs query builder vs ORM with trade-offs",
        ] },
        { type: "refs", links: [
          { title: "Node.js: SQLite (node:sqlite)", url: "https://nodejs.org/api/sqlite.html" },
          { title: "SQLite: SELECT (joins)", url: "https://www.sqlite.org/lang_select.html" },
          { title: "SQLite: Foreign key support", url: "https://www.sqlite.org/foreignkeys.html" },
          { title: "PostgreSQL tutorial: Joins between tables", url: "https://www.postgresql.org/docs/current/tutorial-join.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "indexes-explain",
      title: "Indexes and EXPLAIN: why the query got slow",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "TaskFlow has 200,000 tasks. Which index helps this query the most?",
          code: `SELECT id, title FROM tasks
WHERE assignee_id = ? AND status = ?;`,
          options: ["An index on (title)", "Two separate indexes: (assignee_id) and (status)", "One composite index on (assignee_id, status)", "No index needed: databases are fast"], answer: 2,
          explain: `A <b>composite index</b> on <code>(assignee_id, status)</code> lets the database jump straight to the rows matching both. Two single-column indexes usually mean the planner picks one and filters the rest (some databases can combine them, but less efficiently). An index on <code>title</code> doesn't help a filter that doesn't use <code>title</code>.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"The endpoint was fast in dev and slow in production" is usually a missing index: 100 test rows hide a full table scan, 2 million real rows don't. Interviewers ask what an index is, what it costs, and how you find out whether a query uses one. "Add an index" without "check the plan" is a junior answer.</p>` },
        { type: "text", html: `<p>An <b>index</b> is a separate, sorted data structure (usually a <b>B-tree</b>) that maps column values to row locations, like the index at the back of a book. Without one, the database must <b>scan</b> every row to find matches.</p>
          <ul><li><b>Cost:</b> every INSERT/UPDATE/DELETE must also update every index, and indexes use disk and memory. Don't index every column.</li>
          <li><b>Composite indexes</b> are sorted by the first column, then the second. <code>(assignee_id, status)</code> helps <code>WHERE assignee_id = ?</code> and <code>WHERE assignee_id = ? AND status = ?</code>, but not <code>WHERE status = ?</code> alone (the <b>leftmost prefix</b> rule).</li>
          <li><b>Primary keys and UNIQUE constraints</b> create indexes automatically. Foreign key columns usually do <i>not</i>, in both SQLite and Postgres: index them yourself if you join or filter on them.</li>
          <li><b>Good candidates:</b> columns in <code>WHERE</code>, <code>JOIN … ON</code> and <code>ORDER BY</code> of frequent queries, with many distinct values (an index on a boolean rarely helps).</li>
          <li><b>EXPLAIN</b> shows the <b>query plan</b>: how the planner will run the query. SQLite: <code>EXPLAIN QUERY PLAN</code> (look for <code>SCAN</code> vs <code>SEARCH … USING INDEX</code>). Postgres: <code>EXPLAIN</code> (plan) or <code>EXPLAIN ANALYZE</code> (actually runs it and shows real times; careful with writes). Look for <code>Seq Scan</code> vs <code>Index Scan</code>.</li></ul>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Turning an array into a <code>Map</code> keyed by id so you stop calling <code>array.find()</code> in a render loop: same trade. You pay memory and keep it in sync on every change, and lookups become fast. <b>Where it breaks:</b> you choose the <code>Map</code> lookup yourself; in SQL you only declare the index and the <b>planner</b> decides whether to use it, based on statistics. That's why you check <code>EXPLAIN</code> instead of assuming.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>No index: SCAN</b><span class="chip">row 1 ✗</span><span class="chip">row 2 ✗</span><span class="chip">… 200,000 rows read</span><span class="chip">14 matches</span></div><div class="lane"><b>Index (assignee_id, status)</b><span class="chip">B-tree: 42 → todo</span><span class="chip">jump to first match</span><span class="chip">read 14 entries</span><span class="chip">fetch 14 rows</span></div></div>`,
          caption: "Without an index the database reads every row and throws most away. With a composite index it walks a sorted tree to the first (assignee_id = 42, status = 'todo') entry and reads only the 14 matching ones. Work grows with matches, not table size." },
        { type: "code", lang: "node", label: "explain.mjs: same query before and after an index", code: `import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, assignee_id INTEGER)");
const ins = db.prepare("INSERT INTO tasks (title, status, assignee_id) VALUES (?, ?, ?)");
db.exec("BEGIN");
for (let i = 1; i <= 200_000; i++) ins.run(\`Task \${i}\`, ["todo", "doing", "done"][i % 3], i % 5000);
db.exec("COMMIT");

const sql = "SELECT id, title FROM tasks WHERE assignee_id = ? AND status = ?";
const plan = () => db.prepare("EXPLAIN QUERY PLAN " + sql).all(42, "todo").map((r) => r.detail);
const time = () => { const q = db.prepare(sql); const t = performance.now(); for (let i = 0; i < 100; i++) q.all(42, "todo"); return performance.now() - t; };

console.log("before:", plan());
const before = time();
db.exec("CREATE INDEX idx_tasks_assignee_status ON tasks (assignee_id, status)");
console.log("after: ", plan());
const after = time();
console.log("rows found:", db.prepare(sql).all(42, "todo").length);
console.log("index faster:", after < before, "| over 10x faster:", before / after > 10);`,
          output: `before: [ 'SCAN tasks' ]
after:  [
  'SEARCH tasks USING INDEX idx_tasks_assignee_status (assignee_id=? AND status=?)'
]
rows found: 14
index faster: true | over 10x faster: true`,
          note: "Walkthrough: the plan changes from <code>SCAN tasks</code> (read everything) to <code>SEARCH … USING INDEX</code>. We print comparisons instead of milliseconds because times depend on your machine. Notice the 200k inserts are wrapped in <code>BEGIN</code>/<code>COMMIT</code>: one transaction instead of 200k is much faster too (lesson 3). The TaskFlow list query already uses <code>WHERE status = ? AND id &gt; ? ORDER BY id</code>, so migration 002 adds an index on <code>(status, id)</code>." },
        { type: "table", head: ["Query", "Index (assignee_id, status) used?", "Why"], rows: [
          ["<code>WHERE assignee_id = 42</code>", "Yes", "Leftmost column"],
          ["<code>WHERE assignee_id = 42 AND status = 'todo'</code>", "Yes, fully", "Both columns, in order"],
          ["<code>WHERE status = 'todo'</code>", "Usually no", "Skips the first column"],
          ["<code>WHERE lower(title) = 'x'</code>", "No (needs an expression index)", "Functions on the column hide it from a plain index"],
          ["<code>WHERE title LIKE '%login%'</code>", "No", "Leading wildcard; use full-text search"],
        ] },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Testing performance on 50 rows and assuming it scales.",
          "Indexing every column \"just in case\": slower writes, more storage, often unused.",
          "Forgetting that foreign key columns are not indexed automatically.",
          "Wrong composite order: <code>(status, assignee_id)</code> for a query that filters only by assignee.",
          "Adding an index without checking <code>EXPLAIN</code> before and after.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "An endpoint got slow as data grew. How do you find and fix a slow query?",
          short: `<p>First measure: find the slow query from logs, an APM tool, or the database's slow-query log (Postgres <code>pg_stat_statements</code>). Then run <code>EXPLAIN ANALYZE</code> on it with realistic parameters and look for sequential scans on big tables, bad row estimates or sorts on disk. Common fixes: an index matching the <code>WHERE</code>/<code>ORDER BY</code> (composite in the right order), selecting fewer columns, keyset pagination instead of big <code>OFFSET</code>, or removing N+1 queries. Then re-check the plan and measure again. Indexes cost write speed, so I add the one the plan needs, not ten.</p>`,
          wrong: `<p>"Add caching" or "add an index on everything" without measuring. Caching hides the slow query and adds invalidation problems.</p>`,
          followup: "Why might the planner ignore an index you just created?" },
        { type: "exercise", kind: "guided", title: "Index the TaskFlow list", html: `<p>In <code>explain.mjs</code>, replace the query with TaskFlow's: <code>SELECT * FROM tasks WHERE status = ? AND id &gt; ? ORDER BY id LIMIT 20</code>. Print the plan before and after <code>CREATE INDEX … ON tasks (status, id)</code>. What changes, and why does <code>ORDER BY id</code> not need a separate sort step?</p>`,
          solution: `<p>Before, SQLite can walk the primary key in id order and filter status as it goes. After, it shows <code>SEARCH tasks USING INDEX idx_tasks_status_id (status=? AND id&gt;?)</code>. Inside one status value the index is already sorted by id, so rows come out in the right order and the query stops after 20. When matches are rare (one status among many), the PK walk can read many non-matching rows before finding 20; the composite index reads only matches.</p>` },
        { type: "exercise", kind: "independent", title: "Case-insensitive search", html: `<p>The UI searches tasks by exact title, ignoring case: <code>WHERE lower(title) = lower(?)</code>. Show with <code>EXPLAIN QUERY PLAN</code> that <code>CREATE INDEX ON tasks(title)</code> is not used, then fix it. (SQLite and Postgres both support indexes on expressions.)</p>`,
          solution: `<pre><code>CREATE INDEX idx_tasks_lower_title ON tasks (lower(title));
EXPLAIN QUERY PLAN SELECT * FROM tasks WHERE lower(title) = lower(?);
-- SEARCH tasks USING INDEX idx_tasks_lower_title (&lt;expr&gt;=?)</code></pre><p>The plain index stores <code>title</code> values, not <code>lower(title)</code>, so the planner can't use it. Alternatives: store a normalised column, or in Postgres use <code>citext</code> or a case-insensitive collation.</p>` },
        { type: "quiz", questions: [
          { q: "Main cost of an index?", options: ["Slower reads", "Slower writes and extra storage", "It changes query results", "None"], answer: 1, explain: "Every write updates each index; reads that use it get faster." },
          { q: "Index <code>(a, b)</code>. Which filter can't use it efficiently?", options: ["a = 1", "a = 1 AND b = 2", "b = 2", "a = 1 ORDER BY b"], answer: 2, explain: "Leftmost prefix: b alone skips the first column." },
          { q: "SQLite plan says <code>SCAN tasks</code>. Meaning?", options: ["It used an index", "It reads the whole table", "Syntax error", "It's cached"], answer: 1, explain: "SCAN = full table read; SEARCH … USING INDEX = index lookup." },
          { q: "Which is true in Postgres?", options: ["Foreign key columns are indexed automatically", "EXPLAIN ANALYZE actually executes the query", "Indexes never slow writes", "Seq Scan is always bad"], answer: 1, explain: "ANALYZE runs it to report real timings (wrap writes in a rolled-back transaction). On tiny tables a Seq Scan can be the best plan." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "An index is a sorted structure that turns a full scan into a lookup.",
          "Indexes speed reads and slow writes; add the ones your queries need.",
          "Composite index order matters: leftmost prefix.",
          "PK/UNIQUE are indexed automatically; FK columns usually aren't.",
          "Check EXPLAIN before and after; the planner decides, not you.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Read SQLite EXPLAIN QUERY PLAN (SCAN vs SEARCH)",
          "Choose a composite index and its column order for a query",
          "Explain why an index can be ignored (function on column, leading wildcard, low selectivity)",
          "Describe a slow-query investigation step by step",
        ] },
        { type: "refs", links: [
          { title: "SQLite: EXPLAIN QUERY PLAN", url: "https://www.sqlite.org/eqp.html" },
          { title: "SQLite: Query optimizer overview", url: "https://www.sqlite.org/optoverview.html" },
          { title: "PostgreSQL: Using EXPLAIN", url: "https://www.postgresql.org/docs/current/using-explain.html" },
          { title: "PostgreSQL: Multicolumn indexes", url: "https://www.postgresql.org/docs/current/indexes-multicolumn.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "transactions",
      title: "Transactions, ACID and isolation levels",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "Completing a task = two writes. The second one fails (the activity text breaks a CHECK constraint). No transaction. What's in the database after?",
          code: `db.prepare("UPDATE tasks SET status = 'done' WHERE id = 1").run();
db.prepare("INSERT INTO activity (task_id, event) VALUES (1, ?)")
  .run("status changed to done by a very long name"); // throws`,
          options: ["Nothing changed: SQL undoes both", "Task is done, but there's no activity row", "Both rows are written", "The task is deleted"], answer: 1,
          explain: `Each statement outside a transaction commits on its own (<b>autocommit</b>). The UPDATE already succeeded, so the task is <code>done</code> with no activity entry: half a business operation. Wrap both in <code>BEGIN … COMMIT</code> and <code>ROLLBACK</code> on error, so they succeed or fail together.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Money transfers, "create order + reduce stock", "complete task + log activity": real operations touch several rows. Without transactions, a crash or error in the middle leaves data that no code expects. "What is ACID?" and "what's a race condition in the DB and how do you prevent it?" are standard senior questions.</p>` },
        { type: "text", html: `<p>A <b>transaction</b> is a group of statements the database treats as one unit: <code>BEGIN</code>, statements, then <code>COMMIT</code> (keep all) or <code>ROLLBACK</code> (undo all). <b>ACID</b> names its guarantees:</p>
          <ul><li><b>Atomicity</b>: all or nothing.</li>
          <li><b>Consistency</b>: constraints (FK, CHECK, UNIQUE) hold after every commit.</li>
          <li><b>Isolation</b>: concurrent transactions don't see each other's half-done work (how much they see depends on the isolation level).</li>
          <li><b>Durability</b>: once committed, it survives a crash.</li></ul>
          <p><b>Isolation levels</b> (SQL standard), from weakest: <b>Read Uncommitted</b>, <b>Read Committed</b>, <b>Repeatable Read</b>, <b>Serializable</b>. Weaker levels allow anomalies such as <b>non-repeatable reads</b> (same row, different value on a second read) and <b>lost updates</b>. PostgreSQL's default is <b>Read Committed</b>; MySQL InnoDB's is Repeatable Read; SQLite runs one writer at a time, so its transactions are serializable.</p>
          <p><b>The lost update</b> is the classic bug: two requests read <code>count = 5</code>, both write 6. Fixes:</p>
          <ul><li><b>Atomic SQL</b>: <code>UPDATE … SET count = count + 1</code> (no read in JS at all).</li>
          <li><b>Pessimistic locking</b>: Postgres <code>SELECT … FOR UPDATE</code> locks the row until commit.</li>
          <li><b>Optimistic locking</b>: a <code>version</code> column; <code>UPDATE … WHERE id = ? AND version = ?</code> and treat 0 changed rows as a conflict (409).</li>
          <li><b>Constraints</b>: a <code>UNIQUE</code> index stops duplicates even when two requests race.</li></ul>
          <p><b>Node-specific trap:</b> with a pool (lesson 4), a transaction must run every statement on the <b>same connection</b>. Calling <code>pool.query('BEGIN')</code> and then <code>pool.query('UPDATE…')</code> can use two different connections, so the BEGIN protects nothing.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Like a form that saves only on "Submit", with "Cancel" restoring every field, instead of saving each field on blur. Or an optimistic UI update that rolls back on error. <b>Where it breaks:</b> a UI rollback is your code restoring state in one browser; a database transaction is enforced by the database across many concurrent clients, and survives crashes (durability) your browser state never could.</p>` },
        { type: "stepper", title: "Two requests, one lost update", note: "Two people mark progress on the same task at the same moment. Read-modify-write in JS loses one change.",
          steps: [
            { label: "Both read", html: "Request A and B both run <code>SELECT progress FROM tasks WHERE id = 7</code> → 40.", lanes: { "Request A": ["read 40"], "Request B": ["read 40"], "Row 7": ["progress = 40"] } },
            { label: "Both compute", html: "A adds 10 → 50. B adds 20 → 60. Each in its own JS variable.", lanes: { "Request A": ["read 40", "50"], "Request B": ["read 40", "60"], "Row 7": ["progress = 40"] } },
            { label: "A writes", html: "<code>UPDATE … SET progress = 50</code>.", lanes: { "Request A": ["write 50 ✓"], "Request B": ["60"], "Row 7": ["progress = 50"] } },
            { label: "B overwrites", html: "<code>UPDATE … SET progress = 60</code>. A's +10 is gone. Expected 70.", lanes: { "Request A": ["✓"], "Request B": ["write 60 ✓"], "Row 7": ["progress = 60 ✗ (lost A)"] } },
            { label: "Fix: atomic update", html: "<code>UPDATE tasks SET progress = progress + ? WHERE id = ?</code>. The database applies each change to the current value: 40 → 50 → 70.", lanes: { "Request A": ["+10"], "Request B": ["+20"], "Row 7": ["progress = 70 ✓"] } },
            { label: "Fix: optimistic version", html: "<code>UPDATE … SET progress = ?, version = version + 1 WHERE id = ? AND version = ?</code>. B's update changes 0 rows because A bumped the version → 409, client re-reads and retries.", lanes: { "Request A": ["v1 → v2 ✓"], "Request B": ["v1 → 0 rows → 409"], "Row 7": ["version 2"] } },
          ] },
        { type: "code", lang: "node", label: "tx.mjs: without vs with a transaction", code: `import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec(\`
  CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL);
  CREATE TABLE activity (id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id), event TEXT NOT NULL CHECK (length(event) <= 20));
  INSERT INTO tasks (title, status) VALUES ('Ship TF-108', 'doing');
\`);
const count = () => db.prepare("SELECT (SELECT status FROM tasks WHERE id = 1) AS status, (SELECT COUNT(*) FROM activity) AS activity").get();

// Without a transaction: step 1 sticks even though step 2 fails.
try {
  db.prepare("UPDATE tasks SET status = 'done' WHERE id = 1").run();
  db.prepare("INSERT INTO activity (task_id, event) VALUES (1, ?)").run("status changed to done by a very long name");
} catch (err) { console.log("no tx:", err.message, count()); }

db.exec("UPDATE tasks SET status = 'doing' WHERE id = 1");

// With a transaction: both or neither.
function completeTask(id, event) {
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE tasks SET status = 'done' WHERE id = ?").run(id);
    db.prepare("INSERT INTO activity (task_id, event) VALUES (?, ?)").run(id, event);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
try { completeTask(1, "status changed to done by a very long name"); } catch (err) { console.log("tx:   ", err.message, count()); }
completeTask(1, "done");
console.log("ok:   ", count());`,
          output: `no tx: CHECK constraint failed: length(event) <= 20 [Object: null prototype] { status: 'done', activity: 0 }
tx:    CHECK constraint failed: length(event) <= 20 [Object: null prototype] { status: 'doing', activity: 0 }
ok:    [Object: null prototype] { status: 'done', activity: 1 }`,
          note: "Walkthrough: without a transaction the task is <code>done</code> with 0 activity rows. With one, the failed insert rolls the update back (<code>doing</code>, 0). <code>[Object: null prototype]</code> is how node:sqlite returns rows (objects without a prototype). With <code>node:sqlite</code> everything is synchronous, so nothing else can run between BEGIN and COMMIT. With an async driver like <code>pg</code>, the same function needs one dedicated client (next code block)." },
        { type: "code", lang: "node", label: "Not run here (needs a Postgres server): the pg transaction pattern", code: `import pg from "pg";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export async function completeTask(id, event) {
  const client = await pool.connect();        // one connection for the whole transaction
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query("UPDATE tasks SET status = 'done' WHERE id = $1 AND status <> 'done'", [id]);
    if (rowCount === 0) throw new ConflictError(\`Task \${id} is already done or missing\`);
    await client.query("INSERT INTO activity (task_id, event) VALUES ($1, $2)", [id, event]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();                          // always give the connection back to the pool
  }
}`,
          note: "This is the shape interviewers want to see: <code>pool.connect()</code>, BEGIN/COMMIT/ROLLBACK on that client, <code>release()</code> in <code>finally</code>. Forgetting <code>release()</code> leaks connections until the pool is exhausted and every request hangs. The <code>WHERE status &lt;&gt; 'done'</code> + <code>rowCount</code> check makes the update itself the guard against two concurrent completions." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Multi-step writes without a transaction: half-done operations after an error or crash.",
          "<code>pool.query('BEGIN')</code> then more <code>pool.query</code> calls: different connections, no real transaction.",
          "Not releasing the client in <code>finally</code>: pool exhaustion, app hangs.",
          "Read in JS, modify, write back: lost updates. Use atomic SQL, locking, or a version column.",
          "Long transactions that wait on HTTP calls while holding locks: other requests queue behind them.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Must know", q: "Two users update the same task at the same time and one change disappears. Explain and fix.",
          short: `<p>That's a lost update: both requests read the same version, modify it in application memory, and the last write wins. Fixes, cheapest first: make the change a single atomic SQL statement (<code>SET x = x + 1</code>, or a conditional <code>UPDATE … WHERE status &lt;&gt; 'done'</code> and check affected rows). If clients edit whole objects, use optimistic locking with a <code>version</code> column or ETag, return 409 on mismatch and let the client re-fetch; that suits low-contention web apps. For high contention or multi-row invariants, pessimistic <code>SELECT … FOR UPDATE</code> inside a transaction, or a stricter isolation level with retries on serialization failures. Back critical invariants with constraints.</p>`,
          wrong: `<p>"Use async/await so the requests run one after another" or "Node is single-threaded, so there are no races". Two requests interleave at every <code>await</code>, and other server instances share the same database.</p>`,
          followup: "What does Postgres's default Read Committed level allow that Serializable prevents?" },
        { type: "bughunt", html: "This Postgres code \"uses a transaction\" but Priya says it doesn't. Why? Also find the leak risk.",
          code: `async function moveTask(taskId, toProject) {
  await pool.query("BEGIN");
  await pool.query("UPDATE tasks SET project_id = $1 WHERE id = $2", [toProject, taskId]);
  await pool.query("UPDATE projects SET task_count = task_count + 1 WHERE id = $1", [toProject]);
  await pool.query("COMMIT");
}`,
          hint: "Where does each pool.query run?",
          answer: `<p><code>pool.query</code> takes any free connection for each call, so BEGIN, the two UPDATEs and COMMIT may run on four different connections: no atomicity at all, and a BEGIN may be left open on some connection. There's also no ROLLBACK on error. Fix: <code>const client = await pool.connect()</code>, run BEGIN/updates/COMMIT on <code>client</code>, <code>ROLLBACK</code> in <code>catch</code>, <code>client.release()</code> in <code>finally</code>. (The old project's count also isn't decremented; a transaction keeps such derived counters honest, or better, compute them with COUNT.)</p>` },
        { type: "exercise", kind: "guided", title: "A reusable transaction helper", html: `<p>Write <code>withTransaction(db, fn)</code> for <code>node:sqlite</code> that runs <code>BEGIN</code>, calls <code>fn()</code>, commits and returns its result, or rolls back and rethrows. Then rewrite <code>completeTask</code> with it.</p>`,
          solution: `function withTransaction(db, fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
const completeTask = (id, event) => withTransaction(db, () => {
  db.prepare("UPDATE tasks SET status = 'done' WHERE id = ?").run(id);
  db.prepare("INSERT INTO activity (task_id, event) VALUES (?, ?)").run(id, event);
});
// ponytail: fn must be synchronous here. With pg the helper takes a client and awaits fn(client).` },
        { type: "exercise", kind: "independent", title: "Optimistic locking for PATCH", html: `<p>Add a <code>version INTEGER NOT NULL DEFAULT 1</code> column. Change the repository's <code>update(id, patch, expectedVersion)</code> so it only updates when the version matches and bumps it. How does the service tell "not found" from "someone else changed it"? Which HTTP status and header would you use?</p>`,
          solution: `<pre><code>UPDATE tasks SET title = coalesce(?, title), status = coalesce(?, status), version = version + 1
WHERE id = ? AND version = ? RETURNING *</code></pre><p>No row returned → call <code>findById</code>: missing → 404 <code>NotFoundError</code>; exists → 409 <code>ConflictError</code> ("modified by someone else"). Over HTTP, send the version as an <code>ETag</code> and require <code>If-Match</code> on PATCH; a mismatch is <code>412 Precondition Failed</code> per HTTP semantics (409 is also common in APIs; pick one and document it).</p>` },
        { type: "quiz", questions: [
          { q: "What does Atomicity mean?", options: ["Fast", "All statements in the transaction apply, or none do", "Data is encrypted", "One user at a time"], answer: 1, explain: "Commit keeps all, rollback (or a crash) keeps none." },
          { q: "PostgreSQL's default isolation level?", options: ["Read Uncommitted", "Read Committed", "Repeatable Read", "Serializable"], answer: 1, explain: "Read Committed; MySQL InnoDB defaults to Repeatable Read." },
          { q: "Cheapest fix for two concurrent \"+1 to counter\" requests?", options: ["A mutex in Node", "UPDATE … SET count = count + 1", "Serializable isolation", "Retry the request"], answer: 1, explain: "Let the database apply the change atomically. A Node mutex doesn't cover other instances." },
          { q: "With pg, why <code>pool.connect()</code> for a transaction?", options: ["It's faster", "All statements must use the same connection", "pool.query can't run BEGIN", "To get types"], answer: 1, explain: "A transaction belongs to one connection." },
          { q: "Optimistic locking detects a conflict when…", options: ["A lock times out", "UPDATE … WHERE version = ? changes 0 rows", "The transaction is serializable", "Two SELECTs differ"], answer: 1, explain: "Someone bumped the version first; return 409/412." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Multi-step writes go in one transaction: BEGIN, COMMIT, ROLLBACK on error.",
          "ACID = atomic, consistent (constraints), isolated, durable.",
          "Postgres defaults to Read Committed; know the lost-update anomaly and its fixes.",
          "Prefer atomic SQL and conditional updates; then optimistic versions; then FOR UPDATE.",
          "With a pool, a transaction must use one client, released in finally.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Wrap related writes in a transaction with rollback on error",
          "Explain each letter of ACID with a TaskFlow example",
          "Name the four isolation levels and Postgres's default",
          "Fix a lost update three ways and pick one for a given case",
          "Write the pg pool.connect / BEGIN / COMMIT / ROLLBACK / release pattern",
        ] },
        { type: "refs", links: [
          { title: "PostgreSQL: Transaction isolation", url: "https://www.postgresql.org/docs/current/transaction-iso.html" },
          { title: "PostgreSQL: Explicit locking (SELECT … FOR UPDATE)", url: "https://www.postgresql.org/docs/current/explicit-locking.html" },
          { title: "SQLite: Transactions", url: "https://www.sqlite.org/lang_transaction.html" },
          { title: "node-postgres: Transactions", url: "https://node-postgres.com/features/transactions" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "safe-efficient-queries",
      title: "Parameterized queries, pooling and the N+1 problem",
      priority: "Must know",
      crash: true,
      minutes: 16,
      blocks: [
        { type: "predict", question: "<code>?owner=</code> comes from the URL. An attacker sends the value below. What does the concatenated query return?",
          code: `const input = "arjun' OR '1'='1";
db.prepare(\`SELECT title FROM tasks WHERE owner = '\${input}'\`).all();
// tasks: ('priya', 'Salary review'), ('arjun', 'Fix login')`,
          options: ["Only Arjun's task", "Nothing: the quote breaks it", "Every task, including Priya's", "An error"], answer: 2,
          explain: `The SQL becomes <code>WHERE owner = 'arjun' OR '1'='1'</code>, which is true for every row. That's <b>SQL injection</b>: user input changed the query's structure. With a parameter (<code>WHERE owner = ?</code>) the whole string is one value and matches no owner.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Injection is in every OWASP list, and "how do you prevent SQL injection?" is close to guaranteed in a Node interview. N+1 and connection pooling are the two most common database performance problems in Node APIs; interviewers use them to tell people who have run a database in production from people who haven't.</p>` },
        { type: "text", html: `<p><b>Parameterized queries</b> (also called prepared statements or bind parameters): the SQL text has placeholders (<code>?</code> in SQLite/MySQL, <code>$1, $2</code> in Postgres) and values are sent separately. The database parses the SQL first, then plugs values in as data, never as code. Rules:</p>
          <ul><li>Never build SQL with string concatenation or template literals from input.</li>
          <li>Identifiers (column names for <code>ORDER BY</code>, table names) can't be parameters: map input to an <b>allow-list</b> (<code>{ newest: "created_at DESC" }</code>).</li>
          <li>Escaping functions are a fallback, not the plan. ORMs parameterize for you, but their raw-query methods don't always.</li></ul>
          <p><b>Connection pooling</b>: opening a connection to Postgres costs a TCP handshake, TLS and authentication, and each server connection uses memory. A <b>pool</b> keeps a few connections open and lends them to queries. <code>pg.Pool</code> defaults to <code>max: 10</code>. Size it from the database's limit divided by the number of app instances, not "as big as possible": 20 instances × 50 connections can exceed Postgres's <code>max_connections</code> (default 100). SQLite is a file inside your process, so it has no pool.</p>
          <p><b>N+1 queries</b>: one query fetches a list of N items, then the code runs one more query per item (N). 50 tasks = 51 round trips. Each round trip waits on the network, so it's slow even when every query is fast. Fixes: a <b>JOIN</b>; or <b>batching</b> with <code>WHERE id IN (…)</code> (what DataLoader does in GraphQL); or the ORM's eager loading (<code>include</code>/<code>populate</code>/<code>with</code>).</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>N+1 is the React list where every <code>&lt;TaskRow&gt;</code> fetches its own assignee in a <code>useEffect</code>: 50 rows, 50 requests in the Network tab. The fix is the same: fetch the list with assignees included, or batch the ids into one request. Parameterized queries are like rendering user text with <code>{text}</code> in JSX instead of <code>dangerouslySetInnerHTML</code>. <b>Where it breaks:</b> React escapes by default; string-built SQL doesn't, and the damage is the whole database, not one page.</p>` },
        { type: "diagram", html: `<div class="lanes"><div class="lane"><b>N+1</b><span class="chip">SELECT tasks (1)</span><span class="chip">SELECT user 1</span><span class="chip">SELECT user 2</span><span class="chip">… ×20</span><span class="chip">21 round trips</span></div><div class="lane"><b>JOIN</b><span class="chip">SELECT tasks LEFT JOIN users</span><span class="chip">1 round trip</span></div><div class="lane"><b>Batch (IN)</b><span class="chip">SELECT tasks</span><span class="chip">SELECT users WHERE id IN (…)</span><span class="chip">2 round trips</span></div></div>`,
          caption: "The same result three ways. N+1 grows with the page size; JOIN and batching stay constant. Batching is useful when the related data lives in another service or table you don't want to join, or with ORMs and DataLoader." },
        { type: "code", lang: "node", label: "inject.mjs: concatenated vs parameterized", code: `import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec(\`CREATE TABLE tasks (id INTEGER PRIMARY KEY, owner TEXT, title TEXT);
  INSERT INTO tasks (owner, title) VALUES ('priya', 'Salary review'), ('arjun', 'Fix login');\`);

const input = "arjun' OR '1'='1"; // from ?owner=… in the URL

const unsafe = db.prepare(\`SELECT title FROM tasks WHERE owner = '\${input}'\`).all();
console.log("concatenated:", unsafe.map((r) => r.title));

const safe = db.prepare("SELECT title FROM tasks WHERE owner = ?").all(input);
console.log("parameterized:", safe.map((r) => r.title));`,
          output: `concatenated: [ 'Salary review', 'Fix login' ]
parameterized: []`,
          note: "Walkthrough: <code>prepare()</code> does not make a query safe by itself: the first call prepares a string that already contains the attack. Safety comes from the <code>?</code> placeholder plus passing the value separately. The parameterized query looks for an owner literally named <code>arjun' OR '1'='1</code> and finds none." },
        { type: "code", lang: "node", label: "nplus1.mjs: counting queries", code: `import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec(\`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT, assignee_id INTEGER REFERENCES users(id));\`);
for (let u = 1; u <= 20; u++) db.prepare("INSERT INTO users (name) VALUES (?)").run(\`user\${u}\`);
for (let t = 1; t <= 20; t++) db.prepare("INSERT INTO tasks (title, assignee_id) VALUES (?, ?)").run(\`task\${t}\`, t);

let queries = 0;
const q = (sql, ...p) => { queries++; return db.prepare(sql).all(...p); };

// N+1: one query for the list, then one per row
queries = 0;
const tasks = q("SELECT * FROM tasks ORDER BY id LIMIT 20");
const withUsers = tasks.map((t) => ({ ...t, assignee: q("SELECT name FROM users WHERE id = ?", t.assignee_id)[0].name }));
console.log("N+1:  ", queries, "queries", withUsers[0]);

// Fix 1: JOIN
queries = 0;
const joined = q("SELECT t.*, u.name AS assignee FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id ORDER BY t.id LIMIT 20");
console.log("JOIN: ", queries, "query  ", joined[0]);

// Fix 2: batch with IN (what DataLoader does)
queries = 0;
const list = q("SELECT * FROM tasks ORDER BY id LIMIT 20");
const ids = [...new Set(list.map((t) => t.assignee_id))];
const users = q(\`SELECT id, name FROM users WHERE id IN (\${ids.map(() => "?").join(",")})\`, ...ids);
const byId = new Map(users.map((u) => [u.id, u.name]));
console.log("batch:", queries, "queries", { ...list[0], assignee: byId.get(list[0].assignee_id) });`,
          output: `N+1:   21 queries { id: 1, title: 'task1', assignee_id: 1, assignee: 'user1' }
JOIN:  1 query   [Object: null prototype] {
  id: 1,
  title: 'task1',
  assignee_id: 1,
  assignee: 'user1'
}
batch: 2 queries { id: 1, title: 'task1', assignee_id: 1, assignee: 'user1' }`,
          note: "Walkthrough: same data, 21 vs 1 vs 2 queries. The <code>IN (?, ?, …)</code> list is built from placeholders only, one per id, so it stays parameterized: the template literal inserts <code>?</code> characters, never values. In-process SQLite makes N+1 cheap-ish; against a network database each extra query is a full round trip." },
        { type: "code", lang: "js", run: true, label: "Runnable: N+1 vs batch with a fake async DB (pure JS)", code: `// A fake async DB that counts round trips (each costs ~1 ms on a real network)
let roundTrips = 0;
const users = new Map([[1, "Priya"], [2, "Arjun"], [3, "Mei"]]);
const db = {
  async userById(id) { roundTrips++; return users.get(id); },
  async usersByIds(ids) { roundTrips++; return ids.map((id) => [id, users.get(id)]); },
};
const tasks = [1, 2, 3, 1, 2, 3, 1, 2].map((a, i) => ({ id: i + 1, assignee_id: a }));

async function nPlusOne() {
  roundTrips = 0;
  for (const t of tasks) t.assignee = await db.userById(t.assignee_id);
  return roundTrips;
}
async function batched() {
  roundTrips = 0;
  const ids = [...new Set(tasks.map((t) => t.assignee_id))];
  const byId = new Map(await db.usersByIds(ids));
  for (const t of tasks) t.assignee = byId.get(t.assignee_id);
  return roundTrips;
}
nPlusOne().then((n) => {
  console.log("N+1 round trips: " + n + " for " + tasks.length + " tasks");
  return batched();
}).then((n) => console.log("batched round trips: " + n + " (assignee of task 4: " + tasks[3].assignee + ")"));`,
          output: `N+1 round trips: 8 for 8 tasks
batched round trips: 1 (assignee of task 4: Priya)`,
          note: "Plus the one query that loaded the tasks: N+1 = 9 here, batch = 2. <code>Promise.all</code> over the 8 lookups would run them in parallel, but it's still 8 queries and 8 pool connections busy at once; batching removes them." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Template literals with user input in SQL (\"it's only an internal id\").",
          "Trying to parameterize a column name in ORDER BY; use an allow-list map instead.",
          "Querying inside a loop or <code>.map()</code>, or lazy-loading relations in an ORM loop.",
          "A pool per request, or a new <code>Client</code> per query: connection storms.",
          "Pool max × instances larger than the database's connection limit.",
        ] },
        { type: "interviewer", level: "Beginner", priority: "Must know", q: "How do you prevent SQL injection in a Node.js API?",
          short: `<p>Always use parameterized queries: placeholders in the SQL, values passed separately, so the database never parses input as SQL. ORMs and query builders do this by default, but I'm careful with their raw-query methods. Where input decides an identifier, like a sort column, I map it through an allow-list. On top: validate input at the edge and give the database user least privilege, so even a mistake can't drop tables. Escaping by hand is a last resort.</p>`,
          wrong: `<p>"Validate and escape input" or "use an ORM so it's impossible". Validation helps but isn't the fix; ORMs have raw escape hatches. And <code>prepare()</code> on a concatenated string protects nothing.</p>`,
          followup: "How do you safely let the client choose the sort column?" },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "What is the N+1 query problem and how do you fix it?",
          short: `<p>Loading a list with one query and then running one more query per item for related data: 1 + N round trips, so latency grows with page size. It's common with ORM lazy loading and with GraphQL resolvers. Fixes: fetch it in one query with a JOIN, or batch the related ids into one <code>WHERE id IN (…)</code> query (DataLoader does this per request), or use the ORM's eager loading. I spot it by logging query counts per request or in APM traces: a request with 50 near-identical queries.</p>`,
          wrong: `<p>"Use Promise.all to run them in parallel." Faster wall-clock maybe, but still N queries, N connections from the pool and N times the database load.</p>` },
        { type: "bughunt", html: "TaskFlow's \"who's on each task\" endpoint. Find the security bug and the performance bug.",
          code: `app.get("/v1/tasks/with-assignees", async (req, res) => {
  const sort = req.query.sort ?? "id";
  const tasks = db.prepare(\`SELECT * FROM tasks ORDER BY \${sort} LIMIT 50\`).all();
  for (const t of tasks) {
    t.assignee = db.prepare("SELECT name FROM users WHERE id = ?").get(t.assignee_id)?.name ?? null;
  }
  res.json({ data: tasks });
});`,
          hint: "Which value from the request ends up inside SQL text? How many queries for 50 tasks?",
          answer: `<p><b>Injection:</b> <code>sort</code> goes straight into the SQL. <code>?sort=(SELECT …)</code> and similar payloads run attacker SQL. Column names can't be <code>?</code> parameters, so use an allow-list: <code>const ORDER = { id: "id", newest: "created_at DESC" }</code>, 422 on anything else. <b>N+1:</b> 1 + 50 queries. Use <code>SELECT t.*, u.name AS assignee FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id ORDER BY … LIMIT 50</code>. (Also: this belongs in the repository, not a route.)</p>` },
        { type: "exercise", kind: "guided", title: "Safe sorting", html: `<p>Add <code>?sort=newest|oldest</code> to TaskFlow's list. Write <code>orderBy(sort)</code> that returns a SQL fragment from an allow-list or throws a <code>ValidationError</code>. Where should it live: validation, service or repository?</p>`,
          solution: `// validation.js: parse the public value
const SORTS = ["newest", "oldest"];
if (query.sort !== undefined && !SORTS.includes(query.sort)) errors.push({ field: "sort", message: "must be newest or oldest" });
// sqlite-repository.js: map the safe value to SQL (only the repo knows column names)
const ORDER_BY = { newest: "id DESC", oldest: "id ASC" };
const sql = \`SELECT * FROM tasks WHERE id > ? ORDER BY \${ORDER_BY[sort ?? "oldest"]} LIMIT ?\`;
// Validation rejects bad input at the edge; the repository owns the SQL. (Cursor paging with DESC needs id < ?, not id > ?.)` },
        { type: "exercise", kind: "independent", title: "Size the pool", html: `<p>TaskFlow will run 6 API instances and 2 queue workers against Postgres with <code>max_connections = 100</code>, and you want 10 connections spare for admins and migrations. What <code>max</code> do you set per process? What happens when all pool connections are busy, and which <code>pg.Pool</code> option stops requests from waiting forever?</p>`,
          solution: `<p>(100 − 10) / 8 processes ≈ 11, so <code>max: 10</code> or <code>11</code> per process. When all are busy, new <code>query()</code> calls wait in the pool's queue; set <code>connectionTimeoutMillis</code> so they fail fast instead of hanging, and return 503. If that's not enough, put a pooler like PgBouncer in front, or reduce time each request holds a connection (no HTTP calls inside transactions).</p>` },
        { type: "quiz", questions: [
          { q: "Which is safe?", options: ["prepare(`… WHERE id = ${id}`)", "prepare('… WHERE id = ?').get(id)", "prepare('… WHERE id = ' + Number(id))", "Escaping quotes with replace()"], answer: 1, explain: "Placeholder + separate value. Number() happens to be safe for numbers but it's a habit that fails on strings." },
          { q: "Can <code>ORDER BY ?</code> take a column name as a parameter?", options: ["Yes", "No: parameters are values, not identifiers", "Only in Postgres", "Only with an ORM"], answer: 1, explain: "Use an allow-list map for identifiers." },
          { q: "20 tasks, assignee loaded per task. Query count?", options: ["1", "2", "20", "21"], answer: 3, explain: "1 for the list + 20 for assignees = N+1." },
          { q: "Why pool database connections?", options: ["Encryption", "Opening connections is expensive and the DB limits how many it accepts", "To cache results", "Pools make queries parameterized"], answer: 1, explain: "Reuse a few warm connections; cap total load." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Parameterized queries always; allow-lists for identifiers.",
          "prepare() on a concatenated string is still injectable.",
          "N+1 = one query per list item; fix with JOIN, IN-batching or eager loading.",
          "Promise.all doesn't fix N+1; it just runs N queries at once.",
          "Pool size = DB limit ÷ processes, with headroom; always release connections.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Show a SQL injection and its parameterized fix",
          "Build a safe IN (?, ?, …) list and a safe ORDER BY",
          "Spot and fix N+1 in a loop or ORM relation",
          "Pick a pool size and explain pool exhaustion",
        ] },
        { type: "refs", links: [
          { title: "OWASP: SQL Injection Prevention Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html" },
          { title: "node-postgres: Queries (parameterized)", url: "https://node-postgres.com/features/queries" },
          { title: "node-postgres: Pooling", url: "https://node-postgres.com/features/pooling" },
          { title: "PostgreSQL: max_connections", url: "https://www.postgresql.org/docs/current/runtime-config-connection.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "migrations-sqlite-repo",
      title: "Migrations and Project B on SQLite",
      priority: "Should know",
      crash: false,
      minutes: 15,
      blocks: [
        { type: "predict", question: "You need a <code>due_date</code> column. Migration <code>001_create_tasks.sql</code> is already applied in production. What do you do?",
          code: `migrations/
  001_create_tasks.sql          ← applied in prod
  002_tasks_status_index.sql    ← applied in prod`,
          options: ["Edit 001 to add the column", "Add 003_add_due_date.sql with ALTER TABLE", "Drop the table and recreate it", "Add the column by hand in production"], answer: 1,
          explain: `Applied migrations are history: production recorded 001 as done and will never run it again, so editing it only changes new environments, and dev and prod drift apart. Always add a new migration. Manual changes in production are the drift migrations exist to prevent.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Code is versioned in git; the database schema must be too. Migrations make every environment (laptops, CI, staging, production) reach the same schema by running the same ordered scripts. Interviewers ask how you change a schema without downtime, and how you roll back.</p>` },
        { type: "text", html: `<p>A <b>migration</b> is a versioned script that changes the schema (or data) from one version to the next. A migration tool:</p>
          <ol><li>Keeps a table of applied migrations (TaskFlow: <code>schema_migrations</code>).</li>
          <li>On deploy or startup, runs pending files in order, each in a transaction where the database allows (Postgres and SQLite support transactional DDL; MySQL mostly doesn't).</li>
          <li>Records each one as applied.</li></ol>
          <p>Real tools: Knex, node-pg-migrate, Prisma Migrate, Drizzle Kit, Flyway. TaskFlow's runner is about 20 lines in <code>src/db.js</code> to show the mechanism.</p>
          <p><b>Zero-downtime changes</b> use <b>expand → migrate → contract</b>: add the new column (nullable or with a default) while old code still runs; deploy code that writes both; backfill; switch reads; only later drop the old column. Old and new app versions run side by side during a deploy, so each migration must work with both.</p>
          <p><b>Rollbacks:</b> "down" migrations exist, but dropping a column loses data. Many teams roll <i>forward</i> with a new fixing migration instead, and keep backups.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Migrations are like versioned <code>localStorage</code> upgrades: "if the stored state is v1, convert to v2". Or git commits for the schema: ordered, never rewritten once shared. <b>Where it breaks:</b> a bad frontend release is fixed by shipping new JS; a bad migration may have already changed millions of rows, and the old and new app versions both talk to the same database during a deploy.</p>` },
        { type: "stepper", title: "Startup: openDb() applies pending migrations", note: "What src/db.js does on a database that has only migration 001.",
          steps: [
            { label: "Open file + tracking table", html: "<code>new DatabaseSync('taskflow.db')</code>, then <code>CREATE TABLE IF NOT EXISTS schema_migrations</code>.", lanes: { files: ["001_create_tasks.sql", "002_tasks_status_index.sql"], schema_migrations: ["001 ✓"], database: ["tasks"] } },
            { label: "Find pending", html: "Read the folder, sort by name, skip names already in <code>schema_migrations</code>. Pending: 002.", lanes: { files: ["001 (skip)", "▶ 002"], schema_migrations: ["001 ✓"], database: ["tasks"] } },
            { label: "BEGIN + run 002", html: "<code>BEGIN; CREATE INDEX idx_tasks_status_id …</code>", lanes: { files: ["▶ 002"], schema_migrations: ["001 ✓"], database: ["tasks", "+ index (uncommitted)"] } },
            { label: "Record + COMMIT", html: "Insert <code>002_tasks_status_index.sql</code> into <code>schema_migrations</code> in the same transaction, then COMMIT. If the SQL failed, ROLLBACK and the server exits 1 (fail fast, Chapter 7).", lanes: { files: ["done"], schema_migrations: ["001 ✓", "002 ✓"], database: ["tasks", "idx_tasks_status_id"] } },
            { label: "Serve traffic", html: "Only now does <code>server.js</code> call <code>listen()</code>. With many instances, run migrations once as a deploy step instead, so instances don't race.", lanes: { files: [], schema_migrations: ["001 ✓", "002 ✓"], database: ["ready"], server: ["listen(3000)"] } },
          ] },
        { type: "code", lang: "sql", label: "project/api/migrations/001_create_tasks.sql + 002_tasks_status_index.sql", code: `CREATE TABLE tasks (
  id         INTEGER PRIMARY KEY,
  title      TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  status     TEXT    NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 002: GET /v1/tasks?status=…&cursor=… filters by status and pages by id
CREATE INDEX idx_tasks_status_id ON tasks (status, id);`,
          note: "The CHECK constraints repeat the validation rules from Chapter 7 on purpose: validation gives friendly 422s, constraints guard the data if any code path forgets. Columns use <code>snake_case</code> (SQL convention); the repository maps them to <code>camelCase</code> for JSON." },
        { type: "code", lang: "node", label: "project/api/src/db.js: open + migrate", code: `import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";

const MIGRATIONS = new URL("../migrations/", import.meta.url);

// Opens SQLite and applies pending migrations (files run once, in name order, each in a transaction).
// ponytail: node:sqlite is synchronous (blocks the event loop per query); fine for one small DB, use Postgres + an async pool in production.
export function openDb(path = ":memory:") {
  const db = new DatabaseSync(path); // foreign keys are enforced by default in node:sqlite
  db.exec("PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
  const done = new Set(db.prepare("SELECT name FROM schema_migrations").all().map((r) => r.name));
  for (const name of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    db.exec("BEGIN");
    try {
      db.exec(readFileSync(new URL(name, MIGRATIONS), "utf8"));
      db.prepare("INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)").run(name, new Date().toISOString());
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw new Error(\`Migration \${name} failed: \${err.message}\`, { cause: err });
    }
  }
  return db;
}`,
          note: "<code>WAL</code> (write-ahead logging) lets readers keep reading while one writer writes. Sync file reads are fine here: this runs once at startup, before the server accepts requests (Chapter 2's rule is about the request path)." },
        { type: "code", lang: "node", label: "project/api/src/tasks/sqlite-repository.js: same interface as the Map repo", code: `// Same methods as createInMemoryTaskRepo, backed by SQLite. Parameterized SQL only: values never go into the SQL string.
export function createSqliteTaskRepo(db) {
  const toTask = (r) => (r ? { id: r.id, title: r.title, status: r.status, createdAt: r.created_at } : null);
  const q = {
    insert: db.prepare("INSERT INTO tasks (title, status) VALUES (?, ?) RETURNING *"),
    byId: db.prepare("SELECT * FROM tasks WHERE id = ?"),
    page: db.prepare("SELECT * FROM tasks WHERE id > ? ORDER BY id LIMIT ?"),
    pageByStatus: db.prepare("SELECT * FROM tasks WHERE status = ? AND id > ? ORDER BY id LIMIT ?"),
    update: db.prepare("UPDATE tasks SET title = coalesce(?, title), status = coalesce(?, status) WHERE id = ? RETURNING *"),
    remove: db.prepare("DELETE FROM tasks WHERE id = ?"),
  };
  return {
    async create({ title, status }) { return toTask(q.insert.get(title, status)); },
    async findById(id) { return toTask(q.byId.get(id)); },
    async list({ status, afterId = 0, limit }) {
      const rows = status ? q.pageByStatus.all(status, afterId, limit) : q.page.all(afterId, limit);
      return rows.map(toTask);
    },
    async update(id, { title = null, status = null }) { return toTask(q.update.get(title, status, id)); },
    async remove(id) { return q.remove.run(id).changes > 0; },
  };
}`,
          note: "Walkthrough: statements are prepared once, when the repo is created. <code>RETURNING *</code> (SQLite 3.35+, Postgres) gives back the written row in the same statement. <code>coalesce(?, title)</code> keeps the old value when the patch leaves a field out. Methods stay <code>async</code> even though node:sqlite is sync, so the service doesn't change, and a Postgres repo can drop in later. No service, controller or route file changed in this chapter: that's the Chapter 7 seam paying off." },
        { type: "code", lang: "node", label: "persist.mjs (project/api): tasks survive a restart", code: `import { openDb } from "./src/db.js";
import { createSqliteTaskRepo } from "./src/tasks/sqlite-repository.js";

const db = openDb("taskflow-demo.db");
const repo = createSqliteTaskRepo(db);
await repo.create({ title: \`Run at \${process.argv[2] ?? "?"}\`, status: "todo" });
console.log((await repo.list({ limit: 10 })).map((t) => \`\${t.id}:\${t.title}\`));
console.log(db.prepare("SELECT name FROM schema_migrations").all().map((r) => r.name));

// $ node --no-warnings persist.mjs first
// $ node --no-warnings persist.mjs second`,
          output: `[ '1:Run at first' ]
[ '001_create_tasks.sql', '002_tasks_status_index.sql' ]
[ '1:Run at first', '2:Run at second' ]
[ '001_create_tasks.sql', '002_tasks_status_index.sql' ]`,
          note: "The second process sees the first one's task: that's what the in-memory Map couldn't do (Chapter 7's CLI exercise). Migrations ran once; on the second start both were already recorded. <code>server.js</code> now opens <code>config.dbPath</code> (env <code>DB_PATH</code>, default <code>taskflow.db</code>, git-ignored). <code>node smoke.mjs</code> runs all 15 API calls against SQLite in memory, and <code>node smoke.mjs memory</code> against the Map repo; both print identical responses." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Editing a migration that already ran somewhere: environments drift silently.",
          "Renaming or dropping a column in the same deploy as the code change: old instances crash mid-deploy.",
          "Running migrations from every instance at startup at the same time (races); use a deploy step or a lock.",
          "Adding a NOT NULL column without a default to a big table.",
          "No backup before a destructive migration.",
        ] },
        { type: "interviewer", level: "Senior", priority: "Should know", q: "How do you rename a column on a busy production table without downtime?",
          short: `<p>Not in one step, because during a rolling deploy old and new code run at the same time. Expand: add the new column. Deploy code that writes both columns and reads the old one. Backfill the new column in batches (small transactions, so locks stay short). Deploy code that reads the new column. Contract: once no running version uses the old column, drop it in a later migration. Each step is backward compatible, so any deploy can be rolled back. On huge tables I check whether the DDL takes a heavy lock and use the database's online options.</p>`,
          wrong: `<p>"<code>ALTER TABLE … RENAME COLUMN</code> in a migration and deploy." The instant it runs, every old instance still querying the old name starts throwing errors.</p>` },
        { type: "exercise", kind: "guided", title: "Add due dates", html: `<p>Write <code>migrations/003_add_due_date.sql</code> adding a nullable <code>due_date TEXT</code>, then update <code>toTask</code> and the insert in the repository. Run <code>persist.mjs</code> against an existing DB file: what does <code>schema_migrations</code> show?</p>`,
          solution: `-- 003_add_due_date.sql
ALTER TABLE tasks ADD COLUMN due_date TEXT; -- nullable: existing rows get NULL, no backfill needed
// repository: toTask adds dueDate: r.due_date
// insert: "INSERT INTO tasks (title, status, due_date) VALUES (?, ?, ?) RETURNING *" with dueDate ?? null
// schema_migrations now lists 001, 002, 003; only 003 ran on this start.` },
        { type: "exercise", kind: "independent", title: "Postgres repository sketch", html: `<p>Write <code>createPgTaskRepo(pool)</code> with the same five methods using <code>pg</code> (<code>$1</code> placeholders, <code>rows</code>, <code>rowCount</code>). Which lines in TaskFlow change to use it, and which don't change at all?</p>`,
          solution: `<pre><code>export function createPgTaskRepo(pool) {
  const toTask = (r) =&gt; (r ? { id: r.id, title: r.title, status: r.status, createdAt: r.created_at.toISOString() } : null);
  return {
    async create({ title, status }) {
      const { rows } = await pool.query("INSERT INTO tasks (title, status) VALUES ($1, $2) RETURNING *", [title, status]);
      return toTask(rows[0]);
    },
    async findById(id) { return toTask((await pool.query("SELECT * FROM tasks WHERE id = $1", [id])).rows[0]); },
    async list({ status, afterId = 0, limit }) {
      const { rows } = await pool.query(
        "SELECT * FROM tasks WHERE ($1::text IS NULL OR status = $1) AND id &gt; $2 ORDER BY id LIMIT $3",
        [status ?? null, afterId, limit]);
      return rows.map(toTask);
    },
    async update(id, { title = null, status = null }) {
      const { rows } = await pool.query(
        "UPDATE tasks SET title = coalesce($1, title), status = coalesce($2, status) WHERE id = $3 RETURNING *",
        [title, status, id]);
      return toTask(rows[0]);
    },
    async remove(id) { return (await pool.query("DELETE FROM tasks WHERE id = $1", [id])).rowCount &gt; 0; },
  };
}</code></pre><p>Only the composition (<code>server.js</code>: create the pool, pass <code>createPgTaskRepo(pool)</code>) and the migrations' SQL dialect change (<code>id BIGINT GENERATED ALWAYS AS IDENTITY</code>, <code>created_at TIMESTAMPTZ DEFAULT now()</code>). Service, controller, routes and errors stay the same.</p>` },
        { type: "quiz", questions: [
          { q: "Where does a migration tool record what has run?", options: ["In git", "In a table in the database", "In package.json", "In memory"], answer: 1, explain: "e.g. schema_migrations; each database knows its own state." },
          { q: "First step of expand/contract for a column rename?", options: ["Drop the old column", "Add the new column", "Rename in place", "Stop the app"], answer: 1, explain: "Expand first; contract (drop) only when no running code uses the old one." },
          { q: "Why does the SQLite repo keep async methods?", options: ["node:sqlite requires it", "Same interface as other repos, so the service doesn't change", "It makes queries non-blocking", "Express needs it"], answer: 1, explain: "async here doesn't make the sync driver non-blocking; it keeps the seam stable." },
          { q: "Why duplicate validation rules as CHECK constraints?", options: ["Speed", "The database guards data even if a code path skips validation", "Express needs it", "They replace validation"], answer: 1, explain: "Validation = friendly errors; constraints = last line of defence." },
        ] },
        { type: "list", style: "takeaways", title: "Key takeaways", items: [
          "Schema changes are versioned migrations, applied in order and recorded in the DB.",
          "Never edit an applied migration; add a new one.",
          "Zero-downtime: expand → migrate → contract; old and new code share the DB during deploys.",
          "Constraints back up validation; the repository maps snake_case rows to camelCase objects.",
          "The Chapter 7 repository seam let us swap Map → SQLite in one new file plus wiring.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Explain how a migration runner decides what to run",
          "Write a new migration instead of editing an old one",
          "Describe expand/contract for a rename",
          "Run project/api on SQLite and show data surviving a restart",
          "Swap repositories in createApp without touching the service",
        ] },
        { type: "refs", links: [
          { title: "Node.js: SQLite (DatabaseSync, StatementSync)", url: "https://nodejs.org/api/sqlite.html" },
          { title: "SQLite: ALTER TABLE", url: "https://www.sqlite.org/lang_altertable.html" },
          { title: "SQLite: RETURNING clause", url: "https://www.sqlite.org/lang_returning.html" },
          { title: "SQLite: Write-Ahead Logging", url: "https://www.sqlite.org/wal.html" },
          { title: "PostgreSQL: ALTER TABLE", url: "https://www.postgresql.org/docs/current/sql-altertable.html" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "Database vs driver vs ORM?", a: "DBMS stores and queries data (Postgres, SQLite). Driver talks to it from Node (<code>pg</code>, <code>node:sqlite</code>). ORM/query builder generates SQL and maps rows to objects (Prisma, Drizzle, Knex)." },
    { q: "INNER vs LEFT JOIN?", a: "INNER keeps only matching rows; LEFT keeps every left row, NULLs where nothing matches." },
    { q: "Foreign key?", a: "Column whose value must exist as a key in another table (or be NULL). SQLite enforces only when enabled; node:sqlite enables it by default." },
    { q: "What is an index, and its cost?", a: "Sorted structure (B-tree) for fast lookups. Costs write speed and storage." },
    { q: "Leftmost prefix rule?", a: "Index (a, b) helps filters on a, or a and b; not b alone." },
    { q: "How do you check whether a query uses an index?", a: "SQLite: <code>EXPLAIN QUERY PLAN</code> (SCAN vs SEARCH USING INDEX). Postgres: <code>EXPLAIN</code>/<code>EXPLAIN ANALYZE</code> (Seq Scan vs Index Scan)." },
    { q: "ACID?", a: "Atomicity (all or nothing), Consistency (constraints hold), Isolation (no half-done work visible), Durability (committed survives crashes)." },
    { q: "Postgres default isolation level?", a: "Read Committed. (MySQL InnoDB: Repeatable Read.)" },
    { q: "Lost update: three fixes?", a: "Atomic SQL (<code>SET x = x + 1</code>), optimistic locking (version column, 0 rows → 409), pessimistic <code>SELECT … FOR UPDATE</code>." },
    { q: "Transactions with pg.Pool?", a: "<code>const c = await pool.connect()</code>; BEGIN/…/COMMIT on c; ROLLBACK in catch; <code>c.release()</code> in finally." },
    { q: "Prevent SQL injection?", a: "Parameterized queries; allow-lists for identifiers; least-privilege DB user. prepare() on a concatenated string doesn't help." },
    { q: "N+1 problem?", a: "1 query for a list + 1 per item. Fix: JOIN, <code>IN (…)</code> batching (DataLoader), eager loading." },
    { q: "Why a connection pool, and how big?", a: "Connections are expensive and limited. Size ≈ (DB max_connections − headroom) ÷ processes; pg default max 10." },
    { q: "Migration?", a: "Versioned schema-change script, run in order, recorded in a table. Never edit applied ones." },
    { q: "Expand/contract?", a: "Zero-downtime schema change: add new → write both → backfill → read new → drop old later." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "What's the difference between a primary key and a foreign key?",
      short: `<p>A primary key uniquely identifies each row in its table, like <code>tasks.id</code>; it's unique, not null, and indexed automatically. A foreign key is a column in another table that must refer to an existing primary key, like <code>tasks.assignee_id → users.id</code>; the database rejects tasks pointing at a user that doesn't exist, and you choose what happens on delete (restrict, cascade, set null). Foreign key columns usually need their own index.</p>` },
    { level: "Beginner", priority: "Must know", q: "How do you protect a Node API from SQL injection?",
      short: `<p>Parameterized queries everywhere: placeholders like <code>?</code> or <code>$1</code> and values passed separately, so input is never parsed as SQL. Allow-lists for anything that must be an identifier, such as a sort column. Careful with ORM raw-query methods. Plus input validation and a least-privilege database user as defence in depth.</p>` },
    { level: "Intermediate", priority: "Must know", q: "SQL or NoSQL for TaskFlow? Defend your choice.",
      short: `<p>SQL, here. The data is relational (users, projects, tasks, comments, tags), we need joins, constraints like "assignee must exist", and transactions for "complete task + log activity". Postgres also handles JSON columns for flexible bits. I'd consider a document store like MongoDB when data is naturally a self-contained document read and written as a whole, the schema varies a lot per record, or for specific scale patterns. The deciding factors are access patterns and consistency needs, not hype. Chapter 9 covers the Mongo side.</p>`,
      wrong: `<p>"NoSQL because it scales" or "SQL because it's faster". Both scale with the right design; the data shape and consistency needs decide.</p>` },
    { level: "Intermediate", priority: "Must know", q: "A list endpoint takes 2 seconds in production but 20 ms locally. Walk me through it.",
      short: `<p>Production has more data, so I suspect the query plan. I'd check request traces or query logs to see how many queries run (N+1?) and which is slow, then <code>EXPLAIN ANALYZE</code> it with production-like parameters: a sequential scan on a big table, a sort without an index, or a large <code>OFFSET</code>. Fixes: a composite index matching filter + order, keyset pagination, a JOIN or batching instead of per-row queries, fewer columns. I also check pool waits: if the pool is exhausted, requests queue before the query even starts. Measure again after.</p>` },
    { level: "Intermediate", priority: "Should know", q: "Why does async/await not make node:sqlite queries non-blocking?",
      short: `<p><code>DatabaseSync</code> runs each query synchronously on the main thread; wrapping it in an <code>async</code> function only wraps the already-computed result in a promise. A slow query still blocks the event loop for its whole duration. For a small local DB that's fine. For heavy queries you'd use an async driver for a server database (the wait happens on the network, not the CPU), or move SQLite work to a worker thread.</p>`,
      wrong: `<p>"It's async, so it runs on another thread." async/await never moves work off the main thread.</p>` },
    { level: "Senior", priority: "Must know", q: "Explain transaction isolation levels and when you'd change Postgres's default.",
      short: `<p>Isolation decides what concurrent transactions can see. Read Committed (Postgres default) sees only committed data, but each statement gets a fresh snapshot, so two reads in one transaction can differ and read-modify-write in app code can lose updates. Repeatable Read uses one snapshot for the whole transaction; in Postgres, a concurrent update to the same row raises a serialization error you must retry. Serializable guarantees the result equals some serial order, at the cost of more retries. I usually stay on Read Committed and use atomic updates, conditional <code>WHERE</code>, <code>FOR UPDATE</code> or constraints; I'd raise the level for multi-row invariants (like "at most 3 tasks in progress per user") and add retry logic for serialization failures.</p>` },
    { level: "Senior", priority: "Should know", q: "Your Node service runs on 30 pods and Postgres hits 'too many connections'. What's happening and what do you do?",
      short: `<p>Each pod has its own pool, so total = pods × pool max, plus workers and cron jobs; 30 × 10 = 300 exceeds a default <code>max_connections</code> of 100. Options: reduce pool size per pod (most requests don't need 10), put a connection pooler like PgBouncer in transaction mode in front, shorten connection hold time (no external calls inside transactions, release in <code>finally</code>, statement timeouts), and set <code>connectionTimeoutMillis</code> so overload fails fast with 503 instead of piling up. Raising <code>max_connections</code> alone costs database memory and rarely fixes the cause.</p>` },
  ],
});
