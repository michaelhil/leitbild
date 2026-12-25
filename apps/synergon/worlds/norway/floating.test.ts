import { expect, test } from "bun:test"; import { Floating, yawOf } from "./floating.ts"; import { placesIn, shoreIn } from "./track.ts"; import type { Vehicle } from "./vehicle.ts"; import type { World } from "./world.ts";
import { national } from "../../packages/ground/frame.ts";

const AT = [10.57, 59.41] as const, [E, N] = national(...AT), M = 1 / 111_400;   // degrees of latitude in a metre
/** A ship of 100 m the same at both ends, its middle 5 m ahead of its origin, that keeps where it was put. */
const ship = (back = true) => { const put = { at: [0, 0, 0], yaw: 0 }; return { put, car: { length: 100, mid: 5, look: () => false, eye: [2, -1, 20], ...(back ? { back: [-3, 1.5, 22] } : {}), put(at: number[], yaw: number) { Object.assign(put, { at, yaw }); }, at: ([x, y, z]: number[]) => [x, z, -y!] } as unknown as Vehicle }; };
const world = (sea: number | null = .4) => ({ camera: { position: { x: 0, y: 0, z: 0 } }, country: { into: (e: number, n: number) => [e - E, N - n], height: () => sea === null ? undefined : -20, surface: () => sea ?? undefined, horizon: { under: () => -3 } } }) as unknown as World;
const sails = (metres: number, heading: number, words = 8, astern = false) => { const f = new Floating(), s = ship(); f.car = s.car; for (let k = 0; k < words; k++) f.hear({ id: "a", at: [AT[0], AT[1] + k * metres * M], when: k * 1000, heading, floats: true, astern }); return { f, s }; };

