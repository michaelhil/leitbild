// The engine: block, crankshaft, what is left of it (tray with camshaft, gear cases, bearing caps), doors, liners, pistons and rods, heads,
// valves and their levers in the opened head, and the covers. Sizes: params/engine.toml. The block and the heads are castings drawn as
// distances (generator/field.ts), so that a cut through them shows walls, water spaces and ports.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Field, block, both, cut, join, limb, rod, slab, solidOf } from "../../../generator/field.ts";
import { hex, pierced, turned } from "../../../generator/skin.ts";
import { type C, LEFT, RIGHT, ROWS, blockEnds, mirrorX, cylinders, deckOf, flywheelAt, freeEnd, inBank, onRow, opened, pumpAxis, range, rowPoint } from "./lib/engine-bank.ts";
import { pipeWay } from "./fuel.ts";
import { aimAt, alongY, barY, below, bowl, circle, coil, hull, nut, piercedY, plateX, rect, repeatY, turnedY } from "./lib/engine-shapes.ts";

const GAP = (c: C) => c.p("fits.gap");
/** Where the bulkheads are along y: one between two cylinders and one at each end. */
const bulkheads = (c: C) => [...cylinders(c).map((y) => y - c.p("place.pitch") / 2), cylinders(c).at(-1)! + c.p("place.pitch") / 2];

// ---- the block
/** Its outline across, in the plane of x and z, both halves. */
function blockOutline(c: C): Vec2[] {
  const [fw, ft] = c.arr("block.foot") as number[], [sw, sz] = c.arr("block.side") as number[], bw = c.p("block.bank"), deck = deckOf(c), zb = c.p("frame.top");
  const b = c.p("place.bank"), zc = c.p("place.crank"), on = (X: number): Vec2 => [X * Math.cos(b) + deck * Math.sin(b), zc - X * Math.sin(b) + deck * Math.cos(b)];
  const [foot, top] = [c.arr("tray.foot")[0] / 2 + GAP(c) / 2, c.arr("tray.foot")[1] as number], inner = (foot - deck * Math.sin(b)) / Math.cos(b), outer = on(bw / 2);
  const half: Vec2[] = [[fw / 2, zb], [fw / 2, zb + ft], [sw / 2, zb + ft], [sw / 2, sz], outer, on(Math.max(inner, -bw / 2)), [foot, top]];
  return [...half, ...half.map(([x, z]): Vec2 => [-x, z]).reverse()];
}
/** The block's outline without its foot: the outline of the gear cases at its ends. */
function caseOutline(c: C): Vec2[] {
  const fw = c.arr("block.foot")[0] as number, sw = c.arr("block.side")[0] as number, zb = c.p("frame.top");
  return blockOutline(c).filter(([x]) => Math.abs(Math.abs(x) - fw / 2) > 1e-9).map(([x, z]): Vec2 => (Math.abs(Math.abs(x) - sw / 2) < 1e-9 && z < c.arr("block.side")[1]! ? [x, zb] : [x, z]));
}
function blockField(c: C): Field {
  const g = GAP(c), [y0, y1] = blockEnds(c), deck = deckOf(c), zc = c.p("place.crank"), zb = c.p("frame.top"), pitch = c.p("place.pitch"), n = c.p("engine.per_row"), ys = cylinders(c);
  const [sw, sz] = c.arr("block.side") as number[], [rw, rh] = c.arr("block.room") as number[], bulk = c.p("block.bulkhead"), k = c.p("block.fillet");
  const lo = c.p("liner.bottom"), outer = c.p("liner.outer") / 2, [collar, ch] = c.arr("liner.collar") as number[], [jd, j0, j1] = c.arr("block.jacket") as number[];
  const [dw, dh, dr] = c.arr("block.door") as number[], dz = c.p("door.middle"), [ribW, ribOut] = c.arr("block.rib") as number[], [capW] = c.arr("caps.cap") as number[];
  const body = slab(blockOutline(c).map(([x, z]): Vec2 => [z, x]), 1, y0, y1, k);
  // what each cylinder has in its row, in the row's frame, about its own middle (each shape made once, not at every point it is asked at)
  const liner = rod([0, 0, lo - g], [0, 0, deck + g], outer + g * 2), seat = rod([0, 0, deck - ch - g * 3], [0, 0, deck + g], collar / 2 + g * 2);
  const jacket = rod([0, 0, j0], [0, 0, j1], jd / 2), rodRoom = rod([0, 0, -rw / 4], [0, 0, lo + g], c.p("block.rodroom"));
  const bore = inBank(c, (X, y, Z) => Math.min(liner(X, y, Z), seat(X, y, Z), jacket(X, y, Z), rodRoom(X, y, Z)));
  const room = block([-rw / 2, -(pitch - bulk) / 2, zb - rh], [rw / 2, (pitch - bulk) / 2, zc + rh], k * 4), doorway = block([sw / 2 - rw / 4, -dw / 2, dz - dh / 2], [sw / 2 + rw / 4, dw / 2, dz + dh / 2], dr);
  const throws = (x: number, y: number, z: number) => Math.min(room(x, y, z), doorway(x, y, z));
  const caps = block([-capW / 2 - g * 2, -bulk, zb - rh], [capW / 2 + g * 2, bulk, zc + g * 6], 0);
  const ribs = block([sw / 2 - ribOut, -ribW / 2, zb + c.arr("block.foot")[1]], [sw / 2 + ribOut, ribW / 2, sz - ribOut], k);
  const bearings = rod([0, y0 - pitch, zc], [0, y1 + pitch, zc], c.p("crank.journal") / 2 + g * 2);
  // the holes are machined: cut sharp, so that no fillet of the casting grows into a bore
  return cut(join(k, body, both(repeatY(ribs, ys[0]! - pitch / 2, pitch, n + 1), 0)), 0,
    both(repeatY(bore, ys[0]!, pitch, n), 0), both(repeatY(throws, ys[0]!, pitch, n), 0), repeatY(caps, ys[0]! - pitch / 2, pitch, n + 1), bearings);
}

