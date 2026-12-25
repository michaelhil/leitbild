// On what a part of a special place stands as the eye comes nearer (standing.ts): the far land, then the ground of a square.
import { expect, test } from "bun:test"; import * as THREE from "three"; import type { Country } from "./country.ts"; import { Shown, type Part } from "./standing.ts";
/** A tower at the middle, 10 m half across, in a country whose square is at 4 m once `square` says so and whose far land has its foot at 1 m; `mounted`: 30 m up on something else there. */
const made = (more: Partial<Part> = {}) => {
  const at = { square: false, land: true }, country = { into: (e: number, n: number) => [e, -n], height: () => at.square ? 4 : undefined, surface: () => undefined, stand: () => 4, get horizon() { return at.land ? { under: () => 1 } : undefined; } } as unknown as Country;
  const s = new Shown({ id: "tower", by: "tower", is: "tower", e: 0, n: 0, foot: [0, 0], up: 0, yaw: 0, set: {}, ...more } as Part); s.units = [{ e: 0, n: 0, up: more.up ?? 0 }]; s.half = 10; const from = (far: number) => s.ground(country, new THREE.Vector3(far, 2, 0)), y = () => s.units[0]!.y; return { s, at, from, y };
};
test("far off it stands on the far land; it moves to the ground of its square by less than anybody sees, and is at rest there; and back", () => {
  const { s, at, from, y } = made(); from(1500); expect(y()).toBe(1); expect(s.whole).toBe(true);
  at.square = true; from(1000); expect(y()).toBe(1); expect(s.whole).toBe(false); let n = 0; for (let before = y()!; !s.whole; before = y()!) { s.ease(1000); expect(y()! - before).toBeGreaterThan(0); expect((y()! - before) / 1000).toBeLessThan(1.01e-4); if (++n > 100) throw new Error("it never comes to rest"); } expect(y()).toBe(4); expect(n).toBeLessThan(60);
  at.square = false; from(1100); s.ease(1100); expect(y()).toBeLessThan(4); expect(y()).toBeGreaterThan(3.8);
});
test("near by it waits for the ground of its square, which is on its way, and stands on it at once; with neither it does not stand", () => {
  const { s, at, from, y } = made(); from(300); expect(s.stands).toBe(false); at.square = true; from(300); expect(y()).toBe(4); expect(s.whole).toBe(true); const none = made(); none.at.land = false; none.from(1500); expect(none.s.stands).toBe(false);
});
test("what stands on something else goes with its foot; what tells its own height above the sea keeps it on both", () => {
  const on = made({ by: "roof", up: 30 }); on.from(1500); expect(on.y()).toBe(31); on.at.square = true; on.from(1000); while (!on.s.whole) on.s.ease(1000); expect(on.y()).toBe(34);
  const told = made({ sea: true, up: 12 } as Partial<Part>); told.from(1500); expect(told.y()).toBe(12); told.at.square = true; told.from(1000); expect(told.y()).toBe(12); expect(told.s.whole).toBe(true);
});
