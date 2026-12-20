// How the heat exchanger is drawn: in the model's frame (metres, Z up, X out of the fixed cover's front face, Y towards the service water
// connections). Flat things are drawn in two of the three directions and stood up along the third; turned things along Z and laid down.
import type { GroupModule } from "../../../generator/assemble.ts";
import { kit, type Mesh } from "../../../generator/kit.ts";
import { deg, type Vec2, type Vec3 } from "../../../generator/math.ts";
import { pierced, rounded, type Corner } from "../../../generator/skin.ts";

export const k = kit;
/** An angle from a parameter (radians) as the kit's crease wants it, in degrees. */
export const degrees = (rad: number) => rad / deg(1);
export type C = Parameters<GroupModule["components"][string]>[0];
export type { Mesh, Vec2, Vec3, Corner };
export { pierced, rounded };
export const reader = (group: string) => (c: C) => ({ p: (key: string) => c.p(`${group}.${key}`), a: (key: string) => c.arr(`${group}.${key}`) as number[], l: (key: string) => c.arr(`${group}.${key}`) as number[][] });
export const SIDES = [-1, 1] as const;

const move = (m: Mesh, rows: number[]) => k.transform(m, [...rows, 0, 0, 0, 1]);
/** Drawn in [y, z] with its thickness along local z: stood up, its thickness along X from x0. Turned things along local z lie along X. */
export const alongX = (m: Mesh, [x, y, z]: Vec3 = [0, 0, 0]) => move(m, [0, 0, 1, x, 1, 0, 0, y, 0, 1, 0, z]);
/** Drawn in [z, x] with its thickness along local z: stood up across, its thickness along Y from y0. Turned things lie along Y. */
export const alongY = (m: Mesh, [x, y, z]: Vec3 = [0, 0, 0]) => move(m, [0, 1, 0, x, 0, 0, 1, y, 1, 0, 0, z]);
export const alongZ = (m: Mesh, at: Vec3 = [0, 0, 0]) => k.translate(m, at);

/** No size: about six thousandths of a millimetre, by which the corners of holes are moved, for the cutter leaves no triangles between holes in an exact row. */
const HAIR = Math.cbrt(Number.EPSILON), GRAIN = HAIR * HAIR;
/** A flat plate with holes, their corners moved by a hair; thickness along local z. */
export const plate = (outline: Vec2[], holes: Vec2[][], t: number, bevel = 0, crease?: number) =>
  pierced(k, outline, holes.map((o, i) => o.map(([x, y], j): Vec2 => [x + HAIR * Math.sin(7 * j + 3 * i), y + HAIR * Math.cos(5 * j + i)])), t, bevel, crease);
/** A polygon round a centre: `n` corners on a circle that touches its sides at `r` (so nothing round it reaches into the round hole of that
 *  radius), the first corner at angle `turn`. */
export const polygon = (cx: number, cy: number, r: number, n: number, turn = 0): Vec2[] =>
  Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * 2 * Math.PI, R = r / Math.cos(Math.PI / n); return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