// ---- crankshaft
/** The angle of each throw from straight up, toward the left row. */
const throwAt = (c: C, i: number) => (c.arr("crank.throws") as number[])[i]!;
const pinAt = (c: C, i: number): Vec2 => [c.p("engine.stroke") / 2 * Math.sin(throwAt(c, i)), c.p("place.crank") + c.p("engine.stroke") / 2 * Math.cos(throwAt(c, i))];
function crankshaft(c: C): Part[] {
  const k = c.kit, g = GAP(c), ys = cylinders(c), pitch = c.p("place.pitch"), bulk = c.p("block.bulkhead"), zc = c.p("place.crank"), [y0, y1] = blockEnds(c);
  const jr = c.p("crank.journal") / 2, pr = c.p("crank.pin") / 2, pl = c.p("crank.pin_length"), [wj, wp, wc] = c.arr("crank.web") as number[], span = c.p("crank.web_span"), out: Mesh[] = [];
  ys.forEach((y, i) => {
    // the webs the cut shows are rounder than those inside the closed crankcase
    const [px, pz] = pinAt(c, i), a = throwAt(c, i), pts: Vec2[] = [], q0 = i === opened(c) ? 24 : 12;
    for (let q = 0; q < q0; q++) { const t = (q / q0) * 2 * Math.PI; pts.push([Math.sin(t) * wj, zc + Math.cos(t) * wj], [px + Math.sin(t) * wp, pz + Math.cos(t) * wp]); }
    for (let q = 0; q <= q0 / 2; q++) { const t = a + Math.PI - span / 2 + (q / (q0 / 2)) * span; pts.push([Math.sin(t) * wc, zc + Math.cos(t) * wc]); }
    const web = hull(pts);
    for (const s of [-1, 1]) { const [w0, w1] = s < 0 ? [y - (pitch - bulk) / 2 + g * 3, y - pl / 2] : [y + pl / 2, y + (pitch - bulk) / 2 - g * 3]; out.push(alongY(k, web, w0, w1, i === opened(c) ? g * 4 : 0)); }
    out.push(barY(k, pr, y - pl / 2, y + pl / 2, px, pz, 16));
  });
  for (const yb of bulkheads(c)) out.push(barY(k, jr, Math.max(y0, yb - bulk / 2), Math.min(yb + bulk / 2, y1 + c.p("gears.drive")), 0, zc, 24));
  // through the gear case at the generator's end to the flywheel, which sits against the coupling
  const [fd, ft] = c.arr("crank.flywheel") as number[], f0 = flywheelAt(c);
  out.push(barY(k, jr, bulkheads(c).at(-1)! + bulk / 2, f0, 0, zc, 24));
  out.push(turnedY(k, [[0, 0], [fd / 2 - g * 4, 0], [fd / 2, g * 4], [fd / 2, ft - g * 4], [fd / 2 - g * 4, ft], [0, ft]], [0, f0 + g, zc], 64));
  return [k.part("forged", out)];
}

