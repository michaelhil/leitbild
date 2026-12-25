// One lattice beam over the lanes, on two cross beams and four legs of the same lattice, and the units that lie on it: readers for the tags in the cars, cameras on thin tubes.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, blocks, post, spaced } from "./lib/plain.ts";

/** Which way a lattice runs: a place along it and two to its sides, as a point of the gantry. */
type Way = (along: number, a: number, b: number) => Vec3;
/** The middles of a square lattice's four corner tubes, in order round it. */
const around = (c: Ctx): Vec2[] => { const s = c.p("lattice.half") - c.p("lattice.chord"); return [[s, s], [-s, s], [-s, -s], [s, -s]]; };
/** A square lattice: four corner tubes, and on each side a thin bar that runs to and fro between two of them. `frames` closes its two ends with bars. */
const lattice = (c: Ctx, way: Way, from: number, to: number, frames: boolean): Mesh[] => {
  const k = c.kit, n = { segments: c.p("lattice.corners") }, m = { segments: c.p("lattice.thin_corners") }, r = c.p("lattice.chord"), thin = c.p("lattice.lacing"), corners = around(c), turns = spaced(from + thin, to - thin, Math.round((to - from) / c.p("lattice.pitch")) + 1);
  return corners.flatMap((p, i) => {
    const q = corners[(i + 1) % corners.length]!, across = (u: number) => k.tubePath([way(u, ...p), way(u, ...q)], thin, m);
    return [k.tubePath([way(from, ...p), way(to, ...p)], r, n), k.tubePath(turns.map((u, j) => way(u, ...((i + j) % 2 ? p : q))), thin, m), ...(frames ? [across(from + thin), across(to - thin)] : [])];
  });
};
const top = (c: Ctx) => (c.arr("beam.levels") as Vec2)[1];
/** The cross beams' underside: the black plates lie on them, and the beam on the plates. */
const under = (c: Ctx) => (c.arr("beam.seats") as number[][])[0]![4]! - 2 * c.p("lattice.half");

export const components: GroupModule["components"] = {
  C_beam(c) {
    const k = c.kit, end = c.p("beam.end"), z = top(c) - c.p("lattice.half"), [r, half] = c.arr("beam.joint") as Vec2, way: Way = (u, a, b) => [a, u, z + b], places = spaced(-end, end, c.p("beam.lengths") + 1).slice(1, -1);
    const sleeves = places.flatMap((y) => around(c).map(([a, b]) => k.tubePath([way(y - half, a, b), way(y + half, a, b)], r, { segments: c.p("lattice.corners") })));
    return [k.part("zinc_grey", ...lattice(c, way, -end, end, true), ...sleeves), k.part("roof_dark", ...blocks(c, "beam.seats").flatMap((m) => [m, k.mirrorY(m)]))];
  },
  C_supports(c) {
    const k = c.kit, y = c.p("legs.line"), [at, end] = c.arr("legs.along") as Vec2, half = c.p("lattice.half"), low = under(c), cap = c.p("legs.cap"), foot = (c.arr("feet.plate") as Vec2)[1];
    return k.part("zinc_grey", ...[-1, 1].flatMap((s) => [
      ...lattice(c, (u, a, b) => [u, s * y + a, low + half + b], -end, end, true),
      ...[-1, 1].flatMap((t) => [...lattice(c, (u, a, b) => [t * at + a, s * y + b, u], foot, low - cap, false), block(k, [t * at - half, t * at + half, s * y - half, s * y + half, low - cap, low])]),
    ]));
  },
  C_feet(c) {
    const k = c.kit, y = c.p("legs.line"), x = (c.arr("legs.along") as Vec2)[0], [w, t] = c.arr("feet.plate") as Vec2, [off, r, h] = c.arr("feet.bolts") as Vec3, n = c.p("feet.bolt_corners"), sides = [-1, 1];
    return k.part("zinc_grey", ...sides.flatMap((s) => sides.flatMap((e) => [block(k, [e * x - w / 2, e * x + w / 2, s * y - w / 2, s * y + w / 2, 0, t]), ...sides.flatMap((a) => sides.map((b) => post(k, [e * x + a * off, s * y + b * off], r, t, t + h, n)))])));
  },
  C_tag_readers(c) { const k = c.kit, [l, w, h] = c.arr("reader.box") as Vec3, z = top(c); return k.part("wall_grey", ...(c.arr("reader.at") as number[]).map((y) => block(k, [-l / 2, l / 2, y - w / 2, y + w / 2, z, z + h], c.p("reader.bevel")))); },
  // each camera stands on the end of its tube that the cars come to, a small unit on the other
  C_cameras(c) {
    const k = c.kit, [r, half] = c.arr("camera.arm") as Vec2, [l, w, h] = c.arr("camera.body") as Vec3, [hood, ht] = c.arr("camera.hood") as Vec2, [er, out, up] = c.arr("camera.eye") as Vec3, [rl, rw, rh] = c.arr("camera.rear") as Vec3, s = c.p("camera.stand"), n = c.p("lattice.corners"), bevel = c.p("reader.bevel"), z = top(c) + r, on = z + r, high = on + c.p("camera.over");
    const ys = c.arr("camera.at") as number[], set = (y: number, m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], c.p("camera.lean")), [-half, y, high]);
    const body = k.merge(k.box(l, w, h, { bevel }), k.translate(k.box(l + hood, w + 2 * ht, ht), [-hood / 2, 0, h])), eye = k.translate(k.rotate(k.cylinder(er, out, { segments: n }), [0, 1, 0], -Math.PI / 2), [-l / 2, 0, up]);
    return [
      k.part("wall_grey", ...ys.flatMap((y) => [set(y, body), block(k, [half - rl, half, y - rw / 2, y + rw / 2, on, on + rh], bevel)])),
      k.part("glass_black", ...ys.map((y) => set(y, eye))),
      k.part("zinc_grey", ...ys.flatMap((y) => [k.tubePath([[-half, y, z], [half, y, z]], r, { segments: n }), block(k, [-half, 2 * s - half, y - s, y + s, z, high + s])])),
    ];
  },
  C_cabinet(c) { const k = c.kit, [x, y, r, h] = c.arr("cabinet.pole") as number[]; return [k.part("wall_grey", ...blocks(c, "cabinet.body", c.p("reader.bevel"))), k.part("zinc_grey", ...blocks(c, "cabinet.base"), post(k, [x!, y!], r!, 0, h!, c.p("lattice.corners")))]; },
};
