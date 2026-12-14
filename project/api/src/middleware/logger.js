// Logs one line per request when the response finishes. ponytail: console only; structured logger in ch14.
export function logger(req, res, next) {
  const start = performance.now();
  res.on("finish", () => {
    const ms = (performance.now() - start).toFixed(1);
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms id=${req.id}`);
  });
  next();
}
