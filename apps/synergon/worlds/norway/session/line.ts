// Follows apps/world/src/views/{client,held,over-the-net}.ts at 70f214500; it goes when those lie in a package this site may use (packages/view).
// The page's way to a session of the scenario model: the four messages (look at definitions, start, look, request) over HTTP and sockets, what a look
// that stays open has told, and one request held open. A message is posted and its answer comes back. A look that stays open has a socket of its own at
// the same address: all that comes on it are answers to it, and closing it ends it. Requests that stay open share one more socket: each message on it
// is answered in its turn, and a request ends when its last message is sent again with no `open`.
//
// The same forms as the model's own client for views (apps/world/src/views/{client,held,over-the-net}.ts). This page lies on another site and may not
// import it, so what the page needs of it stands here once more; a change to the messages has to be made in both.
//
// A look says `where` only of the component looked at. Where what is inside is, is worked out here (`allIn`) from that and each `at` on the way: the
// same sum as the session's own (packages/scenario/src/where.ts: `further`, `atOf`, `told`, `saysWhere`), which goes from here when this site may
// read that package.
import { SENT_AGAIN, type worksOf } from "@leitbild/view"; import { AGAIN, renewedIn, type Given } from "./in-frame.ts";

/** Said in a frame where the page round it gives no proof of the person there. */
export const NOT_GIVEN = "The page round this picture did not say who you are, so the picture is not let in here. Open it from the page of the scenario.";
export type Data = null | boolean | number | string | readonly Data[] | { readonly [name: string]: Data };
type Named<T> = { readonly [name: string]: T };
/** A component as a look tells it: only what this page reads. */
export interface Use { readonly of?: string; readonly at?: Data; readonly where?: Data; readonly parameters?: Named<Data>; readonly variables?: Named<Data>; readonly role?: Data; readonly taken?: Data; readonly "may be requested"?: readonly string[]; readonly "may be changed"?: readonly string[]; readonly contains?: Named<Use | null> }
/** A component as the page holds it, with its full name. */
export type Held = Omit<Use, "contains"> & { readonly name: string; readonly contains: readonly string[] };
export interface Answer { readonly done: boolean; /** Of what is held: for so many real seconds, unless it is sent again. */ readonly "held for"?: number; readonly why?: string; readonly instead?: string; readonly because?: string; readonly told?: string; /** What an action tells that is more than a sentence. */ readonly tells?: unknown; readonly session?: string; readonly seen?: unknown; readonly time?: number; readonly cut?: { readonly after: string } }
/** What a definition says of how a view shows it, by the sort of view. */
export type Visuals = Named<Named<Data>>;
export type Message = Named<Data> & { readonly do: string };
/** What a definition says of one of its actions, as far as this page reads it. */
export type Acts = NonNullable<Parameters<typeof worksOf>[1]>[string];
interface Defined { readonly of?: string; readonly visuals?: Visuals; readonly actions?: Named<Acts> }

