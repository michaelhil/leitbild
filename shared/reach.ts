// Work done through an opening or in the open: who can see it, and whose arm is long enough. The openings, the places to stand, the points
// and what is in sight from which height come from the model (the spec's [openings] and [work], generator/sight.ts); the people are the platform's own. Pure geometry.
//
// Seen from the side of one opening: `u` goes inward from the wall's outer face, `z` up, in the model's heights. A person stands with
// the front of the body against the wall, feet on a platform; the eyes are then at the outer face. In the open it is the same without a
// wall: what is reached over is the lower edge, from the body to its far side, and there is no upper one.
import type { ManifestWork } from "./manifest.ts";

/** The two ends of who is planned for, from a survey of US Army personnel of 2012: somebody between them is served where both are.
 *  A person as the standing figure of the platform has it (shared/reach.test.ts measures it again): heights above the floor of the eyes,
 *  the shoulder joint and the hip joint; the straight arm from the shoulder joint to the knuckles; half the depth of the chest. Metres. */
export interface Body { id: string; label: string; means: string; sex: "female" | "male"; shape: Record<string, number>; eye: number; shoulder: number; hip: number; arm: number; half: number }
export const BODIES: readonly Body[] = [
  { id: "P5 woman", label: "Small woman", means: "1.53 m, shorter than 19 in 20 US women", sex: "female", shape: { stature: 1525, mass: 58.3 }, eye: 1.449, shoulder: 1.214, hip: .826, arm: .563, half: .119 },
  { id: "P95 man", label: "Tall man", means: "1.87 m, taller than 19 in 20 US men", sex: "male", shape: { stature: 1870, mass: 96.6 }, eye: 1.779, shoulder: 1.513, hip: 1.05, arm: .698, half: .133 },
];

/** Nearer to the limit than what the model's own sizes can be off is no answer. */
export type Word = "yes" | "no" | "too close to call";
type At = readonly [u: number, z: number];
type Work = Omit<ManifestWork, "sight">;

/** Where the front of the body is at place `k` (one for each opening, in the open only one), and the direction from the work to the person,
 *  in radians: in the open they face the middle of the points. */
export function place(w: Work, k: number): { x: number; y: number; turn: number } {
  const o = w.opening; if (o) { const turn = k / o.count * 2 * Math.PI; return { x: o.outer * Math.cos(turn), y: o.outer * Math.sin(turn), turn }; }
  const [x, y] = w.stand!.at, mid = (i: 0 | 1) => w.points.reduce((a, p) => a + p[i], 0) / w.points.length; return { x, y, turn: Math.atan2(y - mid(1), x - mid(0)) };
}
/** The edges the arm and the body pass, how thick they are, and how far from the middle the shoulder of the reaching arm can be: in the open
 *  as far as at an opening of the 40 cm that somebody stands in. */
const gap = ({ opening: o, stand, sight }: ManifestWork) => o ? { low: o.low, high: o.high, deep: o.outer - o.inner, side: Math.max(0, o.width / 2 - .06) } : { low: sight.over?.height ?? stand!.at[2], high: Infinity, deep: sight.over?.depth ?? 0, side: .14 };
/** The height of the feet: on the floor there is, or on a platform so far below the opening's lower edge. */
export const feetAt = (w: ManifestWork, edge: number) => w.opening ? w.opening.low - edge : w.stand!.at[2];

/** How long a string from `a` outside or in the opening to `b` inside is, drawn tight over the opening's edges; `aside`: how far one is
 *  beside the other. Infinite where it cannot pass. */
export function string(w: ManifestWork, a: At, b: At, aside = 0): number {
  const { low, high, deep } = gap(w), A: At = [0, low], B: At = [deep, low], C: At = [0, high], D: At = [deep, high], ok = (z: number) => z > low - 1e-9 && z < high + 1e-9;
  let best = Infinity;
  for (const over of [[], [A], [B], [A, B], [C], [D], [C, D]] as At[][]) {
    const way = [a, ...over, b]; let long = 0, free = true;
    for (let i = 1; i < way.length; i++) { const [p, q] = [way[i - 1]!, way[i]!]; long += Math.hypot(q[0] - p[0], q[1] - p[1]); for (const u of [0, deep]) if (p[0] < u !== q[0] < u || p[0] === u || q[0] === u) free &&= ok(p[0] === q[0] ? p[1] : p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0])); }
    if (free && long < best) best = long;
  }
  return Math.hypot(best, aside);
}
/** A point as seen from place `k`: how far in, how far beside its middle, how high. */
export const seenFrom = (w: Work, [x, y, z]: readonly [number, number, number], k: number) => { const p = place(w, k), c = Math.cos(p.turn), s = Math.sin(p.turn); return { u: (p.x - x) * c + (p.y - y) * s, v: Math.abs((y - p.y) * c - (x - p.x) * s), z }; };

/** The openings with room to stand in front of them, for feet at `feet`: each on a platform of its own. */
export const usable = (w: ManifestWork, feet: number): number[] => w.sight.stand.flatMap((z, k) => z <= feet + 1e-9 ? [k] : []);

/** How a person stands: upright; bent forward from the hip joints with a straight back, the hips as far behind the wall as the chest needs
 *  to clear the lower edge; or, which reaches furthest, bent round the edge (round the hips, where the edge is below them) with the back
 *  rounded over it. A real person is somewhere between the last two. Bending stops where the back is level: lower reaches more, but is no
 *  posture to work in. */
