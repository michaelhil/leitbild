// What a person's hands mean to the vehicle they drive: keys (or buttons, a stick, a controller, named as keys by the page) in, the
// engine's words and levers out. It knows no page and no machine but through its table.
// Two groups, no switch (decided 17 December): pressed once, the arrows tell the vehicle (up faster, down slower and at last stop, left
// and right the next road on that side); held, W A S D are the person's own hands (go, brake and then back, steer); letting go gives the
// vehicle back to what it was told. Space stops and stands, never starts; T turns round. The other way, for one sitting with a person
// only: one key switches between telling (every key pressed) and own hands (every key held). The one that loses is deleted.
// A mistake shows its help at the moment it is made, and is counted: how often people mix the two up is the measure.

export type Act = "faster" | "slower" | "left" | "right" | "stop" | "round" | "go" | "brake" | "steerLeft" | "steerRight" | "switch";
/** One vehicle's table: which key does what, how big a step of speed is, and which way of driving. */
export interface Table { keys: Readonly<Record<string, Act>>; stepKmh: number; scheme: "two groups" | "switch" }
export const CAR: Table = {
  keys: { ArrowUp: "faster", ArrowDown: "slower", ArrowLeft: "left", ArrowRight: "right", Space: "stop", KeyT: "round", KeyW: "go", KeyS: "brake", KeyA: "steerLeft", KeyD: "steerRight", KeyQ: "switch" },
  stepKmh: 5, scheme: "two groups",
};
/** s: an arrow held this long is somebody trying to steer or drive with it; up and down held on step again every REPEAT s; a hand key let
 *  go within TAP s was only tapped. */
const HELD = 0.6, REPEAT = 0.4, TAP = 0.3;
/** In the switched way, the same key means one thing when telling and another with own hands. */
const AS_HAND: Partial<Record<Act, Act>> = { faster: "go", slower: "brake", left: "steerLeft", right: "steerRight" };
const AS_TOLD: Partial<Record<Act, Act>> = { go: "faster", brake: "slower", steerLeft: "left", steerRight: "right" };
const HAND = new Set<Act>(["go", "brake", "steerLeft", "steerRight"]);

export interface Said { word: string; with?: Readonly<Record<string, unknown>> }
/** What the engine says of the vehicle (its `ahead` and readings): what the road allows here and how fast it goes, km/h; its set speed;
 *  the side still chosen. */
export interface Seen { allowsKmh: number; kmh: number; set: number | "road" | undefined; side: 1 | -1 | undefined }
export interface Hint { id: "steer-with-hands" | "turn-with-arrows" | "hold-to-go" | "drives-on"; text: string }
/** The words to say, the levers (null: let go; left out: as they were), and a help if a mistake was just made. */
export interface HandsOut { words: Said[]; levers?: { steer: number; go: number } | null; hint?: Hint }

export class Hands {
  /** How long each act has been held, s. */ private held = new Map<Act, number>();
  private hands = false; private telling = true; private ignore = new Set<string>(); private last = new Set<string>();
  /** How often each help was shown. */ readonly mistakes: Record<Hint["id"], number> = { "steer-with-hands": 0, "turn-with-arrows": 0, "hold-to-go": 0, "drives-on": 0 };
  constructor(readonly table: Table = CAR) {}

  /** One picture: the keys down now, and what the engine said last. */
  step(dt: number, down: ReadonlySet<string>, seen: Seen): HandsOut {
    const out: HandsOut = { words: [] }, step = this.table.stepKmh, hint = (id: Hint["id"], text: string) => { this.mistakes[id]++; out.hint = { id, text }; };
    // a key still held when the way of driving was switched does nothing until it is let go
    for (const k of this.ignore) if (!down.has(k)) this.ignore.delete(k);
    const acts = new Map<Act, boolean>(); // act, and whether it was pressed just now
    for (const k of down) {
      let a = this.table.keys[k]; if (!a || this.ignore.has(k)) continue;
      if (this.table.scheme === "switch" && a !== "switch" && a !== "stop" && a !== "round") a = (this.telling ? AS_TOLD[a] : AS_HAND[a]) ?? a;
      acts.set(a, (acts.get(a) ?? false) || !this.last.has(k));
    }
    const was = new Map(this.held);
    for (const a of [...this.held.keys()]) if (!acts.has(a)) this.held.delete(a);
    for (const a of acts.keys()) this.held.set(a, (this.held.get(a) ?? -dt) + dt);
    const pressed = (a: Act) => acts.get(a) === true, repeat = (a: Act) => { const t = this.held.get(a); return t !== undefined && t >= HELD && Math.floor((t - HELD) / REPEAT) !== Math.floor((t - dt - HELD) / REPEAT); };
    const released = (a: Act) => was.has(a) && !this.held.has(a);

    if (pressed("switch")) { this.telling = !this.telling; for (const k of down) if (this.table.keys[k] !== "switch") this.ignore.add(k); }
    const speed = (kmh: number | "road" | undefined) => out.words.push({ word: "speed", with: kmh === undefined ? {} : { kmh } });
    if (pressed("faster") || repeat("faster")) speed(seen.set === "road" || (seen.set !== undefined && seen.set + step >= seen.allowsKmh) || seen.set === undefined ? "road" : seen.set + step);
    if (pressed("slower") || repeat("slower")) {
      const from = seen.set === undefined ? undefined : seen.set === "road" ? seen.allowsKmh : Math.min(seen.set, seen.allowsKmh);
      if (from !== undefined) { const to = Math.ceil(from / step) * step - step; speed(to > 0 ? to : undefined); }
    }
    if (released("faster") && (was.get("faster") ?? 0) >= HELD) hint("drives-on", "Drives on by itself. Space stops");
    for (const [a, s] of [["left", 1], ["right", -1]] as const) {
      if (pressed(a)) { if (seen.side === undefined) out.words.push({ word: "turn", with: { side: a } }); else if (seen.side !== s) out.words.push({ word: "turn", with: {} }); }
      const t = this.held.get(a); if (t !== undefined && t >= HELD && t - dt < HELD) hint("steer-with-hands", "To steer yourself, hold A or D");
    }
    if (pressed("stop")) { out.words.push({ word: "speed", with: {} }, { word: "stop" }); }
    if (pressed("round")) out.words.push({ word: "turn-round" });

    // own hands: held keys are levers; braking ends the set speed, as a brake pedal does
    const on = [...HAND].some((a) => this.held.has(a));
    if (pressed("brake") && seen.set !== undefined) speed(undefined);
    if (on) { this.hands = true; out.levers = { steer: (this.held.has("steerLeft") ? 1 : 0) - (this.held.has("steerRight") ? 1 : 0), go: this.held.has("go") ? 1 : this.held.has("brake") ? -1 : 0 }; }
    else if (this.hands) { this.hands = false; out.levers = null;
      for (const a of ["steerLeft", "steerRight"] as const) if (released(a) && (was.get(a) ?? 0) < TAP) hint("turn-with-arrows", a === "steerLeft" ? "The left arrow takes the next road on the left" : "The right arrow takes the next road on the right");
      if (released("go") && (was.get("go") ?? 0) < TAP && seen.set === undefined) hint("hold-to-go", "Hold W, or press the up arrow and it drives itself");
    }
    this.last = new Set(down); return out;
  }
  /** Which way of driving is on, in the switched way: telling, or own hands. */
  get mode() { return this.table.scheme === "two groups" ? "both" : this.telling ? "telling" : "own hands"; }
}
