// The auxiliary building floor by floor: a house of concrete round the tower, its rooms painted from boxes. Sizes are in params/.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, type Paint } from "../../../generator/building.ts";
import { block, fins, rectangle, slab, stairs, walls, type Opening } from "../../../generator/hall.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arc } from "../../../generator/round.ts";

type Four = [number, number, number, number];
const floors = (c: Ctx) => c.arr("level.floors") as number[], rooms = (c: Ctx, name: string) => c.arr(name) as unknown as Four[];
const box = ([x0, x1, y0, y1]: Four): Vec2[] => rectangle([x0, x1], [y0, y1]), wider = ([x0, x1, y0, y1]: Four, by: number): Four => [x0 - by, x1 + by, y0 - by, y1 + by];
/** Where the tower's circle meets a line across or along. */
const meet = (c: Ctx, at: number) => Math.sqrt(c.p("plan.tower") ** 2 - at ** 2);
const turn = (x: number, y: number) => Math.atan2(y, x);
interface House { whole: Vec2[]; south: Vec2[]; east: Vec2[]; north: Vec2[] }
/** The outline of the whole house and of its three parts, each against the clock, the straight walls first and the side at the tower last. */
function plan(c: Ctx): House {
  const r = c.p("plan.tower"), [sx0, sx1, sy0, sy1] = c.arr("plan.south") as Four, [ex, ey0, ey1] = c.arr("plan.east") as Vec3, [nx0, nx1, , ny1] = c.arr("plan.north") as Four;
  const a = turn(sx0, -meet(c, sx0)), b = turn(meet(c, sy1), sy1), d = turn(meet(c, ey1), ey1), e = turn(nx0, meet(c, nx0));
  return { whole: [[sx0, sy0], [sx1, sy0], [nx1, ny1], [nx0, ny1], ...arc(r, e, a, 40)], south: [[sx0, sy0], [sx1, sy0], [sx1, sy1], ...arc(r, b, a, 10)], east: [[ex, ey0], [ex, ey1], ...arc(r, d, b, 20)], north: [[nx1, ey1], [nx1, ny1], [nx0, ny1], ...arc(r, e, d, 20)] };
}
/** The straight edges of an outline, by number: those that are not at the tower. `east`: only the one that is taken off, or all but it. */
function edges(o: Vec2[], r: number, east?: boolean): number[] {
  const x = Math.max(...o.map(([u]) => u)), at = (p: Vec2) => Math.abs(Math.hypot(p[0], p[1]) - r) < 0.01;
  return o.flatMap((p, i) => { const q = o[(i + 1) % o.length]!; if (at(p) && at(q)) return []; const is = Math.abs(p[0] - x) < 0.01 && Math.abs(q[0] - x) < 0.01; return east === undefined || is === east ? [i] : []; });
}
/** The outside between two heights, with its joints. */
function outside(c: Ctx, o: Vec2[], [z0, z1]: Vec2, east: boolean, openings: Opening[] = []): Part[] {
  const k = c.kit, [wide, deep] = c.arr("face.joint") as Vec2, list = edges(o, c.p("plan.tower"), east); if (!list.length) return [];
  return [k.part("concrete_pale", walls(k, o, c.p("plan.wall"), z0, z1, { edges: list, openings })), ...(z1 > 0 ? [k.part("joint_dark", fins(k, o, list, c.p("face.module"), { wide, deep }, [Math.max(z0, 0), z1], openings))] : [])];
}
const span = (c: Ctx, n: number): Vec2 => [floors(c)[n - 1]!, floors(c)[n]!];
const doors = (c: Ctx, n: number): Opening[] => { const [up, ground, wide, high] = c.arr("face.door") as Four, z = floors(c)[n - 1]!; return n === 4 || n === 3 ? [{ edge: 1, at: n === 4 ? up : ground, wide, low: z, high: z + high }] : []; };
const front = (n: number) => (c: Ctx): Part[] => outside(c, plan(c).whole, span(c, n), true, doors(c, n));

/** Rooms within walls between two heights, with what is open in them. One that ends at the outer east wall has no wall of its own there: that one closes it, and comes off to look in. */
function chambers(c: Ctx, list: Four[], wall: number, [z0, z1]: Vec2, material: string, open: Paint[] = []): Part[] {
  const east = c.arr("plan.east")[0]! - c.p("plan.wall");
  return blocks([...list.map((r): Paint => { const [a, b, y0, y1] = wider(r, wall); return [material, a, y0, z0, b, y1, z1]; }), ...list.map(([a, b, y0, y1]): Paint => [null, a, y0, z0, east - b < 0.3 ? east + wall : b, y1, z1]), ...open]);
}
const poolBox = (c: Ctx) => wider(c.arr("pool.inner") as Four, c.p("pool.wall"));
/** What of the pool's walls stands between two heights. */
function pool(c: Ctx, [z0, z1]: Vec2): Part[] {
  const [a, b, y0, y1] = poolBox(c), [i0, i1, j0, j1] = c.arr("pool.inner") as Four, floor = c.p("pool.floor"), under = floor - c.p("pool.wall"), low = Math.max(z0, under), k = c.kit; if (low >= z1) return [];
  return [...blocks([["concrete", a, y0, low, b, y1, z1], ...(z1 > floor ? [[null, i0, j0, Math.max(floor, low), i1, j1, z1] as Paint] : [])]), ...(z1 > floor ? [k.part("water", block(k, [i0, j0, Math.max(floor, z0)], [i1, j1, Math.min(c.p("pool.water"), z1)]))] : [])];
}
/** The outline of a floor: half a wall short of the outside, and up to the tower. */
function floorPlan(c: Ctx): Vec2[] {
  const r = c.p("plan.tower"), by = c.p("plan.wall") / 2, [sx0, sx1, sy0] = c.arr("plan.south") as Four, [nx0, nx1, , ny1] = c.arr("plan.north") as Four, x0 = sx0 + by, x1 = nx0 + by;
  return [[x0, sy0 + by], [sx1 - by, sy0 + by], [nx1 - by, ny1 - by], [x1, ny1 - by], ...arc(r, turn(x1, meet(c, x1)), turn(x0, -meet(c, x0)), 40)];
}
/** A floor ends inside the outer wall, so that its edge does not show outside; the base carries the walls. */
const floor = (c: Ctx, n: number, holes: Four[] = []) => c.kit.part("floor_pale", slab(c.kit, n === 1 ? plan(c).whole : floorPlan(c), floors(c)[n - 1]!, c.arr("level.thick")[n === 1 ? 2 : 0]!, holes.map(box)));
/** Up to the underside of the floor above. */
const under = (c: Ctx, n: number): Vec2 => [floors(c)[n - 1]!, floors(c)[n]! - c.arr("level.thick")[0]!];

