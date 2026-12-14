// User repos: same two methods for Map (tests) and SQLite. Email is unique (case-insensitive).
export function createInMemoryUserRepo() {
  const byEmail = new Map();
  let nextId = 1;
  return {
    async create({ email, passwordHash, role = "member" }) {
      const key = email.toLowerCase();
      if (byEmail.has(key)) return null; // duplicate
      const user = { id: nextId++, email, passwordHash, role };
      byEmail.set(key, user);
      return { ...user };
    },
    async findByEmail(email) { const u = byEmail.get(email.toLowerCase()); return u ? { ...u } : null; },
  };
}

export function createSqliteUserRepo(db) {
  const toUser = (r) => (r ? { id: r.id, email: r.email, passwordHash: r.password_hash, role: r.role } : null);
  const insert = db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING *");
  const byEmail = db.prepare("SELECT * FROM users WHERE email = ?");
  return {
    async create({ email, passwordHash, role = "member" }) { return toUser(insert.get(email, passwordHash, role)); },
    async findByEmail(email) { return toUser(byEmail.get(email)); },
  };
}
