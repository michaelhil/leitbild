// On what a part of a special place stands as the eye comes nearer (standing.ts): the far land, then the ground of a square.
import { expect, test } from "bun:test"; import * as THREE from "three"; import type { Country } from "./country.ts"; import { Shown, Standing, type Part } from "./standing.ts";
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
test("while the first picture is held back, what stands round the eye is asked for and nothing farther off; the page is told once it is there", async () => {
  const asked: string[] = [], was = globalThis.fetch, file = (at: number) => JSON.stringify({ format: "scene/1", id: "place", label: "Place", place: { lon: 10, lat: 60 }, conditions: {}, types: {}, parts: { quay: { is: "quay", label: "Quay", at: { pos: [0, at, 0] } } } });
  const { toGrid, anchorAt } = await import("../../packages/ground/anchor.ts"), [e, n] = toGrid(anchorAt(10, 60), 0, 0);
  globalThis.fetch = (async (u: string | URL | Request) => { const url = String(u instanceof Request ? u.url : u); asked.push(url.split("/").at(-1)!); return url.endsWith("near.json") ? new Response(file(20)) : url.endsWith("far.json") ? new Response(file(900)) : url.endsWith("catalog") ? new Response(JSON.stringify({ releases: [] })) : new Response(null, { status: 404 }); }) as typeof fetch;
  try {
    const box = (from: number) => { const a = 60 + from / 111_400, b = a + .001; return [[9.999, a], [10.001, a], [10.001, b], [9.999, b]]; }, entry = (name: string, from: number) => ({ name, outline: box(from), reach: 3000, sets: { base: `${name}.json` } });
    const country = { into: (x: number, y: number) => [x - e, n - y], out: (x: number, z: number) => [x + e, n - z], height: () => 2, surface: () => 0, stand: () => 2, horizon: undefined } as unknown as Country;
    const s = new Standing(new THREE.Scene(), country, {}, () => {}, { near: entry("near", 0), far: entry("far", 880) } as never), eye = new THREE.Vector3(0, 2, 0), quiet = console.warn; console.warn = () => {};
    s.step(eye, true); expect(s.settled).toBe(false); expect(asked).toEqual(["near.json"]);
    for (let k = 0; !s.settled && k < 100; k++) { await Bun.sleep(5); s.step(eye, true); } expect(s.settled).toBe(true); expect(asked).toEqual(["near.json", "catalog"]);   // the library has no quay: it is said, and nobody waits for it
    s.step(eye, false); expect(s.settled).toBe(false); expect(asked).toEqual(["near.json", "catalog", "far.json"]); console.warn = quiet;
  } finally { globalThis.fetch = was; }
});
