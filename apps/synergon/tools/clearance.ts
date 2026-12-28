// bun tools/clearance.ts [--asset <id>] [--build <name>] [--min 0.02] [--md <file>] [--json <file>]
//                         [--solve <joint> [--end lower|upper]]   [--gap "<ids>:<ids>" --pose J_x:val,...]
// Clearance sweep. Three passes, each compared with the neutral pose:
//   1. every joint at its lower and at its upper limit and at STEPS - 1 places between them, the others neutral: every part that moved
//      against every part that did not, and against those that moved another way because their joint follows this one (looked at also
//      where such a joint changes its pace);
//   2. corners: every joint at one of its two limits at once (2^n poses, n <= 8; with more joints every two of them, 4 poses each, the
//      others neutral): every pair of parts that different joints carry;
//   3. two joints that lead a linkage together (a follower of both, generator/loops.ts): every combination of their steps.
// A pair that stands to one another as in a pose already looked at (no corner of the one moved by more than SAME against the other, in
// pass 3 by more than STEP) is not measured again: what hangs under a boom stands the same to it wherever the boom is.
// A pair is reported when a pose made it worse than at rest: an overlap that was not there, or a gap under `min` that was wider
// at rest. Parts that touch or sit inside one another by design are the same at rest and are listed for information only.
// A part that is there only in some states (its `seen`, shared/pose.ts) takes no part in a pose in which it is not there. Where it is not
// there at rest, a pair with it is compared with the pose nearest to rest in which both are (`home`); the joint that brings it counts as
// displaced above it, so passes 2 and 3 look at it against what the other joints move. Two parts that are never there together are never measured.
// A finding counts as hard only when every displaced joint above the two parts is unlocked; with a locked joint it is reported.
// `watch` pairs (the spec's [clearance] watch, id patterns with *) get their smallest gap printed for the neutral pose, each single
// limit that changes it and the worst corner. --gap prints one such gap for a pose given by hand (degrees or metres).
// --solve <joint> finds how far that joint can go from neutral toward one limit before anything is reported, with the other
// UNLOCKED joints at every combination of their limits. A limit found this way is an output of this tool on the model's
// geometry: the check can then never fail on it, and it is not evidence of the object's real range.
//
// `stages` in place of the three passes: named lists of poses in the order wanted, each told to `done` as soon as it is through.
//
// WHAT IT CANNOT SEE (printed with every report): a touch between two steps; two joints between their limits at once, unless they lead a
// linkage together; features thinner than the 30 mm sample step;
// overlap of a part whose mesh is open or made of several solids that overlap one another (ray parity); a pair that already
// overlaps at rest unless it gets 3 mm deeper; joints with three angles (skipped); anything outside the asset (floor, room,
// a person, a chair). It is a screen, not a proof.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./timeline.ts";
import { leaders, poseFromRest, unseen, withFollowers, type Seen as There, type Trs } from "../shared/pose.ts";
import { quatRotate, type Vec3, type Quat } from "../shared/math.ts";

const STEPS = 12, SAME = 1e-6, STEP = 0.03, REACH = 0.12, EPS = 1e-4, CELL = 0.04, KEEP = 2, TOL = 0.003;   // TOL: a change under 3 mm is sampling noise, not a finding
type Tri = [Vec3, Vec3, Vec3];
interface Part { id: string; tris: Tri[]; box: Float64Array; pts: Vec3[]; min: Vec3; max: Vec3; closed: boolean; seen?: Seen }
export interface PairResult { a: string; b: string; depth: number; gap: number }
export interface Finding { joint: string; end: "lower" | "upper" | "between"; value: number; locked: boolean; a: string; b: string; depth: number; gap: number; rest_depth: number; rest_gap: number }

export function readGlb(file: string) {
  const buf = readFileSync(file), jsonLen = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")), bin = buf.subarray(20 + jsonLen + 8);
  const accessor = (i: number): number[] => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type], out = new Array<number>(n);
    for (let k = 0; k < n; k++) out[k] = a.componentType === 5126 ? bin.readFloatLE(off + 4 * k) : a.componentType === 5125 ? bin.readUInt32LE(off + 4 * k) : a.componentType === 5123 ? bin.readUInt16LE(off + 2 * k) : bin.readUInt8(off + k);
    return out;
  };
  return { json, accessor };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Squared distance from a point to a triangle (Ericson, Real-Time Collision Detection 5.1.5). */
