// The pump on its frame: both halves of the casing with their bolts, the rotor and all on it, the coupling with its guard, the flush
// pipes and the base frame. Every size from params/pump.toml (and the motor's feet from params/motor.toml). The shaft runs along X.
// The castings and the impeller are distance fields (generator/field.ts, src/lib/pump-fields.ts); turned and rolled parts are skins.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Field, block, cut, join, rod, slab, solidOf, within } from "../../../generator/field.ts";
import { TAU, bends, cellPlate, hex, pipe, turned } from "../../../generator/skin.ts";
import { above, below, curve, discharge, roundCorners, roundX, roundedSection, turnX, volute } from "./lib/pump-fields.ts";

const alongX = (k: Kit, m: Mesh) => k.rotate(m, [0, 1, 0], Math.PI / 2);
/** A closed profile [radius, x] turned about the shaft. */
const lathe = (k: Kit, profile: Vec2[], seg: number) => alongX(k, turned(k, profile, seg));
/** The same on the other side of the middle of the pump. */
const mirrorX = (k: Kit, m: Mesh) => k.mirrorY(k.rotate(m, [0, 0, 1], Math.PI));
const side = (k: Kit, m: Mesh, s: number) => (s > 0 ? m : mirrorX(k, m));
const sideF = (f: Field, s: number): Field => (s > 0 ? f : (x, y, z) => f(-x, y, z));
/** Points round the large turned parts, the hand-sized ones, and bolts. */
const faces = (c: Ctx) => c.arr("fits.facets") as number[];
const STEPS = 64;      // points along the impeller's wall curve

