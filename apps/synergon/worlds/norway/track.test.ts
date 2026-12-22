import { expect, test } from "bun:test"; import { seatIn, Track, type Flat } from "./track.ts";

const set = (vehicle: object, eye: object = { from: "seat", vehicle: "a" }) => ({ type: "set", eye, vehicles: [{ id: "b", at: [1, 1], when: 1 }, vehicle] });
test("the seat's vehicle is taken from a message, with its way if it has one that holds; anything else is no place", () => {
  expect(seatIn(set({ id: "a", at: [11, 59], when: 5, route: [[11, 59], [11.1, 59]], next: 1, speed: 60, flies: true, model: "m" }))).toEqual({ id: "a", at: [11, 59], when: 5, route: [[11, 59], [11.1, 59]], next: 1, speed: 60, flies: true, model: "m" });
  expect(seatIn(set({ id: "a", at: [11, 59], when: 5 }))).toEqual({ id: "a", at: [11, 59], when: 5, flies: false }); expect(seatIn(set({ id: "a", at: [11, 59], when: 5, route: [[11, 59], [11, NaN]], next: 1 }))!.route).toBeUndefined(); expect(seatIn(set({ id: "a", at: [11, 59], when: 5, route: [[11, 59]], next: 7 }))!.route).toBeUndefined();
  for (const bad of [null, "set", 7, {}, { type: "set" }, { type: "ready" }, set({ id: "c", at: [11, 59], when: 5 }), set({ id: "a", at: [11, 99], when: 5 }), set({ id: "a", at: [11, 59] }), set({ id: "a", at: ["11", 59], when: 5 }), set({ id: "a", at: [11, 59], when: 5 }, { from: "walk" }), { type: "set", eye: { from: "seat", vehicle: "a" }, vehicles: [null] }]) expect(seatIn(bad), JSON.stringify(bad)).toBeUndefined();
});

/** An L: 100 m east, then 100 m north. */ const ROUTE: Flat[] = [[0, 0], [100, 0], [100, 100]];
const onL = (d: number) => ({ at: (d <= 100 ? [d, 0] : [100, d - 100]) as Flat, route: ROUTE, next: d < 100 ? 1 : 2 });
test("between two places a vehicle goes along its route, evenly, and round its corner", () => {
  const t = new Track(); for (let k = 0; k <= 10; k++) t.add({ ...onL(k * 15), when: k * 1000 });
  for (let ms = 1500; ms <= 8500; ms += 100) { const d = t.gently(ms), p = t.at(d); expect(d).toBeCloseTo(ms * .015, 6); expect(p.at[0]).toBeCloseTo(Math.min(100, d), 6); expect(p.at[1]).toBeCloseTo(Math.max(0, d - 100), 6); }
  expect(t.at(150).way).toEqual([0, 1]); expect(t.turned).toBe(0);
});
test("it stands at its end, keeps its way there, and stopping is no jolt", () => {
  const t = new Track(); for (let k = 0; k <= 10; k++) t.add({ ...onL(k * 20), when: k * 1000 }); t.add({ at: [100, 100], when: 11_000 }); let was = t.gently(9000), v = 20; for (let ms = 9100; ms < 13_000; ms += 100) { const d = t.gently(ms), n = (d - was) * 10; expect(Math.abs(n - v)).toBeLessThan(2.6); v = n; was = d; } expect(v).toBe(0); const e = t.at(was); expect(e.at[1]).toBeCloseTo(100, 6); expect(e.way).toEqual([0, 1]);
});
test("a pause is a stop, not a creep: it goes on from where it stood in the second before it is heard again", () => {
  const t = new Track(); t.add({ ...onL(0), when: 0 }); t.add({ ...onL(15), when: 1000 }); t.add({ ...onL(30), when: 61_000 }); expect(t.gently(30_000)).toBeCloseTo(15, 6); expect(t.gently(58_000)).toBeCloseTo(15, 6); expect(t.gently(62_000)).toBeCloseTo(30, 6);
});
test("sent another way at a junction, it goes to the junction and turns there; the way it already went stays", () => {
  const t = new Track(); for (let k = 0; k <= 3; k++) t.add({ ...onL(k * 15), when: k * 1000 }); t.add({ at: [50, -10], route: [[50, 0], [50, -100]], next: 1, when: 4000 }); expect(t.turned).toBe(1); expect(t.newest!.d).toBeCloseTo(60, 6); expect(t.at(47).at).toEqual([47, 0]); expect(t.at(55).at).toEqual([50, -5]);
});
test("setting off from where it stood, near its route's first point or on it", () => {
  const t = new Track(); t.add({ at: [-8, 0], when: 0 }); expect(t.at(0).way).toBeUndefined(); t.add({ ...onL(10), when: 90_000 }); expect(t.newest!.d).toBeCloseTo(18, 6); const u = new Track(); u.add({ at: [0, 0], when: 0 }); u.add({ ...onL(120), when: 6000 }); expect(u.turned).toBe(2);   // 120 m in a second is no drive
});
test("put far off, it is there at once and its way begins anew; an older place changes nothing", () => {
  const t = new Track(); t.add({ ...onL(0), when: 0 }); t.add({ at: [5000, 0], when: 1000 }); expect(t.at(t.gently(1000)).at).toEqual([5000, 0]); expect(t.turned).toBeGreaterThan(0); const n = t.newest; t.add({ ...onL(3), when: 900 }); expect(t.newest).toEqual(n);
});
test("a long drive forgets what lies far behind and stays right", () => {
  const far: Flat[] = Array.from({ length: 2001 }, (_, k) => [k * 5, 0]), t = new Track(); for (let k = 0; k <= 600; k++) t.add({ at: [k * 15, 0], route: far, next: Math.min(2000, Math.floor(k * 3) + 1), when: k * 1000 }); expect(t.at(t.gently(598_500)).at[0]).toBeCloseTo(598.5 * 15, 4); expect((t as unknown as { line: Flat[] }).line[0]![0]).toBeGreaterThan(8800);
});
test("a quick aircraft whose place comes late is still under way; one that is told no speed was put there", () => {
  const far: Flat[] = [[0, 0], [9000, 0]], go = (speed?: number) => { const t = new Track(); for (const [x, when] of [[0, 0], [60, 1000], [160, 2600]] as const) t.add({ at: [x, 0], route: far, next: 1, when, ...(speed ? { speed } : {}) }); return t.turned; }; expect(go(60)).toBe(0); expect(go()).toBeGreaterThan(0);
});