export function dist2(p: Vec3, [a, b, c]: Tri): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  let q: Vec3;
  if (d1 <= 0 && d2 <= 0) q = a;
  else {
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) q = b;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); q = [a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]]; }
      else {
        const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
        if (d6 >= 0 && d5 <= d6) q = c;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); q = [a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]; }
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); q = [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]; }
            else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]; }
          }
        }
      }
    }
  }
  const d = sub(p, q); return dot(d, d);
}
const RAY: Vec3 = [0.5377, 0.7071, 0.4583];
// Two directions across the ray: the triangles of a part lie in a grid of CELLS x CELLS seen along it, so that a ray meets those of one cell only.
const ACROSS: Vec3 = (() => { const c = cross(RAY, [0, 0, 1]), l = Math.hypot(...c); return [c[0] / l, c[1] / l, c[2] / l]; })(), DOWN = cross(RAY, ACROSS), CELLS = 24;
interface Seen { u0: number; v0: number; du: number; dv: number; cells: Tri[][] }
function seen(tris: Tri[]): Seen {
  const flat = tris.map((t) => { const u = t.map((p) => dot(p, ACROSS)), v = t.map((p) => dot(p, DOWN)); return [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]; });
  const u0 = flat.reduce((m, f) => Math.min(m, f[0]), Infinity), v0 = flat.reduce((m, f) => Math.min(m, f[2]), Infinity), du = (flat.reduce((m, f) => Math.max(m, f[1]), -Infinity) - u0) / CELLS || 1, dv = (flat.reduce((m, f) => Math.max(m, f[3]), -Infinity) - v0) / CELLS || 1;
  const cells: Tri[][] = Array.from({ length: CELLS * CELLS }, () => []), at = (x: number) => Math.max(0, Math.min(CELLS - 1, Math.floor(x)));
  // a hair wider on every side: a point on the line between two cells must find the triangles of both
  flat.forEach((f, i) => { for (let a = at((f[0] - u0) / du - 1e-6); a <= at((f[1] - u0) / du + 1e-6); a++) for (let b = at((f[2] - v0) / dv - 1e-6); b <= at((f[3] - v0) / dv + 1e-6); b++) cells[a * CELLS + b].push(tris[i]); });
  return { u0, v0, du, dv, cells };
}
/** True when the point is inside the closed mesh (odd number of crossings along a fixed skew ray). */
function inside(p: Vec3, y: Part): boolean {
  const s = (y.seen ??= seen(y.tris)), a = Math.floor((dot(p, ACROSS) - s.u0) / s.du), b = Math.floor((dot(p, DOWN) - s.v0) / s.dv);
  if (a < 0 || b < 0 || a >= CELLS || b >= CELLS) return false;
  let n = 0;
  for (const [a0, b0, c0] of s.cells[a * CELLS + b]) {
    const e1 = sub(b0, a0), e2 = sub(c0, a0), h = cross(RAY, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const w = sub(p, a0), u = dot(w, h) / det; if (u < 0 || u > 1) continue;
    const q = cross(w, e1), v = dot(RAY, q) / det; if (v < 0 || u + v > 1) continue;
    if (dot(e2, q) / det > 1e-9) n++;
  }
  return n % 2 === 1;
}
/** Points on the triangles, none farther than STEP from the next: in rows from the corner opposite the shortest edge, each row as many as it is
 *  wide. (By the longest edge both ways, as before 2026-12-15, a strip 3.4 m long and 20 mm wide had 6,500 points a triangle instead of 250.) */
function samples(tris: Tri[]): Vec3[] {
  const out: Vec3[] = [], long = (a: Vec3, b: Vec3) => Math.hypot(...sub(b, a)), on = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
  for (const [p, q, r] of tris) {
    const [a, b, c] = ([[p, q, r], [q, r, p], [r, p, q]] as Tri[]).reduce((m, x) => (long(x[1], x[2]) < long(m[1], m[2]) ? x : m)), n = Math.max(1, Math.ceil(Math.max(long(a, b), long(a, c)) / STEP));
    for (let i = 0; i <= n; i++) { const x = on(a, b, i / n), y = on(a, c, i / n), m = i ? Math.max(1, Math.ceil(long(x, y) / STEP)) : 0; for (let k = 0; k <= m; k++) out.push(m ? on(x, y, k / m) : x); }
  }
  return out;
}
/** Each place once: triangles that meet share their corners and the points on their edges. */
const once = (pts: Vec3[]): Vec3[] => [...new Map(pts.map((p) => [p.map((x) => Math.round(x * 1e6)).join(), p])).values()];
/** A part where a pose puts it. Its triangles are worked out when it is first asked for: most are not. */
interface Placed { id: string; readonly part: Part; key: string; above: string[]; at: Trs; /** not there in this pose (shared/pose.ts unseen) */ unseen: boolean }
/** Its points are made when something is first measured against it (`pair`). What asks only for its triangles makes none: the lines of sight of
 *  a build (generator/sight.ts) ask for every part, and the points of 182 plates of 4.7 m2 each took 2.7 GB. */
export function part(id: string, tris: Tri[], closed?: boolean, points = () => once(samples(tris))): Part {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  const box = new Float64Array(tris.length * 6);
  tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { box[6 * i + k] = Math.min(t[0][k], t[1][k], t[2][k]); box[6 * i + 3 + k] = Math.max(t[0][k], t[1][k], t[2][k]); } });
  // closed = every edge is used an even number of times (a screen sheet is open: nothing can be "inside" it)
  let made: Vec3[] | undefined; const as = (closed: boolean): Part => ({ id, tris, box, get pts() { return made ??= points(); }, min, max, closed });
  if (closed !== undefined) return as(closed);
  const edges = new Map<string, number>(), key = (p: Vec3) => p.map((x) => Math.round(x * 1e5)).join(",");
  for (const t of tris) for (let k = 0; k < 3; k++) { const a = key(t[k]), b = key(t[(k + 1) % 3]), e = a < b ? a + "|" + b : b + "|" + a; edges.set(e, (edges.get(e) ?? 0) + 1); }
  return as([...edges.values()].every((n) => n % 2 === 0));
}
/** Overlap depth and gap of one pair (both directions). Gap is `reach` when the parts are farther apart than that. */
export function pair(a: Part, b: Part, reach = REACH): PairResult {
  let depth = 0, gap2 = reach * reach;
  for (let k = 0; k < 3; k++) if (a.min[k] > b.max[k] + reach || b.min[k] > a.max[k] + reach) return { a: a.id, b: b.id, depth: 0, gap: reach };
  for (const [x, y] of [[a, b], [b, a]] as [Part, Part][]) {
    const close: number[] = [], wide = Math.max(reach, REACH); for (let i = 0; i < y.tris.length; i++) { const o = 6 * i, bx = y.box; if (bx[o] <= x.max[0] + wide && bx[o + 3] >= x.min[0] - wide && bx[o + 1] <= x.max[1] + wide && bx[o + 4] >= x.min[1] - wide && bx[o + 2] <= x.max[2] + wide && bx[o + 5] >= x.min[2] - wide) close.push(i); }
    // what lies within reach of each small cube of space, found when a first point falls in it: the next points there look at those triangles only
    const cells = new Map<number, number[]>(), room = Math.max(reach, 2 * EPS), about = (p: Vec3): number[] => {
      const c = [0, 1, 2].map((k) => Math.floor((p[k] - y.min[k]) / CELL)), key = ((c[0] + 512) * 4096 + c[1] + 512) * 4096 + c[2] + 512; let l = cells.get(key); if (l) return l;
      const lo = c.map((v, k) => y.min[k] + v * CELL - room - 1e-9), hi = lo.map((v) => v + CELL + 2 * room + 2e-9), bx = y.box;
      cells.set(key, (l = close.filter((i) => { const o = 6 * i; return bx[o] <= hi[0] && bx[o + 3] >= lo[0] && bx[o + 1] <= hi[1] && bx[o + 4] >= lo[1] && bx[o + 2] <= hi[2] && bx[o + 5] >= lo[2]; }))); return l;
    };
    /** Squared distance from a point to the nearest triangle of y, no farther than `far`. */
    const nearest = (p: Vec3, far: number) => {
      let d2 = far * far, r = far; const bx = y.box;
      for (const i of far <= room ? about(p) : close) { const o = 6 * i; if (p[0] < bx[o] - r || p[0] > bx[o + 3] + r || p[1] < bx[o + 1] - r || p[1] > bx[o + 4] + r || p[2] < bx[o + 2] - r || p[2] > bx[o + 5] + r) continue; const d = dist2(p, y.tris[i]); if (d < d2) { d2 = d; r = Math.sqrt(d); } }
      return d2;
    };
    // every 16th point first: the gap is soon nearly right, and a point farther from the other part's box than the gap found so far changes nothing
    for (const stride of [16, 1]) for (let i = 0, g = Math.sqrt(gap2); i < x.pts.length; i += stride) {
      const p = x.pts[i]; if (p[0] < y.min[0] - g || p[0] > y.max[0] + g || p[1] < y.min[1] - g || p[1] > y.max[1] + g || p[2] < y.min[2] - g || p[2] > y.max[2] + g) continue;
      const box = y.closed && p[0] > y.min[0] && p[0] < y.max[0] && p[1] > y.min[1] && p[1] < y.max[1] && p[2] > y.min[2] && p[2] < y.max[2], far = Math.max(2 * EPS, Math.sqrt(gap2)), d2 = nearest(p, far);   // never under 2 EPS: parts that touch must still be told from parts inside one another
      if (box && d2 > EPS * EPS && inside(p, y)) depth = Math.max(depth, Math.sqrt(nearest(p, REACH))); else if (d2 < gap2) { gap2 = d2; g = Math.sqrt(d2); }
    }
  }
  return { a: a.id, b: b.id, depth, gap: depth > 0 ? 0 : Math.sqrt(gap2) };
}