const inside = (name: string, inner: string) => name === "/" ? `/${inner}` : `${name}/${inner}`;
/** What an answer says that differs, laid over what was held. Parameters and variables are told by name, all else whole; null is what is not there any more. */
export function laidOver(before: Use | undefined, said: Use): Use {
  const now: Record<string, unknown> = { ...before };
  for (const [name, x] of Object.entries(said)) { if (name === "contains") continue; if (x === null) delete now[name]; else now[name] = name === "parameters" || name === "variables" ? { ...(before?.[name] as object | undefined), ...(x as object) } : x; }
  if (said.contains) { const all: Record<string, Use | null> = { ...before?.contains }; for (const [name, use] of Object.entries(said.contains)) if (use === null) delete all[name]; else all[name] = laidOver(all[name] ?? undefined, use); now.contains = all; }
  return now as Use;
}
/** The shape of the earth `lon` and `lat` are measured on (WGS 84), as the session counts: flatter than a ball, and more so towards the poles. */
const flatter = (lat: number) => 1 - 0.00669438 * Math.sin(lat * Math.PI / 180) ** 2;
/** Metres of one degree of `lat` there, and of one of `lon`. At a pole there are none of the second: it is held a little above 0. */
const metresOfLat = (lat: number) => 110_574.28 / flatter(lat) ** 1.5, metresOfLon = (lat: number) => 111_319.49 * Math.max(Math.cos(lat * Math.PI / 180), 1e-9) / Math.sqrt(flatter(lat));
/** Where something is: on the earth, or in metres from what is around it; `turn` in degrees to the left. */
type At = { readonly lon: number; readonly lat: number; readonly up?: number; readonly turn?: number } | { readonly pos: readonly [number, number, number]; readonly turn?: number };
/** So far on the way in: a point of the earth, or "/" where nothing around says one; metres from there; how it is turned; whether anything said where. */
export interface SoFar { readonly earth?: { readonly lon: number; readonly lat: number; readonly up: number }; readonly off: readonly [number, number, number]; readonly turn: number; readonly said: boolean }
const NOTHING_SAID: SoFar = { off: [0, 0, 0], turn: 0, said: false }, exact = (x: number) => Math.round(x * 1e9) / 1e9 + 0, number = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
/** A place as a look tells one; nothing for anything else. */
const atIn = (x: Data | undefined): At | undefined => {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return undefined; const { lon, lat, up, turn, pos } = x as Named<Data>, more = { ...(number(turn) ? { turn } : {}) };
  if (number(lon) && number(lat)) return { lon, lat, ...(number(up) ? { up } : {}), ...more };
  return Array.isArray(pos) && pos.length === 3 && pos.every(number) ? { pos: pos as unknown as [number, number, number], ...more } : undefined;
};
/** One component further in: `at` as it says it itself, counted from what is around it. A place on the earth is never counted from anything. */
const further = (so: SoFar, at: At | undefined): SoFar => {
  if (!at) return so; const turn = at.turn ?? 0; if (!("pos" in at)) return { earth: { lon: at.lon, lat: at.lat, up: at.up ?? 0 }, off: NOTHING_SAID.off, turn, said: true };
  const [x, y, z] = at.pos, a = so.turn * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  return { ...so, off: [so.off[0] + x * cos - y * sin, so.off[1] + x * sin + y * cos, so.off[2] + z], turn: so.turn + turn, said: true };
};
/** As a look would tell it: in degrees where it is on the earth or in something that is, else in metres from "/". */
const told = ({ earth, off, turn }: SoFar): Data => {
  const turned = exact(((turn % 360) + 360) % 360); if (!earth) return { pos: [exact(off[0]), exact(off[1]), exact(off[2])], turn: turned };
  return { lon: exact(earth.lon + off[0] / metresOfLon(earth.lat)), lat: exact(earth.lat + off[1] / metresOfLat(earth.lat)), up: exact(earth.up + off[2]), turn: turned };
};
/** Every component in what is held, by its full name, the one looked at first. The look says `where` of that one alone; of each one inside it is
 *  worked out here, as the session does it: from the place around it and where its engine has moved it to (its variable `at`), else where it is put.
 *  One whose variable `at` is a place on the earth says where it is by that, and gets no `where`. The sum is carried down as it is, not as it is
 *  told, so that nothing is rounded twice. */
export function allIn(name: string, use: Use, all = new Map<string, Held>(), around?: SoFar): Map<string, Held> {
  const { contains = {}, ...own } = use, moved = atIn(use.variables?.at), onEarth = !!moved && "lon" in moved;
  const so = around === undefined ? further(NOTHING_SAID, onEarth ? moved : atIn(use.where)) : further(around, moved ?? atIn(use.at));
  all.set(name, { ...own, ...(around !== undefined && so.said && !onEarth ? { where: told(so) } : {}), name, contains: Object.keys(contains).map((inner) => inside(name, inner)) });
  for (const [inner, its] of Object.entries(contains)) if (its !== null) allIn(inside(name, inner), its, all, so);
  return all;
}

