import { expect, test } from "bun:test"; import { Chase } from "./chase.ts"; import type { Vehicle } from "./vehicle.ts"; import type { World } from "./world.ts";

/** A vehicle at the origin that points east (x), and flat ground under it. */
const car = (length: number) => ({ length, mid: 0, eye: [1, .5, 2], at: ([x, y, z]: number[]) => [x, z, -y!] }) as unknown as Vehicle, world = { country: { height: () => 0 } } as unknown as World;
const hands = (look: [number, number] = [0, 0], at: Record<string, number> = {}) => ({ look, at }) as never, far = (c: Chase, v: Vehicle, h = hands()) => { const { eye } = c.step(world, .02, v, 0, h); return { eye, m: Math.hypot(eye[0], eye[1] - 1.4, eye[2]) }; };
test("it begins behind the vehicle, a little over it, and looks at it", () => { const c = new Chase(), { eye, aim } = c.step(world, .02, car(6), 0, hands()); expect(eye[0]).toBeCloseTo(-11 * Math.cos(.19), 3); expect(eye[2]).toBeCloseTo(0, 6); expect(eye[1]).toBeGreaterThan(3); expect((aim[1] - eye[1]) / (aim[0] - eye[0])).toBeCloseTo((1.4 - eye[1]) / -eye[0], 3); });
test("it goes round, up to over it, and never into the ground", () => {
  const c = new Chase(), v = car(6); far(c, v, hands([Math.PI / 2, 0])); expect(far(c, v).eye[0]).toBeCloseTo(0, 1); for (let k = 0; k < 50; k++) far(c, v, hands([0, -.1])); expect(far(c, v).eye[1]).toBeGreaterThan(11); for (let k = 0; k < 90; k++) far(c, v, hands([0, .1])); expect(far(c, v).eye[1]).toBeGreaterThanOrEqual(1);
});
test("nearer and farther: from just clear of the vehicle to as far as its size allows; nothing to set from the seat", () => {
  const c = new Chase(), v = car(6); expect(c.zoom(v)).toBeGreaterThan(0); expect(c.zoom(v, 0)).toBe(0); expect(far(c, v).m).toBeCloseTo(6, 3); expect(c.zoom(v, 1)).toBeCloseTo(1, 6); expect(far(c, v).m).toBeCloseTo(60, 3); expect(c.zoom(v, .5)).toBeCloseTo(.5, 6); const d = new Chase(), small = car(1.5); d.zoom(small, 1); expect(far(d, small).m).toBeLessThan(16); c.view(); expect(c.zoom(v)).toBeUndefined(); c.view(); expect(c.zoom(v)).toBeCloseTo(.5, 6);
});
test("a look from the seat comes back by itself, not while it is held; one from behind stays until the vehicle is driven on; a new drive looks straight ahead", () => {
  const v = car(6), turned = (c: Chase, h = hands()) => { const { eye, aim } = c.step(world, .05, v, 0, h); return Math.atan2(aim[2] - eye[2], aim[0] - eye[0]); }, held = { look: [0, 0], at: {}, held: true } as never, seat = new Chase(false), at = turned(seat, hands([.8, 0])); expect(Math.abs(at)).toBeCloseTo(.8, 2);
  for (let k = 0; k < 100; k++) turned(seat, held); expect(turned(seat, held)).toBeCloseTo(at, 5); for (let k = 0; k < 80; k++) turned(seat); expect(turned(seat)).toBeCloseTo(0, 2);
  const behind = new Chase(), was = turned(behind, hands([.8, 0])); for (let k = 0; k < 80; k++) turned(behind); expect(turned(behind)).toBeCloseTo(was, 5);
  for (let k = 0; k < 80; k++) behind.step(world, .05, v, 0, hands(), 10); expect(Math.abs(turned(behind))).toBeLessThan(Math.abs(was) / 4); turned(behind, hands([.8, 0])); behind.ahead(); expect(turned(behind)).toBeCloseTo(turned(new Chase()), 5);
});
test("the look goes aside for as long as its stick is held, and comes back", () => { const c = new Chase(), v = car(6), aside = (h = hands()) => { const { eye, aim } = c.step(world, .05, v, 0, h); return Math.atan2(aim[2] - eye[2], aim[0] - eye[0]); }; for (let k = 0; k < 60; k++) aside(hands([0, 0], { aside: 1 })); expect(aside(hands([0, 0], { aside: 1 }))).toBeCloseTo(1.1, 2); for (let k = 0; k < 60; k++) aside(); expect(aside()).toBeCloseTo(0, 2); });
