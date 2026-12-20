// What makes the engine a set: the welded frame, the generator and the coupling, the turbochargers and the charge air cooler at the free end,
// the exhaust pipes along the rows, the oil cooler, the water pumps, the pipes, filters and gauges, and the plant's platform along the left row.
// Sizes: params/set.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bends, hex, pierced, pipe, turned } from "../../../generator/skin.ts";
import { type C, LEFT, blockEnds, cylinders, deckOf, flywheelAt, freeEnd, mirrorX, range } from "./lib/engine-bank.ts";
import { alongY, barY, nut, piercedY, rect, turnedY } from "./lib/engine-shapes.ts";

const GAP = (c: C) => c.p("fits.gap");
/** Where along y the parts of the set begin: from the free end, as the facts measure. */
const at = (c: C, fromFree: number) => freeEnd(c) + fromFree;
const box = (c: C, a: Vec3, b: Vec3, bevel = 0): Mesh => c.kit.translate(c.kit.box(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]), { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2], b[2])]);
/** A plate in the plane of y and z, `t` thick from x on outward (or inward, t < 0), with holes. */
function plateX(c: C, outline: Vec2[], holes: Vec2[][], x: number, t: number): Mesh {
  const k = c.kit, m = pierced(k, outline, holes, Math.abs(t), GAP(c));
  return k.translate(k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [t > 0 ? x : x + t, 0, 0]);
}

// ---- base frame: girders under the engine with ribs that carry a wide top flange, plated sides with windows under the generator
function frame(c: C): Part[] {
  const k = c.kit, g = GAP(c), W = c.p("set.width"), top = c.p("frame.top"), [pl, ft, bt] = c.arr("frame.plates") as number[], girder = c.p("frame.girder") / 2, [bw0, bw1] = c.arr("frame.bottom") as number[];
  const y0 = freeEnd(c), y1 = y0 + c.p("set.length"), split = at(c, c.arr("coupling.span")[1]!), gen = c.p("generator.width") / 2 + g, [ribAt, ribLow] = c.arr("frame.ribs") as number[];
  const steel: Mesh[] = [];
  for (const s of [-1, 1]) {
    const m = (x: number) => s * x, flat = (x0: number, x1: number, a: number, b: number, z0: number, z1: number) => box(c, [m(x0), a, z0], [m(x1), b, z1], g);
    // top flange: wide under the engine, narrow beside the generator's lower half
    steel.push(flat(girder - pl, W / 2, y0, split, top - ft, top), flat(gen, W / 2, split, y1, top - ft, top));
    // under the engine: the girder and its bottom flange
    steel.push(flat(girder - pl, girder, y0, split, bt, top - ft), flat(girder - bw0, girder + bw0 - pl, y0, split, 0, bt));
    // beside the generator: the plated side with its windows, and its bottom flange (cross members: below)
    const n = c.p("frame.window_count"), [wh, wr, wz] = c.arr("frame.windows") as number[], span = y1 - split, step = span / n, side: Vec2[] = [[split, bt], [y1, bt], [y1, top - ft], [split, top - ft]];
    const holes = range(n).map((i) => rect(k, split + step * (i + 0.5), wz, step - c.p("frame.web"), wh, wr, 6));
    steel.push(plateX(c, side, holes, m(W / 2), -s * pl), flat(W / 2 - bw1, W / 2, split, y1, 0, bt));
    // ribs that slant from low on the girder up to the flange's edge; none where the oil cooler lies
    const [o0, o1] = c.arr("oil_cooler.span") as number[], free = (y: number) => s < 0 || y < at(c, o0) - ribAt / 2 || y > at(c, o1) + ribAt / 2;
    for (let y = y0 + ribAt / 2; y < split - pl * 2; y += ribAt) if (free(y)) steel.push(alongY(k, [[m(girder), ribLow], [m(girder), top - ft], [m(W / 2 - g * 4), top - ft], [m(girder + pl), ribLow]], y - pl / 2, y + pl / 2, g));
  }
  // ends, the plate across where the generator begins, the floor of the sump, cross members under the generator
  const across = (y: number, t: number, x: number, z0: number, z1: number) => box(c, [-x, y, z0], [x, y + t, z1], g);
  const sump = at(c, c.arr("cooler.size")[0]!) + g;
  steel.push(across(y0, pl, girder - pl, bt, ribLow), across(sump, pl, girder - pl, bt, top - ft), across(y1 - pl, pl, W / 2 - pl, bt, top - ft), across(split - pl, pl, W / 2 - pl, bt, top - ft), box(c, [-(girder - pl), sump, 0], [girder - pl, split - pl, bt], g));
  for (const q of [1, 2]) steel.push(across(split + ((y1 - split) * q) / 3, pl * 2, W / 2 - pl, 0, bt * 4));
  // cross members between the girders under each of the engine's bulkheads, where its weight comes down
  const pitch = c.p("place.pitch");
  for (const y of [cylinders(c)[0]! - pitch / 2, ...cylinders(c).map((v) => v + pitch / 2)]) steel.push(across(y - pl / 2, pl, girder - pl, bt, top - ft));
  return [k.part("frame_paint", steel)];
}

