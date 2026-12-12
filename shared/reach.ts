// Work done through an opening: who can see it, and whose arm is long enough. The openings, the points and what is in sight from which
// height come from the model (the spec's [openings] and [work], generator/sight.ts); the people are the platform's own. Pure geometry.
//
// Seen from the side of one opening: `u` goes inward from the wall's outer face, `z` up, in the model's heights. A person stands with
// the front of the body against the wall, feet on a platform; the eyes are then at the outer face.
import type { ManifestWork } from "./manifest.ts";

/** A person as the standing figure of the platform has it (shared/reach.test.ts measures it again): heights above the floor of the eyes,
 *  the shoulder joint and the hip joint; the straight arm from the shoulder joint to the knuckles; half the depth of the chest. Metres. */
export interface Body { id: string; label: string; means: string; sex: "female" | "male"; shape: Record<string, number>; eye: number; shoulder: number; hip: number; arm: number; half: number }
export const BODIES: readonly Body[] = [
  { id: "P5 woman", label: "Small woman", means: "1.53 m; one woman in twenty is smaller", sex: "female", shape: { stature: 1525, mass: 58.3 }, eye: 1.449, shoulder: 1.214, hip: .826, arm: .563, half: .119 },
  { id: "P50 man", label: "Average man", means: "1.76 m", sex: "male", shape: { stature: 1756.2, mass: 85.5 }, eye: 1.669, shoulder: 1.411, hip: .974, arm: .654, half: .128 },
  { id: "P95 man", label: "Tall man", means: "1.87 m; one man in twenty is taller", sex: "male", shape: { stature: 1870, mass: 96.6 }, eye: 1.779, shoulder: 1.513, hip: 1.05, arm: .698, half: .133 },
];

/** Nearer to the limit than what the model's own sizes can be off is no answer. */
export type Word = "yes" | "no" | "too close to call";
type At = readonly [u: number, z: number];

/** How long a string from `a` outside or in the opening to `b` inside is, drawn tight over the opening's edges; `aside`: how far one is
 *  beside the other. Infinite where it cannot pass. */
export function string(w: ManifestWork, a: At, b: At, aside = 0): number {
  const { outer, inner, low, high } = w.opening, deep = outer - inner, A: At = [0, low], B: At = [deep, low], C: At = [0, high], D: At = [deep, high], ok = (z: number) => z > low - 1e-9 && z < high + 1e-9;
  let best = Infinity;
  for (const over of [[], [A], [B], [A, B], [C], [D], [C, D]] as At[][]) {
    const way = [a, ...over, b]; let long = 0, free = true;
    for (let i = 1; i < way.length; i++) { const [p, q] = [way[i - 1]!, way[i]!]; long += Math.hypot(q[0] - p[0], q[1] - p[1]); for (const u of [0, deep]) if (p[0] < u !== q[0] < u || p[0] === u || q[0] === u) free &&= ok(p[0] === q[0] ? p[1] : p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0])); }
    if (free && long < best) best = long;
  }
  return Math.hypot(best, aside);
}
/** A point as opening `k` sees it: how far in, how far beside its middle, how high. */
const seenBy = (w: ManifestWork, [x, y, z]: readonly [number, number, number], k: number) => { const a = k / w.opening.count * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return { u: w.opening.outer - (x * c + y * s), v: Math.abs(y * c - x * s), z }; };
/** How far from the opening's middle the shoulder of the reaching arm can be. */
const aside = (w: ManifestWork) => Math.max(0, w.opening.width / 2 - .06);

/** How a person stands: upright; bent forward from the hip joints with a straight back, the hips as far behind the wall as the chest needs
 *  to clear the lower edge; or, which reaches furthest, bent round the edge (round the hips, where the edge is below them) with the back
 *  rounded over it. A real person is somewhere between the last two. */
export type Posture = "upright" | "straight" | "round";
/** The places the shoulder joint can be, for feet at `feet`. */
export function shoulders(w: ManifestWork, b: Body, feet: number, how: Posture): At[] {
  const out: At[] = [[-b.half, feet + b.shoulder]], hips = feet + b.hip, trunk = b.shoulder - b.hip; if (how === "upright") return out;
  const hinge = Math.max(w.opening.low, hips), above = feet + b.shoulder - hinge; if (above <= 0) return out;
  for (let d = 3; d <= 87; d += 3) {
    const s = Math.sin(d * Math.PI / 180), c = Math.cos(d * Math.PI / 180);
    if (how === "round") { out.push([above * s - b.half * c, hinge + above * c + b.half * s]); continue; }
    // how far along the straight trunk, from the hip joints, the edge touches its front
    const touch = Math.max(0, (w.opening.low + b.half * s - hips) / c); if (touch < trunk) out.push([Math.min(-b.half, -b.half * c - touch * s) + trunk * s, hips + trunk * c]);
  }
  return out.filter(([u, z]) => u <= 0 || z < w.opening.high - b.half / 2);
}
/** How much too short the arm is for each point, through the opening nearest to it or through one only; below 0, what is to spare. */
export function short(w: ManifestWork, b: Body, feet: number, how: Posture, only?: number): number[] {
  const from = shoulders(w, b, feet, how), side = aside(w), ways = only === undefined ? Array.from({ length: w.opening.count }, (_, k) => k) : [only];
  return w.points.map((p) => Math.min(...ways.flatMap((k) => { const at = seenBy(w, p, k); return from.map((a) => string(w, a, [at.u, at.z], Math.max(0, at.v - side))); })) - b.arm);
}

