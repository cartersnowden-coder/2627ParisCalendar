import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { createHandler, configuration } from "./handler.js";
import { productionDatabase, type Database } from "./database.js";
import { mkdir } from "node:fs/promises";
if (process.env.NODE_ENV === "production")
  throw new Error(
    "Use Vercel for production; this development server binds only to loopback.",
  );
await mkdir(".local", { recursive: true });
const db: Database =
  process.env.NODE_ENV === "test"
    ? new PGlite()
    : process.env.DATABASE_URL
      ? productionDatabase()
      : new PGlite(
          process.env.LOCAL_DATABASE_PATH === ":memory:"
            ? undefined
            : process.env.LOCAL_DATABASE_PATH || ".local/calendar",
        );
const handle = createHandler(() => db, configuration);
const server = createServer(async (req, res) => {
  try {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 2000000) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers))
      if (value)
        headers.set(key, Array.isArray(value) ? value.join(",") : value);
    const request = new Request("http://127.0.0.1:3001" + req.url, {
      method: req.method,
      headers,
      ...(body.length ? { body } : {}),
    });
    const response = await handle(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end("Request failed");
  }
});
const port = Number(process.env.API_PORT || 3001);
server.listen(port, "127.0.0.1", () =>
  console.log(`Calendar API listening on http://127.0.0.1:${port}`),
);
