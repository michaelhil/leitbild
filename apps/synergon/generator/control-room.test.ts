// The furniture of the control rooms of LD-01 and LFR-01: over the low consoles every seated person sees the overview wall down to its lower edge. The rooms' own places are stated
// here, in each room's metres (x across, y toward the wall); sizes of the furniture are read from its own numbers.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { across, body, evenly, knob, lineAt, plate } from "./control-room.ts";
import { assertMesh, bounds, kit as k } from "./kit.ts";
import { loadParams } from "./params.ts";
import type { Vec2, Vec3 } from "./math.ts";

const numbers = (asset: string, group: string) => loadParams(join(import.meta.dir, "..", "assets", asset, "params"), [group]), desk = numbers("low-control-console", "console"), wall = numbers("plant-wall-display", "wall");
/** Eyes above the floor, seated: a small and a large person. */
const EYES = { small: 1.04, large: 1.335 }, EYE = .8;       // an eye behind the middle of its console
/** `face`: the wall's picture; `middle`: of the wall, across; `displays`: how many stand side by side. */
const LD = { room: "LD-01", face: 10.9, middle: 7, displays: 3, seats: [...[4, 6, 8, 10].map((x) => ({ name: `operator at ${x}`, x, eye: 5.4 })), ...[7, 9].map((x) => ({ name: `supervisor at ${x}`, x, eye: 1.7 }))] };
const LFR = { room: "LFR-01", face: 14, middle: 6.6, displays: 2, seats: [...[3.9, 6.6, 9.3].map((x) => ({ name: `operator of two units at ${x}`, x, eye: 7 })), { name: "grid and shared systems", x: 4.65, eye: 3.4 }, { name: "supervisor", x: 8.55, eye: 3.4 }, { name: "shift manager beside the supervisor", x: 10.1, eye: 3.4 }] };

/** The upper edge of each screen of a console, as pairs of ends in the room's metres, and its height. */
function edges(x: number, y: number): { ends: [Vec2, Vec2]; high: number }[] {
  const [at, up] = desk.arr("screen.at") as Vec2, [w, h] = desk.arr("screen.size") as Vec2, side = desk.num("screen.side"), gap = desk.num("screen.apart"), turn = desk.num("screen.turn"), lean = desk.num("screen.lean"), wide = w + 2 * side, top = h / 2 + side;
  return [-1, 1].flatMap((s) => [{ mid: s * (gap + wide) / 2, fore: at, t: 0 }, { mid: s * (gap / 2 + desk.num("screen.open") + wide * (1 + Math.cos(turn) / 2)), fore: at - wide / 2 * Math.sin(turn), t: s * turn }].map(({ mid, fore, t }) => {
    const back = fore + top * Math.sin(lean) * Math.cos(t), over = mid + top * Math.sin(lean) * Math.sin(t), half: Vec2 = [Math.cos(t) * wide / 2, -Math.sin(t) * wide / 2];
    return { ends: [[x + over - half[0], y + back - half[1]], [x + over + half[0], y + back + half[1]]] as [Vec2, Vec2], high: up + top * Math.cos(lean) };
  }));
}

test("from every seat a small and a large person see over all consoles to both ends of the wall's lower edge", () => {
  for (const { room, face, middle, displays, seats } of [LD, LFR]) {
  const consoles = seats.flatMap((s) => edges(s.x, s.eye + EYE)), half = displays / 2 * wall.arr("wall.size")[0]!, low = wall.num("wall.low"), hidden: string[] = []; let met = 0;
  for (const s of seats) for (const [who, z] of Object.entries(EYES)) for (const end of [middle - half, middle, middle + half]) for (const e of consoles) {
    const line = lineAt([s.x, s.eye, z], [end, face, low], ...e.ends); if (line === undefined) continue; met++;
    if (line < e.high) hidden.push(`${room}, ${s.name}, ${who}, to x ${end.toFixed(1)}: ${(line * 100).toFixed(1)} cm over a screen ${(e.high * 100).toFixed(1)} cm high`);
  }
  expect(met).toBeGreaterThan(seats.length * 4); expect(hidden).toEqual([]);
  }
});
test("consoles stand side by side, and their screens end below 1.09 m", () => {
  expect(desk.num("top.width")).toBeLessThan(2); const e = edges(0, 0); expect(Math.max(...e.flatMap((s) => s.ends.map((p) => Math.abs(p[0]))))).toBeLessThan(desk.num("top.width") / 2); expect(e[0]!.high).toBeLessThan(1.09);
});
test("what is drawn for a panel is closed and stands where it should", () => {
  const plateBox = bounds(plate(k, [-1, 2], [1, 3], [.1, .3])); for (const [i, v] of [-.3, -1, 2].entries()) expect(plateBox.min[i]!).toBeCloseTo(v, 9); for (const [i, v] of [-.1, 1, 3].entries()) expect(plateBox.max[i]!).toBeCloseTo(v, 9);
  const grip = bounds(knob(k, .02, .06)); expect(grip.min[0]!).toBeCloseTo(-.06, 9); expect(grip.max[0]!).toBeCloseTo(0, 9); expect(evenly(3, 2, 1)).toEqual([-1, 1, 3]);
  for (const [i, v] of [1, 1.5, 2].entries()) expect(bounds(across(k, [[0, 0], [1, 0], [1, 2]], 3)).max[i]!).toBeCloseTo(v, 9);
  const t = numbers("safety-panel", "panel"); for (const p of body({ kit: k, p: (n: string) => t.num(n), arr: (n: string) => t.arr(n) } as never)) assertMesh(p.mesh, p.material);
});
