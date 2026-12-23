// Shared places behind a web server: a page joins one by its address, <place>/<session>, over a socket; asked there without one, it says in short how things stand (Outline). Whoever runs the server says where such addresses begin, which pages
// may join, and where the components' cards are: Synergon's own server does (server/room-public.ts, /api/places/), and ./serve.ts for the page as it is made.
import type { Server, WebSocketHandler } from "bun"; import type { Scene } from "@shared/components"; import type { Values } from "../../shared/simulation.ts";
import scene from "../../worlds/norway/places/halden-quarry.json"; import ground from "../../worlds/norway/places/halden-quarry-ground.json"; import heights from "../../worlds/norway/places/halden-quarry-heights.json";
import type { GroundFile } from "./ground.ts"; import type { FromPage } from "./messages.ts"; import { openPlace } from "./scene.ts"; import { Session, type Page } from "./session.ts"; import { FULL, Sessions, STOPPED } from "./sessions.ts";

const PLACES: Readonly<Record<string, { scene: Scene; file: GroundFile }>> = { [scene.id]: { scene: scene as unknown as Scene, file: { ...ground, ...heights } as unknown as GroundFile } };
export interface Joined { address: string; session?: Session; page?: Page }
/** `card`: a component's card, by the component's name. */
export function openPlaces(card: (is: string) => unknown) {
  const sessions = new Sessions(async (place) => {
    const { scene, file } = PLACES[place]!, values = new Map<string, Values>(); for (const { is } of Object.values(scene.parts)) if (is !== "loose-ground") values.set(is, (await card(is) as { simulation?: { values: Values } }).simulation?.values ?? {}); return new Session(openPlace(scene, file, (is) => values.get(is)!));
  });
  /** The clock runs while somebody is somewhere. */ let clock: ReturnType<typeof setInterval> | undefined, last = 0;
  const stop = () => { clearInterval(clock); clock = undefined; }, go = () => { if (clock) return; last = performance.now(); clock = setInterval(() => { const now = performance.now(), dt = (now - last) / 1000; last = now; if (!sessions.go(dt)) stop(); }, 5); };
  const websocket: WebSocketHandler<Joined> = { perMessageDeflate: true, maxPayloadLength: 64 * 1024,
    async open(ws) {
      try { const s = await sessions.join(ws.data.address); if (ws.readyState !== 1) return sessions.left(s); ws.data.page = { say: (m) => { ws.send(JSON.stringify(m)); }, send: (b) => { ws.send(b, b.length > 1000); }, waits: () => ws.getBufferedAmount(), end: () => { ws.close(1011, STOPPED); } }; ws.data.session = s; s.join(ws.data.page); go(); }
      catch (e) { const why = (e as Error).message; const plain = why === FULL || why === STOPPED; if (!plain) console.error(e); ws.close(1013, plain ? why : "The quarry could not be opened."); }
    },
    message(ws, text) { const { session, page } = ws.data; if (!session || !page || typeof text !== "string") return; try { session.hear(page, JSON.parse(text) as FromPage); } catch { ws.close(1003, "Not a word of this place."); } },
    close(ws) { const { session, page } = ws.data; if (session && page) { session.leave(page); sessions.left(session); } } };
  return { websocket, stop, get count() { return sessions.count; },
    /** `address`: what follows where such addresses begin; `ours`: the page that asks may join. Nothing to answer where the socket stands. */
    answer(q: Request, server: Server<Joined>, address: string, ours: boolean): Response | undefined {
      const m = /^([a-z0-9-]+)\/[A-Za-z0-9_-]{1,64}$/.exec(address); if (!m || !Object.hasOwn(PLACES, m[1]!)) return new Response("There is no such place.", { status: 404 });
      if (!q.headers.has("upgrade")) return q.method === "GET" ? Response.json(sessions.at(address)?.outline() ?? { machines: {} }, { headers: { "cache-control": "no-store" } }) : new Response(null, { status: 405, headers: { allow: "GET" } });
      if (!ours) return new Response("This place is not open to that page.", { status: 403 });
      return server.upgrade(q, { data: { address } }) ? undefined : new Response("This socket could not be opened.", { status: 400 });
    } };
}