export const CANNOT_SEE = "a touch between two steps; two joints between their limits at once, unless they lead a linkage together; features thinner than the 30 mm sample step; overlap of open or multi-solid meshes; pairs already overlapping at rest unless 3 mm deeper; three-angle joints; anything outside the asset (floor, room, a person)";
export interface CornerFinding { pose: Record<string, number>; a: string; b: string; depth: number; gap: number; rest_depth: number; rest_gap: number; locked: boolean }
export interface Stage { name: string; poses: Record<string, number>[] }
export interface WatchRow { sets: [string, string]; pose: string; gap: number; a: string; b: string }
const glob = (pattern: string) => new RegExp("^(" + pattern.split(",").map((x) => x.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")).join("|") + ")$");

/** The model's parts at any pose, with what is needed to compare two poses. */
export function scene(buildDir: string, asset: string) {
  const manifest = JSON.parse(readFileSync(join(buildDir, `${asset}.manifest.json`), "utf8")), { json, accessor } = readGlb(join(buildDir, `${asset}.glb`));
  const local = new Map<number, Tri[]>();
  for (const [i, n] of json.nodes.entries()) if (n.mesh !== undefined && /^[CS]_/.test(n.name)) {
    const tris: Tri[] = [];
    for (const prim of json.meshes[n.mesh].primitives) {
      const pos = accessor(prim.attributes.POSITION), idx = accessor(prim.indices), v = (k: number): Vec3 => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]];
      for (let t = 0; t < idx.length; t += 3) tris.push([v(idx[t]), v(idx[t + 1]), v(idx[t + 2])]);
    }
    local.set(i, tris);
  }
  const root = json.scenes[json.scene ?? 0].nodes[0] as number, all = (manifest.joints as any[]).filter((j) => typeof j.neutral === "number"), joints = all.filter((j) => !j.follows);   // the others go where these take them
  const jointOf = new Map<string, any>(all.map((j) => [j.node, j])), shut = new Map<string, boolean>(), still = withFollowers(all, {}) as Record<string, number>, cache = new Map<string, Part>(), dots = new Map<string, Vec3[]>(), pairs = new Map<string, PairResult>();
  const qmul = (a: Quat, b: Quat): Quat => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const members = [...(manifest.components ?? []), ...(manifest.surfaces ?? [])] as { id: string; parent: string | null; seen?: There }[], member = new Map(members.map((c) => [c.id, c])), stood = (id: string) => (still[id] ?? all.find((j) => j.id === id)?.neutral ?? 0) as number;
  /** The ranges a part is there in: its own `seen` and those of what it hangs under. */
  const ranges = (id: string | null): There[] => { const c = id === null ? undefined : member.get(id); return c ? [...(c.seen ? [c.seen] : []), ...ranges(c.parent)] : []; };
  /** part id -> { part, key: the displaced joints above it with their values } for a pose (joint id -> value); parts are cached by key */
  const world = (given: Record<string, number>) => {
    const pose = withFollowers(all, given) as Record<string, number>, gone = unseen(members, all, given);
    const out = new Map<string, Placed>();
    const walk = (i: number, T: Trs, above: string[]) => {
      const n = json.nodes[i], j = jointOf.get(n.name);
      let own: Trs = { t: (n.translation ?? [0, 0, 0]) as Vec3, q: (n.rotation ?? [0, 0, 0, 1]) as Quat }, up = above;
      if (j && pose[j.id] !== undefined && Math.abs(pose[j.id] - j.neutral) > 1e-9) own = poseFromRest(j.rest, j, pose[j.id]);
      if (j && pose[j.id] !== undefined && Math.abs(pose[j.id] - (still[j.id] ?? j.neutral)) > 1e-7) up = [...above, j.id];
      const r = quatRotate(T.q, own.t), W: Trs = i === root ? { t: [0, 0, 0], q: [0, 0, 0, 1] } : { t: [T.t[0] + r[0], T.t[1] + r[1], T.t[2] + r[2]], q: qmul(T.q, own.q) };
      const tris = local.get(i);
      if (tris) {
        // the joint that brings a part counts as displaced above it, though it may not move it
        const brings = [...new Set(ranges(n.name).map((s) => s.joint))].filter((id) => !up.includes(id) && Math.abs((pose[id] ?? stood(id)) - stood(id)) > 1e-7), up0 = up;
        if (brings.length) up = [...up, ...brings];
        const key = n.name + "@" + up.map((id) => `${id}=${pose[id]}`).join(",");
        const put = (p: Vec3): Vec3 => { const q = quatRotate(W.q, p); return [W.t[0] + q[0], W.t[1] + q[1], W.t[2] + q[2]]; };
        // parts of earlier poses are let go, the oldest first: all of them together fill the memory of a small computer
        const make = () => { const made = part(n.name, tris.map((t) => t.map(put) as Tri), shut.get(n.name), () => { const own = dots.get(n.name) ?? once(samples(tris)); dots.set(n.name, own); return own.map(put); }); shut.set(n.name, made.closed); if (up.length) for (const k of cache.keys()) { if (cache.size <= KEEP * local.size) break; if (!k.endsWith("@")) cache.delete(k); } cache.set(key, made); return made; };
        out.set(n.name, { id: n.name, get part() { return cache.get(key) ?? make(); }, key, above: up, at: W, unseen: gone.has(n.name) });
        up = up0;
      }
      for (const c of n.children ?? []) walk(c, W, up);
    };
    walk(root, { t: [0, 0, 0], q: [0, 0, 0, 1] }, []);
    return out;
  };
  const rest = world({}), homes = new Map<string, Map<string, Placed>>();
  /** What a pair is compared with: the parts at rest, or, where one of the two is not there at rest, in the pose nearest to rest in which both are.
   *  Nothing when they are never there together. */
  const home = (a: string, b: string): Map<string, Placed> | undefined => {
    const want = new Map<string, [number, number]>(), given: Record<string, number> = {};
    for (const s of [...ranges(a), ...ranges(b)]) { const w = want.get(s.joint) ?? [-Infinity, Infinity]; want.set(s.joint, [Math.max(w[0], s.from ?? -Infinity), Math.min(w[1], s.to ?? Infinity)]); }
    // where the joint stands at rest if both are there then; else at `from`, the nearer end; else, rest being at `to` or beyond, halfway to it from where the range begins
    for (const [id, [lo, hi]] of want) { const j = all.find((x) => x.id === id), was = stood(id); if (!j || lo >= hi) return undefined; const at = was < lo ? lo : was < hi - 1e-6 ? was : (Math.max(lo, j.lower) + Math.min(hi, j.upper)) / 2; if (Math.abs(at - was) > 1e-9) given[id] = at; }
    const k = JSON.stringify(given), w = k === "{}" ? rest : homes.get(k) ?? world(given); if (k !== "{}") homes.set(k, w);
    return w.get(a)!.unseen || w.get(b)!.unseen ? undefined : w;
  };
  /** The parts as the component's own page shows them: a joint with `shown` stands there (a door stored shut stands open); without those that are not there then. */
  const shown = () => new Map([...world(Object.fromEntries((manifest.joints as { id: string; shown?: number }[]).flatMap((j) => j.shown === undefined ? [] : [[j.id, j.shown]])))].filter(([, x]) => !x.unseen));
  const measure = (x: Placed, y: Placed, reach = REACH) => { const k = `${x.key}|${y.key}|${reach}`; if (!pairs.has(k)) pairs.set(k, pair(x.part, y.part, reach)); return pairs.get(k)!; };
  /** The joints a pose names for this one: itself, or those it follows, also through others. And where the joints that follow `id` change their pace. */
  const lead = (id: string): string[] => { const f = all.find((j) => j.id === id)?.follows; return f ? [...new Set(leaders(f).flatMap(lead))] : [id]; };
  const bends = (id: string) => [...new Set(all.flatMap((j) => j.follows?.joint === id && j.follows.points.length <= STEPS ? (j.follows.points as number[][]).map((p) => p[0]!) : []))];   // a longer table is a linkage's curve, not a change of pace
  /** Pairs of joints that lead one follower together. */
  const together = [...new Set(all.map((j) => j.follows ? leaders(j.follows) : []).filter((l) => l.length === 2).map((l) => l.join()))].map((l) => l.split(",") as [string, string]);
  return { manifest, joints, world, rest, home, shown, measure, lead, bends, together };
}