// ---- generator: a plain box with a slanted hood toward the engine, air grilles, a terminal box and a bearing at its far end
function generator(c: C): Part[] {
  const k = c.kit, g = GAP(c), [gl, gw, gt] = [c.p("generator.length"), c.p("generator.width"), c.p("generator.top")], y0 = at(c, c.arr("coupling.span")[1]!), y1 = y0 + gl, low = c.p("frame.top") - c.p("generator.sink");
  const [hood, hoodLow] = c.arr("generator.hood") as number[], r = c.p("generator.corner"), ring = (y: number, z1: number): Vec3[] => k.roundedRectOutline(gw, z1 - low, r, 8).map(([x, z]): Vec3 => [x, y, low + (z1 - low) / 2 + z]);
  const body = k.loft([ring(y0 + g, hoodLow), ring(y0 + hood, gt), ring(y1, gt)]);
  const grilles: Mesh[] = [], [gwid, ghig, gz, slat] = c.arr("generator.grilles") as number[], n = Math.round(ghig / slat / 2);
  for (const s of [-1, 1]) for (const yc of [y0 + gl / 3, y0 + (gl * 2) / 3]) {
    grilles.push(box(c, [s * (gw / 2 - g), yc - gwid / 2, gz - ghig / 2], [s * (gw / 2 + g * 2), yc + gwid / 2, gz + ghig / 2]));
    for (let i = 0; i < n; i++) grilles.push(box(c, [s * (gw / 2 + g * 2), yc - gwid / 2 + slat, gz - ghig / 2 + slat * (2 * i + 1)], [s * (gw / 2 + g * 2 + slat), yc + gwid / 2 - slat, gz - ghig / 2 + slat * (2 * i + 1) + slat / 2]));
  }
  // terminal box on the far end, cables in from below
  const [tx, tz, tw, th, td] = c.arr("generator.terminal_box") as number[], tb: Mesh[] = [box(c, [tx - tw / 2, y1, tz], [tx + tw / 2, y1 + td, tz + th], g * 4)];
  const [lidRim, boltF] = c.arr("generator.lid") as number[], bolts = 6;
  tb.push(box(c, [tx - tw / 2 - lidRim, y1 + td, tz - lidRim], [tx + tw / 2 + lidRim, y1 + td + lidRim, tz + th + lidRim], g * 2));
  for (let i = 0; i < bolts; i++) for (const zz of [tz - lidRim / 2, tz + th + lidRim / 2]) tb.push(k.translate(k.rotate(nut(k, boltF, boltF / 2), [1, 0, 0], -Math.PI / 2), [tx - tw / 2 + (tw * (i + 0.5)) / bolts, y1 + td + lidRim, zz]));
  const [glD, glL] = c.arr("generator.glands") as number[];
  for (const q of [-1, 0, 1]) tb.push(k.translate(k.rotate(k.cylinder(glD / 2, glL, { segments: 20, bevel: g }), [1, 0, 0], Math.PI), [tx + q * tw / 4, y1 + td / 2, tz]));
  // the three cables out of the glands, down into the floor
  const cables = [-1, 0, 1].map((q) => k.translate(k.cylinder(c.p("generator.cable") / 2, tz - glL + g, { segments: 12 }), [tx + q * tw / 4, y1 + td / 2, -g]));
  // bearing at the far end, shaft at the crankshaft's height
  const [bd, bl] = c.arr("generator.bearing") as number[], zc = c.p("place.crank");
  const bearing = turnedY(k, [[0, 0], [bd / 2, 0], [bd / 2, bl - g * 4], [bd / 2 - g * 4, bl], [0, bl]], [0, y1, zc], 48);
  const eyes = [-1, 1].flatMap((s) => [y0 + hood + gl / 8, y1 - gl / 8].map((y) => k.translate(k.rotate(k.tube(c.p("generator.eye"), c.p("generator.eye") / 2, c.p("generator.eye") / 2, { segments: 16 }), [0, 1, 0], Math.PI / 2), [s * gw / 3 - c.p("generator.eye") / 4, y, gt - c.p("generator.eye") / 4])));
  const plate = box(c, [gw / 2, y0 + gl / 2 - c.p("generator.eye") * 2, gz + ghig / 2 + c.p("generator.eye")], [gw / 2 + g * 2, y0 + gl / 2 + c.p("generator.eye") * 2, gz + ghig / 2 + c.p("generator.eye") * 3]);
  const [fo, fl, fth, fweb, ff] = c.arr("generator.feet") as number[], ft0 = c.p("frame.top"), feet: Mesh[] = [], nuts: Mesh[] = [];
  for (const s of [-1, 1]) for (const y of [y0 + hood + fl, (y0 + hood + y1) / 2, y1 - fl]) {
    feet.push(box(c, [s * (gw / 2 - g), y - fl / 2, ft0], [s * (gw / 2 + fo), y + fl / 2, ft0 + fth], g), alongY(k, [[s * (gw / 2 - g), ft0 + fth], [s * (gw / 2 + fo - g * 4), ft0 + fth], [s * (gw / 2 - g), ft0 + fth + fweb]], y - fth / 4, y + fth / 4, 0));
    for (const q of [-1, 1]) nuts.push(k.translate(nut(k, ff, ff / 2), [s * (gw / 2 + fo / 2 + g), y + q * fl / 3, ft0 + fth]));
  }
  return [k.part("gen_paint", body, bearing, ...eyes, ...tb, ...feet), k.part("grille", grilles, plate), k.part("fitting", nuts), k.part("rubber", cables)];
}

