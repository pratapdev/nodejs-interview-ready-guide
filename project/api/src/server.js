import { loadConfig } from "./config.js";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { createSqliteTaskRepo } from "./tasks/sqlite-repository.js";
import { createSqliteUserRepo } from "./auth/users.js";

let config, db;
try {
  config = loadConfig();
  db = openDb(config.dbPath); // runs pending migrations before we accept traffic
} catch (err) {
  console.error(err.message);
  process.exit(1); // fail fast: never start half-configured
}

createApp({ config, taskRepo: createSqliteTaskRepo(db), userRepo: createSqliteUserRepo(db) }).listen(config.port, (err) => {
  if (err) throw err; // Express 5: listen errors (e.g. EADDRINUSE) arrive here
  console.log(`TaskFlow API on http://localhost:${config.port} (${config.nodeEnv}, db ${config.dbPath})`);
});
