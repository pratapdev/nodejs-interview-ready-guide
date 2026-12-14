// persist.mjs: run twice. Tasks survive because they live in taskflow-demo.db, not a Map.
import { openDb } from "./src/db.js";
import { createSqliteTaskRepo } from "./src/tasks/sqlite-repository.js";

const db = openDb("taskflow-demo.db");
const repo = createSqliteTaskRepo(db);
await repo.create({ title: `Run at ${process.argv[2] ?? "?"}`, status: "todo" });
console.log((await repo.list({ limit: 10 })).map((t) => `${t.id}:${t.title}`));
console.log(db.prepare("SELECT name FROM schema_migrations").all().map((r) => r.name));
