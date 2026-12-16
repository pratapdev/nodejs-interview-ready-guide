import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev proxy (ch15): the browser only talks to the Vite origin (localhost:5173); Vite forwards /v1 to the API.
// Same origin → no CORS preflight in development. In production serve the built app and the API
// behind one origin (reverse proxy), or allowlist the SPA origin with CORS_ORIGINS.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/v1": "http://localhost:3000" } },
});
