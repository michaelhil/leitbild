// The five car bodies: everything of a car that does not move by itself, in four materials, so that a car is few draws.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { pierced } from "../../../generator/skin.ts";
import { along, doorsOf, ends, facing, lowFloor, middle, ofCar, type Vec2 } from "./lib/plain.ts";
import { shut } from "./lib/leaf.ts";
import { nose, PAINT, ring, roofline, section, wall, type Hole } from "./lib/shell.ts";

function body(c: Ctx, car: number): Part[] {
  const k = c.kit, mid = middle(c, car), [start, end] = ends(c, car), first = car === 1, inside = c.p("draw.inside") > 0, SIDES = [1, -1];
  const paint: Mesh[][] = [[], []], dark: Mesh[] = [], glass: Mesh[] = [], yellow: Mesh[] = [], white = paint[1]!, from = first ? c.p("nose.ends") : start;
  // the walls: openings for windows and doors, then the bands of paint, the inner wall and the panes
  const [dw, low, high] = c.arr("door.opening") as [number, number, number], w = c.p("window.wide") / 2, heights = [c.arr("window.low"), c.arr("window.high")] as Vec2[];
  const windows = ofCar(c, "window.places", car).map(([s, up]): Hole => [s! - w, s! + w, ...(heights[up!] as [number, number])]), doors = doorsOf(c, car).map((s): Hole => [s - dw, s + dw, low, high]), holes = [...windows, ...doors];
  const skin = c.p("shell.skin"), lining = c.p("shell.lining"), pane = c.arr("window.pane") as Vec2, half0 = c.p("door.clear") / 2, [frameTop, f0, f1] = c.arr("door.frame") as [number, number, number], floors = [c.p("floor.low"), c.p("floor.high")] as Vec2;
  for (const side of SIDES) {
    for (const [z0, z1, which] of c.arr("shell.bands") as [number, number, number][]) paint[which]!.push(wall(c, mid, side, [from, end], [z0, z1], [0, skin], holes));
    for (const [s0, s1, z0, z1] of windows) glass.push(wall(c, mid, side, [s0, s1], [z0, z1], pane));
    if (inside) white.push(wall(c, mid, side, [from, end], c.arr("shell.lining_from") as Vec2, [skin, lining], holes));
    for (const s of doorsOf(c, car)) {
      if (inside) dark.push(wall(c, mid, side, [s - dw, s + dw], [low, high], [f0, f1], [[s - half0, s + half0, floors[0], frameTop]]));
      if (c.p("draw.doors") > 0) { const { panel, pane } = shut(c, mid, side, s); yellow.push(panel); glass.push(pane); }
    }
  }
  const [sh, s0, s1, sy] = c.arr("door.step") as [number, number, number, number]; for (const s of doorsOf(c, car)) dark.push(along(k, mid, [s - sh, s + sh, -sy, sy, s0, s1]));
  // roof, and what stands on it
  white.push(facing(k, k.extrude(roofline(c), end - from), mid - end), ...ofCar(c, "onroof.boxes", car).map((b) => along(k, mid, b, c.p("onroof.bevel"))));
  (c.arr("collector.places") as number[]).forEach((s) => { const [l, y, z0, z1] = c.arr("collector.base") as [number, number, number, number]; if (s > start && s < end) dark.push(along(k, mid, [s - l, s + l, -y, y, z0, z1])); });
  // the ends: a wall with the opening of the gangway, and this car's sleeve of it
  const kinds = c.arr("gangway.kinds") as Vec2[], thick = c.p("gangway.wall"), gaps = c.arr("train.gaps") as number[], [plate, ...foot] = c.arr("shell.end_wall") as [number, number, number], widest = Math.max(...gaps), reach = c.arr("gangway.reach") as Vec2[];
  for (const [at, kind, gap, back] of [[start, kinds[car - 1]![0], gaps[car - 2], -1], [end, kinds[car - 1]![1], gaps[car - 1], 1]] as const) {
    if (!kind) continue;
    const [hw, bottom, top] = c.arr(kind === 1 ? "gangway.inner" : "gangway.outer") as [number, number, number], [sleeve, hollow] = ring(k, hw, bottom, top, thick), far = gap! / 2 + reach[gap === widest ? 1 : 0]![kind - 1]!, x = mid - at;
    dark.push(facing(k, pierced(k, section(c, foot[gap === widest ? 1 : 0]!, skin), [sleeve], plate), back > 0 ? x : x - plate));
    dark.push(facing(k, pierced(k, sleeve, [hollow], far + plate), back > 0 ? x - far : x - plate));
  }
  // under the floor
  dark.push(...ofCar(c, "under.boxes", car).map((b) => along(k, mid, b)));
  if (first) {
    const n = nose(c, mid), [p0, p1] = c.arr("plough.high") as Vec2, plan = (c.arr("plough.plan") as Vec2[]).map(([s, y]): Vec2 => [mid - s, y]);
    paint.forEach((l, i) => l.push(n.skin(i))); white.push(n.lid()); glass.push(...n.glass());
    dark.push(along(k, mid, c.arr("coupler.block")), k.translate(k.extrude([...plan, ...plan.slice(1, -1).reverse().map(([x, y]): Vec2 => [x, -y])], p1 - p0), [0, 0, p0]), n.on(c.arr("nose.sign") as Vec2[], c.arr("nose.proud") as Vec2));
  }
  if (inside) {
    const [a, b] = lowFloor(c, car), t = c.p("floor.thick"), tread = c.p("floor.tread"), [lowHalf, highHalf] = c.arr("floor.half") as Vec2, step = (floors[0] + floors[1]) / 2, begin = first ? c.arr("cab.wall")[0] as number : start;
    const slab = (s0: number, s1: number, h: number, top: number, deep = t) => along(k, mid, [s0, s1, -h, h, top - deep, top]);
    dark.push(slab(a, b, lowHalf, floors[0]), slab(begin, a - tread, highHalf, floors[1]), slab(b + tread, end, highHalf, floors[1]));
    for (const [s0, s1, edge] of [[a - tread, a, a - tread - t], [b, b + tread, b + tread]] as const) dark.push(slab(s0, s1, lowHalf, step, step - floors[0] + t), slab(edge, edge + t, lowHalf, floors[1] - t / 2, floors[1] - step));
    const [c0, c1] = c.arr("ceiling.clear") as Vec2, [y0, y1] = c.arr("ceiling.half") as Vec2, ct = c.p("ceiling.thick"), h0 = floors[0] + c0, h1 = floors[1] + c1;
    white.push(slab(a, b, y0, h0 + ct, ct), slab(begin, a, y1, h1 + ct, ct), slab(b, end, y1, h1 + ct, ct), slab(a, a + ct, y1, h1 + ct, h1 - h0), slab(b - ct, b, y1, h1 + ct, h1 - h0));
    white.push(...ofCar(c, "room.boxes", car).map((r) => along(k, mid, r)));
    if (first) {
      const [s, door, sill, head] = c.arr("cab.wall") as [number, number, number, number], plan = (c.arr("cab.floor") as Vec2[]).map(([p, y]): Vec2 => [mid - p, y]);
      white.push(facing(k, pierced(k, nose(c, mid).across(s, floors[1]), [[[door, sill], [door, head], [-door, head], [-door, sill]]], plate), mid - s));
      dark.push(k.translate(k.extrude([...plan, ...plan.slice().reverse().map(([x, y]): Vec2 => [x, -y])], t), [0, 0, floors[1] - t]), ...(c.arr("cab.desk") as number[][]).map((r) => along(k, mid, r)));
    }
  }
  return [...paint.map((l, i) => k.part(PAINT[i]!, ...l)), k.part("under_dark", ...dark), k.part("glass_clear", ...glass), ...(yellow.length ? [k.part("door_yellow", ...yellow)] : [])];
}
/** Car 5 is car 1 turned round: the same body. */
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`C_car_${n}_body`, (c: Ctx) => body(c, n === 5 ? 1 : n)]));