// ---- pistons and rods
/** Where the piston's pin of each row stands along its cylinder, for pair i; and the knuckle of the hinged rod. */
function rods(c: C, i: number) {
  const b = c.p("place.bank"), r = c.p("engine.stroke") / 2, L = c.p("engine.rod"), a = c.p("rods.link"), zc = c.p("place.crank");
  const along = (u: Vec2, p: Vec2, l: number) => { const d = u[0] * p[0] + u[1] * p[1]; return d + Math.sqrt(l * l - (p[0] * p[0] + p[1] * p[1]) + d * d); };
  const at = (t: number) => {
    const C: Vec2 = [r * Math.sin(t), r * Math.cos(t)], uL: Vec2 = [Math.sin(b), Math.cos(b)], sL = along(uL, C, L), PL: Vec2 = [uL[0] * sL, uL[1] * sL];
    const m = Math.atan2(PL[0] - C[0], PL[1] - C[1]) - 2 * b, K: Vec2 = [C[0] + a * Math.sin(m), C[1] + a * Math.cos(m)];
    return { C, sL, PL, K };
  };
  const uR: Vec2 = [-Math.sin(b), Math.cos(b)], top = at(-b), L2 = Math.hypot((r + L) * uR[0] - top.K[0], (r + L) * uR[1] - top.K[1]), now = at(throwAt(c, i)), sR = along(uR, now.K, L2);
  const lift = (p: Vec2): Vec3 => [p[0], 0, p[1] + zc];
  return { sL: now.sL, sR, C: lift(now.C), PL: lift(now.PL), K: lift(now.K), PR: lift([uR[0] * sR, uR[1] * sR]) };
}
/** A piston about its pin, its axis along z, the pin along y; hollow under its crown. Not `open`: the pistons no cut shows, their outside only. */
function piston(c: C, open: boolean): Mesh[] {
  const k = c.kit, R = c.p("engine.bore") / 2 - GAP(c) / 2, top = c.p("piston.crown"), skirt = c.p("piston.skirt"), [bw, bd] = c.arr("piston.bowl") as number[], [wall, crown] = c.arr("piston.wall") as number[];
  const [pitch, gh, gd] = c.arr("piston.grooves") as number[], [pd, pl] = c.arr("piston.pin") as number[], prof: Vec2[] = [];
  // the bowl in the crown: a smooth trough round a low middle, as deep as `bd` halfway out to `bw`, half as deep in the middle and at its edge
  for (let q = 0; q <= 6; q++) { const t = q / 6; prof.push([bw * t, top - bd * (1 - 2 * (t - 0.5) ** 2)]); }
  prof.push([bw + gd, top]);
  if (!open) return [turned(k, [[0, top], [R, top], [R, -skirt], [0, -skirt]], 16)];
  prof.push([R - gd, top], [R, top - gd]);
  for (let q = 0; q < 4; q++) { const z = top - pitch * (q + 1); prof.push([R, z + gh], [R - gd, z + gh], [R - gd, z], [R, z]); }
  prof.push([R, -skirt + gd], [R - gd, -skirt], [R - wall, -skirt], [R - wall, top - bd - crown - gd], [R - wall - gd, top - bd - crown], [0, top - bd - crown]);
  const eye = c.arr("rods.small")[1] / 2 + GAP(c) * 4, body = turned(k, prof, 40), reach = Math.sqrt((R - wall) ** 2 - (pd / 2 + wall) ** 2) - GAP(c), boss = [-1, 1].map((s) => barY(k, pd / 2 + wall, s < 0 ? -reach : eye, s < 0 ? -eye : reach, 0, 0, 24));
  return [body, ...boss, barY(k, pd / 2, -pl / 2, pl / 2, 0, 0, 24)];
}
/** A rod from `a` (its big end) to `b`, both in the plane of x and z, as wide as `w` along y about `y`. `knuckle`: the main rod, whose big end is
 *  a fork round the hinged rod's eye there: two lugs out to the knuckle's pin, and between them a band kept clear of the eye. */
function rodBody(c: C, a: Vec3, b: Vec3, big: number, small: number, w: number, y: number, inner: number, seg: number, knuckle?: Vec3): Mesh[] {
  const k = c.kit, [sw0, sw1, st] = c.arr("rods.shank") as number[], d: Vec2 = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...d), u: Vec2 = [d[0] / l, d[1] / l], n: Vec2 = [-u[1], u[0]];
  const at = (t: number, s: number): Vec2 => [a[0] + u[0] * t + n[0] * s, a[2] + u[1] * t + n[1] * s];
  const shank = alongY(k, [at(big * 0.5, -sw0 / 2), at(l - small / 2, -sw1 / 2), at(l - small / 2, sw1 / 2), at(big * 0.5, sw0 / 2)], y - st / 2, y + st / 2, GAP(c) * 2);
  // (the hole's flats stand off the pin even when it is drawn with few sides)
  const ring = (p: Vec3, ro: number, ri: number, width: number) => turnedY(k, [[ri / Math.cos(Math.PI / seg), 0], [ro, 0], [ro, width], [ri / Math.cos(Math.PI / seg), width]], [p[0], y - width / 2, p[2]], seg);
  const smallEnd = ring(b, small / 2, c.arr("piston.pin")[0] / 2 + GAP(c) / 2, c.arr("rods.small")[1]);
  if (!knuckle) return [shank, ring(a, big / 2, inner + GAP(c) / 2, w), smallEnd];
  const g = GAP(c), [eD, eye] = c.arr("rods.small") as number[], pinR = c.arr("piston.pin")[0] / 2, kx = knuckle[0] - a[0], kz = knuckle[2] - a[2], m2 = Math.max(seg, 12);
  // the band between the lugs: round, but no nearer the knuckle's pin than the eye and a gap
  const band: Vec2[] = range(m2).map((q) => {
    const t = (q / m2) * 2 * Math.PI, ux = Math.sin(t), uz = Math.cos(t), d = ux * kx + uz * kz, e = d * d - (kx * kx + kz * kz) + (eD / 2 + g) ** 2;
    const hit = e > 0 && d - Math.sqrt(e) > 0 ? d - Math.sqrt(e) : Infinity; return [a[0] + ux * Math.min(big / 2, hit), a[2] + uz * Math.min(big / 2, hit)];
  });
  const hole = (p: Vec3, r: number, m: number) => circle(k, p[0], p[2], r / Math.cos(Math.PI / m), m);
  const lug = hull([...circle(k, a[0], a[2], big / 2, m2), ...circle(k, knuckle[0], knuckle[2], eD / 2, seg)]), side = (w - eye) / 2 - g;
  return [shank, smallEnd, piercedY(k, band, [hole(a, inner + g / 2, m2)], y - eye / 2 - g, y + eye / 2 + g),
    ...[-1, 1].map((s) => piercedY(k, lug, [hole(a, inner + g / 2, m2), hole(knuckle, pinR + g / 2, seg)], s < 0 ? y - w / 2 : y + eye / 2 + g, s < 0 ? y - w / 2 + side : y + w / 2, seg < 12 ? 0 : g))];
}
function pistonsAndRods(c: C): Part[] {
  const k = c.kit, alloy: Mesh[] = [], steel: Mesh[] = [], [bigD, bigW] = c.arr("rods.big") as number[], [smallD] = c.arr("rods.small") as number[];
  const open = piston(c, true), shut = piston(c, false);
  cylinders(c).forEach((y, i) => {
    const r = rods(c, i), pin = i === opened(c) ? open : shut, n = i === opened(c) ? 24 : 6;
    alloy.push(onRow(c, k.translate(pin[0]!, [0, 0, r.sL]), y, LEFT), onRow(c, k.translate(pin[0]!, [0, 0, r.sR]), y, RIGHT));
    for (const [s, at] of [[LEFT, r.sL], [RIGHT, r.sR]] as const) steel.push(...pin.slice(1).map((m) => onRow(c, k.translate(m, [0, 0, at]), y, s)));
    const shift = (p: Vec3): Vec3 => [p[0], y, p[2]];
    const eye = c.arr("rods.small")[1] as number, knuckle = c.arr("piston.pin")[0] / 2 as number;
    // the main rod's big end is a fork: its two lugs hold the knuckle's pin, the hinged rod's eye swings on it between them
    steel.push(...rodBody(c, shift(r.C), shift(r.PL), bigD, smallD, bigW, y, c.p("crank.pin") / 2, n, shift(r.K)), ...rodBody(c, shift(r.K), shift(r.PR), smallD, smallD, eye, y, knuckle, n));
    steel.push(barY(k, knuckle, y - bigW / 2, y + bigW / 2, r.K[0], r.K[2], n));
  });
  return [k.part("piston_alloy", alloy), k.part("forged", steel)];
}

