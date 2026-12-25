// The round tower from floor to floor, each storey in two halves: the back one with what the cut shows, the front one that is taken off. Sizes are in params/.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, railing, roundIn, type Paint } from "../../../generator/building.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, arc, dome, shell, shown, SKIN, turned } from "../../../generator/round.ts";

type Half = 1 | -1;                                                                      // 1: the back half, where y grows; -1: the front half
const SEG = 48, DEEP = 14;                                                               // steps round half the tower, and up a dome
const floors = (c: Ctx) => c.arr("level.floors") as Vec3;
/** Heights between which a storey's walls stand. */
const between = (c: Ctx, n: number): Vec2 => { const [, two, three] = floors(c), open = c.p("level.open"), spring = c.p("level.spring"); return ([[c.arr("shield.base")[0]!, two], [two, three], [three, open], [open, spring]] as Vec2[])[n - 1]!; };
/** Half a turn of a section, and on the back half what the cut shows of it. */
function half(c: Ctx, h: Half, section: Vec2[], material: string, cut = "opened"): Part[] {
  const k = c.kit, from = h > 0 ? 0 : Math.PI, body = k.part(material, turned(k, section, from, from + Math.PI, SEG));
  return h > 0 ? [body, k.part(cut, shown(k, section, 1), shown(k, section, -1))] : [body];
}
const wall = (outer: number, thick: number, low: number, high: number): Vec2[] => shell([[outer, low], [outer, high]], thick);
/** The lower head of the steel vessel, its outside, from the lowest point up to a height. */
function lowerHead(c: Ctx, to: number): Vec2[] { const r = c.p("steel.radius"), [rim, high] = c.arr("steel.heads") as Vec3; return Array.from({ length: DEEP + 1 }, (_, i): Vec2 => { const z = to - (to - (rim - high)) * Math.cos(i / DEEP * Math.PI / 2); return [Math.max(dome(r, high, rim - z), 0.03), z]; }); }
/** Shield wall, sheet for the air and steel wall between two heights. */
function walls(c: Ctx, h: Half, [z0, z1]: Vec2): Part[] {
  const [air, sheet] = c.arr("air.baffle") as Vec2, turn = Math.max(z0, c.p("air.turn"));
  return [...half(c, h, wall(c.p("shield.radius"), c.p("shield.thick"), z0, z1), "concrete_pale"), ...half(c, h, wall(c.p("steel.radius"), c.p("steel.thick"), z0, z1), "steel_cream", "steel_line"), ...(z1 > turn ? half(c, h, wall(air, sheet, turn, z1), "air_metal", "steel_line") : [])];
}

/** The concrete round the machines, over its whole height: rooms of the steam generators, cavity over the reactor vessel, room of the pressurizer, ends of the water tank. */
function concrete(c: Ctx): Paint[] {
  const low = floors(c)[0], two = floors(c)[1], deck = floors(c)[2], [a, b, w] = c.arr("room.outer") as Vec3, [ia, ib, iw] = c.arr("room.inner") as Vec3, top = c.p("room.top"), [cx, cy] = c.arr("cavity.inner") as Vec2, [ox, oy] = c.arr("cavity.wall") as Vec2, under = c.arr("cavity.vessel")[1]!;
  const [px, py0, py1] = c.arr("pressurizer.outer") as Vec3, [qx, qy0, qy1] = c.arr("pressurizer.inner") as Vec3, [pu, pf] = c.arr("pressurizer.floor") as Vec2, end = c.p("pool.end"), rim = c.arr("pool.wall")[0]!, y = Math.sqrt(rim ** 2 - ox ** 2), foot = c.p("pool.floor") - c.arr("level.thick")[2]!;
  return [["concrete", -ox, -oy, low, ox, oy, deck], [null, -cx, -cy, low, cx, cy, under], [null, -cx, -cy, two, cx, cy, deck], [null, -cx, -cx, under, cx, cx, two],
    ["concrete", px, py0, low, -ox, py1, top], [null, qx, qy0, low, -ox, qy1, pu], [null, qx, qy0, pf, -ox, qy1, top],
    ["concrete", -ox, oy, foot, end, y, deck], ["concrete", -ox, -y, foot, end, -oy, deck],
    ...([[a, b, ia, ib], [-b, -a, -ib, -ia]] as const).flatMap(([x0, x1, i0, i1]): Paint[] => [["concrete", x0, -w, low, x1, w, top], [null, i0, -iw, low, i1, iw, top]])];
}
function inner(c: Ctx, h: Half, [z0, z1]: Vec2): Part[] {
  const paint = concrete(c).flatMap(([m, x0, y0, a, x1, y1, b]): Paint[] => Math.min(b, z1) > Math.max(a, z0) ? [[m, x0, y0, Math.max(a, z0), x1, y1, Math.min(b, z1)]] : []);
  return blocks(paint, { cut: { axis: 1, at: 0, keep: h }, inside: { concrete: "opened" }, tops: [c.p("level.open")] });
}
/** The concrete right round the reactor vessel. */
function round(c: Ctx, h: Half, z0: number, z1: number): Part[] { const { wall: m, opened } = roundIn(0, 0, c.arr("cavity.inner")[0]!, c.arr("cavity.vessel")[0]!, z0, z1, { cut: { axis: 1, at: 0, keep: h } }); return [c.kit.part("concrete", m), ...(h > 0 ? [c.kit.part("opened", opened)] : [])]; }

