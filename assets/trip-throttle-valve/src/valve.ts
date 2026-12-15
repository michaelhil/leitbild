// The valve: cast body and column (generator/field.ts), disc with its pilot, stem, screw, nut, closing spring, latch lever, hook, solenoid,
// drive and hand wheel. X runs along the pipe towards the turbine, z up the stem; the linkage works in the plane y = 0. Every part is drawn
// where it stands latched and shut: the lever on the hook, the disc on its seat.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import { type Vec2, type Vec3, add, cross, len, mul, norm, sub } from "../../../generator/math.ts";
import { Skin, TAU, aim, around, pierced, rounded, turned, ringOf } from "../../../generator/skin.ts";
import { block, both, cut, ellipsoid, join, limb, ringed, rod, solidOf, spun, turnedBy, within, behind } from "../../../generator/field.ts";

export const BIG = 80, HAND = 40, SMALL = 24, PIN = 16;
const ACROSS: Vec3 = [0, 1, 0];

/** A round bar along z from 0 to `l`, its end edges broken by `e`. */
const barZ = (k: Kit, r: number, l: number, n: number, e: number) => turned(k, rounded([[0, 0], [r, 0, e], [r, l, e], [0, l]]), n);
/** A round bar from `a` to `b`. */
export const bar = (k: Kit, a: Vec3, b: Vec3, r: number, n: number, e: number) => aim(k, barZ(k, r, len(sub(b, a)), n, e), a, sub(b, a));
/** A pin across the plane, at x and z, from y0 to y1, with a head of radius `hr` and length `hl` at y0. */
export function pinY(k: Kit, x: number, z: number, y0: number, y1: number, r: number, hr: number, hl: number, e: number): Mesh {
  const l = Math.abs(y1 - y0);
  return aim(k, turned(k, rounded([[0, 0], [hr, 0, e], [hr, hl, e / 2], [r, hl], [r, l, e], [0, l]]), PIN), [x, y0, z], [0, Math.sign(y1 - y0), 0]);
}
/** A plain stud along y from y0 (its free end, chamfered) to y1, without a head: what hangs on it slides off its end. */
export function studY(k: Kit, x: number, z: number, y0: number, y1: number, r: number, e: number): Mesh {
  return aim(k, turned(k, rounded([[0, 0], [r, 0, e], [r, Math.abs(y1 - y0), e], [0, Math.abs(y1 - y0)]]), PIN), [x, y0, z], [0, Math.sign(y1 - y0), 0]);
}
/** A hexagon nut standing on z = 0 with a hole whose flats are `hole` from its middle, both faces chamfered. */
export function nut(k: Kit, flats: number, h: number, hole: number, e: number): Mesh {
  const r = flats / Math.sqrt(3), q = (hole * 2) / Math.sqrt(3);
  return turned(k, [[q, 0], [r - e * 2, 0], [r, e * 2], [r, h - e * 2], [r - e * 2, h], [q, h]], 6);
}
/** A circle in a plane, as an outline. */
export const ring2 = (c: Vec2, r: number, n = PIN): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [c[0] + r * Math.cos((i / n) * TAU), c[1] + r * Math.sin((i / n) * TAU)]);
/** Two circles and the straight lines that touch both: the outline of a link from `a` to `b`. */
export function link(a: Vec2, ra: number, b: Vec2, rb: number, n = 12): Vec2[] {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]), f = Math.asin((ra - rb) / Math.hypot(b[0] - a[0], b[1] - a[1])), out: Vec2[] = [];
  for (let i = 0; i <= n; i++) { const g = t + Math.PI / 2 - f + ((Math.PI + 2 * f) * i) / n; out.push([a[0] + ra * Math.cos(g), a[1] + ra * Math.sin(g)]); }
  for (let i = 0; i <= n; i++) { const g = t - Math.PI / 2 + f + ((Math.PI - 2 * f) * i) / n; out.push([b[0] + rb * Math.cos(g), b[1] + rb * Math.sin(g)]); }
  return out;
}
/** A plate in the plane of the linkage: outline and holes in (x, z), from y0 to y1, its rims broken by `bevel`. */
export const plateXZ = (k: Kit, outline: Vec2[], holes: Vec2[][], y0: number, y1: number, bevel: number) =>
  k.translate(k.rotate(pierced(k, outline, holes, y1 - y0, bevel), [1, 0, 0], Math.PI / 2), [0, y1, 0]);
