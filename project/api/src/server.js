import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
createApp().listen(port, (err) => {
  if (err) throw err; // Express 5: listen errors (e.g. EADDRINUSE) arrive here
  console.log(`TaskFlow API on http://localhost:${port}`);
});
