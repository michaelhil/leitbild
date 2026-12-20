import { expect, test } from "bun:test"; import * as THREE from "three"; import { CarGenerator } from "three/addons/generators/city/CarGenerator.js";
import { bodyOf, FOOT, footOf } from "./cars.ts"; import type { P } from "./data.ts"; import { apart, outside, Room, standing, TRUNK, trunkAt, type Foot, type Stand } from "./room.ts"; import { REGION } from "./rules.ts";

const M = REGION.parked.margin, frame = { e: 255000, n: 6784000 };
/** A car of the off-roader's body at x, z, its length along z (turn 0: its width along x). */
const car = (x: number, z: number, turn = 0): Foot => footOf(x, z, turn, true, frame);
const want = (x: number, z: number, lot: number, tier = 1, turn = 0): Stand & { name: string } => ({ foot: car(x, z, turn), tier, lot, name: `${x},${z}` });

test("the margin is a rule number, and small", () => { expect(M).toBeGreaterThan(0); expect(M).toBeLessThanOrEqual(.25); });

test("a wall: a car parked nose-on stands clear of it with all of its body, not only its middle", () => {
  const wall: Foot = { c: [0, -10], u: [1, 0], hu: 6, hv: 5 }, room = new Room(M).wall(wall);   // a house whose front runs along z = -5
  // its middle 2.5 m from the front (the old test asked 1.1 m of the middle): the nose, 2.3 m ahead of it, stands clear only by the rest
  expect(room.free(car(0, -5 + 2.3 + M + .01))).toBe(true);
  expect(room.free(car(0, -5 + 2.3 + M - .02))).toBe(false);
  expect(room.free(car(0, -5 + 2.5 - .3))).toBe(false);
  // at the house's corner, turned, a rear corner reaching in by a few centimetres is enough to keep it out
  const th = Math.PI / 5, u: P = [Math.cos(th), Math.sin(th)], v: P = [-u[1], u[0]], corner = car(5.9 + .95 * u[0] + 2.3 * v[0], -5.1 + .95 * u[1] + 2.3 * v[1], th);   // its rear corner 0.1 in
  expect(corner.c[1]).toBeGreaterThan(-5 + 2.3 - .1);
  expect(apart(corner, wall)).toBeLessThan(0); expect(room.free(corner)).toBe(false);
  expect(room.free(car(6 + .95 + M + .05, -5 + 2.3 + .4))).toBe(true);
});

test("a trunk: the tree stays, the car is left out wherever its body or margin meets the trunk as drawn", () => {
  const r = trunkAt(0, 11);   // a leaf tree with a crown 11 m wide
  expect(r).toBeCloseTo(TRUNK.foot * TRUNK.small * TRUNK.scale[1] * 11, 9); expect(trunkAt(4, 3)).toBe(0);   // a clump has none
  const room = new Room(M).disc(10, 10, r);
  expect(room.free(car(10, 10 + 2.3 - .5))).toBe(false);   // through the boot, as at Lillehammer
  expect(room.free(car(10 + .95 + r + M + .01, 10))).toBe(true);
  expect(room.free(car(10 + .95 + r + M - .01, 10))).toBe(false);
  // a trunk in the next cell over is still seen
  const edge = new Room(M).disc(16.05, 3, .4); expect(edge.free(car(16.05 - .95 - .45, 3))).toBe(false);
});

test("a post: lamp posts and poles keep a car out too", () => {
  const lamp = new Room(M).disc(0, 0, .075), pole = new Room(M).disc(0, 0, .13);
  expect(lamp.free(car(0, 2.3 + .075 + M - .01))).toBe(false); expect(lamp.free(car(0, 2.3 + .075 + M + .01))).toBe(true);
  expect(pole.free(car(.95 + .13 + M - .01, 0))).toBe(false); expect(pole.free(car(.95 + .13 + M + .01, 0))).toBe(true);
});

