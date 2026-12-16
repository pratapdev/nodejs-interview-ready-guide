import { Router } from "express";

// Route table only: method + path → controller function.
export function createTasksRouter(controller, { createGuard = (req, res, next) => next(), stream } = {}) {
  const router = Router();
  if (stream) router.get("/events", stream); // before /:id, or "events" would be read as an id (ch15)
  return router
    .get("/", controller.list)
    .post("/", createGuard, controller.create) // createGuard = Idempotency-Key middleware (ch13)
    .get("/:id", controller.get)
    .patch("/:id", controller.update)
    .delete("/:id", controller.remove);
}
