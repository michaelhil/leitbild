// The pump above the floor: the floor plate, the discharge head with the bend inside it, the stuffing box, the thrust bearing with the
// nut that sets how high the impellers hang, the pump's half of the coupling and the two guards. Sizes from params/pump.toml; each part in
// the frame of its own node (spec/rig.toml).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, around, bends, cellPlate, hex, pierced, pipe, polar, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { lug, web } from "../../../generator/lattice.ts";
import { drum } from "../../../generator/drum.ts";
import { type Field, behind, cut, join, ringed, rod, slab, solidOf, torus, within } from "../../../generator/field.ts";

export const BIG = 96, MID = 64, HAND = 32, SMALL = 20, TINY = 12;      // points round a ring: the head and flanges (a multiple of twice 8, 12 and 16 holes), turned parts, small ones, shanks, the many bolts
const span = (c: Ctx, key: string) => c.arr(`stack.${key}`) as Vec2;
const moved = (o: Vec2[], [x, y]: Vec2): Vec2[] => o.map((p) => [p[0] + x, p[1] + y]);
/** A stud or a shank: a plain bar of eight sides from z0 to z1. */
export const stud = (c: Ctx, r: number, z0: number, z1: number) => c.kit.translate(c.kit.cylinder(r, z1 - z0, { segments: 8 }), [0, 0, z0]);
/** A plain round bar from z0 to z1, its upper end chamfered. */
export const bar = (c: Ctx, r: number, z0: number, z1: number, seg = SMALL) => { const e = Math.min(c.p("fits.edge"), r / 3); return turned(c.kit, [[0, z0], [r - e, z0], [r, z0 + e], [r, z1 - e], [r - e, z1], [0, z1]], seg); };
/** A hexagon nut or bolt head standing on z = 0, as it is seen: solid. */
export const nut = (c: Ctx, flats: number, high: number) => hex(c.kit, flats, high);
/** A nut on a stud of another part, standing on z = 0: with its bore, so that the two stay apart. */
export const nutOn = (c: Ctx, flats: number, high: number, stud: number) => { const k = c.kit; return pierced(k, k.circleOutline(flats / Math.sqrt(3), 6), [k.circleOutline(stud + c.p("fits.gap") / 2, TINY)], high, Math.min(c.p("fits.edge"), high / 5), 40); };
/** A ring of balls about the axis, at the radius `r` and the height `z`, as many as fit with an edge between two. */
export const balls = (c: Ctx, r: number, b: number, z: number) => around(c.kit, c.kit.translate(c.kit.sphere(b, { segments: 8 }), [r, 0, z]), Math.floor((Math.PI * r) / (b + c.p("fits.edge"))));
/** A flat washer standing on z = 0. */
export const washer = (c: Ctx, bore: number, out: number, t: number) => ringOf(c.kit, bore, out, 0, t, TINY);

