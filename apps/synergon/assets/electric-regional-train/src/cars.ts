// The five car bodies: everything of a car that does not move by itself, in five or six materials, so that a car is few draws.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { pierced } from "../../../generator/skin.ts";
import { along, doorsOf, ends, facing, line, list, lowFloor, middle, ofCar, pair, type Vec2, type Vec3 } from "./lib/plain.ts";
import { shut } from "./lib/leaf.ts";
import { written } from "./lib/letters.ts";
import { half, nose, PAINT, ring, roofline, section, wall, type Hole } from "./lib/shell.ts";

/** The boxes on a car's roof, in units with sloping tops; what is dark on them, openings for air and a fan, goes to `dark`. */
function onRoof(c: Ctx, mid: number, car: number, dark: Mesh[]): Mesh[] {
  const k = c.kit, [long, gap] = c.arr("onroof.unit") as Vec2, rings = list<Vec3>(c, "onroof.rings"), [part, n, low, step, high, proud] = c.arr("onroof.slats") as [number, number, number, number, number, number], [r, hub, up] = c.arr("onroof.fan") as Vec3, segments = c.p("onroof.corners");
  return ofCar(c, "onroof.boxes", car).flatMap(([s0, s1, y0, y1, z0]) => { const count = Math.round((s1! - s0!) / long), each = (s1! - s0! + gap) / count; return Array.from({ length: count }, (_, i) => {
    const a = s0! + i * each, b = a + each - gap, m = (a + b) / 2, reach = part * (b - a) / 2, top = z0! + rings.at(-1)![0];
    if (c.p("draw.detail") > 0) {
      for (let j = 0; j < n; j++) { const z = low + j * step, inset = line(rings.map(([h, , y]): Vec2 => [h, y]), z); dark.push(along(k, mid, [m - reach, m + reach, y0! + inset - proud, y1! - inset + proud, z0! + z, z0! + z + high])); }
      dark.push(k.translate(k.tube(r, r - up, up, { segments }), [mid - m, (y0! + y1!) / 2, top]), k.translate(k.cylinder(hub, up, { segments }), [mid - m, (y0! + y1!) / 2, top]), ...[0, 1, 2].map((q) => k.translate(k.rotate(k.box(2 * r - up, up, up), [0, 0, 1], q * Math.PI / 3), [mid - m, (y0! + y1!) / 2, top])));
    }
    return k.loft(rings.map(([h, x, y]): Vec3[] => [[mid - a - x, y0! + y, z0! + h], [mid - a - x, y1! - y, z0! + h], [mid - b + x, y1! - y, z0! + h], [mid - b + x, y0! + y, z0! + h]]), { capStart: true, capEnd: true });
  }); });
}
/** The names on both sides of an end car, on its wall. */
function names(c: Ctx, mid: number): Mesh[] {
  const w = half(c), proud = c.p("name.proud"), at = c.arr("name.at") as number[], high = c.arr("name.high") as number[];
  return list(c, "name.words").flatMap((word, i) => [1, -1].flatMap((side) => written(c, String.fromCharCode(...word), list<[number, number, number, number]>(c, "name.pen")[i]!, (right, up, face) => { const z = high[i]! + up; return [mid - at[i]! - side * right, side * (w(z) + (face ? 0 : proud)), z]; })));
}