/** The sweep. `limit` overrides a joint's limit at the end `end` (used by the solver); `only` restricts pass 1 to one joint. */
export function clearance(buildDir: string, asset: string, opts: { min?: number; limit?: Record<string, number>; only?: string; end?: "lower" | "upper"; steps?: number; corners?: string[] | false; watch?: [string, string][]; stages?: Stage[]; done?: (stage: Stage, found: CornerFinding[]) => void } = {}) {
  const sc = scene(buildDir, asset), { manifest, joints, world, rest, home, measure, lead, bends, together } = sc, min = opts.min ?? 0.02, steps = opts.steps ?? STEPS, ids = [...rest.keys()];
  const lim = (j: any, end: "lower" | "upper") => (opts.end === end && opts.limit?.[j.id] !== undefined ? opts.limit[j.id] : j[end]) as number;
  const between = (j: any) => Array.from({ length: steps - 1 }, (_, i) => lim(j, "lower") + ((lim(j, "upper") - lim(j, "lower")) * (i + 1)) / steps);
  /** A pair in a pose, when it is nearer than wanted: looked at close by first, which is quick, and in full only then. */
  const near = (A: Placed, B: Placed) => { if (A.unseen || B.unseen || apart(A, B, min + 2 * TOL)) return null; const n = measure(A, B, min + 2 * TOL); return n.depth > 1e-3 || n.gap < min ? measure(A, B) : null; };
  const looked = new Map<string, Vec3[][]>(), boxes = new Map([...rest].map(([id, x]) => { const r = x.at, q: Quat = [-r.q[0], -r.q[1], -r.q[2], r.q[3]], { min: a, max: b } = x.part; return [id, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => quatRotate(q, sub([k & 1 ? b[0] : a[0], k & 2 ? b[1] : a[1], k & 4 ? b[2] : a[2]], r.t)))]; }));
  /** Whether even the boxes round two parts, turned with them, are farther apart than that: then neither has to be put in its place. */
  const around = (x: Placed) => { const p = boxes.get(x.id)!.map((c) => { const q = quatRotate(x.at.q, c); return [q[0] + x.at.t[0], q[1] + x.at.t[1], q[2] + x.at.t[2]]; }); return [0, 1, 2].map((k) => [Math.min(...p.map((c) => c[k])), Math.max(...p.map((c) => c[k]))]); };
  const apart = (A: Placed, B: Placed, by: number) => { const a = around(A), b = around(B); return a.some(([lo, hi], k) => lo > b[k][1] + by || b[k][0] > hi + by); };
  /** Whether two parts stand to one another as in no pose looked at so far; then this one counts as looked at. */
  const fresh = (A: Placed, B: Placed, by: number) => {
    const q: Quat = [-A.at.q[0], -A.at.q[1], -A.at.q[2], A.at.q[3]], k = A.id + "|" + B.id, list = looked.get(k) ?? [];
    const now = boxes.get(B.id)!.map((p) => { const w = quatRotate(B.at.q, p); return quatRotate(q, sub([w[0] + B.at.t[0], w[1] + B.at.t[1], w[2] + B.at.t[2]], A.at.t)); });
    if (list.some((was) => was.every((p, i) => Math.hypot(...sub(p, now[i])) <= by))) return false;
    list.push(now); looked.set(k, list); return true;
  };
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => { const base = home(a, b); if (base) fresh(base.get(a)!, base.get(b)!, SAME); }));
  const worse = (now: PairResult, was: PairResult) => now.depth > Math.max(was.depth, 1e-3) + TOL || (now.depth <= 1e-3 && now.gap < min && now.gap < was.gap - TOL);
  const findings: Finding[] = [], atRest = new Map<string, PairResult>();
  // pass 1: one joint at a time
  for (const j of opts.stages ? [] : joints) {
    if (opts.only && opts.only !== j.id) continue;
    for (const [end, value] of [["lower", lim(j, "lower")], ["upper", lim(j, "upper")], ...[...bends(j.id), ...between(j)].filter((v) => v > j.lower + 1e-6 && v < j.upper - 1e-6).map((v) => ["between", v] as const)] as const) {
      if (opts.end && opts.end !== end || Math.abs(value - j.neutral) < 1e-9) continue;
      const posed = world({ [j.id]: value });
      for (const a of ids) if (posed.get(a)!.above.length) for (const b of ids) if (posed.get(a)!.above.join() !== posed.get(b)!.above.join() && !(posed.get(b)!.above.length && b < a)) {
        const base = posed.get(a)!.unseen || posed.get(b)!.unseen ? undefined : home(a, b); if (!base) continue;
        const still = near(base.get(a)!, base.get(b)!); if (still) atRest.set(a + "|" + b, still);
        const [A, B] = ids.indexOf(a) < ids.indexOf(b) ? [a, b] : [b, a]; if (!fresh(posed.get(A)!, posed.get(B)!, SAME)) continue;
        const now = near(posed.get(a)!, posed.get(b)!); if (!now) continue;
        const was = measure(base.get(a)!, base.get(b)!); if (!worse(now, was)) continue;
        // between the limits a pair is told once, where it is worst, and only when it is worse there than at either limit
        const f: Finding = { joint: j.id, end, value, locked: !!j.locked, a, b, depth: now.depth, gap: now.gap, rest_depth: was.depth, rest_gap: was.gap }, old = findings.findIndex((x) => x.joint === j.id && x.a === a && x.b === b && (end !== "between" || x.depth > now.depth - TOL && (x.depth > 1e-3 || x.gap < now.gap + TOL) || x.end === "between"));
        if (end !== "between" || old < 0) findings.push(f); else if (findings[old]!.end === "between" && (f.depth > findings[old]!.depth || (f.depth <= 1e-3 && findings[old]!.depth <= 1e-3 && f.gap < findings[old]!.gap))) findings[old] = f;
      }
    }
  }
  // pass 2: corners (every listed joint at one of its limits)
  const cornerJoints = opts.corners === false || opts.stages ? [] : joints.filter((j) => (opts.corners ? opts.corners.includes(j.id) : true)), corners: CornerFinding[] = [];
  const poses: Record<string, number>[] = [], ENDS = ["lower", "upper"] as const;
  if (cornerJoints.length > 8) cornerJoints.forEach((a, i) => cornerJoints.slice(i + 1).forEach((b) => ENDS.forEach((x) => ENDS.forEach((y) => poses.push({ [a.id]: lim(a, x), [b.id]: lim(b, y) })))));
  else if (cornerJoints.length >= 2) for (let m = 0; m < 1 << cornerJoints.length; m++) poses.push(Object.fromEntries(cornerJoints.map((j, k) => [j.id, lim(j, m & (1 << k) ? "upper" : "lower")])));
  // pass 3: the joints that lead a linkage together, at every combination of their steps
  const pairsOfSteps = opts.corners === false || opts.only || opts.stages ? [] : together.flatMap(([a, b]) => { const [A, B] = [a, b].map((id) => joints.find((j) => j.id === id)); const on = (j: any) => [lim(j, "lower"), ...between(j), lim(j, "upper")]; return on(A).flatMap((x) => on(B).map((y) => ({ [a]: x, [b]: y }))); });
  /** Every pair that at least `joined` of a pose's joints move against one another, in each of these poses; told once, at its worst. */
  const look = (list: Record<string, number>[], by: number, joined: number, worst = new Map<string, CornerFinding>()) => { for (const pose of list) {
    const posed = world(pose);
    for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
      const A = posed.get(ids[x])!, B = posed.get(ids[y])!, moved = [...new Set([...A.above, ...B.above].flatMap(lead))].filter((id) => pose[id] !== undefined);
      if (moved.length < joined || A.above.join() === B.above.join()) continue;   // one joint: pass 1; same carrier: rigid to one another
      const base = A.unseen || B.unseen ? undefined : home(ids[x], ids[y]); if (!base || !fresh(A, B, by)) continue;
      const now = near(A, B); if (!now) continue;
      const was = measure(base.get(ids[x])!, base.get(ids[y])!); if (!worse(now, was)) continue;
      const f: CornerFinding = { pose: Object.fromEntries(moved.map((id) => [id, pose[id]])), a: ids[x], b: ids[y], depth: now.depth, gap: now.gap, rest_depth: was.depth, rest_gap: was.gap, locked: moved.some((id) => joints.find((j) => j.id === id)!.locked) };
      const k = f.a + "|" + f.b + "|" + (f.locked ? "L" : "U"), old = worst.get(k);
      if (!old || f.depth > old.depth || (f.depth <= 1e-3 && old.depth <= 1e-3 && f.gap < old.gap)) worst.set(k, f);
    }
  } return worst; };
  corners.push(...look(pairsOfSteps, STEP, 2, look(poses, SAME, 2)).values());
  for (const s of opts.stages ?? []) { const found = [...look(s.poses, SAME, 1).values()]; corners.push(...found); opts.done?.(s, found); }
  // watched pairs: smallest gap at rest, at each single limit and at the worst corner
  const watch: WatchRow[] = [], show = (pose: Record<string, number>) => Object.entries(pose).map(([id, v]) => { const j = joints.find((q) => q.id === id)!; return `${id} ${j.type === "revolute" ? ((v * 180) / Math.PI).toFixed(1) + " deg" : v.toFixed(3) + " m"}`; }).join(", ") || "neutral";
  for (const sets of opts.watch ?? []) {
    const A = ids.filter((id) => glob(sets[0]).test(id)), B = ids.filter((id) => glob(sets[1]).test(id));
    const gapAt = (pose: Record<string, number>) => { const posed = world(pose); let best: PairResult = { a: "", b: "", depth: 0, gap: Infinity }; for (const a of A) for (const b of B) { if (posed.get(a)!.unseen || posed.get(b)!.unseen) continue; const r = measure(posed.get(a)!, posed.get(b)!, 0.5); const g = r.depth > 1e-3 ? -r.depth : r.gap; if (g < (best.depth > 1e-3 ? -best.depth : best.gap)) best = r; } return best; };
    const row = (pose: Record<string, number>, note = "") => { const r = gapAt(pose); watch.push({ sets, pose: show(pose) + note, gap: r.depth > 1e-3 ? -r.depth : r.gap, a: r.a, b: r.b }); return r.depth > 1e-3 ? -r.depth : r.gap; };
    const g0 = row({});
    for (const j of joints) for (const end of ["lower", "upper"] as const) { const v = lim(j, end); if (Math.abs(v - j.neutral) < 1e-9) continue; const r = gapAt({ [j.id]: v }), g = r.depth > 1e-3 ? -r.depth : r.gap; if (Math.abs(g - g0) > TOL) watch.push({ sets, pose: show({ [j.id]: v }), gap: g, a: r.a, b: r.b }); }
    let worstPose: Record<string, number> | null = null, wg = Infinity;
    for (const pose of poses) { const r = gapAt(pose), g = r.depth > 1e-3 ? -r.depth : r.gap; if (g < wg) { wg = g; worstPose = pose; } }
    if (worstPose) row(worstPose, " (the worst of all corners)");
  }
  return { asset, sha256: manifest.glb.sha256 as string, min, findings, corners, watch, atRest: [...atRest.values()], joints: manifest.joints as any[], cornerPoses: poses.length, steps, stepPoses: pairsOfSteps.length, gapAt: (a: string, b: string, pose: Record<string, number>) => { const posed = world(pose), A = ids.filter((id) => glob(a).test(id)), B = ids.filter((id) => glob(b).test(id)); let best = Infinity, who = ""; for (const x of A) for (const y of B) { if (posed.get(x)!.unseen || posed.get(y)!.unseen) continue; const r = measure(posed.get(x)!, posed.get(y)!, 0.5), g = r.depth > 1e-3 ? -r.depth : r.gap; if (g < best) { best = g; who = `${x} / ${y}`; } } return { gap: best, pair: who }; } };
}

