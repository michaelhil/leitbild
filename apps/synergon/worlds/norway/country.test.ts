// Which squares are asked for, of which builder, and in what order (country.ts).
import { expect, test } from "bun:test"; import * as THREE from "three"; import type { Ask, Opened } from "./builder.ts"; import { Country } from "./country.ts"; import type { Far } from "./far.ts"; import type { Horizon } from "./horizon.ts"; import { RELIEF } from "./facts.ts"; import type { Growth } from "./plants.ts"; import { settings } from "./settings.ts"; import { turnOf, UNSEEN, type Pieces } from "./view.ts"; import { wayOf } from "./ways.ts"; import { roomFor } from "./world.ts";
/** A square as a builder answers, flat and empty. */
const square = (i: number, j: number) => ({ i, j, bed: { steps: new Float32Array(1), base: 0 }, relief: new Uint8Array(RELIEF * RELIEF * 4), wide: { data: new Uint16Array(4), n: 1, step: 1, x: 0, z: 0 }, water: { pos: new Float32Array(0), idx: new Uint32Array(0) }, streets: [], decks: [], ways: [], count: {}, ms: { fetched: 0, made: 0, planned: 0 } }) as unknown as Opened;
/** A visit at [east, north] with two builders; `missing`: how soon each builder's next missing piece is needed. */
const visit = (e: number, n: number, missing = [Infinity, Infinity]) => {
  const asked: [string, number][] = [], none = () => {}, pieces = { next: (by: number) => missing[by]!, framed: () => true, under: () => true, add: none, remove: none, take: none, moved: none } as unknown as Pieces, growth = { add: none, remove: none } as unknown as Growth;
  const c = new Country(new THREE.Scene(), (m: Ask, by) => { asked.push(["open" in m ? "open " + m.open.join("/") : "close" in m ? "close " + m.close.join("/") : "land" in m ? "land " + m.land : "?", by]); }, pieces, growth, new THREE.Material(), [Math.floor(e / 1000), Math.floor(n / 1000)], 2);
  const at = (e: number, n: number, frame?: THREE.Frustum) => { const [x, z] = c.into(e, n); c.update(new THREE.Vector3(x, 0, z), new THREE.Vector3(), frame); }; return { c, asked, at, missing };
};
test("two builders make one square each, the visitor's own first; whoever is done takes the next", () => {
  const { c, asked, at } = visit(5200, 7600); at(5200, 7600); expect(asked).toEqual([["open 5/7", 0], ["open 4/7", 1]]); at(5200, 7600); expect(asked).toHaveLength(2); c.hear({ opened: square(4, 7) }, 1); at(5200, 7600); expect(asked[2]).toEqual(["open 5/8", 1]);
});
test("the square somebody stands in comes first and waits for nothing; every other waits for nearer pieces, also while nobody looks yet", () => {
  const { c, asked, at, missing } = visit(5000, 7000, [0, 0]); at(5000, 7000); expect(asked).toEqual([["open 5/7", 0]]);   // on a kilometre corner, among pieces that are missing
  c.hear({ opened: square(5, 7) }, 0); at(5000, 7000); expect(asked).toHaveLength(1); missing[1] = Infinity; at(5000, 7000); expect(asked.slice(1).map(([, by]) => by)).toEqual([1]);
});
test("while somebody looks, a builder makes its missing pieces before a square that is needed later", () => {
  const all = new THREE.Frustum(...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Plane(new THREE.Vector3(...v), 1e6)) as [THREE.Plane]), { c, asked, at, missing } = visit(5500, 7500); at(5500, 7500, all); c.hear({ opened: square(5, 7) }, 0); missing[0] = 100; at(5500, 7500, all); expect(asked).toHaveLength(2); expect(c.framed).toBe(false); missing[0] = 600; at(5500, 7500, all); expect(asked).toHaveLength(3);
});
test("the squares of a place left behind are closed at their own builders, and a builder is free again once it has let go", () => {
  const { c, asked, at } = visit(5500, 7500); at(5500, 7500); at(95500, 7500); expect(asked.slice(2)).toEqual([["close 5/7", 0], [asked[1]![0].replace("open", "close"), 1]]); c.hear({ left: [5, 7] }, 0); at(95500, 7500); expect(asked.at(-1)).toEqual(["open 95/7", 0]); expect(asked).toHaveLength(5);
});
test("a car on the street over a shallow tunnel is told from one that drives in it", () => {
  const { c, at } = visit(5500, 7500); at(5500, 7500); const way = wayOf({ id: 9, kind: "residential", from: 0, long: 60000, surface: "paved", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: -1, bridge: false, tunnel: true, lit: false, round: false, closed: false, line: [20000, 50000, 80000, 50000], heights: [1000, 1000] }, 5, 7);
  c.hear({ opened: { ...square(5, 7), ways: [way] } }, 0); const [x, z] = c.into(5500, 7500), car = (y: number, aside = 0) => { const p = { x, y, z: z + aside }; return [c.inTube(p), c.overTube(p)]; };
  expect(car(10)).toEqual([true, false]); expect(car(14.5)).toEqual([true, true]);   // on its floor, and on the street that the vault nearly touches
  expect(car(18)).toEqual([false, false]); expect(car(14.5, 9)).toEqual([false, false]);   // well over it, and beside it
});
test("a file that stays without an answer is named until all have come", () => { const { c } = visit(5500, 7500); c.hear({ vain: "x (gone)" }, 1); expect(c.waits).toBe("x (gone)"); c.hear({ vain: undefined }, 1); expect(c.waits).toBeUndefined(); });
test("what lies in the picture goes before all that does not, however near", () => { const none = new THREE.Frustum(...[0, 0, 0, 0, 0, 0].map(() => new THREE.Plane(new THREE.Vector3(1, 0, 0), -1e6)) as [THREE.Plane]); expect(turnOf(10, none, 0, 0, 125, 0)).toBe(UNSEEN + 10); expect(turnOf(900, undefined, 0, 0, 125, 0)).toBe(900); });
test("the first picture waits only for the squares in view nearer than its reach (`within`); `framed` waits for the whole reach", () => {
  const all = new THREE.Frustum(...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Plane(new THREE.Vector3(...v), 1e6)) as [THREE.Plane]), { c, at } = visit(5500, 7500);
  at(5500, 7500, all); expect(c.within(400)).toBe(false); c.hear({ opened: square(5, 7) }, 0); at(5500, 7500, all);   // the visitor's own square stands; its neighbours, 500 m off, do not
  expect(c.within(400)).toBe(true); expect(c.within(600)).toBe(false); expect(c.framed).toBe(false);
});
test("before the first picture only the first builders make squares; the others join when somebody looks", () => {
  const { c, asked, at } = visit(5500, 7500), had = settings.firstBuilders, all = new THREE.Frustum(...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Plane(new THREE.Vector3(...v), 1e6)) as [THREE.Plane]);
  try { settings.firstBuilders = 1; at(5500, 7500); at(5500, 7500); expect(asked).toEqual([["open 5/7", 0]]); at(5500, 7500, all); expect(asked.map(([, by]) => by)).toEqual([0, 1]); expect(c.waits).toBeUndefined(); } finally { settings.firstBuilders = had; }
});
test("a computer has room for one builder with few cores, three with eight, and more only from twelve", () => { expect([2, 4, 8, 10, 12, 32].map(roomFor)).toEqual([1, 2, 3, 3, 8, 28]); });
test("the far land is one builder's work, before its first square; it is made anew only far from its middle, and never for two places at once", () => {
  const { c, asked, at } = visit(5200, 7600); let mid = [0, 0]; const horizon = c.horizon = { round: (e: number, n: number, most: number) => Math.hypot(e - mid[0]!, n - mid[1]!) < most, take: ({ at }: Far) => { mid = at; }, lay: () => {} } as unknown as Horizon;
  at(5200, 7600); expect(asked).toEqual([["land 5200,7600", 1], ["open 5/7", 0]]); at(5200, 7600); expect(asked).toHaveLength(2); expect(c.settled).toBe(false);
  c.hear({ land: { at: [5200, 7600] } as Far }, 1); at(5200, 7600); expect(asked[2]).toEqual(["open 4/7", 1]); c.hear({ opened: square(4, 7) }, 1); at(6200, 7600); expect(asked.at(-1)![0]).toMatch(/^open/); c.hear({ opened: square(...asked.at(-1)![0].slice(5).split("/").map(Number) as [number, number]) }, 1); c.hear({ opened: square(5, 7) }, 0); at(8900, 7600); expect(asked.slice(-2).map(([m]) => m)).toEqual(["land 8900,7600", "open 8/7"]); expect(horizon).toBe(c.horizon!);
});
test("a far land that cannot be made is said and not asked for again at once; the squares come all the same", () => {
  const { c, asked, at } = visit(5200, 7600), warn = console.warn, said: string[] = []; c.horizon = { round: () => false } as unknown as Horizon; console.warn = (m: string) => { said.push(m); };
  try { at(5200, 7600); c.hear({ land: "no heights" }, 1); at(5200, 7600); expect(said).toEqual(["far land: no heights"]); expect(asked.at(-1)).toEqual(["open 4/7", 1]); expect(c.failed).toBeUndefined(); } finally { console.warn = warn; }
});
test("a builder that is alone makes the square somebody stands in before the far land", () => {
  const { c, asked, at } = visit(5200, 7600), had = settings.firstBuilders; c.horizon = { round: () => false } as unknown as Horizon; (c as unknown as { making: unknown[] }).making.length = 1; at(5200, 7600); expect(asked).toEqual([["open 5/7", 0]]); c.hear({ opened: square(5, 7) }, 0); at(5200, 7600); expect(asked.at(-1)).toEqual(["land 5200,7600", 0]); expect(settings.firstBuilders).toBe(had);
});
