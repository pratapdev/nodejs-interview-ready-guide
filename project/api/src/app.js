import express from "express";
import { loadConfig } from "./config.js";
import { requestId } from "./middleware/requestId.js";
import { logger } from "./middleware/logger.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import { createInMemoryTaskRepo } from "./tasks/repository.js";
import { createTaskService } from "./tasks/service.js";
import { createTaskController } from "./tasks/controller.js";
import { createTasksRouter } from "./tasks/routes.js";

// Builds the app without listening. Dependencies are passed in, so tests (ch12) and SQLite (ch08) can swap the repo.
export function createApp({ config = loadConfig(), taskRepo = createInMemoryTaskRepo() } = {}) {
  const tasks = createTaskController(createTaskService(taskRepo), config);

  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);                        // 1. every later log/error can use req.id
  app.use(logger);                           // 2. logs when the response finishes
  app.use(express.json({ limit: "100kb" })); // 3. parse JSON bodies into req.body
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.use("/v1/tasks", createTasksRouter(tasks)); // 4. feature routers
  app.use(notFound);                         // 5. nothing matched → 404
  app.use(errorHandler);                     // 6. last: 4-arg error handler
  return app;
}
