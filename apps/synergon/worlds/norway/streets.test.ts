// The cars about somebody who walks or flies, and the visitor's car where it was left (streets.ts, drive.ts).
import { expect, test } from "bun:test"; import { Drive } from "./drive.ts"; import { Among, beside, parcelOf, Streets } from "./streets.ts"; import type { Way } from "./ways.ts"; import type { World } from "./world.ts"; import type { Hands } from "./visit.ts";
const way = (id: number, line: number[]): Way => ({ id, from: 0, long: 0, kind: "residential", surface: "asphalt", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, low: true, line: Int32Array.from(line, (v) => v * 100) }) as unknown as Way;
/** Five streets each way, 150 m apart, in square 3/7. */
const town = () => { const ways: Way[] = []; let id = 1; for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) { const u = 3100 + a * 150, v = 7100 + b * 150, w = 3100 + b * 150, x = 7100 + a * 150; ways.push(way(id++, [u, v, u, v + 150]), way(id++, [w, x, w + 150, x])); } return ways; };
/** A world as far as cars need one; no ground is known in it (`low` left out), so nothing is drawn. */
const world = (low?: number) => { const country: Record<string, unknown> = { state: { squares: ["3/7"] }, ways: new Map(), into: (e: number, n: number) => [e, -n], height: () => low, stand: () => low, onRoad: () => low, inTube: () => false }; return { files: { facts: "facts" }, country, pieces: { unseen: false }, scene: { add() {} }, compile() {}, camera: { position: { x: 0, z: 0 } } } as unknown as World & { country: { onSquare(i: number, j: number, w: Way[]): void } }; };

test("somebody on foot has cars about them, at once and never more than so many; they are gone when another way takes over", () => {
  const w = world(), s = new Streets(), a = new Among(s, { reach: 450, most: 7, foot: true }), at = { east: 3400, north: 7400, turn: 0 }; a.see(w); w.country.onSquare(3, 7, town()); a.begin(w, at);
  for (let k = 0; k < 300 && !a.cars.many; k++) a.step(w, .016, at); expect(a.cars.many).toBe(7); for (let k = 0; k < 600; k++) a.step(w, .1, at); expect(a.cars.many).toBeGreaterThan(3); expect(a.cars.many).toBeLessThanOrEqual(7); a.leave(); expect(a.cars.many).toBe(0); a.step(w, .1, at); expect(a.cars.many).toBe(0);
});
test("roads that come later are driven on too, and a place without any road has no cars and no fault", () => {
  const w = world(), s = new Streets(), a = new Among(s, { reach: 450, most: 7, foot: true }), at = { east: 3400, north: 7400, turn: 0 }; a.see(w); a.begin(w, at); for (let k = 0; k < 50; k++) a.step(w, .1, at); expect(a.cars.many).toBe(0);
  w.country.onSquare(3, 7, town()); for (let k = 0; k < 300; k++) a.step(w, .1, at); expect(a.cars.many).toBeGreaterThan(3);
});
test("somebody who lingers at the side of the road is driven past; in a lane, or beside the road, they stay somebody the cars stop for", () => {
  const p = [parcelOf(3, 7, [way(1, [3100, 7100, 3100, 7400])])], me = (east: number) => ({ at: { east, north: 7250, yaw: 1 }, long: .6, width: .6, speed: 0 });
  const right = beside(p, me(3102.2)), left = beside(p, me(3097.8)); expect(right.road).toEqual({}); expect(right.at.yaw).toBeCloseTo(Math.PI / 2); expect(left.road).toEqual({}); expect(Math.cos(left.at.yaw - Math.PI * 1.5)).toBeCloseTo(1);
  expect(beside(p, me(3101.4)).road).toBeUndefined(); expect(beside(p, me(3110)).road).toBeUndefined();
});
test("a car that is left comes to the side of the road and is told to those who drive there; the people about it are moved, told of it and drawn", async () => {
  const was = globalThis.fetch; globalThis.fetch = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
  try {
    const put: number[][] = [], car = { length: 5, mid: 1.5, wheelbase: 3, half: 1, root: {}, put: (p: number[]) => put.push(p), move() {}, gone() {} }, s = new Streets(), did = { step: 0, told: 0, show: 0, clear: 0 }, folk = { step: () => { did.step++; return []; }, told: () => { did.told++; }, show: () => { did.show++; }, clear: () => { did.clear++; } }, d = new Drive({ step: () => ({}), ahead() {} } as never, undefined, s, folk as never), w = world(0), still: Hands = { at: {}, look: [0, 0] };
    (d as unknown as { coming: unknown }).coming = Promise.resolve(car); d.cars.show = () => {}; d.see(w); w.country.onSquare(3, 7, town()); await d.begin(w, { east: 3100, north: 7170, turn: 0 }); d.step(w, 0, still);
    for (let k = 0; k < 40; k++) d.step(w, .1, { ...still, at: { go: 1 } }); expect(d.ms).toBeGreaterThan(3); expect(d.parked).toBeUndefined(); expect(did).toEqual({ step: 40, told: 40, show: 41, clear: 0 }); d.leave(); expect(did.clear).toBe(1);
    const p = d.parked!; expect(p.road).toEqual({}); expect(p.speed).toBe(0);
    // whichever street it has come to: 3 m from its middle, so that a car that passes has room
    const off = Math.abs(Math.sin(p.at.yaw)) > .7 ? Math.abs(((p.at.east - 3100 + 75) % 150 + 150) % 150 - 75) : Math.abs(((p.at.north - 7100 + 75) % 150 + 150) % 150 - 75); expect(off).toBeCloseTo(3, 1); expect(put.at(-1)![0]).toBeCloseTo(p.at.east - Math.cos(p.at.yaw) * 1.5, 5);
    const foot = new Among(s, { reach: 450, most: 7, foot: true }, () => d.parked), out = foot.out({ ...d.at })!; expect(Math.hypot(out.east - p.at.east, out.north - p.at.north)).toBeCloseTo(Math.hypot(2.2, 5), 5); expect(foot.out({ east: 3700, north: 7700, turn: 0 })).toBeUndefined();
  } finally { globalThis.fetch = was; }
});
