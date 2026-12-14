// Reads and validates config once at startup. Bad config = the app refuses to start (fail fast).
export function loadConfig(env = process.env) {
  const errors = [];
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) errors.push(`PORT must be an integer 0-65535, got "${env.PORT}"`);
  const nodeEnv = env.NODE_ENV ?? "development";
  if (!["development", "test", "production"].includes(nodeEnv)) errors.push(`NODE_ENV must be development, test or production, got "${nodeEnv}"`);
  const maxPageSize = Number(env.MAX_PAGE_SIZE ?? 100);
  if (!Number.isInteger(maxPageSize) || maxPageSize < 1 || maxPageSize > 1000) errors.push(`MAX_PAGE_SIZE must be an integer 1-1000, got "${env.MAX_PAGE_SIZE}"`);
  const dbPath = env.DB_PATH ?? "taskflow.db"; // ":memory:" for tests
  if (errors.length) throw new Error("Invalid config:\n  " + errors.join("\n  "));
  return Object.freeze({ port, nodeEnv, maxPageSize, dbPath });
}
