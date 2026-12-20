// The electric actuator on top of the valve, in its own frame: x runs along its motor towards the hand wheel, z up, the stem in the middle.
// Its castings are fields (generator/field.ts); gears, threads and turned parts are skins (generator/skin.ts).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, around, hex, polar, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { type Field, behind, block, both, cut, join, limb, moved, ringed, rod, solidOf, spun, torus, turnedBy, within } from "../../../generator/field.ts";
import { thread } from "./valve.ts";

const BIG = 72, HAND = 32, SMALL = 20, X: Vec3 = [1, 0, 0];      // points round a ring
type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
/** A shape built along z, laid along x: its own z becomes x, so that heights are written as places along the motor. */
const lay = (c: Ctx, m: Mesh) => aim(c.kit, m, [0, 0, 0], X);
/** A field about the z axis, laid along x through [y, z]. */
const laid = (f: Field, [y, z]: Vec2): Field => moved(turnedBy(f, 1, Math.PI / 2), [0, y, z]);
/** The angle, in a shape laid along x, under which one looks from the axis `a` to the axis `b`, both [y, z]. */
const towards = (a: Vec2, b: Vec2) => Math.atan2(b[0] - a[0], -(b[1] - a[1]));

interface Teeth { count: number; /** where they meet those of the other gear */ at: number; up: number; down: number; play: number; /** middle of a tooth at height 0, and how it leans, in angle for each metre */ middle: number; lean?: number; flank?: number }
/** Points once round a toothed edge at the height `z`: four for each tooth. `inward`: the teeth point to the axis. */
function edge(t: Teeth, z: number, top = t.at + t.up): Vec3[] {
  const step = TAU / t.count, slope = Math.tan(t.flank ?? Math.PI / 9), half = step / 4 - t.play / 2 / t.at, crest = half - (top - t.at) * slope / t.at, root = half + t.down * slope / t.at;
  return Array.from({ length: t.count }, (_, i) => { const a = t.middle + i * step + (t.lean ?? 0) * z; return [polar(t.at - t.down, a - root, z), polar(top, a - crest, z), polar(top, a + crest, z), polar(t.at - t.down, a + root, z)]; }).flat();
}
/** A gear wheel between two heights with a round hole; `top`: the radius of its teeth where it changes over the height. */
function gear(c: Ctx, t: Teeth, hole: number, z0: number, z1: number, layers = 1, top?: (z: number) => number): Mesh {
  const s = new Skin(), n = HAND, rows = Array.from({ length: layers + 1 }, (_, i) => { const z = z0 + (z1 - z0) * i / layers; return s.loop(edge(t, z, top?.(z))); }), low = s.circle(hole, z0, n), high = s.circle(hole, z1, n);
  for (let i = 0; i < layers; i++) s.strip(rows[i]!, rows[i + 1]!); s.zip(low, rows[0]!); s.zip(high, rows.at(-1)!); s.strip(low, high);
  return s.solid(c.kit);
}
/** A ball bearing about z: two rings and the balls between them. */
function balls(c: Ctx, inner: number, outer: number, z0: number, z1: number): Mesh {
  const k = c.kit, w = (outer - inner) * .3, r = (outer - inner) * .27, m = (inner + outer) / 2, n = Math.floor((TAU * m) / (r * c.p("shape.balls"))), e = c.p("fits.edge") / 2, shield = (z: number) => ringOf(k, inner + w, outer - w, z, z + e, HAND, 0);
  return k.merge(ringOf(k, inner, inner + w, z0, z1, HAND, e), ringOf(k, outer - w, outer, z0, z1, HAND, e), around(k, k.translate(k.sphere(r, { segments: 8 }), [m, 0, (z0 + z1) / 2]), n), shield(z0 + e), shield(z1 - e * 2));
}
const worm = (c: Ctx) => c.arr("place.worm") as Vec2, wheel = (c: Ctx) => c.arr("place.wheel") as Vec2, motor = (c: Ctx) => c.arr("place.motor") as Vec2;
/** The two pairs of gears: how the teeth of each stand, so that a tooth of one faces a gap of the other. */
function pairs(c: Ctx) {
  const [big, small, pin, hand] = c.arr("worm.teeth") as Four, play = c.arr("gear.tooth")[2], lean = Math.tan(c.p("worm.slant")), [, , ra, ha] = c.arr("worm.helical") as Four, [, , rb, hb] = c.arr("motor.pinion") as Four, [, , rc, hc] = c.arr("worm.pinion") as Four, [, , rd, hd] = c.arr("hand_wheel.gear") as Four;
  const up = towards(worm(c), motor(c)), over = towards(worm(c), wheel(c)), one = (count: number, at: number, h: number, middle: number, l = 0): Teeth => ({ count, at, up: h, down: h + play, play, middle, lean: l / at });
  return { helical: one(big, ra, ha, up, lean), motor: one(small, rb, hb, up + Math.PI + Math.PI / small, -lean), pinion: one(pin, rc, hc, over), hand: one(hand, rd, hd, over + Math.PI + Math.PI / hand) };
}