const answerIn = (text: string): Answer => { let x: unknown; try { x = JSON.parse(text); } catch { throw new Error("What came back is no answer."); } if (typeof x !== "object" || x === null || typeof (x as Answer).done !== "boolean") throw new Error("What came back is no answer."); return x as Answer; };
/** What an answer says in words. */
export const saidBy = (a: Answer) => a.done ? a.told ?? "Done." : [a.why, a.instead].filter(Boolean).join(" ");
// not `randomUUID`: a browser has it on a safe address only, and a page on a home network has none
const newName = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

/** What a role sees, held as it is now. `is`: "broken" while the way to the server is lost (what is held is what was last told, and the look is opened
 *  again by itself), "over" when the role is no longer the agent's or the session has ended. */
/** A definition's visuals over those of the definition it is of. What it says for one sort of view stands in place of all its parent says for that sort, as the
 *  model has it (packages/scenario, `definitionOver`): an empty "3d" is a thing that is not drawn, whatever its parent's "3d" says. A sort it does not name is its parent's. */
export const visualsOver = (base: Visuals | undefined, own: Visuals | undefined): Visuals => ({ ...base, ...own });
export interface Watch { readonly is: "open" | "broken" | "over"; readonly why?: string; /** The session's time, as last told. */ readonly time: number; readonly components: ReadonlyMap<string, Held>; close(): void }
/** A request that stays open: the engine follows what is sent until it is closed, or until the way to the server is lost. */
export interface HeldRequest { change(sent: Named<Data>): void; close(): void }

export class Line {
  /** The one socket for requests that stay open. It stays until `close`, so that a hand's next move waits for no way to be opened. */
  private requests?: { socket: WebSocket; waits: ((a: Answer) => void)[]; held: Set<{ begins(): void; lost(why: string): void }> };
  private readonly known = new Map<string, Promise<Visuals | undefined>>(); private readonly defined = new Map<string, Promise<Defined | undefined>>();
  /** The session this page is in. */ private through: string | undefined;
  /** The proof of who the agent is, where the answer to the letting in gave one: a page of another site than the Host holds it itself and sends it with
   *  every message. A page of the Host's own site is given none: its browser holds it and adds it by itself. */
  private proof: string | undefined;
  /** Whether the agent is let in at another site than the page's: then the page asks for the proof in the answer and keeps it in the browser's own
   *  store for this site, under the name of the site that lets in, so that the same visitor comes again. */
  private readonly elsewhere: boolean; private readonly kept: string; private readonly site: string;
  /** In a frame: the agent's name as the page round this one gave it, and the timer that asks for the next proof. */
  /** What is held, each sent again where that is due. */ private readonly dues = new Set<() => void>();
  private name: string | undefined; private renews: ReturnType<typeof setTimeout> | undefined;
  /** `messages`: where messages are posted and sockets opened; `lettingIn`: where the agent is let in. The two may lie on another site than the page.
   *  `around`: the page is in another page's frame (./in-frame.ts), and this asks that page for a proof of the person there. The role is then that
   *  person's at the page round this one too, so this page never gives it back. */
  constructor(private readonly messages: string, private readonly lettingIn: string, private readonly around?: (site: string) => Promise<Given | undefined>) { const at = new URL(lettingIn, location.href); this.elsewhere = at.origin !== location.origin; this.site = at.origin; this.kept = `proof of ${at.origin}`; }
  /** A socket at the address of the messages; `first` is sent when it is open, after the proof where the page holds one. */
  private socket(first?: () => void) { const s = new WebSocket(new URL(this.messages, location.href).href.replace(/^http/, "ws")); s.onopen = () => { if (this.proof) s.send(`Bearer ${this.proof}`); first?.(); }; return s; }

