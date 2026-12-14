import { Router } from "express";

// ponytail: in-memory store; ch07 splits this into controller/service/repository, ch08 moves it to SQLite.
const tasks = new Map();
let nextId = 1;

function httpError(status, message, extra) {
  return Object.assign(new Error(message), { status, ...extra });
}

export const tasksRouter = Router();

tasksRouter.get("/", (req, res) => {
  const { status } = req.query;
  const list = [...tasks.values()].filter((t) => !status || t.status === status);
  res.json({ data: list, page: { limit: list.length, nextCursor: null } });
});

tasksRouter.post("/", (req, res) => {
  const title = req.body?.title;
  if (typeof title !== "string" || !title.trim()) {
    throw httpError(422, "Validation failed", { errors: [{ field: "title", message: "title is required" }] });
  }
  const task = { id: nextId++, title: title.trim(), status: "todo" };
  tasks.set(task.id, task);
  res.status(201).location(`${req.baseUrl}/${task.id}`).json(task);
});

tasksRouter.get("/:id", async (req, res) => {
  const task = await findTask(req.params.id); // async on purpose: Express 5 forwards the rejection
  res.json(task);
});

tasksRouter.delete("/:id", async (req, res) => {
  const task = await findTask(req.params.id);
  tasks.delete(task.id);
  res.status(204).end();
});

async function findTask(id) {
  const task = tasks.get(Number(id));
  if (!task) throw httpError(404, `Task ${id} not found`);
  return task;
}
