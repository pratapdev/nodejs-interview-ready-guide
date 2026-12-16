import { NotFoundError, ConflictError, ValidationError } from "../errors.js";

// Business rules. Knows nothing about req/res, so it is reusable from a CLI, a queue worker or a test.
export function createTaskService(repo, events = { emit() {} }) {
  // events: optional EventEmitter; every change is announced as "task" so the SSE stream (ch15) can push it.
  const announce = (type, task) => { events.emit("task", { type, task }); return task; };
  // Authorization: members see only their own tasks, admins see all. Someone else's task answers 404,
  // not 403, so the API doesn't confirm that another user's task id exists.
  const canSee = (user, task) => user.role === "admin" || task.ownerId === user.id;
  async function get(user, id) {
    const task = await repo.findById(id);
    if (!task || !canSee(user, task)) throw new NotFoundError(`Task ${id}`);
    return task;
  }

  return {
    get,
    create: async (user, dto) => announce("created", await repo.create({ ...dto, ownerId: user.id })), // owner comes from the token, never the body

    async list(user, { status, cursor, limit }) {
      const afterId = cursor ? decodeCursor(cursor) : 0;
      const rows = await repo.list({ ownerId: user.role === "admin" ? undefined : user.id, status, afterId, limit: limit + 1 }); // one extra row tells us if there is a next page
      const data = rows.slice(0, limit);
      const nextCursor = rows.length > limit ? encodeCursor(data.at(-1).id) : null;
      return { data, page: { limit, nextCursor } };
    },

    async update(user, id, patch) {
      const task = await get(user, id);
      // Rule from Priya: a done task is frozen; reopen it (status) before renaming it.
      if (task.status === "done" && patch.title !== undefined && patch.status === undefined) {
        throw new ConflictError(`Task ${id} is done; reopen it before editing the title`);
      }
      return announce("updated", await repo.update(id, patch));
    },

    async remove(user, id) {
      const task = await get(user, id); // ownership check first
      if (!(await repo.remove(id))) throw new NotFoundError(`Task ${id}`);
      announce("deleted", { id, ownerId: task.ownerId });
    },
  };
}

// Opaque cursor: clients pass it back, they must not build or parse it.
const encodeCursor = (id) => Buffer.from(JSON.stringify({ id })).toString("base64url");
function decodeCursor(cursor) {
  try {
    const { id } = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (Number.isInteger(id) && id >= 0) return id;
  } catch {}
  throw new ValidationError([{ field: "cursor", message: "invalid cursor" }]);
}