// ---------------------------------------------------------------- the casing, as one field cut at the joint
function casing(c: Ctx) {
  const P = (key: string) => c.arr(key) as number[];
  const [fy, fx, ft, fcut] = P("casing.flange"), [r3, crown, crownW, wall] = P("casing.volute"), [re, we, w0] = P("casing.volute_end");
  const [, cx1, cUp, cDown, cHalf, cCorner, cWall] = P("casing.chambers"), [gap, sideT] = P("casing.side_wall"), [sbX, sbY, sbZ0, sbZ1, sbR] = P("casing.suction_box"), nw = c.p("casing.nozzle_wall");
  const [sBore, sFl, sOD, sPitch, sHole] = P("casing.suction"), [dBore, dFl, dOD, dPitch, dHole] = P("casing.discharge"), sN = c.p("casing.suction_holes"), dN = c.p("casing.discharge_holes"), [neck, , neckFil] = P("casing.necks");
  const [faceS, faceD] = P("layout.faces"), zp = c.p("layout.pipe_height") - c.p("layout.shaft_height"), zf = P("frame.box")[3]! - c.p("layout.shaft_height");
  const [fillet, inner] = P("casing.fillet"), hole = c.p("fits.hole"), slide = c.p("fits.slide"), e = c.p("fits.edge");
  const [footL, footW, footT, footY, footApart, footHole] = P("casing.feet"), [webT, ribT, ribX] = P("casing.pedestal");
  const [bEnd, bTop, bBot, bW, bWall] = P("casing.brackets"), [seatR, seat0, seat1] = P("casing.seal_seat"), [, wrD, wrx0, wrx1] = P("rotor.wear_rings"), wrOut = wrD / 2;
  const [hf0, hf1, , , , hfBolt, hfY] = P("rotor.housing_foot");
  const shroud = curve(c.arr("rotor.shroud") as Vec2[], STEPS), rim = c.p("rotor.impeller") / 2, xs = (r: number) => shroud(Math.min(r, rim));
  const v = volute({ base: r3, crown, crownWidth: crownW, end: re, endWidth: we, startWidth: w0, tongue: c.p("casing.tongue"), splitStart: c.p("casing.splitter_start"), splitWall: c.p("casing.splitter_wall"), lip: 2 * gap });

  // the wall beside the impeller; beyond its collar, the seat of a wear ring. Each a union of whole shapes, never a size that jumps with
  // the radius: a field that jumps has no surface where it jumps, and the mesh there crumples
  const seatX = wrx1 + inner, seatTop = wrOut + sideT;
  const wallF = (ax: number, r: number) => Math.min(ax - xs(r) - gap - sideT, Math.max(r - seatTop, ax - seatX));
  const sideWalls: Field = (x, y, z) => { const r = Math.hypot(y, z); return Math.max(wallF(Math.abs(x), r), r - r3 - wall, wrOut - r); };
  const impeller: Field = (x, y, z) => { const r = Math.hypot(y, z), ax = Math.abs(x); return Math.max(Math.min(ax - xs(r) - gap, Math.max(r - wrOut, ax - wrx0 - inner)), r - r3 - gap); };
  // the inlet chambers each side, and the shell round them
  const chamberBox = roundedSection(-cHalf, cHalf, -cDown, cUp, cCorner, -cx1, cx1);
  const chambers: Field = (x, y, z) => { const r = Math.hypot(y, z), ax = Math.abs(x); return Math.max(-Math.min(Math.max(r - wrOut, ax - wrx0), Math.max(wrOut - r, wallF(ax, r))), chamberBox(x, y, z)); };
  const shell = roundedSection(-cHalf - cWall, cHalf + cWall, -cDown - cWall, cUp + cWall, cCorner + cWall, -cx1 - cWall, cx1 + cWall, fillet);
  // below the shaft on the suction side, the room the suction nozzle opens into
  const box = roundedSection(-cHalf - nw, sbY + nw, -sbZ0 - nw, -sbZ1 + nw, sbR + nw, -sbX - nw, sbX + nw, fillet);
  const room = roundedSection(-cHalf, sbY, -sbZ0, -sbZ1, sbR, -sbX, sbX, inner);
  // the nozzles with their flanges and bolt holes
  const flange = (y0: number, y1: number, d: number) => rod([0, y0, zp], [0, y1, zp], d / 2, neckFil / 4);
  const bolting = (y0: number, y1: number, pitch: number, n: number, d: number): Field => (x, y, z) => {
    const step = TAU / n, a = Math.atan2(z - zp, x), q = Math.round((a - step / 2) / step) * step + step / 2;
    return Math.max(Math.hypot(x - (pitch / 2) * Math.cos(q), z - zp - (pitch / 2) * Math.sin(q)) - d / 2, Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2);
  };
  const suction = (g: number) => rod([0, sbY - nw, zp], [0, faceS + (g > 0 ? 0 : nw), zp], sBore / 2 + g);
  const way = discharge({ y0: 0, y1: -faceD, startHalf: [we / 2, (re - r3) / 2 + gap], startZ: -(r3 + re) / 2, bore: dBore / 2, z: zp, straight: neck, beyond: nw });
  // the joint flange, its corners cut, with the bolt holes (blind in the lower half) and two slots for a pry bar
  const hx = fx / 2, hy = fy / 2, plan = roundCorners([[hx, fcut - hx], [fcut - hy, hy], [hy - fcut, hy], [-hx, fcut - hx], [-hx, hx - fcut], [hy - fcut, -hy], [fcut - hy, -hy], [hx, hx - fcut]], c.p("casing.flange_corner"), 6);
  const notch = turnX([[0, seat1], [seatR + nw * 3 / 2, seat1], [seatR + nw * 3 / 2, hx + e], [0, hx + e]]), joint = cut(slab(plan, 2, -ft, ft, e), e, (x, y, z) => notch(Math.abs(x), y, z));
  // the upper half's flange a little smaller than the lower's, so that the joint shows as a ledge all round
  const outline = slab(plan, 2, -ft, ft, e), ledge: Field = (x, y, z) => Math.max(-outline(x, y, 0) - e, z - ft - e, -z);
  const [boltD] = P("casing.bolt"), spots = (c.arr("casing.bolts") as Vec2[]).flatMap(([bx, by]) => [[bx, by], [-bx, by], [bx, -by], [-bx, -by]] as Vec2[]);
  const boltHoles: Field = (x, y, z) => { let d = Infinity; for (const [bx, by] of spots) d = Math.min(d, Math.hypot(x - bx, y - by)); return Math.max(d - boltD / 2 - hole, z - ft - e, -z - ft + boltD); };
  const [slotW, slotH, slotD] = P("casing.pry_slots"), mid: Vec2 = [(hx + fcut - hy) / 2, (fcut - hx + hy) / 2], n0 = Math.SQRT1_2, face0 = (mid[0] + mid[1]) * n0;
  const slots: Field = (x, y, z) => { const s = x >= 0 ? 1 : -1, px = s * x, py = s * y; return Math.max(face0 - slotD - (px + py) * n0, Math.abs((py - px - (mid[1] - mid[0])) * n0) - slotW / 2, Math.abs(z) - slotH / 2); };
  // the feet: under the room a web and ribs, on the discharge side ribs up to the room's wall
  const footPlate = (s: number) => block([-footL / 2, s * footY - footW / 2, zf], [footL / 2, s * footY + footW / 2, zf + footT], e);
  const ribsAt = [-ribX, -ribX / 3, ribX / 3, ribX];
  const suctionFoot = join(fillet / 2, footPlate(1), block([-ribX - ribT, footY - webT / 2, zf + footT / 2], [ribX + ribT, footY + webT / 2, -sbZ0]),
    ...ribsAt.map((rx) => block([rx - ribT / 2, footY - footW / 2, zf + footT / 2], [rx + ribT / 2, footY + footW / 2, -sbZ0])));
  const dischargeFoot = join(fillet / 2, footPlate(-1), ...ribsAt.map((rx) => slab([[-footY - footW / 2, zf + footT / 2], [-cHalf - nw / 2, -sbZ1], [-cHalf - nw / 2, zf + footT / 2]], 0, rx - ribT / 2, rx + ribT / 2)));
  const footBores: Field = (x, y, z) => { let d = Infinity; for (const sx of [1, -1]) for (const sy of [1, -1]) d = Math.min(d, Math.hypot(x - (sx * footApart) / 2, y - sy * footY)); return Math.max(d - footHole / 2, z - zf - footT - e); };
  // the brackets that carry the bearing housings: a top plate on two side walls and an end wall, open below, with two tapped holes
  const bracket = (s: number) => sideF(join(fillet / 2, block([cx1, -bW / 2, -bTop - bWall], [bEnd, bW / 2, -bTop], e), block([bEnd - bWall, -bW / 2, -bBot], [bEnd, bW / 2, -bTop - bWall / 2], e),
    ...[1, -1].map((q) => slab([[-bTop - bWall / 2, cx1], [-bTop - bWall / 2, bEnd - e], [-bBot, bEnd - e], [-cDown, cx1]], 1, q > 0 ? bW / 2 - bWall : -bW / 2, q > 0 ? bW / 2 : -bW / 2 + bWall, e)),
    ...[1, -1].map((q) => rod([(hf0 + hf1) / 2, q * hfY, -bTop - bWall * 3], [(hf0 + hf1) / 2, q * hfY, -bTop - bWall / 2], hfBolt))), s);
  const bracketHoles = (s: number) => sideF((x, y, z) => Math.min(...[1, -1].map((q) => Math.max(Math.hypot(x - (hf0 + hf1) / 2, y - q * hfY) - hfBolt / 2 - hole, -bTop - bWall * 2 - z, z + bTop - e))), s);
  // the seats of the seal housings, the vent on the crown and the drain under the channel, the lugs on the crown
  const seat = turnX([[seatR - e, seat0], [seatR + nw * 3 / 2, seat0], [seatR + nw * 3 / 2, seat1], [seatR - e, seat1]]), seats: Field = (x, y, z) => seat(Math.abs(x), y, z);
  const seatBore = turnX([[0, seat0 - nw * 4], [seatR + hole, seat0 - nw * 4], [seatR + hole, seat1 + e], [0, seat1 + e]]), seatBores: Field = (x, y, z) => seatBore(Math.abs(x), y, z);
  const wearBore = turnX([[0, wrx0 - inner], [wrOut + hole, wrx0 - inner], [wrOut + hole, wrx1 + inner], [0, wrx1 + inner]]), wearBores: Field = (x, y, z) => wearBore(Math.abs(x), y, z);
  const [ventX, ventH] = P("casing.vent"), [plugF] = P("casing.plugs"), top = crown + wall, drain = P("casing.drain");
  const vent = rod([ventX, 0, top - wall], [ventX, 0, top + ventH], plugF * 3 / 4), ventBore = rod([ventX, 0, crown - e], [ventX, 0, top + ventH + e], plugF / 4);
  const drainBoss = rod([drain[0]!, drain[1]!, drain[2]!], [drain[0]!, drain[1]!, -sbZ0 - nw - ventH], plugF * 3 / 4), drainBore = rod([drain[0]!, drain[1]!, -re], [drain[0]!, drain[1]!, -sbZ0 - nw - ventH - e], plugF / 4);
  const [apart, lugHole, lugW, lugH, lugT] = P("casing.lugs"), lugBase = Math.sqrt((top - wall / 2) ** 2 - (apart / 2) ** 2), lugMid = lugBase + lugH - lugW / 2;
  const lug = (s: number) => { const o: Vec2[] = [[s * apart / 2 - lugW / 2, lugBase - wall], [s * apart / 2 + lugW / 2, lugBase - wall], ...Array.from({ length: 9 }, (_, i): Vec2 => { const a = (i * Math.PI) / 8; return [s * apart / 2 + (lugW / 2) * Math.cos(a), lugMid + (lugW / 2) * Math.sin(a)]; })]; return slab(o, 0, -lugT / 2, lugT / 2, e); };
  const lugHoles: Field = (x, y, z) => Math.min(...[1, -1].map((s) => rod([-lugT, s * apart / 2, lugMid], [lugT, s * apart / 2, lugMid], lugHole / 2)(x, y, z)));

  // everything outside, then the water taken out, the inner walls put back, and the channels and bores taken out
  const outside = join(fillet, shell, box, suction(nw), flange(faceS - sFl, faceS, sOD), way(nw), flange(-faceD, -faceD + dFl, dOD), vent, drainBoss, lug(1), lug(-1));
  const hollow = cut(join(inner / 2, outside, joint), inner, chambers, room, suction(0));
  const walls = join(fillet, hollow, v.channel(wall), sideWalls, way(nw), seats, suctionFoot, dischargeFoot, bracket(1), bracket(-1));
  // the drilled holes cut sharp: a rounded rim lets the mesh lose the hole's roundness
  const metal = cut(cut(walls, inner / 2, cut(v.channel(0), 0, v.splitter), impeller, way(0), seatBores, wearBores, slots), 0, boltHoles, footBores, bracketHoles(1), bracketHoles(-1),
    bolting(faceS - sFl - e, faceS + e, sPitch, sN, sHole), bolting(-faceD - e, -faceD + dFl + e, dPitch, dN, dHole), ventBore, drainBore, lugHoles);
  return { metal, ledge, reach: { x: Math.max(bEnd, hx) + e * 4, y: [-faceD - e * 4, faceS + e * 4] as Vec2, top: lugMid + lugW, bottom: zf - e * 4, half: hy + e * 4 } };
}
// built afresh for each half, so that each reads its own parameters (a cache would hide them from the second, and from a second build)
const casingOf = (c: Ctx) => casing(c);
const castCell = (c: Ctx) => c.p("casing.splitter_wall") / 2;

