// One JSON line per request when the response finishes (ch14). Log shippers parse JSON; humans pipe through jq.
// ponytail: console.log + JSON.stringify; pino does the same faster with levels/redaction, add when log volume matters.
export function log(level, msg, fields = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields });
  (level === "error" ? console.error : console.log)(line);
}

export function logger(req, res, next) {
  const start = performance.now();
  res.on("finish", () => {
    log("info", "request", {
      requestId: req.id, method: req.method, path: req.originalUrl, status: res.statusCode,
      ms: Number((performance.now() - start).toFixed(1)), userId: req.user?.id, // never log tokens, passwords or bodies
    });
  });
  next();
}
