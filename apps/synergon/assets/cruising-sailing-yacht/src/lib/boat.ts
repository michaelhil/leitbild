// What several groups of the yacht read: the hull's lines from the parameters, in metres.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import type { Hull, Line } from "./hull.ts";

/** The hull as the parameters state it. Places along the boat are shares of half its length there, metres here. */
export function hullOf(c: Ctx): Hull {
  const half = c.p("hull.length") / 2, wide = c.p("hull.beam") / 2, along = (l: Vec2[]): Line => l.map(([x, v]) => [x * half, v] as const);
  const [aft, bow] = c.arr("hull.freeboard") as Vec2, [sole, seat, coaming] = c.arr("pit.levels") as number[], [w0, w1] = c.arr("roof.windows") as Vec2;
  return {
    breadth: (c.arr("hull.breadth") as Vec2[]).map(([x, y]) => [x * half, y * wide] as const),
    sheer: [[-half, aft], ...along(c.arr("hull.sheer")), [half, bow]], keel: along(c.arr("hull.keel_line")), fullness: along(c.arr("hull.fullness")),
    stations: (c.arr("hull.stations") as number[]).map((x) => x * half), cells: c.arr("hull.cells") as [number, number],
    paint: c.p("hull.paint"), stripe: c.arr("hull.stripe") as [number, number], shell: c.p("hull.shell"), camber: c.p("hull.camber"),
    roof: { height: along(c.arr("roof.height")), deck: along(c.arr("roof.deck")), lean: c.p("roof.lean"), crown: c.p("roof.crown"), windows: [w0 * half, w1 * half] },
    pit: { from: c.p("pit.from") * half, sole: sole!, seat: seat!, coaming: coaming!, deck: c.p("pit.deck"), rim: c.arr("pit.rim") as [number, number, number], benches: (c.arr("pit.benches") as number[][]).map(([a, b, y]) => [a! * half, b! * half, y!] as const) },
  };
}

/** The mast as the parameters state it: its foot, how far it leans aft, its length, and a point of it in the boat's frame: so far along it, so far behind its middle line, so far to port. */
export function mastOf(c: Ctx) {
  const [x, z] = c.arr("mast.foot") as Vec2, rake = c.p("mast.rake"), cos = Math.cos(rake), sin = Math.sin(rake), length = (c.p("mast.top") - z) / cos;
  return { rake, length, along: (high: number) => (high - z) / cos, at: (along: number, back: number, y: number): [number, number, number] => [x - back * cos - along * sin, y, z - back * sin + along * cos] };
}
/** In a frame that stands along the mast, the level line aft. */
export const level = (rake: number, far: number, down = 0): [number, number, number] => [-far * Math.cos(rake) - down * Math.sin(rake), 0, far * Math.sin(rake) - down * Math.cos(rake)];
