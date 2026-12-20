// The valve up to its cover plate, drawn where each part stands when the valve is shut: the cast body (generator/field.ts) with its studs,
// pins and plugs, the nozzle and its seat, the two rings that make it pop, disc and holder, guide, spindle, cover plate; and the branch of the
// steam line it stands on. z is the spindle, x the outlet.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { hex, turned } from "../../../generator/skin.ts";
import { type Field, behind, block, both, cut, join, limb, ringed, rod, solidOf, spun, within } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, at, circle, lathe, nut, stud, thread } from "./lib/shapes.ts";

/** Where the cover plate stands: on its gasket, which lies on the belly. */
const coverFoot = (c: Ctx) => c.arr("body.belly")[3]! + c.p("look.proud") + c.p("cover.gasket");
const look = (c: Ctx) => { const [body, small, lever] = c.arr("look.cell") as Vec3, [e, s] = c.arr("look.edge") as Vec2; return { body, small, lever, fine: c.p("look.fine"), e, s, rim: c.p("look.rim") }; };
/** The threaded mouth of a hole that points to -x, its face at x = -face, machined round where a cast hole and its boss would show their
 *  facets: the thread's crests a little inside the hole, its mouth chamfered, and a spot face out to `spot`, a hair proud of the boss. */
const mouth = (c: Ctx, r: number, spot: number, face: number, z: number) => {
  const k = c.kit, { e, s } = look(c), deep = e * 4, crest = r - e, p = c.p("look.proud");
  const ring = lathe(k, [[crest, -deep], [r + e / 2, -deep], [r + e / 2, -e], [spot - s, -e], [spot, -e + s], [spot, p * 2 - s, s], [crest + e + s, p * 2], [crest, p * 2 - e - s]], BIG);
  return k.translate(k.rotate(ring, [0, 1, 0], -Math.PI / 2), [-face, 0, z]);
};
/** A ring with notches all round its outside, from its foot to its top, one of them at the back where its pin goes in: the rings that set how
 *  the valve pops and shuts. */
function notched(c: Ctx, ro: number, z0: number, z1: number, wide: number, deep: number, count: number, profile: Field) {
  const { small, fine, e } = look(c), notch = block([ro - deep, -wide / 2, z0 - wide], [ro + wide, wide / 2, z1 + wide], e / 2);
  return solidOf(c.kit, cut(profile, e / 2, ringed(notch, count)), { min: [-ro, -ro, z0], max: [ro, ro, z1], cell: small / 2, fine, crease: 40 });
}