export const components: GroupModule["components"] = {
  C_housing(c) {
    const k = c.kit, [bd, bh, sd, sh] = c.arr("housing.base") as Four, [dd, dz, dw] = c.arr("housing.drum") as Vec3, [x0, x1, y0, y1, z0, z1] = c.arr("housing.body") as Six, [ed, el] = c.arr("housing.end") as Vec2, [a0, a1, b0, b1, c0, c1] = c.arr("housing.box") as Six, [l0, l1, lt, lo] = c.arr("housing.lip") as Four;
    const [fz, rz, ri, ro, sr] = c.arr("housing.floor") as Five, [tw, tp, tc] = c.arr("housing.bores") as Vec3, deep = c.p("housing.chamber"), [px, py, pr, ph] = c.arr("housing.conduits") as Four, fil = c.p("housing.fillet"), e = c.p("fits.edge"), gap = c.p("fits.gap"), w = worm(c), h = wheel(c), m = motor(c), [circle, bolt] = c.arr("yoke.plate_bolts") as Vec2, wall = dw;
    const round = join(c.p("housing.drum_fillet"), rod([0, 0, 0], [0, 0, bh], bd / 2, e * 2), rod([0, 0, bh / 2], [0, 0, dz], dd / 2, e)), box = block([a0, b0 + lt / 2, c0], [a1, b1, c1], fil), lip = block([l0, b0, c0 - lo], [l1, b0 + lt, c1 + lo], lt / 2 - gap);
    const bosses = both(join(0, rod([px, py, c1 - fil], [px, py, c1 + e * 4], pr), rod([px, py, c0 - e * 4], [px, py, c0 + fil], pr)), 0);
    const [pl, pp, pt, pz] = c.arr("housing.plate") as Four, pad = block([-pl / 2 - e * 3, dd / 2 - dw, pz - e * 3], [pl / 2 + e * 3, dd / 2 + e * 2, pz + pp + e * 3], e);      // the name plate's pad, cast on
    const out = join(fil / 2, within(0, join(fil, round, block([x0 + e, y0, z0], [x1, y1, z1], fil), rod([x0, ...m], [x0 + el, ...m], ed / 2, e * 2), box), block([x0, b0, -1], [x1, 1, 1])), lip, bosses, pad), rest = rod([0, 0, dz], [0, 0, dz * 2], c.arr("cover.plate")[0] / 2 + e);
    const inside = join(0, rod([0, 0, fz], [0, 0, dz * 2], dd / 2 - dw, fil / 2)), ring = cut(rod([0, 0, 0], [0, 0, rz], ro, e), 0, rod([0, 0, fz], [0, 0, rz * 2], ri));
    const tunnel = rod([x0 * 2, ...w], [x1 * 2, ...w], tw), passage = rod([x0 * 2, ...h], [x1 * 2, ...h], tp), chamber = join(fil, rod([x0 * 2, ...w], [deep, ...w], tc + e), rod([x0 * 2, ...h], [deep, ...h], tp + e)), room = block([a0 + wall, b0 * 2, c0 + wall], [a1 - wall, b1 - wall / 2 - e, c1 - wall], fil);
    const holes = both(join(0, rod([px, py, c1 - wall * 2], [px, py, c1 * 2], ph), rod([px, py, -c1], [px, py, c0 + wall * 2], ph)), 0), n = c.p("yoke.plate_bolt_count"), threads = ringed(rod([circle / 2, 0, -bh], [circle / 2, 0, bh * .75], bolt / 2), n, Math.PI / n);
    const f = join(0, cut(out, 0, cut(inside, 0, ring), tunnel, passage, chamber, room, holes, threads, rest, rod([0, 0, -bh], [0, 0, dz], sr), behind([0, b0, 0], [0, 1, 0])), cut(rod([0, 0, -sh], [0, 0, e], sd / 2, e / 2), 0, rod([0, 0, -bh], [0, 0, bh], sr)));
    const iron = solidOf(k, f, { min: [Math.min(x0, l0), b0, -sh], max: [l1, bd / 2, c1 + lo], cell: c.arr("shape.cells")[0]!, fine: gap * .8 });
    const [, rt, rout, rh] = c.arr("sleeve.bearing") as Four, race = ringOf(k, c.arr("sleeve.radii")[0] + rt + gap / 2, rout, fz + gap * 5, fz + gap * 5 + rh, BIG, e / 2);
    const plate = k.place(k.box(pl, pt, pp), [0, dd / 2 + e * 2 + pt / 2, pz]);
    return [k.part("paint_actuator", iron), k.part("bearing_steel", race), k.part("plate_metal", plate)];
  },

  C_housing_cover(c) {
    const k = c.kit, [d, z0, z1] = c.arr("cover.plate") as Vec3, [d0, d1, top, hole] = c.arr("cover.dome") as Four, [circle, flats, high] = c.arr("cover.bolts") as Vec3, [n, eyes] = c.arr("cover.count") as Vec2, [er, eb] = c.arr("cover.eye") as Vec2, [ri, ro, low, seat, room, spig, sr] = c.arr("cover.pocket") as number[] as [number, number, number, number, number, number, number], e = c.p("fits.edge"), gap = c.p("fits.gap");
    const profile: Corner[] = [[hole / 2, room], [ri, room], [ri, low], [ro, low, e], [ro, z0 - spig], [sr, z0 - spig, e], [sr, z0], [d / 2, z0, e], [d / 2, z1, e * 2], [d0 / 2, z1], [d1 / 2, top, e * 2], [hole / 2, top, e]];
    const inner = c.arr("sleeve.radii")[2] + c.arr("sleeve.bearing")[1] + gap / 2, race = ringOf(k, inner, c.arr("sleeve.bearing")[2], seat - c.arr("sleeve.bearing")[3], seat + gap * 3, BIG, e / 2);
    const step = TAU / n, eyeAt = new Set(Array.from({ length: eyes }, (_, i) => Math.round((i * n) / eyes))), all = Array.from({ length: n }, (_, i) => i), head = k.translate(hex(k, flats, high), [circle / 2, 0, z1 + gap]);
    const lift = k.translate(k.merge(k.cylinder(flats / 2, e * 2, { segments: SMALL }), k.translate(k.rotate(ringBar(c, er, eb), X, Math.PI / 2), [0, 0, e * 2 + er + eb - gap])), [circle / 2, 0, z1 + gap]);
    return [k.part("paint_actuator", turned(k, rounded(profile), BIG)), k.part("bearing_steel", race), k.part("bolt_steel", ...all.map((i) => k.rotate(eyeAt.has(i) ? lift : head, [0, 0, 1], i * step)))];
  },

  C_stem_cover(c) {
    const k = c.kit, [d, t, z0, z1] = c.arr("stem_cover.pipe") as Four, [cd, c0, c1] = c.arr("stem_cover.cap") as Vec3, gap = c.p("fits.gap"), e = c.p("fits.edge");
    const cap = turned(k, rounded([[0, z1 + gap], [d / 2 + gap, z1 + gap], [d / 2 + gap, c0], [cd / 2, c0, e], [cd / 2, (c0 + c1) / 2, e], [cd / 2 - e * 2, (c0 + c1) / 2 + e], [cd / 2 - e * 4, c1, e * 2], [0, c1]]), BIG);
    return k.part("paint_actuator", ringOf(k, d / 2 - t, d / 2, z0, z1, BIG, e / 2), cap);
  },

  C_drive_sleeve(c) {
    const k = c.kit, [z0, z1, lug, z2, z3] = c.arr("sleeve.heights") as Five, [r0, r1, r2, plain, root, crest] = c.arr("sleeve.radii") as Six, from = c.p("sleeve.splines"), n = c.p("sleeve.spline_count"), [lr, lh, half] = c.arr("sleeve.lugs") as Vec3, [roll, rt, , rh] = c.arr("sleeve.bearing") as Four, rollers = c.p("sleeve.bearing_count"), e = c.p("fits.edge"), gap = c.p("fits.gap"), s = new Skin();
    const inner = Array.from({ length: n }, (_, i) => [.5, .52, .98, 1].map((q, j) => [j === 0 || j === 3 ? root : crest, (i + q) * TAU / n] as Vec2)).flat(), ring = (z: number) => s.loop(inner.map(([r, a]) => polar(r, a, z)));
    const [low, high] = s.lathe([[plain, z0], [r0 - e, z0], [r0, z0 + e], [r0, z1], [r1, z1], [r1, z2], [r2, z2], [r2, z3 - e], [r2 - e, z3]], n * 4), a = ring(from), b = ring(z3), step = s.circle(plain, from, n * 4); s.zip(b, high); s.strip(a, b); s.zip(step, a); s.strip(low, step);
    const dogs = both(within(0, spun([[r1 - e, lug], [lr, lug], [lr, lug + lh], [r1 - e, lug + lh]]), block([-half, 0, 0], [half, lr * 2, z3])), 1);
    const lugs = solidOf(k, dogs, { min: [-half, -lr, lug], max: [half, lr, lug + lh], cell: lh / 6, fine: gap });
    const cage = (r: number, z: number) => [ringOf(k, r + gap / 2, r + rt - roll * 2, z, z + rh, BIG, e / 2), around(k, k.translate(k.cylinder(roll - gap / 2, rh - e * 2, { segments: 10 }), [r + rt - roll, 0, z + e]), rollers)], floor = c.arr("housing.floor")[0] + gap * 5, seat = c.arr("cover.pocket")[3] - rh;
    return [k.part("gear_steel", s.solid(k, 35), lugs), k.part("bearing_steel", ...cage(r0, floor), ...cage(r2, seat))];
  },

  C_worm_gear(c) {
    const k = c.kit, [at, wide, hole, mid] = c.arr("gear.size") as Four, [up, down, play] = c.arr("gear.tooth") as Vec3, n = c.p("gear.teeth"), [, , rr] = c.arr("worm.thread") as Vec3, w = worm(c), [lr, lh, half] = c.arr("sleeve.lugs") as Vec3, gap = c.p("fits.gap"), e = c.p("fits.edge"), far = -w[0];
    // the worm lies in front of it: a gap between two teeth looks straight at it. The true teeth lean by 4 degrees, as the thread does; these stand
    // upright, so that the gear can be lifted straight off in the picture
    const t: Teeth = { count: n, at, up, down, play, middle: -Math.PI / 2 + Math.PI / n }, z0 = mid - wide / 2, z1 = mid + wide / 2, top = (z: number) => Math.min(at + up * c.p("shape.tooth_top"), far - Math.sqrt(Math.max(0, (rr + play) ** 2 - (z - mid) ** 2)));
    const lugs = solidOf(k, both(within(0, spun([[hole, z1 - e], [lr, z1 - e], [lr, z1 + lh], [hole, z1 + lh]]), block([0, -half, 0], [lr * 2, half, z1 * 2])), 0), { min: [-lr, -half, z1 - e], max: [lr, half, z1 + lh], cell: lh / 6, fine: gap });
    const spacer = ringOf(k, hole, lr - e, c.arr("housing.floor")[0] + gap * 6 + c.arr("sleeve.bearing")[3], z0 - gap, BIG, e / 2);
    return [k.part("bronze", gear(c, t, hole, z0, z1, 6, top), lugs), k.part("gear_steel", spacer)];
  },

  C_stem_nut(c) {
    const k = c.kit, [z0, z1] = c.arr("nut.heights") as Vec2, [plain, crest, root] = c.arr("nut.radii") as Vec3, from = c.p("sleeve.splines"), n = c.p("sleeve.spline_count"), [ri, rt] = c.arr("nut.bore") as Vec2, [l0, l1, lr] = c.arr("nut.lock") as Vec3, pitch = c.p("stem.pitch"), starts = Math.round(c.p("stem.lead") / pitch), gap = c.p("fits.gap"), e = c.p("fits.edge"), s = new Skin(), m = n;
    const outer = Array.from({ length: n }, (_, i) => [.04, .46, .48, 1].map((q, j) => [j < 2 ? crest : root, (i + q) * TAU / n ] as Vec2)).flat(), ring = (z: number) => s.loop(outer.map(([r, a]) => polar(r, a, z)));
    // its thread stands half a thread beside that of the stem, whose angle is the model's and not the actuator's
    const bore = thread(s, ri, rt, pitch, starts, -c.p("place.height") - (c.p("place.turn") / TAU) * starts * pitch + pitch / 2, z0 + e, z1 - e, m);
    const [low, up] = s.lathe([[rt, z0], [plain - e, z0], [plain, z0 + e], [plain, from + gap * 2]], m), a = ring(from + gap * 2), b = ring(z1), top = s.circle(rt, z1, m);
    s.strip(low, bore.low); s.zip(up, a); s.strip(a, b); s.zip(top, b); s.strip(top, bore.high);
    const slots = cut(rod([0, 0, l0 + gap], [0, 0, l1], lr, e), 0, rod([0, 0, 0], [0, 0, l1 * 2], rt), ringed(block([rt - e, -e * 2, l1 - e * 3], [lr * 2, e * 2, l1 * 2]), 4));
    return [k.part("bronze", s.solid(k, 35)), k.part("gear_steel", solidOf(k, slots, { min: [-lr, -lr, l0], max: [lr, lr, l1], cell: c.arr("shape.cells")[1]!, fine: gap }))];
  },

  C_worm_shaft(c) {
    const k = c.kit, [x0, x1, r0, r1] = c.arr("worm.shaft") as Four, [rp, rc, rr, half] = c.arr("worm.thread") as Four, [s0, s1, so, si] = c.arr("worm.springs") as Four, count = c.p("worm.spring_count"), [b0, b1, br] = c.arr("worm.bearing") as Vec3, [p0, p1] = c.arr("worm.pinion") as Vec2, [c0, c1, cr, cg, ch] = c.arr("worm.clutch") as Five, [h0, h1] = c.arr("worm.helical") as Vec2, p = pairs(c), e = c.p("fits.edge"), gap = c.p("fits.gap"), lead = TAU * c.arr("gear.size")[0] / c.p("gear.teeth"), play = c.arr("gear.tooth")[2], s = new Skin(), n = SMALL + 2;
    // the worm: a thread of one start, right hand
    const slope = Math.tan(Math.PI / 9), mid = lead / 4 - play / 2, crest = (mid - (rc - rp) * slope) / lead, root = (mid + (rp - rr) * slope) / lead;
    const t = screw(s, rr, rc, lead, [.5 - root, .5 - crest, .5 + crest, .5 + root], -lead / 2 - lead / 4, -half, half, n), a = s.circle(r1 + gap, -half, n), b = s.circle(r1 + gap, half, n); s.strip(a, t.low); s.strip(b, t.high); s.strip(a, b);
    const wormed = s.solid(k, 35);
    const shaft = turned(k, rounded([[0, x0], [r0, x0, e], [r0, p0 - e * 4], [r1, p0 - e * 4, e], [r1, s0 - e * 4, e], [r0, s0 - e * 4], [r0, x1, e], [0, x1]]), HAND);
    const size = (s1 - s0) / count, disc = (x: number, up: boolean) => { const q = size * .42, d = up ? size - q : 0, i = up ? 0 : size - q; return turned(k, [[si, x + i], [so, x + d], [so, x + d + q - gap / 2], [si, x + i + q - gap / 2]], HAND); };
    const springs = Array.from({ length: count }, (_, i) => disc(s0 + i * size, i % 2 === 0)), collar = (u0: number, u1: number, r: number, i = r1 + gap) => ringOf(k, i, r, u0, u1, HAND, e);
    const dog = (u0: number, u1: number, r: number, a0: number) => [0, 1].map((q) => k.rotate(k.place(k.box(r - r1 - e * 2, r * .8, u1 - u0), [(r + r1) / 2, 0, u0]), [0, 0, 1], a0 + q * Math.PI));
    const clutch = turned(k, rounded([[r0 + gap, c0 + ch], [cr, c0 + ch, e], [cr, c0 + ch * 2], [cg, c0 + ch * 2], [cg, c1 - ch * 2], [cr, c1 - ch * 2], [cr, c1 - ch, e], [r0 + gap, c1 - ch]]), HAND);
    const steel = [wormed, collar(half + e, s0 - gap, so * .8), collar(s1 + gap, s1 + gap + e * 5, so * .8, r0 + gap), clutch, ...dog(c0, c0 + ch + gap, cr, 0), ...dog(c1 - ch - gap, c1, cr, 0), gear(c, p.helical, r0 + gap, h0, h1), gear(c, p.pinion, r1 + gap, p0, p1), k.translate(hex(k, c.p("worm.end_nut"), e * 4), [0, 0, x1 - e * 5])];
    return [k.part("bright_steel", ...[shaft].map((q) => lay(c, q))), k.part("gear_steel", ...steel.map((q) => lay(c, q))), k.part("bearing_steel", lay(c, balls(c, r1 + gap, br, b0, b1))), k.part("spring_steel", ...springs.map((q) => lay(c, q)))];
  },

  C_clutch_housing(c) {
    const k = c.kit, [x0, x1, od, id, end] = c.arr("clutch_housing.body") as Five, [rd, rt] = c.arr("clutch_housing.rim") as Vec2, [circle, flats, high] = c.arr("clutch_housing.bolts") as Vec3, hole = c.p("clutch_housing.hole") / 2, n = c.p("clutch_housing.count"), [t0, t1, reach, far] = c.arr("clutch_housing.trippers") as Four, e = c.p("fits.edge"), gap = c.p("fits.gap"), m = motor(c), w = worm(c);
    const shell = turned(k, rounded([[hole, x0 + gap], [od / 2, x0 + gap, e * 2], [od / 2, x1 - rt, 0], [rd / 2, x1 - rt, e], [rd / 2, x1, e], [id / 2, x1, e], [id / 2, x0 + end, e], [hole, x0 + end, e]]), BIG), bolts = around(k, k.translate(k.rotate(hex(k, flats, high), X, Math.PI), [circle / 2 + flats * .2, 0, x1 - rt - gap]), n, Math.PI / n);
    const finger = (sg: number) => { const y = w[0] + sg * reach; return solidOf(k, within(e / 2, limb([(t0 + t1) / 2, y, w[1] + far * .9], [(t0 + t1) / 2, w[0] + sg * (reach * .9), w[1] - e * 4], e * 5, e * 3), block([t0 + (sg > 0 ? 0 : (t1 - t0) / 2 + gap), -1, -1], [t1 - (sg > 0 ? (t1 - t0) / 2 + gap : 0), 1, 1])), { min: [t0, y - e * 8, w[1] - e * 10], max: [t1, y + e * 8, w[1] + far + e * 8], cell: c.arr("shape.cells")[2]!, fine: gap }); };
    return [k.part("paint_actuator", k.translate(lay(c, shell), [0, ...m])), k.part("bolt_steel", k.translate(lay(c, bolts), [0, ...m])), k.part("gear_steel", finger(1), finger(-1))];
  },

  C_motor(c) {
    const k = c.kit, [sd, s1, s0, st] = c.arr("motor.shell") as Four, [hd, hw] = c.arr("motor.shield") as Vec2, [x0, ed, x1] = c.arr("motor.end") as Vec3, [nx, fd, ft, nd, flare] = c.arr("motor.neck") as Five, [circle, flats, high] = c.arr("motor.bolts") as Vec3, [tr, tb] = c.arr("motor.ties") as Vec2, ties = c.p("motor.tie_count"), [i0, i1, io, ii] = c.arr("motor.iron") as Four, [wl, w0, w1] = c.arr("motor.windings") as Vec3, [rr, re, ri] = c.arr("motor.rotor") as Vec3, [a0, a1, ar, ap] = c.arr("motor.shaft") as Four, [p0, p1] = c.arr("motor.pinion") as Vec2, [br, bw] = c.arr("motor.bearings") as Vec2, n = c.p("clutch_housing.count"), e = c.p("fits.edge"), gap = c.p("fits.gap"), R = sd / 2, H = hd / 2, wall = c.p("motor.shield_wall"), [nf, nh, ear] = c.arr("motor.tie_ends") as Vec3;
    const shell = ringOf(k, R - st, R, s0 + gap, s1 - gap, BIG), hole = c.p("clutch_housing.hole") / 2 - gap;
    // the shield towards the gears carries the neck and the flange; both shields are cups with a seat for a bearing
    const front = turned(k, rounded([[ar + e * 2, nx + ft], [hole, nx + ft, e], [hole, nx], [fd / 2, nx, e * 2], [fd / 2, nx - ft, e * 2], [nd / 2, nx - ft, e * 8], [nd / 2, flare, e * 14], [H, s1 + hw, e * 12], [H, s1, e], [R - st * 2, s1], [R - st * 2, s1 + hw - wall, e * 6], [br + wall, s1 + hw - wall, e * 4], [br + wall, flare - wall, e * 4], [br + gap, flare - wall], [br + gap, flare - wall + bw + gap * 3], [ar + e * 2, flare - wall + bw + gap * 3]]), BIG);
    const back = turned(k, rounded([[0, x0], [ed / 2, x0, e * 2], [ed / 2, x1, 0], [H - hw, x1, e * 4], [H, x1 + hw * .8, e * 6], [H, s0, e], [R - st * 2, s0], [R - st * 2, x1 + hw, e * 6], [br + wall, x1 + wall, e * 4], [br + wall, x1 + wall + bw, e], [br + gap, x1 + wall + bw], [br + gap, x1 + wall - gap * 2], [ar + e, x1 + wall - gap * 2], [ar + e, x0 + wall], [0, x0 + wall]]), BIG);
    const bolts = around(k, k.translate(k.rotate(hex(k, flats, high), X, Math.PI), [circle / 2 - flats * .28, 0, nx - ft - gap]), n), lo = s0 - hw * .6 - nh, hi = s1 + hw * .6 + nh, tie = around(k, k.merge(k.translate(k.cylinder(tb, hi - lo, { segments: 10 }), [tr, 0, lo]), k.translate(hex(k, nf, nh), [tr, 0, lo]), k.translate(hex(k, nf, nh), [tr, 0, hi - nh])), ties, Math.PI / 4), ears = around(k, k.merge(...[s0 - hw * .6, s1].map((z) => k.place(k.roundedBox(ear, ear, hw * .6, tb * .8), [tr - tb * .6, 0, z]))), ties, Math.PI / 4);      // a nut at each end, the rod's ends inside them
    const shaft = turned(k, rounded([[0, a0], [ar, a0, e], [ar, flare + e * 10], [ap, flare + e * 12], [ap, a1, e], [0, a1]]), HAND), iron = ringOf(k, ii, io, i0, i1, BIG, 0), coil = (u0: number, u1: number) => ringOf(k, w0, w1, u0, u1, BIG, e * 6), rings = [ringOf(k, ri, rr, i0 - re, i0 - gap, BIG, e), ringOf(k, ri, rr, i1 + gap, i1 + re, BIG, e)], rotor = ringOf(k, ar + gap, rr, i0, i1, BIG);
    const at = (...l: Mesh[]) => l.map((q) => lay(c, q)), b = [balls(c, ar + gap, br, flare - wall, flare - wall + bw), balls(c, ar + gap, br, x1 + wall, x1 + wall + bw)];
    return [k.part("paint_motor", ...at(shell, front, back, ears)), k.part("bolt_steel", ...at(bolts, tie)), k.part("laminated_iron", ...at(iron, rotor)), k.part("copper", ...at(coil(i0 - wl, i0 - gap), coil(i1 + gap, i1 + wl))), k.part("aluminium", ...at(...rings)), k.part("bright_steel", ...at(shaft)), k.part("bearing_steel", ...at(...b)), k.part("gear_steel", ...at(gear(c, pairs(c).motor, ap + gap, p0, p1)))];
  },

  C_bearing_cap(c) {
    const k = c.kit, [x0, x1, y0, y1, z0, z1] = c.arr("cap.body") as Six, [pt, , pc] = c.arr("cap.plate") as Vec3, [flats, high, br] = c.arr("cap.bolts") as Vec3, n = c.p("cap.count"), w = worm(c), h = wheel(c), tw = c.arr("housing.bores")[0], [l0, l1, sr] = c.arr("hand_wheel.seal") as Vec3, hs = c.arr("hand_wheel.shaft")[2], l = c.arr("lever.pivot") as Vec2, lr = c.arr("lever.shaft")[2], fil = c.p("housing.fillet"), e = c.p("fits.edge"), gap = c.p("fits.gap"), r = (y1 - y0) / 2, my = (y0 + y1) / 2;
    const outline = join(fil, rod([x0, my, z0 + r * .78], [x1, my, z0 + r * .78], r * .86, e), rod([x0, h[0], h[1]], [x1, h[0], h[1]], z1 - h[1], e), rod([x0, ...l], [x1 + e * 2, ...l], c.p("cap.lever_boss"), e), block([x0, y0, (z0 + z1) / 2], [x1, y1, z1 - fil], fil / 2));
    const f = cut(within(e, outline, block([x0, y0 * 2, 0], [x1 + e * 2, 1, 1])), 0, rod([0, ...w], [x1 * 2, ...w], tw), rod([0, ...h], [x1 * 2, ...h], sr + gap), rod([0, ...l], [x1 * 2, ...l], lr + gap));
    const six = Array.from({ length: 6 }, (_, i): Vec2 => [Math.cos(i * TAU / 6) * pc, Math.sin(i * TAU / 6) * pc]), plate = k.translate(k.extrude(six, pt), [0, 0, x1 + gap]), heads = around(k, k.translate(hex(k, flats, high), [br, 0, x1 + gap * 2 + pt]), n, Math.PI / n);
    const corner = [[y0 + e * 8, z1 - e * 16], [y1 - e * 8, z1 - e * 14], [y0 + e * 10, z0 + e * 10], [y1 - e * 10, z0 + e * 10]].map(([y, z]) => k.translate(aim(k, hex(k, ...(c.arr("cap.corner_bolts") as Vec2)), [0, 0, 0], X), [x1 + gap, y!, z!]));
    return [k.part("paint_actuator", solidOf(k, f, { min: [x0, y0 - fil, z0 - fil], max: [x1 + e * 2, y1 + fil, z1 + e], cell: c.arr("shape.cells")[3]!, fine: gap }), k.translate(lay(c, plate), [0, ...w])), k.part("bolt_steel", k.translate(lay(c, heads), [0, ...w]), ...corner), k.part("trim_steel", k.translate(lay(c, ringOf(k, hs + gap, sr, (l0 + l1) / 2, l1, HAND, e)), [0, ...h])), k.part("bearing_steel", k.translate(lay(c, balls(c, hs + gap, sr, l0, (l0 + l1) / 2 - gap)), [0, ...h]))];
  },

  C_hand_wheel(c) {
    const k = c.kit, R = c.p("hand_wheel.diameter") / 2, plane = c.p("hand_wheel.plane"), [rim, s0, s1] = c.arr("hand_wheel.rim") as Vec3, [h0, h1, hr] = c.arr("hand_wheel.hub") as Vec3, [end, g0, g1] = c.arr("hand_wheel.grip") as Vec3, r = c.arr("hand_wheel.shaft")[2], e = c.p("fits.edge"), gap = c.p("fits.gap"), x = plane - rim, ring = R - rim;
    const spoke = limb([(h0 + h1) / 2 + e * 2, 0, -hr / 2], [x, 0, -ring], s0, s1), spokes: Field = (a, b, z) => { const t = Math.round(Math.atan2(b, -z) / (TAU / 3)) * (TAU / 3), cs = Math.cos(t), sn = Math.sin(t); return spoke(a, cs * b + sn * z, cs * z - sn * b); };
    const f = cut(join(e * 5, torus([x, 0, 0], 0, ring, rim), spokes, rod([h0, 0, 0], [h1, 0, 0], hr, e * 2), rod([x, 0, -ring], [plane + e * 2, 0, -ring], g0 * .9, e)), 0, rod([0, 0, 0], [plane * 2, 0, 0], r + gap));
    const iron = solidOf(k, f, { min: [h0, -R, -R - e * 4], max: [plane + e * 2, R, R], cell: c.arr("shape.cells")[4]!, fine: c.arr("shape.fine")[0]! });
    const grip = k.translate(lay(c, turned(k, rounded([[0, plane + e * 2 + gap], [g1, plane + e * 2 + gap, e], [g0, plane + (end - plane) * .55, e * 10], [g1 + e, end - e * 3, e * 4], [0, end]]), SMALL)), [0, 0, -ring]);
    return [k.part("paint_wheel", iron), k.part("grip", grip), k.part("bolt_steel", lay(c, ringOf(k, r + gap, c.p("hand_wheel.washer"), h1 + gap, h1 + e * 3, SMALL, e / 2)))];
  },
  C_hand_wheel_shaft(c) {
    const k = c.kit, [x0, x1, r] = c.arr("hand_wheel.shaft") as Vec3, [p0, p1] = c.arr("hand_wheel.gear") as Vec2, e = c.p("fits.edge");
    return [k.part("bright_steel", lay(c, turned(k, rounded([[0, x0], [r, x0, e], [r, x1, e], [0, x1]]), SMALL))), k.part("gear_steel", lay(c, gear(c, pairs(c).hand, r + c.p("fits.gap"), p0, p1)))];
  },

  C_declutch_lever(c) {
    const k = c.kit, [x0, x1, r] = c.arr("lever.shaft") as Vec3, [h0, h1, hr] = c.arr("lever.hub") as Vec3, [far, out, wide, t] = c.arr("lever.arm") as Four, up = c.p("lever.rise"), e = c.p("fits.edge"), gap = c.p("fits.gap"), m = (h0 + h1) / 2, a: Vec3 = [m, 0, 0], b: Vec3 = [m + out, -far * Math.cos(up), far * Math.sin(up)];
    // a flat bar: a round one between two planes that follow it
    const w = out / far, bar = within(e, limb(a, b, wide / 2, wide / 2 - e), (x, y) => Math.abs(x - m + y * w / Math.cos(up)) - t), toe = limb([b[0], b[1] + e * 2, b[2] + wide / 3], [b[0] + out * .8, b[1] - e * 2, b[2] - wide * .45], t + e, t);
    const f = cut(join(e * 2, bar, rod([h0, 0, 0], [h1, 0, 0], hr, e), toe), 0, rod([0, 0, 0], [h1 * 2, 0, 0], r + gap));
    return [k.part("paint_lever", solidOf(k, f, { min: [h0 - e * 2, b[1] - wide, -wide], max: [b[0] + out * 2, hr, b[2] + wide], cell: c.arr("shape.cells")[5]!, fine: gap })), k.part("bright_steel", lay(c, turned(k, rounded([[0, x0], [r, x0, e], [r, x1, e], [0, x1]]), SMALL)))];
  },

  C_switch_cover(c) {
    const k = c.kit, [y0, y1, more] = c.arr("switch_cover.flange") as Vec3, [x0, x1, z0, z1, y2, wall, r] = c.arr("switch_cover.box") as number[] as [number, number, number, number, number, number, number], [flats, high] = c.arr("switch_cover.bolts") as Vec2, along = c.arr("switch_cover.bolts_along") as Vec3, ends = c.arr("switch_cover.bolts_end") as Vec3, [hx, hr, hh] = c.arr("switch_cover.hinge") as Vec3, [l0, l1, , lo] = c.arr("housing.lip") as Four, [, , , , c0, c1] = c.arr("housing.box") as Six, e = c.p("fits.edge"), gap = c.p("fits.gap"), [f0, f1] = [c0 - lo, c1 + lo];
    const box = within(0, block([x0, y2, z0], [x1, y0 + r * 2, z1], r), block([-1, y2, -1], [1, y0, 1])), rim = block([l0, y1, f0], [l1, y0, f1], (y0 - y1) / 2 - gap), room = block([x0 + wall, y2 + wall, z0 + wall], [x1 - wall, y0 + r * 2, z1 - wall], r);      // rounded inside as outside: the edges are thicker than the walls
    const f = cut(join(e * 4, box, rim), 0, room, behind([0, y0, 0], [0, -1, 0])), iron = solidOf(k, f, { min: [l0, y2, f0], max: [l1, y0, f1], cell: wall * .7, fine: c.arr("shape.fine")[1]! }); void more;
    const head = aim(k, hex(k, flats, high), [0, 0, 0], [0, -1, 0]), edge = (f0 + z0) / 2, heads = [...along.flatMap((x) => [[x, edge], [x, f1 - edge + f0]]), ...ends.map((z) => [(x1 + l1) / 2, z])].map(([x, z]) => k.translate(head, [x!, y1 - gap, z!]));
    const knuckle = (z: number) => k.merge(k.translate(k.cylinder(hr, hh, { segments: SMALL }), [hx, y1 - hr / 2, z]), k.place(k.box(l0 - hx + hr, hr, hh * .8), [(hx + l0 + hr) / 2, y1 - hr / 2, z + hh * .1]));
    const node: Vec3 = [-hx, -(y1 - hr / 2), 0], at = (m: Mesh) => k.translate(m, node);
    return [k.part("paint_actuator", at(iron), at(knuckle(f0 + hh)), at(knuckle(f1 - hh * 2))), k.part("bolt_steel", ...heads.map(at))];
  },

  C_limit_switch(c) {
    const k = c.kit, [x0, x1, y0, y1, z0, z1] = c.arr("limit_switch.frame") as Six, [thin, stand] = c.arr("limit_switch.contact") as Vec2, [r, long, q] = c.arr("limit_switch.drums") as Vec3, [drums, per] = c.arr("limit_switch.count") as Vec2, e = c.p("fits.edge"), gap = c.p("fits.gap"), step = (x1 - x0) / drums, gears = y1 - (y1 - y0) * .42, low = gears - gap;
    const frame = k.merge(k.place(k.roundedBox(x1 - x0, y1 - gears, z1 - z0, e * 2), [(x0 + x1) / 2, (y1 + gears) / 2, z0]), ...[z0 + e, z1 - e * 4].map((z) => k.place(k.box(x1 - x0 - e * 2, r * 2 + e * 2, e * 3), [(x0 + x1) / 2, low - r, z])));      // the case with the gears, and the two plates the drums turn in
    const drum = (i: number) => k.translate(k.cylinder(r, long * 2, { segments: SMALL }), [x0 + (i + .5) * step, low - r - e, (z0 + z1) / 2 - long]), shafts = Array.from({ length: drums }, (_, i) => k.translate(k.cylinder(e * 2, z1 - z0 - e * 4, { segments: 10 }), [x0 + (i + .5) * step, low - r - e, z0 + e * 2]));
    const contact = (i: number, j: number) => { const x = x0 + (i + .5) * step, z = (z0 + z1) / 2 - long + (j + .5) * long * 2 / per; return [k.place(k.box(step * .72, thin, q), [x, low - r * 2 - e * 2, z - q / 2]), ...[-1, 1].map((s) => k.translate(aim(k, k.cylinder(q * .6, e * 3, { segments: 8 }), [0, 0, 0], [0, -1, 0]), [x + s * step * .3, low - r * 2 - stand, z]))]; };
    return [k.part("bronze", frame), k.part("moulded", ...Array.from({ length: drums }, (_, i) => drum(i))), k.part("bright_steel", ...shafts), k.part("brass", ...Array.from({ length: drums }, (_, i) => Array.from({ length: per }, (_, j) => contact(i, j)).flat()).flat()), k.part("bolt_steel", posts(c, x0, x1, y1, z0, z1))];
  },

  C_torque_switch(c) {
    const k = c.kit, [x0, x1, y0, y1, z0, z1] = c.arr("torque_switch.body") as Six, [r, t, q] = c.arr("torque_switch.dial") as Vec3, e = c.p("fits.edge"), gap = c.p("fits.gap"), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, front = (m: Mesh, x: number, y: number, z: number) => aim(k, m, [x, y, z], [0, -1, 0]), [kr, ko, sl] = c.arr("torque_switch.knob") as Vec3;
    const body = k.place(k.roundedBox(x1 - x0, y1 - y0, z1 - z0, e * 3), [mx, (y0 + y1) / 2, z0]), dial = front(k.cylinder(r, t, { segments: HAND }), mx, y0 - gap, mz), pointer = (a: number) => k.translate(k.rotate(k.place(k.box(e * 3, t / 2, r * .86), [0, -t / 4, 0]), [0, 1, 0], a), [mx, y0 - t - gap * 2, mz]), knob = front(k.cylinder(kr, t, { segments: 14 }), mx, y0 - ko - gap * 3, mz);
    const screws = [-1, 1].flatMap((s) => [-1, 1].map((u) => front(k.cylinder(q, sl, { segments: 12 }), mx + s * (x1 - x0) * .38, y0 - gap, mz + u * (z1 - z0) * .36)));
    return [k.part("moulded", body), k.part("plate_metal", dial), k.part("paint_lever", pointer(.7), pointer(-.7)), k.part("brass", knob, ...screws), k.part("bolt_steel", posts(c, x0, x1, y1, z0, z1))];
  },

  C_cable_glands(c) {
    const k = c.kit, [flats, h, d, dome] = c.arr("glands.size") as Five, [px, py, , ph] = c.arr("housing.conduits") as Four, [, , , , c0, c1] = c.arr("housing.box") as Six, e = c.p("fits.edge"), gap = c.p("fits.gap"), z = c0 - e * 4 - gap, wall = c.arr("housing.drum")[2]!, inner = c0 + wall / 2, roof = c1 - wall + gap;      // the glands' threads end inside the floor's holes
    const gland = k.merge(k.translate(k.rotate(hex(k, flats, h), X, Math.PI), [0, 0, z]), turned(k, rounded([[ph * .4, z - h - gap], [d / 2, z - h - gap, e], [d / 2, z - h - dome * .6, e * 2], [d / 2 - e * 4, z - h - dome, e * 2], [ph * .4, z - h - dome]]), SMALL), ringOf(k, ph * .4, ph - gap * 2, z + gap, inner, SMALL, e)), seal = ringOf(k, ph * .2, ph * .4 - gap, z - h - dome - e, inner - gap, SMALL, e / 2);
    const stop = k.merge(k.translate(hex(k, flats, h), [0, 0, c1 + e * 4 + gap]), k.translate(k.cylinder(ph - gap * 2, c1 + e * 4 - roof, { segments: SMALL }), [0, 0, roof])), two = (m: Mesh) => [1, -1].map((s) => k.translate(m, [s * px, py, 0]));
    return [k.part("brass", ...two(gland)), k.part("moulded", ...two(seal)), k.part("bolt_steel", ...two(stop))];
  },
};