// ---- coupling: a flexible coupling on the flywheel, under a guard
function coupling(c: C): Part[] {
  const k = c.kit, g = GAP(c), [s0, s1] = c.arr("coupling.span") as number[], y0 = at(c, s0), y1 = at(c, s1), zc = c.p("place.crank"), [hd, fd, fl, ed] = c.arr("coupling.parts") as number[];
  const steel = turnedY(k, [[0, 0], [fd / 2, 0], [fd / 2, fl], [hd / 2, fl], [hd / 2, y1 - y0 - g * 2], [0, y1 - y0 - g * 2]], [0, y0 + g, zc], 48);
  const elements = range(12).map((i) => { const a = (i / 12) * 2 * Math.PI; return barY(k, ed / 2, y0 + fl + g, y0 + fl + ed * 2, ((fd + hd) / 4) * Math.cos(a), zc + ((fd + hd) / 4) * Math.sin(a), 12, g); });
  // the guard: a sheet hood over it, down to the frame
  const [gr, gs] = c.arr("coupling.guard") as number[], top = c.p("frame.top");
  const arch = (r: number): Vec2[] => [...range(13).map((i): Vec2 => { const a = (i / 12) * Math.PI; return [r * Math.cos(a), zc + r * Math.sin(a)]; }), [-r, top + g], [r, top + g]];
  const sheet = alongY(k, [[gr, top + g], ...arch(gr).slice(0, 13), [-gr, top + g], [-gr + gs, top + g], ...arch(gr - gs).slice(0, 13).reverse(), [gr - gs, top + g]], flywheelAt(c) - g, y1 - g);
  return [k.part("forged", steel), k.part("rubber", elements), k.part("guard_yellow", sheet)];
}