export function report(r: ReturnType<typeof clearance>): string {
  const mm = (x: number) => `${Math.round(x * 1000)} mm`, state = (depth: number, gap: number) => (depth > 1e-3 ? `overlap ${mm(depth)}` : gap >= REACH ? `gap over ${mm(REACH)}` : `gap ${mm(gap)}`);
  const unit = (id: string, v: number) => { const j = r.joints.find((q) => q.id === id); return j?.type === "revolute" ? `${((v * 180) / Math.PI).toFixed(1)} deg` : `${v.toFixed(3)} m`; };
  const L = [`# ${r.asset}: clearance at the joint limits`, "", `Build ${r.sha256.slice(0, 12)}. Pass 1: each joint at its limits and at ${r.steps - 1} places between them, the others neutral. Pass 2: ${r.cornerPoses} corner poses (joints at their limits: all at once, or with more than 8 joints every two). Pass 3: ${r.stepPoses} poses of joints that lead a linkage together. Smallest gap wanted ${mm(r.min)}; sampled every ${mm(STEP)}.`, "", `**What this cannot see:** ${CANNOT_SEE}. A limit that was set from this tool's own solver cannot fail here and is not evidence of the object's range.`, ""];
  L.push(r.findings.length ? `## Pass 1, made worse by one joint (${r.findings.length})` : "## Pass 1, made worse by one joint: nothing", "");
  if (r.findings.length) { L.push("| Joint | At | Moving part | Fixed part | At the limit | At rest |", "|---|---|---|---|---|---|"); for (const f of r.findings) L.push(`| ${f.joint}${f.locked ? " (locked)" : ""} | ${f.end} ${unit(f.joint, f.value)} | ${f.a} | ${f.b} | ${state(f.depth, f.gap)} | ${state(f.rest_depth, f.rest_gap)} |`); L.push(""); }
  L.push(r.corners.length ? `## Pass 2, made worse by joints in combination (${r.corners.length} pairs, each at its worst corner)` : "## Pass 2, made worse by joints in combination: nothing", "");
  if (r.corners.length) { L.push("| Part | Part | At the corner | At rest | Joints displaced | Involves a locked joint |", "|---|---|---|---|---|---|"); for (const f of r.corners) L.push(`| ${f.a} | ${f.b} | ${state(f.depth, f.gap)} | ${state(f.rest_depth, f.rest_gap)} | ${Object.entries(f.pose).map(([id, v]) => `${id} ${unit(id, v)}`).join(", ")} | ${f.locked ? "yes" : "no"} |`); L.push(""); }
  if (r.watch.length) { L.push("## Watched pairs: smallest gap", "", "| Between | And | Pose | Smallest gap | Closest parts |", "|---|---|---|---|---|"); for (const w of r.watch) L.push(`| ${w.sets[0]} | ${w.sets[1]} | ${w.pose} | ${w.gap < 0 ? `OVERLAP ${mm(-w.gap)}` : w.gap >= 0.5 ? "over 500 mm" : mm(w.gap)} | ${w.a} / ${w.b} |`); L.push(""); }
  L.push(`## Near or inside one another at rest, among the pairs pass 1 looked at (${r.atRest.length}; by design unless listed above)`, "");
  for (const p of r.atRest) L.push(`- ${p.a} / ${p.b}: ${p.depth > 1e-3 ? `one inside the other by up to ${mm(p.depth)}` : `gap ${mm(p.gap)}`}`);
  return L.join("\n") + "\n";
}

