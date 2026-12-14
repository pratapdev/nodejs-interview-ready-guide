import { Router } from "express";

// Route table only: method + path → controller function.
export function createTasksRouter(controller) {
  return Router()
    .get("/", controller.list)
    .post("/", controller.create)
    .get("/:id", controller.get)
    .patch("/:id", controller.update)
    .delete("/:id", controller.remove);
}