// ---- liners
function liner(c: C, n: number): Mesh {
  const deck = deckOf(c), r = c.p("engine.bore") / 2, o = c.p("liner.outer") / 2, [cd, ch] = c.arr("liner.collar") as number[], lo = c.p("liner.bottom"), e = GAP(c);
  if (n < 32) return turned(c.kit, [[r, lo], [o - e, lo], [o - e, deck - ch], [cd / 2 - e * 8, deck - ch], [cd / 2 - e, deck - ch + e * 7], [cd / 2 - e, deck], [r, deck]], n);
  return turned(c.kit, [[r, lo], [o - e, lo], [o, lo + e], [o, deck - ch], [cd / 2 - e * 8, deck - ch], [cd / 2, deck - ch + e * 8], [cd / 2, deck - e], [cd / 2 - e, deck], [r, deck]], n);
}

// ---- heads: made in the head's frame (x outward, y along the engine, z up its cylinder from its underside), then put in place
const headToRow = (c: C, m: Mesh, y: number, s: number) => onRow(c, c.kit.translate(m, [0, 0, deckOf(c) + GAP(c)]), y, s);
/** The injector's axis in a head's frame: from its tip in the middle of the roof, leaning toward the free end. */
const axis = (c: C): Vec3 => [0, -Math.sin(c.p("injector.tilt")), Math.cos(c.p("injector.tilt"))];
const on = (d: Vec3, s: number, p: Vec3 = [0, 0, 0]): Vec3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
function headField(c: C, open: boolean): Field {
  const [hx, hy, hz] = c.arr("head.size") as number[], corner = c.p("head.corner"), edge = c.p("head.edge"), g = GAP(c), [pw, pd, pr] = c.arr("head.pocket") as number[];
  const [fw, fh, ft, fz] = c.arr("head.flange") as number[], d = axis(c), [low, lowD] = c.arr("injector.lower") as number[], up = c.p("injector.upper");
  const rr = (w: number, l: number, r: number): Vec2[] => c.kit.roundedRectOutline(w, l, r, 6);
  const outer = join(edge, slab(rr(hx, hy, corner), 2, 0, hz, edge), block([hx / 2 - edge, -fw / 2, fz - fh / 2], [hx / 2 + ft, fw / 2, fz + fh / 2], edge), block([-hx / 2 - ft, -fw / 2, fz - fh / 2], [-hx / 2 + edge, fw / 2, fz + fh / 2], edge));
  const lower = rod(on(d, -lowD), on(d, low - g * 8), lowD / 2 + g * 2), upper = rod(on(d, low - g * 8), on(d, hz * 2), up / 2 + g * 2);
  const bore = (x: number, y: number, z: number) => Math.min(lower(x, y, z), upper(x, y, z));
  const pocket = block([-pw / 2, -hy, hz - pd], [pw / 2, -hy / 2 + pr, hz + pd], g * 2);
  if (!open) return cut(outer, g * 2, pocket, bore);
  const so = c.arr("head.studs")[0] as number, [vd, sd, vo] = c.arr("valve.valve") as number[], vt = c.p("valve.plate"), [pR, pZ] = c.arr("head.port") as number[], [pX, pD] = c.arr("rockers.push") as number[];
  const water = cut(block([-hx / 2 + pR, -hy / 2 + pR, pR], [hx / 2 - pR, hy / 2 - pR, hz - pR], g * 8), g * 4,
    both(both(rod([vo, vo, 0], [vo, vo, hz], sd / 2 + pR / 2), 0), 1), rod(on(d, 0), on(d, hz * 2), up / 2 + pR / 2), both(both(rod([so, so, 0], [so, so, hz], pR), 0), 1),
    both(both(limb([vo, vo, pR], [hx / 2, 0, pZ], (pR * 3) / 2), 0), 1), both(rod([pX, 0, 0], [pX, 0, hz], pD), 0));
  // each pair of ports curves from its two valves to one point inside the flange, and goes on from there straight out through it, square to the
  // flange's face: in the inlet flange it meets the receiver's collar, in the exhaust flange the branch to the exhaust pipe
  const ports = both(both(limb([vo, vo, vt], [hx / 2 - pR, 0, pZ], pR), 0), 1), exits = both(rod([hx / 2 - pR * 2, 0, pZ], [hx, 0, pZ], pR), 0), seats = both(both(rod([vo, vo, -g], [vo, vo, vt + g], vd / 2 + g * 2), 0), 1);
  const throats = both(both(rod([vo, vo, 0], [vo, vo, vt * 4 + g], vd / 2 - vt / 4 + g * 2), 0), 1), guides = both(both(rod([vo, vo, 0], [vo, vo, hz * 2], sd / 2 + g * 2), 0), 1);
  const pushes = both(rod([pX, 0, hz - pR * 2], [pX, 0, hz * 2], pD / 2 + g * 2), 0);
  return cut(outer, g * 2, pocket, bore, water, ports, exits, seats, throats, guides, pushes);
}
const headSolid = (c: C, open: boolean, cell: number) => {
  const [hx, hy, hz] = c.arr("head.size") as number[], ft = c.arr("head.flange")[2] as number;
  return solidOf(c.kit, headField(c, open), { min: [-hx / 2 - ft, -hy / 2, 0], max: [hx / 2 + ft, hy / 2, hz], cell, fine: c.p("head.fine") });
};
/** The nuts of the head's four studs, on its top. */
function headNuts(c: C): Mesh {
  const k = c.kit, [off, flats, h] = c.arr("head.studs") as number[], hz = c.arr("head.size")[2] as number;
  return k.merge([-1, 1].flatMap((sx) => [-1, 1].map((sy) => k.translate(nut(k, flats, h), [sx * off, sy * off, hz]))));
}
function heads(c: C, s: number): Part[] {
  const k = c.kit, cells = c.arr("head.cell") as number[], plain = k.merge(headSolid(c, false, cells[0]!), headNuts(c)), ys = cylinders(c);
  const iron = ys.flatMap((y, i) => (s === LEFT && i === opened(c) ? [] : [headToRow(c, plain, y, s)]));
  if (s === LEFT) iron.push(headToRow(c, k.merge(headSolid(c, true, cells[1]!), headNuts(c)), ys[opened(c)]!, LEFT));
  return [k.part("head_paint", iron)];
}
// ---- valves, springs and levers of the opened head
function valves(c: C): Part[] {
  const k = c.kit, [vd, sd, vo] = c.arr("valve.valve") as number[], vt = c.p("valve.plate"), top = valveTop(c), out: Mesh[] = [];
  const one = turned(k, [[0, 0], [vd / 2 - vt / 2, 0], [vd / 2, vt / 2], [vd / 2 - vt / 4, vt], [sd / 2, vt * 4], [sd / 2, top], [0, top]], 32);
  for (const x of [-vo, vo]) for (const y of [-vo, vo]) out.push(k.translate(one, [x, y, 0]));
  return [k.part("machined", headToRow(c, k.merge(out), cylinders(c)[opened(c)]!, LEFT))];
}
/** How high the stems reach: springs, their caps and the stem above them. */
const valveTop = (c: C) => c.arr("head.size")[2] + c.arr("valve.spring")[1] + c.arr("valve.retainer")[1] + GAP(c) * 4;
function valveGear(c: C): Part[] {
  const k = c.kit, hz = c.arr("head.size")[2] as number, [, , vo] = c.arr("valve.valve") as number[], [sD, sH, sW] = c.arr("valve.spring") as number[], [rD, rH] = c.arr("valve.retainer") as number[];
  const [bl, bw, bh] = c.arr("rockers.bridge") as number[], [rw, rh] = c.arr("rockers.rocker") as number[], [vX, vD] = c.arr("rockers.pivot") as number[], [pX, pD] = c.arr("rockers.push") as number[], g = GAP(c);
  const springs: Mesh[] = [], steel: Mesh[] = [], top = valveTop(c);
  for (const x of [-vo, vo]) for (const y of [-vo, vo]) {
    springs.push(k.translate(coil(k, sD / 2 - sW / 2, sW / 2, sH, 6, 8, 5), [x, y, hz]));
    steel.push(k.translate(k.tube(rD / 2, c.arr("valve.valve")[1] / 2 + g, rH, { segments: 24 }), [x, y, hz + sH]));
  }
  for (const s of [-1, 1]) {
    const x = s * vo, z0 = top;
    steel.push(k.translate(k.roundedBox(bw, bl, bh, bw / 3, { bevel: g }), [x, 0, z0]));
    // the lever from over the bridge to over the push rod, about its shaft
    const z1 = z0 + bh, lever = alongY(k, [[x - s * bw / 2, z1], [s * pX + s * pD, z1 + rh / 3], [s * pX + s * pD, z1 + rh], [x - s * bw / 2, z1 + rh / 2]] as Vec2[], -rw / 2, rw / 2, g * 2);
    steel.push(lever, barY(k, vD / 2, -rw * 2, rw * 2, s * vX, z1 + rh / 2, 16));
    for (const t of [-1, 1]) steel.push(k.translate(k.roundedBox(rw, rw, z1 + rh / 2 + vD - hz, rw / 4, { bevel: g }), [s * vX, t * (rw + g * 2), hz]));
    steel.push(k.translate(k.cylinder(pD / 2, z1 + rh / 3 - (hz - pD * 2), { segments: 16, bevel: g }), [s * pX, 0, hz - pD * 2]));
  }
  const y = cylinders(c)[opened(c)]!;
  return [k.part("spring_steel", headToRow(c, k.merge(springs), y, LEFT)), k.part("forged", headToRow(c, k.merge(steel), y, LEFT))];
}

