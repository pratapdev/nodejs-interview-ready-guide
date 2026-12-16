import { loadConfig } from "./config.js";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { createSqliteTaskRepo } from "./tasks/sqlite-repository.js";
import { createSqliteUserRepo } from "./auth/users.js";
import { log } from "./middleware/logger.js";
import { EventEmitter } from "node:events";

let config, db;
try {
  config = loadConfig();
  db = openDb(config.dbPath); // runs pending migrations before we accept traffic
} catch (err) {
  console.error(err.message);
  process.exit(1); // fail fast: never start half-configured
}

let shuttingDown = false;
const ready = () => !shuttingDown && db.prepare("SELECT 1 AS ok").get().ok === 1;
const events = new EventEmitter(); // task change events for the SSE stream (ch15)
const app = createApp({ config, taskRepo: createSqliteTaskRepo(db), userRepo: createSqliteUserRepo(db), ready, events });

const server = app.listen(config.port, (err) => {
  if (err) throw err; // Express 5: listen errors (e.g. EADDRINUSE) arrive here
  log("info", "listening", { port: config.port, nodeEnv: config.nodeEnv, pid: process.pid });
});

// While draining, tell keep-alive clients to drop the socket after this response, so close() doesn't wait on idle sockets.
server.on("request", (req, res) => { if (shuttingDown) res.setHeader("Connection", "close"); });

// Graceful shutdown (ch14): SIGTERM from Docker/Kubernetes, SIGINT from Ctrl+C.
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;                       // 1. readiness now answers 503 → load balancer stops sending new requests
  // ponytail: closes at once; behind Kubernetes add a few-second delay (or preStop sleep) first so endpoints update.
  log("info", "shutdown started", { signal });
  const force = setTimeout(() => {           // 4. safety net: never hang forever (keep it below the platform's kill timeout)
    log("error", "shutdown timed out, forcing exit");
    process.exit(1);
  }, config.shutdownTimeoutMs);
  force.unref();
  server.close(() => {                       // 2. stop accepting; callback runs when in-flight requests are done
    db.close();                              // 3. release resources last
    log("info", "shutdown complete");
    process.exitCode = 0;                    // let the event loop drain instead of process.exit()
  });
  server.closeIdleConnections();             //    idle keep-alive sockets would otherwise hold close() open
  events.emit("shutdown");                   //    SSE streams never finish on their own: end them (clients reconnect elsewhere) (ch15)
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
