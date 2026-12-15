// The trip rod and its spring, the overspeed trip at the turbine's shaft (head lever, tappet, trip lever, bracket, switch, weight), and what
// only stands for the rest of the plant: the shaft's stub on a cast pedestal, the ends of the steam pipe, the platform. Frame as in valve.ts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { add, len, mul, norm, sub } from "../../../generator/math.ts";
import { TAU, aim, around, bends, hex, pierced, pipe, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { type Field, block, both, cut, join, limb, rod, slab, solidOf, within } from "../../../generator/field.ts";
import { BIG, HAND, PIN, SMALL, bar, coil, link, nut, pinY, studY, plateXZ, ring2, torus } from "./valve.ts";

/** A slot through anything across the plane: round-ended about the line from `a` to `b` in (x, z), `r` wide to each side. */
const slotXZ = (a: Vec2, b: Vec2, r: number): Field => (x, _y, z) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) - r;
};
/** Where the rod runs, behind the plane of the linkage, so that a cut along it keeps it. */
const rodY = (c: Ctx) => c.arr("rod.size")[3];
/** How far behind the plane a pin of the rod ends, with its head. */
const studEnd = (c: Ctx) => { const [, et] = c.arr("rod.size"), sd = c.arr("hook.stud")[2]; return rodY(c) + et / 2 + c.p("fits.gap") + sd / 2; };

