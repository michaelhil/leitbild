// bun tools/solids.ts [--asset <id>] [--build <name>, or SYNERGON_BUILD_DIR=<name>]
// Closed, separate solids, which the viewer's cut relies on: it fills what the plane opens, one part and one material at a time.
//   closed:   in every mesh of one material each edge is used as often one way as the other, so no surface ends in the air;
//   separate: no part reaches more than REACH into another, each where it stands in the model, turned or not.
// Two surfaces that cross have an edge of one going through the other, so every edge is followed through the other part and what lies
// inside it is measured: at the corners and in the middle of each stretch. Parts that touch or have a gap are free. It does not look at
// solids of one part that run into each other (a web sunk into its plate), nor at joints away from neutral (tools/clearance.ts).
// On the command line it also tells of pieces that hang in the air: their boxes touch no other piece of the product. Told, not refused: a lamp on a
// cable that is not drawn is no fault. Boxes are coarse, so a piece can still be loose inside the box of another.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./timeline.ts";
import { dist2, readGlb, scene } from "./clearance.ts";
import type { Vec3 } from "../shared/math.ts";

const REACH = 0.0005, CELL = 0.05, AIR = 0.003;
type Tri = [Vec3, Vec3, Vec3];
interface Solid { id: string; tris: Tri[]; min: Vec3; max: Vec3; cells: Map<string, Tri[]> }
export interface Overlap { part: string; other: string; depth: number; at: Vec3 }

/** Edges that only one side uses, for each mesh of one material: a hole, or a sheet without a back. */
export function open(buildDir: string, asset: string): { part: string; material: string; edges: number; at: Vec3 }[] {
  const { json, accessor } = readGlb(join(buildDir, `${asset}.glb`));
  return json.nodes.flatMap((n: { name: string; mesh?: number }) => n.mesh === undefined || !n.name.startsWith("C_") ? [] : json.meshes[n.mesh].primitives.flatMap((prim: any) => {
    const pos = accessor(prim.attributes.POSITION), idx = accessor(prim.indices), ids = new Map<string, number>(), used = new Map<string, number>();
    const corner = idx.map((v) => { const k = [0, 1, 2].map((d) => Math.round(pos[3 * v + d]! * 1e5)).join(); if (!ids.has(k)) ids.set(k, v); return ids.get(k)!; });
    corner.forEach((a, i) => { const b = corner[i % 3 === 2 ? i - 2 : i + 1]!, [k, way] = a < b ? [`${a},${b}`, 1] : [`${b},${a}`, -1]; if (a !== b) used.set(k, (used.get(k) ?? 0) + way); });
    const left = [...used].filter(([, n]) => n !== 0), v = Number(left[0]?.[0].split(",")[0]);
    return left.length ? [{ part: n.name, material: json.materials[prim.material].name, edges: left.length, at: pos.slice(3 * v, 3 * v + 3) as Vec3 }] : [];
  }));
}

const cellsOf = (lo: number, hi: number) => { const out: number[] = []; for (let c = Math.floor(lo / CELL); c <= Math.floor(hi / CELL); c++) out.push(c); return out; };
/** Whether a point is inside: what is above it, counted up where a surface looks up and down where it looks down, so that a hollow is outside. */
function inside(s: Solid, p: Vec3): boolean {
  const x = p[0] + 1.37e-6, y = p[1] + 2.11e-6; let n = 0;      // beside the point, so that no edge is met exactly
  for (const [a, b, c] of s.cells.get(Math.floor(x / CELL) + "," + Math.floor(y / CELL)) ?? []) {
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-14) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1 && a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) > p[2]) n += Math.sign(d);
  }
  return n !== 0;
}
/** Where along p to q the triangle is met, from 0 to 1. */
function crossing(p: Vec3, q: Vec3, [a, b, c]: Tri): number | undefined {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-16) return;
  const sx = p[0] - a[0], sy = p[1] - a[1], sz = p[2] - a[2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) return;
  const kx = sy * e1z - sz * e1y, ky = sz * e1x - sx * e1z, kz = sx * e1y - sy * e1x, v = (dx * kx + dy * ky + dz * kz) / det; if (v < 0 || u + v > 1) return;
  const t = (e2x * kx + e2y * ky + e2z * kz) / det; return t > 0 && t < 1 ? t : undefined;
}
/** How deep `a` reaches into `b`, and where, if deeper than REACH. */
function deepest(a: Solid, b: Solid): { depth: number; at: Vec3 } | undefined {
  if ([0, 1, 2].some((k) => a.min[k]! > b.max[k]! - REACH || a.max[k]! < b.min[k]! + REACH)) return;
  let depth = REACH, at: Vec3 | undefined;
  const measure = (p: Vec3) => { let near = Infinity; for (const t of b.tris) if ((near = Math.min(near, dist2(p, t))) <= depth * depth) return; depth = Math.sqrt(near); at = p; };
  for (const t of a.tris) for (let e = 0; e < 3; e++) {
    const p = t[e]!, q = t[(e + 1) % 3]!, first = p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
    if (first >= 0 || [0, 1, 2].some((k) => Math.min(p[k]!, q[k]!) > b.max[k]! - REACH || Math.max(p[k]!, q[k]!) < b.min[k]! + REACH)) continue;      // the next triangle has the same edge the other way
    const on = (s: number): Vec3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s], pieces = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / CELL) || 1, met = new Set<Tri>(), stops = [0, 1];
    for (let i = 0; i < pieces; i++) { const f = on(i / pieces), g = on((i + 1) / pieces); for (const x of cellsOf(Math.min(f[0], g[0]), Math.max(f[0], g[0]))) for (const y of cellsOf(Math.min(f[1], g[1]), Math.max(f[1], g[1]))) for (const o of b.cells.get(x + "," + y) ?? []) if (!met.has(o)) { met.add(o); const s = crossing(p, q, o); if (s !== undefined) stops.push(s); } }
    stops.sort((x, y) => x - y);
    for (const x of [p, q, ...stops.slice(1).map((s, i) => on((stops[i]! + s) / 2))]) if (inside(b, x)) measure(x);
  }
  return at && { depth, at };
}

