// Shapes the groups of this model share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, polar, rounded, turned } from "../../../../generator/skin.ts";
import { lattice } from "../../../../generator/lattice.ts";

/** Points round: a vessel or a stack, half of one, a hand-sized part, a pin. */
export const WIDE = 96, BIG = 48, HAND = 24, SMALL = 12;
export const look = (c: Ctx) => { const [e, soft, fillet] = c.arr("look.edge") as Vec3; return { k: c.kit, e, soft, fillet, gap: c.p("look.gap") }; };
/** A turned part about z from [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg = WIDE): Mesh => turned(k, rounded(profile), seg);
/** A plain ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e = 0, seg = WIDE): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** A block between two heights and four sides. */
export const block = (k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bevel = 0): Mesh => k.translate(k.box(x1 - x0, y1 - y0, z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
/** A round bar along Y, from y0 to y1, through (x, z). */
export const rod = (k: Kit, r: number, y0: number, y1: number, x: number, z: number, n = SMALL): Mesh => k.translate(k.rotate(k.cylinder(r, y1 - y0, { segments: n }), [1, 0, 0], TAU / 4), [x, y1, z]);

/** The dished bottom, `out` outside the inner face of the vessel: [radius, height] from the axis up to the plain wall. */
export function dish(c: Ctx, out: number, n = 6, m = 6): Vec2[] {
  const [ball, knuckle] = c.arr("vessel.dish") as Vec2, R = c.p("vessel.r"), low = c.p("vessel.low"), rc = R - knuckle, join = Math.asin(rc / (ball - knuckle)), top = low + ball, zc = top - (ball - knuckle) * Math.cos(join);
  return [...Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = join * i / n; return [(ball + out) * Math.sin(a), top - (ball + out) * Math.cos(a)]; }), ...Array.from({ length: m }, (_, i): Vec2 => { const a = join + (TAU / 4 - join) * (i + 1) / m; return [rc + (knuckle + out) * Math.sin(a), zc - (knuckle + out) * Math.cos(a)]; })];
}

/** An opening in a round wall: middle (angle), half its width seen straight at the inner face, lower and upper edge. With `from` and `to` the sides are given as angles. */
export type Window = { at: number; half: number; z0: number; z1: number };
/** A round wall from height to height, whole or from one angle to another, with openings; `low` and `high` lift its lower and upper end, by angle. */
export function wall(ri: number, ro: number, z0: number, z1: number, windows: Window[], o: { seg?: number; arc?: Vec2; low?: (a: number) => number; high?: (a: number) => number } = {}): Mesh {
  const seg = o.seg ?? WIDE, arc = o.arc, step = TAU / seg, near = (a: number, b: number) => Math.abs(((a - b) % TAU + TAU + TAU / 2) % TAU - TAU / 2), start = arc?.[0] ?? 0, far = arc ? arc[1] - arc[0] : TAU;
  const own = [...windows.flatMap((w) => [w.at - w.half, w.at + w.half]).map((a) => ((a - start) % TAU + TAU) % TAU).filter((a) => a > 0 && a < far), ...(arc ? [0, far] : [])];
  const angles = [...own, ...Array.from({ length: Math.ceil(far / step) }, (_, i) => i * step).filter((a) => !own.some((q) => near(a, q) < step / 3))].sort((a, b) => a - b), rows = [...new Set([z0, z1, ...windows.flatMap((w) => [Math.max(w.z0, z0), Math.min(w.z1, z1)])])].sort((a, b) => a - b), n = arc ? angles.length - 1 : angles.length, top = rows.length - 1;
  const mid = (i: number) => start + (angles[i]! + (angles[i + 1] ?? angles[0]! + TAU)) / 2, high = (j: number) => (rows[j]! + rows[j + 1]!) / 2;
  const lift = (i: number, j: number) => { const a = start + angles[i]!; return j === 0 ? o.low?.(a) ?? 0 : j === top ? o.high?.(a) ?? 0 : 0; };
  return lattice(n, top, (i, j, s) => polar(s ? ro : ri, start + angles[i]!, rows[j]! + lift(i, j)), { wrap: !arc, open: (i, j) => windows.some((w) => near(mid(i), w.at) < w.half && high(j) > w.z0 && high(j) < w.z1) });
}

/** One row of a duct: outer (or lower) edge [x, z], inner (or upper) edge [x, z], half its clear width along Y. */
export type Row = [xo: number, zo: number, xi: number, zi: number, half: number];
/** A rectangular duct along its rows, `t` thick outside the clear size; `openSide` leaves out the wall on the side of -Y. */
export function duct(rows: Row[], t: number, openSide = false): Mesh {
  const middle = rows.map(([a, b, d, e]): Vec2 => [(a + d) / 2, (b + e) / 2]);
  // how much farther out the corner of a mitre lies than the wall is thick
  const wider = rows.map(([xo, zo, xi, zi], j) => {
    const v: Vec2 = [xo - xi, zo - zi], len = Math.hypot(...v);
    return Math.min(...[[j - 1, j], [j, j + 1]].filter(([a, b]) => a! >= 0 && b! < rows.length).map(([a, b]) => { const d: Vec2 = [middle[b!]![0] - middle[a!]![0], middle[b!]![1] - middle[a!]![1]]; return len * Math.hypot(...d) / Math.abs(v[0] * d[1] - v[1] * d[0]); }));
  });
  const corner = (i: number, j: number, s: 0 | 1): Vec3 => {
    const [xo, zo, xi, zi, half] = rows[j]!, outer = i === 0 || i === 3, y = (i === 0 || i === 1 ? -1 : 1) * (half + s * t), len = Math.hypot(xo - xi, zo - zi), push = s * t * wider[j]! / len, sign = outer ? 1 : -1, x = outer ? xo : xi, z = outer ? zo : zi;
    return [x + sign * push * (xo - xi), y, z + sign * push * (zo - zi)];
  };
  return lattice(4, rows.length - 1, corner, { wrap: true, open: openSide ? (i) => i === 0 : undefined, crease: 30 });
}

/** A flat arrow of thickness t in the plane of X and Z, its middle on the origin, pointing along `dir` (angle from +X towards +Z); `notch` is how deep its back is cut. */
export function arrow(k: Kit, width: number, length: number, notch: number, t: number, dir: number): Mesh {
  const flat = k.extrude([[length / 2, 0], [-length / 2, width / 2], [-length / 2 + notch * length, 0], [-length / 2, -width / 2]], t);
  return k.rotate(k.translate(k.rotate(flat, [1, 0, 0], TAU / 4), [0, t / 2, 0]), [0, 1, 0], -dir);
}