// ---- covers: hollow, open below, their two ends leaning as the injector does
function cover(c: C): Mesh {
  const k = c.kit, [cl, cw, ch] = c.arr("cover.size") as number[], from = c.p("cover.from"), wall = c.p("cover.wall"), r = c.p("cover.corner"), hz = c.arr("head.size")[2] as number;
  const lean = Math.tan(c.p("injector.tilt")), mid = cl / 2 - from, ring = (h: number, inset: number): Vec3[] => k.roundedRectOutline(cw - 2 * inset, cl - 2 * inset, Math.max(r - inset, wall), 4).map(([x, y]): Vec3 => [x, mid + y - h * lean, hz + h]);
  const steps = [0, 1, 2, 3].map((q) => (q / 3) * Math.PI / 2), outer = [ring(0, 0), ...steps.map((a) => ring(ch - r + Math.sin(a) * r, r - Math.cos(a) * r))];
  const ri = r - wall, inner = [ring(0, wall), ...steps.map((a) => ring(ch - wall - ri + Math.sin(a) * ri, wall + ri - Math.cos(a) * ri))];
  const [bf, bh] = c.arr("cover.bolts") as number[], n = c.p("cover.bolt_count"), bolts = range(n).map((q) => k.translate(hex(k, bf, bh), [((q - (n - 1) / 2) * cw) / n, mid - ch * lean, hz + ch]));
  return k.merge(bowl(k, outer, inner, [0, mid - ch * lean, hz + ch], [0, mid - (ch - wall) * lean, hz + ch - wall]), ...bolts);
}
/** The pedestal cast on a cover's top that the injection pipe's clamp sits on, in the model's frame for the cylinder at y = 0 of the left row:
 *  from the cover up to a gap under the pipe, where the pipe is lowest over it (the bent pipe runs under the corner of its way). */