/** An outline drawn for the back half, as the half that is asked for. */
const on = (h: Half, o: Vec2[]) => h > 0 ? o : across(o);
const angle = (r: number, x: number) => Math.acos(x / r);
/** Round the west steam generator: the ground of the water tank, up to a radius. */
function pool(c: Ctx, h: Half, r: number): Vec2[] {
  const [a, b, w] = c.arr("room.outer") as Vec3, ox = c.arr("cavity.wall")[0]!, [px, y0, y1] = c.arr("pressurizer.outer") as Vec3;
  void a; return on(h, [[-b, 0], [-b, w], [-ox, w], ...(h > 0 ? [[-ox, y0], [px, y0], [px, y1], [-ox, y1]] as Vec2[] : []), ...arc(r, angle(r, -ox), Math.PI, 24)]);
}
/** The maintenance floor, on the east side; the water tank takes the west. */
function maintenance(c: Ctx, h: Half): Vec2[] { const r = c.p("level.radius"), [, b, w] = c.arr("room.outer") as Vec3, [ox, oy] = c.arr("cavity.wall") as Vec2; return on(h, [[b, 0], ...arc(r, 0, angle(r, c.p("pool.end")), 32), [c.p("pool.end"), oy], [ox, oy], [ox, w], [b, w]]); }
function deck(c: Ctx, h: Half): Vec2[] {
  const r = c.p("level.radius"), [, b, w] = c.arr("room.outer") as Vec3, [ox, oy] = c.arr("cavity.wall") as Vec2, [px, y0, y1] = c.arr("pressurizer.outer") as Vec3;
  return on(h, [[b, 0], ...arc(r, 0, Math.PI, SEG), [-b, 0], [-b, w], [-ox, w], ...(h > 0 ? [[-ox, y0], [px, y0], [px, y1], [-ox, y1]] as Vec2[] : []), [-ox, oy], [ox, oy], [ox, w], [b, w]]);
}
/** A floor, and on the back half its edge in the cut between these places. */
function slab(c: Ctx, h: Half, o: Vec2[], top: number, thick: number, spans: Vec2[]): Part[] {
  const k = c.kit; return [k.part("floor_pale", k.translate(k.extrude(o, thick), [0, 0, top - thick])), ...(h > 0 ? [k.part("opened", ...spans.map(([x0, x1]) => k.translate(k.box(x1 - x0, SKIN, thick), [(x0 + x1) / 2, -SKIN / 2, top - thick])))] : [])];
}
const fence = (c: Ctx, points: Vec3[]): Mesh[] => { const [height, every, post] = c.arr("railing.size") as Vec3; return railing(points, { height, every, post }); };
/** A barrel through both walls with its lid, pointing outwards. */
function barrel(c: Ctx, degrees: number, z: number, r: number): Mesh { const k = c.kit, [r0, r1] = c.arr("hatch.reach") as Vec2; return k.rotate(k.translate(k.rotate(k.cylinder(r, r1 - r0, { segments: 32, bevel: 0.08 }), [0, 1, 0], Math.PI / 2), [r0, 0, z]), [0, 0, 1], degrees * Math.PI / 180); }
function hatch(c: Ctx, name: "upper" | "lower"): Part { const [at, z] = c.arr("hatch." + name) as Vec2, [r, lock, apart] = c.arr("hatch.size") as Vec3, side = name === "upper" ? -1 : 1; return c.kit.part("steel_cream", barrel(c, at, z, r), barrel(c, at + side * apart, z - r + lock, lock)); }

