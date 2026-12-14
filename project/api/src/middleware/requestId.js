import { randomUUID } from "node:crypto";

// Gives every request an id (reuses the caller's X-Request-Id if present) for logs and error bodies.
export function requestId(req, res, next) {
  req.id = req.get("x-request-id") ?? randomUUID();
  res.set("X-Request-Id", req.id);
  next();
}
