// The program that runs shared places, all in one: a page joins one by its address, /<place>/<session>, over a socket. A session begins with its first page and waits
// while nobody is there. One in which nobody has sat in a machine goes with its last page; any other an hour later, or when its room is needed.
//   bun packages/place/serve.ts [--port 4341] [--library http://127.0.0.1:4340]      `library`: Synergon as it serves its components' cards, or the folder of a release
// On the server it is server/places.js of a release (tools/dist.ts), run by deploy/synergon-places.service, with --release: it ends when another release goes live.
import { readFileSync, realpathSync } from "node:fs"; import { join } from "node:path"; import type { Scene } from "@shared/components"; import type { Values } from "../../shared/simulation.ts";
import scene from "../../worlds/norway/places/halden-quarry.json"; import ground from "../../worlds/norway/places/halden-quarry-ground.json"; import heights from "../../worlds/norway/places/halden-quarry-heights.json";
import type { FromPage } from "./messages.ts"; import { openPlace } from "./scene.ts"; import { Sessions, FULL } from "./sessions.ts"; import { Session, type Page } from "./session.ts"; import type { GroundFile } from "./ground.ts";

const PLACES: Readonly<Record<string, { scene: Scene; file: GroundFile }>> = { [scene.id]: { scene: scene as unknown as Scene, file: { ...ground, ...heights } as unknown as GroundFile } };
/** Pages that may join: Synergon's own, and one on this computer. */ const OURS = /^(https:\/\/synergon\.mightwork\.ai|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/;
const word = (name: string, otherwise: string) => { const k = process.argv.indexOf("--" + name); return k < 0 ? otherwise : process.argv[k + 1]!; }, library = word("library", "http://127.0.0.1:4340"), release = word("release", "");
const card = async (is: string) => { const path = `components/${is}.json`; if (!library.startsWith("http")) return JSON.parse(readFileSync(join(library, path), "utf8")) as unknown; const r = await fetch(`${library}/${path}`); if (!r.ok) throw new Error(`${library} has no component ${is}`); return r.json() as Promise<unknown>; };
async function begin(place: string) {
  const { scene, file } = PLACES[place]!, values = new Map<string, Values>(); for (const { is } of Object.values(scene.parts)) if (is !== "loose-ground") values.set(is, (await card(is) as { simulation?: { values: Values } }).simulation?.values ?? {}); return new Session(openPlace(scene, file, (is) => values.get(is)!));
}
const sessions = new Sessions(begin); interface Joined { address: string; session?: Session; page?: Page }
const server = Bun.serve<Joined>({ port: Number(word("port", "4341")), hostname: "127.0.0.1",
  fetch(q, s) {
    const path = new URL(q.url).pathname, m = /^\/(?:places\/)?(([a-z0-9-]+)\/[A-Za-z0-9_-]{1,64})$/.exec(path), from = q.headers.get("origin"); if (path === "/health") return Response.json({ quarries: sessions.count }); if (!m || !Object.hasOwn(PLACES, m[2]!)) return new Response("There is no such place.", { status: 404 });
    if (!from || !OURS.test(from)) return new Response("This place is not open to that page.", { status: 403 });
    return s.upgrade(q, { data: { address: m[1]! } }) ? undefined : new Response("A page joins this address over a socket.", { status: 426 });
  },
  websocket: { perMessageDeflate: true, maxPayloadLength: 64 * 1024,
    async open(ws) { try { const s = await sessions.join(ws.data.address); if (ws.readyState !== 1) return sessions.left(s); ws.data.page = { say: (m) => { ws.send(JSON.stringify(m)); }, send: (b) => { ws.send(b, b.length > 1000); }, waits: () => ws.getBufferedAmount(), end: () => { ws.close(1011, "The quarry stopped."); } }; ws.data.session = s; s.join(ws.data.page); go(); } catch (e) { const why = (e as Error).message; if (why !== FULL) console.error(why); ws.close(1013, why === FULL ? why : "The quarry could not be opened."); } },
    message(ws, text) { const { session, page } = ws.data; if (!session || !page || typeof text !== "string") return; try { session.hear(page, JSON.parse(text) as FromPage); } catch { ws.close(1003, "Not a word of this place."); } },
    close(ws) { const { session, page } = ws.data; if (session && page) { session.leave(page); sessions.left(session); } } } });
/** The clock runs while somebody is somewhere. */ let clock: ReturnType<typeof setInterval> | undefined, last = 0;
function go() { if (clock) return; last = performance.now(); clock = setInterval(() => { const now = performance.now(), dt = (now - last) / 1000; last = now; if (!sessions.go(dt)) { clearInterval(clock); clock = undefined; } }, 5); }
if (release) { const was = realpathSync(release); setInterval(() => { let is = was; try { is = realpathSync(release); } catch { /* it is being switched */ } if (is !== was) { console.log("Another release is live."); process.exit(0); } }, 2000); }
console.log(`Shared places at ws://127.0.0.1:${server.port}/<place>/<session>`);
