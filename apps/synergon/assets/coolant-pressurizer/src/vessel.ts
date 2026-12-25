// The vessel and what carries it: barrel and two heads in one closed solid with necks and sleeves on it, skirt, floor, insulation, manway.
// Sizes are in params/vessel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Window, arcBlock, casing } from "../../../generator/lattice.ts";
import { boltChairs, girths, lagPanel, seams, trunnion, wallPad } from "../../../generator/vessel-dress.ts";
import { Skin, TAU, around, bolts, eyePlate, hex, rounded, ringOf, turned } from "../../../generator/skin.ts";
import { AROUND, NECK, type Place, ROD, SMALL, type Strip, ball, chosen, edgeOf, heaterFace, heaterPlaces, middleOf, neck, round, strip, walls } from "./lib/head.ts";

const STEPS = 4;   // pieces of a head between its openings and the barrel
/** Underside of the manway cover, on its gasket. */
const seat = (c: Ctx) => { const [, z] = c.arr("manway.flange") as Vec2, [, proud] = c.arr("manway.gasket") as Vec3; return z + proud + c.p("fits.gap"); };
/** Directions of the small nozzles of the upper head: the relief nozzle on +X, then the safety nozzles. */
const small = (c: Ctx) => [0, ...(c.arr("safety.angles") as number[])];

/** The openings of the upper head: one in each sixth of it, the manway on -X, and none where nothing stands. */
function topStrip(c: Ctx): Strip {
  const [from, to] = c.arr("top.ring") as Vec2, [, bore] = c.arr("top.neck") as Vec3, o = { count: 6, half: false }, near = (a: number, b: number) => Math.cos(a - b) > Math.cos(TAU / o.count / 4);
  return { ...o, pitch: c.p("top.pitch"), from, to, sides: NECK, arc: NECK / 4, steps: STEPS, radius: (q) => { const a = middleOf(o, q); return near(a, Math.PI) ? c.p("manway.bore") / 2 : small(c).some((b) => near(a, b)) ? bore : 0; } };
}

/** The sleeve of a heater: a small neck that looks down. The one that is a part of its own only touches the head. */
const sleeve = (c: Ctx, p: Place, sunk: number) => { const r = c.p("sleeves.out") / 2, bore = c.p("sleeves.bore") / 2, foot = c.p("sleeves.low"); return neck(c.kit, { at: p.at, bore, out: r, weld: r / 4, sunk, ball: ball(c.p("shell.inside") / 2 + c.p("shell.heads"), -1), sign: -1, line: [[r, foot], [bore, foot]], sides: ROD, turn: p.a + TAU / ROD / 2 }); };