// ---------------------------------------------------------------- the impeller
function impeller(c: Ctx): Field {
  const R = c.p("rotor.impeller") / 2, [, tIn, tRim] = c.arr("rotor.rim") as number[], [cOut, cIn, cReach, cTurn] = c.arr("rotor.collars") as number[], [hubD, hubL, webD, webT] = c.arr("rotor.hub") as number[];
  const shroud = curve(c.arr("rotor.shroud") as Vec2[], STEPS), r0 = (c.arr("rotor.shroud") as Vec2[])[0]![0], bore = c.arr("rotor.shaft")[0]! / 2 + c.p("fits.hole"), e = c.p("fits.edge"), fillet = c.arr("casing.fillet")[1]!;
  const thick = (r: number) => tIn + ((tRim - tIn) * Math.min(1, Math.max(0, r - r0))) / (R - r0);
  // the two dished walls, with a collar at each inlet
  const walls: Field = (x, y, z) => { const r = Math.hypot(y, z), o = shroud(r), ax = Math.abs(x); return Math.max(ax - o, o - thick(r) - ax, r - R, cIn / 2 - r); };
  const collar = turnX([[cIn / 2, cTurn - tIn], [cOut / 2, cTurn - tIn], [cOut / 2, cReach - e], [cOut / 2 - e, cReach], [cIn / 2, cReach]]), collars: Field = (x, y, z) => collar(Math.abs(x), y, z);
  // the hub, and the web between the two inlets, thinning to the rim
  const web = turnX([[bore, -hubL / 2], [hubD / 2 - e, -hubL / 2], [hubD / 2, -hubL / 2 + e], [hubD / 2, -hubL / 4], [webD / 2, -webT / 2], [R - e, -tRim / 2], [R - e, tRim / 2], [webD / 2, webT / 2], [hubD / 2, hubL / 4], [hubD / 2, hubL / 2 - e], [hubD / 2 - e, hubL / 2], [bore, hubL / 2]]);
  // backward-curved blades from the inlet to the rim, across the whole width between the walls
  // the blades begin inside each eye: their leading edge runs from the eye's lip at the outer wall down to the hub at the web, so that
  // they are seen through the eyes; from there backward-curved to the rim, across the whole width between the walls
  const beta = c.p("rotor.blade_angle"), n = c.p("rotor.blades"), bt = c.p("rotor.blade_thickness"), lead = cOut / 2, inR = hubD / 2, xLip = shroud(r0) - thick(r0) / 2;
  const edge = (ax: number) => inR + (lead - inR) * Math.min(1, ax / xLip);
  const blades: Field = (x, y, z) => {
    const r = Math.hypot(y, z), ax = Math.abs(x), a = Math.atan2(z, y) - Math.log(Math.max(r, inR / 2) / lead) / Math.tan(beta), step = TAU / n, q = a - Math.round(a / step) * step;
    return Math.max(Math.abs(q) * r * Math.sin(beta) - bt / 2, edge(ax) - r, r - R + e / 4, ax - shroud(r) + thick(Math.max(r, r0)) / 2);
  };
  const keyway: Field = (x, y, z) => Math.max(Math.abs(y) - bore / 4, z - bore * 5 / 4, -z, Math.abs(x) - hubL / 2 - e);
  return cut(join(fillet, walls, collars, web, blades), 0, keyway);
}

