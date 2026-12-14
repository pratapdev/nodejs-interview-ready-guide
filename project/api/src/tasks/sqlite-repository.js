// Same methods as createInMemoryTaskRepo, backed by SQLite. Parameterized SQL only: values never go into the SQL string.
export function createSqliteTaskRepo(db) {
  const toTask = (r) => (r ? { id: r.id, title: r.title, status: r.status, createdAt: r.created_at } : null);
  const q = {
    insert: db.prepare("INSERT INTO tasks (title, status) VALUES (?, ?) RETURNING *"),
    byId: db.prepare("SELECT * FROM tasks WHERE id = ?"),
    page: db.prepare("SELECT * FROM tasks WHERE id > ? ORDER BY id LIMIT ?"),
    pageByStatus: db.prepare("SELECT * FROM tasks WHERE status = ? AND id > ? ORDER BY id LIMIT ?"),
    update: db.prepare("UPDATE tasks SET title = coalesce(?, title), status = coalesce(?, status) WHERE id = ? RETURNING *"),
    remove: db.prepare("DELETE FROM tasks WHERE id = ?"),
  };
  return {
    async create({ title, status }) { return toTask(q.insert.get(title, status)); },
    async findById(id) { return toTask(q.byId.get(id)); },
    async list({ status, afterId = 0, limit }) {
      const rows = status ? q.pageByStatus.all(status, afterId, limit) : q.page.all(afterId, limit);
      return rows.map(toTask);
    },
    async update(id, { title = null, status = null }) { return toTask(q.update.get(title, status, id)); },
    async remove(id) { return q.remove.run(id).changes > 0; },
  };
}
