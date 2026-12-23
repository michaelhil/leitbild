// What a person's hands mean to the vehicle they drive: keys (or buttons, a stick, a controller, named as keys by the page) in, the
// engine's words and levers out. It knows no page and no machine but through its table.
// W A S D held are the person's own hands (go, brake and then back, steer). F lets the vehicle drive by itself, as the road allows, and F
// again ends that; only then do Q and E take the next road on the left or the right. Whoever holds W, A, S or D, or presses Space, drives
// again. Space stops and stands, never starts; T turns round.

export type Act = "drives" | "left" | "right" | "stop" | "round" | "go" | "brake" | "steerLeft" | "steerRight";
/** One vehicle's table: which key does what. */
export type Table = Readonly<Record<string, Act>>;
export const CAR: Table = { KeyF: "drives", KeyQ: "left", KeyE: "right", Space: "stop", KeyT: "round", KeyW: "go", KeyS: "brake", KeyA: "steerLeft", KeyD: "steerRight" };
const HAND = ["go", "brake", "steerLeft", "steerRight"] as const;

export interface Said { word: string; with?: Readonly<Record<string, unknown>> }
/** What the engine says of the vehicle (its `ahead`): whether it drives by itself, and the side still chosen. */
export interface Seen { drives: boolean; side: 1 | -1 | undefined }
/** The words to say, and the levers (null: let go; left out: as they were). */
export interface HandsOut { words: Said[]; levers?: { steer: number; go: number } | null }

export class Hands {
  private hands = false; private last: ReadonlySet<Act> = new Set();
  constructor(readonly table: Table = CAR) {}

  /** One picture: the keys down now, and what the engine said last. */
  step(down: ReadonlySet<string>, seen: Seen): HandsOut {
    const out: HandsOut = { words: [] }, held = new Set([...down].flatMap((k) => this.table[k] ?? [])), pressed = (a: Act) => held.has(a) && !this.last.has(a);
    const say = (word: string, more?: Said["with"]) => out.words.push(more ? { word, with: more } : { word }), on = HAND.some((a) => held.has(a));
    // what it was told goes with it, a road still chosen too: whoever drives turns where they steer
    const ends = () => { say("speed", {}); if (seen.side !== undefined) say("turn", {}); };
    if (seen.drives && (on || pressed("drives") || pressed("stop"))) ends(); else if (pressed("drives") && !on) say("speed", { kmh: "road" });
    else if (seen.drives) for (const [a, s] of [["left", 1], ["right", -1]] as const) if (pressed(a) && seen.side !== s) say("turn", seen.side === undefined ? { side: a } : {});
    if (pressed("stop")) say("stop");
    if (pressed("round")) say("turn-round");
    if (on) { this.hands = true; out.levers = { steer: Number(held.has("steerLeft")) - Number(held.has("steerRight")), go: held.has("stop") ? 0 : held.has("go") ? 1 : held.has("brake") ? -1 : 0 }; }
    else if (this.hands) { this.hands = false; out.levers = null; }
    this.last = held; return out;
  }
}
