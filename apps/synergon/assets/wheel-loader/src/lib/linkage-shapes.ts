// What the linkage is made of: outlines told by corners and arcs, plates with holes, pins, bars with rounded edges, cast bodies seen from the side.
import type { Ctx } from "../../../../generator/assemble.ts";
import { slab, solidOf, type Field } from "../../../../generator/field.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { pierced } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";

const DEG = Math.PI / 180;
/** An outline told by few numbers: [x, z] a point · [x, z, r] a corner rounded by r · [x, z, r, from, to] an arc about a middle, in degrees. Arcs get as many points as `links.smooth` asks. */
export function shape(c: Ctx, list: number[][], sag = c.p("links.smooth")): Vec2[] {
  const steps = (r: number, turn: number) => Math.max(1, Math.ceil(Math.abs(turn) / (2 * Math.acos(1 - sag / Math.max(r, 2 * sag)))));
  const flat = list.flatMap((e): number[][] => { if (e.length < 5) return [e]; const [x, z, r, a, b] = e as [number, number, number, number, number], n = steps(r, (b - a) * DEG); return Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * DEG; return [x + r * Math.cos(t), z + r * Math.sin(t)]; }); });
  return flat.flatMap((p, i): Vec2[] => {
    const [x, z, r] = p as [number, number, number?]; if (!r) return [[x, z]];
    const a = flat[(i + flat.length - 1) % flat.length]!, b = flat[(i + 1) % flat.length]!, la = Math.hypot(a[0]! - x, a[1]! - z), lb = Math.hypot(b[0]! - x, b[1]! - z), u = [(a[0]! - x) / la, (a[1]! - z) / la], v = [(b[0]! - x) / lb, (b[1]! - z) / lb];
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, u[0]! * v[0]! + u[1]! * v[1]!))); if (turn < sag) return [[x, z]];
    const back = Math.min(r * Math.tan(turn / 2), la * 0.49, lb * 0.49), R = back / Math.tan(turn / 2), far = R / Math.cos(turn / 2), m = [u[0]! + v[0]!, u[1]! + v[1]!], l = Math.hypot(m[0]!, m[1]!), o = [x + m[0]! / l * far, z + m[1]! / l * far], s = [x + u[0]! * back - o[0]!, z + u[1]! * back - o[1]!], e = [x + v[0]! * back - o[0]!, z + v[1]! * back - o[1]!], n = steps(R, turn);
    return Array.from({ length: n + 1 }, (_, j): Vec2 => { const p0 = Math.sin((1 - j / n) * turn) / Math.sin(turn), p1 = Math.sin(j / n * turn) / Math.sin(turn); return [o[0]! + s[0]! * p0 + e[0]! * p1, o[1]! + s[1]! * p0 + e[1]! * p1]; });
  });
}
export const circle = (at: Vec2, r: number, n: number): Vec2[] => Array.from({ length: n }, (_, i) => [at[0] + r * Math.cos(i / n * 2 * Math.PI), at[1] + r * Math.sin(i / n * 2 * Math.PI)]);
/** A plate seen from the side, with holes, from one distance aside to another; its rims broken by `bevel`, or without holes only the one at `to`, when it lies on something. */
export function panel(c: Ctx, side: Vec2[], holes: Vec2[][], from: number, to: number, bevel = 0, lies = false): Mesh {
  const k = c.kit, crease = c.p("links.crease") / DEG; return k.translate(k.rotate(holes.length ? pierced(k, side, holes, to - from, bevel, crease) : k.extrude(side, to - from, { bevelBottom: bevel, bevelTop: lies ? 0 : bevel, crease }), [1, 0, 0], Math.PI / 2), [0, to, 0]);
}
/** What is turned, lying across the machine: a line of [radius, aside] about a place seen from the side. */
export const turnedAcross = (c: Ctx, at: Vec2, line: Vec2[], segments: number): Mesh => { const k = c.kit; return k.translate(k.rotate(k.revolve(line.map(([r, y]): Vec2 => [r, -y]).reverse(), { segments }), [1, 0, 0], Math.PI / 2), [at[0], 0, at[1]]); };
/** What is turned, lying along x: a line of [x, radius]. */
export const turnedAlong = (c: Ctx, line: Vec2[], segments: number): Mesh => { const k = c.kit; return k.rotate(k.revolve(line.map(([x, r]): Vec2 => [r, x]), { segments }), [0, 1, 0], Math.PI / 2); };
/** A pin through two plates, standing out of both: from -half to half and a little more, its ends hollowed in the middle. */
export function headed(c: Ctx, at: Vec2, half: number, key: string, segments = c.p("links.sides")): Mesh {
  const [r, out, edge, dimple, deep] = c.arr(key) as [number, number, number, number, number], H = half + out, end: Vec2[] = [[0, H - deep], [dimple, H - deep], [dimple + deep, H], [r - edge, H], [r, H - edge]]; return turnedAcross(c, at, [...end.map(([q, y]): Vec2 => [q, -y]), ...end.slice().reverse()], segments);
}
/** The left half of such a pin: it comes out to its own side, where the whole one would meet the arm. */
export function halfHeaded(c: Ctx, at: Vec2, half: number, key: string, segments = c.p("links.sides")): Mesh {
  const [r, out, edge, dimple, deep] = c.arr(key) as [number, number, number, number, number], H = half + out, start = c.p("links.play") / 2; return turnedAcross(c, at, [[0, start], [r, start], [r, H - edge], [r - edge, H], [dimple + deep, H], [dimple, H - deep], [0, H - deep]], segments);
}
/** An eye across the machine: a ring with broken edges. */
export const ring = (c: Ctx, at: Vec2, r: number, bore: number, half: number, edge: number, segments: number): Mesh => turnedAcross(c, at, [[bore, -half], [r - edge, -half], [r, edge - half], [r, half - edge], [r - edge, half], [bore, half], [bore, -half]], segments);
/** A ring that lies on a plate: from one distance aside to another, its outer edge there broken. */
export const collar = (c: Ctx, at: Vec2, r: number, bore: number, from: number, to: number, edge: number, segments: number): Mesh => turnedAcross(c, at, [[bore, from], [r, from], [r, to - edge], ...(edge ? [[r - edge, to] as Vec2] : []), [bore, to], [bore, from]], segments);
/** A bar along x with rounded edges: at each place [x, half its height, half its width, radius of its edges]; hollow with a wall. */
export function roundedBar(c: Ctx, at: number[][], wall = 0): Mesh[] {
  const k = c.kit, n = c.p("links.edge_points"), loop = ([x, h, w, r]: number[], off = 0): Vec3[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sy, sz], q) => Array.from({ length: n }, (_, i): Vec3 => { const a = (q + i / (n - 1)) * Math.PI / 2, R = Math.max(r! - off, sag); return [x!, sy! * (w! - r!) + R * Math.cos(a), sz! * (h! - r!) + R * Math.sin(a)]; })), sag = c.p("links.smooth");
  const outer = k.loft(at.map((s) => loop(s))); if (!wall) return [outer];
  const inner = k.loft([[at[0]![0]! + wall, ...at[0]!.slice(1)], ...at.slice(1, -1), [at.at(-1)![0]! - wall, ...at.at(-1)!.slice(1)]].map((s) => loop(s, wall)));
  return [outer, { positions: inner.positions, normals: inner.normals.map((v) => -v), indices: inner.indices.map((_, i) => inner.indices[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) }];
}
/** Built along x, turned so that it points from the origin to a place seen from the side. */
export const toward = (c: Ctx, to: Vec2, ...m: Mesh[]): Mesh[] => m.map((x) => c.kit.rotate(x, [0, 1, 0], -Math.atan2(to[1], to[0])));
/** The field of a plate seen from the side. */
export const sideways = (o: Vec2[], from: number, to: number, r = 0): Field => slab(o.map(([x, z]): Vec2 => [z, x]), 1, from, to, r);
/** A casting found in a field round an outline seen from the side, as wide as `half` either way. */
export function casting(c: Ctx, f: Field, o: Vec2[], half: number, key: string): Mesh {
  const [cell, fine, room] = c.arr(key) as Vec3, x = o.map((p) => p[0]), z = o.map((p) => p[1]); return solidOf(c.kit, f, { min: [Math.min(...x) - room, -half - room, Math.min(...z) - room], max: [Math.max(...x) + room, half + room, Math.max(...z) + room], cell, fine });
}