const first = (h: Half) => (c: Ctx): Part[] => {
  const [, two] = floors(c), low = floors(c)[0], [under] = c.arr("shield.base") as Vec2, R = c.p("shield.radius"), inside = R - c.p("shield.thick"), [rim, high] = c.arr("steel.heads") as Vec3, r = c.p("steel.radius"), t = c.p("steel.thick"), pit = c.p("level.pit"), hole = c.arr("cavity.vessel")[0]!;
  const head = lowerHead(c, rim), out = 0.02, cradle: Vec2[] = [[0.03, under], [R, under], [R, two], [inside, two], [inside, rim], ...head.map(([x, z]): Vec2 => [x + (x > 0.1 ? out : 0), z - out]).reverse()];
  const within = head.map(([x, z]): Vec2 => [Math.max(x - t, 0.03), z + t]).filter(([, z]) => z < low), edge = dome(r - t, high - t, rim - low);
  return [...half(c, h, cradle, "concrete_pale"), ...half(c, h, shell([...head, [r, two]], t), "steel_cream", "steel_line"), ...half(c, h, [[0.03, pit], ...within, [edge, low], [hole, low], [hole, pit]], "concrete"),
    ...inner(c, h, [low, two]), ...round(c, h, low, two)];
};
const second = (h: Half) => (c: Ctx): Part[] => {
  const k = c.kit, two = floors(c)[1], three = floors(c)[2], [, mt, pt] = c.arr("level.thick") as Vec3, b = c.arr("room.outer")[1]!, r = c.p("level.radius"), [w0, w1] = c.arr("pool.wall") as Vec2, floor = c.p("pool.floor"), ox = c.arr("cavity.wall")[0]!, R = c.p("shield.radius") - c.p("shield.thick"), [a0, a1] = c.arr("air.floor") as Vec2;
  const from = angle(w0, -ox), section: Vec2[] = [[w0, floor - pt], [w1, floor - pt], [w1, three - c.arr("level.thick")[0]!], [w0, three - c.arr("level.thick")[0]!]];
  return [...walls(c, h, [two, three]), ...inner(c, h, [two, three]), ...half(c, h, shell([[R, a0], [R, a1]], R - c.p("steel.radius")), "concrete"), ...slab(c, h, maintenance(c, h), two, mt, [[b, r]]), ...slab(c, h, pool(c, h, w0), floor, pt, [[-w0, -b]]),
    k.part("concrete", turned(k, section, h > 0 ? from : Math.PI, h > 0 ? Math.PI : 2 * Math.PI - from, 24)), ...(h > 0 ? [k.part("opened", shown(k, section, -1)), hatch(c, "lower")] : []),
    k.part("water", k.translate(k.extrude(pool(c, h, w0 - 0.02), c.p("pool.water") - floor - 0.02), [0, 0, floor + 0.02]))];
};
const third = (h: Half) => (c: Ctx): Part[] => {
  const three = floors(c)[2], r = c.p("level.radius"), [, b, w] = c.arr("room.outer") as Vec3, [ox, oy] = c.arr("cavity.wall") as Vec2, back = 0.3, line: Vec3[] = ([[ox - back, w + back], [ox - back, oy - back], [back - ox, oy - back], [back - ox, w + back]] as Vec2[]).map(([x, y]) => [x, h * y, three]);
  return [...walls(c, h, [three, c.p("level.open")]), ...inner(c, h, [three, c.p("level.open")]), ...slab(c, h, deck(c, h), three, c.arr("level.thick")[0]!, [[b, r], [-r, -b]]), c.kit.part("rail_yellow", ...fence(c, line)), ...(h > 0 ? [hatch(c, "upper")] : [])];
};
const fourth = (h: Half) => (c: Ctx): Part[] => { const z = between(c, 4), [r0, r1, high] = c.arr("crane.ring") as Vec3, rail = c.p("crane.rail"); return [...walls(c, h, z), ...inner(c, h, z), ...half(c, h, wall(r1, r1 - r0, rail - high, rail), "machine_dark", "steel_line")]; };

