-- ch10: accounts + task ownership. Old tasks keep owner_id NULL (only admins see them).
CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
ALTER TABLE tasks ADD COLUMN owner_id INTEGER REFERENCES users(id);
-- list queries: "my tasks [with status], paged by id"
CREATE INDEX idx_tasks_owner_status_id ON tasks (owner_id, status, id);
CREATE INDEX idx_tasks_owner_id ON tasks (owner_id, id);
