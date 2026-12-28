// The program for a drive through a session of the scenario model on this computer: the drive lab's page with one more way of getting about,
// "Drive (session)" (../../session/way.ts), and the page's messages passed on to whoever lets agents in and passes messages to the server of the sessions.
//   bun worlds/norway/lab/session/serve.ts [--port 4570] [--inner 4571] [--to http://127.0.0.1:4574] [--map national] [--heights public|kept]
// It prints its address. The page's files are the lab's own (../serve.ts, started here on --inner and reached through this program alone). This program
// adds the page script (./page.ts) and passes /letting-in and /messages, posted or on a socket, on to --to: the model's small host
// (apps/leitbild/src/letting-in/local-host.ts), so that the page has one address and its browser holds the proof of who it is for that address.
// It also serves, under /session-grounds/<checksum>.json, the file of each place that is worked in as an engine reads it (packages/place/for-engine.ts):
// a session's ground names its file by that checksum, and the page lays the ground out from it (../../session/ground.ts).
// It runs no engine and holds no session. Nothing of it is part of the released page.
import { join } from "node:path"; import type { ServerWebSocket } from "bun";
import { placeForEngine, placesWorkedIn } from "../../../../packages/place/for-engine.ts"; import { bundle } from "../../serve.ts"; import { flags } from "../flags.ts"; import { DEFAULT_MAP, WORLD } from "../paths.ts"; import { address, serveLab, type HeightsFrom } from "../serve.ts";

/** A socket of a page, and the one it is passed on to; what the page said before that one was open. */
interface Passed { to: string; cookie: string; up?: WebSocket; waits?: string[] }
const PASSED = ["/letting-in", "/messages"];

export async function serveSession({ port = 4570, inner = 4571, host = "127.0.0.1", to = "http://127.0.0.1:4574", map = DEFAULT_MAP, heights = "public" as HeightsFrom }: { port?: number; /** The lab's own server, on this computer alone. */ inner?: number; host?: string; /** Who lets agents in and passes their messages on. */ to?: string; map?: string; heights?: HeightsFrom } = {}) {
  const lab = await serveLab({ port: inner, map, heights }), js = { "content-type": "text/javascript", "cache-control": "no-store" };
  // the file of each place that is worked in, as a program that runs its machines reads it, under its checksum: a session's ground names its file so
  const grounds = new Map<string, string>(); for (const id of placesWorkedIn()) try { const file = placeForEngine(id); if (file) grounds.set(`/session-grounds/${file.sha256}.json`, file.text); } catch { /* a place with a machine this site has no simulation of has no such file */ }
  const server = Bun.serve<Passed>({ port, hostname: host, idleTimeout: 120,
    async fetch(q, s) {
      const u = new URL(q.url), p = u.pathname, passed = PASSED.some((a) => p === a || p.startsWith(a + "/"));
      if (passed && q.headers.get("upgrade")?.toLowerCase() === "websocket") return s.upgrade(q, { data: { to: to.replace(/^http/, "ws") + p + u.search, cookie: q.headers.get("cookie") ?? "" } }) ? undefined : new Response("No socket was opened.", { status: 400 });
      if (p === "/page.js") try { return new Response(await bundle("lab/session/page.ts"), { headers: js }); } catch (e) { console.error(e); return new Response(`const w = document.getElementById("wait"); w.hidden = false; w.style.whiteSpace = "pre-wrap"; w.textContent = ${JSON.stringify((e as Error).message)};`, { status: 500, headers: js }); }
      if (p.startsWith("/session-grounds/")) { const text = grounds.get(p); return text === undefined ? new Response("This site has no ground of that checksum.", { status: 404 }) : new Response(text, { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } }); }
      // the way on is given without this computer's name, so that a page shown through another address stays there
      if (p === "/") { if (!u.searchParams.has("facts")) return new Response(null, { status: 302, headers: { location: address(map, heights) + u.search.replace("?", "&") } }); return new Response(Bun.file(join(WORLD, "page.html")), { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store" } }); }
      // letting in and messages are the small host's; everything else is the lab's
      const headers = new Headers(q.headers); headers.delete("host"); if (passed) headers.delete("origin");
      const a = await fetch((passed ? to : lab.url) + p + u.search, { method: q.method, headers, redirect: "manual", ...(q.method === "GET" || q.method === "HEAD" ? {} : { body: await q.arrayBuffer() }) }).catch((e: Error) => new Response(JSON.stringify({ done: false, because: "server", why: `Nobody answers at ${passed ? to : lab.url}: ${e.message}`, instead: "Start it, and load the page again." }), { status: 502, headers: { "content-type": "application/json" } }));
      return new Response(a.status === 204 || a.status === 304 ? null : a.body, { status: a.status, headers: a.headers });
    },
    websocket: {
      open(ws: ServerWebSocket<Passed>) {
        // Bun opens a socket with headers; the types of a browser's sockets do not say so
        const d = ws.data, up = d.up = new WebSocket(d.to, { headers: d.cookie ? { cookie: d.cookie } : {} } as unknown as string[]); d.waits = [];
        up.onopen = () => { for (const m of d.waits ?? []) up.send(m); delete d.waits; }; up.onmessage = ({ data }) => { ws.send(data as string); }; up.onclose = () => ws.close(); up.onerror = () => ws.close();
      },
      // every message is text: an answer or a message, as JSON
      message(ws, m) { const d = ws.data, text = String(m); if (d.waits) d.waits.push(text); else d.up?.send(text); },
      close(ws) { ws.data.up?.close(); },
    } });
  return { url: `http://${host}:${server.port}`, lab, close() { server.stop(true); lab.close(); } };
}

if (import.meta.main) {
  const { opt, rest } = flags("bun worlds/norway/lab/session/serve.ts [--port 4570] [--inner 4571] [--to http://127.0.0.1:4574] [--map national] [--heights public|kept]\n  the lab's page with \"Drive (session)\": the page is a view of a session of the scenario model; --to lets it in and passes its messages on.", { values: ["--port", "--inner", "--to", "--map", "--heights"] });
  if (rest.length) throw new Error(`serve.ts takes flags only, not "${rest.join(" ")}"`); const heights = (opt("--heights") ?? "public") as HeightsFrom; if (heights !== "public" && heights !== "kept") throw new Error("--heights is public or kept");
  const s = await serveSession({ port: Number(opt("--port") ?? 4570), inner: Number(opt("--inner") ?? 4571), ...(opt("--to") ? { to: opt("--to")! } : {}), map: opt("--map") ?? DEFAULT_MAP, heights });
  console.log(`Drive through a session: ${s.url}/?scenario=halden-drive`); s.lab.built.then(() => console.log(`  vehicle: ${s.lab.vehicle()}`));
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(sig, () => { s.close(); process.exit(0); });
}
