// The law at the berth, for a vessel that states its thrusters: one near each end, each pushing any way. Three motions, ahead, sideways and turning, from the
// forces on the hull, and a pilot on the thrusters who lays it along a line and stops it there. The caller holds the motion and steps it, as with law.ts, whose
// drag ahead this law shares, so that the two agree where one takes over from the other.
//
//  - The water. What a hull's long side drives before it moves with it: half a cylinder of the draught, along the whole length (`water`, in shares of the
//    vessel's own weight). Moving askew, the hull is a short wing on edge: the same water leaves it at the end that follows. Pushed aside, every metre of its
//    length holds against the water by the square of its own way sideways.
//  - The thrusters. Each pushes any way up to its pull, and its push follows the pilot no faster than from full one way to full the other in `reverses`.
//  - The pilot knows the vessel's figures and place exactly. What this leaves out stands in DOCK_MISSES.
// Per kilogram of the vessel everywhere: a push is m/s².
import { compass, turnTo } from "./frame.ts";
import { drag, type Figures, type Motion, STEP } from "./law.ts";

/** What the law at the berth holds of a vessel's thrusters and of the water beside it; `figures` makes it. */
export interface Thrusters {
  /** The most each pushes, m/s² of the vessel, and how far fore and aft of the middle they sit, m. */
  readonly pull: number; readonly at: number;
  /** The water that goes along sideways, in shares of the vessel's weight. */
  readonly water: number;
  /** What a metre of its side holds against the water, 1/m². */
  readonly side: number;
}
/** What it has beside its `Motion` here: the speed to starboard, m/s, and what the thruster ahead and the one astern push, each [ahead, to starboard], m/s². */
export interface Pushed { readonly side: number; readonly push: readonly [number, number, number, number] }

/** What this law leaves out, for whoever learns from a docking. */
export const DOCK_MISSES: readonly string[] = [
  "Calm water and no wind: nothing pushes the vessel but its own thrusters. A side wind is what makes a real docking hard.",
  "The pilot knows where the vessel is to the millimetre, and what it weighs. No sensor errs, no thruster fails and nobody is slow.",
  "The quay does not push back, and no water is caught between it and the hull. The vessel stops just clear of its fenders and is held there; a real ferry leans on them with its thrusters while it loads.",
  "The water that moves along with it and its hold against the water sideways follow from its size by rules, not from trials of a ship.",
];

const RAD = Math.PI / 180, STRIPS = 10;

/** The rules for the water: sea water, kg/m³, the hold of a rounded side against it, and how far from its middle the vessel's weight lies, in lengths. */
export const SEA = 1025, HOLD = 1, SPREAD = .25;

/** What the water does to a hull that moves ahead, sideways and turning, m/s² and m²/s² of turning. */
const resists = (f: Figures, k: Thrusters, u: number, v: number, r: number) => {
  let Y = 0, N = 0; const wide = f.length / STRIPS;
  for (let i = 0; i < STRIPS; i++) { const x = (i + .5) * wide - f.length / 2, w = v + x * r, h = -k.side * w * Math.abs(w) * wide; Y += h; N += x * h; }
  // the end that follows, where the water that went along leaves the hull
  const x = -Math.sign(u) * f.length / 2, leaves = -k.water / f.length * Math.abs(u) * (v + x * r);
  return { X: (1 + k.water) * v * r - drag(f, u), Y: Y + leaves - u * r, N: N + x * leaves - k.water * u * v };
};
const inertia = (f: Figures, k: Thrusters) => ({ side: 1 + k.water, turn: f.length ** 2 * (SPREAD ** 2 + k.water / 12) });

/** How fast the pilot takes out what is wrong, s: a speed, a place or a heading, and the last of the way to where the vessel lies. By the time it sails one of its lengths at top
 *  speed, so that a boat is as quick at its berth as it is small. */
export const eases = (f: Figures) => { const own = f.length / f.top; return { speed: .4 * own, place: 1.4 * own, rest: .8 * own }; };
/** What the pilot wants now: the speeds along a line and to starboard of it, m/s, how the first should change, m/s², and the line's bearing and how fast it bends, degrees a second. It heads along the line, or astern along it, as it lies now. */
export interface Wants { readonly along: number; readonly gains: number; readonly aside: number; readonly line: number; readonly turn: number }

/** The motion one STEP on, with the pilot on the thrusters. */
export const pilot = (f: Figures, k: Thrusters, m: Motion, p: Pushed, to: Wants): { m: Motion; p: Pushed } => {
  const u = m.speed, v = p.side, r = m.turn * RAD, water = resists(f, k, u, v, r), takes = eases(f), J = inertia(f, k), off = turnTo(m.heading, to.line), a = off * RAD, heads = Math.abs(off) < 90 ? off : turnTo(m.heading, to.line + 180);
  const wu = to.along * Math.cos(a) - to.aside * Math.sin(a), wv = to.along * Math.sin(a) + to.aside * Math.cos(a), wr = to.turn * RAD + heads * RAD / takes.place;
  const X = to.gains * Math.cos(a) + (wu - u) / takes.speed - water.X, Y = J.side * (to.gains * Math.sin(a) + (wv - v) / takes.speed) - water.Y, N = J.turn * (wr - r) / takes.speed - water.N;
  const pace = 2 * k.pull * STEP / f.reverses, wanted = [X / 2, Y / 2 + N / (2 * k.at), X / 2, Y / 2 - N / (2 * k.at)], push = [0, 0, 0, 0];
  for (const i of [0, 2]) {
    const most = Math.min(1, k.pull / Math.hypot(wanted[i]!, wanted[i + 1]!)), dx = wanted[i]! * most - p.push[i]!, dy = wanted[i + 1]! * most - p.push[i + 1]!, part = Math.min(1, pace / Math.hypot(dx, dy));
    push[i] = p.push[i]! + (dx * part || 0); push[i + 1] = p.push[i + 1]! + (dy * part || 0);
  }
  const speed = u + (push[0]! + push[2]! + water.X) * STEP, side = v + (push[1]! + push[3]! + water.Y) / J.side * STEP, turn = r + (k.at * (push[1]! - push[3]!) + water.N) / J.turn * STEP;
  const mid = m.heading * RAD + turn * STEP / 2, s = Math.sin(mid), c = Math.cos(mid);
  return {
    m: { ...m, t: m.t + STEP, east: m.east + (speed * s + side * c) * STEP, north: m.north + (speed * c - side * s) * STEP, heading: compass(m.heading + turn / RAD * STEP), speed, turn: turn / RAD, helm: 0, ordered: {}, coming: [] },
    p: { side, push: push as unknown as Pushed["push"] },
  };
};
