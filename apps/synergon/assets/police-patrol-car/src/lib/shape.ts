// The skins of the car, each a function that says where a point of it lies; the parts are drawn on them.
//  - the lower body: a wall round the whole car. `s` is how far along it a point lies from the middle of the nose, to the left positive, to the right negative; z its height.
//  - the house: windows and pillars, a loop of columns from the middle of the windscreen round the left side to the middle of the rear window, and mirrored back; v from belt (0) to roof (1).
//  - bonnet and roof: four-sided panels that end on the two.
import type { Ctx } from "../../../../generator/assemble.ts";
import { cross, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";

/** A smooth curve through points (x growing) that never swings beyond them. */
export function curve(points: readonly (readonly number[])[], of = 1): (x: number) => number {
  const X = points.map((p) => p[0]!), Y = points.map((p) => p[of]!), n = X.length, d = X.slice(1).map((x, i) => (Y[i + 1]! - Y[i]!) / (x - X[i]!));
  const m = Y.map((_, i) => i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : 2 / (1 / d[i - 1]! + 1 / d[i]!));
  return (x) => {
    if (x <= X[0]!) return Y[0]!; if (x >= X[n - 1]!) return Y[n - 1]!; let i = 0; while (X[i + 1]! < x) i++;
    const h = X[i + 1]! - X[i]!, t = (x - X[i]!) / h, u = 1 - t; return Y[i]! * (1 + 2 * t) * u * u + h * m[i]! * t * u * u + Y[i + 1]! * t * t * (3 - 2 * t) - h * m[i + 1]! * t * t * u;
  };
}
const smooth = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };

export type Shape = ReturnType<typeof draw>;
const drawn = new WeakMap<Ctx["p"], Shape>();
export function shape(c: Ctx): Shape { let s = drawn.get(c.p); if (!s) drawn.set(c.p, s = draw(c)); return s; }

function draw(c: Ctx) {
  const l = (key: string) => c.arr(key) as number[][], a = (key: string) => c.arr(key) as number[];
  // ---- the lower body
  const plan = l("plan.outline"), run: number[] = [0]; plan.forEach((p, i) => { if (i) run.push(run[i - 1]! + Math.hypot(p[0]! - plan[i - 1]![0]!, p[1]! - plan[i - 1]![1]!)); });
  const X = curve(plan.map((p, i) => [run[i]!, p[0]!])), Y = curve(plan.map((p, i) => [run[i]!, p[1]!])), whole = run.at(-1)!;
  /** Where on the wall the car is x ahead (left side). */ const ahead = (x: number) => { let lo = 0, hi = whole; for (let i = 0; i < c.p("fine.halvings"); i++) { const m = (lo + hi) / 2; if (X(m) > x) lo = m; else hi = m; } return (lo + hi) / 2; };
  /** So far from the nose the outline has reached y; so far from the tail. */ const across = (y: number, tail = false) => { let lo = 0, hi = whole / 2; for (let i = 0; i < c.p("fine.halvings"); i++) { const m = (lo + hi) / 2; if (Y(tail ? whole - m : m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const side = curve(l("section.side")), nose = curve(l("section.nose")), tail = curve(l("section.tail")), high = curve(l("section.top")), foot = curve(l("section.foot")), [near, turnIn] = a("section.edge") as Vec2, step = c.p("fine.direction");
  /** A point of the wall, `out` metres outside it. */
  const wall = (s: number, z: number, out: number): Vec3 => {
    const q = Math.abs(s), g = Math.sign(s) || 1, x = X(q), dx = X(Math.min(whole, q + step)) - X(Math.max(0, q - step)), dy = Y(Math.min(whole, q + step)) - Y(Math.max(0, q - step)), len = Math.hypot(dx, dy), nx = q < step ? 1 : q > whole - step ? -1 : dy / len, ny = q < step || q > whole - step ? 0 : -dx / len;
    const w = smooth(nx * nx), edge = smooth((z - high(x) + near) / near) * turnIn, d = side(z) * (1 - w) + (nx > 0 ? nose(z) : tail(z)) * w + edge - out; return [x - nx * d, g * (Y(q) - ny * d), z];
  };
  // ---- the house
  const base = l("house.base"), top = l("house.top"), kinds = a("house.kind"), steps = a("fine.house_steps"), at: number[] = [], kind: number[] = [];
  steps.forEach((n, i) => { for (let k = 0; k < n; k++) { at.push(i + k / n); kind.push(kinds[i]!); } }); at.push(steps.length); const half = at.length - 1;
  const by = (list: number[][], k: number) => curve(list.map((p, i) => [i, p[k]!])), bx = by(base, 0), byy = by(base, 1), bz = by(base, 2), tx = by(top, 0), ty = by(top, 1), eaves = curve(l("roof.eaves")), crown = curve(l("roof.crown")), roofHalf = curve([...top].slice(c.p("house.corner"), c.p("house.last_corner") + 1).reverse());
  const roofZ = (x: number, y: number) => eaves(x) + crown(x) * (1 - Math.min(1, Math.abs(y) / roofHalf(x)) ** 2), bulge = curve(l("house.bulge"));
  const plain = (col: number, v: number): Vec3 => { const i = ((col % (2 * half)) + 2 * half) % (2 * half), h = i <= half ? i : 2 * half - i, g = i <= half ? 1 : -1, u = at[h]!, X1 = tx(u), Y1 = ty(u); return [bx(u) + (X1 - bx(u)) * v, g * (byy(u) + (Y1 - byy(u)) * v), bz(u) + (roofZ(X1, Y1) - bz(u)) * v]; };
  /** A point of the house: column (whole numbers), height from 0 to 1, metres outside. */
  const house = (col: number, v: number, out: number): Vec3 => { const p = plain(col, v), n = norm(cross(sub(plain(col + 1, v), plain(col - 1, v)), sub(plain(col, 1), plain(col, 0)))), d = bulge(v) + out; return [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d]; };
  const kindOf = (col: number) => kind[col < half ? col : 2 * half - 1 - col]!;
  // ---- the panels above: `w` across from -1 (right) to 1, `t` along
  const corner = c.p("house.corner"), last = c.p("house.last_corner"), topFront = curve([...top].slice(0, corner + 1).map((p) => [p[1]!, p[0]!])), topRear = curve([...top].slice(last).reverse().map((p) => [p[1]!, p[0]!]));
  const roof = (w: number, t: number, out: number): Vec3 => { const f = topFront(Math.abs(w) * top[corner]![1]!), r = topRear(Math.abs(w) * top[last]![1]!), x = r + (f - r) * t, y = w * roofHalf(top[last]![0]! + (top[corner]![0]! - top[last]![0]!) * t); return [x, y, roofZ(x, y) + out]; };
  const cowl = curve([...base].slice(0, corner + 1).map((p) => [p[1]! / base[corner]![1]!, p[0]!])), rim = (s: number) => wall(s, high(X(Math.abs(s))), 0), from = ahead(cowl(1)), to = across(c.p("bonnet.corner")), swell = curve(l("bonnet.crown")), first = rim(from)[0];
  const bonnet = (w: number, t: number, out: number): Vec3 => { const g = Math.abs(w), edge = rim(from + (to - from) * t), front = rim(across(g * c.p("bonnet.corner"))), rear = cowl(Math.min(1, g * edge[1] / base[corner]![1]!)), x = rear + (front[0] - rear) * (edge[0] - first) / (rim(to)[0] - first); return [x, w * edge[1], high(x) + swell(t) * (1 - w * w) + out]; };
  return { wall, ahead, across, whole, high, foot, X, half, house, kindOf, at, roof, bonnet };
}
