// The two moulded pieces of the body, nose and tail, each a skin told by a row of stations along its outline, from the middle of the front to its other end; the right side mirrors the left.
// A place on a skin is (s, v): how far along the outline from the middle, left positive, and how far up and in: 0 to 1 the wall from its foot to where it begins to round,
// 1 to 2 over the rounding to the inner line, 2 to 3 down again inside. The nose rounds over to its crown, a height for every place ahead. A station: [ahead, aside, height where the rounding begins, inner line ahead, aside, height, how square the rounding is, how low the lip inside reaches].
import type { Ctx } from "../../../../generator/assemble.ts";
import { shade, type Mesh } from "../../../../generator/kit.ts";
import { add, cross, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import type { Surface } from "../../../../generator/panels.ts";

/** A smooth curve through points (x growing) that never swings beyond them. */
export function curve(points: readonly (readonly number[])[], of = 1): (x: number) => number {
  const X = points.map((p) => p[0]!), Y = points.map((p) => p[of]!), n = X.length, d = X.slice(1).map((x, i) => (Y[i + 1]! - Y[i]!) / (x - X[i]!));
  const m = Y.map((_, i) => i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : 2 / (1 / d[i - 1]! + 1 / d[i]!));
  return (x) => {
    if (x <= X[0]!) return Y[0]!; if (x >= X[n - 1]!) return Y[n - 1]!; let i = 0; while (X[i + 1]! < x) i++;
    const h = X[i + 1]! - X[i]!, t = (x - X[i]!) / h, u = 1 - t; return Y[i]! * (1 + 2 * t) * u * u + h * m[i]! * t * u * u + Y[i + 1]! * t * t * (3 - 2 * t) - h * m[i + 1]! * t * t * u;
  };
}

/** A net of points made a sheet of a thickness: `at` gives the seen side, the other lies `t` behind it. Points that coincide are one, so a net may close on itself; where it ends, it has an edge. */
export function sheet(nu: number, nv: number, at: (i: number, j: number) => Vec3, t: number, crease: number, open: (i: number, j: number) => boolean = () => false): Mesh {
  const pts: Vec3[] = [], ids = new Map<string, number>(), id = (i: number, j: number) => { const p = at(i, j), k = p.map((x) => Math.round(x * 1e6)).join(); let n = ids.get(k); if (n === undefined) { ids.set(k, n = pts.length); pts.push(p); } return n; };
  const tris: number[] = [], push = (a: number, b: number, c: number) => { if (a !== b && b !== c && a !== c) tris.push(a, b, c); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) if (!open(i, j)) { const [a, b, c, d] = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]; push(a, b, c); push(a, c, d); }
  const out = pts.map((): Vec3 => [0, 0, 0]), half = new Set<string>(); for (let k = 0; k < tris.length; k += 3) { const [a, b, c] = tris.slice(k, k + 3) as Vec3, n = cross(sub(pts[b]!, pts[a]!), sub(pts[c]!, pts[a]!)); for (const v of [a, b, c]) out[v] = add(out[v]!, n); for (const [p, q] of [[a, b], [b, c], [c, a]]) half.add(p + ">" + q); }
  const m = pts.length, all = [...pts, ...pts.map((p, i) => add(p, mul(norm(out[i]!), -t)))], whole = [...tris]; for (let k = 0; k < tris.length; k += 3) whole.push(tris[k]! + m, tris[k + 2]! + m, tris[k + 1]! + m);
  for (const e of half) { const [p, q] = e.split(">").map(Number) as Vec2; if (!half.has(q + ">" + p)) whole.push(q, p, p + m, q, p + m, q + m); }
  return shade(all, whole, { orient: true, crease });
}

export interface Shell {
  /** Length of the half outline. */ whole: number; /** A point of the skin, `out` metres outside it. */ at(s: number, v: number, out: number, foot?: number): Vec3; /** The same by its height, on the wall or the rounding. */ skin(s: number, z: number, out: number): Vec3;
  /** Where along it the skin's outline is x ahead; how low it reaches there, with and without the wheel's opening. */ ahead(x: number): number; foot(s: number): number; low(x: number): number; /** How high the rounding lies above a place, ahead and aside. */ over(x: number, y: number): number; /** The wheel's opening, each a place and a height, from in front of it to behind. */ arch(n: number, more?: number): Vec2[];
}
const drawn = new WeakMap<Ctx["p"], Record<string, Shell>>();
/** One of the two skins by its table in params/body.toml. */
export function shell(c: Ctx, name: "nose" | "tail"): Shell { let all = drawn.get(c.p); if (!all) drawn.set(c.p, all = {}); return all[name] ??= draw(c, name); }

