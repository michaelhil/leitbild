// The building from floor to floor: what stands between each floor and the next, the long front wall of each storey apart, and the roof. Sizes are in params/.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { bars, block, deck, fins, lengthOf, onEdge, panes, posts, railing, rectangle, spread, stairs, walls, type Opening } from "../../../generator/hall.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

type Four = [number, number, number, number]; type Rect = [Vec2, Vec2];
const FRONT = 0, SOUTH = 1, BACK = 2, FAR = 3;                                            // the walls: the long front, the end at the first part, the long back, the far end
const rect = (c: Ctx, name: string): Rect => { const [a, b, y0, y1] = c.arr(name) as Four; return [[a, b], [y0, y1]]; };
const floors = (c: Ctx) => c.arr("hall.floors") as number[], hall = (c: Ctx) => { const h = c.p("hall.half"); return rectangle(c.arr("hall.ends") as Vec2, [-h, h]); };
/** From this floor to the next one, or to the edge of the roof. */
const heights = (c: Ctx, n: number): Vec2 => [floors(c)[n - 1]!, floors(c)[n] ?? c.arr("front.fin_heights")[1]!];
const first = (c: Ctx) => rectangle([c.arr("hall.ends")[1]!, c.p("first.end")], c.arr("first.sides") as Vec2);

/** Doors, windows and air inlets, for the whole height; a storey takes what falls to it. */
function openings(c: Ctx): { band: Opening[]; doors: Opening[]; stair: Opening[]; louvres: Opening[] } {
  const [low, high] = c.arr("front.band") as Vec2, e = c.p("front.band_ends"), [x0, x1] = c.arr("hall.ends") as Vec2, [at, wide, up] = c.arr("front.lorry") as Vec3, [pw, ph] = c.arr("front.person_door") as Vec2;
  const band = [[FRONT, x1 - x0], [SOUTH, 2 * c.p("hall.half")]].map(([edge, long]) => ({ edge: edge!, at: long! / 2, wide: long! - 2 * e, low, high }));
  const [sat, sw, s0, s1] = c.arr("outside.stair_window") as Four, [lw, l0, l1] = c.arr("outside.louvre") as Vec3;
  return { band, stair: [{ edge: FRONT, at: sat, wide: sw, low: s0, high: s1 }], louvres: (c.arr("outside.louvres_at") as number[]).map((u) => ({ edge: FRONT, at: u, wide: lw, low: l0, high: l1 })), doors: [{ edge: FRONT, at, wide, low: 0, high: up }, ...(c.arr("front.person_at") as number[]).map((u) => ({ edge: FRONT, at: u, wide: pw, low: 0, high: ph }))] };
}
const cutTo = (list: Opening[], edges: number[], [z0, z1]: Vec2) => list.filter((h) => edges.includes(h.edge) && h.high > z0 && h.low < z1).map((h) => ({ ...h, low: Math.max(h.low, z0), high: Math.min(h.high, z1) }));

