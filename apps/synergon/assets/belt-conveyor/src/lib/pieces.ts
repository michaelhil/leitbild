// What the groups share: bars and wire panels, and the copies of a piece at the stored setting (simulations/layouts/belt-conveyor.ts says where they stand).
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh, Part } from "../../../../generator/kit.ts";
import { cross, len, norm, sub, type Mat4, type Vec3 } from "../../../../shared/math.ts";
import { standing } from "../../../../shared/copies.ts";
import { layout } from "../../../../simulations/layouts/belt-conveyor.ts";

export const sizes = (c: Ctx) => (key: string) => { try { return c.p(key); } catch { return c.arr(key); } };
/** The settings the model is stored with. */
export const stored = (c: Ctx) => ({ J_length: c.p("setting.length"), J_slope: c.p("setting.slope"), J_belt_width: c.p("setting.belt"), J_foot_height: c.p("setting.foot"), J_cover: 1, J_stone_load: 1 });
/** A part as its row of copies. `into`: from the model's frame into the part's own, where a joint gives it one. */
export function row(c: Ctx, parts: Part[], into?: Mat4): Part[] {
  const places = layout(stored(c), sizes(c))[c.id]; if (!places?.length) throw new Error(`${c.id}: the layout has no copy of it at the stored setting`);
  const one = new Map<string, Mesh[]>(); for (const { material, mesh } of parts) one.set(material, [...(one.get(material) ?? []), mesh]);   // one piece a material, before it is copied
  return [...one].map(([material, all]) => ({ material, mesh: c.kit.merge(all) })).map(({ material, mesh }) => { const made = standing(mesh, places) as Mesh; return { material, mesh: into ? c.kit.transform(made, into) : made }; });
}
/** A square bar from one place to another, `w` across and `h` high; `up`: which way its height goes. */
export function bar(k: Kit, a: Vec3, b: Vec3, w: number, h = w, up: Vec3 = [0, 0, 1]): Mesh {
  const d = norm(sub(b, a)), side = norm(cross(len(cross(up, d)) > .01 ? up : [1, 0, 0], d)), top = cross(d, side);
  return k.transform(k.box(w, h, len(sub(b, a))), [side[0], top[0], d[0], a[0], side[1], top[1], d[1], a[1], side[2], top[2], d[2], a[2], 0, 0, 0, 1]);
}
/** A leaning square leg, `w` thick, cut level at both ends. */
export function leaning(k: Kit, a: Vec3, b: Vec3, w: number): Mesh {
  const h = w / 2, ring = (p: Vec3): Vec3[] => [[p[0] - h, p[1] - h, p[2]], [p[0] + h, p[1] - h, p[2]], [p[0] + h, p[1] + h, p[2]], [p[0] - h, p[1] + h, p[2]]], sides = [0, 1, 2, 3].flatMap((i) => { const j = (i + 1) % 4; return [i, j, j + 4, i, j + 4, i + 4]; });
  return k.shade([...ring(a), ...ring(b)], [...sides, 0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7], { orient: true });
}
/** A round bar or roller from one place to another. */
export function rod(k: Kit, a: Vec3, b: Vec3, r: number, segments: number, bevel = 0): Mesh {
  const d = norm(sub(b, a)), side = norm(cross(Math.abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1], d)), top = cross(d, side);
  return k.transform(k.cylinder(r, len(sub(b, a)), { segments, bevel }), [side[0], top[0], d[0], a[0], side[1], top[1], d[1], a[1], side[2], top[2], d[2], a[2], 0, 0, 0, 1]);
}
/** A flat plate: its outline in x and z, `t` thick about y. */
export const plate = (k: Kit, outline: [number, number][], y: number, t: number): Mesh => k.transform(k.extrude(outline, t), [1, 0, 0, 0, 0, 0, -1, y + t / 2, 0, 1, 0, 0, 0, 0, 0, 1]);
/** A guard of flat wire in a frame, between a corner and the ends of its two sides. `mesh`: how far apart the wires stand. */
export function wires(k: Kit, at: Vec3, u: Vec3, v: Vec3, frame: number, wire: number, mesh: number): Mesh[] {
  const go = (a: number, b: number): Vec3 => [0, 1, 2].map((i) => at[i]! + u[i]! * a + v[i]! * b) as Vec3, up = norm(cross(u, v)), nu = Math.max(1, Math.round(len(u) / mesh)), nv = Math.max(1, Math.round(len(v) / mesh));
  return [bar(k, go(0, 0), go(1, 0), frame, frame, up), bar(k, go(0, 1), go(1, 1), frame, frame, up), bar(k, go(0, 0), go(0, 1), frame, frame, up), bar(k, go(1, 0), go(1, 1), frame, frame, up),
    ...Array.from({ length: nu - 1 }, (_, i) => bar(k, go((i + 1) / nu, 0), go((i + 1) / nu, 1), wire, wire, up)), ...Array.from({ length: nv - 1 }, (_, i) => bar(k, go(0, (i + 1) / nv), go(1, (i + 1) / nv), wire, wire, up))];
}
/** From the model's frame into one at a place on the stored belt, turned with its slope: s along it, n square to it. */
export function belt(c: Ctx, s: number, n: number): Mat4 {
  const C = Math.cos(c.p("setting.slope")), S = Math.sin(c.p("setting.slope")), x = C * s - S * n, z = c.p("setting.foot") + S * s + C * n;
  return [C, 0, S, -(C * x + S * z), 0, 1, 0, 0, -S, 0, C, S * x - C * z, 0, 0, 0, 1];
}
