// The column: the short top piece under the head and four sections of pipe, each with its piece of the long shaft, the sleeve where that
// runs in rubber, the sleeve that grips it and the next on their cones, the bearing star in the pipe's upper joint and the studs of its
// lower joint; the top shaft up to the coupling, and the star under the head, a part of its own. Each section in its own frame, zero in the face of its lower flange (params/column.toml).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { around, hex, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { web } from "../../../generator/lattice.ts";
import { HAND, MID, SMALL, nut, stud } from "./pump.ts";

/** A flange welded to the pipe, its face at z = 0 and the pipe going up (`up` = 1) or down; with the recess the star's ring sits in. */
function flange(c: Ctx, up: number, recess: number): Mesh {
  const k = c.kit, e = c.p("fits.round"), [od, t, pitch, hole] = c.arr("column.flange") as number[], [po, wall] = c.arr("column.pipe") as Vec2, [rw] = c.arr("column.recess") as Vec2, [neck, long] = c.arr("column.neck") as Vec2;
  const R = od / 2, ri = po / 2 - wall, rs = rw / 2;
  const half: Vec2[] = [[ri, recess], [rs, recess], [rs, 0], [R - e, 0], [R, t / 2], [R - e, t], [po / 2 + neck, t], [po / 2, t + long], [ri, t + long]];
  const m = turned(k, half, MID, { holes: { count: c.p("column.stud_count"), pitch: pitch / 2, radius: hole / 2, sides: 8 } });
  return up > 0 ? m : k.rotate(m, [1, 0, 0], Math.PI);
}
/** The pipe with its two flanges, `L` long; the upper face's recess `top` deep. */
function pipe(c: Ctx, L: number, top: number): Mesh {
  const k = c.kit, [po, wall] = c.arr("column.pipe") as Vec2, [, t] = c.arr("column.flange") as number[], [, deep] = c.arr("column.recess") as Vec2, [, long] = c.arr("column.neck") as Vec2;
  const run = turned(k, [[po / 2 - wall, t + long], [po / 2, t + long], [po / 2, L - t - long], [po / 2 - wall, L - t - long]], MID);
  return k.merge(flange(c, 1, deep), run, k.translate(flange(c, -1, top), [0, 0, L]));
}
/** The studs of a joint at z = 0: screwed into the flange below, a nut (its washer in it) on the flange above. */
function studs(c: Ctx): Mesh {
  const k = c.kit, gap = c.p("fits.gap"), [d, flats, high, w, long] = c.arr("column.studs") as number[], [, t, pitch] = c.arr("column.flange") as number[], into = long - t - w - high - d / 4;
  const one = k.merge(stud(c, d / 2, -into, long - into), k.translate(nut(c, flats, high + w), [0, 0, t]));
  return around(k, k.translate(one, [pitch / 2, 0, 0]), c.p("column.stud_count"));
}
/** The bearing star with its rubber bush, the ring's middle at z = 0. */
function star(c: Ctx): Mesh[] {
  const k = c.kit, e = c.p("fits.edge"), [ro, rt, rin] = c.arr("star.ring") as number[], [at, ah] = c.arr("star.arms") as Vec2, [ho, hh] = c.arr("star.hub") as Vec2, [bi, bo, bl] = c.arr("star.bush") as number[], n = c.p("star.arm_count");
  const ring = ringOf(k, rin / 2, ro / 2, -rt / 2, rt / 2, HAND), hub = ringOf(k, bo / 2, ho / 2, -hh / 2, hh / 2, HAND);
  const arm = web([[ho / 2 - e, -ah / 2], [ho / 2 - e, ah / 2], [rin / 2 + e, rt / 2], [rin / 2 + e, -rt / 2]], at);
  return [k.merge(ring, hub, around(k, arm, n)), ringOf(k, bi / 2, bo / 2 - c.p("fits.gap") / 2, -bl / 2, bl / 2, HAND)];
}
/** A plain piece of shaft from 0 to L. */
const shaft = (c: Ctx, L: number) => { const r = c.p("shaft.diameter") / 2, e = c.p("fits.edge"); return turned(c.kit, [[0, 0], [r - e, 0], [r, e], [r, L - e], [r - e, L], [0, L]], MID); };
/** The sleeve that runs in a bush, its middle at z = 0. */
const sleeve = (c: Ctx) => { const [so, sl] = c.arr("shaft.sleeve") as Vec2; return ringOf(c.kit, c.p("shaft.diameter") / 2, so / 2, -sl / 2, sl / 2, SMALL); };
/** The sleeve that grips two shaft ends on their cones, its middle at z = 0, with a clamping ring at each end. */
const joint = (c: Ctx) => {
  const [jo, jl] = c.arr("shaft.joint") as Vec2, [rh, rp] = c.arr("shaft.joint_rings") as Vec2, e = c.p("fits.edge"), ri = c.p("shaft.diameter") / 2 + c.p("fits.gap") / 2, R = jo / 2, h = jl / 2;
  return turned(c.kit, rounded([[ri, -h], [R + rp, -h, e], [R + rp, -h + rh, e / 2], [R, -h + rh], [R, h - rh], [R + rp, h - rh, e / 2], [R + rp, h, e], [ri, h]]), SMALL);
};

const section: GroupModule["components"] = {};
for (const n of [1, 2, 3, 4]) {
  section[`C_column_${n}_pipe`] = (c) => c.kit.part("paint_column", pipe(c, c.p("column.length"), (c.arr("column.recess") as Vec2)[1]));
  section[`C_column_${n}_bearing_star`] = (c) => { const [cast, bush] = star(c); return [c.kit.part("cast_iron", cast!), c.kit.part("rubber_black", bush!)]; };
  section[`C_column_${n}_joint_bolts`] = (c) => c.kit.part("stud_steel", studs(c));
  section[`C_column_${n}_shaft`] = (c) => c.kit.part("machined_steel", shaft(c, c.p("column.length")));
  section[`C_column_${n}_shaft_sleeve`] = (c) => c.kit.part("stainless", sleeve(c));
  section[`C_column_${n}_shaft_joint`] = (c) => c.kit.part("machined_steel", joint(c));
}

export const components: GroupModule["components"] = {
  ...section,

  // the top piece: its upper face's recess is as deep as the star's ring, which sits in it whole under the head's foot
  C_top_column(c) {
    const k = c.kit, L = c.p("stack.top_piece"), [, rt] = c.arr("star.ring") as number[], [d, flats, high, long] = c.arr("top.screws") as number[], [, t, pitch] = c.arr("column.flange") as number[];
    const screw = k.merge(k.translate(k.rotate(hex(k, flats, high), [1, 0, 0], Math.PI), [0, 0, L - t]), stud(c, d / 2, L - t, L - t + long));
    return [k.part("paint_column", pipe(c, L, rt)), k.part("stud_steel", studs(c), around(k, k.translate(screw, [pitch / 2, 0, 0]), c.p("column.stud_count")))];
  },

  // the star in the top piece's upper flange: loose once the head is off
  C_top_star(c) { const [cast, bush] = star(c); return [c.kit.part("cast_iron", cast!), c.kit.part("rubber_black", bush!)]; },

  // the top shaft, from its sleeve on the first section's shaft up through the stuffing box and the bearing to the coupling
  C_top_shaft(c) {
    const k = c.kit, from = c.p("shaft.above") - c.p("stack.top_piece"), L = (c.arr("stack.coupling_pump") as Vec2)[1] - from;
    return [k.part("machined_steel", shaft(c, L), joint(c)), k.part("stainless", k.translate(sleeve(c), [0, 0, -from]))];
  },
};
