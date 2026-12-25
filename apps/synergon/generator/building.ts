// Buildings: what the assets of the kind "building" are made of (shared/building.ts says what their parts are called). A storey is
// painted from boxes, the last one over what was there before, and comes out as one skin a material: no walls inside walls, whatever
// overlaps. A building that can be looked into is made twice, once on each side of the cut; what the cut opens is painted in the
// materials' cut colours, as in an architect's section.
import { extrude, loft, merge, tubePath, translate, box, type Mesh, type Part } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";

/** x0, y0, z0, x1, y1, z1. */
export type Box = readonly [number, number, number, number, number, number];
/** A box of a material; null takes away what is there (a door, a shaft). */
export type Paint = readonly [material: string | null, ...Box];
/** The cut: a plane across x (0) or y (1), and the side of it that is kept: 1 is where the numbers grow. */
export interface Cut { axis: 0 | 1; at: number; keep: 1 | -1 }
export interface BlockOptions {
  cut?: Cut;
  /** What a material is painted as where the cut opens it (its own colour where none is given). */
  inside?: Readonly<Record<string, string>>;
  /** Heights at which a wall is opened too: the tops that show when the storey above is taken off. */
  tops?: readonly number[];
}
const EPS = 1e-6;

/** One skin a material round all the boxes. */
export function blocks(paint: readonly Paint[], o: BlockOptions = {}): Part[] {
  if (!paint.length) return [];
  const { cut } = o, lines = [0, 1, 2].map((a) => {
    const all = paint.flatMap((p) => [p[a + 1] as number, p[a + 4] as number]);
    if (cut?.axis === a) all.push(cut.at);
    return all.sort((x, y) => x - y).filter((x, i) => i === 0 || x - all[i - 1]! > EPS);
  }) as [number[], number[], number[]];
  const [X, Y, Z] = lines, nx = X.length - 1, ny = Y.length - 1, nz = Z.length - 1, cells: (string | null)[] = new Array(nx * ny * nz).fill(null);
  const near = (list: number[], v: number) => { let k = 0; while (k < list.length - 1 && Math.abs(list[k]! - v) > EPS * 2) k++; return k; };
  for (const [m, x0, y0, z0, x1, y1, z1] of paint) {
    if (!(x1 > x0 && y1 > y0 && z1 > z0)) throw new Error(`blocks: a box needs its lower corner first: ${[x0, y0, z0, x1, y1, z1].join(", ")}`);
    for (let k = near(Z, z0); k < near(Z, z1); k++) for (let j = near(Y, y0); j < near(Y, y1); j++) for (let i = near(X, x0); i < near(X, x1); i++) cells[i + nx * (j + ny * k)] = m;
  }
  const n = [nx, ny, nz], step = [1, nx, nx * ny];
  const kept = (axisIndex: number) => !cut || (cut.keep > 0 ? lines[cut.axis][axisIndex]! >= cut.at - EPS : lines[cut.axis][axisIndex + 1]! <= cut.at + EPS);
  const quads = new Map<string, Vec3[]>();
  for (const a of [0, 1, 2] as const) for (const s of [1, -1] as const) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (let w = 0; w < n[a]!; w++) {
      const face: (string | null)[] = new Array(n[u]! * n[v]!).fill(null);
      for (let q = 0; q < n[v]!; q++) for (let p = 0; p < n[u]!; p++) {
        const at = [0, 0, 0]; at[a] = w; at[u] = p; at[v] = q;
        const c = at[0]! + nx * (at[1]! + ny * at[2]!), m = cells[c];
        if (!m || (cut && !kept(at[cut.axis]!))) continue;
        const next = w + s, outside = next < 0 || next >= n[a]!, beyond = outside ? null : cells[c + s * step[a]!];
        const opened = !!cut && cut.axis === a && !outside && !kept(next);
        if (beyond && !opened) continue;
        const plane = lines[a][s > 0 ? w + 1 : w]!;
        face[p + n[u]! * q] = (opened && beyond) || (a === 2 && s > 0 && o.tops?.some((t) => Math.abs(t - plane) < EPS)) ? o.inside?.[m] ?? m : m;
      }
      // the largest rectangles of one material, row by row
      for (let q = 0; q < n[v]!; q++) for (let p = 0; p < n[u]!; p++) {
        const m = face[p + n[u]! * q]; if (!m) continue;
        let e = p + 1; while (e < n[u]! && face[e + n[u]! * q] === m) e++;
        let f = q + 1; for (; f < n[v]!; f++) { let whole = true; for (let i = p; i < e; i++) if (face[i + n[u]! * f] !== m) { whole = false; break; } if (!whole) break; }
        for (let j = q; j < f; j++) for (let i = p; i < e; i++) face[i + n[u]! * j] = null;
        const at = (i: number, j: number): Vec3 => { const x: Vec3 = [0, 0, 0]; x[a] = lines[a][s > 0 ? w + 1 : w]!; x[u] = lines[u]![i]!; x[v] = lines[v]![j]!; return x; };
        const c = [at(p, q), at(e, q), at(e, f), at(p, f)]; if (s < 0) c.reverse();
        if (!quads.has(m)) quads.set(m, []);
        quads.get(m)!.push(...c);
      }
    }
  }
  return [...quads].map(([material, points]) => ({ material, mesh: skin(points) }));
}
/** Flat four-cornered faces, four points each, anticlockwise from outside. */
function skin(points: Vec3[]): Mesh {
  const mesh: Mesh = { positions: points.flat(), normals: [], indices: [] };
  for (let i = 0; i < points.length; i += 4) {
    const [a, b, , d] = points.slice(i, i + 4) as [Vec3, Vec3, Vec3, Vec3], p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const c = [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!], l = Math.hypot(...c);
    for (let k = 0; k < 4; k++) mesh.normals.push(c[0]! / l, c[1]! / l, c[2]! / l);
    mesh.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  return mesh;
}

/** The two halves of a building that is cut: what stays, and what is taken off to look in. */
export const halves = (axis: 0 | 1, at: number, front: 1 | -1) => ({ back: { axis, at, keep: (-front) as 1 | -1 }, front: { axis, at, keep: front } });

/** What of an outline lies on one side of a line along an axis. */
function beside(outline: readonly Vec2[], axis: 0 | 1, at: number, keep: 1 | -1): Vec2[] {
  const inside = (p: Vec2) => (p[axis] - at) * keep >= 0;
  return outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!, out: Vec2[] = inside(p) ? [p] : [];
    if (inside(p) !== inside(q)) { const t = (at - p[axis]) / (q[axis] - p[axis]); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    return out;
  });
}