export const components: GroupModule["components"] = {
  C_connecting_rod(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [ax, az, bx, bz] = c.arr("rod.ends"), [d, et, er] = c.arr("rod.size"), [sw, sl, sr] = c.arr("rod.slot"), [hd, hl, hat] = c.arr("rod.sleeve"), [cd, cl, cx, cz] = c.arr("rod.collar");
    const [, wire, sd2, ys] = c.arr("rod_spring.size"), sd = c.arr("hook.stud")[2], y = rodY(c), dir = norm([bx - ax, 0, bz - az]), A: Vec3 = [ax, y, az], B: Vec3 = [bx, y, bz], S: Vec3 = [ax + sl, y, az + sr];
    const reach = er + sw + d, P = add(A, mul(dir, reach));
    const eye = cut(within(e / 2, join(er / 2, limb(A, S, er), limb(A, P, d / 2)), block([ax - er * 2, y - et / 2, az - reach], [ax + reach + sl, y + et / 2, az + er * 2])), e / 2, slotXZ([ax, az], [S[0], S[2]], sw / 2));
    const upper = solidOf(k, eye, { min: [ax - er, y - et / 2, P[2] - d], max: [Math.max(S[0], P[0]) + er, y + et / 2, S[2] + er], cell: et / 8, fine: gap / 4 });
    const lower = plateXZ(k, ring2([bx, bz], er, HAND), [ring2([bx, bz], sd / 2 + gap / 2, PIN)], y - et / 2, y + et / 2, e / 2);
    const body = bar(k, sub(P, mul(dir, d)), sub(B, mul(dir, er * 3 / 4)), d / 2, PIN, e / 2);
    const sleeve = aim(k, nut(k, hd, hl, d / 2 + gap / 2, e / 2), sub(B, mul(dir, hat + hl / 2)), dir), collar = aim(k, ringOf(k, d / 2 - gap, cd / 2, -cl / 2, cl / 2, HAND, e), [cx, y, cz], dir);
    const stud = studY(k, cx, cz, ys + wire / 2 + gap + sd2 / 3, y + cd / 2 - e * 2, sd2 / 2, e / 3);
    return k.part("machined", upper, lower, body, sleeve, collar, stud);
  },

  ...Object.fromEntries(Array.from({ length: 5 }, (_, j) => [`C_rod_spring_${j + 1}`, (c: Ctx) => rodSpring(c, j)])),

  C_head_lever(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [hx, hz, pin] = c.arr("head_lever.pivot"), [t, hubW, top, r] = c.arr("head_lever.shape"), [nx, n0, n1] = c.arr("head_lever.nose"), [, , sx, sz] = c.arr("rod.ends"), sd = c.arr("hook.stud")[2];
    const outline = rounded([[hx - r, hz - r, r], [hx + r, hz - r, r], [hx + r, n0 - (nx - hx - r)], [nx, n0, e], [nx, n1, e], [hx + r, n1 + (nx - hx - r)], [hx + r, top, r / 2], [sx - r, top, r], [sx - r, sz - r, r], [hx - r, sz - r - (hx - sx) / 2, r]]);
    const plate = plateXZ(k, outline, [ring2([hx, hz], pin / 2 + gap / 2, PIN)], -t / 2, t / 2, e / 2);
    const hub = aim(k, turned(k, rounded([[pin / 2 + gap / 2, 0], [r, 0, e], [r, hubW, e], [pin / 2 + gap / 2, hubW]]), HAND), [hx, -hubW / 2, hz], [0, 1, 0]);
    return k.part("hardened", plate, hub, studY(k, sx, sz, studEnd(c), t / 2 - sd / 2, sd / 2, e / 3));
  },

  C_head_lever_pin(c) { return leverPin(c, "head_lever"); },
  C_trip_lever_pin(c) { return leverPin(c, "trip_lever"); },

  C_tappet(c) {
    const k = c.kit, e = c.p("fits.edge"), X = c.arr("shaft.axis")[0], [pd, top] = c.arr("tappet.pin"), [nd, n0, n1] = c.arr("tappet.nut"), [cd, c0, c1] = c.arr("tappet.collar"), [bd, b0, gd, g1] = c.arr("tappet.ball");
    const br = bd / 2, arc = Array.from({ length: 6 }, (_, i): [number, number] => { const a = ((i + 1) / 6) * (Math.PI / 2); return [br * Math.sin(a), b0 + br - br * Math.cos(a)]; });
    const line: [number, number, number?][] = [[0, b0], ...arc, [gd / 2, g1, e], [pd / 2, g1], [pd / 2, c0], [cd / 2, c0, e], [cd / 2, c1, e], [pd / 2, c1], [pd / 2, n0], [nd / 2, n0, e], [nd / 2, n1, e], [pd / 2, n1], [pd / 2, top, e], [0, top]];
    return k.part("machined", k.translate(turned(k, rounded(line), HAND), [X, 0, 0]));
  },

  C_trip_lever(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [tx, tz, pin] = c.arr("trip_lever.pivot"), [px, pz, pr, y0, y1] = c.arr("trip_lever.tips"), [ex, ez, half] = c.arr("trip_lever.end"), hubW = c.arr("head_lever.shape")[1];
    const hole = [ring2([tx, tz], pin / 2 + gap / 2, PIN)], side = px + (c.arr("tappet.nut")[0] / 2 - (px - c.arr("shaft.axis")[0])) + pr, tine = rounded([[px, pz - pr, pr], [tx, pz - pr, pr], [tx + half, tz, half], [tx, tz + half, half], [side + pr, (tz + half + pz + pr) / 2 + pr, pr / 2], [side, pz + pr, pr / 2], [px, pz + pr, pr]]), arm = link([tx, tz], half, [ex, ez], (half * 2) / 3, 10);
    const hub = aim(k, turned(k, rounded([[pin / 2 + gap / 2, 0], [half, 0, e], [half, hubW, e], [pin / 2 + gap / 2, hubW]]), HAND), [tx, -hubW / 2, tz], [0, 1, 0]);
    return k.part("hardened", plateXZ(k, tine, hole, y0, y1, e / 2), plateXZ(k, tine, hole, -y1, -y0, e / 2), plateXZ(k, arm, hole, -y1, y1, e / 2), hub);
  },

  C_trip_bracket(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), fi = c.arr("body.fillets")[1], [a0, a1, aw] = c.arr("bracket.arch"), [b0, b1, lw, cr] = c.arr("bracket.beam"), [bushD, bore, low] = c.arr("bracket.bush"), [bossD, bossTop] = c.arr("bracket.boss");
    const [ey0, ey1, er] = c.arr("bracket.ears"), [q0, q1, qy0, qy1, qTop] = c.arr("bracket.post"), X = c.arr("shaft.axis")[0], st = c.arr("shaft.stand")[3], [hx, hz, hp] = c.arr("head_lever.pivot"), [tx, tz, tp] = c.arr("trip_lever.pivot");
    const [px, pz] = c.arr("rod_spring.post"), [, wire, sd, ys] = c.arr("rod_spring.size");
    const frame = join(cr, block([a0, -aw / 2, st + lw / 6], [a0 + lw, aw / 2, (b0 + b1) / 2], e * 2), block([a1 - lw, -aw / 2, st + lw / 6], [a1, aw / 2, (b0 + b1) / 2], e * 2), block([a0, -aw / 2, b0], [a1, aw / 2, b1], e * 2));
    const feet = [a0, a1 - lw].map((x) => block([x - lw / 2, -aw / 2 - lw / 2, st], [x + lw * 3 / 2, aw / 2 + lw / 2, st + lw / 3], e));
    const ears = both(join(0, rod([hx, ey0, hz], [hx, ey1, hz], er, e), rod([tx, ey0, tz], [tx, ey1, tz], er, e), block([hx - er, ey0, b1 - fi], [tx + er, ey1, (hz + tz) / 2], e)), 1);
    const shape = join(fi, frame, ...feet, rod([X, 0, low], [X, 0, (b0 + b1) / 2], bushD / 2, e * 2), rod([X, 0, b1 - fi], [X, 0, bossTop], bossD / 2, e), ears, rod([px, aw / 2 - fi, pz], [px, (aw / 2 + ys) / 2, pz], sd * 6 / 5, e), block([q0, qy0, b1 - fi], [q1, qy1, qTop], e));
    const f = cut(shape, e, rod([X, 0, low - e], [X, 0, bossTop + e], bore / 2 + gap / 2), rod([hx, -aw, hz], [hx, aw, hz], hp / 2 + gap), rod([tx, -aw, tz], [tx, aw, tz], tp / 2 + gap));
    const cast = solidOf(k, f, { min: [a0 - lw / 2, -aw / 2 - lw / 2, st], max: [a1 + lw / 2, Math.max((aw / 2 + ys) / 2, aw / 2 + lw / 2), Math.max(qTop, hz + er, tz + er)], cell: (ey1 - ey0) / 3, fine: gap / 2 });
    const stud = studY(k, px, pz, ys + wire / 2 + gap + sd / 3, (aw / 2 + ys) / 2 - e, sd / 2, e / 3);
    return k.part("cast_paint", cast, stud);
  },

  C_overspeed_switch(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [x0, x1, y0, y1, z0, z1] = c.arr("switch.body"), [rd, rx, rz, rw] = c.arr("switch.roller");
    const body = k.translate(k.roundedBox(x1 - x0, y1 - y0, z1 - z0, e * 4, { bevel: e * 2 }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
    // the arm that carries the roller, from inside the body, down into its side, up to the roller's axle
    const arm = k.translate(k.roundedBox(x0 - rx + e * 3, (y0 + y1) / 2 - rw / 2 - gap, rz - z1 + rd * 3 / 2, rd / 4, { bevel: e / 2 }), [(x0 + rx + e * 3) / 2, (rw / 2 + gap + (y0 + y1) / 2) / 2, z1 - rd]);
    const roller = bar(k, [rx, -rw / 2, rz], [rx, rw / 2, rz], rd / 2, HAND, e / 2), axle = bar(k, [rx, -rw / 2 - e, rz], [rx, rw / 2 + gap + e * 2, rz], rd / 5, PIN, e / 4);
    return [k.part("alu_cast", body, arm), k.part("machined", roller, axle)];
  },

  C_shaft_stub(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [X, Z] = c.arr("shaft.axis"), [d, L, cd, cw] = c.arr("shaft.size"), wd = c.arr("shaft.weight")[0], [by0, by1, bh, bl] = c.arr("shaft.bearings");
    const [sx0, sx1, sy, st, tp] = c.arr("shaft.stand"), floor = c.p("place.floor"), [inset, over, bt, ad] = c.arr("shaft.pedestal");
    const turnedF = join(e * 4, rod([X, -L / 2, Z], [X, L / 2, Z], d / 2, e * 2), rod([X, -cw / 2, Z], [X, cw / 2, Z], cd / 2, e * 2));
    const shaft = solidOf(k, cut(turnedF, e / 2, rod([X, 0, Z - cd], [X, 0, Z + cd], wd / 2 + gap)), { min: [X - cd / 2, -L / 2, Z - cd / 2], max: [X + cd / 2, L / 2, Z + cd / 2], cell: wd / 4, fine: gap / 2 });
    const cap = st + bh - Z, blocks = [-1, 1].flatMap((s) => [k.translate(k.roundedBox(bl, by1 - by0, Z - st, e * 2, { bevel: e }), [X, (s * (by0 + by1)) / 2, st]), bar(k, [X, s * by0, Z], [X, s * by1, Z], cap, HAND, e * 2)]);
    const bolts = [-1, 1].flatMap((s) => [-1, 1].map((q) => k.translate(nut(k, ((bl / 2 - cap) * 2) / 3, (bl / 2 - cap) / 3, 0, e / 3), [X + q * (bl / 2 + cap) / 2, (s * (by0 + by1)) / 2, Z])));
    // a cast pedestal: hollow, a window in each side with a raised rim round it, run out into its top plate and its foot; four anchors
    const [mx, hx, hy] = [(sx0 + sx1) / 2, (sx1 - sx0) / 2 - inset, sy - inset], base = -floor + bt, wall = c.p("shaft.wall"), [margin, high, round, rim, proud] = c.arr("shaft.windows"), fillet = c.p("shaft.fillet");
    // the body ends at its plates, not in their outer faces: two faces in one plane would raise a ridge where they run into each other
    const body = slab(k.roundedRectOutline(hx * 2, hy * 2, round / 2).map(([x, y]): Vec2 => [x + mx, y]), 2, base, st - tp), hollow = block([mx - hx + wall, -hy + wall, base + wall], [mx + hx - wall, hy - wall, st - tp - wall], round / 3);
    const [z0, z1] = [base + high, st - tp - high], open = (over: number, out: number): Field[] => [
      block([mx - hx + margin - over, -hy - out, z0 - over], [mx + hx - margin + over, hy + out, z1 + over], round + over), block([mx - hx - out, -hy + margin - over, z0 - over], [mx + hx + out, hy - margin + over, z1 + over], round + over)];
    const plates = [block([sx0, -sy, st - tp], [sx1, sy, st], tp / 3), block([mx - hx - over, -hy - over, -floor], [mx + hx + over, hy + over, base], tp / 3)];
    const cast = solidOf(k, cut(join(fillet, body, ...open(rim, proud).map((g) => within(0, g, block([mx - hx - proud, -hy - proud, -floor], [mx + hx + proud, hy + proud, st], round / 2))), ...plates), proud / 2, hollow, ...open(0, over * 2).map((g) => within(0, g, block([mx - hx - over, -hy - over, z0 - rim], [mx + hx + over, hy + over, z1 + rim])))),
      { min: [Math.min(sx0, mx - hx - over), -Math.max(sy, hy + over), -floor], max: [Math.max(sx1, mx + hx + over), Math.max(sy, hy + over), st], cell: wall / 2, fine: gap });
    const fx = (s: number) => mx + s * ((sx1 - sx0) / 2 - inset + over / 2), fy = (q: number) => q * (sy - inset + over / 2);
    const anchors = [-1, 1].flatMap((s) => [-1, 1].map((q) => k.translate(k.merge(turned(k, rounded([[0, 0], [ad / 2, 0], [ad / 2, ad * 3 / 2, e], [0, ad * 3 / 2]]), SMALL), k.translate(nut(k, ad * 3 / 2, ad * 4 / 5, 0, e / 2), [0, 0, e * 2]), turned(k, [[ad / 2, 0], [ad * 5 / 4, 0], [ad * 5 / 4, e * 2], [ad / 2, e * 2]], SMALL)), [fx(s), fy(q), base])));
    // at each end half a coupling: to the turbine on one side, to its pump on the other
    const [hub, boss, cf, ft, circle, bolt] = c.arr("shaft.coupling"), n = c.p("shaft.coupling_bolts"), half = turned(k, rounded([[d / 2 + gap / 4, 0], [hub / 2, 0, e * 2], [hub / 2, boss, e * 3], [cf / 2, boss, e * 2], [cf / 2, boss + ft, e * 2], [d / 2 + gap / 4, boss + ft]]), BIG);
    const through = k.merge(around(k, k.translate(hex(k, bolt * 3 / 2, bolt * 2 / 3), [circle / 2, 0, boss - bolt * 2 / 3]), n), around(k, k.translate(turned(k, rounded([[0, 0], [bolt / 2, 0], [bolt / 2, bolt, e], [0, bolt]]), PIN), [circle / 2, 0, boss + ft]), n));
    const ends = (m: typeof half) => [-1, 1].map((s) => aim(k, m, [X, s * (L / 2 - boss - ft), Z], [0, s, 0]));
    return [k.part("machined", shaft), k.part("motor_paint", ...blocks), k.part("stand_paint", cast), k.part("hardened", ...ends(half)), k.part("stud_steel", ...bolts, ...anchors, ...ends(through))];
  },

  C_overspeed_weight(c) {
    const k = c.kit, e = c.p("fits.edge"), [X, Z] = c.arr("shaft.axis"), cd = c.arr("shaft.size")[2], [wd, wl] = c.arr("shaft.weight"), top = Z + cd / 2;
    return k.part("machined", k.translate(turned(k, rounded([[0, top - wl], [wd / 2, top - wl, e], [wd / 2, top, e], [0, top]]), PIN), [X, 0, 0]));
  },

  C_pipe_end(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), L = c.p("body.length") / 2, [fd, ft, rfd, rfh] = c.arr("body.flange"), [circle, hole, sd] = c.arr("body.bolting"), n = c.p("body.bolts"), [po, pi] = c.arr("body.pipe"), hub = c.p("body.hub");
    const [g0, g1] = c.arr("body.gasket"), [af, nh] = c.arr("body.nuts"), [run, bend] = c.arr("pipe.run"), [lag, stop, band] = c.arr("pipe.lagging"), [sleeve, sh] = c.arr("pipe.sleeve"), floor = c.p("place.floor");
    const neck = hub - po, x0 = L + g1, back = x0 + ft, x1 = back + neck, xc = run + bend, xl = back + nh + stop;
    const flange = turned(k, rounded([[pi / 2, 0], [rfd / 2, 0, e], [rfd / 2, rfh], [fd / 2, rfh, e * 2], [fd / 2, ft, e * 2], [hub / 2, ft], [po / 2, ft + neck], [pi / 2, ft + neck]]), BIG, { holes: { count: n, pitch: circle / 2, radius: hole / 2 } });
    const gasket = turned(k, [[pi / 2 + e * 4, 0], [rfd / 2, 0], [rfd / 2, (g1 - g0) / 2], [circle / 2 - hole / 2 - gap, (g1 - g0) / 2], [circle / 2 - hole / 2 - gap, (g1 + g0) / 2], [rfd / 2, (g1 + g0) / 2], [rfd / 2, g1], [pi / 2 + e * 4, g1]], BIG);
    const stud = k.merge(barStud(c, L - ft - nh - sd / 3, back + nh + sd / 3), k.translate(nut(k, af, nh, sd / 2 + gap / 2, e / 2), [0, 0, L - ft - nh]), k.translate(nut(k, af, nh, sd / 2 + gap / 2, e / 2), [0, 0, back]));
    const along = (m: ReturnType<typeof turned>) => aim(k, m, [0, 0, 0], [1, 0, 0]);
    const studs = along(around(k, k.translate(stud, [circle / 2, 0, 0]), n, Math.PI / n));
    // at the foot of each leg a flanged joint, as at the valve; below it the pipe goes on into the floor through its sleeve
    const zj = -floor + c.p("pipe.joint"), zl = zj + ft + nh + stop, flat = k.rotate(flange, [0, 0, 1], Math.PI / n);
    const line: Vec3[] = [[x1, 0, 0], [xc, 0, 0], [xc, 0, zj + ft + neck]], cover: Vec3[] = [[xl, 0, 0], [xc, 0, 0], [xc, 0, zl]];
    const footStud = k.merge(barStud(c, zj - g1 - ft - nh - sd / 3, zj + ft + nh + sd / 3), k.translate(nut(k, af, nh, sd / 2 + gap / 2, e / 2), [0, 0, zj + ft]), k.translate(nut(k, af, nh, sd / 2 + gap / 2, e / 2), [0, 0, zj - g1 - ft - nh]));
    const foot = { steel: [aim(k, flat, [xc, 0, zj], [0, 0, 1]), aim(k, flat, [xc, 0, zj - g1], [0, 0, -1]), pipe(k, [[xc, 0, zj - g1 - ft - neck], [xc, 0, -floor]], po / 2, pi / 2, SMALL)],
      studs: k.translate(around(k, k.translate(footStud, [circle / 2, 0, 0]), n, Math.PI / n), [xc, 0, 0]), gasket: k.translate(gasket, [xc, 0, zj - g1]) };
    const steel = [along(k.translate(flat, [0, 0, x0])), pipe(k, bends(line, bend, 8), po / 2, pi / 2, SMALL), ...foot.steel];
    // the sheet round the insulation: straight pieces, the bend made of gores, a band over every seam and along the way down
    const way = bends(cover, bend, c.p("pipe.gores")), lap = (lag / 2) * Math.tan(Math.PI / 4 / c.p("pipe.gores"));
    const gores = way.slice(1).map((b, i) => { const a = way[i]!, d = norm(sub(b, a)), first = i === 0, last = i === way.length - 2; return pipe(k, [first ? a : sub(a, mul(d, lap)), last ? b : add(b, mul(d, lap))], lag / 2, po / 2 + gap, BIG / 2); });
    const ring = (at: Vec3, d: Vec3) => aim(k, ringOf(k, lag / 2 - e, lag / 2 + e, -band / 2, band / 2, BIG / 2), at, d);
    const seams = way.slice(1, -1).map((q, i) => ring(q, norm(sub(way[i + 2]!, way[i]!)))), down = Array.from({ length: c.p("pipe.bands") }, (_, i) => ring([xc, 0, way.at(-2)![2] - ((way.at(-2)![2] - zl) * (i + 1)) / (c.p("pipe.bands") + 1)], [0, 0, 1]));
    const sheet = [...gores, ring([xl + band, 0, 0], [1, 0, 0]), ...seams, ...down, ring([xc, 0, zl + band], [0, 0, 1])];
    const ground = k.translate(ringOf(k, po / 2 + gap, sleeve / 2, -floor, -floor + sh, BIG / 2, e * 2), [xc, 0, 0]);
    const side = (m: ReturnType<typeof turned>[]) => [...m, ...m.map((x) => k.rotate(x, [0, 0, 1], Math.PI))];
    return [k.part("pipe_steel", ...side(steel)), k.part("lagging", ...side(sheet)), k.part("stud_steel", ...side([studs, foot.studs])), k.part("gasket", ...side([along(k.translate(gasket, [0, 0, L])), foot.gasket])), k.part("concrete_grey", ...side([ground]))];
  },

  C_platform(c) {
    const k = c.kit, e = c.p("fits.edge"), [x0, x1, y0, y1, top] = c.arr("platform.deck"), [rh, kh, rd, toe] = c.arr("platform.rail"), [ch, gt, leg] = c.arr("platform.frame"), [run, sw] = c.arr("platform.steps"), steps = c.p("platform.step_count"), floor = c.p("place.floor");
    const box = (sx: number, sy: number, sz: number, at: Vec3, r = e * 2) => k.translate(k.roundedBox(sx, sy, sz, r, { bevel: e / 2 }), at);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, frame = [box(x1 - x0, leg, ch, [cx, y0 + leg / 2, top - ch]), box(x1 - x0, leg, ch, [cx, y1 - leg / 2, top - ch]), box(leg, y1 - y0 - leg * 2, ch, [x0 + leg / 2, cy, top - ch]), box(leg, y1 - y0 - leg * 2, ch, [x1 - leg / 2, cy, top - ch])];
    const corners: Vec2[] = [[x0 + leg / 2, y0 + leg / 2], [x0 + leg / 2, y1 - leg / 2], [x1 - leg / 2, y0 + leg / 2], [x1 - leg / 2, y1 - leg / 2]];
    const legs = corners.flatMap(([x, y]) => [box(leg, leg, top - ch + floor, [x, y, -floor]), box(leg * 2, leg * 2, e * 4, [x, y, -floor])]);
    const [p, q] = [x0 + leg / 2, x1 - leg / 2], back = y1 - leg / 2, front = y0 + leg / 2;
    const rail = pipe(k, bends([[p, back, top], [p, back, top + rh], [q, back, top + rh], [q, front, top + rh], [q, front, top]], rd * 2, 6), rd / 2, rd / 2 - e * 2, PIN);
    const knee = pipe(k, bends([[p, back, top + kh], [q, back, top + kh], [q, front, top + kh]], rd * 2, 6), rd / 2, rd / 2 - e * 2, PIN), post = bar(k, [cx, back, top], [cx, back, top + rh], rd / 2, PIN, 0);
    const boards = [box(x1 - x0, e * 2, toe, [cx, y1 + e, top]), box(e * 2, y1 - y0, toe, [x1 + e, cy, top]), box(x1 - x0, e * 2, toe, [cx, y0 - e, top])];
    const rise = top + floor, slope = Math.atan2(rise, run), deep = ch * 5 / 2, width = Math.min(sw, y1 - y0);
    const stringer = (y: number) => plateXZ(k, [[x0 - run, -floor], [x0, top], [x0, top - deep / Math.cos(slope)], [x0 - run + deep / Math.sin(slope), -floor]], [], y, y + e * 6, e / 2);
    // grating: flat bars on edge the long way of their span, a rod across them now and then, a flat bar round it all
    const [pitch, thick, cross] = c.arr("platform.grating"), bars = (a: number, b: number, step: number) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n - 1 }, (_, i) => a + (b - a) * (i + 1) / n); };
    const grid = (gx0: number, gx1: number, gy0: number, gy1: number, z: number) => k.merge(
      ...[gx0 + thick / 2, ...bars(gx0, gx1, pitch), gx1 - thick / 2].map((x) => k.translate(k.box(thick, gy1 - gy0, gt), [x, (gy0 + gy1) / 2, z - gt])), ...[gy0 + thick / 2, ...bars(gy0, gy1, cross), gy1 - thick / 2].map((y) => k.translate(k.box(gx1 - gx0, thick, gt / 3), [(gx0 + gx1) / 2, y, z - gt / 3])));
    const treads = Array.from({ length: steps - 1 }, (_, i) => { const z = -floor + ((i + 1) * rise) / steps, x = x0 - run + ((i + 1) * run) / steps; return grid(x, x + run / steps, cy - width / 2 + e * 6, cy + width / 2 - e * 6, z); });
    const grating = grid(x0 + leg, x1 - leg, y0 + leg, y1 - leg, top);
    return [k.part("galvanised", ...frame, ...legs, ...boards, stringer(cy - width / 2), stringer(cy + width / 2 - e * 6)), k.part("rail_paint", rail, knee, post), k.part("grating", grating, ...treads)];
  },
};

