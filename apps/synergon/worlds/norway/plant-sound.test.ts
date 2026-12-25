// What is heard of the quarry's plant: louder the nearer, from the side where it stands, nothing far away, and never more than a loudspeaker can.
import { expect, test } from "bun:test"; import { heard, noises, type Noise } from "./plant-sound.ts"; import type { PlantFile } from "./plant.ts"; import file from "./places/halden-quarry-plant.json";
const one: Noise[] = [{ kind: "crush", from: [0, 0, 0], to: [0, 0, 0] }], all = noises(file as unknown as PlantFile), dB = (a: number, b: number) => 20 * Math.log10(a / b);
test("twice as far is six decibels less, and beyond its reach nothing is left", () => { const at = (d: number) => heard(one, [0, -d, 0], [0, 1]).crush.loud; expect(dB(at(10), at(20))).toBeCloseTo(6.02, 1); expect(at(1)).toBe(at(4)); expect(at(449)).toBeGreaterThan(0); expect(at(451)).toBe(0); });
test("it comes from the side where it stands", () => { const side = (ahead: [number, number]) => heard(one, [0, -20, 0], ahead).crush.side; expect(side([0, 1])).toBeCloseTo(0, 9); expect(side([1, 0])).toBeCloseTo(-1, 9); expect(side([-1, 0])).toBeCloseTo(1, 9); });
test("a belt is as loud all along it", () => { const belt: Noise[] = [{ kind: "run", from: [0, 0, 0], to: [100, 0, 0] }], at = (x: number) => heard(belt, [x, 10, 0], [0, 1]).run.loud; expect(at(50)).toBeCloseTo(at(5), 9); expect(at(120)).toBeLessThan(at(100)); });
test("belts that stand still are silent, huts and boulders too; nowhere in the plant is it louder than a loudspeaker can: played out, its highest peak is 2.8 times this", () => {
  expect(all.filter((n) => n.kind === "run").length).toBe(file.belts.filter((b) => !("empty" in b)).length); expect(all.filter((n) => n.kind === "crush").length).toBe(3);
  let most = 0; for (let x = -200; x < 400; x += 6) for (let y = -260; y < 380; y += 6) { const is = heard(all, [x, y, 2], [0, 1]); most = Math.max(most, Math.hypot(is.crush.loud, is.shake.loud, is.run.loud)); } expect(most).toBeWithin(.1, 1 / 2.8);
});
