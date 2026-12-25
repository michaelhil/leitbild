// Shapes the groups of this heater share. Sizes come in as arguments, in metres; none is written here. The heater lies: what is turned about Z is laid down along X, so that a
// height along Z becomes a place along the heater, +X becomes down and +Y stays the back.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { pipe } from "../../../../generator/lattice.ts";
import { type Corner, type Loop, Skin, TAU, polar, rounded, turned } from "../../../../generator/skin.ts";

export const look = (c: Ctx) => { const [e, soft] = c.arr("look.edge") as Vec2, [big, hand, small] = c.arr("look.round") as Vec3; return { k: c.kit, e, soft, g: c.p("look.gap"), axis: c.p("body.axis"), big, hand, small }; };
/** Whether what lies inside is drawn too: not in the light version, which is closed and only seen from outside. */
export const whole = (c: Ctx) => c.p("look.inside") > 0;
/** Lays down what was made about Z, at the height of the heater's axis. */
export const lying = (c: Ctx, m: Mesh): Mesh => c.kit.translate(c.kit.rotate(m, [0, 1, 0], TAU / 4), [0, 0, c.p("body.axis")]);
/** A turned part about Z from [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg: number): Mesh => turned(k, rounded(profile), seg);
/** A plain ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e: number, seg: number): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** Hexagon heads on a circle about Z, standing on `z`. */
export const heads = (k: Kit, n: number, r: number, flats: number, high: number, z: number, start = 0): Mesh => k.merge(Array.from({ length: n }, (_, i) => k.translate(k.extrude(Array.from({ length: 6 }, (_, j) => polar(flats / Math.sqrt(3), j / 6 * TAU, 0).slice(0, 2) as Vec2), high), polar(r, start + i / n * TAU, z))));
/** Points of a round from one angle to another. */
export const arc = (r: number, a0: number, a1: number, n: number, x = 0): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [r * Math.cos(a), x + r * Math.sin(a)]; });
/** A full round piece from one point to another: the end of a pipe in the light version, closed. */
export const stub = (k: Kit, from: Vec3, to: Vec3, r: number, sides: number): Mesh => pipe([from, to], r, 0, sides);
/** An outline of [across, up] pushed along the heater, from one place to another. */
export const along = (k: Kit, outline: Vec2[], from: number, to: number, axis = 0): Mesh => k.translate(k.rotate(k.extrude(outline.map(([y, z]): Vec2 => [-z, y]), to - from), [0, 1, 0], TAU / 4), [from, 0, axis]);

/** A short pipe that leaves a round wall upwards or downwards: where along it, its bore and outside, the weld round its foot, how far from the axis it ends, half the length of
 *  wall that it is joined to. */
export interface Branch { at: number; bore: number; out: number; weld: number; end: number; half: number; up: boolean }
export const branch = (c: Ctx, key: string, up: boolean): Branch => { const [at, bore, out, weld, end, half] = c.arr(key) as number[]; return { at: at!, bore: bore!, out: out!, weld: weld!, end: end!, half: half!, up }; };
const SECTORS = 8;
/** One round wall about Z with such pipes in it, in one skin: `inner` and `outer` are lines of [radius, height] that begin and end together, upwards. A pipe stands where both are plain; two may stand at the same place, one up
 *  and one down. */
export function drum(k: Kit, inner: Vec2[], outer: Vec2[], seg: number, sides: number, branches: Branch[]): Mesh {
  const s = new Skin(), per = seg / SECTORS, sorted = [...branches].sort((a, b) => a.at - b.at); if (per % 2) throw new Error("drum: an even number of points for each eighth is needed");
  const turn = (q: number, [x, y, z]: Vec3): Vec3 => { const a = q / SECTORS * TAU; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]; }, sector = (b: Branch) => b.up ? SECTORS / 2 : 0;
  const round = (b: Branch, r: number, x: (y: number) => number) => s.loop(Array.from({ length: sides }, (_, i) => { const a = i / sides * TAU, y = r * Math.cos(a); return turn(sector(b), [x(y), y, b.at + r * Math.sin(a)]); }));
  const wall = (line: Vec2[], foot: (b: Branch) => number) => {
    const feet = new Map<Branch, Loop>(); let now: Loop | undefined, first: Loop | undefined; const wait = sorted.filter((b, i) => b.at !== sorted[i - 1]?.at);
    const join = (L: Loop) => { if (now) s.strip(now, L); first ??= L; now = L; };
    line.forEach(([r, z], i) => {
      if (r < 1e-9) { s.fan(now!, [0, 0, z]); now = undefined; return; }
      while (i && wait.length && wait[0]!.at < z) {
        const b = wait.shift()!, here = sorted.filter((x) => x.at === b.at), low = s.circle(r, b.at - b.half, seg), high = s.circle(r, b.at + b.half, seg), on = (y: number) => Math.sqrt(r * r - y * y); join(low);
        for (let q = 0; q < SECTORS; q++) {
          const take = (L: Loop) => Array.from({ length: per + 1 }, (_, n) => L[(q * per + n - per / 2 + seg) % seg]!), A = take(low), B = take(high);
          const mine = here.find((x) => sector(x) === q); if (!mine) { for (let n = 0; n < per; n++) s.quad(A[n]!, A[n + 1]!, B[n + 1]!, B[n]!); continue; }
          const a = q / SECTORS * TAU, f = foot(mine), L = round(mine, f, on), wide = round(mine, f + b.half / sides, on);   // one ring further out keeps the wall round
          s.strip(L, wide); s.zip(wide, [...A, ...B.reverse()], (p) => Math.atan2(p[2] - b.at, p[1] * Math.cos(a) - p[0] * Math.sin(a))); feet.set(mine, L);
        }
        now = high;
      }
      join(s.circle(r, z, seg));
    });
    return { feet, first: first!, last: now };
  };
  const o = wall(outer, (b) => b.out + b.weld), i = wall(inner, (b) => b.bore); s.strip(o.first, i.first); if (o.last && i.last) s.strip(o.last, i.last);
  for (const b of sorted) {
    const at = (r: number, x: number) => round(b, r, () => x), root = outer.reduce((m, [r]) => Math.max(m, r), 0) + b.weld;
    const L = [o.feet.get(b)!, at(b.out, root), at(b.out, b.end), at(b.bore, b.end), i.feet.get(b)!]; for (let n = 0; n + 1 < L.length; n++) s.strip(L[n]!, L[n + 1]!);
  }
  return s.solid(k);
}