/** The pin a lever of the overspeed trip turns on, its head in front. */
function leverPin(c: Ctx, lever: string) {
  const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [x, z, pin] = c.arr(`${lever}.pivot`), ey1 = c.arr("bracket.ears")[1];
  return k.part("machined", pinY(k, x, z, -(ey1 + gap + pin / 2), ey1 + pin / 2, pin / 2, (pin * 3) / 4, pin / 2 - gap, e / 2));
}

/** One stud of a pipe flange, along z from z0 to z1. */
function barStud(c: Ctx, z0: number, z1: number) {
  const sd = c.arr("body.bolting")[2], e = c.p("fits.edge");
  return turned(c.kit, rounded([[0, z0], [sd / 2, z0, e], [sd / 2, z1, e], [0, z1]]), PIN);
}

/** Piece `j` (0 from the rod) of the trip rod's spring, with its loop at that end; drawn stretched, as when the trip is reset. */
function rodSpring(c: Ctx, j: number) {
  const k = c.kit, gap = c.p("fits.gap"), [od, wire, sd, ys] = c.arr("rod_spring.size"), [px, pz] = c.arr("rod_spring.post"), [, , cx, cz] = c.arr("rod.collar"), n = c.p("rod_spring.pieces"), pitch = c.p("rod_spring.pitch");
  const w = wire / 2, R = od / 2 - w, rl = sd / 2 + gap / 2 + w, A: Vec3 = [cx, ys, cz], B: Vec3 = [px, ys, pz], d = norm(sub(B, A)), s0 = add(A, mul(d, rl * 3)), Lc = len(sub(B, A)) - rl * 6, turns = Lc / pitch;
  const xw: Vec3 = [d[2], 0, -d[0]], at = (a: number): Vec3 => add(add(s0, mul(d, (a / TAU) * pitch)), add(mul(xw, R * Math.cos(a)), [0, R * Math.sin(a), 0]));
  const parts = [aim(k, coil(k, R, w, 0, pitch, (j / n) * turns * TAU, ((j + 1) / n) * turns * TAU, 12, 6), s0, d)];
  const loop = (p: Vec3) => k.translate(k.rotate(torus(k, rl, w, 0, SMALL), [1, 0, 0], Math.PI / 2), p);
  if (j === 0) parts.push(loop(A), bar(k, add(A, mul(d, rl)), at(0), w, 6, 0));
  if (j === n - 1) parts.push(loop(B), bar(k, at(turns * TAU), sub(B, mul(d, rl)), w, 6, 0));
  return k.part("spring_steel", ...parts);
}
