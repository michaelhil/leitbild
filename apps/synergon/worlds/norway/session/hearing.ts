// What is heard of the machines of a session: of the one somebody sits in as its driver hears it, and of every other one more faintly, the farther
// off the less, from its own side. A component's definition names the variable each voice follows (./visual.ts, "sound"); the voices are those of the
// machines' own pages (../../../viewer/src/drive-sound.ts), made by the browser's own audio. Nothing is decided here: what sounds, the engine told.
// All is silent while the session's time stands, when the page is left, and when nobody tells it anything more.
import { button, h, store, stored } from "../../../packages/bar/dom.ts"; import type { Read } from "../../../shared/simulation.ts"; import { voices } from "../../../viewer/src/drive-sound.ts";
import { Sound } from "../line-sound.ts"; import { VOICES, type Shown, type Sounding } from "./visual.ts"; import { placed, type Between } from "./words.ts";

type P3 = readonly [number, number, number];
/** m: nobody outside hears one louder than from here; and how loud that is, of what its driver hears. */ const NEAR = 10, OUTSIDE = .7;
/** So many are heard at once: the loudest. Each is a whole set of voices. */ export const MOST = 4;
/** m/s: slower than this is not going back: a machine at rest gives a little under its load. */ const BACKS = .05;
/** ms after which time that did not go on stands. */ const STANDS = 600;
/** Whether the visitor wants it, as on the machines' own pages, and there as here. */ const KEPT = "synergon.driveSound";
/** Those that go from one word to the next bit by bit; the others are as they were told last. */ const GLIDES: ReadonlySet<string> = new Set(["beat", "effort", "rolls", "slips", "gravel"]);

/** How loud one is from outside, `off` metres from it, of what its driver hears: half as loud at twice as far, and gone at `far`. */
export const loudAt = (off: number, far: number): number => off >= far ? 0 : OUTSIDE * NEAR / Math.max(NEAR, off) * Math.min(1, 2 * (far - off) / far);
/** What each voice follows, `part` of the way from one word to the next. */
export function readsAt(was: Sounding | undefined, now: Sounding, part: number): Record<string, number> {
  const k = Math.min(1, Math.max(0, part)), out: Record<string, number> = {};
  for (const v of VOICES) { const b = now.says[v] ?? 0, a = was?.says[v] ?? b; out[v] = GLIDES.has(v) ? a + (b - a) * k : v === "back" && b > -BACKS ? 0 : b; } return out;
}
/** One that is heard: how loud, 0 to 1; from which side, -1 all to the left, 1 all to the right; and what its voices follow. */
export interface Near { name: string; loud: number; side: number; is: Record<string, number> }
/** Who is heard at a picture taken from `eye` towards `aim` (x east, y up, z south), the loudest first. `inside`: the one whoever listens sits in. `where` one is. */
export function heardOf(w: Between, inside: string | undefined, eye: P3, aim: P3, where: (s: Shown) => P3): Near[] {
  const fx = aim[0] - eye[0], fz = aim[2] - eye[2], flat = Math.hypot(fx, fz) || 1, all: Near[] = [];
  for (const { name, sound } of w.b.all) {
    if (!sound) continue; const is = readsAt(w.a.all.find((s) => s.name === name)?.sound, sound, w.part); if (name === inside) { all.push({ name, loud: 1, side: 0, is }); continue; }
    const [x, y, z] = where(placed(name, w)!), dx = x - eye[0], dz = z - eye[2], off = Math.hypot(dx, y - eye[1], dz), loud = loudAt(off, sound.far); if (loud > 0) all.push({ name, loud, side: .8 * (dz * fx - dx * fz) / flat / Math.max(NEAR, off), is });
  }
  return all.sort((a, b) => b.loud - a.loud).slice(0, MOST);
}

/** All voices, each under its own name. */ const ALL = Object.fromEntries(VOICES.map((v) => [v, v])) as Record<(typeof VOICES)[number], string>;
/** The same audio context with another end, for voices that play into its `destination`: so each machine has its own loudness and side. */
const endingIn = (ctx: BaseAudioContext, end: AudioNode): BaseAudioContext => new Proxy(ctx, { get(c, name) { if (name === "destination") return end; const v: unknown = Reflect.get(c, name, c); return typeof v === "function" ? v.bind(c) : v; } });
interface Place { name?: string; loud: AudioParam; side: AudioParam; tell(is?: Read): void; /** The blows its machine had when last told, and those played here: a place that goes to another machine plays none for what that one had before. */ had: number; blows: number }
/** The voices of several machines in one audio context: told many times a second who is heard, or nothing, and then silent at once. */
export function crowd(ctx: BaseAudioContext): (is?: readonly Near[]) => void {
  const places: Place[] = [], one = (): Place => { const side = ctx.createStereoPanner(), loud = ctx.createGain(); loud.gain.value = 0; loud.connect(side); side.connect(ctx.destination); const p: Place = { loud: loud.gain, side: side.pan, tell: voices(endingIn(ctx, loud), ALL), had: 0, blows: 0 }; places.push(p); return p; };
  return (is = []) => {
    const now = ctx.currentTime; for (const p of places) if (!is.some((n) => n.name === p.name)) { p.tell(); delete p.name; }
    for (const n of is) {
      const blows = n.is.knock ?? 0; let p = places.find((q) => q.name === n.name); if (!p) { p = places.find((q) => q.name === undefined) ?? one(); p.name = n.name; p.had = blows; p.loud.cancelScheduledValues(now); p.loud.setValueAtTime(n.loud, now); p.side.setValueAtTime(n.side, now); }
      if (blows > p.had) p.blows++; p.had = blows; p.loud.setTargetAtTime(n.loud, now, .1); p.side.setTargetAtTime(n.side, now, .1); p.tell({ ...n.is, knock: p.blows });
    }
  };
}

/** The sound of a way of getting about in a session, with its switch, which the key M works too: on at first, and then as it was left. */
export class Hearing {
  private on = stored(KEPT) !== "off"; private live = false; private time?: number; private since = -Infinity; private readonly sound = new Sound<readonly Near[]>(crowd);
  readonly at = button("Sound", () => { this.on = !this.on; store(KEPT, this.on ? "on" : "off"); this.show(); });
  constructor() { this.at.append(h("kbd", "dr-keys dr-easy", "M")); this.show(); globalThis.addEventListener?.("keydown", (x) => { const e = x as KeyboardEvent; if (e.code === "KeyM" && !document.querySelector("dialog[open]") && this.live && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as Element).closest?.("input, select, textarea")) this.at.click(); }); }
  private show() { this.at.setAttribute("aria-pressed", String(this.on)); if (!this.on) this.sound.hear(); }
  /** One picture. Nothing told yet, or the session's time stands: silence. */
  hear(w: Between | undefined, inside: string | undefined, eye: P3, aim: P3, where: (s: Shown) => P3, now = performance.now()) {
    this.live = !!w?.b.all.some((s) => s.sound); if (w && w.b.time !== this.time) { if (this.time !== undefined) this.since = now; this.time = w.b.time; }
    const all = this.on && this.live && now - this.since < STANDS ? heardOf(w!, inside, eye, aim, where) : []; this.sound.hear(all.length ? all : undefined);
  }
  /** Somebody goes on in another way: nothing is heard any more. */
  gone() { this.live = false; delete this.time; this.since = -Infinity; this.sound.hear(); }
}
