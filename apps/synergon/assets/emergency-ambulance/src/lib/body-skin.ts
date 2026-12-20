// The skin of a panel van as a surface that everything on the body follows: sheet, glass, lamps, shut lines, markings.
// A side profile in the middle of the vehicle runs from the rear edge of the roof over the windscreen and the nose to the lower lip. Across
// it the skin falls away a little, turns round a corner of its own size, and goes on down the side, which leans in above the belt, draws
// in towards the nose and turns round the rear corners. Sizes: params/body.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import { TAU, rounded, smooth, type Corner } from "../../../../generator/skin.ts";
import type { Surface } from "../../../../generator/panels.ts";
import { add, cross, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";

/** A value between points [at, value], eased so that it has no kinks. */
export const eased = (points: number[][]) => (x: number): number => {
  const n = points.length; if (x <= points[0]![0]!) return points[0]![1]!; if (x >= points[n - 1]![0]!) return points[n - 1]![1]!;
  const k = points.findIndex((p) => p[0]! > x) - 1, slope = (i: number) => { if (i <= 0 || i >= n - 1) return 0; const a = points[i - 1]!, b = points[i]!, c = points[i + 1]!, p = (b[1]! - a[1]!) / (b[0]! - a[0]!), q = (c[1]! - b[1]!) / (c[0]! - b[0]!); return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
  const [x0, y0] = points[k]!, [x1, y1] = points[k + 1]!, h = x1! - x0!, t = (x - x0!) / h, u = 1 - t;
  return y0! * (1 + 2 * t) * u * u + slope(k) * h * t * u * u + y1! * t * t * (3 - 2 * t) - slope(k + 1) * h * t * t * u;
};

export interface BodySkin {
  /** How far the body stands out from the middle at a place along and a height, its rounding into roof and windscreen included. */
  half: (x: number, z: number) => number;
  /** A drawing in x and z laid on the left (1) or the right side (-1). */
  side: (sign: 1 | -1) => Surface;
  /** A drawing in metres along the profile (from the roof's rear edge) and across (from the middle, round the corner and down the side). */
  wrap: Surface;
  /** A drawing as seen from behind, in y and z, laid on the rear face, which leans forward and turns round into sides and roof. */
  back: Surface;
  /** The rear face's place along at a height, without that turn. */
  tail: (z: number) => number;
  /** Metres along the profile at its corner number k, and the whole. */
  mark: (k: number) => number; length: number;
  /** Metres along the profile where it stands over x, behind the nose. */
  over: (x: number) => number;
  /** The profile's point, the direction (in x and z) the section there looks to, how deep the skin lies at the corner's start, and how much further down it ends. */
  point: (u: number) => { p: Vec2; n: Vec2; corner: number; crown: number; flat: number };
  front: number; rear: number; axle: number;
}

export function bodySkin(c: Pick<Ctx, "p" | "arr">): BodySkin {
  const axle = c.p("body.wheelbase"), rear = c.p("body.rear_end"), W = c.p("body.width") / 2, lean = eased(c.arr("body.lean")), drawn = eased(c.arr("body.drawn_in")), R = c.p("body.rear_corner"), near = c.p("body.profile_ease"), full = c.p("body.corner_full");
  const corners = (c.arr("body.profile") as number[][]).map(([x, z, r, round, crown, aim], i) => ({ x: i ? axle + x! : rear, z: z!, r: r!, round: round!, crown: crown!, aim: (aim! * TAU) / 360 }));
  const leaning = eased(c.arr("body.rear_lean")), tail = (z: number) => rear + leaning(z);
  const [belt0, belt1, deep, fade0, fade1] = c.arr("body.shoulder") as [number, number, number, number, number], shoulder = (x: number, z: number) => deep * smooth(belt0, belt1, z) * (1 - smooth(fade0, fade1, x));
  const flank = (x: number, z: number) => { const e = Math.max(0, R - Math.max(0, x - tail(z))); return W - lean(z) - shoulder(x, z) - drawn(x - axle) - R + Math.sqrt(R * R - e * e); };
  const line = rounded(corners.map((q): Corner => [q.x, q.z, q.r]), false, 0, c.p("body.profile_step")), at: number[] = [0]; line.forEach((p, i) => { if (i) at.push(at[i - 1]! + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1])); });
  const length = at.at(-1)!, marks = corners.map((q) => { let best = 0; line.forEach((p, i) => { if (Math.hypot(p[0] - q.x, p[1] - q.z) < Math.hypot(line[best]![0] - q.x, line[best]![1] - q.z)) best = i; }); return at[best]!; });
  const round = eased(corners.map((q, i) => [marks[i]!, q.round])), crown = eased(corners.map((q, i) => [marks[i]!, q.crown])), aim = eased(corners.map((q, i) => [marks[i]!, q.aim]));
  const spot = (u: number): Vec2 => { const k = Math.max(1, Math.min(line.length - 1, at.findIndex((v) => v >= u - 1e-9))), a = line[k - 1]!, b = line[k]!, t = (u - at[k - 1]!) / (at[k]! - at[k - 1]!); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const point = (u: number) => { const p = spot(Math.max(0, Math.min(length, u))), a = aim(u), n: Vec2 = [Math.cos(a), Math.sin(a)], corner = round(u), h = crown(u); return { p, n, corner, crown: h, flat: flank(p[0] - n[0] * (h + corner), p[1] - n[1] * (h + corner)) - corner }; };
  // a section: [metres from the middle, metres below the profile]; the corner is a curve that leaves the top and meets the side without a kink
  const section = (u: number, w: number): Vec3 => {
    const { p, n, corner: r, crown: h, flat } = point(u), y = (m: number) => flank(p[0] - n[0] * m, p[1] - n[1] * m), out = (v: number, m: number): Vec3 => [p[0] - n[0] * m, v, p[1] - n[1] * m], t = (w - flat) / ((r * TAU) / 4), end = h + r;
    if (t <= 0) return out(w, h * (w / flat) ** 2); if (t >= 1) { const m = end + w - flat - (r * TAU) / 4; return out(y(m), m); }
    const fall = (2 * h) / flat, way = (y(end + near) - y(end - near)) / (2 * near), s = (r - way * r) / (1 - way * fall), v: Vec2 = [flat + s, h + s * fall], a: Vec2 = [flat + full * s, h + full * s * fall], b: Vec2 = [flat + r + full * (v[0] - flat - r), end + full * (v[1] - end)], q = 1 - t;
    return out(q * q * q * flat + 3 * q * q * t * a[0] + 3 * q * t * t * b[0] + t * t * t * (flat + r), q * q * q * h + 3 * q * q * t * a[1] + 3 * q * t * t * b[1] + t * t * t * end);
  };
  // seen from the side: below the corner's end the plain flank, above it the corner of the section that goes through the place
  const net = Array.from({ length: c.p("body.sections") + 1 }, (_, i) => { const u = (length * i) / c.p("body.sections"), { p, n } = point(u); return { u, p, n }; });
  const half = (x: number, z: number) => {
    const off = (k: number) => { const { p, n } = net[k]!; return (x - p[0]) * n[1] - (z - p[1]) * n[0]; }; let a = 0, b = net.length - 1; while (b - a > 1) { const k = (a + b) >> 1; if (off(k) > 0) a = k; else b = k; }
    const f = off(a), g = off(b), u = net[a]!.u + (net[b]!.u - net[a]!.u) * Math.max(0, Math.min(1, f / (f - g || 1))), { p, n, flat, corner, crown: h } = point(u), m = (p[0] - x) * n[0] + (p[1] - z) * n[1];
    if (m >= h + corner) return flank(x, z); if (m <= h) return flat * Math.sqrt(Math.max(0, m) / h);
    let lo = flat, hi = flat + (corner * TAU) / 4; while (hi - lo > near / 8) { const w = (lo + hi) / 2, s = section(u, w); if ((p[0] - s[0]) * n[0] + (p[1] - s[2]) * n[1] < m) lo = w; else hi = w; } return section(u, lo)[1];
  };
  const skin = (u: number, q: number): Vec3 => { const s = section(Math.max(0, Math.min(length, u)), Math.abs(q)); return [s[0], q < 0 ? -s[1] : s[1], s[2]]; };
  const over = (x: number) => { const k = Math.max(1, line.findIndex((p) => p[0] >= x)), a = line[k - 1]!, b = line[k]!; return at[k - 1]! + ((at[k]! - at[k - 1]!) * (x - a[0])) / (b[0] - a[0]); };
  const raised = (f: (a: number, b: number) => Vec3, way = 1): Surface => (a, b, d) => d ? add(f(a, b), mul(norm(cross(sub(f(a + near, b), f(a - near, b)), sub(f(a, b + near), f(a, b - near)))), way * d)) : f(a, b);
  const roof = corners[0]!.z - corners[0]!.crown, edge = (y: number, z: number) => Math.min(R, Math.hypot(Math.max(0, R - W + lean(z) + shoulder(rear, z) + Math.abs(y)), Math.max(0, R - roof + z)));
  const back = raised((y, z) => [tail(z) + R - Math.sqrt(R * R - edge(y, z) ** 2), y, z], -1);
  const wrap = raised(skin);
  return {
    half, side: (sign) => (x, z, d) => [x, sign * (half(x, z) + d), z], wrap, mark: (k) => marks[k]!, length, point, front: Math.max(...line.map((p) => p[0])), rear, axle, back, tail, over,
  };
}

/** The two round corners of one side of a hole in the rear face, from the foot up: half width at the foot and at the top, lower and upper edge, corner. */
export function holeCorners(c: Pick<Ctx, "p" | "arr">, [h0, h1, z0, z1, r]: number[], n: Vec2): [Vec2[], Vec2[]] {
  const f = (r! * (h1! - h0!)) / (z1! - z0!), w = c.p("body.corner_round"), bend = (p: Vec2, v: Vec2, q: Vec2, m: number) => Array.from({ length: m + 1 }, (_, i): Vec2 => { const t = i / m, k = 1 - t, at = (d: 0 | 1) => k ** 3 * p[d] + 3 * k * k * t * (p[d] + (v[d] - p[d]) * w) + 3 * k * t * t * (q[d] + (v[d] - q[d]) * w) + t ** 3 * q[d]; return [at(0), at(1)]; });
  return [bend([h0! - r!, z0!], [h0!, z0!], [h0! + f, z0! + r!], n[0]), bend([h1! - f, z1! - r!], [h1!, z1!], [h1! - r!, z1!], n[1])];
}
/** The hole that the two rear doors fill: y and z, both sides, counter-clockwise in these from the right side's foot. */
export const rearHole = (c: Pick<Ctx, "p" | "arr">): Vec2[] => { const left = holeCorners(c, c.arr("body.rear_opening"), c.arr("body.hole_steps") as Vec2).flat(); return [...left, ...left.map((p): Vec2 => [-p[0], p[1]]).reverse()]; };
