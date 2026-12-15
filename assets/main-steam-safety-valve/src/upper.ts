// The valve above its cover plate, drawn shut: the spring in six pieces (so that it can be drawn shorter as the spindle lifts), its plates and
// the thrust bearing, the yoke with its screw, the two rods, the cap with the long lever that hangs down beside the spring and the short lever
// inside the cap that lifts the release nut. z is the spindle, x the outlet; the long lever hangs on the -x side.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, Skin, TAU, bends, polar, rounded } from "../../../generator/skin.ts";
import { block, both, cut, join, rod, solidOf, spun } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, acrossY, at, band, lathe, nut, stud, thread } from "./lib/shapes.ts";

const look = (c: Ctx) => { const [body, small, lever] = c.arr("look.cell") as Vec3, [e, s] = c.arr("look.edge") as Vec2; return { body, small, lever, fine: c.p("look.fine"), e, s }; };

/** Heights up the stack, from the step of the spindle: plates, spring, bearing, screw, yoke, cap; and where the two levers turn. */
function stack(c: Ctx) {
  const step = c.arr("spindle.spindle")[3]!, [, pt] = c.arr("plates.plate") as Vec2, [, ht] = c.arr("plates.hub") as Vec2, [, st] = c.arr("plates.spigot") as Vec2;
  const lowerTop = step + ht + pt, springTop = lowerTop + c.p("spring.free") - c.p("spring.pressed"), bearing = springTop + pt + ht, screw = bearing + c.arr("bearing.bearing")[2]!;
  const [, y0, y1] = c.arr("yoke.yoke") as Vec3, top = c.p("stack.top"), [px, pz] = c.arr("lever.pin") as Vec2, nut = c.arr("release.nut") as Vec3, thick = c.p("fork.thick");
  const fork = nut[1] - c.p("fork.play") - thick / 2;
  return { step, lowerTop, springTop, bearing, screw, y0, y1, top, spigot: st, pin: [-px, top - pz] as Vec2, fork, forkLow: fork - thick / 2, forkHigh: fork + thick / 2 };
}

/** The centre line of the spring: closed ends that rise by one wire and the turns between them, eased from one into the other. */
function coil(c: Ctx) {
  const wire = c.p("spring.wire"), rm = (c.p("spring.outside") - wire) / 2, turns = c.p("spring.turns"), [rise, ground] = c.arr("spring.ends") as Vec2, { lowerTop, springTop } = stack(c);
  const start = lowerTop + wire / 2 - ground, end = springTop - wire / 2 + ground, pitch = (end - start - rise * 2) / (turns - 2);
  const lin = (u: number) => u < 1 ? start + rise * u : u > turns - 1 ? end - rise * (turns - u) : start + rise + pitch * (u - 1);
  const z = (u: number) => { const w = 1 / 4, n = 8; let s = 0; for (let i = 0; i <= n; i++) s += lin(Math.max(0, Math.min(turns, u - w + (2 * w * i) / n))); return s / (n + 1); };
  return { wire, rm, turns, z, lo: lowerTop, hi: springTop, seam: c.p("spring.seam") };
}

/** One piece of the spring, from turn `a` to turn `b`, its ends ground flat where they meet the plates. */
function springPiece(c: Ctx, a: number, b: number) {
  const { wire, rm, z, lo, hi, seam } = coil(c), s = new Skin(), around = SMALL / 2, rows = Math.max(2, Math.round((b - a) * HAND)), r = wire / 2, rings: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const u = a + ((b - a) * j) / rows, t = seam + u * TAU, zc = z(u), slope = (z(u + 1e-3) - z(u - 1e-3)) / (2e-3 * TAU * rm), n = Math.hypot(1, slope);
    rings.push(s.loop(Array.from({ length: around }, (_, i) => {
      const q = (i / around) * TAU, out = r * Math.cos(q), up = r * Math.sin(q) / n;
      const p = polar(rm + out, t - (r * Math.sin(q) * slope / n) / rm, zc + up); return [p[0], p[1], Math.max(lo, Math.min(hi, p[2]))] as Vec3;
    })));
  }
  for (let j = 0; j < rows; j++) s.strip(rings[j]!, rings[j + 1]!);
  const cap = (L: number[]) => { const m = L.map((i) => s.pts[i]!).reduce((acc, p) => [acc[0] + p[0] / L.length, acc[1] + p[1] / L.length, acc[2] + p[2] / L.length] as Vec3, [0, 0, 0] as Vec3); s.fan(L, m); };
  cap(rings[0]!); cap([...rings[rows]!].reverse());
  return c.kit.part("spring_paint", s.solid(c.kit, 50));
}
const piece = (i: number) => (c: Ctx) => { const parts = c.arr("spring.pieces") as number[], a = parts.slice(0, i).reduce((s, v) => s + v, 0); return springPiece(c, a, a + parts[i]!); };

