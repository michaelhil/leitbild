// The vessel: head, tube sheet, shell with its openings, their covers, level taps, supports. Sizes are in params/vessel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Window, casing } from "../../../generator/lattice.ts";
import { Skin, TAU, bends, bolts, hex, pipe, turned } from "../../../generator/skin.ts";
import { AROUND, NECK, ROD, SIDES, SMALL, face, middle, neck, openings, outOf, outOfWall, round } from "./lib/ball.ts";
import { walls } from "./lib/walls.ts";
import { leaking } from "./inside.ts";
import { girths, lagRing, rootValve, trunnion, wallPad } from "../../../generator/vessel-dress.ts";

/** An opening behind a pad: so many eighths of a turn of the shell's own facets wide, so that its sides fall on their edges. */
const window = (turn: number, facets: number, height: number, half: number): Window => [turn, facets * TAU / AROUND, height - half, height + half];
/** Where a pad begins in the wall it stands on. */
const foot = (c: Ctx, wall: number, r: number) => Math.sqrt(wall * wall - r * r) - c.p("fits.sunk");
/** A cover with its bolts on a pad, its Z pointing out. */
function lid(c: Ctx, of: "handholes" | "upper_manways", turn: number): Mesh {
  const k = c.kit, [, face0] = c.arr(`${of}.pad`) as Vec2, [R, t] = c.arr(`${of}.cover`) as Vec2, [pitch, flats, h] = c.arr(`${of}.bolt`) as Vec3, z = face0 + c.p("fits.gap"), e = c.p("fits.edge"), n = c.p(`${of}.bolts`);
  const flat = k.merge(turned(k, [[0, z], [R, z], [R, z + t - e], [R - e, z + t], [0, z + t]], SIDES), bolts(k, n, pitch, z + t, flats, h));
  return k.translate(k.rotate(k.rotate(flat, [0, 1, 0], TAU / 4), [0, 0, 1], turn), [0, 0, c.p(`${of}.height`)]);
}
/** The lower manways, what lies on their face one after the other, as distances from the middle of the ball. */
function stack(c: Ctx) { const [, z] = c.arr("manway.boss") as Vec2, g = c.p("fits.gap"), [, ti] = c.arr("manway.insert") as Vec2, [, tc] = c.arr("manway.cover") as Vec2, insert = z + g, cover = insert + ti + g; return { face: z, insert, cover, top: cover + tc }; }
const side = (c: Ctx) => openings(c)[c.id.includes("hot") ? "hot" : "cold"].along;
const HOLE = 10;   // sides of a hole for a stud
function studs(c: Ctx) {
  const k = c.kit, z = stack(c), n = c.p("manway.studs"), [pitch, r, deep, out] = c.arr("manway.stud") as number[], [flats, h] = c.arr("manway.nut") as Vec2, g = c.p("fits.gap"), e = r! / 4, low = z.face - deep! + g, high = z.top + g + h + out!;
  const one = k.translate(turned(k, [[0, low], [r!, low], [r!, high - e], [r! - e, high], [0, high]], ROD), [pitch!, 0, 0]);
  return k.part("stud_steel", outOf(c, k.merge(...Array.from({ length: n }, (_, i) => k.rotate(k.merge(one, k.translate(hex(k, flats, h), [pitch!, 0, z.top + g])), [0, 0, 1], i / n * TAU))), side(c)));
}
function cover(c: Ctx) {
  const k = c.kit, z = stack(c), [R] = c.arr("manway.cover") as Vec2, [inner] = c.arr("manway.insert") as Vec2, [pitch, r] = c.arr("manway.stud") as number[], e = c.p("fits.edge"), g = c.p("fits.gap");
  return k.part("cover_steel", outOf(c, turned(k, [[0, z.cover], [inner, z.cover], [R, z.cover], [R, z.top - e], [R - e, z.top], [inner, z.top], [0, z.top]], NECK, { holes: { count: c.p("manway.studs"), pitch: pitch!, radius: r! + 3 * g, sides: HOLE } }), side(c)));
}
function insert(c: Ctx) { const k = c.kit, z = stack(c), [R, t] = c.arr("manway.insert") as Vec2; return k.part("insert_steel", outOf(c, turned(k, [[0, z.insert], [R, z.insert], [R, z.insert + t], [0, z.insert + t]], NECK), side(c))); }