/** Four posts from the back of a switch, which ends at `y`, to the wall of the room it stands in. */
function posts(c: Ctx, x0: number, x1: number, y: number, z0: number, z1: number): Mesh {
  const k = c.kit, e = c.p("fits.edge"), wall = c.arr("housing.box")[3]! - c.arr("housing.drum")[2]! / 2 - e, long = wall - c.p("fits.gap") - y + e / 2;      // up to the wall, not into it
  return k.merge(...[x0 + e * 6, x1 - e * 6].flatMap((x) => [z0 + e * 6, z1 - e * 6].map((z) => k.translate(aim(k, k.cylinder(e * 3, long, { segments: 10 }), [0, 0, 0], [0, 1, 0]), [x, y - e / 2, z]))));
}
/** A bar bent to a full ring about z. */
const ringBar = (c: Ctx, big: number, small: number): Mesh => turned(c.kit, Array.from({ length: 10 }, (_, i): Vec2 => [big + small * Math.cos((i / 10) * TAU), small * Math.sin((i / 10) * TAU)]), SMALL);
/** The faces of a right-hand thread of one start: root, flank, crest, flank at `marks` of its `lead`. */
function screw(s: Skin, root: number, crest: number, lead: number, marks: Four, base: number, z0: number, z1: number, n: number) {
  const r = [root, crest, crest, root], first = Math.floor((z0 - base) / lead) - 2, last = Math.ceil((z1 - base) / lead) + 2, rows: number[][] = [];
  for (let t = first; t < last; t++) marks.forEach((at, q) => rows.push(Array.from({ length: n }, (_, i) => { const z = base + (t + at + i / n) * lead; return s.add(polar(z <= z0 || z >= z1 ? root : r[q]!, (i / n) * TAU, Math.max(z0, Math.min(z1, z)))); })));
  for (let j = 0; j + 1 + 4 < rows.length; j++) for (let i = 0; i < n; i++) { const on = (l: number) => i + 1 < n ? rows[l]![i + 1]! : rows[l + 4]![0]!; s.quad(rows[j]![i]!, on(j), on(j + 1), rows[j + 1]![i]!); }
  return { low: s.circle(root, z0, n), high: s.circle(root, z1, n) };
}