function body(c: Ctx, car: number): Part[] {
  const k = c.kit, mid = middle(c, car), [start, end] = ends(c, car), first = car === 1, inside = c.p("draw.inside") > 0, SIDES = [1, -1];
  const paint: Mesh[][] = [[], []], dark: Mesh[] = [], glass: Mesh[] = [], clear: Mesh[] = [], yellow: Mesh[] = [], shine: Mesh[] = [], white = paint[1]!, from = first ? c.p("nose.ends") : start;
  // the walls: openings for windows and doors, then the bands of paint, the inner wall and the panes
  const [dw, low, high] = c.arr("door.opening") as [number, number, number], w = c.p("window.wide") / 2, heights = [c.arr("window.low"), c.arr("window.high")] as Vec2[];
  const windows = ofCar(c, "window.places", car).map(([s, up]): Hole => [s! - w, s! + w, ...(heights[up!] as [number, number])]), doors = doorsOf(c, car).map((s): Hole => [s - dw, s + dw, low, high]), holes = [...windows, ...doors];
  const skin = c.p("shell.skin"), lining = c.p("shell.lining"), pane = c.arr("window.pane") as Vec2, half0 = c.p("door.clear") / 2, [frameTop, f0, f1] = c.arr("door.frame") as [number, number, number], floors = [c.p("floor.low"), c.p("floor.high")] as Vec2;
  for (const side of SIDES) {
    for (const [z0, z1, which] of c.arr("shell.bands") as [number, number, number][]) paint[which]!.push(wall(c, mid, side, [from, end], [z0, z1], [0, skin], holes));
    for (const [s0, s1, z0, z1] of windows) glass.push(wall(c, mid, side, [s0, s1], [z0, z1], pane));
    if (inside) for (const [z0, z1, which] of c.arr("shell.lining_bands") as [number, number, number][]) paint[which]!.push(wall(c, mid, side, [from, end], [z0, z1], [skin, lining], holes));
    for (const s of doorsOf(c, car)) {
      if (inside) dark.push(wall(c, mid, side, [s - dw, s + dw], [low, high], [f0, f1], [[s - half0, s + half0, floors[0], frameTop]]));
      if (c.p("draw.doors") > 0) { const { panel, pane } = shut(c, mid, side, s); yellow.push(panel); glass.push(pane); }
    }
  }
  const [sh, s0, s1, sy] = c.arr("door.step") as [number, number, number, number]; for (const s of doorsOf(c, car)) dark.push(along(k, mid, [s - sh, s + sh, -sy, sy, s0, s1]));
  // roof, and what stands on it
  white.push(facing(k, k.extrude(roofline(c), end - from), mid - end), ...onRoof(c, mid, car, dark));
  (c.arr("collector.places") as number[]).forEach((s) => { const [l, y, z0, z1] = c.arr("collector.base") as [number, number, number, number]; if (s > start && s < end) dark.push(along(k, mid, [s - l, s + l, -y, y, z0, z1])); });
  // the ends: a wall with the opening of the gangway, and this car's sleeve of it
  const kinds = c.arr("gangway.kinds") as Vec2[], thick = c.p("gangway.wall"), gaps = c.arr("train.gaps") as number[], [plate, ...foot] = c.arr("shell.end_wall") as [number, number, number], widest = Math.max(...gaps), reach = c.arr("gangway.reach") as Vec2[];
  for (const [at, kind, gap, back] of [[start, kinds[car - 1]![0], gaps[car - 2], -1], [end, kinds[car - 1]![1], gaps[car - 1], 1]] as const) {
    if (!kind) continue;
    const [hw, bottom, top] = c.arr(`gangway.${gap === widest ? "wide_" : ""}${kind === 1 ? "inner" : "outer"}`) as [number, number, number], [sleeve, hollow] = ring(k, hw, bottom, top, thick), far = gap! / 2 + reach[gap === widest ? 1 : 0]![kind - 1]!, x = mid - at;
    dark.push(facing(k, pierced(k, section(c, foot[gap === widest ? 1 : 0]!, skin), [sleeve], plate), back > 0 ? x : x - plate));
    dark.push(facing(k, pierced(k, sleeve, [hollow], far + plate), back > 0 ? x - far : x - plate));
  }
  // under the floor
  dark.push(...ofCar(c, "under.boxes", car).map((b) => along(k, mid, b)));
  if (first) {
    const n = nose(c, mid); clear.push(...n.glass());
    paint.forEach((l, i) => l.push(n.skin(i))); white.push(n.lid(), ...(c.p("draw.detail") > 0 ? names(c, mid) : []));
    // the coupler: its bar, and the cover in two halves that close over its head
    const cover = along(k, mid, c.arr("coupler.cover") as number[], c.p("coupler.edge"));
    dark.push(...n.dark(), n.plough(), along(k, mid, c.arr("coupler.bar") as number[]), ...pair(k, cover), ...["nose.sign", "coupler.field"].map((key) => n.on(c.arr(key) as Vec2[], c.arr("nose.proud") as Vec2)));
  }
  if (inside) {
    const [a, b] = lowFloor(c, car), t = c.p("floor.thick"), tread = c.p("floor.tread"), [lowHalf, highHalf] = c.arr("floor.half") as Vec2, step = (floors[0] + floors[1]) / 2, begin = first ? c.arr("cab.wall")[0] as number : start;
    const slab = (s0: number, s1: number, h: number, top: number, deep = t) => along(k, mid, [s0, s1, -h, h, top - deep, top]);
    dark.push(slab(a, b, lowHalf, floors[0]), slab(begin, a - tread, highHalf, floors[1]), slab(b + tread, end, highHalf, floors[1]));
    for (const [s0, s1, edge] of [[a - tread, a, a - tread - t], [b, b + tread, b + tread]] as const) dark.push(slab(s0, s1, lowHalf, step, step - floors[0] + t), slab(edge, edge + t, lowHalf, floors[1] - t / 2, floors[1] - step));
    const [c0, c1] = c.arr("ceiling.clear") as Vec2, [y0, y1] = c.arr("ceiling.half") as Vec2, ct = c.p("ceiling.thick"), h0 = floors[0] + c0, h1 = floors[1] + c1;
    white.push(slab(a, b, y0, h0 + ct, ct), ...(first ? [slab(begin, from, c.p("ceiling.in_nose"), h1 + ct, ct)] : []), slab(first ? from : begin, a, y1, h1 + ct, ct), slab(b, end, y1, h1 + ct, ct), slab(a, a + ct, y1, h1 + ct, h1 - h0), slab(b - ct, b, y1, h1 + ct, h1 - h0));
    white.push(...ofCar(c, "room.boxes", car).map((r) => along(k, mid, r)));
    // strips of light under each piece of the ceiling, shelves for luggage over the windows, and poles to hold on to beside the doors
    const [y2, y3, hang, short] = c.arr("saloon.light") as [number, number, number, number], [thin, rail] = c.arr("saloon.shelf") as Vec2, [away, aside, round] = c.arr("saloon.pole") as Vec3;
    for (const [s0, s1, h] of [[begin, a, h1], [a, b, h0], [b, end, h1]] as const) shine.push(...pair(k, along(k, mid, [s0 + short, s1 - short, y2, y3, h - hang, h])));
    for (const [side, s0, s1, up] of ofCar(c, "saloon.shelves", car) as [number, number, number, number][]) { const [z, y4, y5] = list<Vec3>(c, "saloon.shelf_at")[up]!, one = (m: Mesh) => (side ? [side > 0 ? m : k.mirrorY(m)] : pair(k, m)); white.push(...one(along(k, mid, [s0, s1, y4, y5, z, z + thin]))); dark.push(...one(along(k, mid, [s0, s1, y4 - rail, y4, z, z + thin + rail]))); }
    for (const s of doorsOf(c, car)) for (const way of [1, -1]) dark.push(...pair(k, k.translate(k.cylinder(round, h0 - floors[0], { segments: c.p("saloon.corners") }), [mid - s - way * away, aside, floors[0]])));
    if (first) {
      const plan = (c.arr("cab.floor") as Vec2[]).map(([p, y]): Vec2 => [mid - p, y]);
      dark.push(k.translate(k.extrude([...plan, ...plan.slice().reverse().map(([x, y]): Vec2 => [x, -y])], t), [0, 0, floors[1] - t]));
    }
  }
  return [...paint.map((l, i) => k.part(PAINT[i]!, ...l)), k.part("under_dark", ...dark), k.part("glass_clear", ...glass), ...(clear.length ? [k.part("glass_cab", ...clear)] : []), ...(yellow.length ? [k.part("door_yellow", ...yellow)] : []), ...(shine.length ? [k.part("light_strip", ...shine)] : [])];
}
/** Car 5 is car 1 turned round: the same body. */
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`C_car_${n}_body`, (c: Ctx) => body(c, n === 5 ? 1 : n)]));
