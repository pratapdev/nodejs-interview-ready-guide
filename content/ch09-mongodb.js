// Chapter 09 — MongoDB & Mongoose Lab
COURSE.register({
  id: "ch09",
  title: "MongoDB & Mongoose Lab",
  priority: "Should know",
  ticket: `<p><b>From:</b> Priya · <b>To:</b> you · <b>Ticket:</b> TF-109</p>
    <p>TaskFlow stays on SQL. But the acquisition we just closed, <b>NoteHub</b>, runs on MongoDB + Mongoose, and next sprint you'll own its API too. Before then: (1) tell me when <i>you</i> would choose Mongo over Postgres, with reasons I can repeat to the CTO; (2) NoteHub embeds every comment and activity entry inside the note document, and big notes are getting slow. Review that design; (3) their list endpoint scans the whole collection, so propose an index; (4) their login does <code>User.findOne({ email: req.body.email, password: … })</code>. Security says that's a NoSQL injection. Explain it and fix it.</p>`,
  intro: `<p>Many Node job descriptions list MongoDB, and interviewers love "SQL or NoSQL?". This chapter is a <b>lab</b>: you learn the document model, schema design (embed or reference), indexes, Mongoose schemas and NoSQL injection, using TaskFlow-shaped examples. MongoDB is a separate server, so Mongo/Mongoose code here is <b>reference code</b>, clearly labelled and not run in this course; every runnable block is plain JavaScript that models the idea and was run in Node 22.23.4 with real output. TaskFlow's own API stays on SQLite (Chapter 8).</p>`,
  lessons: [
    // ───────────────────────── Lesson 1
    {
      id: "documents-vs-rows",
      title: "Documents vs rows: when to choose MongoDB",
      priority: "Must know",
      crash: true,
      minutes: 15,
      blocks: [
        { type: "predict", question: "NoteHub's PM says: \"MongoDB is schemaless, so we don't need to design a schema.\" What's the best response?",
          code: `// Two documents in the same "notes" collection
{ _id: 1, title: "Kickoff", tags: ["q1"] }
{ _id: 2, titel: "Retro", tags: "q2" }`,
          options: ["Correct: Mongo accepts both, so no schema work is needed", "Mongo rejects document 2", "Mongo accepts both, but the app now has an implicit schema with bugs: a typo field and a string where an array was expected", "Mongo auto-fixes the field name"], answer: 2,
          explain: `MongoDB doesn't force a schema by default (you <i>can</i> add <code>$jsonSchema</code> validation), so both inserts succeed. But your code still expects <code>title</code> and an array of tags. "Schemaless" really means <b>schema-on-read</b>: the schema lives in your code, and inconsistencies show up as runtime bugs. That's why teams add Mongoose schemas or database validation (lesson 4).` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>"When would you choose MongoDB over PostgreSQL?" is one of the most common Node interview questions. A weak answer is "Mongo is faster and scales better". A strong answer talks about data shape, access patterns, consistency needs and team skills, and admits that Postgres is a fine default for most CRUD apps.</p>` },
        { type: "text", html: `<p>MongoDB is a <b>document database</b>. Vocabulary mapped to SQL:</p>
          <ul><li><b>Document</b> ≈ row, but a document is a JSON-like object (stored as <b>BSON</b>, binary JSON with extra types like <code>ObjectId</code> and <code>Date</code>). It can contain nested objects and arrays.</li>
          <li><b>Collection</b> ≈ table, but documents in it don't have to share fields.</li>
          <li><b><code>_id</code></b> ≈ primary key. Every document has one; by default an <b>ObjectId</b> (12 bytes, roughly time-ordered).</li>
          <li>No JOIN in the everyday sense. You either <b>embed</b> related data inside the document or <b>reference</b> it by id and do a second query (or an aggregation <code>$lookup</code>). Lesson 2.</li>
          <li>One document has a <b>16 MB</b> size limit.</li></ul>
          <p><b>Where Mongo fits well:</b> data that is naturally a tree read as a whole (a note with its blocks, a product with variant-specific attributes), fields that vary per record, and teams that want to store what the API returns. <b>Where Postgres fits better:</b> many relationships queried in many directions, reporting with joins and aggregates, strict constraints (foreign keys, unique across tables), and multi-row transactions as the normal case.</p>
          <p>Both have grown toward each other: MongoDB has multi-document ACID transactions (they need a replica set or sharded cluster) and optional schema validation; Postgres has <code>JSONB</code> columns with indexes. So the honest answer is about <b>defaults and trade-offs</b>, not "can/can't".</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A Mongo document is like the JSON your React/Angular component receives from <code>GET /notes/1</code>: already shaped for the screen. A relational schema is like a normalised NgRx/Redux store with entities by id. <b>Where it breaks:</b> in the browser you can reshape data freely each render; in a database the shape you choose decides which queries are cheap forever, and copies you embed must be kept in sync by your code.</p>` },
        { type: "diagram", html: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:.9em">
<div><b>SQL: three tables, joined on read</b><pre style="white-space:pre-wrap">notes(id, title)
comments(id, note_id → notes.id, text)
users(id, name)</pre></div>
<div><b>Mongo: one document, read in one go</b><pre style="white-space:pre-wrap">{ _id, title,
  author: { _id, name },
  comments: [ { by, text } ] }</pre></div></div>`,
          caption: "The same note modelled two ways. SQL splits data by entity and joins at read time; MongoDB often stores the data shaped like the screen that reads it, so the common read is a single document fetch, and the cost moves to writes (keeping copies in sync) and to queries that cut across documents." },
        { type: "code", run: true, lang: "js", label: "Same task, two shapes (plain JS model of both designs)", code: `const user = { _id: "u1", name: "Priya" };
// Document shape: assignee copied in, comments embedded
const doc = { _id: "t1", title: "Fix login", assignee: { _id: user._id, name: user.name },
  comments: [{ by: "Arjun", text: "Repro on Safari" }] };
// Relational shape: rows that point at each other by id
const tasks = [{ id: "t1", title: "Fix login", assigneeId: "u1" }];
const users = [user];
const row = tasks[0];
console.log("doc read:", doc.title, "->", doc.assignee.name);
console.log("join read:", row.title, "->", users.find((u) => u._id === row.assigneeId).name);
user.name = "Priya S.";
console.log("after rename, doc says:", doc.assignee.name, "| join says:", users.find((u) => u._id === row.assigneeId).name);`,
          output: `doc read: Fix login -> Priya
join read: Fix login -> Priya
after rename, doc says: Priya | join says: Priya S.` },
        { type: "text", html: `<p>The last line is the whole trade-off in one picture: the document read is one lookup, but the copied name is now stale. Real-world, teams either accept slightly stale copies (display names), update copies in a background job, or store only the id and look it up.</p>` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          `Saying "Mongo is schemaless, so no design is needed". The schema moves into your code and your indexes.`,
          `Choosing Mongo "because it scales" for a small relational app. Postgres handles a very large amount of traffic on one machine, and sharding has its own costs.`,
          `Modelling Mongo exactly like SQL tables (one collection per entity, references everywhere), then doing many round trips per screen.`,
          `Claiming "Mongo has no transactions". Multi-document transactions exist (replica set required); they're just not the default design tool.`,
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "When would you choose MongoDB over PostgreSQL?",
          short: `<p>I start from the data and the queries. If records are naturally self-contained documents read as a whole, their fields vary a lot, and I rarely query across them in many directions, Mongo fits: one read per screen and flexible shape. If the data is highly relational, needs joins and reporting, or invariants across rows and tables enforced by the database, I pick Postgres, which is also my default for typical CRUD. Postgres <code>JSONB</code> covers the "some flexible fields" case. Team experience and the hosting we already run matter too.</p>`,
          wrong: `<p>"Mongo is faster and scales horizontally, SQL doesn't." Speed depends on the query and indexes; Postgres scales a long way vertically and with read replicas.</p>`,
          followup: `<p>"What do you lose with Mongo?" Database-enforced foreign keys, easy ad-hoc joins, and by-default multi-document atomicity; you design around them.</p>` },
        { type: "exercise", kind: "guided", title: "Classify three features", html: `<p>For each TaskFlow/NoteHub feature, say Mongo-friendly, SQL-friendly or either, and one reason: (a) a note editor with nested blocks of different types (text, checklist, image); (b) a monthly report "hours logged per user per project"; (c) user profile with 0–20 optional settings.</p>`,
          solution: `(a) Mongo-friendly: a tree of varying block types read and saved as one unit.
(b) SQL-friendly: joins + GROUP BY across users, projects and time entries.
(c) Either: Mongo stores optional fields naturally; Postgres can use a JSONB "settings" column.` },
        { type: "exercise", kind: "independent", title: "The CTO answer", html: `<p>Write a 4-sentence answer to Priya's question (1) in the ticket for TaskFlow (tasks, users, projects, comments, activity, reports). Include one thing you'd lose by moving to Mongo.</p>`,
          solution: `TaskFlow's data is relational: tasks belong to projects and users, and we report across them, so joins and GROUP BY are core.
We rely on database constraints (foreign keys, CHECK on status, unique emails) and on transactions for "complete task + write activity".
Postgres JSONB covers the few flexible fields (custom fields per project) without a second database.
Moving to Mongo would lose enforced foreign keys and easy cross-entity reports, so we'd only use it for a document-shaped feature like NoteHub's editor.` },
        { type: "quiz", questions: [
          { q: "What is the MongoDB equivalent of a table?", options: ["Document", "Collection", "Database", "Index"], answer: 1, explain: "A collection holds documents, like a table holds rows." },
          { q: "What's the maximum size of one MongoDB document?", options: ["1 MB", "16 MB", "64 MB", "No limit"], answer: 1, explain: "The BSON document size limit is 16 MB, which matters for unbounded embedded arrays." },
          { q: "Which statement about MongoDB transactions is accurate?", options: ["Mongo has no transactions", "Multi-document ACID transactions exist but need a replica set or sharded cluster", "Every write is a multi-document transaction", "Transactions only work in Mongoose"], answer: 1, explain: "Single-document writes are always atomic; multi-document transactions are available on replica sets and sharded clusters." },
          { q: "\"Schemaless\" in practice means…", options: ["There is no schema anywhere", "The schema lives in application code unless you add validation", "Mongo infers and enforces a schema", "Only strings are stored"], answer: 1, explain: "Schema-on-read: your code expects a shape; Mongoose or $jsonSchema can enforce it." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Document = nested BSON object; collection = group of documents; <code>_id</code> = primary key.",
          "Choose by data shape and access patterns, not by hype about speed.",
          "Embedding makes reads cheap and copies stale; references stay consistent but need more queries.",
          "Mongo has transactions and validation; Postgres has JSONB. The difference is defaults.",
          "Postgres is a safe default for relational CRUD; Mongo shines for self-contained documents.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Map document/collection/_id to row/table/primary key",
          "Give a balanced 60-second SQL vs Mongo answer",
          "Name one thing you lose and one thing you gain with Mongo",
        ] },
        { type: "refs", links: [
          { title: "MongoDB: Documents", url: "https://www.mongodb.com/docs/manual/core/document/" },
          { title: "MongoDB: Limits and thresholds (16 MB BSON)", url: "https://www.mongodb.com/docs/manual/reference/limits/" },
          { title: "MongoDB: Transactions", url: "https://www.mongodb.com/docs/manual/core/transactions/" },
          { title: "PostgreSQL: JSON types", url: "https://www.postgresql.org/docs/current/datatype-json.html" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 2
    {
      id: "embed-vs-reference",
      title: "Embedding vs referencing: schema design by access pattern",
      priority: "Must know",
      crash: true,
      minutes: 18,
      blocks: [
        { type: "predict", question: "NoteHub embeds every activity entry (\"status changed…\", ~90 bytes) in the note document. A busy note gets 300 entries a day. What happens over time?",
          code: `{ _id: "n1", title: "Release plan",
  activity: [ /* grows forever */ ] }`,
          options: ["Nothing, arrays are free", "Each read and write moves an ever-bigger document, and eventually it can hit the 16 MB limit", "Mongo moves the array to another collection automatically", "Mongo deletes old entries"], answer: 1,
          explain: `An <b>unbounded array</b> is the classic Mongo anti-pattern. Every fetch of the note drags the whole history along, updates touch a huge document, array indexes grow, and in the extreme the 16 MB limit stops writes. Embed when the child set is <b>bounded</b> and read with the parent; otherwise reference.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>In SQL, normalisation is the default and you denormalise for speed. In Mongo, you design <b>for the queries</b> from day one. Interviewers check whether you can reason "embed or reference?" with concrete rules, not "it depends" with nothing after it.</p>` },
        { type: "text", html: `<p><b>Embed</b> (put the child inside the parent) when:</p>
          <ul><li>the child is read together with the parent almost always (a note's checklist items);</li>
          <li>the number of children is small and <b>bounded</b> (≤ a few hundred, not "grows forever");</li>
          <li>the child has no life of its own (nobody queries "all checklist items across notes").</li></ul>
          <p><b>Reference</b> (store the id, keep the child in its own collection) when:</p>
          <ul><li>the set is large or unbounded (activity log, comments on a viral note);</li>
          <li>the child is queried on its own ("all comments by Arjun");</li>
          <li>the child is shared by many parents (users referenced by many notes) and changes often.</li></ul>
          <p>Useful in-between patterns: <b>extended reference</b> (store the id plus a few stable fields you display, like <code>{ _id, name }</code>), <b>subset</b> (embed the latest 20 comments, keep all in a separate collection), and <b>bucket</b> (group time-series entries per day per note). A write that changes one document is atomic in Mongo, so embedding also gives you atomic updates of parent + children for free.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>Embedding is like putting child state inside a component (<code>useState</code> holding the full list); referencing is like a shared store keyed by id. You keep local state when only that component uses it and it's small; you move it to a store when many components share it. <b>Where it breaks:</b> a component re-renders in memory for free, while every byte you embed is read from disk and sent over the network on each fetch.</p>` },
        { type: "stepper", title: "Decide: embed or reference? (NoteHub fields)", note: "Ask the questions in order for each child type.",
          steps: [
            { label: "Checklist items", html: "Always shown with the note, ≤ 50 per note, never queried alone → <b>embed</b>.", lanes: { question: ["Read together?", "Bounded?", "Queried alone?"], answer: ["yes", "yes", "no"], decision: ["EMBED"] } },
            { label: "Author", html: "Shared by many notes and the name rarely changes → <b>extended reference</b>: store <code>{ _id, name }</code>, refresh the copy in a background job when a user renames.", lanes: { question: ["Shared?", "Changes often?"], answer: ["yes", "rarely"], decision: ["REFERENCE + copy name"] } },
            { label: "Comments", html: "Shown with the note but can reach thousands, and \"my comments\" is a screen → <b>reference</b> in a <code>comments</code> collection, optionally embed the latest 10 (subset pattern).", lanes: { question: ["Bounded?", "Queried alone?"], answer: ["no", "yes"], decision: ["REFERENCE (+ subset)"] } },
            { label: "Activity", html: "Unbounded, append-only, read rarely → <b>reference</b> (own collection, or buckets per note per day).", lanes: { question: ["Bounded?", "Read with note?"], answer: ["no", "rarely"], decision: ["REFERENCE / bucket"] } },
          ] },
        { type: "code", lang: "node", label: "shape.mjs: the cost of each design (plain JS model, run with node)", code: `const user = { _id: "u1", name: "Priya" };
// Embedded: comments live inside the task document
const embedded = { _id: "t1", title: "Fix login", status: "todo", assignee: { _id: user._id, name: user.name },
  comments: [{ by: "Arjun", text: "Repro on Safari" }] };
// Referenced: comments are their own collection, pointing back with taskId
const tasks = [{ _id: "t1", title: "Fix login", status: "todo", assigneeId: "u1" }];
const comments = [{ _id: "c1", taskId: "t1", by: "Arjun", text: "Repro on Safari" }];
console.log("embedded reads:", 1, "doc ->", embedded.comments.length, "comment");
const t = tasks.find((x) => x._id === "t1");
console.log("referenced reads:", 2, "queries ->", comments.filter((c) => c.taskId === t._id).length, "comment");
// The cost of embedding a copy: renaming the user
user.name = "Priya S.";
console.log("embedded copy is stale:", embedded.assignee.name);
// Unbounded arrays: a busy task with 2,000 activity entries grows one doc forever
const entry = JSON.stringify({ at: new Date(0).toISOString(), by: "bot", text: "status changed from todo to doing" });
console.log("bytes per entry ~", entry.length, "| entries to hit 16 MB ~", Math.floor(16 * 1024 * 1024 / entry.length));`,
          output: `embedded reads: 1 doc -> 1 comment
referenced reads: 2 queries -> 1 comment
embedded copy is stale: Priya
bytes per entry ~ 87 | entries to hit 16 MB ~ 192841`,
          note: "JSON length is only an estimate of BSON size; the point is that an unbounded array has a ceiling, and performance degrades long before it." },
        { type: "code", lang: "js", label: "Reference code (mongosh / driver syntax, not run here): the redesigned NoteHub", code: `// notes: small, embeds bounded children + extended reference + latest comments (subset)
{ _id: ObjectId("…"), title: "Release plan",
  author: { _id: ObjectId("…"), name: "Priya" },
  checklist: [ { text: "Tag build", done: false } ],
  latestComments: [ /* at most 10, newest first */ ] }

// comments: own collection, all of them
{ _id: ObjectId("…"), noteId: ObjectId("…"), by: ObjectId("…"), text: "LGTM", at: ISODate("…") }

// Add a comment: insert into comments, then keep only the newest 10 in the note
db.comments.insertOne({ noteId, by, text, at: new Date() });
db.notes.updateOne({ _id: noteId },
  { $push: { latestComments: { $each: [{ by, text }], $position: 0, $slice: 10 } } });` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Embedding unbounded arrays (activity, comments, logs) and discovering the problem in production.",
          "Embedding full copies of frequently changing shared data (user profile, prices) with no plan to update them.",
          "Referencing everything like SQL, then doing N queries per screen (Mongo's version of N+1).",
          "Forgetting that the two writes in the subset pattern are separate; without a transaction they can briefly disagree.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "How do you decide between embedding and referencing in MongoDB?",
          short: `<p>I look at how the data is read and how it grows. Embed when the child is read with the parent, the set is small and bounded, and it isn't queried on its own: one read, and the update is atomic because it's one document. Reference when the set is unbounded, the child is queried independently, or it's shared and changes often. In between I use an extended reference (id plus display fields) or the subset pattern (embed the latest N, keep all elsewhere). The anti-pattern I watch for is an array that grows forever.</p>`,
          wrong: `<p>"Always embed, that's the Mongo way." Unbounded embedding leads to huge documents and the 16 MB limit.</p>` },
        { type: "bughunt", html: `<p>NoteHub's "add activity" code. Notes are getting slow and one write just failed. Find the design bug.</p>`,
          code: `await Note.updateOne(
  { _id: noteId },
  { $push: { activity: { at: new Date(), by: userId, text } } }
);
// GET /notes/:id
const note = await Note.findById(noteId); // returns everything, incl. activity
res.json(note);`,
          hint: "How big is activity after a year? What does every GET send?",
          answer: `<p><code>activity</code> is an unbounded embedded array: every push grows the document forever, every <code>GET</code> loads and sends the whole history, and eventually writes fail at 16 MB. Fix: move activity to its own collection (<code>{ noteId, at, by, text }</code> with an index on <code>{ noteId: 1, at: -1 }</code>) and page it; if the screen needs recent items, keep a capped subset with <code>$push</code> + <code>$slice</code>. Also project only needed fields on the read.</p>` },
        { type: "exercise", kind: "guided", title: "Design the task document", html: `<p>Design a Mongo shape for a TaskFlow task with: title, status, assignee (name shown on the card), up to 10 labels, and an unlimited comment thread. Say embed / reference / extended reference for each.</p>`,
          solution: `{ _id, title, status,
  assignee: { _id, name },        // extended reference: name shown on card
  labels: ["bug", "ui"],          // embed: bounded (≤10), read with task
  commentCount: 12 }              // cached counter for the card
comments collection: { _id, taskId, by, text, at }   // reference: unbounded` },
        { type: "exercise", kind: "independent", title: "Rename a user", html: `<p>With the extended reference above, user Priya renames herself. Write the update (driver syntax) that fixes all task copies, and say when it should run and what users may briefly see.</p>`,
          solution: `db.tasks.updateMany({ "assignee._id": userId }, { $set: { "assignee.name": newName } });
Run it after the users update, ideally from a background job/queue (it may touch many documents).
Until it finishes, some cards show the old name: acceptable for a display name, which is why we only copy stable, display-only fields.
An index on "assignee._id" keeps the updateMany from scanning all tasks.` },
        { type: "quiz", questions: [
          { q: "Which child data is the best candidate for embedding?", options: ["All comments on a public note", "Up to 10 labels on a task", "Every login event of a user", "Users who can see a project (thousands)"], answer: 1, explain: "Small, bounded and always read with the parent." },
          { q: "What is an extended reference?", options: ["A reference with a longer id", "Storing the related id plus a few display fields", "A $lookup join", "A reference across databases"], answer: 1, explain: "It avoids a second query for display, at the cost of keeping those copies in sync." },
          { q: "Why does embedding give atomic parent+child updates?", options: ["Mongoose adds a transaction", "A single-document write is atomic", "Arrays are locked", "It doesn't"], answer: 1, explain: "Mongo guarantees atomicity per document, including its embedded arrays." },
          { q: "Which update keeps an embedded array at the newest 10 items?", options: ["$push with $each + $slice", "$addToSet", "$set", "$pull"], answer: 0, explain: "$push with $position: 0 and $slice: 10 inserts at the front and trims." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Design for the queries: what's read together, what grows, what's queried alone.",
          "Embed small, bounded, read-together children; reference unbounded or shared ones.",
          "Extended reference and subset patterns sit in between.",
          "Single-document writes are atomic, which is a real reason to embed.",
          "Unbounded arrays are the number-one Mongo design smell.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Decide embed vs reference for a field and justify it",
          "Spot an unbounded array in a schema",
          "Write a $push + $slice subset update",
        ] },
        { type: "refs", links: [
          { title: "MongoDB: Data modeling", url: "https://www.mongodb.com/docs/manual/data-modeling/" },
          { title: "MongoDB: Embedded data vs references", url: "https://www.mongodb.com/docs/manual/data-modeling/concepts/embedding-vs-references/" },
          { title: "MongoDB: $push with $each/$slice/$position", url: "https://www.mongodb.com/docs/manual/reference/operator/update/push/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 3
    {
      id: "mongo-indexes",
      title: "Indexes and query shape: the ESR rule and explain()",
      priority: "Should know",
      crash: false,
      minutes: 14,
      blocks: [
        { type: "predict", question: "NoteHub's list query filters by owner and sorts by date. Which index serves it best?",
          code: `db.notes.find({ ownerId: X, archived: false })
        .sort({ updatedAt: -1 })
        .limit(20)`,
          options: ["{ updatedAt: -1 }", "{ ownerId: 1, archived: 1, updatedAt: -1 }", "{ updatedAt: -1, ownerId: 1, archived: 1 }", "Three single-field indexes"], answer: 1,
          explain: `Put <b>E</b>quality fields first (<code>ownerId</code>, <code>archived</code>), then the <b>S</b>ort field (<code>updatedAt</code>). The index then lists exactly this user's non-archived notes already in date order, so Mongo reads 20 entries and stops: no scan, no in-memory sort. That's the <b>ESR</b> (Equality, Sort, Range) guideline.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Without an index Mongo does a <b>COLLSCAN</b> (collection scan): it reads every document, like SQL's full table scan. Indexes are the same idea as in Chapter 8 (a sorted B-tree of field values pointing at documents), so your SQL index knowledge carries over; the Mongo-specific parts are field order rules and reading <code>explain()</code>.</p>` },
        { type: "text", html: `<p>Key facts:</p>
          <ul><li>Every collection has a unique index on <code>_id</code>.</li>
          <li>A <b>compound index</b> <code>{ a: 1, b: 1, c: -1 }</code> can serve queries on its <b>prefixes</b>: <code>a</code>, <code>a,b</code>, <code>a,b,c</code>, not <code>b</code> alone.</li>
          <li><b>ESR guideline</b>: in a compound index, put fields used for <b>E</b>quality matches first, then fields used to <b>S</b>ort, then fields used in <b>R</b>ange filters (<code>$gt</code>, <code>$lt</code>, <code>$in</code> often behaves as range when sorting).</li>
          <li>Indexing an array field creates a <b>multikey index</b>: one entry per array element (great for <code>tags</code>).</li>
          <li><b>Unique</b> indexes enforce uniqueness (e.g. <code>email</code>), <b>TTL</b> indexes delete documents after a time (sessions, password-reset tokens).</li>
          <li><code>explain("executionStats")</code> shows the winning plan: <code>IXSCAN</code> (index scan) vs <code>COLLSCAN</code>, plus <code>totalKeysExamined</code>, <code>totalDocsExamined</code> and <code>nReturned</code>. Healthy: examined ≈ returned.</li></ul>
          <p>Costs are the same as SQL: every index slows writes and uses RAM/disk. Index for the queries you actually run.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A compound index is like pre-grouping and pre-sorting a list in a memoised selector: <code>byOwner[ownerId].filter(!archived).sortedByDate</code>. The component then just takes the first 20. <b>Where it breaks:</b> a selector recomputes for free in memory; an index is maintained on every write and must fit in RAM to be fast.</p>` },
        { type: "code", run: true, lang: "js", label: "Why field order matters: a sorted compound key (plain JS model of an index)", code: `const notes = [
  { id: 1, ownerId: "u1", updatedAt: 3 }, { id: 2, ownerId: "u2", updatedAt: 9 },
  { id: 3, ownerId: "u1", updatedAt: 7 }, { id: 4, ownerId: "u2", updatedAt: 1 },
  { id: 5, ownerId: "u1", updatedAt: 5 },
];
// Index { ownerId: 1, updatedAt: -1 }: entries sorted by owner, then newest first
const esr = [...notes].sort((a, b) => a.ownerId.localeCompare(b.ownerId) || b.updatedAt - a.updatedAt);
// Query: ownerId = u1, newest 2 -> jump to u1's block, take 2 entries in order
const start = esr.findIndex((n) => n.ownerId === "u1");
console.log("ESR index, examined 2:", esr.slice(start, start + 2).map((n) => n.id).join(","));
// Index { updatedAt: -1 } only: walk newest-first and skip other owners
let examined = 0; const out = [];
for (const n of [...notes].sort((a, b) => b.updatedAt - a.updatedAt)) { examined++; if (n.ownerId === "u1") out.push(n.id); if (out.length === 2) break; }
console.log("sort-only index, examined", examined + ":", out.join(","));`,
          output: `ESR index, examined 2: 3,5
sort-only index, examined 3: 3,5` },
        { type: "code", lang: "js", label: "Reference code (mongosh, not run here): create and verify the index", code: `db.notes.createIndex({ ownerId: 1, archived: 1, updatedAt: -1 });
db.users.createIndex({ email: 1 }, { unique: true });
db.resetTokens.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3600 }); // TTL: gone after 1 h

db.notes.find({ ownerId: X, archived: false }).sort({ updatedAt: -1 }).limit(20)
  .explain("executionStats");
// Look for: winningPlan stage IXSCAN (not COLLSCAN), no in-memory SORT stage,
// totalDocsExamined close to nReturned (20).` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Putting the sort or range field first in a compound index, forcing scans or in-memory sorts.",
          "Creating one single-field index per field and expecting Mongo to combine them well.",
          "Indexing everything: writes slow down and the working set no longer fits in RAM.",
          "Enforcing unique emails only in app code (race between two signups) instead of a unique index.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "A MongoDB query is slow. How do you investigate?",
          short: `<p>I run it with <code>explain("executionStats")</code> (or check the profiler / Atlas slow query log). If I see <code>COLLSCAN</code> or <code>totalDocsExamined</code> far above <code>nReturned</code>, the index is missing or wrong. I design a compound index by ESR: equality fields, then sort, then range. I check there's no in-memory SORT stage, and project only needed fields. Then I re-run explain to confirm an <code>IXSCAN</code> with examined ≈ returned, and think about write cost before adding more indexes.</p>`,
          wrong: `<p>"Add an index on every field in the query." Separate single-field indexes rarely serve a filter+sort as well as one compound index in the right order.</p>` },
        { type: "exercise", kind: "guided", title: "Pick the index", html: `<p>Query: <code>find({ status: "open", priority: { $gte: 3 } }).sort({ createdAt: -1 })</code>. Write the compound index using ESR.</p>`,
          solution: `{ status: 1, createdAt: -1, priority: 1 }
Equality (status) → Sort (createdAt) → Range (priority).` },
        { type: "exercise", kind: "independent", title: "Password reset tokens", html: `<p>NoteHub stores reset tokens <code>{ userId, tokenHash, createdAt }</code>. Tokens must be unique, looked up by hash, and gone after 30 minutes. Write the indexes and say why you store a hash, not the token.</p>`,
          solution: `db.resetTokens.createIndex({ tokenHash: 1 }, { unique: true });
db.resetTokens.createIndex({ createdAt: 1 }, { expireAfterSeconds: 1800 });
The TTL monitor deletes expired docs in the background (not to the second), so the app should also check createdAt when validating.
Store a hash so a database leak doesn't give attackers usable reset links.` },
        { type: "quiz", questions: [
          { q: "What does ESR stand for?", options: ["Equality, Sort, Range", "Embed, Shard, Replicate", "Exact, Scan, Return", "Equality, Shard, Read"], answer: 0, explain: "Order compound index fields: equality, then sort, then range." },
          { q: "In explain(), which stage means a full collection scan?", options: ["IXSCAN", "FETCH", "COLLSCAN", "SHARD_MERGE"], answer: 2, explain: "COLLSCAN reads every document." },
          { q: "Index { a: 1, b: 1 } can serve which query alone?", options: ["find({ b: 5 })", "find({ a: 5 })", "find({ c: 5 })", "None"], answer: 1, explain: "Only prefixes of the index: a, or a+b." },
          { q: "What does a TTL index do?", options: ["Speeds up time queries only", "Deletes documents after a set time", "Limits query time", "Caches results"], answer: 1, explain: "A background task removes expired documents based on a date field." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "No index → COLLSCAN; same idea as a SQL full table scan.",
          "Compound index order follows ESR: Equality, Sort, Range.",
          "Compound indexes serve their prefixes only.",
          "Unique and TTL indexes enforce rules in the database.",
          "Verify with explain: IXSCAN, no in-memory sort, examined ≈ returned.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a compound index for a filter + sort query using ESR",
          "Read COLLSCAN vs IXSCAN and docs examined in explain output",
          "Use unique and TTL indexes for real requirements",
        ] },
        { type: "refs", links: [
          { title: "MongoDB: Indexes", url: "https://www.mongodb.com/docs/manual/indexes/" },
          { title: "MongoDB: The ESR (Equality, Sort, Range) guideline", url: "https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/" },
          { title: "MongoDB: Explain results", url: "https://www.mongodb.com/docs/manual/reference/explain-results/" },
          { title: "MongoDB: TTL indexes", url: "https://www.mongodb.com/docs/manual/core/index-ttl/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 4
    {
      id: "mongoose-schemas",
      title: "Mongoose schemas, validation and the gotchas",
      priority: "Should know",
      crash: false,
      minutes: 16,
      blocks: [
        { type: "predict", question: "With this Mongoose schema, what does the update do?",
          code: `const Task = model("Task", new Schema({
  title: { type: String, required: true, maxlength: 120 },
  status: { type: String, enum: ["todo", "doing", "done"] },
}));
await Task.updateOne({ _id: id }, { status: "blocked" });`,
          options: ["Throws a ValidationError", "Saves status 'blocked', because update validators are off by default", "Ignores the update", "Deletes the task"], answer: 1,
          explain: `Mongoose validation runs on <code>save()</code>/<code>create()</code>. For update queries (<code>updateOne</code>, <code>findOneAndUpdate</code>…) validators are <b>off by default</b>; you must pass <code>{ runValidators: true }</code> (or set it globally). A favourite interview gotcha.` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Mongoose is the most common way Node teams use MongoDB. It adds what the database doesn't force: schemas, type casting, validation, defaults, middleware (hooks) and <code>populate()</code>. Interviews probe its sharp edges: update validators, <code>lean()</code>, populate's hidden queries, and that schema validation is not a substitute for request validation.</p>` },
        { type: "text", html: `<p><b>Mongoose</b> is an ODM (Object Document Mapper), Mongo's version of an ORM. Core pieces:</p>
          <ul><li><b>Schema</b>: field types, <code>required</code>, <code>enum</code>, <code>min</code>/<code>max</code>, <code>maxlength</code>, <code>default</code>, custom <code>validate</code>, <code>timestamps: true</code> (adds <code>createdAt</code>/<code>updatedAt</code>).</li>
          <li><b>Model</b>: the class you query with (<code>Task.find()</code>, <code>Task.create()</code>).</li>
          <li><b>Casting</b>: Mongoose converts input to the schema type (<code>"5"</code> → 5 for Number); a value that can't be cast becomes a <code>CastError</code> (e.g. a bad ObjectId in <code>findById</code>), which your error handler should map to 400/404, not 500.</li>
          <li><b>strict mode</b> (default on): fields not in the schema are dropped on save, which blocks some mass-assignment attacks. It does not replace explicit allow-lists in your DTO (Chapter 7).</li>
          <li><b>populate()</b>: replaces a referenced id with the document by running <b>extra queries</b>. Convenient, but it's app-side joining: watch for many populates in a list.</li>
          <li><b>lean()</b>: return plain JS objects instead of full Mongoose documents. Faster and lighter for read-only endpoints; you lose getters, virtuals, and <code>save()</code>.</li>
          <li><b>Middleware/hooks</b>: <code>pre("save")</code>, <code>post("find")</code>… for cross-cutting logic; keep business rules in your service layer.</li></ul>
          <p>Validation layers, from outside in: <b>request validation</b> at the API edge (Chapter 7) → <b>Mongoose schema</b> → optional <b>MongoDB <code>$jsonSchema</code></b> validator, which also protects against other apps writing to the collection.</p>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>A Mongoose schema is like Angular Reactive Forms validators or a Zod schema on a React form: types, required, enum, defaults. <b>Where it breaks:</b> form validators only run when the form is used; Mongoose validators only run on the paths that call them (<code>save</code>, or updates with <code>runValidators</code>), and a direct driver call or another service bypasses them completely.</p>` },
        { type: "code", run: true, lang: "js", label: "What a schema does for you, in 20 lines (plain JS model of Mongoose casting + strict mode)", code: `// Mongoose-style rules: type, required, enum, maxlength, default, strict
const taskSchema = {
  title: { type: "string", required: true, maxlength: 120 },
  status: { type: "string", enum: ["todo", "doing", "done"], default: "todo" },
};
function cast(schema, input) {
  const out = {}, errors = [];
  for (const [key, rule] of Object.entries(schema)) {
    let v = input[key] ?? rule.default;
    if (v == null) { if (rule.required) errors.push(\`\${key} is required\`); continue; }
    if (typeof v !== rule.type) { errors.push(\`\${key} must be a \${rule.type}\`); continue; }
    if (rule.enum && !rule.enum.includes(v)) errors.push(\`\${key} must be one of \${rule.enum.join("|")}\`);
    if (rule.maxlength && v.length > rule.maxlength) errors.push(\`\${key} is longer than \${rule.maxlength}\`);
    out[key] = v;
  }
  // strict mode: keys not in the schema are silently dropped (no mass assignment)
  return errors.length ? { errors } : { doc: out };
}
console.log(JSON.stringify(cast(taskSchema, { title: "Ship ch09", isAdmin: true })));
console.log(JSON.stringify(cast(taskSchema, { status: "blocked" })));`,
          output: `{"doc":{"title":"Ship ch09","status":"todo"}}
{"errors":["title is required","status must be one of todo|doing|done"]}` },
        { type: "code", lang: "js", label: "Reference code (needs MongoDB + the mongoose package, not run here): NoteHub task model and repository", code: `import mongoose, { Schema, model } from "mongoose";

mongoose.set("sanitizeFilter", true);      // lesson 5: neutralise $operators in filters
mongoose.set("runValidators", true);       // validate update queries too

const taskSchema = new Schema({
  title:  { type: String, required: true, trim: true, maxlength: 120 },
  status: { type: String, enum: ["todo", "doing", "done"], default: "todo", index: true },
  assignee: { _id: { type: Schema.Types.ObjectId, ref: "User" }, name: String },
}, { timestamps: true });

export const Task = model("Task", taskSchema);

// Same async repository interface as TaskFlow's (Chapter 7 seam)
export const mongoTaskRepo = {
  create: (dto) => Task.create(dto).then((d) => d.toObject()),
  findById: (id) => Task.findById(id).lean(),             // CastError on a malformed id
  update: (id, patch) => Task.findByIdAndUpdate(id, patch, { new: true }).lean(),
  remove: (id) => Task.findByIdAndDelete(id).lean().then(Boolean),
};

await mongoose.connect(process.env.MONGODB_URI);  // e.g. mongodb://localhost:27017/notehub` ,
          note: "Because TaskFlow's service only depends on the repository interface, swapping SQLite for Mongo means writing this file and changing the composition root; controllers and services stay the same." },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          "Assuming validators run on <code>updateOne</code>/<code>findOneAndUpdate</code> (they don't unless <code>runValidators</code> is on).",
          "Returning full Mongoose documents from read-only list endpoints instead of <code>lean()</code>.",
          "Calling <code>populate()</code> on large lists and paths, creating hidden extra queries.",
          "Letting a <code>CastError</code> from a bad id become a 500 instead of a 400/404.",
          "Relying on the schema alone and skipping request validation at the API edge.",
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Should know", q: "What does Mongoose give you over the plain MongoDB driver, and what does it cost?",
          short: `<p>It gives a schema in code: types with casting, required/enum/length validation, defaults, timestamps, hooks and <code>populate()</code> for references, so the "schemaless" database gets a consistent shape. The cost: an extra layer and some overhead per document (which <code>lean()</code> avoids for reads), validation that only runs on certain paths (updates need <code>runValidators</code>), and convenience features like populate that hide extra queries. For high-throughput or very custom work some teams use the native driver with their own validation (Zod, JSON Schema).</p>`,
          wrong: `<p>"Mongoose makes MongoDB relational with joins." populate is extra queries in your app, not a database join.</p>` },
        { type: "bughunt", html: `<p>NoteHub's "change status" endpoint. QA set a task's status to <code>"lol"</code>, and <code>GET /tasks/abc</code> crashes with 500. Two bugs.</p>`,
          code: `app.patch("/tasks/:id", async (req, res) => {
  const task = await Task.findOneAndUpdate(
    { _id: req.params.id }, { status: req.body.status }, { new: true });
  res.json(task);
});
app.get("/tasks/:id", async (req, res) => {
  res.json(await Task.findById(req.params.id));
});`,
          hint: "When do Mongoose validators run? What happens when 'abc' is cast to an ObjectId?",
          answer: `<p>(1) <code>findOneAndUpdate</code> skips schema validators by default, so the enum is ignored: pass <code>{ new: true, runValidators: true }</code> (or set it globally) and validate the body at the edge. (2) <code>"abc"</code> isn't a valid ObjectId, so Mongoose throws a <code>CastError</code> that falls to the generic 500 handler: check <code>mongoose.isValidObjectId(id)</code> and return 404 (or 400), or map <code>CastError</code> in the error handler. Also: <code>findById</code> returning <code>null</code> should become 404, not <code>200 null</code>.</p>` },
        { type: "exercise", kind: "guided", title: "Add a custom validator", html: `<p>Add a <code>dueDate</code> field to the schema that is optional, but if present must not be in the past on create. Use Mongoose's <code>validate</code> option.</p>`,
          solution: `dueDate: {
  type: Date,
  validate: {
    validator: (v) => v == null || v >= new Date(new Date().toDateString()),
    message: "dueDate cannot be in the past",
  },
},` },
        { type: "exercise", kind: "independent", title: "Fix the N+1 populate", html: `<p>The list endpoint does <code>Task.find().populate("assignee._id").populate("project")</code> for 50 tasks and returns full documents. Name two changes that reduce work, and write the improved query.</p>`,
          solution: `Use lean() for read-only output, select only needed fields, and rely on the extended-reference name instead of populating assignee:
Task.find({ status })
  .select("title status assignee updatedAt project")
  .populate({ path: "project", select: "name" })
  .sort({ updatedAt: -1 }).limit(50).lean();
populate batches with one $in query per path (not one per task), but it's still an extra round trip per path; dropping the assignee populate removes one.` },
        { type: "quiz", questions: [
          { q: "Which call runs schema validators by default?", options: ["Task.updateOne()", "Task.findOneAndUpdate()", "doc.save()", "Task.updateMany()"], answer: 2, explain: "save()/create() validate; update queries need runValidators." },
          { q: "What does lean() return?", options: ["Mongoose documents", "Plain JS objects", "A cursor", "A stream of BSON"], answer: 1, explain: "Plain objects: faster, no save(), getters or virtuals." },
          { q: "What does populate() do under the hood?", options: ["A server-side JOIN", "Extra queries from the app to fetch referenced docs", "Embeds data permanently", "Creates an index"], answer: 1, explain: "It runs additional queries and stitches results in the app." },
          { q: "Task.findById('abc') with an invalid ObjectId throws…", options: ["ValidationError", "CastError", "MongoServerError 11000", "Nothing, returns null"], answer: 1, explain: "Mongoose can't cast 'abc' to ObjectId; map it to 400/404." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "Mongoose = schema, casting, validation, defaults, hooks, populate on top of the driver.",
          "Update queries skip validators unless <code>runValidators</code> is set.",
          "Use <code>lean()</code> and field selection for read-only lists.",
          "<code>populate()</code> is app-side joining with extra queries.",
          "Validate at the API edge too; the schema is one layer, not the only one.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Write a Mongoose schema with required, enum, maxlength, default and timestamps",
          "Explain runValidators, lean() and populate() trade-offs",
          "Map CastError and null results to proper HTTP status codes",
        ] },
        { type: "refs", links: [
          { title: "Mongoose: Schemas", url: "https://mongoosejs.com/docs/guide.html" },
          { title: "Mongoose: Validation (update validators)", url: "https://mongoosejs.com/docs/validation.html" },
          { title: "Mongoose: Faster queries with lean()", url: "https://mongoosejs.com/docs/tutorials/lean.html" },
          { title: "Mongoose: populate()", url: "https://mongoosejs.com/docs/populate.html" },
          { title: "MongoDB: Schema validation ($jsonSchema)", url: "https://www.mongodb.com/docs/manual/core/schema-validation/" },
        ] },
      ],
    },
    // ───────────────────────── Lesson 5
    {
      id: "nosql-injection",
      title: "NoSQL injection: when the attacker sends an object",
      priority: "Must know",
      crash: true,
      minutes: 14,
      blocks: [
        { type: "predict", question: "NoteHub's login. The attacker sends this JSON body. What happens?",
          code: `// POST /login   body: {"email": {"$ne": null}, "password": {"$ne": null}}
const user = await User.findOne({
  email: req.body.email,
  password: req.body.password,
});
if (user) return res.json({ token: issueToken(user) });`,
          options: ["Login fails: no email equals an object", "Mongo throws a type error", "Login succeeds as the first user in the collection (often the admin)", "Express rejects the body"], answer: 2,
          explain: `<code>express.json()</code> happily parses nested objects, so <code>req.body.email</code> is <code>{ $ne: null }</code>. Inside a filter that's an <b>operator</b>: "email not equal to null", true for every user. <code>findOne</code> returns the first match. This is <b>NoSQL injection</b>: no string concatenation needed; the attacker injects <i>structure</i>. (Also: storing and comparing plain passwords is its own bug, see Chapter 10.)` },
        { type: "callout", kind: "why", title: "Why this matters", html: `<p>Many developers think "Mongo doesn't use SQL, so injection doesn't apply". Injection is about <b>untrusted input changing the meaning of a query</b>. In SQL that's quotes; in Mongo it's objects with <code>$</code> keys (<code>$ne</code>, <code>$gt</code>, <code>$regex</code>, <code>$where</code>). It's in OWASP's injection guidance and a frequent interview question.</p>` },
        { type: "text", html: `<p>How it happens: JSON bodies (and query strings parsed with nested syntax like <code>?email[$ne]=x</code> by the <code>qs</code> parser, which Express 4 used by default; Express 5 defaults to the "simple" parser, which doesn't nest) can deliver objects where you expected strings. If you pass them straight into a filter, they become operators.</p>
          <p>Defences, in layers:</p>
          <ol><li><b>Validate types at the edge</b>: <code>email</code> must be a string matching a format; reject anything else with 400. This is the main fix (Chapter 7's validation layer).</li>
          <li><b>Mongoose <code>sanitizeFilter</code></b>: with <code>mongoose.set("sanitizeFilter", true)</code>, Mongoose wraps objects whose keys start with <code>$</code> in <code>$eq</code>, so <code>{ $ne: null }</code> is matched literally and finds nothing. For filters you build on purpose with operators, wrap them in <code>mongoose.trusted()</code>.</li>
          <li><b>Never build filters from raw objects</b>: pick fields explicitly (<code>{ email: String(email) }</code> is a quick cast, but prefer validation, because <code>String({})</code> is <code>"[object Object]"</code>).</li>
          <li><b>Avoid server-side JavaScript</b> (<code>$where</code>, <code>$function</code>) with user input, and escape user input used in <code>$regex</code> (also a ReDoS risk).</li></ol>` },
        { type: "callout", kind: "analogy", title: "Frontend analogy", html: `<p>It's like <code>dangerouslySetInnerHTML</code> / Angular's <code>bypassSecurityTrustHtml</code>: data you thought was "just text" gets interpreted as structure. React escapes strings by default; Mongo filters do <b>not</b> escape objects. <b>Where it breaks:</b> XSS runs in the victim's browser; NoSQL injection runs in your database with your server's privileges.</p>` },
        { type: "stepper", title: "One login request, unsafe vs fixed", note: "Follow the body from the network to the database.",
          steps: [
            { label: "Body arrives", html: "<code>express.json()</code> parses it into a JS object. No type checks yet.", lanes: { request: ["email: {$ne: null}", "password: {$ne: null}"], app: [], database: [] } },
            { label: "Unsafe: filter built from body", html: "The object goes straight into <code>findOne</code>. Mongo reads <code>$ne</code> as an operator.", lanes: { request: ["→"], app: ["findOne({ email: {$ne:null}, … })"], database: ["matches EVERY user"] } },
            { label: "Unsafe: logged in", html: "First user returned; a token is issued. The attacker never knew a password.", lanes: { request: [], app: ["token for priya@…"], database: ["✗ breach"] } },
            { label: "Fix 1: validate", html: "Edge validation says <code>email</code> must be a string → 400 before any query runs.", lanes: { request: ["email: object"], app: ["400 Bad Request"], database: ["not touched"] } },
            { label: "Fix 2: sanitizeFilter", html: "If something slips through, Mongoose wraps it: <code>{ email: { $eq: { $ne: null } } }</code> matches nothing → 401.", lanes: { request: ["→"], app: ["{$eq: {$ne:null}}"], database: ["0 matches"] } },
          ] },
        { type: "code", lang: "node", label: "inject.mjs: the attack and two defences against a tiny operator-aware matcher (run with node)", code: `// A tiny matcher that understands two Mongo operators, like a real driver would
function matches(doc, filter) {
  return Object.entries(filter).every(([k, cond]) => {
    if (cond && typeof cond === "object") {
      if ("$ne" in cond) return doc[k] !== cond.$ne;
      if ("$gt" in cond) return doc[k] > cond.$gt;
    }
    return doc[k] === cond;
  });
}
const users = [
  { email: "priya@taskflow.test", password: "hash-A", role: "admin" },
  { email: "arjun@taskflow.test", password: "hash-B", role: "member" },
];
// req.body parsed by express.json(): the attacker sends an object, not a string
const body = JSON.parse('{"email":{"$ne":null},"password":{"$ne":null}}');
console.log("unsafe:", users.filter((u) => matches(u, { email: body.email, password: body.password })).map((u) => u.email).join(", "));

function sanitize(v) { // reject $-keys from untrusted input
  if (v && typeof v === "object") {
    for (const k of Object.keys(v)) if (k.startsWith("$")) throw new Error(\`operator \${k} not allowed in input\`);
  }
  return v;
}
try { sanitize(body.email); } catch (e) { console.log("sanitize:", e.message); }
const asString = (v) => { if (typeof v !== "string") throw new TypeError("email must be a string"); return v; };
try { asString(body.email); } catch (e) { console.log("validate:", e.message); }`,
          output: `unsafe: priya@taskflow.test, arjun@taskflow.test
sanitize: operator $ne not allowed in input
validate: email must be a string` },
        { type: "code", lang: "js", label: "Reference code (Express 5 + Mongoose, not run here): the fixed NoteHub login", code: `mongoose.set("sanitizeFilter", true);

app.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).type("application/problem+json")
      .json({ title: "Invalid credentials format", status: 400 });
  }
  const user = await User.findOne({ email: email.toLowerCase() }).lean();
  // Compare against a stored bcrypt/argon2 hash, never the plain password (Chapter 10)
  const ok = user && await verifyPassword(password, user.passwordHash);
  if (!ok) return res.status(401).json({ title: "Invalid email or password", status: 401 });
  res.json({ token: issueToken(user) });
});` },
        { type: "list", style: "mistakes", title: "Common mistakes", items: [
          `Believing "no SQL means no injection".`,
          `Passing <code>req.body</code> or <code>req.query</code> objects straight into <code>find</code>/<code>findOne</code>/<code>updateOne</code>.`,
          `Using <code>String(x)</code> as validation: it hides the attack but turns objects into <code>"[object Object]"</code> instead of rejecting them.`,
          `Building <code>$regex</code> from raw user input (operator injection and ReDoS).`,
          `Passing user input into an update document, letting an attacker send <code>$set: { role: "admin" }</code>-style keys.`,
        ] },
        { type: "interviewer", level: "Intermediate", priority: "Must know", q: "Is MongoDB vulnerable to injection? How do you prevent it in an Express app?",
          short: `<p>Yes. The attack isn't quotes, it's structure: JSON bodies can contain objects like <code>{"$ne": null}</code>, and if I pass them into a filter they become operators, e.g. a login filter that matches every user. I prevent it by validating types and shapes at the edge (email must be a string), building filters from explicitly picked, validated fields, enabling Mongoose's <code>sanitizeFilter</code> as a second layer, never using <code>$where</code> with input, and escaping input used in <code>$regex</code>. The database user also gets least privilege.</p>`,
          wrong: `<p>"No, Mongo doesn't use SQL strings, so it's safe." Operator injection works without any string building.</p>`,
          followup: `<p>"Does Express 5 fix it?" Express 5's default simple query parser stops <code>?a[$ne]=1</code> from nesting, but JSON bodies still carry objects, so validation is still required.</p>` },
        { type: "bughunt", html: `<p>NoteHub's search endpoint. Find two security problems.</p>`,
          code: `app.get("/notes/search", async (req, res) => {
  const notes = await Note.find({
    ownerId: req.user.id,
    title: { $regex: req.query.q },
    ...req.query.filter,
  }).lean();
  res.json(notes);
});`,
          hint: "What can a user put in q? What does spreading an object from the client allow?",
          answer: `<p>(1) <code>req.query.q</code> goes raw into <code>$regex</code>: a crafted pattern can cause catastrophic backtracking (ReDoS) or match everything; escape it (<code>q.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&")</code>), limit length, or use a text index. (2) <code>...req.query.filter</code> lets the client inject arbitrary fields and operators, including overriding <code>ownerId</code> if the parser produces an object (and with a nested parser, <code>filter[ownerId][$ne]=x</code> reads other users' notes). Allow-list filter fields and validate their types; put <code>ownerId</code> last or never let input touch it.</p>` },
        { type: "exercise", kind: "guided", title: "Write the edge validator", html: `<p>Write <code>parseLogin(body)</code> that returns <code>{ email, password }</code> only when both are non-empty strings (email ≤ 254 chars, lower-cased), and throws a <code>ValidationError</code>-style error otherwise. Test it with the attack body.</p>`,
          solution: `function parseLogin(body) {
  const { email, password } = body ?? {};
  if (typeof email !== "string" || !email || email.length > 254) throw new Error("email must be a string");
  if (typeof password !== "string" || !password) throw new Error("password must be a string");
  return { email: email.toLowerCase(), password };
}
parseLogin({ email: { $ne: null }, password: { $ne: null } }); // throws: email must be a string`,
          output: `Error: email must be a string` },
        { type: "exercise", kind: "independent", title: "Recursive $-key guard", html: `<p>Write a middleware <code>rejectOperatorKeys</code> that walks <code>req.body</code> recursively and responds 400 if any key starts with <code>$</code> or contains a <code>.</code>. Why is this only defence in depth, not the main fix?</p>`,
          solution: `function hasOperatorKey(v) {
  if (Array.isArray(v)) return v.some(hasOperatorKey);
  if (v && typeof v === "object")
    return Object.entries(v).some(([k, x]) => k.startsWith("$") || k.includes(".") || hasOperatorKey(x));
  return false;
}
export function rejectOperatorKeys(req, res, next) {
  if (hasOperatorKey(req.body)) return res.status(400).json({ title: "Invalid field names", status: 400 });
  next();
}
// Defence in depth: it blocks the known attack shape, but a value can still be the wrong type
// (an array, a number) or a field the endpoint shouldn't accept. Per-endpoint validation remains the fix.` },
        { type: "quiz", questions: [
          { q: "Which input turns a findOne({ email }) into \"match everyone\"?", options: [`"' OR 1=1 --"`, `{"$ne": null}`, `"*"`, `null`], answer: 1, explain: "$ne: null is true for every document that has an email." },
          { q: "What does Mongoose's sanitizeFilter do?", options: ["Removes all filters", "Wraps $-key objects from input in $eq so they match literally", "Escapes regexes", "Hashes passwords"], answer: 1, explain: "Objects with $ keys become $eq comparisons; use mongoose.trusted() for intentional operators." },
          { q: "Why is String(input) a poor fix?", options: ["It's slow", "It silently turns objects into \"[object Object]\" instead of rejecting bad input", "It throws on strings", "Mongo rejects strings"], answer: 1, explain: "Reject wrong types with 400; don't silently coerce." },
          { q: "Express 5's default query parser…", options: ["Parses ?a[$ne]=1 into a nested object", "Doesn't nest bracket keys (simple parser), but JSON bodies can still be objects", "Rejects all $ characters", "Validates types"], answer: 1, explain: "Express 5 defaults to the simple parser; bodies still need validation." },
        ] },
        { type: "list", style: "takeaways", title: "Takeaways", items: [
          "NoSQL injection injects structure (operator objects), not strings.",
          "Validate types at the edge; that's the main fix.",
          "Mongoose <code>sanitizeFilter</code> is a strong second layer.",
          "Never spread client objects into filters or updates; allow-list fields.",
          "Escape and limit user input in <code>$regex</code>; avoid <code>$where</code>.",
        ] },
        { type: "list", style: "checklist", title: "You can now…", items: [
          "Demonstrate the $ne login bypass and explain why it works",
          "Fix it with edge validation plus sanitizeFilter",
          "Spot filter spreading and raw $regex in a code review",
        ] },
        { type: "refs", links: [
          { title: "OWASP: Testing for NoSQL injection", url: "https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/05.6-Testing_for_NoSQL_Injection" },
          { title: "Mongoose: sanitizeFilter and trusted()", url: "https://mongoosejs.com/docs/api/mongoose.html#Mongoose.prototype.sanitizeFilter()" },
          { title: "MongoDB: Security checklist", url: "https://www.mongodb.com/docs/manual/administration/security-checklist/" },
          { title: "Express 5: query parser setting", url: "https://expressjs.com/en/api.html#app.settings.table" },
        ] },
      ],
    },
  ],
  flashcards: [
    { q: "Document, collection, <code>_id</code> in SQL terms?", a: "Row (nested BSON object), table (no forced shape), primary key (ObjectId by default)." },
    { q: "Max MongoDB document size?", a: "16 MB (BSON). Unbounded embedded arrays are the usual way people hit it." },
    { q: "Does MongoDB support transactions?", a: "Single-document writes are always atomic; multi-document ACID transactions need a replica set or sharded cluster." },
    { q: "When to embed?", a: "Child read with the parent, small and bounded, not queried on its own." },
    { q: "When to reference?", a: "Unbounded or large sets, children queried independently, or shared data that changes often." },
    { q: "Extended reference?", a: "Store the related <code>_id</code> plus a few display fields (e.g. name); keep copies in sync on rename." },
    { q: "ESR rule?", a: "Compound index field order: Equality, then Sort, then Range." },
    { q: "COLLSCAN vs IXSCAN?", a: "Full collection scan vs index scan, seen in <code>explain()</code>. Healthy: docs examined ≈ returned." },
    { q: "TTL index?", a: "Index on a date field with <code>expireAfterSeconds</code>; a background task deletes expired documents (not to the second)." },
    { q: "Do Mongoose validators run on <code>updateOne</code>?", a: "Not by default: pass <code>{ runValidators: true }</code> or set it globally. <code>save()</code>/<code>create()</code> validate." },
    { q: "<code>lean()</code>?", a: "Returns plain objects: faster for reads; no <code>save()</code>, getters or virtuals." },
    { q: "<code>populate()</code>?", a: "App-side join: extra query per populated path, not a database JOIN." },
    { q: "NoSQL injection example?", a: "<code>{\"email\":{\"$ne\":null}}</code> in a JSON body turns <code>findOne({ email })</code> into match-everyone." },
    { q: "NoSQL injection defences?", a: "Validate types at the edge, allow-list fields, Mongoose <code>sanitizeFilter</code>, no <code>$where</code>, escape <code>$regex</code> input." },
  ],
  boss: [
    { level: "Beginner", priority: "Must know", q: "What is a document database, and how is it different from a relational one?",
      short: `<p>A document database stores self-contained JSON-like documents (BSON in Mongo) that can nest objects and arrays, grouped in collections without a forced shape. A relational database stores typed rows in tables and links them with keys and joins, with constraints enforced by the database. Documents make "read the whole thing" cheap; relational makes cross-entity queries and invariants easy.</p>` },
    { level: "Intermediate", priority: "Must know", q: "SQL or MongoDB for TaskFlow (tasks, users, projects, comments, reports)? Defend it.",
      short: `<p>Postgres. The data is relational (tasks ↔ users ↔ projects), we report with joins and GROUP BY, and we want constraints and transactions such as "complete task + write activity" atomically. Flexible per-project fields fit a JSONB column. I'd consider Mongo for a document-shaped feature like a rich note editor, not for the core.</p>`,
      wrong: `<p>"Mongo, because it's faster and scales." No reasoning about data shape or access patterns.</p>` },
    { level: "Intermediate", priority: "Must know", q: "NoteHub embeds all comments in the note. What are the risks and how would you redesign it?",
      short: `<p>Comments are unbounded, so the note grows forever: every read drags all comments, updates rewrite a big document, and at worst it hits 16 MB. And "all comments by a user" needs scanning every note. I'd move comments to their own collection with <code>noteId</code> and an index on <code>{ noteId: 1, at: -1 }</code>, page them, and optionally embed the latest 10 in the note with <code>$push</code> + <code>$slice</code> for the first render.</p>` },
    { level: "Intermediate", priority: "Should know", q: "A list query <code>{ ownerId, archived: false }</code> sorted by <code>updatedAt</code> is slow. Fix it.",
      short: `<p>Check <code>explain("executionStats")</code>: probably COLLSCAN or an in-memory sort. Create <code>{ ownerId: 1, archived: 1, updatedAt: -1 }</code> (ESR: equality fields, then sort). Re-run explain to confirm IXSCAN, no SORT stage, docs examined ≈ 20 returned. Add <code>lean()</code> and a projection for the list.</p>` },
    { level: "Intermediate", priority: "Must know", q: "Explain NoSQL injection with a login example and how you'd prevent it.",
      short: `<p>If the body is <code>{"email":{"$ne":null},"password":{"$ne":null}}</code> and the code does <code>findOne({ email: body.email, password: body.password })</code>, the objects become operators and match the first user. Prevent: validate that email/password are strings at the edge, query by email only and verify a password hash, enable Mongoose <code>sanitizeFilter</code>, never spread client objects into filters.</p>`,
      wrong: `<p>"Mongo can't be injected because there's no SQL."</p>` },
    { level: "Senior", priority: "Should know", q: "When do you need a MongoDB multi-document transaction, and what's the alternative?",
      short: `<p>When an invariant spans documents that must change together, e.g. moving money between two account documents. They need a replica set or sharded cluster, add latency and can abort on write conflicts, so the code must retry. Often a better design is to keep the data that changes together in one document (single-document writes are atomic), or accept eventual consistency with an idempotent follow-up job (outbox, Chapter 13). I'd use a transaction when neither fits.</p>` },
    { level: "Senior", priority: "Should know", q: "What are the sharp edges of Mongoose you'd warn a new team member about?",
      short: `<p>Update queries skip validators unless <code>runValidators</code> is set; invalid ObjectIds throw <code>CastError</code> that must map to 400/404; <code>populate()</code> runs extra queries, so avoid it on big lists; use <code>lean()</code> for read-only endpoints; strict mode drops unknown fields silently, which hides client bugs; and Mongoose validation doesn't replace request validation or a database <code>$jsonSchema</code> when other services write to the collection.</p>` },
  ],
});