export const components: GroupModule["components"] = {
  C_casing_upper(c) {
    const k = c.kit, { metal, ledge, reach } = casingOf(c), e = c.p("fits.edge");
    return k.part("cast_paint", solidOf(k, within(0, cut(metal, 0, ledge), above(0)), { min: [-reach.x, -reach.half, 0], max: [reach.x, reach.half, reach.top], cell: castCell(c), fine: e / 3 }));
  },
  C_casing_lower(c) {
    const k = c.kit, { metal, reach } = casingOf(c), e = c.p("fits.edge"), [plugF, plugH] = c.arr("casing.plugs") as number[], drain = c.arr("casing.drain") as number[], [, , sbZ0] = c.arr("casing.suction_box") as number[];
    const iron = solidOf(k, within(0, metal, below(0)), { min: [-reach.x, reach.y[0], reach.bottom], max: [reach.x, reach.y[1], 0], cell: castCell(c), fine: e / 3 });
    const plug = k.translate(k.rotate(hex(k, plugF, plugH), [1, 0, 0], Math.PI), [drain[0]!, drain[1]!, -sbZ0 - c.p("casing.nozzle_wall") - c.arr("casing.vent")[1]!]);
    return [k.part("cast_paint", iron), k.part("bolt_steel", plug)];
  },
  C_joint_bolts(c) {
    const k = c.kit, [d, , af, nh, wt, wd] = c.arr("casing.bolt") as number[], ft = c.arr("casing.flange")[2]!, [pd, pl, pOut] = c.arr("casing.pin") as number[], e = c.p("fits.edge"), [, , small] = faces(c);
    const bolts = c.arr("casing.bolts") as Vec2[], pins = c.arr("casing.pins") as Vec2[], isPin = (x: number, y: number) => pins.some(([px, py]) => Math.abs(px - x) < e && Math.abs(py - y) < e);
    const spots = bolts.flatMap(([bx, by]) => [[bx, by], [-bx, by], [bx, -by], [-bx, -by]] as Vec2[]);
    // studs screwed into the lower half, through the upper
    const top = ft + wt + nh + d / 2, low = -ft + d + c.p("fits.hole"), stud = turned(k, [[0, low], [d / 2 - e / 2, low], [d / 2, low + e / 2], [d / 2, top - e / 2], [d / 2 - e / 2, top], [0, top]], small);
    const washer = turned(k, [[d / 2 + c.p("fits.hole"), ft], [wd / 2, ft], [wd / 2, ft + wt], [d / 2 + c.p("fits.hole"), ft + wt]], small), nut = k.translate(hex(k, af, nh), [0, 0, ft + wt]);
    const pin = turned(k, [[0, ft + pOut - pl], [pd / 2 - e / 2, ft + pOut - pl], [pd / 2, ft + pOut - pl + e / 2], [pd / 2, ft + pOut - e], [pd / 2 - e, ft + pOut], [0, ft + pOut]], small);
    return k.part("bolt_steel", spots.map(([x, y]) => (isPin(x, y) ? k.translate(pin, [x, y, 0]) : k.translate(k.merge(stud, washer, nut), [x, y, 0]))));
  },
  C_shaft(c) {
    const k = c.kit, [d, dEnd, dFree] = c.arr("rotor.shaft") as number[], [free, endL] = c.arr("rotor.shaft_ends") as Vec2, [, end] = c.arr("layout.ends") as Vec2, b = c.arr("rotor.bearing") as number[], e = c.p("fits.edge");
    const at = b[4]!, [, mid] = faces(c), slide = c.p("fits.slide"), [ring, deep] = c.arr("rotor.snap_ring") as Vec2, groove = at + b[2]! + slide * 2, hubL = c.arr("rotor.hub")[1]!;
    // turned: the free end stepped down for its bearing, the groove of the snap ring at the drive end, the end for the coupling a step smaller
    const shaft = lathe(k, [[0, -free], [dFree / 2 - e, -free], [dFree / 2, -free + e], [dFree / 2, -at], [d / 2 - e, -at], [d / 2, -at + e], [d / 2, groove], [d / 2 - deep, groove], [d / 2 - deep, groove + ring], [d / 2, groove + ring],
      [d / 2, end - endL - e / 2], [d / 2 - e / 2, end - endL], [dEnd / 2, end - endL], [dEnd / 2, end - e], [dEnd / 2 - e, end], [0, end]], mid);
    // the feather key of the impeller, in the keyway of its bore
    return [k.part("bright_steel", shaft), k.part("machined_steel", featherKey(c, d / 2, -hubL / 2 + e * 2, hubL / 2 - e * 2))];
  },
  C_impeller(c) {
    const k = c.kit, R = c.p("rotor.impeller") / 2, reach = Math.max(c.arr("rotor.collars")[2]!, c.arr("rotor.hub")[1]! / 2) + c.p("fits.edge") * 2;
    return k.part("bronze", solidOf(k, impeller(c), { min: [-reach, -R - reach / 20, -R - reach / 20], max: [reach, R + reach / 20, R + reach / 20], cell: c.arr("rotor.rim")[2]! / 2, fine: c.p("fits.edge") / 4, crease: 40 }));
  },
  C_free_wear_ring: (c) => wearRing(c, -1),
  C_drive_wear_ring: (c) => wearRing(c, 1),
  C_free_sleeve: (c) => sleeve(c, -1),
  C_drive_sleeve: (c) => sleeve(c, 1),
  C_free_seal_housing: (c) => sealHousing(c, -1),
  C_drive_seal_housing: (c) => sealHousing(c, 1),
  C_free_seal: (c) => seal(c, -1),
  C_drive_seal: (c) => seal(c, 1),
  C_free_seal_cover: (c) => sealCover(c, -1),
  C_drive_seal_cover: (c) => sealCover(c, 1),
  C_free_bearing: (c) => bearing(c, -1),
  C_drive_bearing: (c) => bearing(c, 1),
  C_free_bearing_housing: (c) => bearingHousing(c, -1),
  C_drive_bearing_housing: (c) => bearingHousing(c, 1),
  C_coupling_half: (c) => couplingHalf(c, true),
  C_coupling_motor_half: (c) => couplingHalf(c, false),
  C_coupling_guard: (c) => guard(c),
  C_flush_pipes: (c) => flushPipes(c),
  C_base_frame: (c) => frame(c),
};

/** A feather key, round at its ends, on a shaft of radius `r` from x0 to x1: it fills the keyway that a bore round that shaft has (as the
 *  impeller's has: a quarter of the bore wide each side, up to 5/4 of it), and sinks into the shaft below. */
function featherKey(c: Ctx, r: number, x0: number, x1: number) {
  const k = c.kit, slide = c.p("fits.slide"), bore = r + c.p("fits.hole"), w = bore / 2 - slide * 2;
  return k.translate(k.roundedBox(x1 - x0, w, bore * 5 / 4 - slide - r * 3 / 4, w / 2 - slide, { bevel: slide, segments: 4 }), [(x0 + x1) / 2, 0, r * 3 / 4]);
}

function wearRing(c: Ctx, s: number) {
  const k = c.kit, [ri, ro, x0, x1] = c.arr("rotor.wear_rings") as number[], e = c.p("fits.edge"), [big] = faces(c);
  return k.part("bronze", side(k, lathe(k, [[ri / 2, x0 + e], [ri / 2 + e, x0], [ro / 2 - e, x0], [ro / 2, x0 + e], [ro / 2, x1 - e], [ro / 2 - e, x1], [ri / 2 + e, x1], [ri / 2, x1 - e]], big), s));
}

function sleeve(c: Ctx, s: number) {
  const k = c.kit, [od, id, x0, x1] = c.arr("rotor.sleeves") as number[], e = c.p("fits.edge"), ri = id / 2 + c.p("fits.slide"), [, mid] = faces(c);
  return k.part("sleeve_steel", side(k, lathe(k, [[ri, x0 + e], [ri + e, x0], [od / 2 - e, x0], [od / 2, x0 + e], [od / 2, x1 - e], [od / 2 - e, x1], [ri + e, x1], [ri, x1 - e]], mid), s));
}

function sealHousing(c: Ctx, s: number) {
  const k = c.kit, [od, , x0, x1, nose, middle, seat, noseWall] = c.arr("rotor.seal_housing") as number[], [ribT, ribOut] = c.arr("rotor.housing_ribs") as number[], nRibs = c.p("rotor.housing_rib_count"), sealOD = c.arr("rotor.seal")[1]!, e = c.p("fits.edge"), slide = c.p("fits.slide");
  const [coverD, , , , bs] = c.arr("rotor.seal_cover") as number[], nb = c.p("rotor.seal_cover_bolts"), pitch = (sealOD / 2 + coverD / 2) / 2 + bs / 2, inR = sealOD / 2 + c.p("fits.hole"), out = inR + noseWall;
  const body = turnX([[inR, x1], [inR, nose + e], [inR + e, nose], [out - e, nose], [out, nose + e], [out, x0 - noseWall], [middle / 2 - noseWall, x0], [middle / 2, x0 + e * 2], [middle / 2, seat], [od / 2 - e, seat], [od / 2, seat + e], [od / 2, x1 - e], [od / 2 - e, x1]]);
  const ribs: Field = (x, y, z) => { let d = Infinity; for (let i = 0; i < nRibs; i++) { const a = Math.PI / 2 + (i * TAU) / nRibs, along = y * Math.cos(a) + z * Math.sin(a), across = z * Math.cos(a) - y * Math.sin(a); d = Math.min(d, Math.max(Math.abs(across) - ribT / 2, out - e - along, along - ribOut, x - x0 - e, nose + e * 2 - x)); } return d; };
  const holes = roundX((x, y, z) => Math.max(Math.hypot(y - pitch, z) - bs / 2 - c.p("fits.hole") / 2, x1 - bs * 2 - x), nb, Math.PI / 4);
  const m = solidOf(k, cut(join(c.arr("casing.fillet")[1]!, body, ribs), 0, holes), { min: [nose - e, -od / 2 - e, -od / 2 - e], max: [x1 + e, od / 2 + e, od / 2 + e], cell: noseWall / 2, fine: e / 3 });
  return k.part("cast_bare", side(k, m, s));
}