test("another car: of two cars too near, the one that wins stands, whichever order they come in; cars side by side in bays both stand", () => {
  const room = new Room(M), a = want(0, 0, .8), b = want(1.2, 1, .3);
  expect(standing([a, b], room).map((s) => s.name)).toEqual(["0,0"]); expect(standing([b, a], room).map((s) => s.name)).toEqual(["0,0"]);
  // a car decided before (the plan's) wins over a piece's car, whatever their lots
  expect(standing([want(1.2, 1, .99, 0)], room, [a])).toHaveLength(0);
  // a car park's bays: 2.6 m apart side by side, facing rows 5.1 m apart even with the jitter of both (0.175 each way, turns of 0.02)
  const bays = [want(0, 0, .1), want(2.6, 0, .9), want(0, 5.1 - .35, .5, 1, .02), want(2.6, 5.1 - .35, .4, 1, -.02)];
  expect(standing(bays, room)).toHaveLength(4);
  // a car that gave way to a tree blocks nobody
  const tree = new Room(M).disc(-.6, -2, .3); expect(standing([want(0, 0, .9), want(1.2, 1, .1)], tree).map((s) => s.name)).toEqual(["1.2,1"]);
});

test("a car at a square's edge comes out the same from both squares, each with its own frame and its own reach", () => {
  // a chain of cars across the line x = 500 between a west and an east square, each too near the next; the west square weighs them 10 m past
  // the line, the east one 10 m past it the other way, each in its own frame (the east's 1000 m off). A tree near the line, in both halos
  const run = (lots: (x: number) => number) => {
    const xs = [494.6, 496.5, 498.4, 500.3, 502.2, 504.1, 506.0, 507.9, 509.8, 511.7], decide = (shift: number, from: number, to: number) => {
      const room = new Room(M).disc(499 - shift, 21.5, .35), all = [...xs.map((x, k) => ({ x, z: k % 2 ? 1.2 : 0 })), { x: 499, z: 20 }].filter((c) => c.x >= from && c.x <= to).map((c) => want(c.x - shift, c.z, lots(c.x)));
      return new Set(standing(all, room).map((s) => (s.foot.c[0] + shift).toFixed(1)));
    };
    const west = decide(0, -510, 510), east = decide(1000, 490, 1510);
    for (const x of [...xs, 499]) if (Math.abs(x - 500) <= 5) expect(west.has(x.toFixed(1))).toBe(east.has(x.toFixed(1)));   // each car the squares can both see round
    expect(west.has("499.0")).toBe(false); return { west, east };   // the car under the tree gives way to it
  };
  const up = run((x) => x / 1000); expect(up.east.has("511.7")).toBe(true); expect(up.west.has("498.4")).toBe(false);   // each gives way to the next east; only the last stands
  const down = run((x) => 1 - x / 1000); expect(down.west.has("494.6")).toBe(true); expect(down.east.has("496.5")).toBe(false);
});

test("the bodies' footprints are the car generator's, the mirrors left to the margin and a little more", () => {
  const made = new CarGenerator().build([{ matrix: new THREE.Matrix4(), color: 0 }, { matrix: new THREE.Matrix4(), color: 0 }] as never) as THREE.Group;
  const box = (i: number) => { const g = (made.children[i] as THREE.Mesh).geometry; g.computeBoundingBox(); return g.boundingBox!; };
  ([[0, 1, 1], [1, 1, 1], [0, .93, .91]] as const).forEach(([which, kx, kz], body) => { const b = box(which); expect(FOOT[body]![1]).toBeCloseTo(Math.max(b.max.z, -b.min.z) * kz, 2); expect(FOOT[body]![0]).toBeCloseTo(Math.min(b.max.x, .95) * kx, 2); expect(b.max.x * kx - FOOT[body]![0]).toBeLessThan(.2); });
  expect(bodyOf(0, 0, true, frame)).toBe(0); const p: P = [3.21, -7.4]; expect([1, 2]).toContain(bodyOf(...p, false, frame));
  expect(outside(car(0, 0), [0, 0])).toBeCloseTo(-.95, 6);
});
test("two cars are weighed against each other however long their bodies: the cells they are found in grow with them", () => {
  // two bodies 12 m long, their middles 8.2 m apart along a line, overlapping by 3.8 m: with cells of 8 m they lay two cells apart and both stood
  const long = (z: number, lot: number): Stand & { name: string } => ({ foot: { c: [0, z], u: [1, 0], hu: 1, hv: 6 }, tier: 1, lot, name: String(z) });
  expect(standing([long(7.9, .8), long(16.1, .3)], new Room(M)).map((s) => s.name)).toEqual(["7.9"]);
});
