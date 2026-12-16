// TaskFlow API client (ch15). Plain JS, no React: the UI imports it, and node:test runs it against the real API.
// One place for base URL, auth header, JSON, Problem Details errors and 401 handling.

export class ApiError extends Error {
  constructor(status, problem) {
    super(problem?.detail ?? problem?.title ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;          // RFC 9457 body: title, detail, errors[], requestId (ch05/ch07)
  }
}

export function createApi({ baseUrl = "", getToken = () => null, onUnauthorized = () => {}, fetch = globalThis.fetch } = {}) {
  async function request(method, path, { body, signal, headers = {} } = {}) {
    const h = { Accept: "application/json", ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    const token = getToken();
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await fetch(baseUrl + path, { method, headers: h, signal, body: body === undefined ? undefined : JSON.stringify(body) });
    const isJson = (res.headers.get("content-type") ?? "").includes("json"); // json and problem+json
    const data = res.status === 204 || !isJson ? null : await res.json();
    if (!res.ok) {
      if (res.status === 401 && token) onUnauthorized(); // expired/invalid token: let the app log out once, centrally
      throw new ApiError(res.status, data);
    }
    return data;
  }

  return {
    request,
    login: (email, password) => request("POST", "/v1/auth/login", { body: { email, password } }),
    register: (email, password) => request("POST", "/v1/auth/register", { body: { email, password } }),
    listTasks({ status, cursor, limit = 20, signal } = {}) {
      const q = new URLSearchParams({ limit: String(limit) });
      if (status) q.set("status", status);
      if (cursor) q.set("cursor", cursor);  // opaque: pass back exactly what the server gave
      return request("GET", `/v1/tasks?${q}`, { signal });
    },
    // idempotencyKey: same key on a retry → the server replays instead of creating a duplicate (ch13)
    createTask: (dto, { idempotencyKey = crypto.randomUUID() } = {}) =>
      request("POST", "/v1/tasks", { body: dto, headers: { "Idempotency-Key": idempotencyKey } }),
    updateTask: (id, patch) => request("PATCH", `/v1/tasks/${id}`, { body: patch }),
    deleteTask: (id) => request("DELETE", `/v1/tasks/${id}`),

    // Server-Sent Events over fetch, because EventSource cannot send an Authorization header.
    // Resolves when the stream ends; the caller decides whether to reconnect.
    async streamTasks(onEvent, { signal } = {}) {
      const token = getToken();
      const res = await fetch(baseUrl + "/v1/tasks/events", { headers: { Accept: "text/event-stream", Authorization: `Bearer ${token}` }, signal });
      if (!res.ok) {
        if (res.status === 401) onUnauthorized();
        throw new ApiError(res.status, null);
      }
      let buf = "";
      for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
        buf += chunk;
        let i;
        while ((i = buf.indexOf("\n\n")) !== -1) {       // a blank line ends one event
          const raw = buf.slice(0, i);
          buf = buf.slice(i + 2);
          let type = "message", data = "";
          for (const line of raw.split("\n")) {
            if (line.startsWith("event: ")) type = line.slice(7);
            else if (line.startsWith("data: ")) data += line.slice(6);
          }                                               // ": ping" comments and "retry:" are ignored
          if (data) onEvent({ type, task: JSON.parse(data) });
        }
      }
    },
  };
}