function seal(c: Ctx, s: number) {
  const k = c.kit, [id, od, len, x0] = c.arr("rotor.seal") as number[], [ring, wire] = c.arr("rotor.seal_parts") as number[], turns = c.p("rotor.seal_turns"), e = c.p("fits.edge") / 2, ri = id / 2 + c.p("fits.slide"), x1 = x0 + len, [, mid, small] = faces(c);
  // from the inside out: the collar with its screws, the spring in its rubber bellows, the turning face, and the seat that stands still
  const collar1 = x0 + (len * 2) / 5, carrier0 = x1 - ring * 4, face0 = x1 - ring * 2, seat0 = x1 - ring, seatIn = ri + ring / 2, seatOut = od / 2 - ring;
  const collar = lathe(k, [[ri, x0 + e], [ri + e, x0], [od / 2 - e, x0], [od / 2, x0 + e], [od / 2, collar1 - e], [od / 2 - e, collar1], [ri, collar1]], mid);
  const carrier = lathe(k, [[ri, carrier0], [od / 2 - e, carrier0], [od / 2, carrier0 + e], [od / 2, face0 - e], [od / 2 - e, face0], [ri, face0]], mid);
  const turning = lathe(k, [[ri, face0], [seatOut, face0], [seatOut, seat0 - e], [seatOut - e, seat0], [seatIn, seat0], [ri, seat0 - e]], mid);
  const still = lathe(k, [[seatIn, seat0], [seatOut - e, seat0], [seatOut, seat0 + e], [seatOut, x1], [seatIn, x1]], mid);
  const rs = (od / 2 + ri) / 2 + wire / 2, bellows = lathe(k, [[ri, collar1], [rs - wire / 2, collar1], [rs - wire / 2, carrier0], [ri, carrier0]], mid);
  const pts: Vec3[] = [], a0 = collar1 + wire, a1 = carrier0 - wire, steps = turns * small;
  for (let i = 0; i <= steps; i++) { const t = i / steps, q = t * turns * TAU; pts.push([a0 + (a1 - a0) * t, rs * Math.cos(q), rs * Math.sin(q)]); }
  const spring = pipe(k, pts, wire / 2, wire / 4, 8);
  // all but flush: the housing is drawn off over them, and its bore is drawn in flats
  const screws = [0, 1, 2].map((i) => k.rotate(k.translate(k.cylinder(wire, e * 2, { segments: 8 }), [(x0 + collar1) / 2, 0, od / 2 - e * 2 + c.p("fits.slide")]), [1, 0, 0], (i * TAU) / 3));
  return [k.part("seal_steel", side(k, k.merge(collar, carrier, spring, ...screws), s)), k.part("seal_face", side(k, k.merge(turning, still), s)), k.part("rubber", side(k, bellows, s))];
}

function sealCover(c: Ctx, s: number) {
  const k = c.kit, [od, bore, x0, x1, bs] = c.arr("rotor.seal_cover") as number[], nb = c.p("rotor.seal_cover_bolts"), [, sealOD, sealLen, sealX0] = c.arr("rotor.seal") as number[], ring = c.arr("rotor.seal_parts")[0]!, e = c.p("fits.edge"), slide = c.p("fits.slide");
  const seal1 = sealX0 + sealLen + slide * 2, inR = sealOD / 2 + c.p("fits.hole"), spigotIn = sealOD / 2 - ring + c.p("fits.hole"), spigot0 = seal1 - ring * 2, pitch = (sealOD / 2 + od / 2) / 2 + bs / 2, [, , , , fit] = c.arr("pipes.flush") as number[];
  const body = turnX([[bore / 2, x1], [bore / 2, seal1], [spigotIn, seal1], [spigotIn, spigot0], [inR - c.p("fits.hole"), spigot0], [inR - c.p("fits.hole"), x0], [od / 2 - e, x0], [od / 2, x0 + e], [od / 2, x1 - e], [od / 2 - e * 2, x1]]);
  const port = rod([(x0 + x1) / 2, 0, od / 2 - e * 2], [(x0 + x1) / 2, 0, od / 2 + fit / 3], fit / 2), portBore = rod([(x0 + x1) / 2, 0, spigotIn], [(x0 + x1) / 2, 0, od / 2 + fit], fit / 5);
  const holes = roundX((x, y, z) => Math.hypot(y - pitch, z) - bs / 2 - c.p("fits.hole") / 2, nb, Math.PI / 4);
  const m = solidOf(k, cut(join(c.arr("casing.fillet")[1]!, body, port), 0, holes, portBore), { min: [spigot0 - e, -od / 2 - e, -od / 2 - e], max: [x1 + e, od / 2 + e, od / 2 + fit / 2], cell: (x1 - x0) / 10, fine: slide });      // fine: the bore runs 1 mm round the sleeve
  // four bolts into the seal housing, their heads outside
  const len = x1 - x0 + bs * 2, bolt = k.merge(alongX(k, k.cylinder(bs / 2, len, { segments: 12 })), k.translate(alongX(k, hex(k, bs * 3 / 2, bs * 5 / 8)), [len, 0, 0]));
  const bolts = Array.from({ length: nb }, (_, i) => k.rotate(k.translate(bolt, [x1 - len, pitch, 0]), [1, 0, 0], Math.PI / 4 + (i * TAU) / nb));
  return [k.part("cast_paint", side(k, m, s)), k.part("zinc", side(k, k.merge(...bolts), s))];
}

