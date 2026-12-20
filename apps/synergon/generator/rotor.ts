// Propellers and the motors that turn them, for everything that flies on rotors, from 0.1 to 1.4 m across: blades from stations, the clamp that holds them,
// the motor under it. Every size is an argument or a share of one, so nothing in here is right for one size only. The axis is z, the disc lies at z = 0, the
// air goes down: a rotor that hangs under its motor has the same blades, and its clamp and bell turned over.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { TAU, around, hex, mix, pierced, ringOf, rounded, turned } from "./skin.ts";

/** What a blade is at one distance from its own bolt: [distance, chord, thickness, how far the middle of the chord lies behind the line through the bolt]. */
export type Station = readonly [out: number, chord: number, thick: number, behind: number];
export interface Propeller {
  /** From the root (a little on the near side of the bolt) to the tip. */ stations: readonly Station[]; /** How steep each of them stands against the disc, rad. */ pitch: readonly number[];
  /** From the axis to each blade's bolt. */ bolt: number; /** How far each blade lies off its line at its bolt, rad: as many as there are blades. */ off: readonly number[];
  /** How far the tips hang down. */ hang: number; /** How long the end is that has another colour; 0: none. */ tip: number;
  /** 1: it turns to the left, seen from above. */ way: 1 | -1; /** Points along each side of a section. */ points: number;
  /** Into how many pieces each stretch between two stations is cut, so that its edges are curves; 1, or nothing: straight. */ soft?: number;
}
/** Half a section's thickness between the leading edge (0) and the trailing edge (1), as a share of the whole: the four-digit section of the textbooks, its last
 *  term a little smaller, so that the trailing edge keeps a tenth and can be moulded. The upper side takes more of it than the lower. */