  /** Before the first message: the agent is let in. */
  async letIn(): Promise<void> {
    if (this.around && this.elsewhere) {
      // the same person as at the page round this one, or nobody: never another visitor, who would find the person's own role full
      const given = await this.around(this.site); if (!given) throw new Error(NOT_GIVEN);
      if (this.name !== undefined && given.name !== this.name) return void location.reload();   // another agent now: what is shown was the other's
      this.proof = given.proof; this.name = given.name; clearTimeout(this.renews); this.renews = setTimeout(() => void this.again(), renewedIn(given.until, Date.now()) * 1000); return;
    }
    const had = this.elsewhere ? this.proof ?? localStorage.getItem(this.kept) ?? undefined : undefined;
    const ask: RequestInit = this.elsewhere ? { method: "POST", headers: { "content-type": "application/json", ...(had ? { authorization: `Bearer ${had}` } : {}) }, body: JSON.stringify({ proof: "in the answer" }) } : { method: "POST" };
    const a = await fetch(this.lettingIn, ask).then((r) => r.json() as Promise<Answer & { proof?: unknown }>, () => undefined); if (!a?.done) throw new Error(a?.why ?? "Nobody here lets you in now.");
    if (typeof a.proof === "string") { this.proof = a.proof; if (this.elsewhere) localStorage.setItem(this.kept, a.proof); }
  }
  private async again() { try { await this.letIn(); } catch { this.renews = setTimeout(() => void this.again(), AGAIN * 1000); } }
  async send(message: Message): Promise<Answer> {
    const post = () => fetch(this.messages, { method: "POST", headers: { "content-type": "application/json", ...(this.proof ? { authorization: `Bearer ${this.proof}` } : {}) }, body: JSON.stringify(message) });
    try {
      let r = await post();
      // A proof that proves nobody any more is dropped, the agent is let in anew, and the message goes once more.
      if (r.status === 401 && this.proof) { this.proof = undefined; if (this.elsewhere && !this.around) localStorage.removeItem(this.kept); await this.letIn(); r = await post(); }
      return answerIn(await r.text());
    }
    catch (e) { return { done: false, because: "server", why: `The server of the sessions was not reached: ${(e as Error).message}`, instead: "Try again when it can be reached." }; }
  }
  start(scenario: string) { return this.send({ do: "start", scenario }); }
  /** The roles of a session, and who may take each: with this the page goes into it, and what was refused before may be seen from in there. */
  roles(session: string) { if (this.through !== session) { this.through = session; this.known.clear(); this.defined.clear(); } return this.send({ do: "look", session }); }
  /** An action the session itself carries out (take, leave), with no role, or one of a component from a role; carried out once however often it is sent. */
  request(session: string, from: string | undefined, component: string, action: string, sent?: Named<Data>): Promise<Answer> { if (this.around && from === undefined && action === "leave") return Promise.resolve({ done: true } as Answer); return this.send({ do: "request", session, component, action, once: newName(), ...(from === undefined ? {} : { from }), ...(sent ? { with: sent } : {}) }); }
  /** A definition as a look at it tells it, as far as this page reads it. Nothing: not there, or not for this agent. What somebody kept for fewer is seen
   *  through the session it is in, so that session is named with it, as packages/view does; a server before becc4cea8 refuses a message that names it. */
  private definition(name: string): Promise<Defined | undefined> {
    let has = this.defined.get(name); if (has) return has;
    has = this.send({ do: "look at definitions", name, ...(this.through !== undefined && name.startsWith("agent/") ? { session: this.through } : {}) }).then((a) => { const d = a.done && typeof a.seen === "object" && a.seen !== null && !Array.isArray(a.seen) ? a.seen as Defined : undefined; if (!d && a.because === "server") this.defined.delete(name); return d; });
    this.defined.set(name, has); return has;
  }
  /** The visuals of a definition with those of every definition it is of (`visualsOver`). Nothing: not there, or not for this agent. */
  visuals(name: string): Promise<Visuals | undefined> {
    let has = this.known.get(name); if (has) return has;
    has = (async () => {
      const d = await this.definition(name); if (!d) { if (!this.defined.has(name)) this.known.delete(name); return undefined; }
      return visualsOver(d.of === undefined ? undefined : await this.visuals(d.of), d.visuals);
    })();
    this.known.set(name, has); return has;
  }
  /** The actions of a definition with those of every definition it is of, each as far as this page reads it: what it takes and what it tells. */
  async actions(name: string): Promise<Named<Acts>> { const d = await this.definition(name); return d ? { ...(d.of === undefined ? undefined : await this.actions(d.of)), ...d.actions } : {}; }