function bearing(c: Ctx, s: number) {
  const k = c.kit, [bore, od, w, ball, x0] = c.arr("rotor.bearing") as number[], n = c.p("rotor.bearing_balls"), e = c.p("fits.edge") / 2, slide = c.p("fits.slide"), [big, , small] = faces(c);
  const pitch = (bore + od) / 4, g = ball / 2 + slide, xm = x0 + w / 2, lip = (ball * 3) / 8, arc = (sgn: number) => Array.from({ length: 7 }, (_, i): Vec2 => { const a = -1 + i / 3; return [pitch + sgn * g * Math.cos(a), xm + g * Math.sin(a)]; });
  const ri = bore / 2 + slide;
  const innerRing = lathe(k, [[ri, x0 + e], [ri + e, x0], [pitch - lip, x0], ...arc(-1), [pitch - lip, x0 + w], [ri + e, x0 + w], [ri, x0 + w - e]], big);
  const outerRing = lathe(k, [[od / 2, x0 + e], [od / 2 - e, x0], [pitch + lip, x0], ...arc(1), [pitch + lip, x0 + w], [od / 2 - e, x0 + w], [od / 2, x0 + w - e]], big);
  const balls = Array.from({ length: n }, (_, i) => k.translate(k.sphere(ball / 2, { segments: small }), [xm, pitch * Math.cos((i * TAU) / n), pitch * Math.sin((i * TAU) / n)]));
  const parts = [k.part("bearing_steel", side(k, k.merge(innerRing, outerRing, ...balls), s))];
  if (s < 0) {      // the free end: a bush on the thinner journal, then the lock washer and the nut
    const [thread, flats, nh, lw] = c.arr("rotor.nut") as number[], dFree = c.arr("rotor.shaft")[2]!, w1 = x0 + w + slide;
    const bush = lathe(k, [[dFree / 2 + slide, x0], [ri - slide, x0], [ri - slide, x0 + w], [dFree / 2 + slide, x0 + w]], big);
    const washer = lathe(k, [[thread / 2 + slide, w1], [(flats / 2) * 7 / 8, w1], [(flats / 2) * 7 / 8, w1 + lw], [thread / 2 + slide, w1 + lw]], big);
    const nut = lathe(k, [[thread / 2 + slide, 0], [flats / 2 - e, 0], [flats / 2, e], [flats / 2, nh - e], [flats / 2 - e, nh], [thread / 2 + slide, nh]], big);
    parts.push(k.part("machined_steel", side(k, k.merge(bush, washer, k.translate(nut, [w1 + lw + slide, 0, 0])), s)));
  } else {          // the drive end: a snap ring (the shaft's groove under it is not drawn)
    const [ring, deep] = c.arr("rotor.snap_ring") as Vec2, d = c.arr("rotor.shaft")[0]!, at = x0 + w + slide * 2;
    parts.push(k.part("machined_steel", lathe(k, [[d / 2 + slide, at], [d / 2 + deep, at], [d / 2 + deep, at + ring - slide * 2], [d / 2 + slide, at + ring - slide * 2]], big)));
  }
  return parts;
}

function bearingHousing(c: Ctx, s: number) {
  const k = c.kit, [od, x0, x1, cover] = c.arr("rotor.bearing_housing") as number[], [, bOD, w, , bx] = c.arr("rotor.bearing") as number[], [f0, f1, fTop, fBot, fW, fb, fy] = c.arr("rotor.housing_foot") as number[], e = c.p("fits.edge"), slide = c.p("fits.slide");
  const shaft = c.arr("rotor.shaft")[0]! / 2 + c.arr("rotor.snap_ring")[1]!, run = c.p("fits.hole"), pocket = c.arr("rotor.shaft_ends")[0]! + e * 2, [bs, head] = c.arr("rotor.cover_bolts") as number[], nb = c.p("rotor.cover_bolt_count"), pitch = (bOD / 2 + od / 2) / 2, rb = bOD / 2 + c.p("fits.hole"), back = bx + w + c.p("fits.hole"), [, , small] = faces(c);
  // open towards the pump, so that it comes off over the bearing; at the drive end the shaft goes through, at the free end a cap
  // the cover: a step down from the body, its face where the bolts sit (at the free end a cap stands out of it)
  const face = s > 0 ? x1 : x1 - e * 6, seam = [[od / 2, face - cover - e], [od / 2 - e * 3, face - cover], [od / 2 - e * 3, face - e], [od / 2 - e * 4, face]] as Vec2[];
  const ring = s > 0
    ? turnX([[rb, x0], [od / 2 - e * 3, x0], [od / 2, x0 + e * 3], ...seam, [shaft + run, x1], [shaft + run, back], [rb, back]])
    : turnX([[rb, x0], [od / 2 - e * 3, x0], [od / 2, x0 + e * 3], ...seam, [pitch - bs * 3 / 2, face], [od / 4, x1], [0, x1], [0, pocket], [rb * 2 / 3, pocket], [rb * 2 / 3, back], [rb, back]]);
  const foot = join(e * 3, block([f0, -fW / 2, -fBot], [f1, fW / 2, -fTop], e), block([f0, -fW / 4, -fTop - e], [f1, fW / 4, -(od / 2 + rb) / 2], e));
  const footHoles = [1, -1].map((q) => rod([(f0 + f1) / 2, q * fy, -fBot - e], [(f0 + f1) / 2, q * fy, -fTop + e], fb / 2 + c.p("fits.hole")));
  const holes = roundX((x, y, z) => Math.max(Math.hypot(y - pitch, z) - bs / 2 - slide, face - cover * 2 - x), nb, Math.PI / 4);
  const nipple = rod([(x0 + x1) / 2, 0, od / 2 - e * 2], [(x0 + x1) / 2, 0, od / 2 + bs / 2], bs);
  const m = solidOf(k, cut(join(c.arr("casing.fillet")[1]!, ring, foot, nipple), 0, ...footHoles, holes), { min: [x0 - e, -od / 2 - e, -fBot - e], max: [x1 + e, od / 2 + e, od / 2 + bs], cell: cover / 3, fine: e / 3 });
  // the bolts of the cover, the two bolts of the foot, the grease nipple
  const coverBolt = k.merge(alongX(k, k.cylinder(bs / 2, cover * 2, { segments: 10 })), k.translate(alongX(k, hex(k, bs * 3 / 2, head / 3)), [cover * 2, 0, 0]));
  const coverBolts = Array.from({ length: nb }, (_, i) => k.rotate(k.translate(coverBolt, [face - cover * 2, pitch, 0]), [1, 0, 0], Math.PI / 4 + (i * TAU) / nb));
  const footBolt = k.merge(k.translate(k.cylinder(fb / 2, fBot - fTop + fb * 2, { segments: small }), [0, 0, -fBot - fb * 2]), k.translate(hex(k, fb * 3 / 2, fb * 5 / 8), [0, 0, -fTop]));
  const footBolts = [1, -1].map((q) => k.translate(footBolt, [(f0 + f1) / 2, q * fy, 0]));
  const grease = k.translate(k.merge(k.cylinder(bs / 2, bs, { segments: 8 }), k.translate(k.sphere(bs / 2, { segments: 10 }), [0, 0, bs * 5 / 4])), [(x0 + x1) / 2, 0, od / 2 + bs / 2]);
  return [k.part("cast_paint", side(k, m, s)), k.part("zinc", side(k, k.merge(...coverBolts, ...footBolts, grease), s))];
}

