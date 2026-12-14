import { AppError } from "../errors.js";

// Helmet-style headers for a JSON API, hand-rolled (zero deps, D1). An API serves no HTML, so CSP can deny everything.
export function securityHeaders(req, res, next) {
  res.set({
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains", // browsers ignore it over plain http
  });
  next();
}

// CORS allowlist. CORS is not authentication: it only tells browsers which other origins may READ responses.
export function cors({ origins }) {
  const allowed = new Set(origins);
  return (req, res, next) => {
    const origin = req.get("origin");
    res.vary("Origin"); // caches must not reuse one origin's answer for another
    if (origin && allowed.has(origin)) {
      res.set("Access-Control-Allow-Origin", origin); // echo only allowlisted origins, never "*" + credentials
      if (req.method === "OPTIONS") {
        res.set({ "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE", "Access-Control-Allow-Headers": "Content-Type,Authorization", "Access-Control-Max-Age": "600" });
        return res.sendStatus(204);
      }
    }
    next();
  };
}

// Fixed-window rate limit per client IP.
// ponytail: in-memory Map, per process. Behind a load balancer use a shared store (Redis) and set "trust proxy" correctly.
export function rateLimit({ windowMs, max }) {
  const hits = new Map(); // ip -> { count, resetAt }
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [ip, e] of hits) if (e.resetAt <= now) hits.delete(ip); // stop unbounded growth
    let h = hits.get(req.ip);
    if (!h || h.resetAt <= now) hits.set(req.ip, (h = { count: 0, resetAt: now + windowMs }));
    h.count++;
    res.set("RateLimit-Remaining", String(Math.max(0, max - h.count)));
    if (h.count > max) {
      res.set("Retry-After", String(Math.ceil((h.resetAt - now) / 1000)));
      throw new AppError(429, "Too many requests, try again later");
    }
    next();
  };
}