/** What fills a square hole up to a round one: a block 2·half wide with a hole of the radius r through it, round (x, y), from z0 to z1;
 *  with a cut through its middle only the half that is kept, its two faces in the cut in a mesh of their own. `through` are openings from the hole to a side of the
 *  block, [west, south, east, north] from its middle, as high as the block; each lies within one quarter, and a quarter has at most one. */
export function roundIn(x: number, y: number, half: number, r: number, z0: number, z1: number, o: { cut?: Cut; segments?: number; through?: readonly (readonly [number, number, number, number])[] } = {}): { wall: Mesh; opened: Mesh[] } {
  if (o.cut && Math.abs(o.cut.at - (o.cut.axis ? y : x)) > EPS) throw new Error("roundIn: the cut goes through the middle of the hole");
  if (!(half > r)) throw new Error("roundIn: the hole is smaller than its block");
  const seg = o.segments ?? 48, h = z1 - z0, meshes: Mesh[] = [], opened: Mesh[] = [];
  // a quarter at a time: from the middle of one side round the corner to the middle of the next
  for (let k = 0; k < 4; k++) {
    const a0 = (k * Math.PI) / 2, turn = (p: Vec2): Vec2 => [Math.cos(a0) * p[0] - Math.sin(a0) * p[1], Math.sin(a0) * p[0] + Math.cos(a0) * p[1]];
    const mid = turn([1, 1]);
    if (o.cut && Math.sign(mid[o.cut.axis]) !== o.cut.keep) continue;
    const q = seg / 4, arc: Vec2[] = Array.from({ length: q + 1 }, (_, i) => { const a = ((q - i) / q) * (Math.PI / 2); return [r * Math.cos(a), r * Math.sin(a)]; });
    const outline = [[half, 0], [half, half], [0, half], ...arc].map((p) => turn(p as Vec2));
    const way = o.through?.find((b) => Math.sign(b[0] + b[2]) === Math.sign(mid[0]) && Math.sign(b[1] + b[3]) === Math.sign(mid[1]));
    const across = way && Math.max(Math.abs(way[0]), Math.abs(way[2])) >= half - EPS ? 1 : 0;   // the axis along which its width is measured
    const pieces = way ? [beside(outline, across, way[across], -1), beside(outline, across, way[across + 2]!, 1)].filter((p) => p.length > 2) : [outline];
    for (const p of pieces) meshes.push(translate(extrude(p, h, { crease: 20 }), [x, y, z0]));
    if (o.cut) for (const side of [[1, 0], [0, 1]] as Vec2[]) {
      const d = turn(side); if (Math.abs(d[o.cut.axis]) > 0.5) continue;
      const t = 0.004, w = half - r, m = (half + r) / 2;
      opened.push(translate(o.cut.axis ? box(w, t, h) : box(t, w, h), [x + d[0] * m, y + d[1] * m, z0]));
    }
  }
  return { wall: merge(meshes), opened };
}