/** Turns of a coil about z, middle radius `R`, wire radius `w`, from the angle a0 to a1, rising `pitch` a turn from z0 at the angle 0; closed at both ends. */
export function coil(k: Kit, R: number, w: number, z0: number, pitch: number, a0: number, a1: number, steps: number, seg: number): Mesh {
  const s = new Skin(), n = Math.max(2, Math.ceil(((a1 - a0) / TAU) * steps)), rise = pitch / TAU, ends: [Vec3, number[]][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, c: Vec3 = [R * Math.cos(a), R * Math.sin(a), z0 + rise * a], t = norm([-R * Math.sin(a), R * Math.cos(a), rise]), u: Vec3 = [Math.cos(a), Math.sin(a), 0], v = cross(t, u);
    const L = s.loop(Array.from({ length: seg }, (_, j) => add(c, add(mul(u, w * Math.cos((j / seg) * TAU)), mul(v, w * Math.sin((j / seg) * TAU))))));
    if (i > 0) s.strip(ends.at(-1)![1], L);
    ends.push([c, L]);
  }
  s.fan(ends[0]![1].slice().reverse(), ends[0]![0]); s.fan(ends.at(-1)![1], ends.at(-1)![0]);
  return s.solid(k);
}
/** A ring of round section about z: middle radius R, section radius w, its middle at z. */
export const torus = (k: Kit, R: number, w: number, z: number, n: number) => turned(k, ring2([R, z], w, 12), n);

