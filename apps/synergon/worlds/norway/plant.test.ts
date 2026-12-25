// The quarry's crushing plant as it is drawn: every belt can be laid, stands on the ground, runs into the next one, stays inside what machines already bump into where they drive, and stops a vehicle.
import { expect, test } from "bun:test";
import { falls, hopper, inWay, laid, Plant, type PlantFile } from "./plant.ts"; import { gives, takes } from "./plant-machines.ts";
import { read, type Sheet } from "../../packages/place/ground.ts"; import { addRoads, network, street, type Out } from "@leitbild/street"; import { parcelOf } from "./streets.ts"; import type { Way } from "./ways.ts";
import floor from "./places/halden-quarry-heights.json"; import file from "./places/halden-quarry-plant.json"; import ground from "./places/halden-quarry-ground.json";

const { belts, things } = file as unknown as PlantFile, far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!), belt = (id: string) => belts.find((b) => b.id === id)!;
test("every belt has a name of its own, a length and a slope that stone stays on", () => {
  expect(new Set(belts.map((b) => b.id)).size).toBe(belts.length); expect(belts.length).toBe(29);
  for (const b of belts) { const { at } = laid(b, () => Math.min(b.from[2], b.to[2]) - 1); expect(at.J_length, b.id).toBeWithin(11, 172); expect(at.J_slope * 180 / Math.PI, b.id).toBeWithin(-6, 20); }
});
test("a belt's model stands where it begins and points where it goes", () => {
  const { at, stands: m, under } = laid({ id: "t", from: [10, 20, 3], to: [10, 50, 7] }, (x, y) => x / 10 + y / 100), s = Math.cos(at.J_slope) * at.J_length, z = m[11]! + at.J_foot_height + Math.sin(at.J_slope) * at.J_length;
  expect([m[0]! * s + m[3]!, m[4]! * s + m[7]!, z].map((x) => +x.toFixed(6))).toEqual([10, 50, 7]); expect(m[11]).toBeCloseTo(1.2, 9); expect(under(30)).toBeCloseTo(.3, 9);
});
test("belts and machines stand on the ground there, on both floors, and no belt runs into it", () => {
  const { hard, land } = floor as unknown as { hard: Sheet; land: Sheet }, [a, b] = [read(hard), read(land)], ground = (x: number, y: number) => a(x, y) ?? b(x, y)!, low: number[] = [];
  for (const { id, from, to } of belts) { expect(from[2] - ground(from[0], from[1]), id).toBeWithin(.3, 5.7); for (let k = 0; k <= 40; k++) { const p = from.map((v, i) => v + (to[i]! - v) * k / 40) as [number, number, number], over = p[2] - ground(p[0], p[1]); expect(over, id + " at " + k / 40).toBeGreaterThan(.3); } low.push(from[2]); }
  for (const t of things.filter((t) => t.is !== "heap")) expect(Math.abs(t.low - ground(t.at[0], t.at[1])), t.id).toBeLessThan(.6); expect(Math.min(...low)).toBeLessThan(-15);
});
test("a vehicle stops before the plant, on its road and off it, forwards and backwards, and drives under a belt that hangs high", () => {
  const { solid } = new Plant(file as unknown as PlantFile, async () => 0), crusher = things.find((t) => t.id === "S45")!; for (const t of things) expect(Math.min(...solid.map((p) => far(p, t.at))), t.id).toBeLessThan(Math.hypot(t.size[0], t.size[1]) / 2 + .01); expect(solid.filter((p) => far(p, crusher.at) < 12).length).toBeGreaterThan(30);
  const high = inWay({ id: "t", from: [0, 0, 1], to: [50, 0, 11] }, () => 0, [[30, 0]]); expect(Math.max(...high.filter(([x]) => x !== 30).map(([x]) => x))).toBeWithin(12, 18); expect(high).toContainEqual([30, 0]);
  const way = { id: 1, from: 0, long: 0, kind: "residential", surface: "asphalt", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, low: true, line: Int32Array.from([0, 3000, 30000, 3000]) } as unknown as Way, R = network(); addRoads(R, parcelOf(0, 0, [way]));
  const S = street.begin({ roads: R, seed: "t", cars: 0, things: [{ id: "me", at: { east: 150, north: 30, yaw: 0 }, length: 5, width: 2 }] }), at = (out: Out) => out.rows[0]![1], first = at(S.step([], [])), wall = [-20, 25].flatMap((x) => [-3, -1.6, -.2, 1.2, 2.6].map((y) => ({ at: { east: first.east + x, north: first.north + y, yaw: 0 }, long: .7, width: .7, speed: 0, foot: "road" as const })));
  let out = S.step([], wall); for (let k = 0; k < 200; k++) out = S.step([{ thing: "me", levers: { steer: 0, go: 1 } }], wall); expect(first.east + 25 - at(out).east - 2.5).toBeWithin(.2, 5);      // it never left its lane
  for (let k = 0; k < 150; k++) out = S.step([{ thing: "me", levers: { steer: 0, go: -1 } }], wall); expect(at(out).east - 2.5 - (first.east - 20)).toBeWithin(.2, 1.5); for (let k = 0; k < 200; k++) out = S.step([{ thing: "me", levers: { steer: 0, go: 1 } }], wall); expect(first.east + 25 - at(out).east - 2.5).toBeWithin(.2, 1.5);
});
test("the stone falls where the next one takes it: into the hopper of a belt or the feed box of a screen, and down a chute steep enough", () => {
  const thing = (id: string) => things.find((t) => t.id === id)!, thrown = belts.filter((b) => b.into), led = belts.filter((b) => b.fed); expect([thrown.length, led.length]).toEqual([13, 13]);
  for (const b of thrown) {
    const t = thing(b.into!), at = falls(b); if (t?.is === "house") { const [dx, dy] = [at[0] - t.at[0], at[1] - t.at[1]], c = Math.cos(t.yaw), s = Math.sin(t.yaw); expect(Math.abs(dx * c + dy * s), b.id).toBeLessThan(t.size[0] / 2); expect(Math.abs(dy * c - dx * s), b.id).toBeLessThan(t.size[1] / 2); continue; }
    const to = t ? takes(t) : hopper(belt(b.into!)); expect(far(at, to), `${b.id} into ${b.into}`).toBeLessThan(.15); expect(at[2] - to[2], `${b.id} into ${b.into}`).toBeWithin(0, 3);
  }
  for (const h of things.filter((t) => t.is === "heap")) { const b = belts.find((b) => far(falls(b), h.at) < .2)!; expect(b, h.id).toBeDefined(); expect(h.low + h.size[2], h.id).toBeLessThan(falls(b)[2]); }
  for (const b of led) { const to = hopper(b), at = gives(thing(b.fed!), to), beside = far(at, to); expect(at[2] - to[2], `${b.fed} to ${b.id}`).toBeGreaterThan(.45 * beside); expect(beside, `${b.fed} to ${b.id}`).toBeLessThan(4.5); }
  for (const b of belts.filter((b) => b.bend === "to" || b.bend === "both")) expect(belts.some((x) => (x.bend === "from" || x.bend === "both") && x.from.every((v, i) => v === b.to[i]))).toBe(true);
});
test("where the exercise is played, the long belt and the boulders stay inside the walls that stand there already", () => {
  const { walls } = ground as unknown as { walls: { x: number; y: number; turn: number; long: number; wide: number; from: number; to: number }[] };
  /** How far a point lies out of a wall, along it and across it; less than nothing: inside. */
  const out = (w: (typeof walls)[number], x: number, y: number) => { const a = w.turn * Math.PI / 180, [dx, dy] = [x - w.x, y - w.y]; return [Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) - w.long / 2, Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) - w.wide / 2] as const; };
  // the belt with its cord is 1.1 m wide, and the cord runs 0.15 m over it
  const c = belt("C0"), long = far(c.from, c.to), [ux, uy] = [(c.to[0] - c.from[0]) / long, (c.to[1] - c.from[1]) / long], met = new Set<number>();
  for (let s = 0; s <= long; s += .5) for (const side of [-.55, .55]) { const x = c.from[0] + ux * s - uy * side, y = c.from[1] + uy * s + ux * side, high = c.from[2] + (c.to[2] - c.from[2]) * s / long + .15; walls.slice(14, 23).forEach((w, i) => { const [a, b] = out(w, x, y); if (a > 0) return; met.add(i); expect(b, `at ${x.toFixed(1)}, ${y.toFixed(1)}`).toBeLessThan(.02); expect(high).toBeLessThan(w.to + .02); }); }
  expect(met.size).toBe(9);
  for (const w of walls.slice(23, 26)) { const t = things.find((t) => far(t.at, [w.x, w.y]) < .5)!; expect(t.is).toBe("rocks"); expect(t.size[0]).toBeLessThan(w.long + .11); expect(t.size[1]).toBeLessThan(w.wide + .11); expect(t.low + t.size[2] * .8).toBeLessThan(w.to + .01); }
});
test("nothing of it stands where the truck drives and tips", () => { for (const free of [[36, 47], [14, 23], [17, 36], [25, 41]]) { for (const t of things) expect(far(t.at, free), t.id).toBeGreaterThan(20); for (const b of belts) for (let k = 0; k <= 20; k++) expect(far([b.from[0] + (b.to[0] - b.from[0]) * k / 20, b.from[1] + (b.to[1] - b.from[1]) * k / 20], free), b.id).toBeGreaterThan(20); } });
