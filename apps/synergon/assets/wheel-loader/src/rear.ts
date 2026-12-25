// Rear frame, counterweight, hood with stack and grille, ladders with decks and mudguards, tanks, coolers, camera.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Ctx } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { hollow } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { block, both, round as hull, slab } from "./lib/plain.ts";
import { Facets, across, box, flat, grating, joined, pair, placed, rect, round, side, table, tube } from "./lib/rear-form.ts";
import { hood, lip } from "./lib/rear-hood.ts";

const BODY = "body_yellow", GREY = "panel_grey", MESH = "tyre_black", RED = "signal_red", RAIL = "rail_orange";
const put = (c: Ctx, ...m: Mesh[]): Mesh => placed(c, [c.kit.part(BODY, ...m)])[0]!.mesh;

/** A tank of plates: a box with rounded upright edges, hollow. */
function tank(c: Ctx, [x0, x1, y0, y1, z0, z1]: number[], wall: number): Mesh[] {
  const k = c.kit, [r, seg] = c.arr("fuel_tank.corner") as Vec2, e = c.p("fuel_tank.edge"), body = (d: number) => k.translate(k.roundedBox(x1! - x0! - 2 * d, y1! - y0! - 2 * d, z1! - z0! - 2 * d, r - d, { segments: seg, bevel: d ? 0 : e }), [(x0! + x1!) / 2, (y0! + y1!) / 2, z0! + d]); return [body(0), hollow(body(wall))];
}