// ---- turbochargers: round open mouths toward the free end, the turbine behind; the gas leaves on top
function turbos(c: C): Part[] {
  const k = c.kit, g = GAP(c), [x, z] = c.arr("turbo.place") as number[], [d1, l1] = c.arr("turbo.front") as number[], [d2, l2] = c.arr("turbo.back") as number[], mouth = c.p("turbo.inlet"), [lip, depth, hub] = c.arr("turbo.mouth") as number[];
  const y0 = freeEnd(c), R = d1 / 2, r = d2 / 2, m = mouth / 2, [bandW, bandT] = c.arr("turbo.bands") as number[], blades = c.p("turbo.blades"), bars = c.p("turbo.bars");
  // the compressor's housing: a bell mouth with a bolted ring, the drum, two clamp bands
  const prof: Vec2[] = [[0, depth], [m, depth], [m, lip * 2], [m + lip * 2, 0], [R - lip, 0], [R, lip], [R, l1 - lip], [R - lip, l1 - lip / 2], [0, l1 - lip / 2]];
  const bands = (s: number) => [bandW * 2, l1 - bandW * 3].map((y) => turnedY(k, [[R - g, 0], [R + bandT, 0], [R + bandT, bandW], [R - g, bandW]], [s * x, y0 + y, z], 32));
  const ringBolts = (s: number) => range(8).map((i) => { const a = ((i + 0.5) / 8) * 2 * Math.PI, q = m + lip * 3; return k.translate(k.rotate(nut(k, lip, lip / 2), [1, 0, 0], Math.PI / 2), [s * x + q * Math.cos(a), y0, z + q * Math.sin(a)]); });
  // the compressor wheel in the throat, and the guard across the mouth
  const wheel = (s: number) => [turnedY(k, [[0, -hub], [hub / 6, -hub], [hub / 2, -lip], [hub / 2, 0], [0, 0]], [s * x, y0 + depth, z], 24),
    ...range(blades).map((i) => { const a = (i / blades) * 2 * Math.PI, w = m - hub / 2 - g * 4; return k.translate(k.rotate(k.rotate(k.translate(k.box(w, lip / 3, hub / 2), [hub / 2 + w / 2 - g, 0, 0]), [1, 0, 0], Math.PI / 2 - Math.PI / 5), [0, 1, 0], a), [s * x, y0 + depth - g, z]); })];
  const guard = (s: number) => range(bars).flatMap((i) => { const q = (i - (bars - 1) / 2) * ((m * 2) / bars), h = Math.sqrt(m * m - q * q) - g; return [box(c, [s * x + q - lip / 8, y0 + lip * 3, z - h], [s * x + q + lip / 8, y0 + lip * 3 + lip / 4, z + h]), box(c, [s * x - h, y0 + lip * 3 + lip / 4, z + q - lip / 8], [s * x + h, y0 + lip * 3 + lip / 2, z + q + lip / 8])]; });
  // the turbine casing, its bolted joint, and the gas outlet on top: open, with a flange for the exhaust duct
  const od = c.p("turbo.outlet"), oh = c.p("set.height") - z, ow = c.p("exhaust.wall");
  const outlet = (s: number) => k.translate(turned(k, [[0, 0], [od / 2, 0], [od / 2, oh - lip * 2], [od / 2 + lip * 2, oh - lip * 2], [od / 2 + lip * 2, oh], [od / 2 - ow, oh], [od / 2 - ow, oh / 2], [0, oh / 2]], 32), [s * x, y0 + l1 + l2 / 2, z]);
  const outletBolts = (s: number) => range(8).map((i) => { const a = ((i + 0.5) / 8) * 2 * Math.PI; return k.translate(nut(k, lip, lip / 2), [s * x + (od / 2 + lip) * Math.cos(a), y0 + l1 + l2 / 2 + (od / 2 + lip) * Math.sin(a), z + oh]); });
  const bolts = (s: number) => range(12).map((i) => { const a = (i / 12) * 2 * Math.PI; return k.translate(k.rotate(nut(k, lip, lip / 2), [1, 0, 0], -Math.PI / 2), [s * x + (r + lip / 2) * Math.cos(a), y0 + l1 + lip, z + (r + lip / 2) * Math.sin(a)]); });
  const back: Vec2[] = [[0, 0], [r + lip, 0], [r + lip, lip * 2], [r, lip * 2], [r, l2 - lip], [r - lip * 2, l2 + lip], [0, l2 + lip]];
  return [
    k.part("aux_paint", [-1, 1].flatMap((s) => [turnedY(k, prof, [s * x, y0, z], 48), ...bands(s)])),
    k.part("cast_iron", [-1, 1].flatMap((s) => [turnedY(k, back, [s * x, y0 + l1 - lip, z], 48), outlet(s), ...bolts(s), ...outletBolts(s)])),
    k.part("machined", [-1, 1].flatMap((s) => wheel(s))),
    k.part("fitting", [-1, 1].flatMap((s) => [...guard(s), ...ringBolts(s)])),
  ];
}

// ---- charge air cooler under them, on its brackets, with the ducts up into the turbochargers
function cooler(c: C): Part[] {
  const k = c.kit, g = GAP(c), [cl, cw, ch] = c.arr("cooler.size") as number[], [x, z] = c.arr("turbo.place") as number[], top = z - c.arr("turbo.front")[0] / 2 - c.p("cooler.duct"), y0 = freeEnd(c);
  const [lid, legW] = c.arr("cooler.parts") as number[], body = box(c, [-cw / 2 + lid, y0, top - ch], [cw / 2 - lid, y0 + cl, top], g * 4);
  const boxes = [-1, 1].map((s) => box(c, [s * (cw / 2 - lid), y0 + lid, top - ch + lid], [s * cw / 2, y0 + cl - lid, top - lid], g * 8));
  const ducts = [-1, 1].map((s) => k.translate(k.cylinder(c.p("turbo.inlet") / 3, c.p("cooler.duct") + lid, { segments: 32 }), [s * x, y0 + cl / 2, top - lid]));
  // legs under its water boxes, outside the water pumps; the back ones in front of the gear case
  const back = blockEnds(c)[0] - c.p("gears.free") - legW;
  const legs = [-1, 1].flatMap((s) => [y0 + legW, back].map((y) => box(c, [s * (cw / 2 - legW), y - legW / 2, c.p("frame.top")], [s * cw / 2, y + legW / 2, top - ch + lid])));
  // the cooled air goes on through a short square duct into the receiver in the V, the tray's hollow foot; a flange where it is bolted on
  const [fw, f0, f1] = c.arr("tray.foot") as number[], tw = c.p("tray.wall"), ty = y0 + c.arr("tray.span")[0]!, rim = c.p("cooler.flange");
  // (it enters the block's slot under the tray a gap off the slot's floor; its flange is at the cooler, in front of the block)
  const ring = (o: number) => [[-fw / 2 - o, f0 + g - o], [fw / 2 + o, f0 + g - o], [fw / 2 + o, f1 + o], [-fw / 2 - o, f1 + o]] as Vec2[], inner = rect(k, 0, (f0 + f1) / 2, fw - 2 * tw, f1 - f0 - 2 * tw, tw);
  const duct = [piercedY(k, ring(0), [inner], y0 + cl - lid, ty - g), piercedY(k, ring(rim), [inner], y0 + cl, y0 + cl + tw, g)];
  return [k.part("aux_paint", body, ...boxes, ...ducts, ...legs, ...duct)];
}

