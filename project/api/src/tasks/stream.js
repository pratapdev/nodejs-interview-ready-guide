// GET /v1/tasks/events: Server-Sent Events (ch15). One long-lived response per browser tab;
// the service emits "task" events on an EventEmitter and we write the ones this user may see.
// ponytail: in-process EventEmitter, so only clients on THIS instance hear changes made on this instance.
// With several instances, publish through Redis pub/sub or Postgres LISTEN/NOTIFY instead.
export function taskStream(events, { heartbeatMs = 15_000 } = {}) {
  return (req, res) => {
    // Connection: close → when the stream ends, the socket ends too, so it can't sit idle in keep-alive and hold server.close().
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "close" });
    res.flushHeaders();                       // send headers now so the client knows the stream is open
    res.write("retry: 3000\n\n");              // EventSource reconnect delay hint

    const send = ({ type, task }) => {
      if (req.user.role !== "admin" && task.ownerId !== req.user.id) return; // same rule as GET: only your tasks
      res.write(`event: ${type}\ndata: ${JSON.stringify(task)}\n\n`);
    };
    const beat = setInterval(() => res.write(": ping\n\n"), heartbeatMs); // comment line keeps proxies from closing an idle stream
    const end = () => res.end();               // graceful shutdown (server.js) ends every open stream
    events.on("task", send);
    events.on("shutdown", end);
    req.on("close", () => {                    // tab closed or network gone: stop leaking listeners and timers
      clearInterval(beat);
      events.off("task", send);
      events.off("shutdown", end);
    });
  };
}
