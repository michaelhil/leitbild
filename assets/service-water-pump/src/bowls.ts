// The bowl assembly: the suction casing, four bowls, the discharge casing, cast and drawn as fields so that their blades grow out of the
// walls; the four impellers on the pump shaft with their sleeves, bearings, bushes and wear rings; the bolts of the five joints and the
// strainer below. Heights above the lower edge of the suction casing (params/bowls.toml).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, TAU, around, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { lattice, polar } from "../../../generator/lattice.ts";
import { bladeRow } from "../../../generator/blades.ts";
import { type Field, behind, block, cut, join, ringed, rod, solidOf, spun, within } from "../../../generator/field.ts";
import { BIG, HAND, MID, nut, stud } from "./pump.ts";

/** Heights of the five joints, from the suction casing's top to the discharge casing's foot. */
const joints = (c: Ctx) => Array.from({ length: c.p("bowls.stages") + 1 }, (_, i) => c.p("bowls.suction") + i * c.p("bowls.stage"));
/** Lower ends of the hubs in the suction casing and in the discharge casing, which hold the bronze bushes. */
const hubFoot = (c: Ctx) => c.p("bowls.suction") * (c.arr("parts.hubs") as Vec2)[0];
const upperHub = (c: Ctx) => joints(c).at(-1)! + (c.p("bowls.length") - joints(c).at(-1)!) * (c.arr("parts.hubs") as Vec2)[1];
/** A line given as [radius, height] in parts of the given sizes. */
const line = (c: Ctx, key: string, R: number, H: number) => (c.arr(key) as Vec2[]).map(([r, z]): Vec2 => [r * R, z * H]);
const onCurve = (p: Vec2[]) => (t: number): Vec2 => { const s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [w.reduce((v, q, i) => v + q * p[i]![0], 0), w.reduce((v, q, i) => v + q * p[i]![1], 0)]; };
/** Fixed blades round the axis from z0 to z1 between two radii, each turned round by `turn` from its lower to its upper edge. */
const vanes = (n: number, t: number, z0: number, z1: number, r0: number, r1: number, turn: number): Field => (x, y, z) => {
  const r = Math.hypot(x, y), step = TAU / n, a = Math.atan2(y, x) - (turn * (z - z0)) / (z1 - z0), phi = a - Math.round(a / step) * step, slope = (r * turn) / (z1 - z0);
  return Math.max((Math.abs(r * Math.sin(phi)) - t / 2) / Math.sqrt(1 + slope * slope), z0 - z, z - z1, r0 - r, r - r1);
};
/** A seat or hole in a casting, `r` wide where it is true: the casting is drawn as a field, which may stand off its shape by fits.cast. */
const seat = (c: Ctx, r: number) => r + c.p("fits.cast");
/** Holes for the bolts of a joint through a flange from z0 to z1: cored as wide as the nut, which hides them (a field's small hole is not true). */
const boltHoles = (c: Ctx, z0: number, z1: number): Field => { const [, pitch] = c.arr("bowls.flange") as Vec2, flats = (c.arr("parts.bolts") as number[])[0]!; return ringed(rod([pitch, 0, z0], [pitch, 0, z1], flats / 2), c.p("bowls.bolt_count")); };
/** A casting from its section, a closed outline [radius, height] (and more of them), with blades and holes, as one skin from 0 to H;
 *  its two joint faces set back by half of fits.cast, so that the next casting and the nuts keep clear of it. */
const cast = (c: Ctx, outlines: Vec2[][], extra: Field[], holes: Field[], H: number) => {
  const k = c.kit, R = c.p("bowls.diameter") / 2, [, , , wall] = c.arr("bowls.shell") as number[], back = c.p("fits.cast") / 2;
  const f = within(0, cut(join(c.p("fits.gap") * 6, ...outlines.map(spun), ...extra), 0, ...holes), behind([0, 0, back], [0, 0, -1]), behind([0, 0, H - back], [0, 0, 1]));
  return solidOf(k, f, { min: [-R, -R, 0], max: [R, R, H], cell: Math.min(wall, c.p("bowls.vanes")) * .45, fine: c.p("fits.cast") / 2 });
};