export const components: GroupModule["components"] = {
  C_sole_plate(c) {
    const k = c.kit, [size, t] = c.arr("plate.size") as Vec2, hole = c.p("plate.hole") / 2, [square] = c.arr("plate.anchors") as Vec2, e = c.p("fits.edge"), rnd = c.p("fits.round"), gap = c.p("fits.gap");
    const [d, , , , long] = c.arr("head.holddown") as number[], at = ([sx, sy]: Vec2): Vec2 => [(sx * square) / 2, (sy * square) / 2], corners: Vec2[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const plate = pierced(k, k.roundedRectOutline(size, size, e * 8), [k.circleOutline(hole, BIG), ...corners.map((q) => moved(k.circleOutline(d / 2 + gap / 2, HAND / 2), at(q)))], t, rnd);
    // the four studs that hold the head down, screwed through it
    const studs = k.merge(corners.map((q) => k.translate(bar(c, d / 2, 0, long, TINY), [...at(q), -t] as Vec3)));
    return [k.part("paint_base", k.translate(plate, [0, 0, -t])), k.part("stud_steel", studs)];
  },

  C_discharge_head(c) {
    const k = c.kit, e = c.p("fits.edge"), rnd = c.p("fits.round"), gap = c.p("fits.gap"), H = c.p("head.height"), [fs, ft] = c.arr("head.foot") as Vec2, [D, wall] = c.arr("head.drum") as Vec2, Ro = D / 2, Ri = Ro - wall;
    const [tf, tt, tin, , rd] = c.arr("head.top_flange") as number[], [pc, mh] = c.arr("head.motor_bolts") as Vec2, nb = c.p("head.motor_bolt_count"), [md, mlong] = c.arr("head.motor_studs") as Vec2;
    const [, zo, face, od, tw] = c.arr("head.outlet") as number[], ro = od / 2, ri = ro - tw, [ofd, oft, opc, oh] = c.arr("head.outlet_flange") as number[], noh = c.p("head.outlet_holes");
    const [fillet, hubOut, hubLong, bead, bendR] = c.arr("head.bend") as number[], [seatHole, boss] = c.arr("head.seat") as Vec2, [zp, zpt] = span(c, "plate"), seatT = zpt - zp, zb = span(c, "box")[0];
    const [square, anchor] = c.arr("plate.anchors") as Vec2, screw = c.arr("top.screws") as number[], pitch = (c.arr("column.flange") as number[])[2]! / 2, nScrews = c.p("column.stud_count");

    // the foot: a square plate with the bore of the bend, the four holes of the bolts that hold it down and the sixteen tapped holes of the screws from below
    const corners: Vec2[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]], tapped = Array.from({ length: nScrews }, (_, i): Vec2 => [pitch * Math.cos((i / nScrews) * TAU), pitch * Math.sin((i / nScrews) * TAU)]);
    const foot = pierced(k, k.roundedRectOutline(fs, fs, e * 8), [k.circleOutline(ri, BIG), ...corners.map(([sx, sy]) => moved(k.circleOutline(anchor / 2, HAND / 2), [(sx * square) / 2, (sy * square) / 2])), ...tapped.map((p) => moved(k.circleOutline(screw[0]! / 2 / Math.cos(Math.PI / 10) + gap / 2, 10), p))], ft, rnd);

    // below the bearing plate: the drum, and inside it the elbow from the column up and out to the outlet, welded through the drum: one field
    const [sockR, zw] = [(c.arr("head.wetting") as number[])[2]! / 2 + wall / 2, (c.arr("head.wetting") as number[])[1]!];
    const [dd, dz, dout, dend, dr] = c.arr("head.drain") as number[], dR = dd / 2 + gap / 2, zc = zo - bendR;
    const shell = cut(rod([0, 0, ft], [0, 0, zp], Ro), 0, rod([0, 0, 0], [0, 0, H], Ri));
    // the elbow: a quarter ring from the riser, where it stops at zc, to the outlet; the straight pipes reach a wall into it
    const elbow = (r: number) => join(0, rod([0, 0, ft - wall], [0, 0, zc + wall], r), within(0, torus([bendR, 0, zc], 1, bendR, r), behind([bendR, 0, 0], [1, 0, 0]), behind([0, 0, zc], [0, 0, -1])), rod([bendR - wall, 0, zo], [face + ofd, 0, zo], r));
    const outside = cut(elbow(ro), 0, behind([face - oft, 0, 0], [-1, 0, 0]));
    const neck = rod([face - oft - hubLong, 0, zo], [face - oft, 0, zo], ro + hubOut / 2);
    const seat = rod([0, 0, zo], [0, 0, zb], boss / 2), socket = rod([-Ro - sockR, 0, zw], [-ri, 0, zw], sockR), leakSocket = rod([0, Ri - wall, dz], [0, Ro + wall, dz], dR + wall / 2);
    const beads = join(0, torus([0, 0, ft], 2, Ro, bead), torus([0, 0, ft], 2, ro, bead));
    // four gussets from the drum down to the foot, between outlet, windows and the wetting pipe
    const [gt, gh, gr] = c.arr("head.gussets") as Vec3, gusset = ringed(slab([[ft - wall, Ri], [ft - wall, Ro + gr], [ft + gt, Ro + gr], [ft + gh, Ro], [ft + gh, Ri]], 1, -gt / 2, gt / 2), 4, Math.PI / 4);
    const holes = [rod([0, 0, zo], [0, 0, H], (c.arr("box.bore") as Vec2)[0] / 2), rod([-Ro - ofd, 0, zw], [-ri + wall, 0, zw], sockR - wall / 2), rod([0, Ri - wall * 2, dz], [0, Ro + ofd, dz], dR)];
    const f = within(0, cut(join(fillet / 3, shell, outside, neck, seat, socket, leakSocket, beads, gusset), 0, elbow(ri), ...holes), behind([0, 0, ft], [0, 0, -1]), behind([0, 0, zp], [0, 0, 1]));
    const lower = solidOf(k, f, { min: [-Ro - sockR * 2, -Ro - bead, ft], max: [face, Ro + wall * 2, zp], cell: wall * .46, fine: c.p("fits.cast") + gap / 2 });

    // above it: the drum with its two windows, the plate the bearing stands on and the top flange, as the welded stand of the coolant pump, upside down
    const [ww, wh, wl, wc] = c.arr("head.windows") as number[], [rw, rout, rin] = c.arr("head.window_rim") as Vec3, weld = c.p("head.weld"), top = H - rd;
    const body = drum(k, { shell: [Ro, Ri], foot: [Ro + e * 2, seatHole / 2], top: [tf / 2, tin / 2], heights: [seatT, H - tt - zp, top - zp], openings: { count: 2, width: ww, low: wl - zp, high: wl + wh - zp, corner: wc }, rim: { width: rw, out: Ro + rout, into: Ri - rin }, weld, edge: e, holes: { count: c.p("bearing.bolt_count"), pitch: (c.arr("bearing.bolts") as Vec2)[1] / 2, radius: (c.arr("bearing.bolts") as Vec2)[0] / 2 + gap / 2, sides: 10 }, seg: BIG, between: BIG / 6 });
    const upper = k.translate(k.rotate(body, [0, 0, 1], Math.PI / 2), [0, 0, zp]);
    // the outlet's flange, welded on the neck: turned, its bolt holes either side of the upright
    const flange = aim(k, k.rotate(turned(k, [[ri, 0], [ofd / 2 - rnd, 0], [ofd / 2, rnd], [ofd / 2, oft - rnd], [ofd / 2 - rnd, oft], [ri, oft]], MID, { holes: { count: noh, pitch: opc / 2, radius: oh / 2, sides: 10 } }), [0, 0, 1], Math.PI / noh), [face - oft, 0, zo], [1, 0, 0]);
    const rr = (c.arr("motor.rim") as Vec2)[0] / 2 + gap, ring = turned(k, [[rr, top], [tf / 2 - rnd, top], [tf / 2, top + rnd], [tf / 2, H - rnd], [tf / 2 - rnd, H], [rr, H]], MID, { holes: { count: nb, pitch: pc / 2, radius: mh / 2, sides: 10 } });
    // the stool on the plate that lifts the thrust bearing clear of the gland: a drum as the head's, upside down, the bearing's bolts in its top ring
    const [so, sw, sr, sh, sow, shole] = c.arr("head.stool") as number[], [sl, su, sc] = c.arr("head.stool_openings") as Vec3, zs = span(c, "plate")[1];
    const stoolBody = drum(k, { shell: [so / 2, so / 2 - sw], foot: [so / 2 + e * 2, shole / 2], top: [so / 2 + e * 2, shole / 2], heights: [sr, sh - sr, sh], openings: { count: 2, width: sow, low: sl, high: su, corner: sc }, rim: { width: e * 2, out: so / 2 + e, into: so / 2 - sw - e }, weld, edge: e, holes: { count: c.p("bearing.bolt_count"), pitch: (c.arr("bearing.bolts") as Vec2)[1] / 2, radius: (c.arr("bearing.bolts") as Vec2)[0] / 2 + gap / 2, sides: 10 }, seg: HAND, between: HAND / 8 });
    const stool = k.translate(k.rotate(k.rotate(stoolBody, [1, 0, 0], Math.PI), [0, 0, 1], Math.PI / 2), [0, 0, zs + sh]);
    // the stool's bolts, through its lower ring and the plate, under the thrust bearing's own
    const [bdia, bcircle, bflats, bhead] = c.arr("bearing.bolts") as number[], stoolBolts = around(k, k.translate(k.merge(stud(c, bdia / 2 - gap / 2, zp, zs + sr), k.translate(hex(k, bflats, bhead), [0, 0, zs + sr])), [bcircle / 2, 0, 0]), c.p("bearing.bolt_count"));

    // ribs under the top flange, lifting lugs at the outlet's side and behind
    const [rt, rh, reach] = c.arr("head.ribs") as Vec3, ra = c.p("head.rib_angle"), zr = H - tt, rib = web([[Ro - weld, zr - rh], [Ro - weld, zr], [reach, zr], [reach, zr - rt], [Ro + rt, zr - rh]], rt);
    const ribs = k.merge([ra, -ra, Math.PI + ra, Math.PI - ra].map((a) => k.rotate(rib, [0, 0, 1], a)));
    const [lz, lw, lh, lhole, lt] = c.arr("head.lugs") as number[], one = k.translate(k.rotate(lug(lw / 2, lh, lhole / 2, lt), [0, 1, 0], Math.PI / 2), [Ro - weld, 0, lz]), lugs = k.merge(one, k.rotate(one, [0, 0, 1], Math.PI));

    // studs for the motor, nuts that hold the foot down, the small pipe that wets the rubber bearings with its valve, the leak-off pipe from under the plate
    // out through the drum and down beside it, with the union that the stuffing box's spout screws into
    const studs = around(k, k.translate(stud(c, md / 2, H - tt, H + mlong), [pc / 2, 0, 0]), nb);
    const [hd, hf, hh, hw] = c.arr("head.holddown") as number[], hold = k.merge(corners.map(([sx, sy]) => k.translate(k.merge(washer(c, hd / 2 + gap, hf * .6, hw), k.translate(nutOn(c, hf, hh, hd / 2), [0, 0, hw])), [(sx * square) / 2, (sy * square) / 2, ft])));
    const [wx, , wd, wv] = c.arr("head.wetting") as number[], start = -Ro - sockR, pipeR = wd / 2;
    const wetPipe = aim(k, turned(k, [[pipeR - wall / 3, 0], [pipeR, 0], [pipeR, wx + start], [pipeR - wall / 3, wx + start]], SMALL), [start, 0, zw], [-1, 0, 0]);
    const xv = -wx + wv, valve = k.merge(aim(k, turned(k, rounded([[0, 0], [wv * .45, 0, e], [wv * .45, wv, e], [0, wv]]), SMALL), [xv + wv / 2, 0, zw], [-1, 0, 0]), k.translate(bar(c, wv * .12, 0, wv * .7, 10), [xv, 0, zw]), k.translate(k.box(wv * 2, wv * .2, wv * .1, { bevel: e / 3 }), [xv - wv * .8, 0, zw + wv * .7]));
    const yo = Ro + dout, leak = pipe(k, bends([[0, dr, zp - dd], [0, dr, dz], [0, yo, dz], [0, yo, ft + dend]], dd, 4), dd / 2, dd / 2 - wall / 3, TINY);
    const union = k.translate(nutOn(c, c.p("head.drain_union"), dd, dd / 2), [0, dr, zp - dd - gap]);
    return [k.part("paint_head", foot, lower, upper, flange, ring, ribs, lugs, stool), k.part("stud_steel", studs, hold, stoolBolts), k.part("pipe_steel", wetPipe, valve, leak, union)];
  },

  C_stuffing_box(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [z0, z1] = span(c, "box"), H = z1 - z0, [fo, bo, ft] = c.arr("box.body") as Vec3, [pb, tb] = c.arr("box.bore") as Vec2, w = c.p("box.packing"), n = c.p("box.packing_rings");
    const [gl, gw, gt, gs, gf, gh] = c.arr("box.gland") as number[], [bolt, pitch, head] = c.arr("box.bolts") as Vec3, shaft = c.p("shaft.diameter") / 2;
    const zt = H - gh - e, zg = zt - gt, zb = zg - gap * 4, zk = zb - w * 2, zbot = zk - n * w;
    const body = turned(k, [[tb / 2, 0], [fo / 2 - e, 0], [fo / 2, e], [fo / 2, ft - e], [fo / 2 - e, ft], [bo / 2 + e, ft], [bo / 2, ft + e], [bo / 2, zb - e], [bo / 2 - e, zb], [pb / 2, zb], [pb / 2, zbot], [tb / 2, zbot]], HAND);
    const packing = k.merge(Array.from({ length: n }, (_, i) => ringOf(k, shaft + gap / 2, pb / 2 - gap / 4, zbot + i * w + gap / 4, zbot + (i + 1) * w - gap / 4, SMALL)));
    const tube = turned(k, [[shaft + gap * 2, zk], [pb / 2 - gap, zk], [pb / 2 - gap, zg], [shaft + gap * 2, zg]], HAND);
    const s = gl / 2 - gs * 2, plate = k.translate(pierced(k, k.obroundOutline(gl, gw, 10), [k.circleOutline(shaft + gap * 2, HAND), ...[-1, 1].map((q) => moved(k.circleOutline(gs / 2 + gap, 10), [q * s, 0]))], gt, e), [0, 0, zg]);
    const studs = k.merge([-1, 1].map((q) => k.translate(k.merge(bar(c, gs / 2, zb, H, TINY), k.translate(nut(c, gf, gh), [0, 0, zt])), [q * s, 0, 0])));
    const bolts = around(k, k.translate(k.merge(bar(c, bolt / 2, 0, ft), k.translate(turned(k, rounded([[0, 0], [head / 2, 0], [head / 2, bolt * .9, e], [0, bolt * .9]]), SMALL), [0, 0, ft])), [pitch, 0, 0]), 4, TAU / 8);
    // the cup cast round the body over the plate that catches the leak, and its spout down through the plate into the leak-off pipe's union
    const [cup, ch, cw] = c.arr("box.leak") as Vec3, [dd, , , , dr] = c.arr("head.drain") as number[], zc = span(c, "plate")[1] + gap - z0, zu = span(c, "plate")[0] - gap - z0;
    const dish = turned(k, [[bo / 2 - e, zc], [cup / 2 - e, zc], [cup / 2, zc + e], [cup / 2, zc + ch], [cup / 2 - cw, zc + ch], [cup / 2 - cw, zc + cw], [bo / 2, zc + cw]], HAND);
    const spout = k.translate(turned(k, [[dd / 2 - cw, zu], [dd / 2 - gap, zu], [dd / 2 - gap, zc + cw], [dd / 2 - cw, zc + cw]], TINY), [0, dr, 0]);
    return [k.part("cast_iron", k.rotate(body, [0, 0, 1], TAU / 8), tube, plate, dish, spout), k.part("stud_steel", studs, bolts), k.part("packing", packing)];
  },

  C_thrust_bearing(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [z0, z1] = span(c, "bearing"), H = z1 - z0, [bd, fd, ftk, ld, lt] = c.arr("bearing.housing") as number[], [fint, fdeep] = c.arr("bearing.fins") as Vec2, nf = c.p("bearing.fin_count");
    const [si, so] = c.arr("bearing.sleeve") as Vec2, [nf2, lock] = c.arr("bearing.nut") as Vec2, [nz0, nz1] = span(c, "nut"), [gd, gout, gz] = c.arr("bearing.grease") as Vec3, shaft = c.p("shaft.diameter") / 2;
    const [ri, ro, rb] = c.arr("bearing.rows") as Vec3, wallB = ftk * 2, R = bd / 2, chamber = ro + gap;
    const housing = turned(k, [[shaft + gap * 4, 0], [fd / 2 - e, 0], [fd / 2, e], [fd / 2, ftk - e], [fd / 2 - e, ftk], [R + e * 3, ftk], [R, ftk + e * 3], [R, H - lt - e], [R - e, H - lt], [ld / 2, H - lt], [ld / 2, H - e], [ld / 2 - e, H], [so / 2 + gap * 2, H], [so / 2 + gap * 2, H - lt], [chamber, H - lt], [chamber, wallB], [shaft + gap * 4, wallB]], MID);
    const fin = k.translate(k.box(fdeep + e, fint, H - lt - ftk - e * 4), [R + fdeep / 2 - e / 2, 0, ftk + e * 2]);
    const fins = around(k, fin, nf, TAU / nf / 2);
    // inside: two rows of balls between their rings, on the sleeve that the nut bears on
    const rowH = (H - lt - wallB - gap * 4) / 2, rings = k.merge([0, 1].map((i) => { const z = wallB + gap * 2 + i * rowH; return k.merge(ringOf(k, so / 2, ri, z, z + rowH - gap, HAND), ringOf(k, ro - rb * .2, ro, z, z + rowH - gap, HAND), balls(c, (ri + ro - rb * .2) / 2, rb, z + rowH / 2)); }));
    const sleeve = turned(k, [[si / 2, wallB + gap * 2], [so / 2, wallB + gap * 2], [so / 2, nz0 - z0 - e], [so / 2 - e, nz0 - z0], [si / 2, nz0 - z0]], HAND);
    const nutM = k.translate(k.merge(pierced(k, k.circleOutline(nf2 / Math.sqrt(3), 6), [k.circleOutline(si / 2, HAND)], nz1 - nz0, e, 40), k.translate(k.rotate(bar(c, lock / 2, 0, lock * 2, 10), [1, 0, 0], -Math.PI / 2), [0, -nf2 / 2 + lock / 2, (nz1 - nz0) / 2])), [0, 0, nz0 - z0]);
    const nipple = k.translate(k.rotate(k.merge(hex(k, gd, gd * .6), k.translate(bar(c, gd * .3, 0, gout, 10), [0, 0, gd * .6]), k.translate(turned(k, Array.from({ length: 9 }, (_, j): Vec2 => [gd * .32 * Math.sin((j / 8) * Math.PI), gd * .32 * -Math.cos((j / 8) * Math.PI)]), 10), [0, 0, gout + gd * .6])), [1, 0, 0], Math.PI / 2), [0, -R - fdeep + e, gz]);
    const [bdia, bcircle, bflats, bhead] = c.arr("bearing.bolts") as number[], bolts = around(k, k.translate(k.merge(stud(c, bdia / 2 - gap / 2, -(c.arr("head.stool") as number[])[2]! - ftk, 0), hex(k, bflats, bhead)), [bcircle / 2, 0, ftk]), c.p("bearing.bolt_count"));
    return [k.part("paint_head", housing, fins), k.part("machined_steel", rings, sleeve, nutM), k.part("stud_steel", bolts, nipple)];
  },

  C_coupling_pump_half(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [z0, z1] = span(c, "coupling_pump"), H = z1 - z0, [od, hub, bore] = c.arr("coupling.pump_half") as Vec3, [disc, block, deep] = c.arr("coupling.web") as Vec3;
    const zd = H - disc, R = od / 2, pin = c.p("coupling.pin_circle") / 2;
    return k.part("cast_steel", turned(k, [[bore / 2 + gap / 2, 0], [hub / 2 - e, 0], [hub / 2, e], [hub / 2, zd], [pin, zd], [R - e * 2, zd], [R, zd + e * 2], [R, H - e], [R - e, H], [bore / 2 + gap / 2, H]], MID, { holes: { count: c.p("coupling.blocks"), pitch: pin, radius: block / 2 + gap * 4, depth: deep + gap * 4, sides: 14 } }));
  },

  C_guard_left: (c) => guard(c, 1),
  C_guard_right: (c) => guard(c, -1),
};