if (import.meta.main) {
  const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const asset = opt("--asset") ?? "rig-b", dir = opt("--build") ? join(ROOT, "work", opt("--build")!, "build") : join(ROOT, "assets", asset, "build"), min = Number(opt("--min") ?? 0.02);
  const all = JSON.parse(readFileSync(join(dir, `${asset}.manifest.json`), "utf8")).joints as any[], spec = Bun.TOML.parse(readFileSync(join(ROOT, "assets", asset, "spec", "rig.toml"), "utf8")) as any;
  if (opt("--gap")) {
    const [a, b] = opt("--gap")!.split(":"), pose: Record<string, number> = {};
    for (const e of (opt("--pose") ?? "").split(",").filter(Boolean)) { const [id, v] = e.split(":"), j = all.find((x) => x.id === id); if (!j) { console.error(`no joint ${id}`); process.exit(1); } pose[id] = j.type === "revolute" ? (Number(v) * Math.PI) / 180 : Number(v); }
    const g = clearance(dir, asset, { min, corners: false, only: "-" }).gapAt(a, b, pose);
    console.log(`${opt("--pose") ?? "neutral"}: ${g.gap < 0 ? `OVERLAP ${Math.round(-g.gap * 1000)} mm` : `smallest gap ${Math.round(g.gap * 1000)} mm`} (${g.pair})`);
  } else if (opt("--solve")) {
    const id = opt("--solve")!, j = all.find((x: any) => x.id === id);
    if (!j) { console.error(`no joint ${id}`); process.exit(1); }
    const end = (opt("--end") ?? "upper") as "lower" | "upper", others = all.filter((x) => typeof x.neutral === "number" && !x.locked && x.id !== id).map((x) => x.id);
    const clean = (v: number) => { const r = clearance(dir, asset, { min, limit: { [id]: v }, only: id, end, corners: false }); if (r.findings.length) return false; if (!others.length) return true;
      // corners: this joint at v, the other unlocked joints at every combination of their limits
      const c = clearance(dir, asset, { min, limit: { [id]: v }, end, only: "-", corners: [id, ...others] }); return !c.corners.some((f) => f.pose[id] !== undefined && Math.abs(f.pose[id] - v) < 1e-9); };
    let ok = j.neutral as number, bad = j[end] as number;
    if (clean(bad)) ok = bad; else for (let k = 0; k < 10; k++) { const mid = (ok + bad) / 2; if (clean(mid)) ok = mid; else bad = mid; }
    const show = (v: number) => (j.type === "revolute" ? `${((v * 180) / Math.PI).toFixed(1)} deg` : `${v.toFixed(3)} m`);
    console.log(`${id}: farthest ${end} value with every gap at least ${Math.round(min * 1000)} mm or no worse than at rest, with ${others.length} other unlocked joint(s) at every combination of their limits: ${show(ok)} (neutral ${show(j.neutral)}, limit tried ${show(j[end])}). An output of this tool on the model's geometry, not evidence of the object's range.`);
  } else {
    const r = clearance(dir, asset, { min, watch: spec.clearance?.watch }), text = report(r);
    if (opt("--md")) writeFileSync(opt("--md")!, text); if (opt("--json")) writeFileSync(opt("--json")!, JSON.stringify({ ...r, gapAt: undefined }, null, 1));
    console.log(text);
    process.exit(r.findings.some((f) => !f.locked) || r.corners.some((f) => !f.locked) ? 1 : 0);
  }
}
