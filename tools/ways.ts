// bun tools/ways.ts [--asset <id>] [--build <name>, or SYNERGON_BUILD_DIR=<name>]
// The ways out: takes a product apart in the order of its spec's [ways], moving each part, with all it takes along, in straight lines, and
// says what it meets on its way. Everything else stands in the way, what was laid down before it too.
// Points on the moving parts' surfaces, TOL inside them, are followed along the move to the first surface that turns against them; and the
// other way round, points of what stands still against the parts that come. So parts that touch, slide on each other or sit inside one
// another with a gap are free, and how long a move is makes no difference. It cannot see two edges that cross between the points (every
// triangle has its corners, the middles of its sides and points at most STEP apart), nor a person, a crane or a sling.
import { join } from "node:path";
import { ROOT } from "./timeline.ts";
import { scene } from "./clearance.ts";
import type { ManifestWay } from "../shared/manifest.ts";
import type { Vec3 } from "../shared/math.ts";

const TOL = 0.002, STEP = 0.06, CELL = 0.05;
type Tri = [Vec3, Vec3, Vec3];
interface Body { id: string; tris: Tri[]; min: Vec3; max: Vec3 }
/** `part` on its way out, in its move number `move` (from 1) after `after` metres, meets `other`, at `at`. `of`: whose way it is. */
export interface Meeting { of: string; move: number; after: number; part: string; other: string; at: Vec3; points: number }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: Vec3) => mul(a, 1 / Math.hypot(...a));
const touches = (a: { min: Vec3; max: Vec3 }, b: { min: Vec3; max: Vec3 }) => [0, 1, 2].every((k) => a.min[k]! <= b.max[k]! && a.max[k]! >= b.min[k]!);
const boxOf = (t: Tri) => ({ min: [0, 1, 2].map((k) => Math.min(t[0][k]!, t[1][k]!, t[2][k]!)) as Vec3, max: [0, 1, 2].map((k) => Math.max(t[0][k]!, t[1][k]!, t[2][k]!)) as Vec3 });