/** The welds round one part of the shell, and the flat rings that carry its lagging. */
function hoops(c: Ctx, wall: number, courses: Vec2[], rings: number[]): Mesh[] {
  const k = c.kit, [wide, proud] = c.arr("dress.bead") as Vec2, [out, thick, cleat] = c.arr("dress.ring") as Vec3, n = c.p("dress.cleats");
  const ring = lagRing(k, { wall, off: -c.p("fits.edge"), out, thick, n, start: TAU / n / 2, cleat, sunk: c.p("fits.edge"), seg: AROUND });
  return [girths(k, courses, wide, proud, AROUND), ...rings.map((z) => k.translate(ring, [0, 0, z]))];
}
/** The pad on the wall where a pipe of the level leaves it. */
const tapPad = (c: Ctx, wall: number, turn: number, z: number) => { const [r1, thick] = c.arr("dress.tap_pad") as Vec2; return wallPad(c.kit, { wall, turn, z, r0: (c.arr("taps.pipe") as Vec2)[0] + 3 * c.p("fits.gap"), r1, thick, edge: thick / 3, sunk: c.p("fits.edge"), seg: SMALL }); };

export const components: GroupModule["components"] = {
  C_channel_head(c) {
    const k = c.kit, s = new Skin(), [ri, ro] = c.arr("head.ball") as Vec2, inner = face(c, s, ri), outer = face(c, s, ro), at = middle(c), o = openings(c), [thick, end] = c.arr("head.neck") as Vec2, [boss, front] = c.arr("manway.boss") as Vec2, g = c.p("fits.gap");
    s.strip(inner.edge, outer.edge); inner.holes.forEach((L, i) => s.strip(L, outer.holes[i]!));
    const [pitch, r, deep] = c.arr("manway.stud") as number[], holes = { count: c.p("manway.studs"), pitch: pitch!, radius: r! + 2 * g, depth: deep!, sides: HOLE };
    const [r0, r1, wide, z0, z1] = c.arr("supports.lug") as number[], lugs = (c.arr("supports.round") as number[]).map((a) => k.rotate(k.translate(k.box(r1! - r0!, wide!, z1! - z0!, { bevel: c.p("fits.edge") }), [(r0! + r1!) / 2, 0, z0!]), [0, 0, 1], a));
    const shell = k.translate(round(s.solid(k), at, [ri, ro], g), [0, 0, -g]);
    return k.part("head_steel", shell, ...[o.into, o.out].map((x) => outOf(c, neck(c, x.bore, x.bore + thick, end, SIDES * 2), x.along)), ...[o.hot, o.cold].map((x) => outOf(c, neck(c, x.bore, boss, front, NECK, holes), x.along)), ...lugs);
  },
  C_divider_plate(c) {
    const k = c.kit, [t, gap] = c.arr("head.divider") as Vec2, [ri] = c.arr("head.ball") as Vec2, r = ri - gap, half = Array.from({ length: AROUND / 2 + 1 }, (_, i): Vec2 => { const a = Math.PI * (1 + i / AROUND * 2); return [r * Math.cos(a), Math.min(-gap, r * Math.sin(a))]; });
    // drawn lying, then stood up so that its face looks along X
    return k.part("nickel_plate", k.place(k.extrude(half, t), [-t / 2, 0, middle(c)[2]], [TAU / 4, 0, TAU / 4]));
  },
  /** Solid, but for an opening round each end of the leaking tube of the job, cut into its lower face so that the tube's end and its plug are seen. */
  C_tube_sheet(c) {
    const k = c.kit, s = new Skin(), R = walls(c).low.out, t = c.p("sheet.thick"), quarter = AROUND / 4, [wide, before, behind, high] = c.arr("leak.window") as [number, number, number, number], low = s.circle(R, -t, AROUND), top = s.circle(R, 0, AROUND);
    s.strip(low, top); s.fan(top, [0, 0, 0]);
    // the lower face in two halves, each round its opening
    leaking(c).forEach(([x, y]) => {
      const mine = Array.from({ length: 2 * quarter + 1 }, (_, i) => low[((x < 0 ? quarter : -quarter) + i + AROUND) % AROUND]!), y1 = y + c.p("tubes.across") / 2 + behind, [rim, roof] = [-t, -t + high].map((z) => s.loop([[x - wide, -before, z], [x + wide, -before, z], [x + wide, y1, z], [x - wide, y1, z]])) as [number[], number[]], mid = (y1 - before) / 2;
      s.zip(rim, mine, (p) => Math.atan2(p[1] - mid, p[0] - x)); s.strip(rim, roof); s.quad(roof[0]!, roof[1]!, roof[2]!, roof[3]!);
    });
    return k.part("sheet_steel", s.solid(k));
  },
  C_shell(c) {
    const k = c.kit, { low, high } = walls(c), [z1, z2] = c.arr("shell.cone") as Vec2, top = c.p("shell.split") - c.p("fits.gap") / 2, g = c.p("fits.gap"), line = (a: number, b: number): Vec2[] => [[a, g], [a, z1], [b, z2], [b, top]];
    const zh = c.p("handholes.height"), hands = c.arr("handholes.round") as number[], [rp, zp] = c.arr("handholes.pad") as Vec2, b = c.p("handholes.bore"), [bn, rn, Rn, pad, end] = c.arr("feed_nozzle.shape") as number[], zn = c.p("feed_nozzle.height"), e = c.p("fits.edge");
    const body = casing(AROUND, 1, line(low.in, high.in), line(low.out, high.out), [...hands.map((a) => window(a, 1, zh, c.p("handholes.slot"))), window(0, 2, zn, c.p("feed_nozzle.slot"))]);
    return k.part("shell_steel", body, ...hands.map((a) => outOfWall(k, [[b, foot(c, low.out, rp)], [rp, foot(c, low.out, rp)], [rp, zp - e], [rp - e, zp], [b, zp]], SIDES, a, zh)),
      outOfWall(k, [[bn!, foot(c, high.out, Rn!)], [Rn!, foot(c, high.out, Rn!)], [Rn!, pad! - e], [Rn! - e, pad!], [rn! + e, pad!], [rn!, pad! + e], [rn!, end!], [bn!, end!]], SIDES, 0, zn),
      ...hoops(c, low.out, [...(c.arr("dress.low_courses") as number[]).map((z): Vec2 => [low.out, z]), [high.out, z2]], c.arr("dress.low_rings") as number[]), tapPad(c, low.out, (c.arr("taps.round") as Vec2)[1], (c.arr("taps.heights") as Vec3)[2]));
  },
  C_steam_dome(c) {
    const k = c.kit, { high } = walls(c), z0 = c.p("shell.split") + c.p("fits.gap") / 2, z1 = c.p("shell.straight"), up = c.p("shell.crown"), top = c.p("shell.top"), bore = c.p("steam_nozzle.bore") / 2, n = 12, zm = c.p("upper_manways.height"), rounds = c.arr("upper_manways.round") as number[], [rp, zp] = c.arr("upper_manways.pad") as Vec2, b = c.p("upper_manways.bore"), e = c.p("fits.edge");
    // half an ellipse from the straight wall to the nozzle, then straight up
    const [tr, long, lip, rim] = c.arr("dress.trunnion") as [number, number, number, number], [padR, padT] = c.arr("dress.trunnion_pad") as Vec2, zt = c.p("dress.trunnion_up"), stub = trunnion(k, { r: tr, long, lip, rim, edge: e, sunk: c.p("fits.sunk"), seg: NECK / 2 });
    const lifts = (c.arr("dress.trunnion_turns") as number[]).flatMap((turn) => [wallPad(k, { wall: high.out, turn, z: zt, r0: tr - e, r1: padR, thick: padT, edge: padT / 3, sunk: c.p("fits.edge"), seg: NECK / 2 }), k.translate(k.rotate(k.translate(stub, [high.out, 0, 0]), [0, 0, 1], turn), [0, 0, zt])]);
    const line = (R: number, tall: number, r: number): Vec2[] => { const last = Math.acos(r / R); return [[R, z0], ...Array.from({ length: n + 1 }, (_, i): Vec2 => [R * Math.cos(last * i / n), z1 + tall * Math.sin(last * i / n)]), [r, top]]; };
    return k.part("dome_steel", casing(AROUND, 1, line(high.in, up, bore), line(high.out, up + high.out - high.in, c.p("steam_nozzle.neck")), rounds.map((a) => window(a, 2, zm, c.p("upper_manways.slot")))),
      ...rounds.map((a) => outOfWall(k, [[b, foot(c, high.out, rp)], [rp, foot(c, high.out, rp)], [rp, zp - e], [rp - e, zp], [b, zp]], SIDES, a, zm)),
      ...hoops(c, high.out, (c.arr("dress.high_courses") as number[]).map((z): Vec2 => [high.out, z]), c.arr("dress.high_rings") as number[]), ...lifts, ...(c.arr("taps.round") as number[]).map((turn) => tapPad(c, high.out, turn, (c.arr("taps.heights") as Vec3)[1])));
  },
  C_handhole_cover(c) { return c.kit.part("cover_steel", lid(c, "handholes", (c.arr("handholes.round") as number[])[0]!)); },
  C_handhole_covers(c) { return c.kit.part("cover_steel", ...(c.arr("handholes.round") as number[]).slice(1).map((a) => lid(c, "handholes", a))); },
  C_secondary_manway_covers(c) { return c.kit.part("cover_steel", ...(c.arr("upper_manways.round") as number[]).map((a) => lid(c, "upper_manways", a))); },
  C_hot_manway_studs: studs, C_cold_manway_studs: studs, C_hot_manway_cover: cover, C_cold_manway_cover: cover, C_hot_manway_insert: insert, C_cold_manway_insert: insert,
  C_supports(c) {
    const k = c.kit, floor = c.p("floor.height"), [r, R, pin] = c.arr("supports.column") as Vec3, [, , wide, under] = c.arr("supports.lug") as number[], [w, t] = c.arr("supports.foot") as Vec2, g = c.p("fits.gap"), low = floor + t + pin, high = under! - g - t - pin;
    const hinge = (z: number) => k.translate(k.rotate(k.translate(k.cylinder(pin, wide!, { segments: SMALL }), [0, 0, -wide! / 2]), [1, 0, 0], TAU / 4), [r, 0, z]), plate = (z: number, a: number) => k.translate(k.box(a, wide!, t), [r, 0, z]);
    const one = k.merge(k.translate(k.box(w, w, t), [r, 0, floor + g]), hinge(low + g), k.translate(k.cylinder(R, high - low, { segments: SMALL }), [r, 0, low]), hinge(high), plate(under! - g - t, 3 * pin));
    const [off, flats, up] = c.arr("supports.bolt") as Vec3, held = k.merge(...[1, -1].flatMap((x) => [1, -1].map((y) => k.translate(k.merge(hex(k, flats, up * 2 / 3), k.cylinder(flats / 3, up, { segments: SMALL / 3 })), [r + x * off, y * off, floor + g + t])))), all = (m: Mesh) => (c.arr("supports.round") as number[]).map((a) => k.rotate(m, [0, 0, 1], a));
    return [k.part("support_paint", ...all(one)), k.part("stud_steel", ...all(held))];
  },
  C_level_taps(c) {
    const k = c.kit, { low, high } = walls(c), [near, far] = c.arr("taps.round") as Vec2, [bottom, top, wide] = c.arr("taps.heights") as Vec3, [ro, ri] = c.arr("taps.pipe") as Vec2, [in0, in1] = c.arr("taps.out") as Vec2, [z0, z1] = c.arr("taps.boxes") as Vec2, [w, d, h] = c.arr("taps.box") as Vec3, [c0, c1] = c.arr("shell.cone") as Vec2;
    const run = (from: number, z: number, out: number, end: number) => pipe(k, bends([[from + c.p("fits.sunk") / 2, 0, z], [out, 0, z], [out, 0, end]], 4 * ro), ro, ri, ROD * 2), box = (z: number) => k.translate(k.box(w, d, h, { bevel: c.p("fits.edge") }), [(in0 + in1) / 2, 0, z - h]);
    const cone = low.out + (high.out - low.out) * (bottom - c0) / (c1 - c0), pair = (turn: number, z: number, at: number, end: number) => ({ pipes: [run(high.out, top, in1, end), run(at, z, in0, end)].map((m) => k.rotate(m, [0, 0, 1], turn)), box: k.rotate(box(end), [0, 0, 1], turn) });
    const narrow = pair(near, bottom, cone, z0), all = pair(far, wide, low.out, z1);
    // a shut-off valve at each tap
    const [rv, lv, hv, wv] = c.arr("taps.valve") as [number, number, number, number], v = rootValve(k, { pipe: ro - c.p("fits.gap"), r: rv, long: lv, high: hv, wheel: wv }), from = c.p("fits.sunk"), at = [[near, high.out, top], [near, cone, bottom], [far, high.out, top], [far, low.out, wide]] as const, put = (m: Mesh) => at.map(([turn, wall, z]) => k.rotate(k.translate(m, [wall + from, 0, z]), [0, 0, 1], turn));
    return [k.part("tap_steel", ...narrow.pipes, ...all.pipes, ...put(v.body)), k.part("instrument", narrow.box, all.box, ...put(v.small))];
  },
};