/** Every two parts that run into each other, the deepest first. */
export function overlaps(buildDir: string, asset: string): Overlap[] {
  const solids = [...scene(buildDir, asset).rest].filter(([id]) => id.startsWith("C_")).map(([id, { part }]): Solid => {
    const cells = new Map<string, Tri[]>();
    for (const t of part.tris) for (const x of cellsOf(Math.min(t[0][0], t[1][0], t[2][0]), Math.max(t[0][0], t[1][0], t[2][0]))) for (const y of cellsOf(Math.min(t[0][1], t[1][1], t[2][1]), Math.max(t[0][1], t[1][1], t[2][1]))) { const k = x + "," + y, l = cells.get(k); if (l) l.push(t); else cells.set(k, [t]); }
    return { id, tris: part.tris, min: part.min, max: part.max, cells };
  });
  return solids.flatMap((a, i) => solids.slice(i + 1).flatMap((b) => {
    const [x, y] = [deepest(a, b), deepest(b, a)], most = !x || (y && y.depth > x.depth) ? y && { part: b.id, other: a.id, ...y } : { part: a.id, other: b.id, ...x };
    return most ? [most] : [];
  })).sort((x, y) => y.depth - x.depth);
}
/** Pieces that hang in the air: each closed piece by its box, AIR larger all round; loose is what no chain of touching boxes joins to the largest. Surroundings, such as a load beside the machine, are left out. */
export function loose(buildDir: string, asset: string): { part: string; min: Vec3; max: Vec3 }[] {
  const beside = new Set<string>((JSON.parse(readFileSync(join(buildDir, `${asset}.manifest.json`), "utf8")).components ?? []).filter((c: { tags?: string[] }) => c.tags?.includes("surroundings")).map((c: { id: string }) => c.id));
  const pieces = [...scene(buildDir, asset).rest].filter(([id]) => id.startsWith("C_") && !beside.has(id)).flatMap(([id, { part }]) => {
    const up: number[] = [], at = new Map<string, number>(), top = (i: number): number => up[i] === i ? i : (up[i] = top(up[i]!)), of = (p: Vec3) => { const k = p.map((x) => Math.round(x * 1e5)).join(); if (!at.has(k)) at.set(k, up.push(up.length) - 1); return at.get(k)!; };
    for (const [a, b, c] of part.tris) { const i = top(of(a)); up[top(of(b))] = i; up[top(of(c))] = i; }
    const boxes = new Map<number, { part: string; min: Vec3; max: Vec3 }>();
    for (const tri of part.tris) { const i = top(of(tri[0])), box = boxes.get(i) ?? { part: id, min: [Infinity, Infinity, Infinity] as Vec3, max: [-Infinity, -Infinity, -Infinity] as Vec3 }; boxes.set(i, box); for (const p of tri) for (const k of [0, 1, 2] as const) { box.min[k] = Math.min(box.min[k], p[k]); box.max[k] = Math.max(box.max[k], p[k]); } }
    return [...boxes.values()];
  });
  const size = (p: typeof pieces[number]) => Math.hypot(...p.max.map((x, k) => x - p.min[k]!)), left = new Set(pieces), todo = [...pieces].sort((a, b) => size(b) - size(a)).slice(0, 1); left.delete(todo[0]!);
  for (let a = todo.pop(); a; a = todo.pop()) for (const b of left) if ([0, 1, 2].every((k) => a!.min[k]! - AIR <= b.max[k]! && b.min[k]! - AIR <= a!.max[k]!)) { left.delete(b); todo.push(b); }
  return [...left];
}
/** What is wrong with an asset's solids, in words; nothing when all are closed and separate. */
export const solids = (buildDir: string, asset: string): string[] => [
  ...open(buildDir, asset).map((o) => `${o.part} (${o.material}) is not closed: ${o.edges} open edge(s), one at ${o.at.map((v) => v.toFixed(3)).join(" ")} in its own frame`),
  ...overlaps(buildDir, asset).map((o) => `${o.part} reaches ${(o.depth * 1e3).toFixed(1)} mm into ${o.other}, at ${o.at.map((v) => v.toFixed(3)).join(" ")}`)];

if (import.meta.main) {
  const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; }, asset = opt("--asset"), named = opt("--build") ?? process.env.SYNERGON_BUILD_DIR;
  if (!asset) { console.error("which asset? --asset <id>"); process.exit(1); }
  const dir = named ? join(ROOT, "work", named, "build") : join(ROOT, "assets", asset, "build");
  if (!existsSync(join(dir, `${asset}.glb`))) { console.error(`${asset} is not built: bun run build --asset ${asset}`); process.exit(1); }
  const wrong = solids(dir, asset);
  console.log(`${asset}: ${wrong.length ? `${wrong.length} thing(s) wrong` : "every solid is closed, and no part runs into another"}`); for (const w of wrong) console.log("  " + w);
  const air = loose(dir, asset), say = (p: Vec3) => p.map((v) => v.toFixed(3)).join(" "); if (air.length) console.log(`${air.length} piece(s) that touch nothing, the first ones:`); for (const p of air.slice(0, 8)) console.log(`  ${p.part}, from ${say(p.min)} to ${say(p.max)}`);
  process.exit(wrong.length ? 1 : 0);
}