const ROUND = 30;      // points round an impeller's shrouds
/** One impeller, its neck's lower edge at z = 0: two shrouds with the blades between them, the hub on the shaft. */
function impeller(c: Ctx): Mesh {
  const k = c.kit, s = new Skin(), e = c.p("fits.edge"), gap = c.p("fits.gap"), R = c.p("impeller.diameter") / 2, [neck, nh] = c.arr("impeller.neck") as Vec2, [hub, H] = c.arr("impeller.hub") as Vec2, [bt, st] = c.arr("impeller.blades") as Vec2;
  const low = line(c, "impeller.hub_line", R, H), high = line(c, "impeller.shroud_line", R, H), lo = onCurve(low), hi = onCurve(high), bore = (c.arr("parts.shaft") as Vec2)[0] / 2 + gap / 2, rh = hub / 2;
  const row = bladeRow(s, { count: c.p("impeller.blade_count"), low: lo, high: hi, angles: c.arr("impeller.angles") as [Vec2, Vec2], turn: -1, thickness: bt, along: 9, across: 2, between: 3, free: false });
  // under the hub's line: down the hub to its foot and in to the bore
  const zf = H - (c.arr("parts.sleeves") as Vec2)[1] * .84, face = s.lathe([[rh, low[0]![1] - e], [rh, zf + e], [rh - e, zf], [bore, zf]], ROUND);
  s.zip(row.low[0], face[0]);
  // behind it: the back of the hub's shroud, from the trailing edge in to the hub and up to its top
  const normal = (f: (t: number) => Vec2, t: number, sign: number): Vec2 => { const a = f(Math.max(0, t - .01)), b = f(Math.min(1, t + .01)), d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(sign * -(b[1] - a[1])) / d, (sign * (b[0] - a[0])) / d]; };
  const behind: Vec2[] = []; for (let t = 1; t > 0; t -= .25) { const p = lo(t), n = normal(lo, t, 1), q: Vec2 = [p[0] + n[0] * st, p[1] + n[1] * st]; if (q[0] < rh + e * 2) break; behind.push(q); }
  const zm = behind.at(-1)![1] + e;
  const back = s.lathe([...behind, [rh + e, zm], [rh, zm + e], [rh, H - e], [rh - e, H], [bore, H]], ROUND);
  s.zip(row.low[1], back[0]); s.strip(back[1], face[1]);
  // outside the shroud: round the rim at the trailing edge, down its back to the neck and round the neck's foot
  const outside: Vec2[] = []; for (let t = 1; t >= 0; t -= .25) { const p = hi(t), n = normal(hi, t, -1); outside.push([p[0] + n[0] * st, p[1] + n[1] * st]); }
  const r0 = hi(0)[0], rim = s.lathe([...outside.filter((p) => p[0] > neck / 2 + e), [neck / 2, nh], [neck / 2, e], [neck / 2 - e, 0], [r0 + e, 0], [r0, e], [r0, hi(0)[1] - e]], ROUND);
  s.zip(row.high![1], rim[0]); s.zip(row.high![0], rim[1]);
  return s.solid(k, 40);
}