// ---- exhaust pipes: one along each row, jointed halfway, a short branch from each head, rising at the free end into its turbine
function exhaust(c: C, s: number): Part[] {
  const k = c.kit, g = GAP(c), [d, x, z] = c.arr("exhaust.pipe") as number[], wall = c.p("exhaust.wall"), ys = cylinders(c), pitch = c.p("place.pitch"), [tx, tz] = c.arr("turbo.place") as number[];
  const turbine = freeEnd(c) + c.arr("turbo.front")[1] + c.arr("turbo.back")[1] / 2, [hx] = c.arr("head.size") as number[], [fw, fh, ft, fz] = c.arr("head.flange") as number[];
  // the rise: out beside the covers on a slant, up, and in at the turbine's outer side, square to it, where it is bolted on; bends no
  // tighter than the pipe allows, none running into the next. The pipe along the row ends at the generator's end in a dished end.
  const rt = c.arr("turbo.back")[0] / 2 + g, wide = tx + rt + c.p("exhaust.bend") + d / 2, r = c.p("exhaust.bend"), q = c.p("exhaust.segments");
  const end = ys.at(-1)! + pitch / 2, half = (ys[0]! + end) / 2, rise = bends([[x, half, z], [x, turbine, z], [wide, turbine, z + wide - x], [wide, turbine, tz], [tx + rt + wall, turbine, tz]], r, q / 3);
  // the dished end a shell as thick as the pipe's wall: out over the outer dish, back under the inner one
  const dishOf = (r: number, h: number): Vec2[] => range(q / 4 + 1).map((i): Vec2 => { const a = (i / (q / 4)) * (Math.PI / 2); return [r * Math.cos(a), wall * 2 + h * Math.sin(a)]; });
  const dish: Vec2[] = [[d / 2 - wall, 0], [d / 2, 0], ...dishOf(d / 2, d / 4), ...dishOf(d / 2 - wall, d / 4 - wall).reverse()];
  const parts = [pipe(k, [[x, end, z], [x, half, z]], d / 2, d / 2 - wall, q), pipe(k, rise, d / 2, d / 2 - wall, q), turnedY(k, dish, [x, end - g, z], q)];
  const [bf, bh] = c.arr("exhaust.bolts") as number[], nb = c.p("exhaust.bolt_count"), ring = (y: number, face: number) => range(nb).map((i) => { const a = ((i + 0.5) / nb) * 2 * Math.PI; return k.translate(k.rotate(nut(k, bf, bh), [1, 0, 0], -face * Math.PI / 2), [x + (d / 2 + (wall * 3) / 2) * Math.cos(a), y, z + (d / 2 + (wall * 3) / 2) * Math.sin(a)]); });
  const fr = d / 2 + wall * 3, zj = (z + wide - x + tz) / 2;
  const upright = [k.translate(turned(k, [[0, -wall], [fr, -wall], [fr, wall], [0, wall]], q), [wide, turbine, zj]),
    ...range(nb).map((i) => { const a = ((i + 0.5) / nb) * 2 * Math.PI; return k.translate(nut(k, bf, bh), [wide + (d / 2 + (wall * 3) / 2) * Math.cos(a), turbine + (d / 2 + (wall * 3) / 2) * Math.sin(a), zj + wall]); })];
  const flanges = [barY(k, fr, half - wall, half + wall, x, z, q, g), ...ring(half + wall, 1), ...ring(half - wall, -1), ...upright];
  // branches: from the head's outlet, square to its face, into the pipe's side
  const b = c.p("place.bank"), n: Vec3 = [Math.cos(b), 0, -Math.sin(b)], deck = deckOf(c), zc = c.p("place.crank");
  const face: Vec3 = [(hx / 2 + ft) * Math.cos(b) + (deck + fz) * Math.sin(b), 0, zc - (hx / 2 + ft) * Math.sin(b) + (deck + fz) * Math.cos(b)];
  const reach = (x - d / 2 + wall - face[0]) / n[0], bd = c.p("exhaust.branch");
  // each branch with a bolted joint halfway, so that it reads as a pipe of its own between head and exhaust pipe
  const joint = turned(k, [[0, reach / 2 - wall * 2], [bd / 2 + wall * 2, reach / 2 - wall * 2], [bd / 2 + wall * 2, reach / 2 + wall * 2], [0, reach / 2 + wall * 2]], (q * 2) / 3);
  for (const y of ys) {
    parts.push(k.translate(k.rotate(k.rotate(pierced(k, k.roundedRectOutline(fh, fw, bd / 4, 3), [], ft, g), [0, 0, 1], 0), [0, 1, 0], Math.PI / 2 + b), [face[0], y, face[2]]));
    parts.push(k.translate(k.rotate(k.merge(k.cylinder(bd / 2, reach, { segments: (q * 2) / 3 }), joint), [0, 1, 0], Math.PI / 2 + b), [face[0], y, face[2]]));
  }
  const m = k.merge(parts, flanges);
  return [k.part("exhaust_paint", s === LEFT ? m : mirrorX(m))];
}

