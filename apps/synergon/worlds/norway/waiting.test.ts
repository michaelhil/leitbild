import { expect, test } from "bun:test"; import { lonLat, mercator } from "../../packages/ground/frame.ts"; import { Course, inside, type Laid } from "./course.ts"; import { Crowd, waitingOn, type Door } from "./waiting.ts";
/** A floor along the x axis, boarded from its south side, or from both. */
const floor = (long: number, wide: number, both = false, id = "a"): Laid => { const xs = Array.from({ length: long / 5 + 1 }, (_, k) => k * 5), ring: Laid["ring"] = [...xs.map((x): Laid["ring"][number] => [x, 0, 10 + x / 100]), ...xs.toReversed().map((x): Laid["ring"][number] => [x, wide, 10 + x / 100])]; return { id, ring, edge: ring.map((p) => both || p[1] === 0), box: [0, 0, long, wide] }; };
test("people wait on a floor behind the white line, clear of its borders and of each other, as high as its top, and always the same ones", () => {
  for (const both of [false, true]) for (let k = 0; k < 40; k++) { const f = floor(150, 5, both, "floor " + k), all = waitingOn(f); expect(all.length).toBeGreaterThanOrEqual(3); expect(all.length).toBeLessThanOrEqual(16); expect(waitingOn(f)).toEqual(all);
    for (const [i, w] of all.entries()) { expect(inside(w.e, w.n, f.ring)).toBe(true); expect(w.n).toBeGreaterThan(1.3); if (both) expect(w.n).toBeLessThan(3.7); expect(w.h).toBeCloseTo(10 + w.e / 100, 1); for (const o of all.slice(i + 1)) expect(Math.hypot(o.e - w.e, o.n - w.n)).toBeGreaterThan(.8); } }
  expect(waitingOn(floor(150, 5, false, "b"))).not.toEqual(waitingOn(floor(150, 5, false, "c")));
});
test("who waits alone looks towards the track, within a right angle; nobody waits on a floor too short, too narrow or with no edge to board from", () => {
  let many = 0; for (let k = 0; k < 40; k++) { const all = waitingOn(floor(150, 5, false, "floor " + k)), alone = all.filter((w) => all.every((o) => o === w || Math.hypot(o.e - w.e, o.n - w.n) > .9)); many += alone.length; for (const w of alone) expect(Math.sin(w.yaw)).toBeLessThan(0); }
  expect(many).toBeGreaterThan(60); expect(waitingOn(floor(15, 5))).toEqual([]); expect(waitingOn(floor(150, 1.5))).toEqual([]); expect(waitingOn({ ...floor(150, 5), edge: floor(150, 5).edge.map(() => false) })).toEqual([]);
});
/** A straight track to the north, 40 m up, with a floor to its right, and a train's ten doors along it. */
const E = 250_000, N0 = 6_550_000, course = new Course({ tracks: { a: { long: 500, at: Array.from({ length: 101 }, (_, i) => [...lonLat(...mercator(E, N0 + i * 5)), 40]).flat() } }, spans: [], masts: [], gates: [] });
const beside = (id: string): Laid => { const s = [course.spot("a", 100), course.spot("a", 300)] as const, wide = 6, at = (k: 0 | 1, off: number): Laid["ring"][number] => [s[k].e + s[k].dn * off, s[k].n - s[k].de * off, 40.17 + .76], ring = [at(0, 1.7), at(1, 1.7), at(1, 1.7 + wide), at(0, 1.7 + wide)].reverse(), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); return { id, ring, edge: ring.map((p) => Math.hypot(p[0] - s[0].e, p[1] - s[0].n) < 1.8 || Math.hypot(p[0] - s[1].e, p[1] - s[1].n) < 1.8), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; };
const doors = (floor: Laid): Door[] => [10, 18, 26, 36, 51, 61, 69, 79, 87, 95].map((back) => ({ track: "a", m: 250 - back, side: 1, floor })), run = (c: Crowd, seconds: number, each?: () => void) => { for (let k = 0; k < seconds * 20; k++) { c.step(.05); each?.(); } };
test("when a train's doors open those who get off come first and walk away along the floor, those near by get on one after another, and all of it is over well within a stop of a minute", () => {
  let on = 0, off = 0; for (let k = 0; k < 20; k++) {
    const floor = beside("floor " + k), c = new Crowd(course, floor), before = c.all.length; expect(before).toBeGreaterThan(2); run(c, 5); expect(c.moved).toBe(false); c.open("t", doors(floor), 3); const got = c.all.filter((p) => p.ends === "off"), goes = c.all.filter((p) => p.ends === "on"); on += goes.length; off += got.length;
    const start = c.all.map((p) => [p.e, p.n] as const); run(c, 2.9); for (const p of got) expect(p.gone).toBe(0); expect(start).toHaveLength(c.all.length);
    run(c, 42, () => { for (const p of c.all) { const { off: far } = course.near(p.e, p.n, 20)!; expect(far).toBeLessThan(7.8); expect(p.h).toBeWithin(39.9, 41); } }); expect(c.all.filter((p) => p.ends === "on")).toHaveLength(0); expect(c.all.length).toBeGreaterThanOrEqual(before - goes.length); run(c, 120); expect(c.all).toHaveLength(before - goes.length); c.again(); expect(c.all).toHaveLength(before - goes.length); c.shut("t"); c.again(); expect(c.all).toHaveLength(before);
  }
  expect(on).toBeGreaterThan(40); expect(off).toBeGreaterThan(40);
});
test("who is not at a door yet when it shuts stays on the floor, and nobody goes to a train on another track", () => {
  const floor = beside("floor 3"), c = new Crowd(course, floor), all = c.all.length; c.open("t", doors(floor), 3); const goes = c.all.filter((p) => p.ends === "on"); run(c, .5); c.shut("t"); run(c, 200); expect(c.all).toHaveLength(all); expect(goes.length).toBeGreaterThan(0); for (const p of goes) { expect(p.still).toBe(1); expect(inside(p.e, p.n, floor.ring)).toBe(true); }
  const other = new Crowd(course, floor); other.open("t", doors(floor).map((d) => ({ ...d, m: d.m + 250 })), 3); expect(other.all.filter((p) => p.ends === "on")).toEqual([]);
});