export const components: GroupModule["components"] = {
  C_vessel(c) {
    const k = c.kit, s = new Skin(), R = c.p("shell.inside") / 2, H = c.p("shell.straight"), Rb = R + c.p("shell.heads"), Rs = R + c.p("shell.wall"), [lowMid, topMid] = c.arr("shell.middles") as Vec2, weld = c.p("top.weld"), sunk = c.p("fits.sunk");
    const low = { in: ball(R, -1), out: ball(Rb, -1) }, up = { in: ball(R, 1, H), out: ball(Rb, 1, H) }, top = topStrip(c), last = (c.arr("sleeves.radii") as number[]).at(-1)! + c.p("sleeves.land");
    const circles = (line: Vec2[], n: number) => { const L = line.map(([r, z]) => s.circle(r, z, n)); for (let i = 0; i + 1 < L.length; i++) s.strip(L[i]!, L[i + 1]!); return L; };
    /** Points on a ball from radius `r` towards its widest place: the first `n` of STEPS pieces. */
    const bulge = (radius: number, sign: number, middle: number, r: number, n: number) => { const a = Math.asin(r / radius); return Array.from({ length: n }, (_, i): Vec2 => { const b = a + (TAU / 4 - a) * (i + 1) / STEPS; return [radius * Math.sin(b), middle + sign * radius * Math.cos(b)]; }); };
    const b = c.p("surge.bore") / 2, mouth = c.p("surge.mouth"), [rn, taper, thin, end] = c.arr("surge.nozzle") as number[], rp = c.p("surge.pipe") / 2, [out, bore, rw] = c.arr("top.neck") as Vec3, tip = c.p("top.spray_end"), hole = c.p("sleeves.bore") / 2;
    // inside, from the surge nozzle up to the spray nozzle
    const well = circles([...rounded([[b, end!], [b, low.in(b), mouth], [b + 2 * mouth, low.in(b + 2 * mouth)]], false), [lowMid, low.in(lowMid)]], NECK);
    const barrel = circles([...bulge(R, -1, 0, last, STEPS), ...bulge(R, 1, H, top.to, STEPS).reverse()], AROUND), inLow = heaterFace(c, s, low.in, hole, well.at(-1)!, barrel[0]!);
    s.zip(barrel.at(-1)!, edgeOf(s, top, up.in, top.to)); const inTop = strip(s, top, up.in);
    const roof = circles([[topMid, up.in(topMid)], ...rounded([[bore + 2 * weld, up.in(bore + 2 * weld)], [bore, up.in(bore), weld], [bore, tip]], false)], NECK); s.zip(edgeOf(s, top, up.in, top.from), roof[0]!);
    // outside, from the spray nozzle down to the surge nozzle
    const crown = circles([[bore, tip], [rw, tip], [out, tip - 2 * weld], [out, up.out(out + weld) + weld], [out + weld, up.out(out + weld)], [topMid, up.out(topMid)]], NECK);
    s.zip(crown.at(-1)!, edgeOf(s, top, up.out, top.from)); const outTop = strip(s, top, up.out);
    const wall = circles([...bulge(Rb, 1, H, top.to, STEPS - 1), [Rs, H + c.p("shell.upper_land")], [Rs, -c.p("shell.skirt_land")], ...bulge(Rb, -1, 0, last, STEPS / 2).reverse()], AROUND); s.zip(edgeOf(s, top, up.out, top.to), wall[0]!);
    const spout = circles([[lowMid, low.out(lowMid)], [rn! + weld, low.out(rn! + weld)], [rn!, low.out(rn! + weld) - weld], [rn!, taper!], [rp, thin!], [rp, end!], [b, end!]], NECK);
    walls(s, inLow, heaterFace(c, s, low.out, hole, spout[0]!, wall.at(-1)!)); walls(s, inTop, outTop);
    const body = round(s.solid(k), [{ radius: R, z: 0 }, { radius: Rb, z: 0 }, { radius: R, z: H }, { radius: Rb, z: H }], c.p("fits.gap") / 10);
    const one = chosen(c), sleeves = heaterPlaces(c).filter((p) => !one(p)).map((p) => sleeve(c, p, sunk));
    // relief and safety nozzles, and the manway
    const high = c.p("top.end"), nozzles = small(c).map((a) => neck(k, { at: [top.pitch * Math.cos(a), top.pitch * Math.sin(a)], bore, out, weld, sunk, ball: up.out, sign: 1, line: [[out, high - 2 * weld], [rw, high], [bore, high]], sides: NECK }));
    const [rf, zf] = c.arr("manway.flange") as Vec2, [mid, proud, half] = c.arr("manway.gasket") as Vec3, e = c.p("fits.edge"), man = c.p("manway.bore") / 2, [circle, stud, deep] = c.arr("manway.stud") as number[];
    const hatch = neck(k, { at: [-top.pitch, 0], bore: man, out: rf, weld, sunk, ball: up.out, sign: 1, sides: NECK / 3 * 4, line: [[rf, zf - e], [rf - e, zf], [mid + half, zf], [mid + half, zf + proud], [mid - half, zf + proud], [mid - half, zf], [man, zf]], studs: { count: c.p("manway.studs"), pitch: circle!, radius: (stud! + c.p("fits.gap")) / Math.cos(Math.PI / 10), depth: deep! } });
    // the welds round and along the barrel, the pads of the level taps, two trunnions to lift it by
    const [wide, stands] = c.arr("dress.bead") as Vec2, courses = c.arr("dress.courses") as number[], welds = k.merge(girths(k, courses.map((h): Vec2 => [Rs, h]), wide, stands, AROUND), seams(k, Rs, (c.arr("dress.seams") as number[]).map((a, i) => [a, courses[i]!, courses[i + 1]!] as const), wide, stands));
    const [tr, long, lip, rim] = c.arr("dress.trunnion") as number[], [padR, padT] = c.arr("dress.trunnion_pad") as Vec2, zt = c.p("dress.trunnion_up"), lifts = (c.arr("dress.trunnion_turns") as number[]).flatMap((a) => [wallPad(k, { wall: Rs, turn: a, z: zt, r0: tr! - e, r1: padR, thick: padT, edge: padT / 3, sunk, seg: NECK }), k.translate(k.rotate(k.translate(trunnion(k, { r: tr!, long: long!, lip: lip!, rim: rim!, edge: e, sunk, seg: NECK }), [Rs, 0, 0]), [0, 0, 1], a), [0, 0, zt])]);
    const [tapR, tapT] = c.arr("dress.tap_pad") as Vec2, taps = (c.arr("level.taps") as Vec2).map((h) => wallPad(k, { wall: Rs, turn: c.p("level.angle"), z: h, r0: (c.arr("level.pipe") as Vec2)[0] + 3 * c.p("fits.gap"), r1: tapR, thick: tapT, edge: tapT / 3, sunk, seg: SMALL }));
    return k.part("vessel_steel", body, ...sleeves, ...nozzles, hatch, welds, ...lifts, ...taps);
  },
  C_heater_sleeve(c) { return c.kit.part("vessel_steel", sleeve(c, heaterPlaces(c).find(chosen(c))!, c.p("fits.gap") / 2)); },
  C_manway_cover(c) {
    const k = c.kit, [rf] = c.arr("manway.flange") as Vec2, [mid] = c.arr("manway.gasket") as Vec3, z = seat(c), t = c.p("manway.cover"), e = c.p("fits.edge"), [circle, stud] = c.arr("manway.stud") as number[], [re, bar, off] = c.arr("manway.eye") as Vec3;
    const plate = turned(k, [[0, z], [mid, z], [rf - e, z], [rf, z + e], [rf, z + t - e], [rf - e, z + t], [mid, z + t], [0, z + t]], NECK / 3 * 4, { holes: { count: c.p("manway.studs"), pitch: circle!, radius: (stud! + 2 * c.p("fits.gap")) / Math.cos(Math.PI / 10), sides: 10 } });
    const ring = k.rotate(turned(k, Array.from({ length: 6 }, (_, i): Vec2 => [re + bar / 2 * Math.cos(i / 6 * TAU), bar / 2 * Math.sin(i / 6 * TAU)]), SMALL), [1, 0, 0], TAU / 4), eyes = [-1, 1].map((side) => k.translate(ring, [0, side * off, z + t + re - bar]));
    return k.part("cover_steel", k.translate(k.merge(plate, ...eyes), [-c.p("top.pitch"), 0, 0]));
  },
  C_manway_studs(c) {
    const k = c.kit, [, zf] = c.arr("manway.flange") as Vec2, [circle, stud, deep, out] = c.arr("manway.stud") as number[], [flats, tall] = c.arr("manway.nut") as Vec2, z = seat(c) + c.p("manway.cover"), low = zf - deep! + 2 * c.p("fits.gap"), high = z + tall + out!, e = c.p("fits.edge") / 2;
    const one = k.merge(turned(k, [[0, low], [stud! - e, low], [stud!, low + e], [stud!, high - e], [stud! - e, high], [0, high]], 10), k.translate(hex(k, flats, tall), [0, 0, z]));
    return k.part("stud_steel", k.translate(around(k, k.translate(one, [circle!, 0, 0]), c.p("manway.studs")), [-c.p("top.pitch"), 0, 0]));
  },
  C_skirt(c) {
    const k = c.kit, [foot, zf, zu, zt] = c.arr("skirt.heights") as number[], [Ro, Ri] = c.arr("skirt.shell") as Vec2, [width, low, high] = c.arr("skirt.openings") as Vec3, [rim, far, into] = c.arr("skirt.rim") as Vec3, count = c.p("skirt.anchors"), [pitch, radius, flats, tall] = c.arr("skirt.anchor") as number[];
    const [Fo, Fi] = c.arr("skirt.foot") as Vec2, [To, Ti] = c.arr("skirt.top") as Vec2, n = c.p("skirt.openings_count"), e = c.p("fits.edge") / 2, facet = TAU / AROUND, half = Math.round(width / 2 / Ro / facet) * facet, frame = rim / Ro;
    const at = Array.from({ length: n }, (_, i) => (i + .5) / n * TAU), shell = casing(AROUND, 1, [[Ri, zf! - e], [Ri, zu! + e]], [[Ro, zf! - e], [Ro, zu! + e]], at.map((m): Window => [m, half, low, high]));
    // the anchors stand outside the shell; round each opening a welded frame
    const frames = at.flatMap((m) => ([[m - half - frame, m + half + frame, high, high + rim], [m - half - frame, m + half + frame, low - rim, low], [m - half - frame, m - half, low, high], [m + half, m + half + frame, low, high]] as const).map(([a0, a1, z0, z1]) => arcBlock(Ri - into, Ro + far, z0, z1, a0, a1, a1 - a0 > frame * 2 ? 10 : 1)));
    const [out, up, plate, apart] = c.arr("skirt.chair") as number[], { chairs, bolts: held } = boltChairs(k, { n: count, start: TAU / count / 2, r: Ro, out: out!, high: up!, thick: plate!, apart: apart!, at: pitch!, flats: flats!, nut: tall!, sunk: (Ro - Ri) / 3 });
    const body = k.merge(shell, ...frames, k.rotate(ringOf(k, Fi, Fo, 0, zf!, AROUND, e, { count, pitch: pitch!, radius: radius!, sides: 10 }), [0, 0, 1], TAU / count / 2), ringOf(k, Ti, To, zu!, zt!, AROUND, e), k.translate(chairs, [0, 0, zf!]));
    return [k.part("skirt_paint", k.translate(body, [0, 0, foot!])), k.part("stud_steel", k.translate(held, [0, 0, foot! + zf!]))];
  },
  C_support_ring(c) {
    const k = c.kit, [side, t, hole] = c.arr("ring.size") as Vec3, [w, off] = c.arr("ring.pillar") as Vec2, e = c.p("ring.edge"), top = (c.arr("skirt.heights") as number[])[0]!, floor = -c.p("floor.below"), h = side / 2;
    // the outline in short pieces, so that the triangles of the plate stay well shaped
    const corner = (i: number) => ([[h, -h], [h, h], [-h, h], [-h, -h]] as Vec2[])[i % 4]!, outline = Array.from({ length: 32 }, (_, i): Vec2 => { const a = corner(Math.floor(i / 8)), b = corner(Math.floor(i / 8) + 1), u = i % 8 / 8; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; });
    const pillar = k.box(w, w, top - t - floor, { bevel: e }), [wb, down] = c.arr("ring.beam") as Vec2, beam = k.box(2 * off, wb, down + e, { bevel: e }), zb = top - t - down;
    const beams = [1, -1].flatMap((s) => [k.translate(beam, [0, s * off, zb]), k.translate(k.rotate(beam, [0, 0, 1], TAU / 4), [s * off, 0, zb])]);
    return k.part("concrete", k.translate(eyePlate(k, outline, [0, 0], hole, t, NECK, e), [0, 0, top - t]), ...beams, ...([[1, 1], [1, -1], [-1, 1], [-1, -1]] as Vec2[]).map(([x, y]) => k.translate(pillar, [x * off, y * off, floor])));
  },
  C_insulation(c) {
    const k = c.kit, [r0, r1] = c.arr("insulation.radii") as Vec2, [a0, a1] = c.arr("insulation.angles") as Vec2, n = c.p("insulation.tiers"), [z0, z1] = c.arr("insulation.heights") as Vec2, gap = c.p("insulation.joint"), [w, h, t] = c.arr("insulation.latch") as Vec3, [rim, proud] = c.arr("insulation.frame") as Vec2, tall = (z1 - z0) / n, boxes: Mesh[] = [], latches: Mesh[] = [];
    for (let i = 0; i < n; i++) {
      boxes.push(lagPanel(k, { r0, r1, a0, a1, z0: z0 + i * tall, z1: z0 + (i + 1) * tall - gap, rim, proud, beads: c.p("insulation.ridges"), n: SMALL }));
      // three latches bridge each joint, half sunk into the sheet: the plate, the hook across it, and the lever that pulls it shut
      if (i) for (const u of [1, 3, 5]) latches.push(k.rotate(k.translate(k.merge(k.box(2 * t, w, h, { bevel: t / 4 }), k.translate(k.box(t, w * 3 / 2, t, { bevel: t / 4 }), [t, 0, h * 3 / 4]), k.translate(k.box(t, w / 3, h / 2, { bevel: t / 4 }), [t, 0, h / 4])), [r1, 0, z0 + i * tall - gap / 2 - h / 2]), [0, 0, 1], a0 + (a1 - a0) * u / 6));
    }
    return [k.part("bright_sheet", ...boxes), k.part("latch_steel", ...latches)];
  },
};