  /** Every definition that one is of, by name. */
  async kinds(name: string): Promise<ReadonlyMap<string, { readonly of?: string }>> { const all = new Map<string, { readonly of?: string }>(); for (let now: string | undefined = name; now !== undefined && !all.has(now);) { const of: string | undefined = (await this.definition(now))?.of; all.set(now, of === undefined ? {} : { of }); now = of; } return all; }

  /** Holds open what a role sees: one look for each place it sees that lies in no other. `told` is called with each answer. Held open, a look tells
   *  everything in its component, however far in, each whole; a single look tells of what a component contains only what is directly in it. */
  async watch(session: string, from: string, told: () => void): Promise<Watch> {
    const first = await this.send({ do: "look", session, from }); if (!first.done) throw new Error(saidBy(first));
    const sees = (Array.isArray(first.seen) ? first.seen : []).flatMap((s: { name?: unknown }) => typeof s.name === "string" ? [s.name] : []), within = (name: string, place: string) => place === "/" || name === place || name.startsWith(place + "/");
    const places = sees.filter((p, i) => sees.indexOf(p) === i && !sees.some((o) => o !== p && within(p, o))).map((name) => ({ name, use: undefined as Use | undefined, is: "open" as Watch["is"], why: undefined as string | undefined, close: () => {} }));
    let time = first.time ?? 0, closed = false, components: ReadonlyMap<string, Held> = new Map();
    const tell = () => { const now = new Map<string, Held>(); for (const p of places) if (p.use) allIn(p.name, p.use, now); components = now; told(); };
    const open = (p: typeof places[number], tries: number) => {
      const s = this.socket(() => s.send(JSON.stringify({ do: "look", session, from, component: p.name, open: true }))); let begins = true, over = false; p.is = "open";
      const ends = (why?: string) => {
        if (over) return; over = true; s.close(); if (why === undefined || closed) return;
        p.is = "broken"; p.why = why; tell(); setTimeout(() => { if (!closed && p.is === "broken") open(p, tries + 1); }, Math.min(30, 2 ** tries) * 1000);
      };
      s.onmessage = ({ data }) => {
        for (const due of [...this.dues]) due(); if (over) return; let a: Answer; try { a = answerIn(String(data)); } catch (e) { return ends((e as Error).message); }
        if (!a.done) { if (a.because === "server") return ends(a.why ?? "The server cannot now."); over = true; s.close(); p.is = "over"; p.why = saidBy(a); p.use = undefined; return tell(); }
        // the first answer is whole, also after a break; each one after it says what differs
        if (typeof a.seen === "object" && a.seen !== null) { const { name: _, ...said } = a.seen as Use & { name?: string }; p.use = laidOver(begins ? undefined : p.use, said); }
        time = a.time ?? time; begins = false; tries = 0; p.why = undefined;
        // an answer too long for one comes in several, each but the last with `cut`: the page is told when all of it is here
        if (!a.cut) tell();
      };
      s.onclose = () => ends("The way to the server of the sessions is lost.");
      p.close = () => ends();
    };
    for (const p of places) open(p, 0);
    const now = (): Watch["is"] => places.every((p) => p.is === "over") ? "over" : places.some((p) => p.is === "broken") ? "broken" : "open";
    return { get is() { return now(); }, get why() { const is = now(); return is === "open" ? undefined : places.find((p) => p.is === is)?.why; }, get time() { return time; }, get components() { return components; }, close: () => { closed = true; for (const p of places) p.close(); } };
  }

