// The program that runs shared places, all in one: a page joins one by its address, /<place>/<session>, over a socket; asked there without one, it says in short how things stand (Outline). A session begins with its first page, waits
// while nobody is there, and lasts as long as the program.
//   bun packages/place/serve.ts [--port 4341] [--library http://127.0.0.1:4340]      `library`: where the components' cards are, as Synergon serves them
import { existsSync, readFileSync } from "node:fs"; import { join } from "node:path"; import type { Scene } from "@shared/components"; import type { Values } from "../../shared/simulation.ts";
import type { FromPage } from "./messages.ts"; import { groundOf, openPlace } from "./scene.ts"; import { Session, type Page } from "./session.ts"; import type { GroundFile } from "./ground.ts";

const PLACES = join(import.meta.dir, "../../worlds/norway/places"), word = (name: string, otherwise: string) => { const k = process.argv.indexOf("--" + name); return k < 0 ? otherwise : process.argv[k + 1]!; };
const library = word("library", "http://127.0.0.1:4340"), json = (f: string) => JSON.parse(readFileSync(join(PLACES, f), "utf8")), sessions = new Map<string, Promise<Session>>(), running = new Set<Session>();
async function begin(place: string) {
  const scene = json(place + ".json") as Scene, values = new Map<string, Values>(); for (const { is } of Object.values(scene.parts)) { const r = await fetch(`${library}/components/${is}.json`); if (r.ok) values.set(is, (await r.json() as { simulation?: { values: Values } }).simulation?.values ?? {}); }
  const s = new Session(openPlace(scene, json(groundOf(scene)) as GroundFile, (is) => { const v = values.get(is); if (!v) throw new Error(`${library} has no component ${is}`); return v; })); running.add(s); return s;
}
interface Joined { address: string; session: Promise<Session>; page?: Page }
const server = Bun.serve<Joined>({ port: Number(word("port", "4341")), hostname: "127.0.0.1",
  async fetch(q, s) {
    const m = /^\/([a-z0-9-]+)\/([A-Za-z0-9_-]{1,64})$/.exec(new URL(q.url).pathname), from = q.headers.get("origin"); if (!m || !existsSync(join(PLACES, m[1] + ".json"))) return new Response("There is no such place.", { status: 404 });
    if (from && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(from)) return new Response("This place is not open to that page.", { status: 403 });
    const address = m[0]; let session = sessions.get(address); if (!session) { sessions.set(address, session = begin(m[1]!)); session.catch((e: Error) => { sessions.delete(address); console.error(e.message); }); }
    if (q.headers.get("upgrade")) return s.upgrade(q, { data: { address, session } }) ? undefined : new Response("This socket could not be opened.", { status: 400 });
    try { return Response.json((await session).outline(), { headers: { "cache-control": "no-store" } }); } catch (e) { return new Response((e as Error).message, { status: 503 }); }
  },
  websocket: { perMessageDeflate: true, maxPayloadLength: 64 * 1024,
    async open(ws) { try { const s = await ws.data.session; if (ws.readyState !== 1) return; ws.data.page = { say: (m) => { ws.send(JSON.stringify(m)); }, send: (b) => { ws.send(b, b.length > 1000); }, waits: () => ws.getBufferedAmount(), end: () => { ws.close(1011, "the place stopped"); } }; s.join(ws.data.page); } catch (e) { ws.close(1011, (e as Error).message.slice(0, 120)); } },
    async message(ws, text) { const s = await ws.data.session.catch(() => undefined); if (!s || !ws.data.page || typeof text !== "string") return; try { s.hear(ws.data.page, JSON.parse(text) as FromPage); } catch { ws.close(1003, "not a word of this place"); } },
    async close(ws) { const s = await ws.data.session.catch(() => undefined); if (s && ws.data.page) s.leave(ws.data.page); } } });
let last = performance.now();
setInterval(async () => { const now = performance.now(), dt = (now - last) / 1000; last = now; for (const s of running) try { s.go(dt); } catch (e) { running.delete(s); for (const [a, p] of sessions) if (await p.catch(() => undefined) === s) sessions.delete(a); console.error("A session stopped:", e); s.end(); } }, 5);
console.log(`Shared places at ws://127.0.0.1:${server.port}/<place>/<session>`);
