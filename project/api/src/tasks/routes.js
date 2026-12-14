import { Router } from "express";

// Route table only: method + path → controller function.
export function createTasksRouter(controller, { createGuard = (req, res, next) => next() } = {}) {
  return Router()
    .get("/", controller.list)
    .post("/", createGuard, controller.create) // createGuard = Idempotency-Key middleware (ch13)
    .get("/:id", controller.get)
    .patch("/:id", controller.update)
    .delete("/:id", controller.remove);
}