/** The outer walls of a storey on some sides of the hall, with their fins, joints, windows and doors. */
function shell(c: Ctx, n: number, edges: number[]): Part[] {
  const k = c.kit, o = hall(c), [z0, z1] = heights(c, n), t = c.arr("hall.thick")[0]!, above = z0 >= floors(c)[4]!, { band, doors, stair, louvres } = openings(c), all = cutTo([...band, ...doors, ...stair, ...louvres], edges, [z0, z1]), step = c.p("hall.module"), out: Part[] = [];
  out.push(k.part(above ? "hall_panel" : "base_panel", walls(k, o, t, z0, z1, { edges, openings: all })));
  const windows = cutTo([...band, ...stair], edges, [z0, z1]), leaves = cutTo(doors, edges, [z0, z1]), [back, thick] = c.arr("front.glass") as Vec2, [bw, from, to] = c.arr("front.bar") as Vec3, [db, dt] = c.arr("front.leaf") as Vec2;
  if (windows.length) out.push(k.part("glazing", panes(k, o, windows, { back, thick })), k.part("fin_metal", ...windows.map((w) => bars(k, o, [w], Math.round(w.wide / step) - 1, { wide: bw, from, to }))));
  if (leaves.length) out.push(k.part("joint_dark", panes(k, o, leaves, { back: db, thick: dt })));
  if (above) { const [wide, deep] = c.arr("front.fin") as Vec2, [f0, f1] = c.arr("front.fin_heights") as Vec2, [a, b] = [Math.max(z0, f0), Math.min(z1, f1)]; if (b > a) out.push(k.part("fin_metal", fins(k, o, edges, step, { wide, deep }, [a, b]))); }
  else {
    const [wide, deep] = c.arr("front.joint") as Vec2, [ph, po] = c.arr("front.plinth") as Vec2, low = Math.max(z0, z0 === 0 ? ph : z0), sides = edges.filter((e) => e !== SOUTH), [l0, l1, lh] = c.arr("front.loose") as Vec3, [lw, lo] = c.arr("front.loose_panel") as Vec2;
    const loose = edges.includes(FRONT) && lh > z0 ? spread(FRONT, Math.round((l1 - l0) / step), [l0, l1], lw, [low, Math.min(z1, lh)]) : [];
    out.push(k.part("joint_dark", fins(k, o, sides, step, { wide, deep }, [low, z1], [...doors, ...stair, ...louvres])));
    if (loose.length) out.push(k.part("loose_panel", panes(k, o, loose, { back: -lo, thick: lo })));
    if (z0 === 0) out.push(k.part("concrete", k.merge(sides.map((e) => foot(c, o, e, doors, ph, po)))));
  }
  return out;
}
/** What stands on the front of a storey: the frame of the lorry door and its gaps, the slats of the air inlets, the rain pipes, and with the pipe floor the bridge. */
function outside(c: Ctx, n: number): Part[] {
  const k = c.kit, o = hall(c), [z0, z1] = heights(c, n), { doors, louvres } = openings(c), on = (m: Mesh) => onEdge(k, o, FRONT, m), out: Part[] = [];
  const [wide, deep] = c.arr("outside.lorry_frame") as Vec2, [leaves, gap] = c.arr("outside.lorry_leaves") as Vec2, lorry = doors[0]!, a = lorry.at - lorry.wide / 2, b = lorry.at + lorry.wide / 2, top = Math.min(z1, lorry.high), back = c.arr("front.leaf")[0]!;
  if (top > z0) {
    const seams = Array.from({ length: leaves - 1 }, (_, i) => lorry.high * (i + 1) / leaves).filter((z) => z > z0 && z < z1);
    out.push(k.part("fin_metal", on(block(k, [a - wide, -deep, z0], [a, 0, top])), on(block(k, [b, -deep, z0], [b + wide, 0, top])), ...(top === lorry.high ? [on(block(k, [a - wide, -deep, top], [b + wide, 0, top + wide]))] : [])),
      k.part("frame_steel", ...seams.map((z) => on(block(k, [a, back - gap, z - gap / 2], [b, back, z + gap / 2])))));
  }
  const inlets = cutTo(louvres, [FRONT], [z0, z1]), [step, thin, far] = c.arr("outside.slat") as Vec3;
  if (inlets.length) out.push(k.part("joint_dark", panes(k, o, inlets, { back: far + thin, thick: thin })), k.part("fin_metal", ...inlets.flatMap((h) => Array.from({ length: Math.floor((h.high - h.low) / step) }, (_, i) => on(block(k, [h.at - h.wide / 2, 0, h.low + (i + 0.5) * step], [h.at + h.wide / 2, far, h.low + (i + 0.5) * step + thin]))))));
  const [r, stand] = c.arr("outside.rain") as Vec2, [low, high] = [Math.max(z0, 0), Math.min(z1, c.arr("front.fin_heights")[1]!)];
  out.push(k.part("fin_metal", ...(c.arr("outside.rain_at") as number[]).map((u) => on(k.tubePath([[u, -stand, low], [u, -stand, high]], r, { segments: 10 })))));
  return n === 3 ? [...out, ...bridge(c, on)] : out;
}
/** The pipe bridge: two lattice sides on two trestles, three pipes on its floor. It comes off with the front of the pipe floor. */
function bridge(c: Ctx, on: (m: Mesh) => Mesh): Part[] {
  const k = c.kit, at = c.p("bridge.at"), [wide, long, low, high] = c.arr("bridge.size") as Four, [thick, thin] = c.arr("bridge.steel") as Vec2, n = c.p("bridge.fields"), radii = c.arr("bridge.pipes") as number[], sides = [at - wide / 2, at + wide / 2];
  const bar = (a: Vec3, b: Vec3, size: number) => on(k.tubePath([a, b], size / 2, { segments: 6 })), y = (i: number) => -long * i / n, z = [low + thick / 2, low + high - thick / 2] as Vec2;
  const lattice = sides.flatMap((u) => [...z.map((h) => bar([u, 0, h], [u, -long, h], thick)), ...Array.from({ length: n }, (_, i) => [bar([u, y(i + 1), z[0]], [u, y(i + 1), z[1]], thin), i % 2 ? bar([u, y(i), z[1]], [u, y(i + 1), z[0]], thin) : bar([u, y(i), z[0]], [u, y(i + 1), z[1]], thin)]).flat()]);
  const across = Array.from({ length: n }, (_, i) => z.map((h) => bar([sides[0]!, y(i + 1), h], [sides[1]!, y(i + 1), h], thin))).flat();
  const legs = (c.arr("bridge.trestles") as number[]).flatMap((v) => [...sides.map((u) => bar([u, -v, 0], [u, -v, low + thick / 2], thick)), bar([sides[0]!, -v, low / 2], [sides[1]!, -v, low / 2], thin), bar([sides[0]!, -v, low / 2], [sides[1]!, -v, low], thin)]);
  let u = sides[0]! + thick; const pipes = radii.map((r) => { u += r + 0.12; const m = on(k.tubePath([[u, 0, low + thick + r], [u, -long, low + thick + r]], r, { segments: 14 })); u += r; return m; });
  return [k.part("frame_steel", ...lattice, ...across, ...legs), k.part("fin_metal", ...pipes)];
}
/** The concrete foot of one side, open where a door is. */
function foot(c: Ctx, o: Vec2[], edge: number, doors: Opening[], high: number, out: number): Mesh {
  const k = c.kit, long = lengthOf(o, edge), gaps = doors.filter((d) => d.edge === edge).sort((a, b) => a.at - b.at), runs: Opening[] = []; let u = 0;
  for (const g of [...gaps, { at: long + 1, wide: 2 }]) { const end = Math.min(g.at - g.wide / 2, long); runs.push({ edge, at: (u + end) / 2, wide: end - u, low: 0, high }); u = g.at + g.wide / 2; }
  return panes(k, o, runs, { back: -out, thick: out });
}
/** The walls of the lower first part between two heights; it leans on the hall. */
function firstWalls(c: Ctx, [z0, z1]: Vec2, front: boolean): Part[] {
  const top = Math.min(z1, c.p("first.top") - c.arr("hall.thick")[1]!); if (top <= z0) return [];
  const k = c.kit, [ph, po] = c.arr("front.plinth") as Vec2, o = first(c), t = c.arr("hall.thick")[0]!, edges = front ? [FRONT] : [SOUTH, BACK];
  const [wide, deep] = c.arr("front.joint") as Vec2, out = [k.part("base_panel", walls(k, o, t, z0, top, { edges, through: [BACK] })), k.part("joint_dark", fins(k, o, edges, c.p("hall.module"), { wide, deep }, [z0 === 0 ? ph : z0, top]))];
  if (z0 === 0) out.push(k.part("concrete", panes(k, o, edges.map((edge) => ({ edge, at: lengthOf(o, edge) / 2, wide: lengthOf(o, edge), low: 0, high: ph })), { back: -po, thick: po })));
  return out;
}

