// API Worker. Implemented by prompts P0-05 (spike), P1-05 and P1-13.
import { Hono } from "hono";

const app = new Hono();

app.get("/health", (c) => c.json({ ok: true }));

export default app;