/** The guard over the window on the left (+Y) or the right: a sheet of punched steel bent to the drum, screwed to the window's rim. It covers
    the window from the thrust bearing's foot up, over the parts that turn there; below it the gland is in reach through the window. */
function guard(c: Ctx, side: number) {
  const k = c.kit, [D] = c.arr("head.drum") as Vec2, [ww, wh, wl] = c.arr("head.windows") as number[], [rw, rout] = c.arr("head.window_rim") as Vec3, [t, rib, hole, border] = c.arr("guard.mesh") as number[], gap = c.p("fits.gap");
  const z0 = span(c, "bearing")[0], r = D / 2 + rout + gap, W = ww + rw * 2, Hh = wl + wh + rw - z0, mid = side * Math.PI / 2;
  const lines = (L: number) => { const n = Math.floor((L - 2 * border + rib) / (hole + rib)), s = (L - 2 * border - n * hole) / (n - 1), out = [0, border]; for (let i = 0; i < n; i++) { out.push(out.at(-1)! + hole); if (i < n - 1) out.push(out.at(-1)! + s); } out.push(L); return out; };
  const u = lines(W), v = lines(Hh);
  const sheet = cellPlate(k, u.length - 1, v.length - 1, (i, j) => !(i % 2 === 1 && j % 2 === 1 && i < u.length - 2 && j < v.length - 2), (i, j, d) => polar(r + d * t, mid + (u[i]! - W / 2) / r, z0 + v[j]!));
  return k.part("paint_guard", sheet);
}