export const components: GroupModule["components"] = {
  C_steam_line(c) {
    const k = c.kit, floor = -c.p("stack.platform"), [od, wall] = c.arr("line.pipe") as Vec2, [thick, hub, neck] = c.arr("line.flange") as Vec3, [gt, gd] = c.arr("line.gasket") as Vec2;
    const [fd, ft] = c.arr("body.inlet_flange") as Vec2, [bc, hole, sd] = c.arr("body.inlet_bolting") as Vec3, n = c.p("body.inlet_bolts"), [flats, nh, out] = c.arr("line.nut") as Vec3, { e, s, fine, rim } = look(c), ri = od / 2 - wall, [si, sw, sh] = c.arr("line.sleeve") as Vec3;
    const top = -gt, under = top - thick, flange = turned(k, [[ri, floor], [od / 2, floor], [od / 2, under - neck], [hub / 2, under - e * 4], [hub / 2 + e * 8, under], [fd / 2 - rim, under], [fd / 2, under + rim], [fd / 2, top - rim], [fd / 2 - rim, top], [ri, top]], n * 8, { holes: { count: n, pitch: bc / 2, radius: hole / 2, sides: SMALL } });
    const sleeve = lathe(k, [[si / 2, floor], [si / 2 + sw + e, floor], [si / 2 + sw + e, floor + e], [si / 2 + sw, floor + e], [si / 2 + sw, floor + sh, s], [si / 2, floor + sh, s]], BIG);
    // the line is insulated up to below its weld, so that the studs can be drawn: a sheet round it, held by bands
    const [lag, stop, band, sheet] = c.arr("line.lagging") as [number, number, number, number], zl = under - neck - stop, bands = c.p("line.bands"), b = lag / 2 + sheet;
    const around = Array.from({ length: bands }, (_, i) => floor + ((zl - floor - band) * (i + 1)) / bands).flatMap((z): [number, number, number?][] => [[lag / 2, z], [b, z, sheet / 2], [b, z + band, sheet / 2], ...(z + band < zl - e ? [[lag / 2, z + band] as [number, number]] : [])]);
    const lagging = lathe(k, [[od / 2 + e, floor], [lag / 2, floor], ...around, [od / 2 + e, zl]], BIG);
    const gasket = lathe(k, [[od / 2, top, s], [gd / 2, top, s], [gd / 2, 0, s], [od / 2, 0, s]], BIG), heads = circle(n, bc / 2, 0, Math.PI / n);
    const studs = at(k, stud(k, sd / 2, under - nh - out, ft + nh + out, rim), heads), nuts = at(k, nut(k, flats, nh, sd, fine), heads.map(([x, y]) => [x, y, under - nh] as Vec3));
    return [k.part("pipe_steel", k.rotate(flange, [0, 0, 1], Math.PI / n)), k.part("gasket", gasket), k.part("fastener", studs, nuts), k.part("lagging", lagging), k.part("platform_steel", sleeve)];
  },

  C_body(c) {
    const k = c.kit, { body: cell, fine, e, s, rim } = look(c), [fil] = c.arr("body.fillet") as Vec2, [fd, ft] = c.arr("body.inlet_flange") as Vec2, [bc, hole, sd] = c.arr("body.inlet_bolting") as Vec3, nIn = c.p("body.inlet_bolts");
    const [neck, b0] = c.arr("body.neck") as Vec2, [bo, bi, , b1, floor] = c.arr("body.belly") as number[] as [number, number, number, number, number], [ld, l0, l1] = c.arr("body.lip") as Vec3;
    const [eb, ew, ey0, et] = c.arr("body.ears") as number[] as [number, number, number, number], [h0, h1] = c.arr("body.ear_heights") as Vec2, rib = c.p("body.rib"), place = c.p("rods.place"), thin = c.arr("rods.rod")[0]!;
    const [ono, oni, ofx] = c.arr("body.outlet_neck") as Vec3, [ofd, oft] = c.arr("body.outlet_flange") as Vec2, [obc, ohole] = c.arr("body.outlet_bolting") as Vec2, nOut = c.p("body.outlet_bolts"), [oz, ox] = c.arr("stack.outlet") as Vec2;
    const [pd, pout, pz0, pz1] = c.arr("body.pins") as number[] as [number, number, number, number], boss = c.p("body.pin_boss"), [gd, gx, gyb, gyf] = c.arr("body.plugs") as number[] as [number, number, number, number], [dz, dd, dout] = c.arr("body.drain") as Vec3;
    const [studD, studC, studDeep, studOut] = c.arr("body.studs") as number[] as [number, number, number, number], nStud = c.p("body.stud_count"), [, ctop] = c.arr("cover.cover") as Vec2, cnh = c.arr("cover.nut")[1]!;
    const along = (a: number, b: number, z: number, r: number, edge = 0) => rod([a, 0, z], [b, 0, z], r, edge);
    // outside: flange, neck flaring into the belly, outlet, the lugs that hold the rods (a boss round each rod, an arm to the belly, a web
    // between the two arms behind the rod), the bosses of the ring pins, drain and plugs
    const p = c.p("look.proud"), ear = (z: number) => join(fil / 2, rod([0, place, z + p], [0, place, z + et - p], eb / 2, e * 3), block([-ew / 2, ey0, z + e * 2], [ew / 2, place, z + et - e * 2], e * 3));
    const web = block([-rib / 2, ey0, h0 + et / 2], [rib / 2, place - thin / 2 - e * 2, h1 + et / 2], e * 2);
    const ears = both(join(fil, ear(h0), ear(h1), web), 1), [hubL, hubOut, rfH, rfD] = c.arr("body.outlet_hub") as number[] as [number, number, number, number], [bowl, bowlAt] = c.arr("body.outlet_bowl") as Vec2;
    const belly = join(0, rod([0, 0, b0], [0, 0, b1], bo / 2, fil), rod([0, 0, b1 - fil * 2], [0, 0, b1], bo / 2, e));
    const outlet = join(fil, within(0, limb([bowlAt, 0, oz], [ofx - hubL, 0, oz], bowl / 2, ono / 2), behind([ofx - hubL, 0, 0], [1, 0, 0])), along(bowlAt, ofx + e, oz, ono / 2));
    const shell = join(fil * 3, join(fil * 3, rod([0, 0, ft / 2], [0, 0, b0 + fil], neck / 2), belly), outlet);
    const plugBosses = both(join(0, rod([-gx, 0, oz], [-gx, gyb, oz], gd / 2, e * 2), rod([gx, 0, oz], [gx, gyf, oz], gd / 2, e * 2)), 1);
    const bosses = join(0, along(-bi / 2, -pout, pz0, boss / 2, e * 2), along(-bi / 2, -pout, pz1, boss / 2, e * 2), along(-bi / 2, -dout, dz, dd / 2 + boss / 4, e * 2), plugBosses);
    const outside = join(fil, join(e * 2, rod([0, 0, 0], [0, 0, ft], fd / 2, rim), shell), ears, bosses);
    // inside: the chamber with the lip the guide hangs on, the bore the nozzle is screwed into, the outlet, the holes
    const chamber = spun([[0, b0 + floor], [bi / 2 - fil, b0 + floor], [bi / 2, b0 + floor + fil], [bi / 2, l0], [ld / 2, l0 + e], [ld / 2, l1], [bi / 2, l1], [bi / 2, b1 + fil], [0, b1 + fil]]);
    const holes = join(0, ringed(rod([bc / 2, 0, -ft], [bc / 2, 0, ft * 2], hole / 2), nIn, Math.PI / nIn),
      ringed(rod([studC / 2, 0, b1 - studDeep], [studC / 2, 0, b1 + fil], studD / 2), nStud, Math.PI / nStud), both(rod([0, place, h0 - et], [0, place, h1 + et * 2], thin / 2 + e / 4), 1),
      along(-pout - fil, -bi / 2 + fil, pz0, pd / 2), along(-pout - fil, -bi / 2 + fil, pz1, pd / 2), along(-dout - fil, -bi / 2 + fil, dz, dd / 2));
    const inside = join(fil * 2, chamber, rod([0, 0, -fil], [0, 0, b0 + floor + fil], c.p("body.inlet_bore") / 2), along(0, ox + fil, oz, oni / 2));
    const cast = solidOf(k, cut(outside, e * 2, inside, holes), { min: [-Math.max(pout, fd / 2) - e, -place - eb / 2 - e, 0], max: [ofx + e * 2, place + eb / 2 + e, Math.max(b1, oz + bowl / 2)], cell, fine, crease: 40 });
    // the outlet flange, turned, from its hub that grows out of the neck to its raised face; its bolt holes drilled through
    const flange = turned(k, [[oni / 2 + p, -hubL], [ono / 2 - p, -hubL], [ono / 2 + hubOut, -e * 2], [ono / 2 + hubOut + e * 2, 0], [ofd / 2 - rim, 0], [ofd / 2, rim], [ofd / 2, oft - rim], [ofd / 2 - rim, oft], [rfD / 2, oft], [oni / 2 + p, oft]], nOut * 8, { holes: { count: nOut, pitch: obc / 2, radius: ohole / 2, sides: SMALL } });
    const face = lathe(k, [[oni / 2 + p, oft - e], [rfD / 2, oft - e], [rfD / 2, oft + rfH, s], [oni / 2 + p, oft + rfH, s]], BIG);
    const outletFlange = k.translate(k.rotate(k.rotate(flange, [0, 0, 1], Math.PI / nOut), [0, 1, 0], Math.PI / 2), [ofx, 0, oz]), outletFace = k.translate(k.rotate(face, [0, 1, 0], Math.PI / 2), [ofx, 0, oz]);
    // what is screwed into it: studs of the cover plate, the ring pins with their seals, service plugs; the nuts on the inlet studs
    const coverStuds = at(k, stud(k, studD / 2, b1 - studDeep, ctop + cnh + studOut, e), circle(nStud, studC / 2, 0, Math.PI / nStud));
    const lro = c.arr("lower_ring.ring")[0]! / 2, lrd = c.arr("lower_ring.notches")[1]!, uro = c.arr("guide.upper_ring")[0]! / 2, urd = c.arr("guide.notches")[1]!;
    const pin = (z: number, tip: number) => k.translate(k.rotate(k.merge(stud(k, pd / 2, 0, pout - tip - fil, e / 2), stud(k, pd / 5, pout - tip - fil - e, pout - tip, e / 4), k.translate(hex(k, pd * 3 / 2, pd / 2), [0, 0, -pd / 2])), [0, 1, 0], Math.PI / 2), [-pout, 0, z]);
    const plug = (x: number, y: number) => k.translate(k.rotate(hex(k, gd * 2 / 3, gd / 4), [1, 0, 0], -Math.PI / 2), [x, y, oz]), plugs = k.merge(plug(-gx, gyb), plug(gx, gyf));
    const [sealD, sealT] = c.arr("release.seal") as Vec2, seal = (z: number) => k.translate(k.rotate(k.cylinder(sealD / 2, sealT, { segments: SMALL }), [1, 0, 0], Math.PI / 2), [-pout - pd / 4, sealT / 2, z - pd * 3 / 4 - sealD / 2]);
    const inletNuts = at(k, nut(k, ...(c.arr("line.nut").slice(0, 2) as Vec2), sd, fine), circle(nIn, bc / 2, ft, Math.PI / nIn));
    return [k.part("cast_paint", cast, outletFlange), k.part("machined", outletFace, mouth(c, dd / 2, dd / 2 + boss / 4 - e * 2, dout, dz)), k.part("fastener", coverStuds, pin(pz0, lro - lrd + p * 2), pin(pz1, uro - urd + p * 2), plugs, k.mirrorY(plugs), inletNuts), k.part("lead_seal", seal(pz0), seal(pz1))];
  },

  C_nozzle(c) {
    const k = c.kit, od = c.p("nozzle.outside") / 2, bore = c.p("nozzle.bore") / 2, [si, so, proud] = c.arr("nozzle.seat") as Vec3, [straight, cone] = c.arr("nozzle.throat") as Vec2, [inD, inZ] = c.arr("nozzle.inlet") as Vec2;
    const [sd, sh] = c.arr("nozzle.shoulder") as Vec2, belly = c.arr("body.belly") as number[], seat = c.arr("stack.outlet")[0]!, { e, s } = look(c), shoulder = belly[2]! + belly[4]!, rim = seat - proud;
    const body = lathe(k, [[inD / 2, 0, s], [od, 0, s], [od, shoulder, s], [sd / 2, shoulder, e], [sd / 2, shoulder + sh, e], [od, shoulder + sh, s], [od, rim - (od - so / 2)], [so / 2, rim], [si / 2, rim],
      [si / 2, seat - straight], [bore, seat - straight - cone], [bore, inZ]], BIG);
    const face = lathe(k, [[si / 2, rim], [so / 2, rim], [so / 2, seat, s / 2], [si / 2, seat, s / 2]], BIG);
    return [k.part("machined", body), k.part("lapped", face)];
  },

  C_lower_ring(c) {
    const [d, di, z0, z1] = c.arr("lower_ring.ring") as number[] as [number, number, number, number], [w, deep] = c.arr("lower_ring.notches") as Vec2, { e } = look(c), ro = d / 2, ri = di / 2 + c.p("look.proud");
    const profile = spun([[ri + e, z0], [ro - e, z0], [ro, z0 + e], [ro, z1 - e], [ro - e, z1], [ri + e * 4, z1], [ri, z1 - e * 4], [ri, z0 + e]]);
    return c.kit.part("ring_steel", notched(c, ro, z0, z1, w, deep, c.p("lower_ring.notch_count"), profile));
  },

  C_guide(c) {
    const k = c.kit, [go, gi, g0] = c.arr("guide.guide") as Vec3, [fd, ft] = c.arr("guide.flange") as Vec2, lip = c.arr("body.lip")[2]!, [uo, ui, u0, u1] = c.arr("guide.upper_ring") as number[] as [number, number, number, number];
    const [w, deep] = c.arr("guide.notches") as Vec2, { e, s } = look(c);
    const guide = lathe(k, [[gi / 2, g0, s], [go / 2, g0, s], [go / 2, lip, e], [fd / 2, lip, s], [fd / 2, lip + ft, s], [gi / 2, lip + ft, s]], BIG);
    const [li, lh] = c.arr("guide.ring_lip") as Vec2, ring = spun([[li / 2, u0 + e], [li / 2 + e, u0], [uo / 2 - e, u0], [uo / 2, u0 + e], [uo / 2, u1 - e], [uo / 2 - e, u1], [ui / 2, u1], [ui / 2, u0 + lh], [li / 2, u0 + lh - (li - ui) / 2]]);
    return [k.part("nickel_silver", guide), k.part("ring_steel", notched(c, uo / 2, u0, u1, w, deep, c.p("guide.notch_count"), ring))];
  },

  C_disc(c) {
    const k = c.kit, seat = c.arr("stack.outlet")[0]!, [d, top] = c.arr("disc.disc") as Vec2, [lip, gh, gd] = c.arr("disc.lip") as Vec3, [pd, pdeep] = c.arr("disc.pocket") as Vec2, [sd, sh] = c.arr("disc.step") as Vec2, [n0, n1, nd] = c.arr("disc.nose") as Vec3, { e, s } = look(c), r = d / 2;
    return k.part("nickel_alloy", lathe(k, [[0, seat - nd], [n1 / 2, seat - nd, e * 2], [n0 / 2, seat, e], [r - s, seat, 0], [r, seat + s], [r, seat + lip, 0], [r - gd, seat + lip, s], [r - gd, seat + lip + gh, s], [r, seat + lip + gh],
      [r, top - sh, s], [sd / 2, top - sh, s], [sd / 2, top, s], [pd / 2, top, s], [pd / 2, top - pdeep, s], [0, top - pdeep]], BIG));
  },

  C_disc_holder(c) {
    const [ho, w, h0, h1] = c.arr("holder.holder") as number[] as [number, number, number, number], [f0, f1, hole] = c.arr("holder.floor") as Vec3, { e, s } = look(c), ro = ho / 2, ri = ro - w;
    return c.kit.part("machined", lathe(c.kit, [[ri, h0, s], [ro, h0, s], [ro, h1, e], [ri, h1, s], [ri, f1, e], [hole / 2, f1, s], [hole / 2, f0, s], [ri, f0, e]], BIG));
  },

  C_spindle(c) {
    const k = c.kit, [thick, thin, z0, step, top] = c.arr("spindle.spindle") as number[] as [number, number, number, number, number], [cd, c0, c1] = c.arr("spindle.collar") as Vec3, [sd, sh] = c.arr("spindle.stop") as Vec2;
    const [od, o0, o1] = c.arr("spindle.overlap") as Vec3, [tl, pitch] = c.arr("spindle.thread") as Vec2, ceiling = coverFoot(c) + c.arr("cover.hollow")[1]!, s0 = ceiling - c.p("spindle.lift") - sh, cone = c.p("plates.cone"), { e, s, small, fine } = look(c);
    const R = thick / 2, r = thin / 2, ball = Array.from({ length: 9 }, (_, i): [number, number] => { const a = (i / 8) * Math.PI / 2; return [R * Math.sin(a), z0 + R - R * Math.cos(a)]; });
    const body = lathe(k, [...ball, [R, c0], [cd / 2, c0, s], [cd / 2, c1, s], [R, c1], [R, s0], [sd / 2, s0, s], [sd / 2, s0 + sh, s], [R, s0 + sh], [R, step, 0], [r, step + cone, 0], [r, top - tl], [0, top - tl]], HAND);
    const end = thread(k, r, pitch / 2, pitch, top - tl, top, HAND);
    const collar = cut(rod([0, 0, o0], [0, 0, o1], od / 2, s), s, rod([0, 0, o0 - e], [0, 0, o1 + e], R), ringed(block([od / 2 - pitch, -pitch / 2, o1 - pitch * 4], [od, pitch / 2, o1 + e], s), c.p("spindle.notch_count")));
    const overlap = solidOf(k, collar, { min: [-od / 2, -od / 2, o0], max: [od / 2, od / 2, o1], cell: small / 2, fine, crease: 40 });
    return [k.part("bright_rod", body, end), k.part("machined", overlap)];
  },

  C_cover_plate(c) {
    const k = c.kit, { small: cell, fine, e, s } = look(c), [fil] = c.arr("body.fillet") as Vec2, b1 = c.arr("body.belly")[3]!, [cd, ctop] = c.arr("cover.cover") as Vec2, [hd, hdeep] = c.arr("cover.hollow") as Vec2, hole = c.p("cover.hole");
    const [bd, bh] = c.arr("cover.boss") as Vec2, [vd, vb, vz, vx, vfrom] = c.arr("cover.vent") as number[] as [number, number, number, number, number], [studD, studC] = c.arr("body.studs") as number[] as [number, number], n = c.p("body.stud_count"), [nf, nh] = c.arr("cover.nut") as Vec2;
    const foot = coverFoot(c), gap = c.p("look.proud"), [bo, bi] = c.arr("body.belly") as Vec2;
    const plate = join(fil / 2, rod([0, 0, b1 + gap], [0, 0, ctop], cd / 2, e), rod([0, 0, ctop - e], [0, 0, ctop + bh], bd / 2, e * 2));
    const ventBar = rod([-cd / 4, 0, vz], [-vx, 0, vz], vd / 2, e * 2), vent = within(0, ventBar, behind([-vfrom, 0, 0], [1, 0, 0]));
    const f = cut(join(e, plate, vent), e, rod([0, 0, foot - e], [0, 0, foot + hdeep], hd / 2, e), rod([0, 0, b1], [0, 0, foot], bo / 2 - e + gap), rod([0, 0, foot - e], [0, 0, ctop + bh * 2], hole / 2), rod([-vx + vb / 2, 0, vz], [-vx - e, 0, vz], vb / 2), rod([-hd / 4, 0, vz], [-vx, 0, vz], vb / 4),
      ringed(rod([studC / 2, 0, b1 - e], [studC / 2, 0, ctop + e], studD / 2 + e / 2), n, Math.PI / n));
    const cast = solidOf(k, f, { min: [-vx - e, -cd / 2 - e, Math.min(b1, vz - vd / 2)], max: [cd / 2 + e, cd / 2 + e, ctop + bh], cell, fine, crease: 40 });
    const gasket = k.rotate(turned(k, [[bi / 2 + e, b1 + gap], [bo / 2 - e, b1 + gap], [bo / 2 - e, foot], [bi / 2 + e, foot]], n * 8, { holes: { count: n, pitch: studC / 2, radius: studD / 2 + e / 2, sides: SMALL } }), [0, 0, 1], Math.PI / n);
    return [k.part("cast_paint", cast), k.part("fastener", at(k, nut(k, nf, nh, studD + s, fine), circle(n, studC / 2, ctop, Math.PI / n))), k.part("gasket", gasket), k.part("machined", mouth(c, vb / 2, vd / 2 - e * 2, vx, vz))];
  },
};
