// Same methods as createInMemoryTaskRepo, backed by SQLite. Parameterized SQL only: values never go into the SQL string.
export function createSqliteTaskRepo(db) {
  const toTask = (r) => (r ? { id: r.id, title: r.title, status: r.status, ownerId: r.owner_id, createdAt: r.created_at } : null);
  const q = {
    insert: db.prepare("INSERT INTO tasks (title, status, owner_id) VALUES (?, ?, ?) RETURNING *"),
    byId: db.prepare("SELECT * FROM tasks WHERE id = ?"),
    update: db.prepare("UPDATE tasks SET title = coalesce(?, title), status = coalesce(?, status) WHERE id = ? RETURNING *"),
    remove: db.prepare("DELETE FROM tasks WHERE id = ?"),
  };
  const pages = new Map();
  return {
    async create({ title, status, ownerId }) { return toTask(q.insert.get(title, status, ownerId ?? null)); },
    async findById(id) { return toTask(q.byId.get(id)); },
    async list({ ownerId, status, afterId = 0, limit }) {
      // Only fixed SQL fragments are joined; every value is still a ? parameter.
      // ("?1 IS NULL OR owner_id = ?1" would be one statement, but SQLite then can't use the index.)
      const where = [], args = [];
      if (ownerId !== undefined) { where.push("owner_id = ?"); args.push(ownerId); } // undefined = admin, all owners
      if (status) { where.push("status = ?"); args.push(status); }
      where.push("id > ?");
      const sql = `SELECT * FROM tasks WHERE ${where.join(" AND ")} ORDER BY id LIMIT ?`;
      if (!pages.has(sql)) pages.set(sql, db.prepare(sql)); // at most 4 shapes, each prepared once
      return pages.get(sql).all(...args, afterId, limit).map(toTask);
    },
    async update(id, { title = null, status = null }) { return toTask(q.update.get(title, status, id)); },
    async remove(id) { return q.remove.run(id).changes > 0; },
  };
}