const half = (u: number) => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u ** 2 + 0.2843 * u ** 3 - 0.0936 * u ** 4), OVER = 1.2, UNDER = 0.8;
/** Where the points of a section lie along the chord: close together at both edges. */
const along = (i: number, n: number) => (1 - Math.cos((Math.PI * i) / n)) / 2;
function section([out, chord, thick, behind, pitch]: readonly number[], low: number, way: number, n: number): Vec3[] {
  const c = Math.cos(pitch!), q = Math.sin(pitch!);
  const at = (u: number, side: number): Vec3 => { const e = chord! * (0.5 - u), h = side * half(u) * thick!; return [out!, way * (e * c - h * q - behind!), e * q + h * c - low]; };
  return [...Array.from({ length: n + 1 }, (_, i) => at(along(i, n), OVER)), ...Array.from({ length: n }, (_, i) => at(along(n - i, n), -UNDER))];
}
/** The rows from one distance to another, with one worked out at each end. */
function between(rows: readonly (readonly number[])[], from: number, to: number) {
  const at = (x: number) => { const i = Math.max(1, rows.findIndex((r) => r[0]! >= x - 1e-9)), a = rows[i - 1]!, b = rows[i]!, t = (x - a[0]!) / (b[0]! - a[0]!); return a.map((v, j) => mix(v, b[j]!, t)); };
  return [at(from), ...rows.filter((r) => r[0]! > from + 1e-9 && r[0]! < to - 1e-9), at(to)];
}
/** The same blade with `n` - 1 more sections between every two: a soft curve through all of them that never swings past one. */
export function softened(rows: readonly (readonly number[])[], n: number): number[][] {
  const slope = (i: number, j: number) => { const d = (a: number) => (rows[a + 1]![j]! - rows[a]![j]!) / (rows[a + 1]![0]! - rows[a]![0]!); if (i === 0) return d(0); if (i === rows.length - 1) return d(i - 1); const [p, q] = [d(i - 1), d(i)]; return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
  return rows.flatMap((a, i) => { const b = rows[i + 1]; if (!b) return [[...a]]; const w = b[0]! - a[0]!; return Array.from({ length: n }, (_, s) => { const t = s / n, u = 1 - t; return a.map((v, j) => j === 0 ? v + w * t : u * u * (1 + 2 * t) * v + t * t * (3 - 2 * t) * b[j]! + t * u * w * (u * slope(i, j) - t * slope(i + 1, j))); }); });
}
/** The blades, each a closed solid, and their coloured ends, each another. The first blade points along x. */
export function propeller(k: Kit, p: Propeller): { blades: Mesh[]; tips: Mesh[] } {
  if (p.pitch.length !== p.stations.length) throw new Error(`propeller: ${p.stations.length} stations and ${p.pitch.length} angles`);
  const rows = softened(p.stations.map((s, i) => [...s, p.pitch[i]!]), p.soft ?? 1), root = rows[0]![0]!, end = rows.at(-1)![0]!;
  const piece = (from: number, to: number) => k.loft(between(rows, from, to).map((r) => section(r, p.hang * (r[0]! / end) ** 2, p.way, p.points)), { crease: 60 });
  const place = (m: Mesh) => p.off.map((a, i) => k.rotate(k.translate(k.rotate(m, [0, 0, 1], a), [p.bolt, 0, 0]), [0, 0, 1], (i / p.off.length) * TAU));
  return { blades: place(piece(root, end - p.tip)), tips: p.tip > 0 ? place(piece(end - p.tip, end)) : [] };
}

/** What holds the blades: a plate over and one under their roots, a bolt through each, the nut in the middle, the shaft down to the motor. Heights count from the disc. */
export interface Clamp {
  blades: number; bolt: number; /** Half a plate's width: its ends are round about the bolts. */ half: number; plate: number;
  /** How far under and over the disc the plates begin. */ under: number; over: number; /** A bolt's head: width across flats, height. */ head: Vec2;
  /** [radius, where it ends, above the disc] and [radius, where it ends, below the disc]. */ nut: Vec2; shaft: Vec2; corners: number;
}
export function clamp(k: Kit, m: Clamp): Mesh[] {
  const two = m.blades === 2, wide = 2 * m.half, arm = k.obroundOutline(two ? 2 * m.bolt + wide : m.bolt + wide, wide, Math.ceil(m.corners / 4));
  const plate = (z: number) => { const one = k.translate(k.extrude(arm, m.plate, { bevel: m.plate / 4 }), [two ? 0 : m.bolt / 2, 0, z]); return two ? one : around(k, one, m.blades); };
  const [r, top] = m.nut, [s, low] = m.shaft, up = m.over + m.plate, down = m.under + m.plate;
  return [plate(-down), plate(m.over), k.translate(k.cylinder(m.half * 0.8, m.under + m.over, { segments: m.corners }), [0, 0, -m.under]),
    around(k, k.translate(hex(k, m.head[0], m.head[1]), [m.bolt, 0, up]), m.blades),
    turned(k, rounded([[0, up], [r, up], [r, top, r / 3], [0, top]], false, 0), m.corners), k.translate(k.cylinder(s, low - down, { segments: m.corners }), [0, 0, -low])];
}

/** A motor whose outside turns. It stands on z = 0: first the foot, then a gap, then the bell up to `high`, its rim rounded and a hollow round its middle. */
export interface Motor { radius: number; high: number; foot: Vec2; gap: number; corner: number; hollow: number; corners: number }
/** `foot` stays, with the dark core that is seen in the gap; `bell` turns. They only touch. */
export function motor(k: Kit, m: Motor): { foot: Mesh; bell: Mesh } {
  const [r, h] = m.foot, core = r * 0.8, from = h + m.gap, R = m.radius, up = m.high, low = up - m.hollow;
  return {
    foot: turned(k, [[0, 0], [r, 0], [r, h], [core, h], [core, from], [0, from]], m.corners),
    bell: turned(k, rounded([[0, from], [R, from, m.corner / 3], [R, up, m.corner], [R * 0.65, up], [R * 0.6, low], [R * 0.3, low], [R * 0.25, up], [0, up]], false, 0), m.corners),
  };
}

/** What is seen of a motor whose bell has spokes. Lengths from the axis out or from the motor's seat up, in metres. */
export interface Inside {
  /** The bell's wall; the magnets sit inside it. */ wall: number; spokes: number; /** The openings between the spokes [from, to, width of a spoke, thickness of the top, rounding]. */ window: readonly number[];
  /** [radius of the bell's middle, radius of the shaft under it, its length]. */ hub: readonly number[]; /** The bright band on the rim's slope [from, to, as shares of it; how far it stands out]. */ edge: readonly number[];
  /** What stands still: [radius of its plate, thickness, radius of its core, height]. */ stator: readonly number[]; /** The ring of its teeth [from, to, above the seat, height]. */ teeth: readonly number[];
  coils: number; /** One winding [from, to, width, above the seat, height]. */ coil: readonly number[];
}
/** The same from the rows of an asset's [motor]. */
export const insideOf = (c: { p(key: string): number; arr(key: string): unknown }): Inside => { const list = (key: string) => c.arr("motor." + key) as number[]; return { wall: c.p("motor.wall"), spokes: c.p("motor.spokes"), window: list("window"), hub: list("hub"), edge: list("edge"), stator: list("stator"), teeth: list("teeth"), coils: c.p("motor.coils"), coil: list("coil") }; };
/** A motor as above, its bell with spokes, so that the windings are seen. `still` and `copper` stay, `bell` and its bright `edge` turn. */
export function spoked(k: Kit, m: Motor, s: Inside): { still: Mesh[]; copper: Mesh; bell: Mesh[]; edge: Mesh } {
  const segments = m.corners, inside = m.radius - s.wall, from = m.foot[1] + m.gap, top = m.high - m.hollow, up = (mesh: Mesh, z: number) => k.translate(mesh, [0, 0, z]), round = (r: number, h: number, n = segments) => k.cylinder(r, h, { segments: n });
  const [pr, ph, cr, ch] = s.stator as [number, number, number, number], [t0, t1, tz, th] = s.teeth as [number, number, number, number], [c0, c1, cw, cz, high] = s.coil as [number, number, number, number, number];
  const [r1, r2, wide, thick, soft] = s.window as [number, number, number, number, number], half = (r: number) => Math.PI / s.spokes - Math.asin(wide / 2 / r);
  const arc = (r: number, way: number, steps: number) => Array.from({ length: steps + 1 }, (_, i): [number, number, number?] => { const a = way * half(r) * ((2 * i) / steps - 1), p: Vec2 = [r * Math.cos(a), r * Math.sin(a)]; return i % steps ? p : [...p, soft]; });
  const hole = rounded([...arc(r2, 1, 6), ...arc(r1, -1, 3)]), holes = Array.from({ length: s.spokes }, (_, i) => { const a = (TAU * (i + 0.5)) / s.spokes; return hole.map(([x, y]): Vec2 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]); });
  // the rim's rounding is one slope from the top to the side; the bright band lies along it
  const [hub, shaft, long] = s.hub as Vec3, [e0, e1, out] = s.edge as Vec3, on = (t: number, off: number): Vec2 => [m.radius - m.corner * (1 - t) + off, m.high - m.corner * t + off];
  return {
    still: [motor(k, m).foot, up(round(pr, ph), from), up(round(cr, ch), from + ph), up(ringOf(k, t0, t1, 0, th, segments), tz)],
    copper: up(around(k, k.translate(k.box(c1 - c0, cw, high, { bevel: cw / 4 }), [(c0 + c1) / 2, 0, 0]), s.coils), cz),
    bell: [turned(k, rounded([[inside, from], [m.radius, from, m.corner / 3], [m.radius, m.high, m.corner], [inside, m.high]]), segments), up(pierced(k, k.circleOutline(inside, segments), holes, thick), top - thick), up(round(hub, m.hollow, segments / 2), top), up(round(shaft, long, segments / 2), top - thick - long)],
    edge: turned(k, [on(e0, 0), on(e1, 0), on(e1, out), on(e0, out)], segments),
  };
}