function couplingHalf(c: Ctx, pump: boolean) {
  const k = c.kit, [od, hubP, hubM, len, gapC, ringW] = c.arr("rotor.coupling") as number[], [deep, , screw] = c.arr("rotor.coupling_shape") as number[], n = c.p("rotor.coupling_claws"), e = c.p("fits.edge"), slide = c.p("fits.slide");
  const [, end] = c.arr("layout.ends") as Vec2, x0 = pump ? end - len : end + gapC, x1 = x0 + len, bore = (pump ? c.arr("rotor.shaft")[1]! : c.arr("motor.shaft_end")[0]!) / 2 + c.p("fits.hole"), hub = (pump ? hubP : hubM) / 2;
  // the pump's half: a hub, then a disc with claws standing towards the motor; the motor's half: a ring with pockets and rubber blocks
  const r0 = pump ? x1 - ringW : x0, r1 = pump ? x1 : x0 + ringW, base = pump ? r0 + ringW - deep : r1 - deep;
  const body = pump
    ? turnX([[bore, x0], [hub - e * 2, x0], [hub, x0 + e * 2], [hub, r0 - e * 3], [hub + e * 3, r0], [od / 2 - e * 2, r0], [od / 2, r0 + e * 2], [od / 2, x1 - e * 2], [od / 2 - e * 2, x1], [bore, x1]])
    : turnX([[bore, x0], [od / 2 - e * 2, x0], [od / 2, x0 + e * 2], [od / 2, r1 - e * 2], [od / 2 - e * 2, r1], [hub + e * 3, r1], [hub, r1 + e * 3], [hub, x1 - e * 2], [hub - e * 2, x1], [bore, x1]]);
  const midR = (hub + od / 2) / 2, ang = Math.PI / n;
  const between = roundX((x, y, z) => { const a = Math.atan2(z, y), r = Math.hypot(y, z); return Math.max(Math.abs(a) * r - (ang * midR) / 2, hub + e - r, pump ? base - x : x - base); }, n, pump ? ang / 2 : -ang / 2);      // open to the outside
  const key: Field = (x, y, z) => Math.max(Math.abs(y) - bore / 4, z - bore * 5 / 4, -z, x0 - e - x, x - x1 - e);
  const m = solidOf(k, cut(body, e / 2, between, key), { min: [x0 - e, -od / 2 - e, -od / 2 - e], max: [x1 + e, od / 2 + e, od / 2 + e], cell: deep / 8, fine: e / 3 });
  if (pump) {
    const shank = k.translate(alongX(k, k.cylinder(screw / 2, ringW, { segments: 10 })), [r0 - screw / 2, midR, 0]), head = k.translate(alongX(k, hex(k, screw * 3 / 2, screw / 2)), [r0 - screw, midR, 0]);
    return [k.part("machined_steel", m), k.part("zinc", Array.from({ length: n }, (_, i) => k.rotate(k.merge(head, shank), [1, 0, 0], (i * TAU) / n + ang)))];
  }
  const block_ = k.translate(alongX(k, k.roundedBox((od / 2 - hub) * 2 / 3 - slide * 2, ang * midR - slide * 2, deep - slide * 2, e, { bevel: e / 2, segments: 3 })), [base + slide, midR, 0]);
  return [k.part("machined_steel", m), k.part("rubber", Array.from({ length: n }, (_, i) => k.rotate(block_, [1, 0, 0], -ang / 2 + (i * TAU) / n)))];
}

function guard(c: Ctx) {
  const k = c.kit, [w, l, x0, up, t] = c.arr("guard.size") as number[], [along, rows] = c.arr("guard.slots") as number[], [slot, band] = c.arr("guard.holes") as number[], [fw, ft, fs] = c.arr("guard.feet") as number[], zf = c.arr("frame.box")[3]! - c.p("layout.shaft_height");
  const R = w / 2, zc = up - R, straight = zc - zf, arc = Math.PI * R, run = 2 * straight + arc, cols = 2 * along + 1, e = c.p("fits.edge");
  // the hood's section unrolled: up one side, over the top, down the other; slots between solid bands at the feet
  const at = (u: number, d: number): Vec2 => { const r = R - d; if (u <= straight) return [r, zf + u]; if (u < straight + arc) { const a = (u - straight) / R; return [r * Math.cos(a), zc + r * Math.sin(a)]; } return [-r, zf + run - u]; };
  const us = [0, band, ...Array.from({ length: 2 * rows - 1 }, (_, i) => band + ((straight - band) * (i + 1)) / (2 * rows)), straight, ...Array.from({ length: 8 }, (_, i) => straight + (arc * (i + 1)) / 9), straight + arc, ...Array.from({ length: 2 * rows - 1 }, (_, i) => straight + arc + ((straight - band) * (i + 1)) / (2 * rows)), run - band, run];
  const slotAt = (i: number, j: number) => i % 2 === 1 && i > 0 && i < cols - 1 && us[j]! >= band && us[j + 1]! <= run - band && j % 2 === 1 && (us[j]! < straight || us[j]! >= straight + arc) && slot > 0;
  const sheet = cellPlate(k, cols, us.length - 1, (i, j) => !slotAt(i, j), (i, j, d) => { const [y, z] = at(us[j]!, d * t); return [x0 + (l * i) / cols, y, z]; });
  // a foot flange each side, screwed down to the frame's cross members
  const feet = [1, -1].map((s) => k.translate(k.box(l, fw, ft, { bevel: e / 2 }), [x0 + l / 2, s * (R + fw / 2), zf]));
  const cross = (c.arr("frame.cross") as number[]).filter((x) => x > x0 && x < x0 + l);
  const screws = [1, -1].flatMap((s) => cross.map((x) => k.translate(hex(k, fs * 3 / 2, fs / 2), [x, s * (R + fw / 2), zf + ft])));
  // its two ends folded out into a hem, so that the sheet shows its thickness and has no cutting edge
  const hem = t * 4, hems = [x0, x0 + l - t * 2].map((xe) => cellPlate(k, 1, us.length - 1, () => true, (i, j, d) => { const [y, z] = at(us[j]!, -hem + d * (hem - t)); return [xe + i * t * 2, y, z]; }));
  return [k.part("guard_paint", sheet, ...hems, ...feet), k.part("zinc", screws)];
}

function flushPipes(c: Ctx) {
  const k = c.kit, [od, id, crossH, bend, fit] = c.arr("pipes.flush") as number[], [coverD, , x0, x1] = c.arr("rotor.seal_cover") as number[], top = c.arr("casing.volute")[1]! + c.arr("casing.volute")[3]!, [, ventH] = c.arr("casing.vent") as Vec2, [, , small] = faces(c);
  const xm = (x0 + x1) / 2, z1 = top + ventH + crossH, portTop = coverD / 2 + fit / 3, tee = fit * 2;
  const hoses: Mesh[] = [], fittings: Mesh[] = [];
  for (const s of [1, -1]) {
    hoses.push(pipe(k, bends([[s * tee, 0, z1], [s * (xm - bend), 0, z1], [s * xm, 0, z1 - bend], [s * xm, 0, portTop + fit]], bend, 6), od / 2, id / 2, small / 2));
    fittings.push(k.translate(hex(k, fit, fit), [s * xm, 0, portTop]), k.translate(alongX(k, hex(k, fit, fit)), [s * tee - (s > 0 ? 0 : fit), 0, z1]));
  }
  // the riser from the vent on the crown, and the tee on it, reaching into the unions of both hoses
  const riser = k.translate(k.cylinder(fit / 3, crossH + fit / 2, { segments: small }), [0, 0, top + ventH]);
  const teeBody = k.translate(alongX(k, k.cylinder(fit / 2, 2 * tee, { segments: small })), [-tee, 0, z1]);
  return [k.part("braid", hoses), k.part("zinc", fittings, riser, teeBody)];
}

