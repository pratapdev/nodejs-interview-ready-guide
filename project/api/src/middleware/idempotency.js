// Idempotency-Key for POST (ch13): a retried request with the same key gets the first response replayed, not a second task.
// ponytail: in-memory Map per process; with several instances move it to Redis/Postgres (SET key NX + TTL), same logic.
import { ConflictError, ValidationError } from "../errors.js";

export function idempotency({ ttlMs = 24 * 60 * 60_000, now = Date.now } = {}) {
  const store = new Map(); // `${userId}:${key}` → { fingerprint, state, status, body, location, expires }

  return function idempotencyMiddleware(req, res, next) {
    const key = req.get("Idempotency-Key");
    if (!key) return next(); // optional: clients that don't send one get normal behaviour
    if (key.length > 255) throw new ValidationError([{ field: "Idempotency-Key", message: "must be at most 255 characters" }]);

    const id = `${req.user?.id ?? "anon"}:${key}`; // scope per user: keys from different users never collide
    const fingerprint = JSON.stringify(req.body ?? null);
    for (const [k, v] of store) if (v.expires <= now()) store.delete(k); // ponytail: O(n) sweep per request, fine at this size

    const saved = store.get(id);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new ValidationError([{ field: "Idempotency-Key", message: "reused with a different request body" }]);
      if (saved.state === "in-flight") throw new ConflictError("A request with this Idempotency-Key is still being processed");
      if (saved.location) res.location(saved.location);
      return res.status(saved.status).set("Idempotent-Replayed", "true").json(saved.body);
    }

    store.set(id, { fingerprint, state: "in-flight", expires: now() + ttlMs });
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode < 500) store.set(id, { fingerprint, state: "done", status: res.statusCode, body, location: res.get("Location"), expires: now() + ttlMs });
      else store.delete(id); // server error: let the client retry for real
      return json(body);
    };
    next();
  };
}