export const components: GroupModule["components"] = {
  C_storey_1: (c) => [floor(c, 1), ...outside(c, plan(c).whole, span(c, 1), false), ...chambers(c, rooms(c, "power.rooms"), 0.15, under(c, 1), "concrete")],
  C_storey_2: (c) => [floor(c, 2), ...outside(c, plan(c).whole, span(c, 2), false), ...chambers(c, rooms(c, "power.rooms"), 0.15, under(c, 2), "concrete"), ...pool(c, span(c, 2))],
  C_storey_3(c) {
    const k = c.kit, [x, y, long, wide] = c.arr("stairs.at") as Four, [landing, thick, riser] = c.arr("stairs.step") as Vec3, z = under(c, 3), [a, b, y0, y1] = c.arr("remote.door") as Four, steps = stairs(k, [0, 0], { long, wide, landing, thick, riser }, span(c, 3), c.p("stairs.flights"));
    return [floor(c, 3, [poolBox(c)]), ...outside(c, plan(c).whole, span(c, 3), false), ...pool(c, span(c, 3)), ...chambers(c, [c.arr("remote.room") as Four], c.p("control.wall"), z, "room_wall", [[null, a, y0, z[0], b, y1, z[0] + c.p("control.door_high")]]),
      k.part("stair_steel", k.translate(k.rotate(steps, [0, 0, 1], Math.PI / 2), [x, y, 0]))];
  },
  /** The floor of the control room. */
  C_storey_4(c) {
    const k = c.kit, z = under(c, 4), up = z[0] + c.p("control.door_high"), list = rooms(c, "control.rooms"), glass = c.arr("control.glass") as unknown as number[][], well = c.arr("stairs.well") as Four;
    const open = [...[...rooms(c, "control.doors"), c.arr("control.outer") as Four].map(([a, b, y0, y1]): Paint => [null, a, y0, z[0], b, y1, up]), ...glass.map(([a, b, y0, y1, l, h]): Paint => [null, a!, y0!, z[0] + l!, b!, y1!, z[0] + h!])];
    return [floor(c, 4, [poolBox(c), well]), ...outside(c, plan(c).whole, span(c, 4), false), ...pool(c, span(c, 4)), ...chambers(c, list, c.p("control.wall"), z, "room_wall", open), ...chambers(c, rooms(c, "steam.rooms"), 0.2, span(c, 4), "concrete"),
      k.part("carpet", ...list.slice(0, 6).map(([a, b, y0, y1]) => block(k, [a, y0, z[0]], [b, y1, z[0] + 0.01]))), k.part("glazing", ...glass.map(([a, b, y0, y1, l, h]) => block(k, [a!, (y0! + y1!) / 2 - 0.01, z[0] + l!], [b!, (y0! + y1!) / 2 + 0.01, z[0] + h!])))];
  },
  /** The floor over the control room and at the edge of the pool, its walls up to three roofs. */
  C_storey_5(c) {
    const h = plan(c), z = floors(c)[4]!, [s, e, n] = c.arr("level.roofs") as Vec3, t = c.arr("level.thick")[1]!, part = (o: Vec2[], top: number) => outside(c, o, [z, top - t], false);
    return [floor(c, 5, [c.arr("pool.inner") as Four, ...rooms(c, "steam.rooms")]), ...part(h.south, s), ...part(h.north, n), ...part(h.east, e), ...chambers(c, rooms(c, "steam.rooms"), 0.2, [z, n - t], "concrete")];
  },
  C_storey_1_front: front(1), C_storey_2_front: front(2), C_storey_3_front: front(3), C_storey_4_front: front(4),
  C_storey_5_front(c) { const h = plan(c), z = floors(c)[4]!, [s, e, n] = c.arr("level.roofs") as Vec3, t = c.arr("level.thick")[1]!; return [...outside(c, h.south, [z, s - t], true), ...outside(c, h.east, [z, e - t], true), ...outside(c, h.north, [z, n - t], true)]; },
  /** Three roofs, each with a rim on its outer sides. */
  C_roof(c) {
    const k = c.kit, h = plan(c), tops = c.arr("level.roofs") as Vec3, t = c.arr("level.thick")[1]!, [up] = c.arr("face.edge") as Vec2, r = c.p("plan.tower");
    return [k.part("concrete_pale", ...([h.south, h.east, h.north].flatMap((o, i) => [slab(k, o, tops[i]!, t), walls(k, o, c.p("plan.wall") / 2, tops[i]!, tops[i]! + up, { edges: edges(o, r) })])))];
  },
};