/** A plate across X, its outline [y, z], from x0 to x1. */
const plateAcross = (k: Kit, o: Vec2[], x0: number, x1: number, e: number) => k.translate(alongX(k, k.extrude(o.map(([y, z]): Vec2 => [-z, y]), x1 - x0, { bevel: e })), [x0, 0, 0]);
/** A plate along X (a section [x, z] pushed along Y from y0 to y1). */
const plateAlong = (k: Kit, o: Vec2[], y0: number, y1: number, e: number) => k.translate(k.rotate(k.extrude(o, y1 - y0, { bevel: e }), [1, 0, 0], Math.PI / 2), [0, y1, 0]);

function frame(c: Ctx) {
  const k = c.kit, [xa, xb, W, H] = c.arr("frame.box") as number[], [fl, web, ft] = c.arr("frame.channel") as number[], zb = -c.p("layout.shaft_height"), top = zb + H, e = c.p("fits.edge") / 2, s0 = c.p("fits.slide"), [, , small] = faces(c);
  const steel: Mesh[] = [], bolts: Mesh[] = [], yi = W / 2 - web, both = (m: Mesh) => [m, k.mirrorY(m)];
  // the two sides: channels, the flat web outside and the flanges turned in
  steel.push(...both(plateAcross(k, [[W / 2, zb], [W / 2 - fl, zb], [W / 2 - fl, zb + ft], [yi, zb + ft], [yi, top - ft], [W / 2 - fl, top - ft], [W / 2 - fl, top], [W / 2, top]], xa, xb, e)));
  // the ends and the cross members, between the flanges, level with the top
  const tEnd = c.p("frame.end_plate"), [ch, cf, cw, cft] = c.arr("frame.cross_section") as number[], inside = W / 2 - fl - s0;
  for (const x of [xa, xb - tEnd]) steel.push(k.translate(k.box(tEnd, 2 * inside, H, { bevel: e }), [x + tEnd / 2, 0, zb]));
  for (const x of c.arr("frame.cross") as number[]) steel.push(plateAlong(k, [[x - cf / 2, top - ch], [x + cf / 2, top - ch], [x + cf / 2, top - ch + cft], [x - cf / 2 + cw, top - ch + cft], [x - cf / 2 + cw, top - cft], [x + cf / 2, top - cft], [x + cf / 2, top], [x - cf / 2, top]], -inside, inside, e));
  // lugs of the floor bolts, each with two gussets, and the bolts, set in the floor, with their nuts
  const [rows, fromEnd, apart, bd] = c.arr("frame.floor_bolts") as number[], [over, lugL, lugT, gus] = c.arr("frame.lugs") as number[], floor = zb;
  for (let x = xa + fromEnd; x <= xb - fromEnd + e; x += apart) {
    const lug = k.translate(k.box(lugL, over / 2 - W / 2, lugT, { bevel: e }), [x, (W / 2 + over / 2) / 2, zb]);
    const gussets = [1, -1].map((q) => plateAcross(k, [[W / 2, zb + lugT], [over / 2 - lugT, zb + lugT], [W / 2, zb + lugT + gus]], x + q * (lugL / 2 - lugT / 2) - lugT / 4, x + q * (lugL / 2 - lugT / 2) + lugT / 4, e));
    steel.push(...[lug, ...gussets].flatMap(both));
    for (const sy of [1, -1]) bolts.push(k.translate(k.cylinder(bd / 2, zb + lugT + bd - floor, { segments: small }), [x, (sy * rows) / 2, floor]), k.translate(hex(k, bd * 3 / 2, bd * 4 / 5), [x, (sy * rows) / 2, zb + lugT]));
  }
  // shelves under the pump's feet, each on four ribs, and the bolts through the feet
  const [shL, shW, shT] = c.arr("frame.shelves") as number[], [r1, r2, rt] = c.arr("frame.shelf_ribs") as number[];
  steel.push(...both(k.translate(k.box(shL, shW, shT, { bevel: e }), [0, W / 2 + shW / 2, top - shT])));
  for (const x of [-r2, -r1, r1, r2]) steel.push(...both(plateAcross(k, [[W / 2, zb + ft], [W / 2 + shW / 3, zb + ft], [W / 2 + shW - e * 2, top - shT - shW / 2], [W / 2 + shW - e * 2, top - shT], [W / 2, top - shT]], x - rt / 2, x + rt / 2, e)));
  const [, , footT, footY, footApart, footHole] = c.arr("casing.feet") as number[], footBolt = (d: number, below: number, above: number) => k.merge(k.translate(k.cylinder(d / 2, below + above + d, { segments: small }), [0, 0, -below]), k.translate(hex(k, d * 3 / 2, d * 3 / 4), [0, 0, above]), k.translate(k.rotate(hex(k, d * 3 / 2, d * 3 / 4), [1, 0, 0], Math.PI), [0, 0, -below]));
  for (const sx of [1, -1]) for (const sy of [1, -1]) bolts.push(k.translate(footBolt(footHole - 2 * c.p("fits.hole"), shT, footT), [(sx * footApart) / 2, sy * footY, top]));
  // the motor's beams, hollow sections closed at their ends, and stools, and the bolts through its feet
  const [bw, bh, bt, blen] = c.arr("frame.beams") as number[], [sq, st, pw, pl, pt] = c.arr("frame.stools") as number[], [across, apartM, first] = c.arr("motor.feet") as number[];
  const shoulder = c.p("motor.start") + c.arr("motor.shaft_end")[1]!, holes = [shoulder + first, shoulder + first + apartM], sh = -c.p("motor.shaft_height") - (top + bh);
  const beam = solidOf(k, cut(block([-bw / 2, -blen / 2, 0], [bw / 2, blen / 2, bh], e * 2), 0, block([-bw / 2 + bt, -blen / 2 + bt, bt], [bw / 2 - bt, blen / 2 - bt, bh - bt], 0)), { min: [-bw / 2 - e, -blen / 2 - e, -e], max: [bw / 2 + e, blen / 2 + e, bh + e], cell: bt / 2, fine: e });
  const stool = solidOf(k, cut(join(0, block([-pl / 2, -pw / 2, 0], [pl / 2, pw / 2, pt], e * 2), block([-sq / 2, -sq / 2, pt - e], [sq / 2, sq / 2, sh - pt + e], e * 2), block([-pl / 2, -pw / 2, sh - pt], [pl / 2, pw / 2, sh], e * 2)), 0, block([-sq / 2 + st, -sq / 2 + st, pt], [sq / 2 - st, sq / 2 - st, sh - pt], 0)), { min: [-pl / 2 - e, -pw / 2 - e, -e], max: [pl / 2 + e, pw / 2 + e, sh + e], cell: st / 2, fine: e });
  const motorFoot = c.arr("motor.foot") as number[];
  for (const x of holes) { steel.push(k.translate(beam, [x, 0, top])); for (const sy of [1, -1]) { steel.push(k.translate(stool, [x, (sy * across) / 2, top + bh])); bolts.push(k.translate(footBolt(motorFoot[4]! - 2 * c.p("fits.hole"), pt, motorFoot[3]!), [x, (sy * across) / 2, top + bh + sh])); } }
  return [k.part("frame_paint", steel), k.part("bolt_steel", bolts)];
}