function draw(c: Ctx, name: string): Shell {
  const rows = c.arr(`${name}.stations`) as number[][], run = [0]; rows.forEach((p, i) => { if (i) run.push(run[i - 1]! + Math.hypot(p[0]! - rows[i - 1]![0]!, p[1]! - rows[i - 1]![1]!)); });
  const by = (k: number) => curve(rows.map((r, i) => [run[i]!, r[k]!])), [X, Y, W, U, V, H, N, L] = Array.from({ length: 8 }, (_, k) => by(k)) as ((s: number) => number)[], whole = run.at(-1)!, step = c.p("fine.step"), halvings = c.p("fine.halvings");
  const low = curve(c.arr(`${name}.foot`) as number[][]), tilt = curve(c.arr(`${name}.tilt`) as number[][]), [R, wx] = c.arr(`${name}.arch`) as Vec2, wz = c.p("wheels.high"), crown = name === "nose" ? curve(c.arr("nose.crown") as number[][]) : undefined;
  const half = (is: (m: number) => boolean, lo: number, hi: number) => { for (let i = 0; i < halvings; i++) { const m = (lo + hi) / 2; if (is(m)) lo = m; else hi = m; } return (lo + hi) / 2; };
  const ahead = (x: number) => half((m) => X!(m) > x, 0, whole), foot = (s: number) => { const x = X!(Math.abs(s)), d = Math.abs(x - wx), f = low(x); return d < R ? Math.max(f, wz + Math.sqrt(R * R - d * d)) : f; };
  /** The skin itself, from its foot `z0`. */
  const plain = (s: number, v: number, z0: number): Vec3 => {
    const q = Math.min(whole, Math.abs(s)), g = s < 0 ? -1 : 1, x = X!(q), y = Y!(q), iu = U!(q) - x, iv = V!(q) - y, far = Math.hypot(iu, iv), w = W!(q), z = v <= 1 ? z0 + (w - z0) * v : w, e = 2 / N!(q), a = (Math.min(v, 2) - 1) * Math.PI / 2, over = v > 1;
    const c = Math.max(0, Math.cos(a)), inward = tilt(z) + (over ? (far - tilt(z)) * (1 - c ** e) : 0), top = crown ? crown(x + iu / far * inward) : H!(q), up = over ? w + (top - w) * Math.sin(a) ** e - (v > 2 ? (v - 2) * (H!(q) - L!(q)) : 0) : z; return [x + iu / far * inward, g * (y + iv / far * inward), up];
  };
  const at = (s: number, v: number, out: number, z0 = foot(s)): Vec3 => {
    const p = plain(s, v, z0); if (!out) return p; const lo = Math.max(-whole, s - step), hi = Math.min(whole, s + step), n = norm(cross(sub(plain(hi, v, z0), plain(lo, v, z0)), sub(plain(s, Math.min(2, v + step), z0), plain(s, Math.max(0, v - step), z0)))); return add(p, mul(n, out));
  };
  const skin = (s: number, z: number, out: number) => { const w = W!(Math.min(whole, Math.abs(s))); if (z <= w) { const lo = Math.max(-whole, s - step), hi = Math.min(whole, s + step), level = (q: number) => plain(q, 0, z), n = norm(cross(sub(level(hi), level(lo)), sub(plain(s, 0, z + step), plain(s, 0, z - step)))); return add(level(s), mul(n, out)); } return at(s, half((m) => plain(s, m, w)[2] < z, 1, 2), out); };
  const over = (x: number, y: number) => { const up = (s: number) => at(s, half((m) => at(s, m, 0)[1] > y, 1, 2), 0); return up(half((m) => up(m)[0] > x, 0, whole))[2]; };
  return { whole, at, skin, ahead, foot, low, over, arch: (n, more = 0) => { const r = R + more, a0 = Math.asin((low(wx + r) - wz) / r), a1 = Math.PI - Math.asin((low(wx - r) - wz) / r); return Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = a0 + (a1 - a0) * i / n; return [ahead(wx + r * Math.cos(a)), wz + r * Math.sin(a)]; }); } };
}
/** The skin of the tail told from the middle of its back: left positive. */
export const behind = (k: Shell): Surface => (q, z, out) => k.skin(q < 0 ? -(k.whole + q) : k.whole - q, z, out);