// ---- oil cooler: a drum in the frame's bay under the left row's doors
function oilCooler(c: C): Part[] {
  const k = c.kit, g = GAP(c), [d, x, z] = c.arr("oil_cooler.drum") as number[], [s0, s1] = c.arr("oil_cooler.span") as number[], y0 = at(c, s0), y1 = at(c, s1), [fl, cap] = c.arr("oil_cooler.ends") as number[];
  const shell = turnedY(k, [[0, -cap], [d / 3, -cap], [d / 2 - fl, -fl], [d / 2 + fl, -fl], [d / 2 + fl, fl], [d / 2, fl], [d / 2, y1 - y0 - fl], [d / 2 + fl, y1 - y0 - fl], [d / 2 + fl, y1 - y0 + fl], [d / 2 - fl, y1 - y0 + fl], [d / 3, y1 - y0 + cap], [0, y1 - y0 + cap]], [x, y0, z], 48);
  // it hangs on two brackets, each a plate welded under the frame's top flange and against its girder, out round the drum's upper half
  const under = c.p("frame.top") - (c.arr("frame.plates")[1] as number) - g, girder = c.p("frame.girder") / 2 + g;
  const saddles = [y0 + (y1 - y0) / 5, y1 - (y1 - y0) / 5].map((y) => alongY(k, [[girder, z - d / 3], [x, z - d / 3], [x + d / 2 + fl, z], [x + d / 2 + fl, under], [girder, under]], y - fl, y + fl, g));
  const stubs = [y0 + fl * 4, y1 - fl * 4].map((y) => k.translate(k.cylinder(d / 6, d / 2 + fl, { segments: 20, bevel: g }), [x, y, z]));
  return [k.part("aux_paint", shell, ...saddles, ...stubs)];
}

// ---- water pumps at the free end, low on the gear case, drawing in at their front
/** The front of the gear case at the free end, where the water pumps sit. */
const gearFront = (c: C) => blockEnds(c)[0] - c.p("gears.free");
function waterPumps(c: C): Part[] {
  const k = c.kit, g = GAP(c), [d, l, x, z] = c.arr("water.pumps") as number[], y = gearFront(c) - l - g;
  const one = (s: number) => [turnedY(k, [[0, 0], [d / 3, 0], [d / 2, d / 6], [d / 2, l - g * 4], [d / 2 - g * 4, l], [0, l]], [s * x, y, z], 40), k.translate(k.cylinder(d / 5, d / 2 + d / 8, { segments: 20, bevel: g }), [s * x, y + l / 2, z])];
  return [k.part("aux_paint", one(-1), one(1))];
}

