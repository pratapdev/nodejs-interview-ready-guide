import { parseCreateTask, parseUpdateTask, parseListQuery } from "./validation.js";
import { NotFoundError } from "../errors.js";

// HTTP adapter: read req → validate → call service → shape res. No business rules here.
export function createTaskController(service, config) {
  return {
    async list(req, res) {
      res.json(await service.list(req.user, parseListQuery(req.query, config.maxPageSize)));
    },
    async get(req, res) {
      res.json(await service.get(req.user, parseId(req.params.id)));
    },
    async create(req, res) {
      const task = await service.create(req.user, parseCreateTask(req.body));
      res.status(201).location(`${req.baseUrl}/${task.id}`).json(task);
    },
    async update(req, res) {
      res.json(await service.update(req.user, parseId(req.params.id), parseUpdateTask(req.body)));
    },
    async remove(req, res) {
      await service.remove(req.user, parseId(req.params.id));
      res.status(204).end();
    },
  };
}

// "/tasks/abc" or "/tasks/1.5" can't exist, so answer 404 like any missing task.
function parseId(raw) {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) throw new NotFoundError(`Task ${raw}`);
  return id;
}