export const components: GroupModule["components"] = {
  C_valve_body(c) {
    const k = c.kit, L = c.p("body.length") / 2, under = c.p("body.under"), wall = c.p("body.wall"), gap = c.p("fits.gap"), e = c.p("fits.edge");
    const [fd, ft, rfd, rfh] = c.arr("body.flange"), [circle, hole] = c.arr("body.bolting"), n = c.p("body.bolts"), bore = c.arr("body.pipe")[1] / 2, hub = c.p("body.hub") / 2;
    const [bx, by, bz] = c.arr("body.belly"), [neckD, neckTop] = c.arr("body.neck"), [nfD, nfT] = c.arr("body.neck_flange"), [fo, fi] = c.arr("body.fillets");
    const [cx, cl, cw, cz, ch] = c.arr("body.chamber"), [w0, roof, w2] = c.arr("body.walls"), [dx0, dz0, dx1, dr] = c.arr("body.drop"), seat = c.p("body.seat") / 2, [ringD, ringH, bevel] = c.arr("body.seat_ring");
    const [sd, , nh, depth, sc] = c.arr("cover.studs"), sn = c.p("cover.stud_count"), [gt] = c.arr("body.gasket"), cfT = c.arr("cover.flange")[1];
    const back = L - ft, up = neckD / 2 - wall;
    const flange = both(join(fi, rod([back, 0, 0], [L - rfh, 0, 0], fd / 2, e * 2), rod([L - rfh - e, 0, 0], [L, 0, 0], rfd / 2, e)), 0);
    const outer = join(fi, join(fo, rod([-back, 0, 0], [back, 0, 0], hub), ellipsoid([0, 0, bz / 2 - under], [bx / 2, by / 2, bz / 2]), rod([0, 0, 0], [0, 0, neckTop - nfT / 2], neckD / 2)),
      rod([0, 0, neckTop - nfT], [0, 0, neckTop], nfD / 2, e * 2), flange);
    const upper = cut(rod([0, 0, 0], [0, 0, neckTop + wall], up), 0, block([w0, -fd, -fd], [fd, fd, roof]));
    const flow = [upper, rod([-L - wall, 0, 0], [-w2, 0, 0], bore, bore / 2), ellipsoid([cx, 0, cz], [cl / 2, cw / 2, ch / 2]), limb([dx0, 0, dz0], [dx1, 0, 0], dr), rod([dx1, 0, 0], [L + wall, 0, 0], bore)];
    const holes = both(turnedBy(ringed(rod([circle / 2, 0, back - wall], [circle / 2, 0, L + wall], hole / 2), n, Math.PI / n), 1, Math.PI / 2), 0);
    const studs = ringed(rod([sc / 2, 0, neckTop - depth], [sc / 2, 0, neckTop + wall], sd / 2), sn, Math.PI / sn);
    const f = cut(cut(outer, fi, ...flow), e / 2, rod([0, 0, -ringH], [0, 0, gap], ringD / 2), rod([0, 0, cz], [0, 0, 0], seat), holes, studs);
    const cast = solidOf(k, f, { min: [-L, -fd / 2, -under], max: [L, fd / 2, neckTop], cell: wall / 3, fine: gap / 2 });
    const ringM = turned(k, [[seat + bevel, 0], [seat, -bevel], [seat, -ringH], [ringD / 2, -ringH], [ringD / 2, 0]], HAND);
    const top = neckTop + gt + cfT + nh + sd / 3, stud = barZ(k, sd / 2, top - neckTop + depth, PIN, e);
    const studM = around(k, k.translate(stud, [sc / 2, 0, neckTop - depth]), sn, Math.PI / sn);
    return [k.part("cast_body", cast), k.part("hard_facing", ringM), k.part("stud_steel", studM)];
  },

  C_valve_stem(c) {
    const k = c.kit, e = c.p("fits.edge"), r = c.p("stem.diameter") / 2, [top, groove, g0, g1] = c.arr("stem.top"), [cd, c0, c1] = c.arr("stem.collar"), [p0, z0, p1, z1] = c.arr("stem.pilot");
    const body = turned(k, rounded([[0, z1], [p1, z1], [p1, c0], [cd / 2, c0, e], [cd / 2, c1, e], [r, c1, e], [r, g0, e / 2], [groove / 2, g0], [groove / 2, g1], [r, g1, e / 2], [r, top, e * 2], [0, top]]), HAND);
    const pilot = turned(k, [[0, z0 - p0 * 2], [p0, z0 - p0 * 2], [p0, z0], [p1, z1], [0, z1]], HAND);
    return [k.part("stainless", body), k.part("hard_facing", pilot)];
  },

  C_main_disc(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), seat = c.p("body.seat") / 2, bevel = c.arr("body.seat_ring")[2];
    const [d, h, nose] = c.arr("disc.size"), [cd, f0, f1] = c.arr("disc.cavity"), [pd, sd, ps] = c.arr("disc.port"), hole = c.p("disc.cap") / 2, [rw, rd, r0, r1] = c.arr("disc.rings");
    const R = d / 2, edge = seat + bevel, groove = (z: number): [number, number][] => [[R, z - rw / 2], [R - rd, z - rw / 2], [R - rd, z + rw / 2], [R, z + rw / 2]];
    const line: [number, number, number?][] = [[pd / 2, gap - nose], [edge - nose, gap - nose, e / 3], [edge, gap], [R, gap, e], ...groove(r0), ...groove(r1), [R, gap + h, e], [hole, gap + h, e / 2], [hole, f1], [cd / 2, f1, e], [cd / 2, f0, e], [sd / 2, f0], [pd / 2, ps]];
    return k.part("stainless", turned(k, rounded(line), HAND));
  },

  C_cover_nuts(c) {
    const k = c.kit, e = c.p("fits.edge"), [sd, af, h, , sc] = c.arr("cover.studs"), sn = c.p("cover.stud_count"), [, neckTop] = c.arr("body.neck"), [gt] = c.arr("body.gasket"), cfT = c.arr("cover.flange")[1];
    return k.part("stud_steel", around(k, k.translate(nut(k, af, h, sd / 2 + c.p("fits.gap") / 2, e / 2), [sc / 2, 0, neckTop + gt + cfT]), sn, Math.PI / sn));
  },

  C_yoke(c) {
    const k = c.kit, gap = c.p("fits.gap"), e = c.p("fits.edge"), [fo, fi] = c.arr("body.fillets"), [, neckTop] = c.arr("body.neck"), [gt] = c.arr("body.gasket"), up = c.arr("body.neck")[0] / 2 - c.p("body.wall");
    const [cfD, cfT] = c.arr("cover.flange"), [sd, , , , sc] = c.arr("cover.studs"), sn = c.p("cover.stud_count"), [spD, spH] = c.arr("cover.spigot"), [slO, slI, slLow] = c.arr("cover.sleeve"), bush = c.p("cover.bush");
    const [colO, colI] = c.arr("cover.column"), [winO, winI, w0, w1, ww] = c.arr("cover.window"), [ps, p0, p1] = c.arr("cover.pin_slot");
    const [lugW, lugR] = c.arr("cover.lug"), [ey0, ey1, er] = c.arr("cover.ears"), [az0, az1, ax1, ay0, ay1] = c.arr("cover.arm"), [t0, t1, tw, th] = c.arr("cover.top");
    const [lx, lz, lpin] = c.arr("latch.pivot"), [hx, hz, hpin] = c.arr("hook.pivot"), [sx, sD] = c.arr("hook.spring");
    const z0 = neckTop + gt, z1 = z0 + cfT, wide = cfD;
    const column = join(fo, rod([0, 0, z0], [0, 0, z1], cfD / 2, e * 2), rod([0, 0, z1 - fo], [0, 0, t0], colO / 2), rod([0, 0, w0], [0, 0, w1], winO / 2, (winO - colO) / 2));
    const lug = join(0, rod([lx, -lugW / 2, lz], [lx, lugW / 2, lz], lugR, e * 2), block([lx, -lugW / 2, lz - lugR], [-colO / 4, lugW / 2, lz + lugR], e * 2));
    const ears = both(join(0, rod([hx, ey0, hz], [hx, ey1, hz], er, e), block([0, ey0, hz - er], [hx, ey1, hz + er], e)), 1);
    const shape = join(fi, column, lug, ears, block([0, ay0, az0], [ax1, ay1, az1], fi), block([-tw / 2, -tw / 2, t0 - fi], [tw / 2, tw / 2, t1], fi));
    // the window through both walls, its edges rounded as a casting's; then the bores and holes, their edges broken
    const window = [rod([0, 0, w0], [0, 0, w1], winI / 2, (winI - colI) / 2), block([-ww / 2, -wide, w0], [ww / 2, wide, w1], ww / 4)];
    const away = [rod([0, 0, z1], [0, 0, t0], colI / 2), block([-ps / 2, -wide, p0], [ps / 2, wide, p1], ps * .45), rod([0, 0, z0 - spH - e], [0, 0, z1 + e], bush / 2), ringed(rod([sc / 2, 0, z0 - e], [sc / 2, 0, z1 + e], sd / 2 + gap), sn, Math.PI / sn),
      rod([lx, -wide, lz], [lx, wide, lz], lpin / 2 + gap), rod([hx, -wide, hz], [hx, wide, hz], hpin / 2 + gap), rod([0, 0, t0 - fi], [0, 0, t1 + e], th / 2), rod([sx, 0, az0 - e], [sx, 0, az1 + e], sD / 2 + gap / 2),
      block([colO / 2 + e, -ey0, hz - er - fi], [hx + er + e, ey0, hz + er + fi], 0)];
    const f = join(0, cut(cut(shape, (winO - winI) / 4, ...window), e, ...away), rod([0, 0, z0 - spH], [0, 0, z0 + e], spD / 2, e));
    const cast = solidOf(k, cut(f, e / 2, rod([0, 0, z0 - spH - e], [0, 0, z1 + e], bush / 2)), { min: [-cfD / 2, -cfD / 2, z0 - spH], max: [ax1, Math.max(cfD / 2, ay1), t1], cell: (winO - winI) / 8, fine: gap / 4 });
    const sleeve = ringOf(k, slI / 2, slO / 2, slLow, z0 - spH, HAND, e / 2), gasket = ringOf(k, up + gap, sc / 2 - sd / 2 - gap, neckTop, z0, BIG);
    return [k.part("cast_paint", cast), k.part("stainless", sleeve), k.part("gasket", gasket)];
  },

  C_valve_drive(c) {
    const k = c.kit, e = c.p("fits.edge"), [bw, b0, b1, bore, wall] = c.arr("drive.box"), [md, mx0, mx1, mz] = c.arr("drive.motor"), [lx0, lx1, lz, knob] = c.arr("drive.lever");
    const box = k.translate(pierced(k, k.roundedRectOutline(bw, bw, wall * 2, 4), [ring2([0, 0], bore / 2, HAND)], b1 - b0, e * 2), [0, 0, b0]);
    const l = mx1 - mx0, motor = aim(k, turned(k, rounded([[0, 0], [md / 2 + wall / 2, 0, e], [md / 2 + wall / 2, wall, e], [md / 2, wall], [md / 2, l - wall * 2, wall], [md / 2 - wall, l, wall], [0, l]]), HAND), [mx0, 0, mz], [1, 0, 0]);
    const terminal = k.translate(k.roundedBox(wall * 6, wall * 5, wall * 4, e * 2, { bevel: e }), [(mx0 + mx1) / 2, 0, mz - md / 2 - wall * 3]);
    const hubY = bw / 2, lever = [bar(k, [lx0 - wall * 2, hubY - e, lz], [lx0 - wall * 2, hubY + wall * 2, lz], wall * 5 / 4, PIN, e / 2),
      k.translate(k.roundedBox(lx1 - lx0 + wall * 2, wall, wall * 3 / 2, wall / 2), [(lx0 + lx1) / 2 - wall, hubY + wall * 3 / 2, lz - wall * 3 / 4]),
      k.translate(k.sphere(knob / 2, { segments: PIN }), [lx1, hubY + wall * 3 / 2, lz])];
    return [k.part("drive_paint", box), k.part("motor_paint", motor, terminal), k.part("wheel_paint", lever)];
  },

  C_hand_wheel(c) {
    const k = c.kit, e = c.p("fits.edge"), [wd, rim, hubD] = c.arr("wheel.size"), top = c.p("wheel.top"), n = c.p("wheel.spokes"), b1 = c.arr("drive.box")[2];
    const zr = top - rim / 2, R = wd / 2 - rim / 2, rimM = turned(k, ring2([R, zr], rim / 2, PIN), BIG);
    const hub = turned(k, rounded([[0, b1], [hubD / 2, b1, e], [hubD / 2, top - hubD / 4, hubD / 4], [hubD / 4, top, e], [0, top]]), HAND);
    const spoke = bar(k, [hubD / 2 - e * 2, 0, zr - hubD / 3], [R - rim / 4, 0, zr], rim / 3, PIN, 0);
    return k.part("wheel_paint", rimM, hub, around(k, spoke, n, TAU / (n * 2)));
  },

  C_position_switches(c) {
    // inside the drive, geared to its turns: drawn is their round compartment on the drive's side away from the turbine, its cover and the cable's gland
    const k = c.kit, e = c.p("fits.edge"), [d, out, z, gd] = c.arr("switches.cover"), side = -c.arr("drive.box")[0] / 2, r = d / 2, lip = out / 6;
    const housing = aim(k, turned(k, rounded([[0, 0], [r + lip, 0, e], [r + lip, lip, e], [r, lip * 2], [r, out - lip * 2, e], [r + lip / 2, out - lip * 2, e], [r + lip / 2, out - lip, e], [r - lip, out, lip], [0, out]]), HAND), [side, 0, z], [-1, 0, 0]);
    const gland = [bar(k, [side - out / 2, 0, z - r - gd], [side - out / 2, 0, z - r + e], gd / 2, PIN, e / 2), k.translate(nut(k, gd * 4 / 3, gd / 2, gd / 2 - e, e / 2), [side - out / 2, 0, z - r - gd / 2])];
    return [k.part("drive_paint", housing), k.part("machined", ...gland)];
  },

  C_screw(c) {
    const k = c.kit, e = c.p("fits.edge"), [D, pitch, t0, t1] = c.arr("screw.thread"), [nd, n0] = c.arr("screw.neck"), [cd, c0] = c.arr("screw.collar"), [sd, top] = c.arr("screw.shank");
    const [wi, wo, wt] = c.arr("stem.washer"), teeth = Math.floor(((t1 - t0) / pitch) * 2), thread: [number, number][] = Array.from({ length: teeth + 1 }, (_, i) => [i % 2 ? D / 2 - pitch / 2 : D / 2, t0 + (i * (t1 - t0)) / teeth]);
    const screw = turned(k, rounded([[0, c0], [cd / 2, c0, e], [cd / 2, n0, e], [nd / 2, n0], [nd / 2, t0 - (D - nd) / 2], ...thread, [sd / 2, t1], [sd / 2, top, e * 2], [0, top]]), HAND);
    return k.part("machined", screw, ringOf(k, wi / 2, wo / 2, c0 - wt, c0, HAND, e / 3));
  },

  C_coupling_front(c) { return coupling(c, -1); },
  C_coupling_back(c) { return coupling(c, 1); },

  C_travelling_nut(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [D, h, z0, bore] = c.arr("nut.size"), [pd, pz] = c.arr("nut.pins");
    const f = cut(spun([[bore / 2, z0], [D / 2, z0], [D / 2, z0 + h], [bore / 2, z0 + h]]), e, rod([0, -D, pz], [0, D, pz], pd / 2 + gap / 2));
    return k.part("bronze", solidOf(k, f, { min: [-D / 2, -D / 2, z0], max: [D / 2, D / 2, z0 + h], cell: pd / 6, fine: gap / 4 }));
  },

  C_nut_pin_front(c) { return nutPin(c, -1); },
  C_nut_pin_back(c) { return nutPin(c, 1); },

  ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`C_spring_${i + 1}`, (c: Ctx) => springTurn(c, i)])),

  C_trip_latch(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [px, pz, pin] = c.arr("latch.pivot"), [p0, p1, h, rp, rb] = c.arr("latch.plates"), [sw, s0, s1] = c.arr("latch.slot"), [bd, bl, out] = c.arr("latch.bar"), pinZ = c.arr("nut.pins")[1];
    const u = norm([-px, 0, pinZ - pz]), at = (a: number, b: number): Vec2 => [px + a * u[0] - b * u[2], pz + a * u[2] + b * u[0]], B = at(bl, 0);
    const outline = link([px, pz], rp, B, Math.max(rb, h / 2), HAND / 4), holes = [ring2([px, pz], pin / 2 + gap / 2, PIN), link(at(s0 + sw / 2, 0), sw / 2, at(s1 - sw / 2, 0), sw / 2, 8)];
    const plates = [plateXZ(k, outline, holes, p0, p1, e / 2), plateXZ(k, outline, holes, -p1, -p0, e / 2)];
    return k.part("hardened", ...plates, bar(k, [B[0], -p1 - out, B[1]], [B[0], p1 + out, B[1]], bd / 2, PIN, e / 2));
  },

  C_latch_pin(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [px, pz, pin] = c.arr("latch.pivot"), p1 = c.arr("latch.plates")[1];
    return k.part("machined", pinY(k, px, pz, -(p1 + gap + pin / 2), p1 + pin / 2, pin / 2, pin * 3 / 4, pin / 2 - gap, e / 2));
  },

  C_trip_hook(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), outline = c.arr("hook.outline") as Vec2[], [t, round] = c.arr("hook.plate"), [hx, hz, pin] = c.arr("hook.pivot");
    const [sx, sz, sd] = c.arr("hook.stud"), [cx, cz, cd, cy] = c.arr("hook.cross_pin"), [, et, , oy] = c.arr("rod.size");
    const plate = plateXZ(k, rounded(outline.map(([x, z]): [number, number, number] => [x, z, round])), [ring2([hx, hz], pin / 2 + gap / 2, PIN)], -t / 2, t / 2, e / 2);
    const stud = studY(k, sx, sz, oy + et / 2 + gap + sd / 2, t / 2 - sd / 2, sd / 2, e / 3);
    return k.part("hardened", plate, stud, bar(k, [cx, t / 2 - sd / 2, cz], [cx, cy, cz], cd / 2, PIN, e / 2));
  },

  C_hook_pin(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [hx, hz, pin] = c.arr("hook.pivot"), ey1 = c.arr("cover.ears")[1];
    return k.part("machined", pinY(k, hx, hz, -(ey1 + gap + pin / 2), ey1 + pin / 2, pin / 2, pin * 3 / 4, pin / 2 - gap, e / 2));
  },

  C_hook_spring(c) {
    const k = c.kit, e = c.p("fits.edge"), [sx, sd, s0, s1, , af] = c.arr("hook.spring"), az0 = c.arr("cover.arm")[0];
    const [, , , , pd] = c.arr("hook.spring"), gap = c.p("fits.gap"), body = k.translate(turned(k, rounded([[pd / 2 + gap / 2, s0], [sd / 2, s0, e], [sd / 2, s1, e], [0, s1], [0, s0 + pd * 2], [pd / 2 + gap / 2, s0 + pd * 2]]), PIN), [sx, 0, 0]);
    return k.part("stud_steel", body, k.translate(nut(k, af, af / 3, sd / 2 + gap / 2, e / 2), [sx, 0, az0 - af / 3]));
  },

  C_hook_plunger(c) {
    const k = c.kit, gap = c.p("fits.gap"), [sx, , s0, , pd] = c.arr("hook.spring"), tip = (c.arr("hook.outline") as Vec2[])[3]![1] + gap / 2;
    return k.part("machined", k.translate(turned(k, rounded([[0, tip], [pd / 2, tip, pd / 2], [pd / 2, s0 + pd], [0, s0 + pd]]), PIN), [sx, 0, 0]));
  },

  C_trip_solenoid(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [cx, cy, D, z0, z1] = c.arr("solenoid.body"), pd = c.arr("solenoid.plunger")[0], [h0, h1, sx0, sx1] = c.arr("solenoid.holder"), [bx, by, bz] = c.arr("solenoid.box"), az0 = c.arr("cover.arm")[0];
    const can = k.translate(turned(k, rounded([[pd / 2 + gap, z0], [D / 2, z0, e * 2], [D / 2, z1, e * 2], [pd / 2 + gap, z1]]), HAND), [cx, cy, 0]);
    const t = sx1 - sx0, wide = D + t, far = cx + D / 2 + t, shelf = k.translate(pierced(k, k.roundedRectOutline(far - sx0, wide, t, 4).map(([x, y]): Vec2 => [x + (sx0 + far) / 2, y + cy]), [ring2([cx, cy], pd / 2 + gap, PIN)], h1 - h0, e / 2), [0, 0, h0]);
    const strip = k.translate(k.roundedBox(t, wide, az0 - h1, e, { bevel: e / 2 }), [(sx0 + sx1) / 2, cy, h1]);
    const terminal = k.translate(k.roundedBox(bx, by, bz, e * 2, { bevel: e }), [cx, cy + D / 2 + by / 2 - e * 2, (z0 + z1) / 2 - bz / 2]);
    return k.part("solenoid_paint", can, shelf, strip, terminal);
  },

  C_solenoid_plunger(c) {
    const k = c.kit, e = c.p("fits.edge"), [cx, cy] = c.arr("solenoid.body"), [pd, hd, top, hh] = c.arr("solenoid.plunger"), k1 = c.arr("solenoid.knob")[2];
    return k.part("machined", k.translate(turned(k, rounded([[0, k1], [pd / 2, k1], [pd / 2, top - hh], [hd / 2, top - hh, e], [hd / 2, top, e], [0, top]]), HAND), [cx, cy, 0]));
  },

  C_hand_trip(c) {
    const k = c.kit, e = c.p("fits.edge"), [cx, cy] = c.arr("solenoid.body"), [kd, k0, k1] = c.arr("solenoid.knob"), h = k1 - k0;
    return k.part("knob_red", k.translate(turned(k, rounded([[0, k0], [kd / 2 - h / 4, k0, h / 4], [kd / 2, k0 + h / 3, h / 4], [kd / 2, k1 - h / 3, h / 3], [kd / 4, k1, e], [0, k1]]), HAND), [cx, cy, 0]));
  },
};