const well = (c: Ctx) => rect(c, "open.stairs"), shaft = (c: Ctx) => rect(c, "open.shaft"), condensers = (c: Ctx) => rect(c, "open.condensers");
const necks = (c: Ctx): Rect[] => { const [long, wide] = c.arr("open.neck") as Vec2; return (c.arr("open.necks_at") as number[]).map((x) => [[x - long / 2, x + long / 2], [-wide / 2, wide / 2]]); };
/** The hall's floor within its walls. */
function slab(c: Ctx, z: number, thick: number, holes: Rect[]): Mesh { const [x0, x1] = c.arr("hall.ends") as Vec2, h = c.p("hall.half"), t = c.arr("hall.thick")[0]!; return deck(c.kit, [x0 + t, x1 - t], [t - h, h - t], z, thick, holes); }
/** A railing round an opening, a little back from its edge; `open` leaves out the side at the lower x. */
function guard(c: Ctx, [[x0, x1], [y0, y1]]: Rect, z: number, open = false): Mesh {
  const [high, step, thick] = c.arr("railing.size") as Vec3, b = c.p("railing.back"), p = (x: number, y: number): Vec3 => [x, y, z], ring = [p(x0 - b, y0 - b), p(x1 + b, y0 - b), p(x1 + b, y1 + b), p(x0 - b, y1 + b)];
  return railing(c.kit, open ? ring : [...ring, ring[0]!], { high, step, thick });
}
/** The columns between two heights: at the walls, under the crane rails, and under the table of the turbine. */
function columns(c: Ctx, [z0, z1]: Vec2): Part[] {
  const k = c.kit, at = c.arr("columns.lines") as number[], [oy, ow, od] = c.arr("columns.outer") as Vec3, [cy, cw, cd] = c.arr("columns.crane") as Vec3, [ty, tw, td] = c.arr("columns.table") as Vec3, both = (xs: number[], y: number) => xs.flatMap((x): Vec2[] => [[x, -y], [x, y]]);
  const under = c.p("rail.top") - c.arr("rail.girder")[0]!, table = floors(c)[4]! - c.p("table.deep"), carry = c.arr("table.lines") as number[], [px] = rect(c, "open.pit"), pit = floors(c)[0]!, out: Part[] = [];
  if (z0 >= 0) out.push(k.part("frame_steel", posts(k, both(at, oy), [ow, od], [z0, Math.min(z1, c.p("columns.outer_top"))]), posts(k, both(at, cy), [cw, cd], [z0, Math.min(z1, under)])));
  const low = (x: number) => x > px[0] && x < px[1], feet = z0 < 0 ? carry.filter(low) : z0 === 0 ? carry : z0 < table ? carry : [];
  if (feet.length) out.push(k.part("table_concrete", posts(k, both(feet, ty), [tw, td], [z0 < 0 ? pit : z0, Math.min(z1, table)])));
  return out;
}
/** Stairs up from a storey's floor to the next. */
function climb(c: Ctx, n: number): Part[] {
  const flights = c.arr("stairs.flights")[n - 2]; if (!flights) return [];
  const k = c.kit, [[x0, x1], [y0, y1]] = well(c), [wide, thick] = c.arr("stairs.tread") as Vec2;
  return [k.part("frame_steel", stairs(k, [x0, (y0 + y1) / 2 - wide], { long: x1 - x0, wide, landing: c.p("stairs.landing"), thick, riser: c.p("stairs.riser") }, heights(c, n), flights))];
}
/** A floor of the first part. */
const firstDeck = (c: Ctx, z: number) => { const t = c.arr("hall.thick")[0]!, [y0, y1] = c.arr("first.sides") as Vec2; return deck(c.kit, [c.arr("hall.ends")[1]!, c.p("first.end") - t], [y0 + t, y1 - t], z, c.arr("hall.thick")[2]!); };