/** The black block of a tail lamp in the counterweight's niche, the left one's: its outline from the side, its lane aside, and how far back its slanting face stands at a height. */
const lampFace = (c: Ctx) => { const face = c.arr("counterweight.lamp") as Vec2[], [l0, l1, lb] = c.arr("counterweight.lamp_lane") as Vec3; return { face, l0, l1, lb, on: (z: number) => face[0]![0] + (face[1]![0] - face[0]![0]) * (z - face[0]![1]) / (face[1]![1] - face[0]![1]) }; };
/** Its red bars, from the lowest up. They light by themselves, so they are parts of their own and not the counterweight's: they stand on the block's face, proud of it, and not in it. */
function lampBars(c: Ctx): Mesh[] {
  const { face, l0, l1, on } = lampFace(c), [n, keep, high, proud] = c.arr("counterweight.lamp_bars") as number[], [z0, z1] = [face[0]![1], face[1]![1]], step = (z1 - z0) / n!;
  return Array.from({ length: n! }, (_, i) => { const z = z0 + (i + 0.5) * step, a = z - high! / 2, b = z + high! / 2; return side(c, [[on(a) - proud!, a], [on(b) - proud!, b], [on(b), b], [on(a), a]], l0 + keep!, l1 - keep!); });
}
function counterweight(c: Ctx): Part[] {
  const k = c.kit, names = ["k1", "n1", "a0", "a1", "a2", "f2", "f", "g", "k0", "n0", "m0", "b0", "b1", "c0", "c1", "d0", "d1", "h0", "t0", "t1", "e0"], f = new Facets(), at = c.arr("counterweight.corners") as Vec3[]; names.forEach((n, i) => (f.points[n] = at[i]!));
  f.faces.push(["c0", "r0", "r1", "c1", "b1", "b0"], ["b0", "b1", "a1", "a0", "m0"], ["b1", "t1", "a2", "a1"], ["h0", "f", "f2", "t0"], ["t0", "f2", "a2", "t1"], ["d1", "e0", "h0", "b1", "c1"], ["e0", "g", "f", "h0"], ["k1", "n1", "a0", "a1", "a2", "f2", "f", "g"], ["k0", "n0", "n1", "k1"], ["c0", "b0", "m0", "n0"], ["n0", "m0", "a0", "n1"]);
  f.pocket(["h0", "t0", "t1", "b1"], c.arr("counterweight.niche") as Vec2[], c.arr("counterweight.niche_in") as Vec3); f.pocket(["d0", "c0", "n0", "k0"], c.arr("counterweight.recess") as Vec2[], c.arr("counterweight.recess_in") as Vec3);
  // the towing jaw's pocket lies across the middle: half of it here, the mirror makes the other
  const [w, lo, hi, deep] = c.arr("counterweight.towing") as number[], x = (z: number) => f.points.d0![0] + (f.points.d1![0] - f.points.d0![0]) * (z - f.points.d0![2]) / (f.points.d1![2] - f.points.d0![2]);
  for (const [n, y, z] of [["da", 0, lo!], ["pa", w!, lo!], ["pb", w!, hi!], ["db", 0, hi!]] as const) { f.points[n] = [x(z), y, z]; f.points[n + "+"] = [x(z) + deep!, y, z]; }
  const aside = f.points.c0![1]; f.points.q0 = [f.points.d0![0], w!, f.points.d0![2]]; f.points.q1 = [f.points.d1![0], w!, f.points.d1![2]]; f.points.r0 = [x(lo!), aside, lo!]; f.points.r1 = [x(hi!), aside, hi!];
  f.faces.push(["d0", "da", "pa", "q0"], ["q0", "pa", "r0", "c0"], ["pa", "pb", "r1", "r0"], ["pb", "q1", "c1", "r1"], ["pb", "db", "d1", "q1"], ["da", "da+", "pa+", "pa"], ["pa", "pa+", "pb+", "pb"], ["pb", "pb+", "db+", "db"], ["da+", "db+", "pb+", "pa+"]); f.divide("d0", "c0", "q0"); f.divide("d1", "c1", "q1");
  const room = [...["inner", "outer"].map((n) => k.loft(table(c, `counterweight.hollow_${n}`) as unknown as Vec3[][])), box(c, c.arr("counterweight.hollow_shoulder") as number[])].map(hollow);
  const { face, l0, l1, lb, on } = lampFace(c);
  const [r0, r1, r2, r3, rt] = c.arr("counterweight.reflector") as number[], niche = (z: number) => on(z) + lb, red = side(c, [[niche(r2!), r2!], [niche(r3!), r3!], [niche(r3!) + rt!, r3!], [niche(r2!) + rt!, r2!]], r0!, r1!);
  const p = (i: number): Vec3 => f.points[`pocket1.${i}+`]!, rt2 = c.p("counterweight.recess_floor"), dark = k.prism([0, 3, 2, 1].map(p), [0, 3, 2, 1].map((i): Vec3 => { const [a, b, z] = p(i); return [a, b, z - rt2]; }));
  const [jw, jt, jd, jl] = c.arr("counterweight.jaw") as number[], [pr, pin, hr, wire, ps] = c.arr("counterweight.pin") as number[], mid = x((lo! + hi!) / 2), gap = jl! / 8, lips = [lo! + gap, hi! - gap - jt!].map((z) => flat(c, [[mid + deep! - jd!, -jw! * 0.5], [mid + deep! - jd! * 0.5, -jw!], [mid + deep! - gap, -jw!], [mid + deep! - gap, jw!], [mid + deep! - jd! * 0.5, jw!], [mid + deep! - jd!, jw! * 0.5]], z, z + jt!, gap));
  const ringPath = Array.from({ length: 9 }, (_, i): Vec3 => { const a = (i / 9) * 2 * Math.PI; return [mid + pin! - pr!, hr! * Math.cos(a), hi! - jt! - hr! * 2 + hr! * Math.sin(a)]; }), handle = k.tubePath([...ringPath, ringPath[0]!], wire!, { segments: 6 });
  return placed(c, [k.part(BODY, joined(c, k.cage({ points: f.points, faces: f.faces, bevel: c.p("counterweight.edge"), mirror: true }), 12), ...pair(c, ...room), hollow(box(c, c.arr("counterweight.hollow_middle") as number[]))), k.part(RED, ...pair(c, red)), k.part(MESH, ...pair(c, side(c, face, l0, l1, lb), dark), ...lips, round(c, [mid + pin!, 0, lo! + gap * 2], [mid + pin!, 0, hi! - gap], pr!, ps!), handle)]);
}