// ---- pipes, filters and gauges
function pipesAndFilters(c: C): Part[] {
  const k = c.kit, g = GAP(c), fe = freeEnd(c), [wd, wall] = c.arr("water.pipe") as number[], [xo, zi, zo] = c.arr("pipes.water") as number[], [pd, pl, px, pz] = c.arr("water.pumps") as number[], fl = c.p("water.flange");
  const [cl, cw, ch] = c.arr("cooler.size") as number[], lid = c.arr("cooler.parts")[0] as number, cool = c.arr("turbo.place")[1] - c.arr("turbo.front")[0] / 2 - c.p("cooler.duct") - ch;
  const pumpY = gearFront(c) - pl - g, steel: Mesh[] = [], paint: Mesh[] = [], dark: Mesh[] = [], faces: Mesh[] = [];
  const flange = (p: Vec3) => k.translate(k.rotate(k.tube(wd / 2 + fl, wd / 2 - wall, fl / 2, { segments: 24 }), [1, 0, 0], -Math.PI / 2), [p[0], p[1], p[2]]);
  for (const s of [-1, 1]) {
    // in: low at the free end, up and straight into the pump's eye; out: higher, from the free end up into the cooler's water box
    const bottom = c.arr("frame.plates")[2] as number, up = (p: Vec3) => k.translate(k.tube(wd / 2 + fl, wd / 2 - wall, fl / 2, { segments: 24 }), p);
    const inWay = bends([[s * px, fe + wd * 2, 0], [s * px, fe + wd * 2, pz], [s * px, pumpY - g, pz]], wd, 6);
    const outWay: Vec3[] = [[s * xo, fe + cl / 3, bottom + g], [s * xo, fe + cl / 3, cool - g]];
    steel.push(k.tubePath(inWay, wd / 2, { segments: 16 }), k.tubePath(outWay, wd / 2, { segments: 16 }), up([s * px, fe + wd * 2, zi]));
  }
  // filters: oil at the generator's end of the right row, fuel at the free end, where the fuel comes in
  const [od, oh, ox, oy] = c.arr("pipes.oil_filter") as number[], [fd, fh, fy] = c.arr("pipes.fuel_filter") as number[], [fx, fiy, fiz] = c.arr("pipes.fuel_in") as number[], top = c.p("frame.top");
  for (const dy of [-od / 2 - g * 4, od / 2 + g * 4]) paint.push(k.translate(k.cylinder(od / 2, oh, { segments: 24, bevel: g * 4 }), [-ox, at(c, oy) + dy, top]));
  paint.push(box(c, [-ox - od / 3, at(c, oy) - od - g * 4, top + oh], [-ox + od / 3, at(c, oy) + od + g * 4, top + oh + od / 3], g * 2));
  for (const dy of [-fd / 2 - g * 2, fd / 2 + g * 2]) paint.push(k.translate(k.cylinder(fd / 2, fh, { segments: 24, bevel: g * 2 }), [-fx + fd, at(c, fy) + dy, top]));
  steel.push(pipe(k, bends([[-fx, at(c, fiy), fiz], [-fx + fd, at(c, fiy), fiz], [-fx + fd, at(c, fy) - fd - g * 4, fiz], [-fx + fd, at(c, fy) - fd - g * 4, top + fh / 2]], fd / 2, 4), c.p("pipes.fuel_pipe") / 2, c.p("pipes.fuel_pipe") / 3, 12));
  // gauges: a panel between engine and generator, toward the platform
  const [pw, ph, pt, pzz, gd] = c.arr("pipes.panel") as number[], span = c.arr("coupling.span") as number[], pyy = at(c, (span[0]! + span[1]!) / 2), px0 = c.arr("coupling.guard")[0] + pt * 2;
  paint.push(box(c, [px0 - pt, pyy - pw / 2, pzz - ph / 2], [px0, pyy + pw / 2, pzz + ph / 2], g * 2));
  for (const dy of [-pw / 3, pw / 3]) paint.push(box(c, [px0 - pt, pyy + dy - pt / 4, top], [px0 - pt / 2, pyy + dy + pt / 4, pzz - ph / 2]));
  for (let i = 0; i < 9; i++) {
    const p: Vec3 = [px0, pyy + ((i % 3) - 1) * pw / 3, pzz + (1 - Math.floor(i / 3)) * ph / 3];
    const a = -Math.PI / 4 + (i % 4) * (Math.PI / 6), nl = (gd * 3) / 8;
    dark.push(k.translate(k.rotate(k.tube(gd / 2, gd / 2 - g * 3, pt / 2 + g * 2, { segments: 16 }), [0, 1, 0], Math.PI / 2), p), k.translate(k.rotate(k.box(g, nl, g * 2), [1, 0, 0], a), [p[0] + pt / 2 + (g * 3) / 2, p[1] + (nl / 2) * Math.cos(a), p[2] + (nl / 2) * Math.sin(a)]));
    faces.push(k.translate(k.rotate(k.cylinder(gd / 2 - g * 2, pt / 2 + g, { segments: 16 }), [0, 1, 0], Math.PI / 2), p));
  }
  // the governor on the drive's gear case
  const [gvw, gvh] = c.arr("pipes.governor") as number[], gy = blockEnds(c)[1] + c.p("gears.drive") / 2, gvz = c.arr("tray.foot")[1] + g;
  paint.push(box(c, [-gvw / 2, gy - gvw / 2, gvz], [gvw / 2, gy + gvw / 2, gvz + gvh], g * 4), k.translate(k.sphere(gvw / 3, { segments: 12 }), [0, gy, gvz + gvh]));
  void cw;
  return [k.part("pipe_steel", steel), k.part("aux_paint", paint), k.part("fitting", dark), k.part("dial", faces)];
}