const storey = (n: number) => (c: Ctx): Part[] => [...shell(c, n, [SOUTH, BACK, FAR]), ...columns(c, heights(c, n)), ...climb(c, n)];
const front = (n: number) => (c: Ctx): Part[] => [...shell(c, n, [FRONT]), ...outside(c, n), ...(n < 5 ? firstWalls(c, heights(c, n), true) : [])];

export const components: GroupModule["components"] = {
  /** Walls and floor of the pit, and the columns of the table that stand in it. */
  C_storey_1(c) {
    const k = c.kit, [[x0, x1], [y0, y1]] = rect(c, "open.pit"), t = c.p("open.pit_wall"), low = floors(c)[0]!, thick = c.arr("hall.thick")[3]!;
    return [k.part("concrete", walls(k, rectangle([x0 - t, x1 + t], [y0 - t, y1 + t]), t, low, -thick), block(k, [x0 - t, y0 - t, low - t], [x1 + t, y1 + t, low])), ...columns(c, [low, 0])];
  },
  C_storey_2(c) {
    const k = c.kit, pit = rect(c, "open.pit"), thick = c.arr("hall.thick")[3]!, h = c.p("hall.half"), [x0, x1] = c.arr("hall.ends") as Vec2, [y0, y1] = c.arr("first.sides") as Vec2;
    return [...storey(2)(c), ...firstWalls(c, heights(c, 2), false), k.part("concrete", deck(k, [x0, x1], [-h, h], 0, thick, [pit]), deck(k, [x1, c.p("first.end")], [y0, y1], 0, thick)), k.part("rail_yellow", guard(c, pit, 0))];
  },
  C_storey_3(c) {
    const k = c.kit, z = floors(c)[2]!, thick = c.arr("hall.thick")[2]!, holes = [condensers(c), shaft(c), well(c)];
    return [...storey(3)(c), ...firstWalls(c, heights(c, 3), false), k.part("deck_green", slab(c, z, thick, holes), firstDeck(c, c.arr("first.floors")[0]!)), k.part("rail_yellow", guard(c, holes[0]!, z), guard(c, holes[1]!, z), guard(c, holes[2]!, z, true))];
  },
  C_storey_4(c) {
    const k = c.kit, z = floors(c)[3]!, thick = c.arr("hall.thick")[2]!, holes = [condensers(c), shaft(c), well(c)];
    return [...storey(4)(c), ...firstWalls(c, heights(c, 4), false), k.part("deck_green", slab(c, z, thick, holes), firstDeck(c, c.arr("first.floors")[1]!)), k.part("rail_yellow", guard(c, holes[0]!, z), guard(c, holes[1]!, z), guard(c, holes[2]!, z, true))];
  },
  /** The machine floor with the table under the turbine set; the roof of the first part comes off with it. */
  C_storey_5(c) {
    const k = c.kit, z = floors(c)[4]!, thick = c.arr("hall.thick")[2]!, ends = c.arr("table.ends") as Vec2, half = c.p("table.half"), holes = [shaft(c), well(c)], [y0, y1] = c.arr("first.sides") as Vec2;
    return [...storey(5)(c), k.part("deck_green", slab(c, z, thick, [...holes, [ends, [-half, half]]])), k.part("table_concrete", deck(k, ends, [-half, half], z, c.p("table.deep"), necks(c))),
      k.part("rail_yellow", guard(c, holes[0]!, z), guard(c, holes[1]!, z, true)), k.part("base_panel", deck(k, [c.arr("hall.ends")[1]!, c.p("first.end")], [y0, y1], c.p("first.top"), c.arr("hall.thick")[1]!))];
  },
  C_storey_6(c) {
    const k = c.kit, z = floors(c)[5]!, [x, y] = rect(c, "open.tank_floor"), [high, wide] = c.arr("rail.girder") as Vec2, top = c.p("rail.top"), at = c.arr("columns.crane")[0]!, t = c.arr("hall.thick")[0]!, [x0, x1] = c.arr("hall.ends") as Vec2;
    const [rh, step, rt] = c.arr("railing.size") as Vec3, b = c.p("railing.back"), edge: Vec3[] = [[x[0] + b, y[1], z], [x[0] + b, y[0] + b, z], [x[1] - b, y[0] + b, z], [x[1] - b, y[1], z]];
    return [...storey(6)(c), k.part("deck_green", deck(k, x, y, z, c.arr("hall.thick")[2]!)), k.part("rail_yellow", railing(k, edge, { high: rh, step, thick: rt })),
      k.part("frame_steel", ...[-at, at].map((v) => block(k, [x0 + t, v - wide / 2, top - high], [x1 - t, v + wide / 2, top])))];
  },
  C_storey_2_front: front(2), C_storey_3_front: front(3), C_storey_4_front: front(4), C_storey_5_front: front(5), C_storey_6_front: front(6),
  /** Beams across the whole width, the roof on them, and the light edge all round. */
  C_roof(c) {
    const k = c.kit, o = hall(c), top = c.p("hall.top"), low = c.arr("front.fin_heights")[1]!, t = c.arr("hall.thick")[1]!, e = c.p("front.edge"), [x0, x1] = c.arr("hall.ends") as Vec2, h = c.p("hall.half"), [z0, z1] = c.arr("beam.heights") as Vec2, half = c.p("beam.half"), [thick, thin] = c.arr("beam.bars") as Vec2, n = c.p("beam.fields");
    const rod = (a: Vec3, b: Vec3, r: number) => k.tubePath([a, b], r, { segments: 4 }), y = (i: number) => -half + 2 * half * i / n;
    const beam = (x: number) => [rod([x, -half, z0], [x, half, z0], thick), rod([x, -half, z1], [x, half, z1], thick), ...Array.from({ length: n }, (_, i) => i % 2 ? rod([x, y(i), z1], [x, y(i + 1), z0], thin) : rod([x, y(i), z0], [x, y(i + 1), z1], thin))];
    return [k.part("frame_steel", ...(c.arr("columns.lines") as number[]).flatMap(beam)), k.part("hall_panel", block(k, [o[0]![0] + e, e - h, low], [o[1]![0] - e, h - e, low + t])),
      k.part("fin_metal", walls(k, rectangle([x0 - e, x1 + e], [-h - e, h + e]), 2 * e, low, top))];
  },
};