function ladders(c: Ctx): Part[] {
  const k = c.kit, yellow: Mesh[] = [], dark: Mesh[] = [], orange: Mesh[] = [], t = c.p("mudguard_rear.sheet");
  // the deck on the mudguard, the sheet in front of the tyre, the lip round them, the flap below
  const [d0, d1, dz0, dz1] = c.arr("deck.plate") as number[], [di, dy] = c.arr("deck.inner") as Vec2, g = c.arr("deck.grip") as number[], [gn, gw, gh] = c.arr("deck.grip_bars") as Vec3; yellow.push(box(c, [d0!, d1!, di, dy, dz0!, dz1!]), ...Array.from({ length: gn }, (_, i) => { const x = g[0]! + (g[1]! - g[0]!) * (i + 0.5) / gn; return box(c, [x - gw / 2, x + gw / 2, g[2]!, g[3]!, dz1!, dz1! + gh]); }));
  const drop = c.arr("mudguard_rear.drop") as Vec2[], [low, high] = c.arr("mudguard_rear.drop_inner") as Vec2, strip = (l: Vec2[]) => l.map((p, i): Vec2 => { const a = l[Math.max(0, i - 1)]!, b = l[Math.min(l.length - 1, i + 1)]!, s = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / s * t, p[1] + (b[0] - a[0]) / s * t]; });
  for (const [l, y] of [[drop.slice(0, 2), low], [drop.slice(1), high]] as [Vec2[], number][]) yellow.push(side(c, [...l, ...strip(l).reverse()], y, dy));
  dark.push(...lip(c, "mudguard_rear.lip_front"), box(c, c.arr("mudguard_rear.flap") as number[]));
  const [br, bh, bs] = c.arr("mudguard_rear.bolts") as Vec3, [b0, b1, bn] = c.arr("mudguard_rear.bolt_row") as Vec3, flap = c.arr("mudguard_rear.flap") as number[], clamp = c.arr("mudguard_rear.flap_bar") as number[]; dark.push(box(c, [flap[1]!, flap[1]! + clamp[0]!, ...clamp.slice(1)])); for (let i = 0; i < bn; i++) { const y = b0 + (b1 - b0) * i / (bn - 1), z = (clamp[3]! + clamp[4]!) / 2; dark.push(round(c, [flap[1]! + clamp[0]!, y, z], [flap[1]! + clamp[0]! + bh, y, z], br, bs)); }
  // rails: one tube round the deck's outer and rear side, with legs
  const [rr, rf, rm, rt, ro, ri] = c.arr("deck.rail") as number[], r = c.p("deck.tube"), bend = c.p("deck.bend"), [sides, steps] = c.arr("deck.tube_sides") as Vec2, leg = c.p("deck.rail_leg"), foot = dz1!;
  orange.push(tube(c, [[rf!, ro!, foot], [rf!, ro!, rt!], [rr!, ro!, rt!], [rr!, ri!, rt!], [rr!, ri!, rm!], [rr!, ro!, rm!]], r, bend, steps, sides), round(c, [rr!, ro!, rm!], [rf!, ro!, rm!], r, sides), round(c, [rr!, ro!, foot], [rr!, ro!, rt! - bend / 2], r, sides), round(c, [rr!, leg, foot], [rr!, leg, rm!], r, sides));
  const [t0, t1, tt] = c.arr("deck.toe") as Vec3; orange.push(box(c, [rr!, rf!, ro! - tt / 2, ro! + tt / 2, t0, t1]), box(c, [rr! - tt / 2, rr! + tt / 2, ri!, ro!, t0, t1]));
  // the ladder: treads that lean out, on two side plates; the lowest hangs on straps
  const treads = c.arr("ladder.treads") as number[], lanes = c.arr("ladder.lanes") as Vec2[], [x0, x1] = c.arr("ladder.place") as Vec2, thick = c.p("ladder.thickness"), holes = c.arr("ladder.holes") as Vec2, [rim, cut, edge] = c.arr("ladder.rim") as Vec3, tread = (x: Vec2, y: Vec2, z: number) => grating(c, [...x, ...y], z, thick, holes, rim, cut, edge);
  lanes.forEach((y, i) => (i ? yellow : orange).push(tread([x0, x1], y, treads[i]!)));
  const [pt, gap] = c.arr("ladder.stringer_thick") as Vec2, st = c.p("ladder.strap_thick"), plates = (o: Vec2[], a: number, b: number, w: number) => [across(c, o, a - gap - w, a - gap), across(c, o, b + gap, b + gap + w)]; yellow.push(...plates(c.arr("ladder.stringer") as Vec2[], x0, x1, pt)); dark.push(...plates(c.arr("ladder.strap") as Vec2[], x0, x1, st));
  const dd = c.arr("ladder.door_deck") as number[], top = treads.at(-1)!; yellow.push(box(c, [...dd, top - thick, top], edge), box(c, c.arr("ladder.box") as number[], edge));
  const [lw, lh, lp] = c.arr("ladder.latch_size") as Vec3, ly = (c.arr("ladder.box") as number[])[3]!; for (const [x, z] of c.arr("ladder.latches") as Vec2[]) dark.push(box(c, [x - lw / 2, x + lw / 2, ly, ly + lp, z - lh / 2, z + lh / 2], edge));
  const [hr, hb] = c.arr("ladder.hoop_tube") as Vec2; for (const key of ["ladder.hoop_rear", "ladder.hoop_front"]) orange.push(tube(c, c.arr(key) as Vec3[], hr, hb, steps, sides));
  // the short step behind the wheel, and the loop on the counterweight's shoulder
  const s = c.arr("rear_step.place") as Vec2, up = c.arr("rear_step.upper") as Vec3, down = c.arr("rear_step.lower") as Vec3, [at, ah] = c.arr("rear_step.arms") as Vec2, back = c.arr("rear_step.back") as number[]; yellow.push(tread(s, [up[0], up[1]], up[2]), box(c, back, edge), ...[back[2]!, up[1] - at].map((y) => box(c, [back[1]!, s[1], y, y + at, up[2] - thick - ah, up[2] - thick]))); orange.push(tread(s, [down[0], down[1]], down[2])); dark.push(...plates(c.arr("rear_step.strap") as Vec2[], s[0], s[1], st));
  const [gx, gb, g0, g1] = c.arr("grab.place") as number[], loop = (c.arr("grab.loop") as Vec2[]).map(([y, z]): Vec3 => [gx!, y, z]); orange.push(tube(c, loop, hr, hb, steps, sides), ...[loop[0]!, loop.at(-1)!].map((p) => box(c, [gx! - gb!, gx! + gb!, p[1] - gb!, p[1] + gb!, g0!, g1!], edge)));
  return placed(c, [k.part(BODY, ...pair(c, ...yellow)), k.part(GREY, ...pair(c, ...dark)), k.part(RAIL, ...pair(c, ...orange))]);
}

