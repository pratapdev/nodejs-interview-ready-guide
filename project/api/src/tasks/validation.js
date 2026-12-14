import { ValidationError } from "../errors.js";

// Edge validation: turn untrusted input into clean DTOs (only known fields), or throw listing every problem.
export const STATUSES = ["todo", "doing", "done"];
const MAX_TITLE = 200;
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

function checkTitle(title, errors) {
  if (typeof title !== "string" || !title.trim()) errors.push({ field: "title", message: "title is required" });
  else if (title.trim().length > MAX_TITLE) errors.push({ field: "title", message: `max ${MAX_TITLE} characters` });
}
function checkStatus(status, errors) {
  if (!STATUSES.includes(status)) errors.push({ field: "status", message: `must be one of ${STATUSES.join(", ")}` });
}
function bodyOrFail(body) {
  if (!isObject(body)) throw new ValidationError([{ field: "body", message: "must be a JSON object" }]);
  return body;
}

export function parseCreateTask(body) {
  const { title, status = "todo" } = bodyOrFail(body);
  const errors = [];
  checkTitle(title, errors);
  checkStatus(status, errors);
  if (errors.length) throw new ValidationError(errors);
  return { title: title.trim(), status };
}

export function parseUpdateTask(body) {
  const { title, status } = bodyOrFail(body);
  const errors = [];
  if (title === undefined && status === undefined) errors.push({ field: "body", message: "send title and/or status" });
  if (title !== undefined) checkTitle(title, errors);
  if (status !== undefined) checkStatus(status, errors);
  if (errors.length) throw new ValidationError(errors);
  return { ...(title !== undefined && { title: title.trim() }), ...(status !== undefined && { status }) };
}

export function parseListQuery(query, maxLimit) {
  const { limit = "20", status, cursor } = query;
  const errors = [];
  const n = Number(limit);
  if (typeof limit !== "string" || !Number.isInteger(n) || n < 1 || n > maxLimit) errors.push({ field: "limit", message: `integer 1-${maxLimit}` });
  if (status !== undefined) checkStatus(status, errors); // ?status=a&status=b is an array → rejected here
  if (cursor !== undefined && typeof cursor !== "string") errors.push({ field: "cursor", message: "must be a single value" });
  if (errors.length) throw new ValidationError(errors);
  return { limit: n, status, cursor };
}