function pedestal(c: C): Mesh {
  const k = c.kit, { way, clamp: [cb, ct] } = pipeWay(c), od = c.arr("pipe.size")[0] as number, [cw, cd] = c.arr("pipe.clamp") as number[];
  const up: Vec3 = [ct[0] - cb[0], ct[1] - cb[1], ct[2] - cb[2]], l = Math.hypot(...up), n: Vec3 = [up[0] / l, up[1] / l, up[2] / l], foot = Math.hypot(cw, cd) / 2 + c.p("pipe.bend") / 4;
  const over = way.map((p) => { const v: Vec3 = [p[0] - cb[0], p[1] - cb[1], p[2] - cb[2]], t = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; return { t, off: Math.hypot(v[0] - t * n[0], v[1] - t * n[1], v[2] - t * n[2]) }; });
  const h = Math.min(...over.filter((o) => o.off <= foot).map((o) => o.t)) - od / 2 - GAP(c);
  // it stands on the cover's top, two gaps under the foot of the clamp's way
  return aimAt(k, k.translate(k.roundedBox(cw, cd, h + 2 * GAP(c), cw / 4, { segments: 1 }), [0, 0, -2 * GAP(c)]), cb, up, [0, 1, 0]);
}
const covers = (c: C, s: number): Part[] => { const p = pedestal(c); return [c.kit.part("cover_grey", cylinders(c).flatMap((y) => [headToRow(c, cover(c), y, s), s === LEFT ? c.kit.translate(p, [0, y, 0]) : mirrorX(c.kit.translate(p, [0, y, 0]))]))]; };