// ---- the plant's platform along the left row
function platform(c: C): Part[] {
  const k = c.kit, g = GAP(c), [deck, edge, width, thick] = c.arr("platform.deck") as number[], [y0, y1] = (c.arr("platform.span") as number[]).map((v) => at(c, v)) as [number, number];
  const [rail, post, step, toe] = c.arr("platform.rail") as number[], out = edge + width, grating = [box(c, [edge, y0, deck - thick], [out, y1, deck], g)], lw0 = c.arr("platform.ladder")[0] as number;
  // the toe board across the end, broken where the ladder comes up
  const toeEnd = [box(c, [edge, y0, deck], [(edge + out) / 2 - lw0 / 2 - post, y0 + post, deck + toe], g), box(c, [(edge + out) / 2 + lw0 / 2 + post, y0, deck], [out - post, y0 + post, deck + toe], g)];
  const yellow: Mesh[] = [box(c, [out - post, y0, deck], [out, y1, deck + toe], g), box(c, [edge, y1 - post, deck], [out, y1, deck + toe], g)];
  const n = Math.max(2, Math.ceil((y1 - y0) / step)), posts = range(n + 1).map((i) => y0 + post / 2 + ((y1 - y0 - post) * i) / n);
  const tube = (a: Vec3, b: Vec3) => k.tubePath([a, b], post / 2, { segments: 10 });
  // every rail ends on a post's axis, inside it; where a top rail meets a post or turns a corner, a ball covers the joint
  const ball = (x: number, y: number) => k.translate(k.sphere((post * 5) / 8, { segments: 8 }), [x, y, deck + rail]);
  for (const y of posts) yellow.push(tube([out - post / 2, y, deck + toe], [out - post / 2, y, deck + rail]));
  for (const h of [rail, rail / 2]) yellow.push(tube([out - post / 2, y0 + post / 2, deck + h], [out - post / 2, y1 - post / 2, deck + h]));
  const [lw, rung, off] = c.arr("platform.ladder") as number[], lx0 = (edge + out) / 2 - lw / 2, lx1 = lx0 + lw, ly = y0 - off;
  for (const y of [y0 + post / 2, y1 - post / 2]) {
    for (const h of [rail, rail / 2]) {
      if (y < y0 + post) yellow.push(tube([edge + post, y, deck + h], [lx0, y, deck + h]), tube([lx1, y, deck + h], [out - post / 2, y, deck + h]));
      else yellow.push(tube([edge + post, y, deck + h], [out - post / 2, y, deck + h]));
    }
    yellow.push(tube([edge + post, y, deck + toe], [edge + post, y, deck + rail]), ball(edge + post, y), ball(out - post / 2, y));
  }
  // the ladder's stiles: up past the deck, over the opening and down onto the deck, the posts beside it
  for (const xx of [lx0, lx1]) yellow.push(tube([xx, ly, 0], [xx, ly, deck + rail]), tube([xx, ly, deck + rail], [xx, y0 + post / 2, deck + rail]), tube([xx, y0 + post / 2, deck + rail], [xx, y0 + post / 2, deck]), ball(xx, ly), ball(xx, y0 + post / 2));
  for (let h = rung; h < deck; h += rung) yellow.push(tube([lx0 + post / 2, ly, h], [lx1 - post / 2, ly, h]));
  // legs at the two ends only, so that what lies under the deck can come out
  for (const y of [y0 + post, y1 - post]) for (const x of [Math.max(edge + post * 2, c.p("set.width") / 2 + post + g), out - post * 2]) grating.push(box(c, [x - post, y - post, 0], [x + post, y + post, deck - thick], g));
  return [k.part("grating", grating), k.part("guard_yellow", yellow, toeEnd)];
}

export const components: GroupModule["components"] = {
  C_base_frame: frame,
  C_generator: generator,
  C_coupling: coupling,
  C_turbochargers: turbos,
  C_charge_air_coolers: cooler,
  C_exhaust_left_row: (c) => exhaust(c, LEFT),
  C_exhaust_right_row: (c) => exhaust(c, -1),
  C_oil_cooler: oilCooler,
  C_water_pumps: waterPumps,
  C_pipes_and_filters: pipesAndFilters,
  C_platform: platform,
};