/** Which points are in sight from eyes at height `z`, as bits, through one opening or any of them. */
export function inSight(w: ManifestWork, z: number, only?: number): number {
  const i = Math.round((z - w.sight.from) / w.sight.step), of = (k: number) => w.sight.through[k]![i] ?? 0;
  return only === undefined ? w.sight.through.reduce((a, _, k) => a | of(k), 0) : of(only);
}
export const count = (bits: number) => { let n = 0; for (let b = bits; b; b >>>= 1) n += b & 1; return n; };
/** The opening through which eyes at height `z` see the most. */
export const bestOpening = (w: ManifestWork, z: number) => w.sight.through.map((_, k) => count(inSight(w, z, k))).reduce((best, n, k, all) => n > all[best]! ? k : best, 0);

/** `reaches`: how many points; `short`: how much too short the arm is for the furthest of them. */
interface Arm { reaches: number; short: number }
/** Leaning in is worked out with a straight back (`sure`) and at best (`best`): it is a yes or a no only where both say so. */
export interface Answer { sees: number; sight: Word; upright: Arm & { word: Word }; leaning: { sure: Arm; best: Arm; word: Word } }
/** What a person on a platform at `feet` (a height of the model) can do: see every point, reach every point. `round`: going round to
 *  every opening; else through the one that shows the most. */
export function answer(w: ManifestWork, b: Body, feet: number, round: boolean): Answer {
  const all = w.points.length, only = round ? undefined : bestOpening(w, feet + b.eye), sees = (z: number) => count(inSight(w, z, only)), near = [-1, -.5, 0, .5, 1].map((k) => sees(feet + b.eye + k * w.range) === all);
  const arm = (s: number[]): Arm => ({ reaches: s.filter((x) => x <= 0).length, short: Math.max(...s) }), word = (sure: Arm, best = sure): Word => best.short > w.range ? "no" : sure.short < -w.range ? "yes" : "too close to call";
  const upright = arm(short(w, b, feet, "upright", only)), straight = short(w, b, feet, "straight", only), bent = short(w, b, feet, "round", only), sure = arm(straight), best = arm(straight.map((x, n) => Math.min(x, bent[n]!)));
  return { sees: sees(feet + b.eye), sight: near.every((x) => x) ? "yes" : near.some((x) => x) ? "too close to call" : "no", upright: { ...upright, word: word(upright) }, leaning: { sure, best, word: word(sure, best) } };
}

/** Platforms worth asking about, from the highest down, told by how far above one the lower edge of the opening is: between that and
 *  nothing else lies a guess, as the height of a building's floor would be. */
const STEP = .02;
const EDGE = [.5, 1.8] as const;
export const edges = (): number[] => Array.from({ length: Math.round((EDGE[1] - EDGE[0]) / STEP) + 1 }, (_, i) => Math.round((EDGE[0] + i * STEP) * 100) / 100);
/** Lowest and highest of the longest unbroken run of heights with a yes. */
export function band(heights: readonly number[], yes: (edge: number) => boolean): [number, number] | undefined {
  const runs: [number, number][] = []; let open = false;
  for (const x of heights) { if (!yes(x)) open = false; else if (open) runs.at(-1)![1] = x; else { runs.push([x, x]); open = true; } }
  return runs.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
}
export interface Bands { body: Body; sees?: [number, number]; sure?: [number, number]; leans?: [number, number]; /** the best that leaning in does at any height: how much too short the arm still is, and the answer there */ short: number; word: Word }
/** What each person can do over all of them: the heights of the edge at which they see every point, and reach every point leaning in, with a
 *  straight back (`sure`) and at best (`leans`). */
export const bands = (w: ManifestWork, round: boolean): Bands[] => { const hs = edges(); return BODIES.map((body) => {
  const all = hs.map((edge) => answer(w, body, w.opening.low - edge, round)), where = (yes: (a: Answer) => boolean) => band(hs, (e) => yes(all[hs.indexOf(e)]!)), words = all.map((a) => a.leaning.word);
  return { body, sees: where((a) => a.sees === w.points.length), sure: where((a) => a.leaning.sure.short <= 0), leans: where((a) => a.leaning.best.short <= 0),
    short: Math.min(...all.map((a) => a.leaning.best.short)), word: words.includes("yes") ? "yes" : words.includes("too close to call") ? "too close to call" : "no" };
}); };
/** Where everybody is served, if anywhere. */
export const common = (of: readonly ([number, number] | undefined)[]): [number, number] | undefined => { if (of.some((x) => !x)) return; const lo = Math.max(...of.map((x) => x![0])), hi = Math.min(...of.map((x) => x![1])); return hi >= lo ? [lo, hi] : undefined; };
