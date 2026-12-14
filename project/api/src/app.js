import express from "express";
import { requestId } from "./middleware/requestId.js";
import { logger } from "./middleware/logger.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import { tasksRouter } from "./routes/tasks.js";

// Builds the app without listening, so tests (ch12) can use it directly.
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);                        // 1. every later log/error can use req.id
  app.use(logger);                           // 2. logs when the response finishes
  app.use(express.json({ limit: "100kb" })); // 3. parse JSON bodies into req.body
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.use("/v1/tasks", tasksRouter);         // 4. feature routers
  app.use(notFound);                         // 5. nothing matched → 404
  app.use(errorHandler);                     // 6. last: 4-arg error handler
  return app;
}
