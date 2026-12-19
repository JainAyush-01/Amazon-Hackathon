/**
 * Local API on an in-memory table, so the web app can be built and tried without AWS.
 * Replay mode works offline; live mode calls Open-Meteo and aviationweather.gov. No emails are sent.
 *
 *   npm run dev:api
 */
import { createServer, type IncomingMessage } from "node:http";
import { seedDemo } from "../services/operations";
import { dispatch } from "./dispatch";
import { createLocalContext } from "./local-context";

const PORT = Number(process.env.PORT ?? 3001);
const DEMO_KEY = process.env.DEMO_KEY ?? "local-demo-key";
const MAX_BODY_BYTES = 64 * 1024;

const ctx = createLocalContext({ demoKey: DEMO_KEY });
await seedDemo(ctx);

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) break;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

createServer(async (request, response) => {
  const cors = {
    "access-control-allow-origin": request.headers.origin ?? "*",
    "access-control-allow-headers": "content-type, x-demo-key",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    vary: "origin",
  };
  if (request.method === "OPTIONS") {
    response.writeHead(204, cors).end();
    return;
  }
  const headers: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(request.headers)) headers[name] = Array.isArray(value) ? value.join(", ") : value;
  const result = await dispatch(
    { method: request.method ?? "GET", url: request.url ?? "/", headers, body: await readBody(request) },
    ctx,
  );
  response.writeHead(result.statusCode ?? 200, { ...cors, ...(result.headers as Record<string, string>) }).end(result.body ?? "");
}).listen(PORT, () => {
  console.log(`RaahRakshak local API on http://localhost:${PORT} (in-memory data; demo key "${DEMO_KEY}")`);
});