export const components: GroupModule["components"] = {
  C_rear_frame(c) {
    const k = c.kit, [y0, y1] = c.arr("rear_frame.plates") as Vec2, e = c.p("rear_frame.edge"), web = c.arr("rear_frame.front_web") as number[], pads = c.arr("rear_frame.axle_pads") as Vec2[], [z0, z1] = c.arr("rear_frame.axle_pad_levels") as Vec2, ear = c.arr("hitch.rear_ear") as Vec2[];
    const [hx, hz, hr, hn] = c.arr("rear_frame.lock_hole") as number[], hole = k.circleOutline(hr!, hn!).map(([x, z]): Vec2 => [x + hx!, z + hz!]), [a0, a1, wall] = c.arr("rear_frame.arm_lane") as Vec3, arm = c.arr("rear_frame.arm") as Vec2[], half = c.p("rear_frame.end_beam_half"), [br, bh, bs] = c.arr("rear_frame.bolts") as Vec3;
    const drawn = put(c, ...pair(c, side(c, c.arr("rear_frame.outline") as Vec2[], y0, y1, e, [hole]), side(c, arm, a0, a1, e), hollow(side(c, k.offsetOutline(k.outlineArea(arm) > 0 ? arm : arm.slice().reverse(), wall), a0 + wall, a1 - wall)), ...(c.arr("rear_frame.bolt_places") as Vec2[]).map(([x, z]) => round(c, [x, y1, z], [x, y1 + bh, z], br, bs))), side(c, c.arr("rear_frame.end_beam") as Vec2[], -half, half, e));
    const foot = c.arr("pins.steer_foot") as Vec2, [l0, l1, lr, lw, ln] = c.arr("rear_frame.steer_lug") as number[], h = c.p("pins.steer_height"), [er, eb, ew, ec, en] = c.arr("rear_frame.axle_eye") as number[], axle = c.p("layout.axle_height"), eye = hull([[-ew!, z1 - ec!, ec!], [0, axle, er!], [ew!, z1 - ec!, ec!]], en!), bore = k.circleOutline(eb!, en!).map(([y, z]): Vec2 => [y, z + axle]), lug = hull([[foot[0], foot[1], lr!], [web[1]!, y0, lw!]], ln!);
    const [s0, s1] = c.arr("rear_frame.side_sheet_lane") as Vec2;
    return k.part(BODY, drawn, put(c, ...pair(c, side(c, c.arr("rear_frame.side_sheet") as Vec2[], s0!, s1!))), block(c, web[0]!, web[1]!, -y0, y0, web[2]!, web[3]!, e), ...pads.flatMap(([a, b]) => [block(c, a, b, -y0, y0, z0, z1, e), across(c, eye, a, b, e, [bore])]), ...(c.arr("rear_frame.ear_webs") as Vec2[]).map(([a, b]) => block(c, web[0]!, web[1]!, -y0, y0, a, b, e)), ...(c.arr("hitch.rear_levels") as Vec2[]).map(([a, b]) => slab(c, ear, a, b, e)), ...both(c, slab(c, lug, h + l0!, h + l1!), slab(c, lug, h - l1!, h - l0!)));
  },
  C_counterweight: counterweight,
  // of the three bars of each tail lamp the middle one is the brake lamp, the two others light with the headlamps (whose choice that is, the spec says)
  C_lamp_tail: (c) => placed(c, [c.kit.part(RED, ...pair(c, ...lampBars(c).filter((_, i, all) => i !== Math.floor(all.length / 2))))]),
  C_lamp_brake: (c) => placed(c, [c.kit.part(RED, ...pair(c, ...lampBars(c).filter((_, i, all) => i === Math.floor(all.length / 2))))]),
  C_hood: (c) => placed(c, hood(c)),
  C_rear_camera(c) {
    const k = c.kit, o = c.arr("rear_camera.shape") as Vec2[], [x0, x1, wall] = c.arr("rear_camera.depth") as Vec3, [r, ri, back, n] = c.arr("rear_camera.lens") as number[], front = -(c.arr("rear_camera.size") as Vec3)[0], flip = k.outlineArea(o) > 0 ? o : o.slice().reverse(), turn = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], Math.PI / 2), [front, 0, 0]);
    return k.part(MESH, across(c, flip, x0, x1, wall), hollow(across(c, k.offsetOutline(flip, wall), x0 + wall, x1 - wall)), turn(k.revolve([[ri!, back!], [ri!, 0], [r! * 0.5 + ri! * 0.5, 0], [r!, back!], [r!, x0 - front], [0, x0 - front], [0, back!], [ri!, back!]], { segments: n! })));
  },
  C_ladders_and_decks: ladders,
  C_fuel_tank(c) {
    const k = c.kit, room = c.arr("fuel_tank.room") as number[], [fx, fy, r, h] = c.arr("fuel_tank.filler") as number[], [nr, nh, n, e] = c.arr("fuel_tank.neck") as number[], z = room[5]!, [s0, s1, sh, sp] = c.arr("fuel_tank.seam") as number[], [cr, seg] = c.arr("fuel_tank.corner") as Vec2, up = (m: Mesh, at: number) => k.translate(m, [fx!, fy!, at]);
    const bands = [s0!, s1!].map((f) => k.translate(k.roundedBox(room[1]! - room[0]! + 2 * sp!, room[3]! - room[2]!, 2 * sh!, cr, { segments: seg, bevel: sp! }), [(room[0]! + room[1]!) / 2, (room[2]! + room[3]!) / 2, room[4]! + (z - room[4]!) * f - sh!]));
    return placed(c, [k.part(BODY, ...tank(c, room, c.p("fuel_tank.wall")), ...bands, up(k.cylinder(nr!, nh!, { segments: n! }), z), up(k.cylinder(r!, h! - nh!, { segments: n!, bevel: e! }), z + nh!))]);
  },
  C_hydraulic_tank(c) {
    const k = c.kit, room = c.arr("hydraulic_tank.room") as number[], [gx, gz, gw, gh, gp] = c.arr("hydraulic_tank.gauge") as number[];
    return placed(c, [k.part(BODY, ...[...tank(c, room, c.p("hydraulic_tank.wall")), box(c, [gx! - gw!, gx! + gw!, room[3]!, room[3]! + gp!, gz! - gh!, gz! + gh!], gp! / 3)].map(k.mirrorY))]);
  },
  C_cooler(c) {
    const k = c.kit, [x0, x1, y, z0, z1] = c.arr("cooler.room") as number[], [w, e] = c.arr("cooler.frame") as Vec2, [n, thin, inside] = c.arr("cooler.core") as Vec3, [r, d, hub] = c.arr("cooler.fan") as Vec3, [bn, bt, bw, rt, sides] = c.arr("cooler.blades") as number[], zm = (z0! + z1!) / 2, turn = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], Math.PI / 2), [x1!, 0, zm]);
    const fins = Array.from({ length: n }, (_, i) => { const z = z0! + w + (z1! - z0! - 2 * w) * (i + 0.5) / n; return box(c, [x0! + inside, x1! - inside, w - y!, y! - w, z - thin / 2, z + thin / 2]); }), blade = k.translate(k.rotate(box(c, [hub / 2, r - hub * rt!, -bw!, bw!, -bt! / 2, bt! / 2]), [1, 0, 0], Math.PI / 5), [0, 0, d / 2]);
    const frame = side(c, [[x0!, z0!], [x1!, z0!], [x1!, z1!], [x0!, z1!]], y! - w, y!, e), rail = (z: number) => box(c, [x0!, x1!, w - y!, y! - w, z, z + w / 4]), ties = [-r * 0.5, r * 0.5].map((h) => box(c, [x1!, x1! + thin, h - thin, h + thin, z0!, z1!]));
    return placed(c, [k.part("engine_grey", ...pair(c, frame, hollow(side(c, [[x0! + e * 2, z0! + e * 2], [x1! - e * 2, z0! + e * 2], [x1! - e * 2, z1! - e * 2], [x0! + e * 2, z1! - e * 2]], y! - w + e * 2, y! - e * 2))), rail(z0!), rail(z1! - w / 4), ...fins, ...ties, turn(k.tube(r, r - hub * rt! / 2, d, { segments: sides! })), turn(k.translate(k.cylinder(hub, d, { segments: 20 }), [0, 0, thin / 2])), ...Array.from({ length: bn! }, (_, i) => turn(k.rotate(blade, [0, 0, 1], (i / bn!) * 2 * Math.PI))))]);
  },
};