/** A straight flight of stairs from one point of its middle line up to another: steps, two strings. The rise of a step is about `rise`. */
export function flight(from: Vec3, to: Vec3, width: number, o: { rise: number; tread: number; string: number }): Mesh[] {
  const dx = to[0] - from[0], dy = to[1] - from[1], run = Math.hypot(dx, dy), h = to[2] - from[2], n = Math.max(2, Math.round(h / o.rise)), u: Vec2 = [dx / run, dy / run], s: Vec2 = [-u[1], u[0]];
  const out: Mesh[] = [], turnBox = (l: number, w: number, t: number): Vec2[] => ([[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]] as Vec2[]).map((p) => [p[0] * u[0] + p[1] * s[0], p[0] * u[1] + p[1] * s[1]]);
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; out.push(translate(extrude(turnBox((run / n) * 1.1, width, o.tread), o.tread), [from[0] + dx * k, from[1] + dy * k, from[2] + (h * (i + 1)) / n - o.tread])); }
  for (const e of [-1, 1]) {
    const c = (p: Vec3, z: number, side: number): Vec3 => [p[0] + s[0] * (e * width / 2 + side * o.tread / 2), p[1] + s[1] * (e * width / 2 + side * o.tread / 2), p[2] + z];
    const ring = (p: Vec3) => [c(p, -o.string, -1), c(p, -o.string, 1), c(p, o.tread, 1), c(p, o.tread, -1)];
    out.push(loft([ring(from), ring(to)]));
  }
  return out;
}

export interface StairMake { width: number; rise: number; tread: number; string: number; /** length and thickness of a landing */ landing: number; thick: number; /** the railing */ height: number; post: number; every: number }
/** What of a stair in a shaft [west, south, east, north] belongs to the storey whose floor is at z: the landing at its door, and two flights with a landing half
 *  way up to the `next` floor, if there is one. So a stair is taken off floor by floor with its house. `along`: the axis the flights run along; `door`: the end
 *  the doors are at, 1 where the numbers grow; `landing`: whether the floor is open in the shaft. */
export function stairs(shaft: readonly [number, number, number, number], z: number, next: number | undefined, o: StairMake, way: { along?: 0 | 1; door?: 1 | -1; landing?: boolean } = {}): { steps: Mesh[]; bars: Mesh[]; land: Mesh[] } {
  const a = way.along ?? 0, b = 1 - a, long = shaft[a + 2]! - shaft[a]!, v0 = shaft[b]!, v1 = shaft[b + 2]!, end = long - o.landing, steps: Mesh[] = [], bars: Mesh[] = [], land: Mesh[] = [];
  const at = (u: number, v: number, h: number): Vec3 => { const p: Vec3 = [0, 0, h]; p[a] = way.door === 1 ? shaft[a + 2]! - u : shaft[a]! + u; p[b] = v; return p; };
  const slab = (from: number, to: number, top: number) => { const s = [0, 0]; s[a] = to - from; s[b] = v1 - v0; land.push(translate(box(s[0]!, s[1]!, o.thick), at((from + to) / 2, (v0 + v1) / 2, top - o.thick))); };
  if (way.landing) slab(0, o.landing, z);
  if (next !== undefined) {
    const half = (z + next) / 2, w = o.width, y0 = v0 + w / 2, y1 = v1 - w / 2;
    steps.push(...flight(at(o.landing, y0, z), at(end, y0, half), w, o), ...flight(at(end, y1, half), at(o.landing, y1, next), w, o)); slab(end, long, half);
    for (const line of [[at(o.landing, v0 + w, z), at(end, v0 + w, half)], [at(o.landing, v1 - w, next), at(end, v1 - w, half)]]) bars.push(...railing(line, o));
  }
  return { steps, bars, land };
}

/** A railing along a line of points at floor height: posts, a hand rail and a knee rail. */
export function railing(points: readonly Vec3[], o: { height: number; post: number; every: number }): Mesh[] {
  const out: Mesh[] = [], up = (p: Vec3, z: number): Vec3 => [p[0], p[1], p[2] + z];
  for (const z of [o.height, o.height / 2]) out.push(tubePath(points.map((p) => up(p, z)), o.post / 2, { segments: 6 }));
  points.forEach((p, i) => {
    const q = points[i + 1]; if (!q) { out.push(tubePath([p, up(p, o.height)], o.post / 2, { segments: 6 })); return; }
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(1, Math.round(l / o.every));
    for (let k = 0; k < n; k++) { const at: Vec3 = [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, p[2] + ((q[2] - p[2]) * k) / n]; out.push(tubePath([at, up(at, o.height)], o.post / 2, { segments: 6 })); }
  });
  return out;
}

/** Upright ribs on a flat outside wall, from one corner of it to the other (seen from above); they stand out to the right of that way. */
export function ribs(from: Vec2, to: Vec2, z0: number, z1: number, o: { every: number; width: number; out: number }): Mesh[] {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]), u: Vec2 = [(to[0] - from[0]) / l, (to[1] - from[1]) / l], r: Vec2 = [u[1], -u[0]], n = Math.floor(l / o.every), side = (l - (n - 1) * o.every) / 2;
  return Array.from({ length: n }, (_, i) => {
    const d = side + i * o.every, along = Math.abs(u[0]) > 0.5;
    return translate(box(along ? o.width : o.out, along ? o.out : o.width, z1 - z0), [from[0] + u[0] * d + (r[0] * o.out) / 2, from[1] + u[1] * d + (r[1] * o.out) / 2, z0]);
  });
}