export const rect = (x0: number, x1: number, y0: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** A box by its limits. */
export const block = (x: number[], y: number[], z: number[], bevel = 0) => k.translate(k.box(x[1]! - x[0]! , y[1]! - y[0]!, z[1]! - z[0]!, { bevel }), [(x[0]! + x[1]!) / 2, (y[0]! + y[1]!) / 2, z[0]!]);

/** A round rod along X from x0 to x1 with its end edges broken. */
export const rodX = (r: number, x0: number, x1: number, y: number, z: number, seg = 12, bevel = 0) => alongX(k.cylinder(r, x1 - x0, { segments: seg, bevel }), [x0, y, z]);
/** A turned profile [radius, along] laid along X, its "along" from x0. */
export const turnedX = (profile: Vec2[], seg: number, at: Vec3) => alongX(k.revolve(profile, { segments: seg }), at);
export const turnedY = (profile: Vec2[], seg: number, at: Vec3) => alongY(k.revolve(profile, { segments: seg }), at);
/** A hexagon nut or head of `flats` across, `h` thick, both faces chamfered, along local z from 0; its flats turned by `turn`. */
export function hex(flats: number, h: number, c: number, turn = 0): Mesh {
  const r = flats / Math.sqrt(3), at = (q: number, z: number): Vec3[] => Array.from({ length: 6 }, (_, i) => { const a = turn + (i / 6) * 2 * Math.PI; return [q * Math.cos(a), q * Math.sin(a), z]; });
  return k.loft([at(r - c, 0), at(r, c), at(r, h - c), at(r - c, h)]);
}
/** A washer or disc of radius r, h thick, its outer edge broken on one face, along local z from 0. */
export const disc = (r: number, h: number, c: number, seg = 16) => k.revolve([[0, 0], [r, 0], [r, h - c], [r - c, h], [0, h]], { segments: seg });

/** An open line of points moved sideways by d, to its left as it runs, its corners mitred. */
export function beside(p: Vec2[], d: number): Vec2[] {
  const unit = (a: Vec2, b: Vec2): Vec2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  return p.map((q, i): Vec2 => {
    const u = i ? unit(p[i - 1]!, q) : unit(q, p[i + 1]!), v = i + 1 < p.length ? unit(q, p[i + 1]!) : u, n: Vec2 = [-u[1] - v[1], u[0] + v[0]], l = d / (1 + u[0] * v[0] + u[1] * v[1]);
    return [q[0] + n[0] * l, q[1] + n[1] * l];
  });
}
/** The outline of a strip of thickness t along an open line of corners: bent sheet or bar, seen from its end. */
export function bent(line: Corner[], t: number): Vec2[] {
  const p = rounded(line, false, 0, 2 / 5);
  return [...beside(p, -t / 2), ...beside(p, t / 2).reverse()];
}

/** The pressed pattern of a plate: straight ridges, crests where the phase is whole and troughs half way, the middle of the sheet at
 *  x = amp × (1 - 4 |phase - nearest whole|). Each piece is a convex field in [y, z], counter-clockwise seen from +X, with its own phase
 *  φ = a·y + b·z + c. Pieces that meet must have the same phase along the line they share; their meeting is then seamless. The result is a
 *  closed sheet, t thick along X. */
export function pressed(pieces: { field: Vec2[]; phase: [number, number, number] }[], amp: number, t: number, crease = 75): Mesh {
  const pts: Vec3[] = [], tris: number[] = [], ids = new Map<string, number>(), edges = new Map<string, number[][]>();
  const key = (y: number, z: number) => Math.round(y / GRAIN) + "," + Math.round(z / GRAIN);
  const polys: { at: Vec2[]; x: number[] }[] = [];
  for (const { field, phase: [a, b, c] } of pieces) {
    const phi = (p: Vec2) => a * p[0] + b * p[1] + c, wave = (f: number) => amp * (1 - 4 * Math.abs(f - Math.round(f)));
    const clip = (poly: Vec2[], level: number, keep: number): Vec2[] => {
      const out: Vec2[] = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i]!, q = poly[(i + 1) % poly.length]!, fp = (phi(p) - level) * keep, fq = (phi(q) - level) * keep;
        if (fp >= 0) out.push(p);
        if ((fp >= 0) !== (fq >= 0)) { const s = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]); }
      }
      return out.filter((p, i) => { const q = out[(i + 1) % out.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > GRAIN; });
    };
    const fs = field.map(phi), lo = Math.floor(2 * Math.min(...fs)), hi = Math.ceil(2 * Math.max(...fs));
    for (let m = lo; m < hi; m++) {
      const poly = clip(clip(field, m / 2, 1), (m + 1) / 2, -1);
      if (poly.length >= 3) polys.push({ at: poly, x: poly.map((p) => wave(phi(p))) });
    }
  }
  const id = (p: Vec2, x: number, side: number) => { const q = key(p[0], p[1]) + "|" + side; let i = ids.get(q); if (i === undefined) { i = pts.length; ids.set(q, i); pts.push([x + (side * t) / 2, p[0], p[1]]); } return i; };
  for (const { at, x } of polys) {
    const f = at.map((p, i) => id(p, x[i]!, 1)), r = at.map((p, i) => id(p, x[i]!, -1));
    for (let i = 1; i + 1 < at.length; i++) { tris.push(f[0]!, f[i]!, f[i + 1]!); tris.push(r[0]!, r[i + 1]!, r[i]!); }
    at.forEach((p, i) => {
      const j = (i + 1) % at.length, q = at[j]!, kp = key(p[0], p[1]), kq = key(q[0], q[1]), e = kp < kq ? kp + ">" + kq : kq + ">" + kp;
      edges.set(e, [...edges.get(e) ?? [], [f[i]!, f[j]!, r[i]!, r[j]!]]);
    });
  }
  // the edges that only one strip has are the rim: a wall from the front to the back
  for (const list of edges.values()) if (list.length === 1) { const [pf, qf, pb, qb] = list[0]! as [number, number, number, number]; tris.push(pf, pb, qb, pf, qb, qf); }
  return k.shade(pts, tris, { crease, orient: true });
}
