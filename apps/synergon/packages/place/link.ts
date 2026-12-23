// A page's end of a shared place (./messages.ts): it hears the program, keeps the ground as it is there, and says where everything is at the moment that is drawn, a
// little late, so that there is always a next frame to go towards. It draws nothing.
import { STEPS } from "./workplace.ts"; import { unpack, type Frame, type FromPage, type LiesHead, type Shown, type ToPage, type Whole } from "./messages.ts"; import type { Settings } from "../../shared/simulation.ts";

/** ms behind the program: two frames of its twenty a second. */ const LATE = 100;
/** ms: the levers are said again at least so often, which also says that somebody is there; and how long until a lost line is tried again, or one that never stood. */ const AGAIN = 100, RETRY = 1000, LATER = 5000; /** Frames that wait to be drawn: a page out of sight draws none, and takes the oldest in without. */ const MOST = 40;
export interface Lying { head: LiesHead; readonly heights: Int32Array; readonly floor: Int32Array; /** Squares that changed since whoever draws it looked last. */ fresh: Set<number> }
const past = (a: number, b: number, u: number, round = 0) => { let d = b - a; if (round) d -= Math.round(d / round) * round; return a + d * u; };

export class Link {
  whole?: Whole; readonly lies = new Map<string, Lying>(); /** Counts up with every whole place that comes. */ turn = 0;
  /** What this page sits in; why it does not; and what only it is told. */ seat: string | null = null; why = ""; readings: Readonly<Record<string, number>> = {}; settings: Settings = {}; note?: { text: string; grave?: 1 | 2 }; /** The line stands. */ joined = false; /** Why it does not, where the program has said it. */ trouble = ""; private over = false;
  private socket?: WebSocket; private wants?: string; private answer?: () => void; private n = 0; private said = ""; private at = 0; private frames: { ms: number; head: Whole | Frame; rows: Int32Array[] }[] = []; private readonly late: number[] = []; /** Readings that go round and round, in whole turns. */ private turns = new Set<string>();
  constructor(private readonly address: string, private readonly who: { key: string; name: string }) { this.open(); }
  private open() {
    const s = this.socket = new WebSocket(this.address); s.binaryType = "arraybuffer"; s.onopen = () => { this.joined = true; this.n = Date.now(); if (this.wants) this.tell({ sit: this.wants, ...this.who }); }; s.onclose = ({ reason }) => { this.joined = false; this.trouble = reason; if (!this.over) setTimeout(() => { if (!this.over) this.open(); }, this.whole && !reason ? RETRY : LATER); };
    s.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => { if (typeof data === "string") return this.hear(JSON.parse(data) as ToPage); const { head, rows } = unpack(data), ms = head.step / STEPS * 1000; this.late.push(performance.now() - ms); if (this.late.length > 40) this.late.shift(); if (head.whole) this.begin(head, rows); this.frames.push({ ms, head, rows }); if (this.frames.length > MOST) { this.frames.shift(); this.take(this.frames[0]!); } };
  }
  private begin(w: Whole, rows: Int32Array[]) { this.whole = w; this.turn++; this.turns = new Set(Object.values(w.machines).flatMap((m) => m.tables.readings.filter((r) => r.unit === "turn").map((r) => r.id))); this.frames = []; this.late.splice(0, this.late.length - 1); this.lies.clear(); w.lies.forEach((head, k) => { const heights = rows[k * 2]!.slice(), floor = rows[k * 2 + 1]!; this.lies.set(head.id, { head, heights, floor: floor.length ? floor : new Int32Array(heights.length), fresh: new Set() }); }); }
  private hear(m: ToPage) { if ("seat" in m) { this.seat = m.seat; this.why = m.why ?? ""; if (m.seat === null) delete this.wants; this.answer?.(); } else { this.readings = m.readings; this.settings = m.settings; if (m.note) this.note = m.note; else delete this.note; } }
  private tell(m: FromPage) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)); }
  /** For good. */
  close() { this.over = true; this.socket?.close(); }
  /** Asks for a seat; done when the program has answered. */
  sit(machine: string) { this.wants = machine; return new Promise<void>((done) => { this.answer = done; this.tell({ sit: machine, ...this.who }); }); }
  leave() { if (this.wants === undefined) return; delete this.wants; this.seat = null; this.readings = {}; this.tell({ leave: true }); }
  set(change: Settings) { this.tell({ set: change }); }
  /** Where the levers stand: said when they move, and now and then. */
  steer(levers: Readonly<Record<string, number>>) { const now = performance.now(), text = JSON.stringify(levers); if (this.seat === null || text === this.said && now - this.at < AGAIN) return; this.said = text; this.at = now; this.tell({ n: ++this.n, levers }); }
  /** Stone on its way down at the moment that is drawn. */
  get falls() { const h = this.frames[0]?.head; return h && !h.whole ? h.falls : []; }
  /** The place at the moment that is drawn: the ground brought up to it, and where each machine is. */
  now(): Readonly<Record<string, Shown>> {
    const all = this.frames, t = performance.now() - Math.min(...this.late) - LATE; while (all.length > 1 && all[1]!.ms <= t) { all.shift(); this.take(all[0]!); } const a = all[0], b = all[1]; if (!a) return {}; if (!b || t <= a.ms) return a.head.machines;
    const u = (t - a.ms) / (b.ms - a.ms), out: Record<string, Shown> = {}; for (const [id, m] of Object.entries(a.head.machines)) { const n = b.head.machines[id]; if (!n) { out[id] = m; continue; } const p = m.at, q = n.at, round = 2 * Math.PI;
      out[id] = { ...m, at: { x: past(p.x, q.x, u), y: past(p.y, q.y, u), z: past(p.z, q.z, u), yaw: past(p.yaw, q.yaw, u, round), pitch: past(p.pitch, q.pitch, u), roll: past(p.roll, q.roll, u) }, shows: Object.fromEntries(Object.entries(m.shows).map(([k, v]) => [k, past(v, n.shows[k] ?? v, u, this.turns.has(k) ? 1 : 0)])) }; }
    return out;
  }
  private take({ head, rows }: { head: Whole | Frame; rows: Int32Array[] }) { if (head.whole) return; head.lies.forEach(({ id, at }, k) => { const l = this.lies.get(id), r = rows[k]!; if (!l) return; l.head = { ...l.head, at }; for (let i = 0; i < r.length; i += 2) { l.heights[r[i]!] = r[i + 1]!; l.fresh.add(r[i]!); } }); }
}