// ---- doors of the crankcase
function door(c: C): Mesh {
  const k = c.kit, [dw, dh] = c.arr("door.size") as number[], t = c.p("door.plate"), r = c.p("door.corner"), [rimW, rimH] = c.arr("door.rim") as number[], [bd, bh] = c.arr("door.boss") as number[], [bf, bt] = c.arr("door.bolts") as number[], n = c.p("door.bolt_count");
  // made lying on its back: x along the engine, y up, z outward
  const plate = k.extrude(k.roundedRectOutline(dw, dh, r, 3), t, { bevel: t / 3 }), rim = k.translate(piercedOutline(k, dw, dh, r, rimW, rimH), [0, 0, t]);
  const boss = k.translate(k.revolve([[0, 0], [bd / 2, 0], [bd / 2, bh * 0.5], [bd / 2 - bh / 4, bh], [0, bh]], { segments: 12 }), [0, 0, t]);
  const bolts = range(n).map((q) => { const a = (q / n) * 2 * Math.PI, p = [Math.cos(a) * (dw / 2 - rimW / 2), Math.sin(a) * (dh / 2 - rimW / 2)]; return k.translate(nut(k, bf, bt), [p[0]!, p[1]!, t + rimH]); });
  return k.merge(plate, rim, boss, ...bolts);
}
function piercedOutline(k: C["kit"], w: number, h: number, r: number, band: number, t: number): Mesh {
  return pierced(k, k.roundedRectOutline(w, h, r, 3), [k.roundedRectOutline(w - 2 * band, h - 2 * band, r - band, 3)], t);
}
function doors(c: C, s: number): Part[] {
  const k = c.kit, x = c.arr("block.side")[0] / 2 as number, z = c.p("door.middle");
  const placed = (y: number) => { const m = k.rotate(k.rotate(door(c), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2); return k.translate(s === LEFT ? m : k.rotate(m, [0, 0, 1], Math.PI), [s * x, y, z]); };
  return [k.part("engine_paint", cylinders(c).map(placed))];
}

// ---- the rest of the engine: tray with camshaft, gear cases at both ends, bearing caps
function restOfEngine(c: C): Part[] {
  const k = c.kit, g = GAP(c), fe = freeEnd(c), [s0, s1] = c.arr("tray.span") as number[], [fw, f0, f1] = c.arr("tray.foot") as number[], [bw, b0, b1] = c.arr("tray.box") as number[], w = c.p("tray.wall");
  const y0 = fe + s0, y1 = fe + s1, outline: Vec2[] = [[-fw / 2, f0], [fw / 2, f0], [fw / 2, b0], [bw / 2, b0], [bw / 2, b1], [-bw / 2, b1], [-bw / 2, b0], [-fw / 2, b0]];
  // the foot is the receiver of the charge air: a hollow beam, its floor, its top (the box's floor) and its sides apart, each side with a
  // hole where a head's inlet port comes, and a collar round it out to the head's flange; open at the free end, where the cooler's duct comes in
  const top: Vec2[] = [[-fw / 2, b0 - w], [fw / 2, b0 - w], [fw / 2, b0], [bw / 2, b0], [bw / 2, b0 + w], [-bw / 2, b0 + w], [-bw / 2, b0], [-fw / 2, b0]];
  const [hx] = c.arr("head.size") as number[], ft = c.arr("head.flange")[2] as number, [pR, pZ] = c.arr("head.port") as number[], b = c.p("place.bank"), rim = c.p("tray.collar");
  const mouth = rowPoint(c, [-hx / 2 - ft, 0, deckOf(c) + g + pZ]), inward: Vec3 = [-Math.cos(b), 0, Math.sin(b)];
  // the collar starts inside the side, deep enough that its slanting end stays in it, and stops a gap short of the flange, square to it
  const zHole = mouth[2] + (mouth[0] - fw / 2) * Math.tan(b), t0 = (mouth[0] - fw / 2 + (pR + rim) * Math.sin(b) + g) / Math.cos(b);
  const collar = (y: number, s: number) => { const m = aimAt(k, turned(k, [[pR + g / 2, 0], [pR + rim, 0], [pR + rim, t0 - g], [pR + g / 2, t0 - g]], 20), [mouth[0] + inward[0] * t0, y, mouth[2] + inward[2] * t0], [-inward[0], 0, -inward[2]], [0, 1, 0]); return s === LEFT ? m : mirrorX(m); };
  const wallSide: Vec2[] = [[y0 + w, f0 + w], [y1 - w, f0 + w], [y1 - w, b0 - w], [y0 + w, b0 - w]], ports = cylinders(c).map((y) => circle(k, y, zHole, pR + g, 16));
  const { from, u } = pumpAxis(c), rise = c.p("pump.rise"), th = c.arr("pump.tappet")[0]! / 2 / Math.cos(rise) + w * Math.tan(rise) + g * 2, zh = from[2] - (from[0] - bw / 2) * (u[2] / u[0]);
  const side: Vec2[] = [[y0 + w, b0 + w], [y1 - w, b0 + w], [y1 - w, b1 - w], [y0 + w, b1 - w]], openings = cylinders(c).map((y) => circle(k, y, zh + (w / 2) * Math.tan(rise), th, 10));
  const hollow = rect(k, 0, (f0 + b0) / 2, fw - 2 * w, b0 - f0 - 2 * w, w);
  const paint: Mesh[] = [alongY(k, [[-fw / 2, f0], [fw / 2, f0], [fw / 2, f0 + w], [-fw / 2, f0 + w]], y0 + w, y1 - w), alongY(k, top, y0 + w, y1 - w), alongY(k, [[-bw / 2, b1 - w], [bw / 2, b1 - w], [bw / 2, b1], [-bw / 2, b1]], y0 + w, y1 - w),
    ...[-1, 1].map((s) => plateX(k, wallSide, ports, s * fw / 2, -s * w)), ...cylinders(c).flatMap((y) => [collar(y, LEFT), collar(y, RIGHT)]),
    ...[-1, 1].map((s) => plateX(k, side, openings, s * bw / 2, -s * w)), piercedY(k, outline, [hollow], y0, y0 + w, g), alongY(k, outline, y1 - w, y1, g)];
  // gear cases: a cover plate and its rim, open toward the block
  // the one at the free end only as high as the charge air cooler above it leaves
  const [e0, e1] = blockEnds(c), gw = c.p("gears.wall"), gr = c.p("gears.corner"), whole = caseOutline(c), cool = c.arr("turbo.place")[1] - c.arr("turbo.front")[0] / 2 - c.p("cooler.duct") - c.arr("cooler.size")[2] - g * 4;
  const through = circle(k, 0, c.p("place.crank"), c.p("crank.journal") / 2 + g * 2, 32);
  const box = (ring: Vec2[], a: number, b: number, front: boolean) => [piercedY(k, ring, [k.offsetOutline(ring, gw)], front ? a + gw : a, front ? b : b - gw), front ? alongY(k, ring, a, a + gw, gr / 4) : piercedY(k, ring, [through], b - gw, b, gr / 4)];
  paint.push(...box(below(whole, cool), e0 - c.p("gears.free"), e0, true), ...box(whole, e1, e1 + c.p("gears.drive"), false));
  // bearing caps under the journals
  const [cw, chh] = c.arr("caps.cap") as number[], zc = c.p("place.crank"), jr = c.p("crank.journal") / 2 + g, bulk = c.p("block.bulkhead");
  const capOutline: Vec2[] = [[-cw / 2, zc - chh], [cw / 2, zc - chh], [cw / 2, zc - g * 6], [cw / 2 - g * 6, zc], ...range(9).map((q): Vec2 => { const a = (q / 8) * Math.PI; return [jr * Math.cos(a), zc - jr * Math.sin(a)]; }), [-cw / 2 + g * 6, zc], [-cw / 2, zc - g * 6]];
  for (const yb of bulkheads(c)) paint.push(alongY(k, capOutline, yb - bulk / 2 + g, yb + bulk / 2 - g, g));
  // camshaft with one cam for each pair of pumps
  const [cz, cd] = c.arr("tray.camshaft") as number[], [cl, cwid] = c.arr("tray.cam") as number[], shaft: Mesh[] = [barY(k, cd / 2, y0 + w + g, y1 - w - g, 0, cz, 16)];
  cylinders(c).forEach((y) => { const lobe = hull([...k.circleOutline(cd / 2 + g * 4, 12), ...k.circleOutline(cd / 4, 6).map(([a, b]): Vec2 => [a, b + cl - cd / 2])]).map(([a, b]): Vec2 => [a, cz + b]); shaft.push(alongY(k, lobe, y - cwid / 2, y + cwid / 2, g)); });
  return [k.part("engine_paint", paint), k.part("forged", shaft)];
}

export const components: GroupModule["components"] = {
  C_engine_block: (c) => {
    const [y0, y1] = blockEnds(c), [fw] = c.arr("block.foot") as number[], zb = c.p("frame.top"), top = c.arr("tray.foot")[1] + c.p("block.cell");
    const [hf, hh, hin] = c.arr("block.hold") as number[], ft = c.arr("block.foot")[1] as number, pitch = c.p("place.pitch"), ys = [cylinders(c)[0]! - pitch / 2, ...cylinders(c).map((y) => y + pitch / 2)];
    const nuts = [-1, 1].flatMap((s) => ys.map((y) => c.kit.translate(nut(c.kit, hf, hh), [s * (fw / 2 - hin), y, zb + ft])));
    return [c.kit.part("engine_paint", solidOf(c.kit, blockField(c), { min: [-fw / 2, y0, zb], max: [fw / 2, y1, top], cell: c.p("block.cell"), fine: c.p("block.fine") })), c.kit.part("fitting", nuts)];
  },
  C_crankshaft: crankshaft,
  C_rest_of_engine: restOfEngine,
  C_doors_left_row: (c) => doors(c, LEFT),
  C_doors_right_row: (c) => doors(c, RIGHT),
  C_liners_left_row: (c) => c.kit.part("machined", cylinders(c).map((y, i) => onRow(c, liner(c, i === opened(c) ? 48 : 16), y, LEFT))),
  C_liners_right_row: (c) => c.kit.part("machined", cylinders(c).map((y, i) => onRow(c, liner(c, i === opened(c) ? 48 : 16), y, RIGHT))),
  C_pistons_and_rods: pistonsAndRods,
  C_heads_left_row: (c) => heads(c, LEFT),
  C_heads_right_row: (c) => heads(c, RIGHT),
  C_valves: valves,
  C_valve_gear: valveGear,
  C_covers_left_row: (c) => covers(c, LEFT),
  C_covers_right_row: (c) => covers(c, RIGHT),
};
export { ROWS };