test("a heading counts from true north, the grid's own north lies nearly four degrees off here", () => { const off = (yawOf(AT, 0) - Math.PI / 2) * 180 / Math.PI; expect(Math.abs(off)).toBeCloseTo((15 - AT[0]) * Math.sin(AT[1] * Math.PI / 180), 1); const [e, n] = national(AT[0], AT[1] + .01); expect(yawOf(AT, 0)).toBeCloseTo(Math.atan2(n - N, e - E), 4); });
test("it goes evenly between the words, floats on the water with its middle where it was told to be, and points as it was told", () => {
  const { f, s } = sails(8, 0), w = world(), at = (t: number) => { f.step(w, .016, t); return f.at.north; }; const a = at(3000), b = at(3100), c = at(3200); expect(b - a).toBeCloseTo(.8, 1); expect(c - b).toBeCloseTo(b - a, 3);
  expect(s.put.at[1]).toBe(.4); expect(s.put.yaw).toBeCloseTo(yawOf(AT, 0), 6); expect(Math.hypot(s.put.at[0]! + 5 * Math.cos(s.put.yaw) - (f.at.east - E), -s.put.at[2]! + 5 * Math.sin(s.put.yaw) - (f.at.north - N))).toBeCloseTo(0, 6);
  const far = sails(8, 0); far.f.step(world(null), .016, 3300); expect(far.s.put.at[1]).toBe(-3);   // on the far sea, where no square stands
});
test("stern first its other end leads: seen from the seat that looks that way, and the eye behind goes round it, not over it at once", () => {
  const ahead = sails(8, 0).f, back = sails(8, 180, 8, true).f, w = world(); ahead.step(w, .016, 3000); expect(ahead.seen!.eye).toEqual([2, -1, 20]); expect(ahead.seen!.mid).toBe(5);
  back.step(w, .016, 3000); const s = back.seen!; expect(s.eye).toEqual([3, -1.5, 22]); expect(s.mid).toBe(-5); expect(s.at([10, 0, 0])).toEqual([-10, 0, 0]); expect(Math.cos(back.yaw! - yawOf(AT, 0))).toBeCloseTo(1, 5);
  const one = sails(8, 180, 8, true).f; one.car = ship(false).car; one.step(w, .016, 3000); expect(one.seen!.mid).toBe(5);   // a boat with one helm that goes astern
  // it lies, having come bow first, and then leaves stern first
  const f = sails(-8, 180, 5).f; for (let k = 0; k < 30; k++) f.step(w, .1, 7000 + k); const lay = f.yaw!; for (let k = 0; k < 4; k++) f.hear({ id: "a", at: [AT[0], AT[1] + (-32 + (k + 1) * 8) * M], when: 120_000 + k * 1000, heading: 180, floats: true, astern: true });
  f.step(w, .1, 118_000); expect(f.seen!.mid).toBe(5); f.step(w, .1, 121_500); expect(f.seen!.mid).toBe(-5); expect(Math.abs(f.yaw! - lay)).toBeLessThan(.4); for (let k = 0; k < 100; k++) f.step(w, .1, 121_500); expect(Math.abs(Math.cos(f.yaw! - lay) + 1)).toBeLessThan(1e-3);
});
test("a silence is a stand, and a word from far off puts it there", () => {
  const { f } = sails(8, 0, 3), north = (t: number) => f.spot(t)[1] - N; f.hear({ id: "a", at: [AT[0], AT[1] + 24 * M], when: 122_000, heading: 0, floats: true }); expect(north(100_000)).toBeCloseTo(north(5000), 6); expect(north(124_000) - north(100_000)).toBeCloseTo(8, 0);
  f.hear({ id: "a", at: [AT[0], AT[1] + .1], when: 123_000, heading: 0, floats: true }); expect(north(100_000)).toBeCloseTo(north(130_000), 6); expect(f.arrived(123_000)).toBe(true);
});
test("not heard of for a minute while it sailed, it is put where it has come to and does not dash there", () => { const { f } = sails(8, 0, 5), tell = (when: number, m: number) => f.hear({ id: "a", at: [AT[0], AT[1] + m * M], when, heading: 0, floats: true, speed: 8 }); tell(64_000, 512); const n = (t: number) => f.spot(t)[1]; expect(n(62_000)).toBeCloseTo(n(64_000), 6); tell(65_000, 520); expect(n(66_000) - n(63_000)).toBeCloseTo(8, 0); });
test("a turn through north goes the short way", () => { const f = new Floating(), s = ship(); f.car = s.car; [350, 355, 0, 5, 10].forEach((heading, k) => f.hear({ id: "a", at: [AT[0], AT[1] + k * 8 * M], when: k * 1000, heading, floats: true })); f.step(world(), .016, 2000); expect(Math.cos(s.put.yaw - yawOf(AT, 0))).toBeCloseTo(1, 4); });
test("told ten times a second it still goes evenly, though it is drawn far behind the last word", () => { const f = new Floating(); for (let k = 0; k < 100; k++) f.hear({ id: "a", at: [AT[0], AT[1] + k * 50 * M], when: k * 100, heading: 0, floats: true }); const n = (t: number) => f.spot(t)[1]; expect(n(7500) - n(7400)).toBeCloseTo(n(7600) - n(7500), 1); expect(n(7500) - n(7400)).toBeGreaterThan(45); });
test("without a model of its own nothing is drawn, no other vehicle in its place", async () => { const f = new Floating(); f.hear({ id: "a", at: AT, when: 1, floats: true }); expect(await f.load()).toBeUndefined(); });
test("its size says how far off it is seen", () => { const { f } = sails(8, 0); expect([f.near(world(), 0, 0, 14_000), f.near(world(null), 0, 0, 14_000), f.near(world(), 0, 0, 16_000)]).toEqual([true, true, false]); });
test("what a message says of a vessel and of the shore", () => {
  const v = { id: "f", at: AT, when: 5, floats: true, heading: 149.3, model: "double-ended-car-ferry" }; expect(placesIn({ type: "set", vehicles: [v, { ...v, heading: 400 }, { ...v, floats: 1 }] })).toEqual([{ ...v, flies: false }, { id: "f", at: AT, when: 5, floats: true, model: v.model, flies: false }, { id: "f", at: AT, when: 5, heading: 149.3, model: v.model, flies: false }]);
  expect(shoreIn({ eye: { from: "shore", at: AT, vehicle: "f" } })).toEqual({ at: AT, vehicle: "f" }); expect([shoreIn({ eye: { from: "shore", vehicle: "f" } }), shoreIn({ eye: { from: "seat", vehicle: "f" } }), shoreIn({})]).toEqual([undefined, undefined, undefined]);
});