export type Posture = "upright" | "straight" | "round";
/** The places the shoulder joint can be, for feet at `feet`. */
export function shoulders(w: ManifestWork, b: Body, feet: number, how: Posture): At[] {
  const out: At[] = [[-b.half, feet + b.shoulder]], hips = feet + b.hip, trunk = b.shoulder - b.hip; if (how === "upright") return out;
  const { low, high } = gap(w), hinge = Math.max(low, hips), above = feet + b.shoulder - hinge; if (above <= 0) return out;
  for (let d = 3; d <= 87; d += 3) {
    const s = Math.sin(d * Math.PI / 180), c = Math.cos(d * Math.PI / 180);
    if (how === "round") { out.push([above * s - b.half * c, hinge + above * c + b.half * s]); continue; }
    // how far along the straight trunk, from the hip joints, the edge touches its front
    const touch = Math.max(0, (low + b.half * s - hips) / c); if (touch < trunk) out.push([Math.min(-b.half, -b.half * c - touch * s) + trunk * s, hips + trunk * c]);
  }
  return out.filter(([u, z]) => u <= 0 || z < high - b.half / 2);
}
/** How much too short the arm is for each point, through the opening nearest to it; below 0, what is to spare. */
export function short(w: ManifestWork, b: Body, feet: number, how: Posture, ways = usable(w, feet)): number[] {
  const from = shoulders(w, b, feet, how), { side } = gap(w);
  return w.points.map((p) => Math.min(...ways.flatMap((k) => { const at = seenFrom(w, p, k); return from.map((a) => string(w, a, [at.u, at.z], Math.max(0, at.v - side))); })) - b.arm);
}

/** Which points are in sight from eyes at height `z`, as bits, through any of these openings. */
export const inSight = (w: ManifestWork, z: number, through: readonly number[]): number => { const i = Math.round((z - w.sight.from) / w.sight.step); return through.reduce((a, k) => a | (w.sight.through[k]![i] ?? 0), 0); };
export const count = (bits: number) => { let n = 0; for (let b = bits; b; b >>>= 1) n += b & 1; return n; };
/** `reaches`: how many points; `short`: how much too short the arm is for the furthest of them. */
interface Arm { reaches: number; short: number }
/** Seeing is worked out upright, reaching leaning in: with a straight back (`sure`) and at best (`best`), a yes or a no only where both say so. */
export interface Answer { sees: number; sight: Word; sure: Arm; best: Arm; reach: Word }
/** What a person on a platform at `feet` (a height of the model) can do, going round to every opening with room to stand. Whether there
 *  is room can be off as much as everything else: a yes holds with the fewest openings there may be, a no with the most. */
export function answer(w: ManifestWork, b: Body, feet: number): Answer {
  const all = w.points.length, ways = usable(w, feet), room = [feet - w.range, feet, feet + w.range].map((z) => usable(w, z)), sees = (z: number, from = ways) => count(inSight(w, z, from));
  const near = [-1, -.5, 0, .5, 1].flatMap((k) => room.map((from) => sees(feet + b.eye + k * w.range, from) === all));
  // each opening's own, once; a person takes the best of those there is room at
  const own = (how: Posture) => new Map(room[2]!.map((k) => [k, short(w, b, feet, how, [k])])), straight = own("straight"), round = own("round");
  const arm = (from: number[], at: (k: number, n: number) => number): Arm => { const s = w.points.map((_, n) => Math.min(...from.map((k) => at(k, n)))); return { reaches: s.filter((x) => x <= 0).length, short: Math.max(...s) }; };
  const stiff = (k: number, n: number) => straight.get(k)![n]!, either = (k: number, n: number) => Math.min(stiff(k, n), round.get(k)![n]!);
  return { sees: sees(feet + b.eye), sight: near.every((x) => x) ? "yes" : near.some((x) => x) ? "too close to call" : "no", sure: arm(ways, stiff), best: arm(ways, either),
    reach: arm(room[2]!, either).short > w.range ? "no" : arm(room[0]!, stiff).short < -w.range ? "yes" : "too close to call" };
}

/** Platforms worth asking about, from the highest down, told by how far above one the lower edge of the opening is: between that and
 *  nothing else lies a guess, as the height of a building's floor would be. */
const STEP = .02;
const EDGE = [.5, 1.6] as const;
export const edges = (): number[] => Array.from({ length: Math.round((EDGE[1] - EDGE[0]) / STEP) + 1 }, (_, i) => Math.round((EDGE[0] + i * STEP) * 100) / 100);
/** What each person can do at each of these heights of the edge; in the open, on the one floor there is. */
export function scan(w: ManifestWork): readonly { edge: number; of: Answer[] }[] { let all = scanned.get(w); if (!all) scanned.set(w, all = (w.opening ? edges() : [0]).map((edge) => ({ edge, of: BODIES.map((b) => answer(w, b, feetAt(w, edge))) }))); return all; }
const scanned = new WeakMap<ManifestWork, { edge: number; of: Answer[] }[]>();
/** The unbroken stretches of heights with a yes, each from its lowest to its highest. */
export function stretches<T extends { edge: number }>(all: readonly T[], yes: (x: T) => boolean): [number, number][] {
  const runs: [number, number][] = []; let open = false;
  for (const x of all) { if (!yes(x)) open = false; else if (open) runs.at(-1)![1] = x.edge; else { runs.push([x.edge, x.edge]); open = true; } }
  return runs;
}
export const longest = (runs: readonly [number, number][]): [number, number] | undefined => [...runs].sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