  /** The socket of the requests is closed; the looks are closed by whoever holds them. */
  close() { this.requests?.socket.close(); this.requests = undefined; }

  /** Requests an action that stays open; `told` is given each answer to it, and a refusal in its place where the way to the server is lost. It is not
   *  opened again by itself: what was held would come back when nobody holds it any more. */
  hold(session: string, from: string, component: string, action: string, sent: Named<Data>, told: (a: Answer) => void): HeldRequest {
    const once = newName(), message = (data: Named<Data>): Message => ({ do: "request", session, from, component, action, with: data, once, open: true });
    if (!this.requests || this.requests.socket.readyState > WebSocket.OPEN) {
      const socket = this.socket(() => { for (const h of one.held) h.begins(); }), one = this.requests = { socket, waits: [] as ((a: Answer) => void)[], held: new Set<{ begins(): void; lost(why: string): void }>() }; let why = "The way to the server of the sessions is lost.";
      socket.onmessage = ({ data }) => { let a: Answer; try { a = answerIn(String(data)); } catch (e) { why = (e as Error).message; return socket.close(); } one.waits.shift()?.(a); };
      socket.onclose = () => { if (this.requests === one) this.requests = undefined; for (const h of [...one.held]) h.lost(why); };
    }
    // The server lets go when it hears no more of a hand: what is held is sent again five times within the seconds its answer says, also where it is as it was.
    // And never sooner than SENT_AGAIN.least, however soon the server says that it lets go: a page never floods it.
    // A browser slows the timers of a page that nobody sees, and not what comes from the server: so it is sent, where it is due, with each thing a look tells too.
    let again: ReturnType<typeof setInterval> | undefined, every = Infinity, sentAt = 0; const due = () => { if (performance.now() - sentAt >= every && socket.readyState === WebSocket.OPEN) say(last, answered); }, rests = () => { clearInterval(again); this.dues.delete(due); }, ends = () => { over = true; rests(); };
    const { socket, waits, held } = this.requests!; let over = false, last = message(sent), isSent = false, isThere: boolean | undefined;
    const say = (m: Message, hears: (a: Answer) => void) => { sentAt = performance.now(); waits.push(hears); socket.send(JSON.stringify(m)); }, answered = (a: Answer) => {
      isThere ??= a.done; if (over) return;
      if (a.done && a["held for"] !== undefined && again === undefined) { every = Math.max(SENT_AGAIN.least, a["held for"] / SENT_AGAIN.times) * 1000; this.dues.add(due); again = setInterval(() => { if (socket.readyState === WebSocket.OPEN) say(last, answered); }, every); }
      if (!a.done && a.because === "message") rests();
      told(a);
    };
    // the last one not sent yet goes when the socket is open: of a request that is held only the newest data count
    const one = { begins: () => { isSent = true; say(last, answered); }, lost: (why: string) => { if (over) return; ends(); held.delete(one); told({ done: false, because: "server", why: `It is not held any more: ${why}`, instead: "Look at what is so now, and request it again." }); } };
    held.add(one); if (socket.readyState === WebSocket.OPEN) one.begins();
    return {
      change: (data) => { if (over) return; last = message(data); if (isSent && socket.readyState === WebSocket.OPEN) say(last, answered); },
      close: () => { if (over) return; ends(); const { open: _, ...ended } = last; if (isSent && isThere !== false && socket.readyState === WebSocket.OPEN) say(ended as Message, () => {}); held.delete(one); },
    };
  }
}