/** What closes the tower: dome of the steel vessel, the sheet over it, the wall with the air inlets, the cone and the ring of water round the chimney. */
const roof = (h: Half) => (c: Ctx): Part[] => {
  const k = c.kit, spring = c.p("level.spring"), R = c.p("shield.radius"), t = c.p("shield.thick"), top = c.p("shield.top"), [r0, r1, r2, r3] = c.arr("crown.ring") as [number, number, number, number], [f0, f1, lid] = c.arr("crown.tank") as Vec3, high = c.p("crown.top"), [cr, cz] = c.arr("crown.cone") as Vec2;
  const over = (r: number, up: number, to: number): Vec2[] => Array.from({ length: DEEP + 1 }, (_, i): Vec2 => { const a = i / DEEP * Math.acos(to / r); return [Math.max(r * Math.cos(a), 0.03), spring + up * Math.sin(a)]; });
  const [air, sheet] = c.arr("air.baffle") as Vec2, r = c.p("steel.radius"), up = c.arr("steel.heads")[2]!, shaft: Vec2[] = [[R - t, spring], [R, spring], [R, top], [r3, f0 + 0.4], [r3, lid], [r2, lid], [r2, f1], [r1, f1], [r1, high], [r0, high], [r0, f0], [cr, f0], [R - t, cz]];
  const [i0, i1, pr] = c.arr("air.inlets") as Vec3, [rows, round_] = c.arr("air.rows") as Vec2, step = 2 * Math.PI / round_, holes = Array.from({ length: rows }, (_, row) => Array.from({ length: round_ }, (_, i) => ({ a: (i + (row % 2 ? 0.75 : 0.25)) * step, z: i0 + (i1 - i0) * row / (rows - 1) }))).flat().filter(({ a }) => (Math.sin(a) > 0) === (h > 0));
  const pipe = k.translate(k.rotate(k.cylinder(pr, 0.12, { segments: 10 }), [0, 1, 0], Math.PI / 2), [R - 0.06, 0, 0]);
  return [...half(c, h, shell(over(r, up, 0.03), c.p("steel.thick")), "steel_cream", "steel_line"), ...half(c, h, shell([...over(air, up + air - r, r0 - 0.2), [r0 - 0.2, f0]], sheet), "air_metal", "steel_line"), ...half(c, h, shaft, "concrete_pale"),
    ...half(c, h, [[r1, lid], [r3, lid], [r1, high]], "concrete_pale"), ...half(c, h, [[r1, f1], [r2, f1], [r2, c.p("crown.water")], [r1, c.p("crown.water")]], "water", "water"),
    k.part("pipe_dark", ...holes.map(({ a, z }) => k.rotate(k.translate(pipe, [0, 0, z]), [0, 0, 1], a)))];
};

/** One centimetre stays free on either side of the cut: a cut through the middle then meets no wall, and shows the colours of the half behind it. */
const apart = (draw: (h: Half) => (c: Ctx) => Part[], h: Half) => (c: Ctx): Part[] => c.kit.mapParts(draw(h)(c), (m) => c.kit.translate(m, [0, h * 0.01, 0]));
export const components: GroupModule["components"] = {
  C_storey_1: apart(first, 1), C_storey_1_front: apart(first, -1), C_storey_2: apart(second, 1), C_storey_2_front: apart(second, -1), C_storey_3: apart(third, 1), C_storey_3_front: apart(third, -1),
  C_storey_4: apart(fourth, 1), C_storey_4_front: apart(fourth, -1), C_roof: apart(roof, 1), C_roof_front: apart(roof, -1),
};