/** One half of the split coupling: `side` -1 the front half with its two bolts, 1 the back half. */
function coupling(c: Ctx, side: number) {
  const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [D, z0, z1] = c.arr("coupling.size"), [a, lip, cav, neck] = c.arr("coupling.bores"), [bd, af, bx, bz] = c.arr("coupling.bolts");
  const [, , g0, g1] = c.arr("stem.top"), n0 = c.arr("screw.neck")[1];
  const body = spun([[a / 2, z0], [D / 2, z0], [D / 2, z1], [neck / 2, z1], [neck / 2, n0], [cav / 2, n0], [cav / 2, g1], [lip / 2, g1], [lip / 2, g0], [a / 2, g0]]);
  const half = within(e, body, behind([0, (side * gap) / 2, 0], [0, -side, 0])), face = -Math.sqrt((D * D) / 4 - bx * bx) + af / 3;
  const holes = [-1, 1].map((s) => rod([s * bx, -D, bz], [s * bx, side < 0 ? D : D / 4, bz], bd / 2 + gap / 2)), counter = [-1, 1].map((s) => rod([s * bx, -D, bz], [s * bx, face, bz], af * .6));
  const solid = solidOf(k, cut(half, e / 2, ...holes, ...(side < 0 ? counter : [])), { min: [-D / 2, side < 0 ? -D / 2 : 0, z0], max: [D / 2, side < 0 ? 0 : D / 2, z1], cell: (cav - lip) / 8, fine: gap / 4 });
  if (side > 0) return k.part("machined", solid);
  const bolts = [-1, 1].flatMap((s) => [aim(k, nut(k, af, af / 2, 0, e / 3), [s * bx, face, bz], [0, -1, 0]), bar(k, [s * bx, face + e, bz], [s * bx, D / 4 - gap, bz], bd / 2, PIN, e / 3)]);
  return [k.part("machined", solid), k.part("stud_steel", ...bolts)];
}

/** One pin of the travelling nut: `side` -1 in front, 1 behind; its head outside the latch lever's plate. */
function nutPin(c: Ctx, side: number) {
  const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [pd, pz, out] = c.arr("nut.pins"), bore = c.arr("nut.size")[3] / 2;
  return k.part("machined", pinY(k, 0, pz, side * (out + gap + pd / 2), side * (bore + gap), pd / 2, pd * 3 / 4, pd / 2, e / 2));
}

/** Turn `i` (0 from the nut) of the closing spring, drawn where it stands with the spring pressed together. */
function springTurn(c: Ctx, i: number) {
  const k = c.kit, [D, wire] = c.arr("spring.size"), n = c.p("spring.turns"), [, h, z0] = c.arr("nut.size"), top = c.arr("cover.top")[0], pitch = (top - z0 - h - wire) / n;
  return k.part("spring_steel", coil(k, D / 2 - wire / 2, wire / 2, z0 + h + wire / 2, pitch, i * TAU, (i + 1) * TAU, 32, 10));
}
