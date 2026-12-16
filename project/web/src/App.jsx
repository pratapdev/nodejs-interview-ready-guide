import { useEffect, useMemo, useRef, useState } from "react";
import { createApi } from "./api.js";

// TaskFlow web (Project C, ch15). Token lives in memory only (a ref): XSS can't read it from storage,
// but a page refresh logs you out. ponytail: refresh-token cookie flow from ch10 is the upgrade path.
export function App() {
  const tokenRef = useRef(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [notice, setNotice] = useState("");
  const api = useMemo(() => createApi({
    getToken: () => tokenRef.current,
    onUnauthorized: () => { tokenRef.current = null; setLoggedIn(false); setNotice("Your session expired. Please log in again."); },
  }), []);

  if (!loggedIn) {
    return <Login api={api} notice={notice} onToken={(t) => { tokenRef.current = t; setNotice(""); setLoggedIn(true); }} />;
  }
  return <Tasks api={api} />;
}

function Login({ api, notice, onToken }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e, mode) {
    e.preventDefault();
    const form = new FormData(e.target.form ?? e.target);
    setBusy(true); setError("");
    try {
      const { accessToken } = await api[mode](form.get("email"), form.get("password"));
      onToken(accessToken);
    } catch (err) {
      setError(err.problem?.errors?.map((x) => `${x.field}: ${x.message}`).join(", ") || err.message);
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={(e) => submit(e, "login")}>
      <h1>TaskFlow</h1>
      {notice && <p role="status">{notice}</p>}
      <input name="email" type="email" placeholder="email" required />
      <input name="password" type="password" placeholder="password (12+ chars)" required />
      <button disabled={busy}>Log in</button>
      <button type="button" disabled={busy} onClick={(e) => submit(e, "register")}>Register</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function Tasks({ api }) {
  const [status, setStatus] = useState("");          // filter; "" = all
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [state, setState] = useState("loading");    // loading | ready | error
  const [error, setError] = useState("");

  // First page whenever the filter changes. AbortController cancels the stale request, so a slow
  // "todo" response can't overwrite a newer "done" list (race condition).
  useEffect(() => {
    const ac = new AbortController();
    setState("loading");
    api.listTasks({ status, signal: ac.signal })
      .then((r) => { setItems(r.data); setCursor(r.page.nextCursor); setState("ready"); })
      .catch((err) => { if (err.name !== "AbortError") { setError(err.message); setState("error"); } });
    return () => ac.abort();
  }, [api, status]);

  // Live updates over SSE; reconnect after 3 s if the stream drops (deploy, network).
  useEffect(() => {
    const ac = new AbortController();
    const apply = ({ type, task }) => setItems((list) => {
      if (type === "deleted") return list.filter((t) => t.id !== task.id);
      const fits = !status || task.status === status;
      const rest = list.filter((t) => t.id !== task.id);
      return fits ? [...rest, task].sort((a, b) => a.id - b.id) : rest;
    });
    (async () => {
      while (!ac.signal.aborted) {
        try { await api.streamTasks(apply, { signal: ac.signal }); } catch {}
        await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    return () => ac.abort();
  }, [api, status]);

  async function loadMore() {
    const r = await api.listTasks({ status, cursor });
    setItems((list) => [...list, ...r.data.filter((t) => !list.some((x) => x.id === t.id))]);
    setCursor(r.page.nextCursor);
  }

  // Optimistic create: show it now, replace with the server's row, roll back on failure.
  async function add(e) {
    e.preventDefault();
    const title = new FormData(e.target).get("title");
    e.target.reset();
    const tempId = crypto.randomUUID();
    setItems((list) => [...list, { id: tempId, tempId, title, status: "todo" }]);
    try {
      const task = await api.createTask({ title });
      setItems((list) => list.filter((t) => t.id !== tempId && t.id !== task.id).concat(task));
    } catch (err) {
      setItems((list) => list.filter((t) => t.id !== tempId)); // rollback
      setError(`Could not add "${title}": ${err.message}`);
    }
  }

  // Optimistic toggle with rollback to the previous value.
  async function toggle(task) {
    const next = task.status === "done" ? "todo" : "done";
    setItems((list) => list.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    try { await api.updateTask(task.id, { status: next }); }
    catch (err) {
      setItems((list) => list.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)));
      setError(err.message);
    }
  }

  return (
    <main>
      <h1>My tasks</h1>
      <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
        <option value="">All</option><option value="todo">To do</option><option value="doing">Doing</option><option value="done">Done</option>
      </select>
      <form onSubmit={add}><input name="title" placeholder="New task" required maxLength={200} /><button>Add</button></form>
      {error && <p role="alert">{error}</p>}
      {state === "loading" && <p>Loading…</p>}
      {state === "error" && <p role="alert">Could not load tasks.</p>}
      {state === "ready" && items.length === 0 && <p>No tasks yet.</p>}
      <ul>
        {items.map((t) => (
          <li key={t.id} style={{ opacity: t.tempId ? 0.5 : 1 }}>
            <label><input type="checkbox" checked={t.status === "done"} disabled={!!t.tempId} onChange={() => toggle(t)} /> {t.title}</label>
          </li>
        ))}
      </ul>
      {cursor && <button onClick={loadMore}>Load more</button>}
    </main>
  );
}
