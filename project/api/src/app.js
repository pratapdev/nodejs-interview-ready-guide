import express from "express";
import { EventEmitter } from "node:events";
import { loadConfig } from "./config.js";
import { requestId } from "./middleware/requestId.js";
import { logger } from "./middleware/logger.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import { createInMemoryTaskRepo } from "./tasks/repository.js";
import { createTaskService } from "./tasks/service.js";
import { createTaskController } from "./tasks/controller.js";
import { createTasksRouter } from "./tasks/routes.js";
import { createInMemoryUserRepo } from "./auth/users.js";
import { securityHeaders, cors, rateLimit } from "./middleware/security.js";
import { createAuthRouter, requireAuth } from "./auth/auth.js";
import { idempotency } from "./middleware/idempotency.js";
import { taskStream } from "./tasks/stream.js";

// Builds the app without listening. Dependencies are passed in, so tests (ch12) and SQLite (ch08) can swap the repo.
// `ready()` answers the readiness probe (ch14): server.js passes a DB ping + "not shutting down" check.
export function createApp({ config = loadConfig(), taskRepo = createInMemoryTaskRepo(), userRepo = createInMemoryUserRepo(), ready = () => true, events = new EventEmitter() } = {}) {
  events.setMaxListeners(0); // one listener per open SSE stream; the default warning at 10 would be noise
  const tasks = createTaskController(createTaskService(taskRepo, events), config);

  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);                        // 1. every later log/error can use req.id
  app.use(securityHeaders);                  //    security headers on every response, errors included (ch11)
  app.use(cors({ origins: config.corsOrigins })); //  allowlisted origins only; answers preflight
  app.use(logger);                           // 2. logs when the response finishes
  app.use(express.json({ limit: "100kb" })); // 3. parse JSON bodies into req.body
  app.get(["/health", "/health/live"], (req, res) => res.json({ status: "ok" })); // liveness: the process can answer. No DB check (ch14)
  app.get("/health/ready", (req, res) => {    // readiness: should the load balancer send traffic here?
    let ok = false;
    try { ok = ready(); } catch {}            // a throwing check means "not ready", never a 500 crash
    res.status(ok ? 200 : 503).json({ status: ok ? "ready" : "not ready" });
  });
  app.use("/v1/auth", rateLimit({ windowMs: 15 * 60_000, max: config.authRateLimit }), createAuthRouter({ users: userRepo, config })); // 4. public: register/login
  app.use("/v1/tasks", requireAuth(config), createTasksRouter(tasks, { createGuard: idempotency(), stream: taskStream(events) })); // 5. protected: req.user is set; POST honours Idempotency-Key (ch13); /events = SSE (ch15)
  app.use(notFound);                         // 6. nothing matched → 404
  app.use(errorHandler);                     // 7. last: 4-arg error handler
  return app;
}