export const components: GroupModule["components"] = {
  C_suction_casing(c) {
    const R = c.p("bowls.diameter") / 2, [neck, , nh, wall] = c.arr("bowls.shell") as number[], [ft] = c.arr("bowls.flange") as Vec2, H = c.p("bowls.suction"), [eyeIn, eyeH] = c.arr("bowls.eye") as Vec2;
    const [so, sw] = c.arr("strainer.pipe") as Vec2, [sf, sft] = c.arr("strainer.flange") as Vec2, [bo, bl] = c.arr("parts.bushes") as Vec2, [hr] = c.arr("bowls.hub") as Vec3, ri = so / 2 - sw, rt = c.p("parts.rib_thick"), [bd, bpitch] = c.arr("strainer.bolts") as Vec2;
    const body: Vec2[] = rounded([[ri, 0], [sf / 2, 0, wall / 4], [sf / 2, sft, wall / 4], [ri + wall, sft + wall, wall], [ri + wall, H - ft, wall], [R, H - ft, wall / 4], [R, H], [seat(c, eyeIn), H], [seat(c, eyeIn), H - seat(c, eyeH)], [eyeIn - wall / 2, H - eyeH - wall, wall], [ri, H * .45, wall * 3]]);
    const zh = hubFoot(c), hubS: Vec2[] = [[seat(c, bo / 2), zh], [hr, zh], [hr, zh + bl + wall], [seat(c, bo / 2), zh + bl + wall]], ribs = ringed(block([hr - wall / 2, -rt / 2, zh], [ri + wall / 2, rt / 2, zh + bl + wall], rt / 4), c.p("parts.rib_count"), TAU / 8);
    const studHoles = ringed(rod([bpitch, 0, -sft], [bpitch, 0, bd * 2], seat(c, (bd + c.p("fits.hole")) / 2)), c.p("strainer.bolt_count"));
    return c.kit.part("cast_bowl", cast(c, [body, hubS], [ribs], [boltHoles(c, H - ft * 2, H + ft), studHoles], H));
  },

  C_bowls_bowls(c) {
    const k = c.kit, R = c.p("bowls.diameter") / 2, [neck, belly, nh, wall] = c.arr("bowls.shell") as number[], [ft] = c.arr("bowls.flange") as Vec2, H = c.p("bowls.stage"), [eyeIn, eyeH] = c.arr("bowls.eye") as Vec2, vt = c.p("bowls.vanes"), cone = c.p("bowls.cone");
    const [hr, hi] = c.arr("bowls.hub") as Vec2, [inside, out1, out2] = c.arr("bowls.passage") as Vec3, lift = c.p("impeller.lift"), Himp = (c.arr("impeller.hub") as Vec2)[1], zx = Himp - lift + wall / 2;
    // the wall: two flanges, a neck above and below each for the nuts, the belly between; inside, round the impeller and up to the eye
    const shell: Vec2[] = rounded([[inside, 0], [R, 0, wall / 4], [R, ft, wall / 4], [neck, ft], [neck, ft + nh, wall], [belly, H / 2, H / 3], [neck, H - ft - nh, wall], [neck, H - ft], [R, H - ft, wall / 4], [R, H], [seat(c, eyeIn), H], [seat(c, eyeIn), H - seat(c, eyeH)], [out2, H * .78, wall * 2], [out1, zx + wall, wall * 3], [out1 - wall / 2, zx - wall * 2, wall * 3]]);
    // the hub that holds the rubber bearing, solid underneath, its wall going on from the impeller's hub where the water leaves it; and the
    // fixed blades between it and the wall, kept inside the wall
    const zb = zx + wall / 2, from = line(c, "impeller.hub_line", c.p("impeller.diameter") / 2, Himp).at(-1)![0];
    const hub: Vec2[] = rounded([[seat(c, hi), zb], [from, zb + wall / 2, wall / 2], [cone, H * .72, wall * 2], [hr, H - eyeH], [hr, H - lift], [seat(c, hi), H - lift]]);
    const room = spun([[0, zb], [out1 + wall / 2, zb], [out1 + wall / 2, zx + wall], [out2 + wall / 2, H * .78], [seat(c, eyeIn) + wall / 2, H - seat(c, eyeH)], [0, H - seat(c, eyeH)]]);
    const v = within(0, vanes(c.p("bowls.vane_count"), vt, zb + wall * 2, H - eyeH - wall, hr, out1, c.p("bowls.vane_turn")), room);
    const one = cast(c, [shell, hub], [v], [boltHoles(c, -ft, ft * 2), boltHoles(c, H - ft * 2, H + ft)], H);
    return k.part("cast_bowl", k.merge(joints(c).slice(0, -1).map((z) => k.translate(one, [0, 0, z]))));
  },

  C_discharge_casing(c) {
    const R = c.p("bowls.diameter") / 2, [neck, , nh, wall] = c.arr("bowls.shell") as number[], [ft] = c.arr("bowls.flange") as Vec2, z0 = joints(c).at(-1)!, H = c.p("bowls.length") - z0, [eyeIn] = c.arr("bowls.eye") as Vec2;
    const [cf, ct, cpitch, chole] = c.arr("column.flange") as number[], [po, pw] = c.arr("column.pipe") as Vec2, [rw, rd] = c.arr("column.recess") as Vec2, [bo, bl] = c.arr("parts.bushes") as Vec2, [hr] = c.arr("bowls.hub") as Vec2, rt = c.p("parts.rib_thick");
    const top = po / 2 - pw, body: Vec2[] = rounded([[eyeIn, 0], [R, 0, wall / 4], [R, ft, wall / 4], [eyeIn + wall * 2, ft, wall], [po / 2 + wall, H - ct - nh, H / 3], [po / 2 + wall, H - ct, wall / 2], [cf / 2, H - ct, wall / 4], [cf / 2, H], [rw / 2, H], [rw / 2, H - rd], [top, H - rd], [top, H - ct - nh, wall * 2], [eyeIn + wall / 2, ft * 2, wall * 2]]);
    const zh = upperHub(c) - z0, hub: Vec2[] = [[seat(c, bo / 2), zh], [hr, zh], [hr, zh + bl + wall], [seat(c, bo / 2), zh + bl + wall]], ribs = ringed(block([hr - wall / 2, -rt / 2, zh], [top + wall / 2, rt / 2, zh + bl + wall], rt / 4), c.p("parts.rib_count"), TAU / 8);
    const studHoles = ringed(rod([cpitch / 2, 0, H - ct * .7], [cpitch / 2, 0, H + ct], seat(c, chole / 2)), c.p("column.stud_count"));
    return c.kit.part("cast_bowl", c.kit.translate(cast(c, [body, hub], [ribs], [boltHoles(c, -ft, ft * 2), studHoles], H), [0, 0, z0]));
  },

  C_impellers(c) {
    const k = c.kit, one = impeller(c), lift = c.p("impeller.lift");
    return k.part("bronze", k.merge(joints(c).slice(0, -1).map((z) => k.translate(one, [0, 0, z - lift]))));
  },

  C_pump_shaft(c) {
    const e = c.p("fits.edge"), [d, above] = c.arr("parts.shaft") as Vec2, r = d / 2, top = c.p("bowls.length"), rs = c.p("shaft.diameter") / 2, z0 = hubFoot(c);
    return c.kit.part("machined_steel", turned(c.kit, [[0, z0], [r - e, z0], [r, z0 + e], [r, top + e * 4], [rs, top + e * 4 + (r - rs) * 2], [rs, top + above - e], [rs - e, top + above], [0, top + above]], MID));
  },

  C_stage_sleeves(c) {
    const k = c.kit, [d] = c.arr("parts.shaft") as Vec2, [so, sl] = c.arr("parts.sleeves") as Vec2, lift = c.p("impeller.lift"), e = c.p("fits.edge");
    return k.part("stainless", k.merge(joints(c).slice(1).map((z) => ringOf(k, d / 2, so / 2, z - lift - sl - e, z - lift - e, HAND))));
  },

  C_bowl_bearings(c) {
    const k = c.kit, [so, sl] = c.arr("parts.sleeves") as Vec2, [bo] = c.arr("parts.bearings") as Vec2, lift = c.p("impeller.lift"), e = c.p("fits.edge"), gap = c.p("fits.gap");
    return k.part("rubber_black", k.merge(joints(c).slice(1).map((z) => ringOf(k, so / 2 + gap / 2, bo / 2 - gap / 2, z - lift - sl - e, z - lift - e, HAND))));
  },

  C_end_bushes(c) {
    const k = c.kit, [d] = c.arr("parts.shaft") as Vec2, [bo, bl] = c.arr("parts.bushes") as Vec2, gap = c.p("fits.gap"), e = c.p("fits.edge"), wall = (c.arr("bowls.shell") as number[])[3]!;
    return k.part("bronze_bush", k.merge([hubFoot(c), upperHub(c)].map((z) => ringOf(k, d / 2 + gap / 2, bo / 2 - gap / 2, z + wall / 2, z + wall / 2 + bl, HAND))));
  },

  C_wear_rings(c) {
    const k = c.kit, [ri, ro, h] = c.arr("parts.wear_rings") as Vec3, gap = c.p("fits.gap");
    return k.part("bronze_bush", k.merge(joints(c).slice(0, -1).map((z) => ringOf(k, ri / 2, ro / 2 - gap / 2, z - h, z - gap / 2, HAND))));
  },

  C_casing_bolts(c) {
    const k = c.kit, gap = c.p("fits.gap"), [flats, hh, nh, d] = c.arr("parts.bolts") as number[], [ft, pitch] = c.arr("bowls.flange") as Vec2, n = c.p("bowls.bolt_count");
    const back = c.p("fits.cast") / 2, one = k.merge(k.translate(k.rotate(nut(c, flats, hh), [1, 0, 0], Math.PI), [0, 0, -ft - back]), stud(c, d / 2, -ft - back, ft + back + nh + d / 3), k.translate(nut(c, flats, nh), [0, 0, ft + back]));
    return k.part("stud_steel", k.merge(joints(c).map((z) => around(k, k.translate(one, [pitch, 0, z]), n))));
  },

  C_strainer(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), L = c.p("strainer.length"), [so, sw] = c.arr("strainer.pipe") as Vec2, [sf, sft, bt] = c.arr("strainer.flange") as Vec3, [w, h, keep] = c.arr("strainer.slots") as Vec3, [n, rows] = c.arr("strainer.slot_grid") as Vec2;
    const R = so / 2, z0 = -L + bt, z1 = -sft, cols = n * 2, pitch = (z1 - z0 - keep * 2) / rows, lines: number[] = [z0, z0 + keep];
    for (let i = 0; i < rows; i++) lines.push(z0 + keep + i * pitch + (pitch - h) / 2, z0 + keep + i * pitch + (pitch + h) / 2);
    lines.push(z1 - keep, z1);
    // slots of their own width, staggered from row to row, round them the plain pipe
    const step = TAU / cols, slot = w / R, angles = Array.from({ length: cols * 2 }, (_, i) => Math.floor(i / 2) * step + (i % 2 ? (step + slot) / 2 : (step - slot) / 2));
    const open = (i: number, j: number) => i % 2 === 0 && j % 2 === 0 && j >= 2 && j < lines.length - 2 && (i / 2 + (j - 2) / 2) % 2 === 0;
    const tube = lattice(angles.length, lines.length - 1, (i, j, side) => polar(side ? R : R - sw, angles[i]!, lines[j]!), { wrap: true, open });
    const flangeM = turned(k, [[R - sw, -sft], [sf / 2 - e, -sft], [sf / 2, -sft + e], [sf / 2, -e], [sf / 2 - e, 0], [R - sw, 0]], BIG, { holes: { count: c.p("strainer.bolt_count"), pitch: (c.arr("strainer.bolts") as Vec2)[1], radius: (c.arr("strainer.bolts") as Vec2)[0] / 2 + gap / 2, sides: 10 } });
    const bottom = turned(k, rounded([[0, -L], [R, -L, e * 2], [R, z0], [0, z0]]), BIG);
    const [bd, bpitch, bf, bh] = c.arr("strainer.bolts") as number[], fixing = k.merge(stud(c, bd / 2, -sft - bh - bd / 3, bd), k.translate(k.rotate(nut(c, bf, bh), [1, 0, 0], Math.PI), [0, 0, -sft])), studs = around(k, k.translate(fixing, [bpitch, 0, 0]), c.p("strainer.bolt_count"));
    return [k.part("stainless", tube, flangeM, bottom), k.part("stud_steel", studs)];
  },
};
