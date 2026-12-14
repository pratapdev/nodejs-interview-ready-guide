import { STATUS_CODES } from "node:http";
import { log } from "./logger.js";

// 404 for unmatched routes + one error handler that answers in Problem Details (RFC 9457, DECISIONS D15).
export function notFound(req, res, next) {
  next(Object.assign(new Error(`No route for ${req.method} ${req.path}`), { status: 404 }));
}

// Express spots error handlers by their 4 parameters, so keep `next` even if unused.
export function errorHandler(err, req, res, next) {
  // express.json() sets err.status = 400 on bad JSON and 413 on too-large bodies.
  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) log("error", err.message, { requestId: req.id, stack: err.stack });
  if (res.headersSent) return next(err); // let Express close the half-sent response
  res.status(status).type("application/problem+json").json({
    type: "about:blank",
    title: STATUS_CODES[status] ?? "Error",
    status,
    ...(status < 500 && { detail: err.message }), // never leak 5xx internals to clients
    ...(err.errors && { errors: err.errors }),
    requestId: req.id,
  });
}