/** Where points of `from` moving by `d` first run into `to`. */
function meet(from: Body, to: Body, d: Vec3): { after: number; at: Vec3; points: number } | undefined {
  const long = Math.hypot(...d), w = unit(d), u = unit(cross(w, Math.abs(w[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), v = cross(w, u);
  const path = { min: from.min.map((x, k) => x + Math.min(0, d[k]!)) as Vec3, max: from.max.map((x, k) => x + Math.max(0, d[k]!)) as Vec3 }, back = { min: to.min.map((x, k) => x - Math.max(0, d[k]!)) as Vec3, max: to.max.map((x, k) => x - Math.min(0, d[k]!)) as Vec3 };
  if (!touches(path, to)) return;
  // the surfaces that face the move, by where they are seen along it
  const cells = new Map<string, number[]>(), faces: { a: number[]; b: number[]; c: number[]; area: number }[] = [], flat = (p: Vec3) => [dot(p, u), dot(p, v), dot(p, w)];
  for (const t of to.tris) {
    if (!touches(boxOf(t), path)) continue;
    const [a, b, c] = t.map(flat) as [number[], number[], number[]], area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!);
    if (area > -1e-10) continue;      // seen edge on, or from behind
    const lo = [0, 1].map((k) => Math.floor(Math.min(a[k]!, b[k]!, c[k]!) / CELL)), hi = [0, 1].map((k) => Math.floor(Math.max(a[k]!, b[k]!, c[k]!) / CELL)), n = faces.push({ a, b, c, area }) - 1;
    for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) { const k = x + "," + y, l = cells.get(k); if (l) l.push(n); else cells.set(k, [n]); }
  }
  if (!faces.length) return;
  let after = Infinity, at: Vec3 = [0, 0, 0], points = 0;
  for (const t of from.tris) {
    if (!touches(boxOf(t), back)) continue;
    const n = cross(sub(t[1], t[0]), sub(t[2], t[0])), size = Math.hypot(...n); if (size < 1e-12) continue;
    const inward = mul(n, -TOL / size), mid = mul(add(add(t[0], t[1]), t[2]), 1 / 3), parts = Math.max(2, Math.ceil(Math.max(...[0, 1, 2].map((k) => Math.hypot(...sub(t[(k + 1) % 3]!, t[k]!)))) / STEP));
    for (let i = 0; i <= parts; i++) for (let j = 0; j <= parts - i; j++) {
      const s = add(add(t[0], mul(sub(t[1], t[0]), i / parts)), mul(sub(t[2], t[0]), j / parts)), p = add(add(s, mul(sub(mid, s), .02)), inward), [x, y, z] = flat(p) as [number, number, number];
      let first = Infinity;
      for (const k of cells.get(Math.floor(x / CELL) + "," + Math.floor(y / CELL)) ?? []) {
        const { a, b, c, area } = faces[k]!, g = ((x - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (y - a[1]!)) / area, h = ((b[0]! - a[0]!) * (y - a[1]!) - (x - a[0]!) * (b[1]! - a[1]!)) / area;
        if (g < 0 || h < 0 || g + h > 1) continue;
        const gone = a[2]! + g * (b[2]! - a[2]!) + h * (c[2]! - a[2]!) - z; if (gone > 1e-6 && gone < long - TOL && gone < first) first = gone;
      }
      if (first < Infinity) { points++; if (first < after) { after = first; at = add(p, mul(w, first)); } }
    }
  }
  return points ? { after, at, points } : undefined;
}

/** `order`: which parts move, and which way; all of them out, without it. A job (shared/job.ts) has an order of its own, there and back. */
export function ways(buildDir: string, asset: string, order?: readonly { node: string; back: boolean }[]): { steps: ManifestWay[]; meetings: Meeting[] } {
  // taken apart as the component's own page shows it, in a job too: a joint with `shown` stands there (a door stored shut stands open)
  const { manifest, world } = scene(buildDir, asset), all = (manifest.ways ?? []) as ManifestWay[], meetings: Meeting[] = [];
  const rest = world(Object.fromEntries((manifest.joints as { id: string; shown?: number }[]).flatMap((j) => j.shown === undefined ? [] : [[j.id, j.shown]])));
  const steps = order ? order.map(({ node, back }) => { const w = all.find((x) => x.node === node)!; return back ? { ...w, moves: w.moves.map((d) => mul(d, -1)).reverse() } : w; }) : all;
  const above = new Map<string, string | null>([...manifest.components, ...manifest.surfaces].map((c: { id: string; parent: string | null }) => [c.id, c.parent]));
  const bodies = new Map<string, Body>([...rest].map(([id, { part }]) => [id, { id, tris: part.tris, min: part.min, max: part.max }]));
  /** What a step takes along: what is under its node, and what hangs on any of that. */
  const along = (node: string): Set<string> => {
    const under = (id: string | null | undefined): boolean => !!id && (id === node || under(above.get(id))), out = new Set([...bodies.keys()].filter(under));
    for (const s of all) if (s.with && (s.with === node || out.has(s.with) || under(s.with))) for (const id of along(s.node)) out.add(id);
    return out;
  };
  for (const step of steps) {
    const gone = along(step.node);
    step.moves.forEach((d, i) => {
      for (const id of gone) for (const [other, b] of bodies) {
        if (gone.has(other)) continue;
        const a = bodies.get(id)!, there = meet(a, b, d), here = meet(b, a, mul(d, -1)), first = [there, here && { ...here, at: add(here.at, mul(unit(d), here.after)) }].filter((m) => m !== undefined).sort((x, y) => x.after - y.after)[0];
        if (first) meetings.push({ of: step.node, move: i + 1, after: first.after, part: id, other, at: first.at, points: (there?.points ?? 0) + (here?.points ?? 0) });
      }
      for (const id of gone) { const b = bodies.get(id)!; bodies.set(id, { id, tris: b.tris.map((t) => t.map((p) => add(p, d)) as Tri), min: add(b.min, d), max: add(b.max, d) }); }
    });
  }
  return { steps, meetings };
}
export const told = (m: Meeting) => `${m.of}, move ${m.move}: after ${m.after.toFixed(2)} m ${m.part === m.of ? "it" : m.part} meets ${m.other} at ${m.at.map((v) => v.toFixed(2)).join(" ")} (${m.points} points)`;

if (import.meta.main) {
  const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; }, asset = opt("--asset"), named = opt("--build") ?? process.env.SYNERGON_BUILD_DIR;
  if (!asset) { console.error("which asset? --asset <id>"); process.exit(1); }
  const r = ways(named ? join(ROOT, "work", named, "build") : join(ROOT, "assets", asset, "build"), asset);
  console.log(`${asset}: ${r.steps.length} parts, ${r.steps.reduce((n, s) => n + s.moves.length, 0)} moves; ${r.meetings.length ? r.meetings.length + " time(s) something is in the way" : "nothing is in the way"}`);
  for (const m of r.meetings) console.log("  " + told(m));
  process.exit(r.meetings.length ? 1 : 0);
}
