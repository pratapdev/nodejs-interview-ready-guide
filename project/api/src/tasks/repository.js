// Data access only: no HTTP, no business rules. ch08 adds a SQLite repo with the same methods.
// ponytail: in-memory Map, data is lost on restart; fine for Project B.
export function createInMemoryTaskRepo() {
  const rows = new Map(); // Map keeps insertion order = id order, which the cursor relies on
  let nextId = 1;
  const copy = (t) => (t ? { ...t } : null); // never hand out the stored object

  return {
    async create(data) {
      const task = { id: nextId++, ...data, createdAt: new Date().toISOString() };
      rows.set(task.id, task);
      return copy(task);
    },
    async findById(id) { return copy(rows.get(id)); },
    async list({ ownerId, status, afterId = 0, limit }) {
      const out = [];
      for (const t of rows.values()) {
        if (t.id <= afterId || (status && t.status !== status) || (ownerId !== undefined && t.ownerId !== ownerId)) continue;
        out.push(copy(t));
        if (out.length === limit) break;
      }
      return out;
    },
    async update(id, patch) {
      const task = rows.get(id);
      if (!task) return null;
      Object.assign(task, patch);
      return copy(task);
    },
    async remove(id) { return rows.delete(id); },
  };
}