/** A spring plate: the flange the spring lies on, the hub away from it, the spigot inside it; `up` is +1 for the lower plate, -1 for the upper. */
function plate(c: Ctx, face: number, up: number, bore: number): Corner[] {
  const [pd, pt] = c.arr("plates.plate") as Vec2, [hd, ht] = c.arr("plates.hub") as Vec2, [sd, st] = c.arr("plates.spigot") as Vec2, { e, s } = look(c);
  const outer = up > 0 ? face - pt : face + pt, back = up > 0 ? outer - ht : outer + ht, front = face + up * st;
  return [[bore / 2, back, s], [hd / 2, back, s], [hd / 2, outer, e], [pd / 2, outer, e], [pd / 2, face, e], [sd / 2, face, 0], [sd / 2, front, e], [bore / 2, front, s]];
}

export const components: GroupModule["components"] = {
  C_lower_spring_washer(c) {
    const { step, lowerTop } = stack(c), [thick, thin] = c.arr("spindle.spindle") as Vec2, bore = c.arr("plates.bore")[0]!, cone = c.p("plates.cone"), lean = cone * (thick / 2 - bore / 2) / ((thick - thin) / 2);
    return c.kit.part("plate_steel", lathe(c.kit, [[bore / 2, step + lean], [thick / 2, step], ...plate(c, lowerTop, 1, bore).slice(1)], BIG));
  },

  C_upper_spring_washer(c) {
    const k = c.kit, { springTop } = stack(c), bore = c.arr("plates.bore")[1]!, [aw, at_, slot, reach] = c.arr("plates.arm") as number[] as [number, number, number, number], place = c.p("rods.place"), [, pt] = c.arr("plates.plate") as Vec2;
    const { small, fine, e } = look(c), outline = rounded(plate(c, springTop, -1, bore)), top = springTop + pt;
    const arm = join(0, block([-aw / 2, c.arr("plates.hub")[0]! / 2, springTop + e], [aw / 2, place, springTop + e + at_], e), rod([0, place, springTop + e], [0, place, springTop + e + at_], aw / 2, e)), gap = join(0, rod([0, place, top - at_ * 2], [0, place, top + at_], slot / 2), block([-slot / 2, place, top - at_ * 2], [slot / 2, reach * 2, top + at_]));
    const f = cut(join(e, spun(outline), arm), e / 2, gap), lo = Math.min(...outline.map((p) => p[1]!)), hi = Math.max(...outline.map((p) => p[1]!)), r = c.arr("plates.plate")[0]! / 2;
    return k.part("plate_steel", solidOf(k, f, { min: [-r, -r, lo], max: [r, reach, hi], cell: small / 2, fine, crease: 40 }));
  },

  C_thrust_bearing(c) {
    const k = c.kit, { bearing, screw } = stack(c), [od, id] = c.arr("bearing.bearing") as Vec2, { e, s } = look(c), h = screw - bearing, race = h * 2 / 5, ro = od / 2, ri = id / 2, mid = (ro + ri) / 2;
    const lower = lathe(k, [[ri, bearing, s], [ro, bearing, s], [ro, bearing + race, s], [ri, bearing + race, s]], BIG), upper = lathe(k, [[ri, screw - race, s], [ro, screw - race, s], [ro, screw, s], [ri, screw, s]], BIG);
    const cage = lathe(k, [[mid - (ro - ri) / 4, bearing + race, e], [mid + (ro - ri) / 4, bearing + race, e], [mid + (ro - ri) / 4, screw - race, e], [mid - (ro - ri) / 4, screw - race, e]], BIG);
    return [k.part("plate_steel", lower), k.part("bearing_steel", upper, cage)];
  },

  C_spring_1: piece(0), C_spring_2: piece(1), C_spring_3: piece(2), C_spring_4: piece(3), C_spring_5: piece(4), C_spring_6: piece(5),

  C_yoke_rod(c) {
    const k = c.kit, place = c.p("rods.place"), [thin, thick] = c.arr("rods.rod") as Vec2, [z0, h1, h2, z1] = c.arr("rods.heights") as number[] as [number, number, number, number], [pitch, tl] = c.arr("rods.thread") as Vec2, { e } = look(c);
    const r = thin / 2, R = thick / 2, core = lathe(k, [[0, z0 + tl], [r, z0 + tl], [r, h1], [R - e, h1], [R, h1 + e], [R, h2 - e], [R - e, h2], [r, h2], [r, z1 - tl], [0, z1 - tl]], HAND);
    const one = k.merge(core, thread(k, r, pitch / 2, pitch, z0, z0 + tl, SMALL), thread(k, r, pitch / 2, pitch, z1 - tl, z1, SMALL));
    return k.part("bright_rod", k.translate(one, [0, place, 0]), k.translate(one, [0, -place, 0]));
  },
  C_rod_nuts(c) {
    const k = c.kit, place = c.p("rods.place"), [flats, h] = c.arr("rods.nut") as Vec2, thin = c.arr("rods.rod")[0]!, under = c.arr("body.ear_heights")[0]! - h;
    return k.part("fastener", at(k, nut(k, flats, h, thin + look(c).s, c.p("look.fine")), [[0, place, under], [0, -place, under]], Math.PI / 6));
  },

  C_yoke(c) {
    const k = c.kit, { screw: s0, y0, y1 } = stack(c), [width] = c.arr("yoke.yoke") as Vec3, hub = c.p("yoke.hub"), [aw, lift] = c.arr("yoke.arm") as Vec2, fil = c.p("yoke.fillet"), place = c.p("rods.place"), thin = c.arr("rods.rod")[0]!;
    const [sd, bore, length, pitch] = c.arr("screw.screw") as number[] as [number, number, number, number], [tf, th] = c.arr("screw.top") as Vec2, [lf, lh] = c.arr("screw.locknut") as Vec2, { body: cell, fine, e } = look(c), boss = width / 2 - place;
    const p = c.p("look.proud"), ends = both(rod([0, place, y0 + p], [0, place, y1 - p], boss, e * 3), 1), arms = block([-aw / 2, -place, y0 + lift], [aw / 2, place, y1 - lift], e * 3);
    const f = cut(join(fil, rod([0, 0, y0 + p], [0, 0, y1 - p], hub / 2, e * 3), arms, ends), e, rod([0, 0, y0 - fil], [0, 0, y1 + fil], sd / 2), both(rod([0, place, y0 - fil], [0, place, y1 + fil], thin / 2 + e), 1));
    const cast = solidOf(k, f, { min: [-hub / 2, -width / 2, y0], max: [hub / 2, width / 2, y1], cell: cell / 2, fine, crease: 40 });
    const top = s0 + length, threaded = thread(k, sd / 2, pitch / 2, pitch, s0, top - th, HAND, bore / 2), head = k.translate(nut(k, tf, th, bore, fine), [0, 0, top - th]);
    const lock = k.translate(nut(k, lf, lh, sd, fine), [0, 0, y1]);
    return [k.part("yoke_paint", cast), k.part("bronze", threaded, head), k.part("fastener", lock)];
  },
  C_yoke_nut(c) {
    const k = c.kit, place = c.p("rods.place"), [flats, h] = c.arr("rods.nut") as Vec2, thin = c.arr("rods.rod")[0]!, { y1 } = stack(c);
    return k.part("fastener", at(k, nut(k, flats, h, thin + look(c).s, c.p("look.fine")), [[0, place, y1], [0, -place, y1]], Math.PI / 6));
  },

  C_cap_shell(c) {
    const k = c.kit, { y1: z0, top, pin, fork } = stack(c), [cd, wall, dome] = c.arr("cap.cap") as Vec3, [fd, fh] = c.arr("cap.foot") as Vec2, [wl, wr, s0, s1] = c.arr("cap.slots") as number[] as [number, number, number, number];
    const [lt, lr] = c.arr("cap.lugs") as Vec2, [pd, pl] = c.arr("cap.pin") as Vec2, [sec] = c.arr("lever.section") as Vec2, [fp, ft, reach] = c.arr("fork.pin_size") as Vec3, [, half, pw] = [0, ...c.arr("fork.prongs")] as number[];
    const [sf, sh] = c.arr("cap.screw") as Vec2, [sealD, sealT] = c.arr("release.seal") as Vec2, { lever: cell, fine, e } = look(c), ro = cd / 2, ri = ro - wall, arc = (r: number, zc: number) => Array.from({ length: 9 }, (_, i): Vec2 => { const a = (i / 8) * Math.PI / 2; return [ro - dome + r * Math.cos(a), zc + r * Math.sin(a)]; });
    const outer = spun([[0, z0], [fd / 2, z0], [fd / 2, z0 + fh], [ro, z0 + fh + (fd / 2 - ro)], ...arc(dome, top - dome), [0, top]]);
    const inner = spun([[0, z0 - e], [ri, z0 - e], ...arc(dome - wall, top - dome).map(([r, z]) => [Math.max(r, 0), z] as Vec2), [0, top - wall]]);
    const slots = join(0, block([-ro - wall, -wl / 2, s0], [0, wl / 2, s1], e), block([0, -wr / 2, s0], [ro + wall, wr / 2, s1], e));
    const lugL = both(acrossY((u, v) => Math.min(Math.hypot(u - pin[0], v - pin[1]) - lr, Math.max(u + ri - wall, pin[0] - u, Math.abs(v - pin[1]) - lr)), sec / 2 + e, sec / 2 + e + lt, e), 1);
    const fx = c.p("fork.pin"), lugR = both(acrossY((u, v) => Math.min(Math.hypot(u - fx, v - fork) - (reach - fx), Math.max(ri - wall * 2 - u, u - fx, Math.abs(v - fork) - (reach - fx))), half + pw + e * 2, half + pw + e * 2 + ft, e), 1);
    const holes = join(0, rod([pin[0], -ro, pin[1]], [pin[0], ro, pin[1]], pd / 2 + e / 4), rod([fx, -ro, fork], [fx, ro, fork], fp / 2 + e / 4));
    const f = cut(join(e * 2, cut(outer, e, inner, slots), lugL, lugR), e / 2, holes);
    const cast = solidOf(k, f, { min: [pin[0] - lr, -ro - e, z0], max: [reach, ro + e, top], cell, fine, crease: 40 });
    const longPin = k.translate(k.rotate(k.merge(stud(k, pd / 2, -pl / 2, pl / 2, e / 2), k.translate(k.cylinder(pd * 3 / 4, e * 2, { segments: SMALL }), [0, 0, pl / 2 - e])), [1, 0, 0], -Math.PI / 2), [pin[0], 0, pin[1]]);
    const sz = z0 + fh * 2, screwHead = k.translate(k.rotate(nut(k, sf, sh, 0, fine), [1, 0, 0], -Math.PI / 2), [0, ro - e, sz]);
    const seal = k.translate(k.rotate(k.cylinder(sealD / 2, sealT, { segments: SMALL }), [1, 0, 0], Math.PI / 2), [0, ro + sh / 2 + sealT / 2, sz - sf / 2 - sealD / 2]);
    return [k.part("yoke_paint", cast), k.part("fastener", longPin, screwHead), k.part("lead_seal", seal)];
  },

  C_long_lever(c) {
    const k = c.kit, { pin } = stack(c), L = c.p("lever.length"), ez = c.p("lever.eye_z"), [eo, eh] = c.arr("lever.eye") as Vec2, [sw, st, tip] = c.arr("lever.section") as Vec3, path = c.arr("lever.path") as Vec2[];
    const [hx, hr] = c.arr("lever.head") as Vec2, boss = c.p("lever.boss"), pd = c.arr("cap.pin")[0]!, { lever: cell, fine, e } = look(c), nut = c.arr("release.nut") as Vec3;
    const ex = pin[0] - Math.sqrt(L * L - (pin[1] - ez) ** 2), head: Vec2 = [pin[0] - hx, nut[1] - c.p("fork.play") - c.p("fork.thick") - hr];
    const line = bends([[pin[0], 0, pin[1]], ...path.map(([x, z]) => [x, 0, z] as Vec3), [ex, 0, ez]], c.p("lever.bend")).map((p) => [p[0], p[2]] as Vec2);
    const arm = band(line, st / 2, tip / 2), up = band([pin, head], st / 2, hr);
    const plane = (u: number, v: number) => Math.max(Math.min(arm(u, v), up(u, v), Math.hypot(u - pin[0], v - pin[1]) - boss, Math.hypot(u - ex, v - ez) - eo / 2), -(Math.hypot(u - pin[0], v - pin[1]) - pd / 2 - e / 4), -(Math.hypot(u - ex, v - ez) - eh / 2));
    const f = acrossY(plane, -sw / 2, sw / 2, e);
    const lever = solidOf(k, f, { min: [ex - eo / 2, -sw / 2, ez - eo / 2], max: [pin[0] + boss, sw / 2, head[1] + hr], cell, fine, crease: 40 });
    return k.part("cap_iron", k.translate(lever, [-pin[0], 0, -pin[1]]));      // drawn about its pin, where its joint is
  },

  C_short_lever(c) {
    const k = c.kit, { forkLow: lo, forkHigh: hi, fork: zc } = stack(c), fx = c.p("fork.pin"), [half, pw] = c.arr("fork.prongs") as Vec2, [nx, nw] = c.arr("fork.nose") as Vec2, fp = c.arr("fork.pin_size")[0]!, { lever: cell, fine, e } = look(c), th = hi - lo;
    const prongs = both(join(0, block([-half - pw, half, lo], [fx, half + pw, hi], e), rod([fx, half, zc], [fx, half + pw, zc], th / 2, e)), 1);
    const base = block([-half - pw, -half - pw, lo], [-half, half + pw, hi], e), nose = block([-nx, -nw / 2, lo], [-half, nw / 2, hi], e);
    const f = cut(join(0, prongs, base, nose), e / 2, rod([fx, -half * 2, zc], [fx, half * 2, zc], fp / 2 + e / 4));
    const lever = solidOf(k, f, { min: [-nx, -half - pw, lo], max: [fx + th / 2, half + pw, hi], cell, fine, crease: 40 });
    return k.part("cap_iron", k.translate(lever, [-fx, 0, -zc]));      // drawn about its pin, where its joint is
  },
  C_lever_pin(c) {
    const k = c.kit, { fork } = stack(c), fx = c.p("fork.pin"), [fp, ft] = c.arr("fork.pin_size") as Vec2, [half, pw] = c.arr("fork.prongs") as Vec2, { e } = look(c), out = half + pw + e * 2 + ft;
    const shank = stud(k, fp / 2, -out - e * 2, out, e / 2), head = k.translate(k.cylinder(fp * 3 / 4, e * 2, { segments: SMALL }), [0, 0, out + e / 4]);
    return k.part("fastener", k.translate(k.rotate(k.merge(shank, head), [1, 0, 0], -Math.PI / 2), [fx, 0, fork]));
  },
  C_release_nut(c) {
    const [flats, z, h] = c.arr("release.nut") as Vec3, thin = c.arr("spindle.spindle")[1]!;
    return c.kit.part("machined", c.kit.translate(nut(c.kit, flats, h, thin + look(c).s, c.p("look.fine")), [0, 0, z]));
  },
};
