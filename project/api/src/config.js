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
  // JWT signing key: required in production; dev/test get a dummy so the course runs without setup.
  const jwtSecret = env.JWT_SECRET ?? (nodeEnv === "production" ? "" : "dev-only-dummy-secret-not-for-production-use");
  if (jwtSecret.length < 32) errors.push("JWT_SECRET must be at least 32 characters");
  const tokenTtlSec = Number(env.TOKEN_TTL_SEC ?? 900); // 15 min access tokens
  if (!Number.isInteger(tokenTtlSec) || tokenTtlSec < 60 || tokenTtlSec > 86400) errors.push(`TOKEN_TTL_SEC must be an integer 60-86400, got "${env.TOKEN_TTL_SEC}"`);
  // Comma-separated browser origins allowed to read responses (the React app). Empty = no cross-origin access.
  const corsOrigins = (env.CORS_ORIGINS ?? (nodeEnv === "production" ? "" : "http://localhost:5173")).split(",").map((s) => s.trim()).filter(Boolean);
  const authRateLimit = Number(env.AUTH_RATE_LIMIT ?? 10); // login/register attempts per IP per 15 min
  if (!Number.isInteger(authRateLimit) || authRateLimit < 1) errors.push(`AUTH_RATE_LIMIT must be a positive integer, got "${env.AUTH_RATE_LIMIT}"`);
  const shutdownTimeoutMs = Number(env.SHUTDOWN_TIMEOUT_MS ?? 10_000); // keep below the orchestrator's grace period (Kubernetes default 30 s)
  if (!Number.isInteger(shutdownTimeoutMs) || shutdownTimeoutMs < 0) errors.push(`SHUTDOWN_TIMEOUT_MS must be a non-negative integer, got "${env.SHUTDOWN_TIMEOUT_MS}"`);
  if (errors.length) throw new Error("Invalid config:\n  " + errors.join("\n  "));
  return Object.freeze({ port, nodeEnv, maxPageSize, dbPath, jwtSecret, tokenTtlSec, corsOrigins, authRateLimit, shutdownTimeoutMs });
}
