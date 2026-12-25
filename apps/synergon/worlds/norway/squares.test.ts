// What stands beside a track, in the plan of one square made from a few facts: no lamp on its sleepers, no bough in a train's way; and a mapped wall as high as a place tells.
import { expect, test } from "bun:test"; import { DataUtils } from "three";
import { setFrame, setGround } from "./data.ts"; import { nothing, type Facts, type RoadFact } from "./facts.ts"; import { make } from "./make.ts"; import { prepare, square } from "./squares.ts"; import { KIND } from "./town.ts";

const way = (id: number, kind: string, north: number) => ({ id, kind, from: 0, long: 60000, surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, line: [20000, north * 100, 80000, north * 100] }) as unknown as RoadFact;
/** Flat ground in a town, with a street 500 m north of the square's south edge and what else is told. */
const planOf = async (roads: RoadFact[]) => { const f = { ...nothing(253, 6595), roads: [way(1, "tertiary", 500), ...roads] } as Facts; f.classes = f.classes.map(() => "town"); const { place, bed } = await make(f, async () => () => 5); setGround({ steps: bed, base: place.base }); setFrame(place.frame); return { place, plan: () => prepare(place) }; };

test("a street's lamps stand on both its sides, but none on a track that runs beside it", async () => {
  const lamps = async (roads: RoadFact[]) => (await planOf(roads)).plan().lamps.map(({ f }) => f.z), free = await lamps([]), side = Math.max(...free);
  expect(free.filter((z) => z > 0).length).toBeGreaterThan(3); expect(free.filter((z) => z < 0).length).toBeGreaterThan(3);
  // a track right under the lamps south of the street (z runs south, the street is at 0)
  const beside = await lamps([way(2, "rail", 500 - side)]); expect(beside.filter((z) => z > 0)).toEqual([]); expect(beside.filter((z) => z < 0)).toEqual(free.filter((z) => z < 0));
});

test("no bough reaches into a train's way: the broader the crown, the farther its trunk stands from the track; without a track all stay", async () => {
  const [free, beside] = [await planOf([]), await planOf([way(2, "rail", 600)])], [spruce, birch, leaf] = [1, 3, 4];
  /** How far from the track the trees of a row across it stand, a metre more or less each, nearest first. */
  const row = ({ place, plan }: typeof free, h: number, sp: number) => { place.low = []; place.trees = Array.from({ length: 40 }, (_, k) => [-290 + k * 14, -120 + k, h, .8, 0, sp]) as typeof place.trees; const p = plan(); return Array.from({ length: p.trees }, (_, k) => Math.abs(p.plants[k * 7 + 2]! + 100)).sort((a, b) => a - b); };
  for (const sp of [spruce, birch, leaf]) { expect(row(free, 14, sp).length).toBe(40); expect(row(free, 14, sp)[0]).toBeLessThan(1); }
  const [slim, small, broad] = [row(beside, 14, birch)[0]!, row(beside, 5, leaf)[0]!, row(beside, 20, leaf)[0]!];
  expect(slim).toBeGreaterThan(6); expect(slim).toBeLessThan(8); expect(small).toBeGreaterThan(4.5); expect(small).toBeLessThan(6.5); expect(broad).toBeGreaterThan(11); expect(broad).toBeLessThan(13.5);
}, 30_000);

test("a wall that a place tells of stands as high as told and is of steel; one of the map alone is low and of stone", async () => {
  const drawn = async (told?: { height: number; colour: string }) => { const f = { ...nothing(253, 6595), lines: [{ kind: "wall", line: [40000, 51000, 60000, 51000], ...(told ? { told } : {}) }] } as unknown as Facts, { place, bed } = await make(f, async () => () => 5); setGround({ steps: bed, base: place.base }); setFrame(place.frame); const plan = prepare(place), high = new Map<number, number>();
    for (const a of [3, 4]) for (const b of [3, 4]) { const part = square(plan, a, b, 1).parts.solid; if (!part) continue; for (let k = 0; k < part.pos.length / 3; k++) if (Math.abs(part.pos[k * 3 + 2]! + 10) < .5) { const of = DataUtils.fromHalfFloat(part.how![k * 4]!); high.set(of, Math.max(high.get(of) ?? 0, part.pos[k * 3 + 1]! - 5)); } } return high; };
  const plain = await drawn(), steel = await drawn({ height: 3.1, colour: "#6d4a36" }); expect(plain.get(KIND.granite)).toBeCloseTo(.75, 1); expect(plain.get(KIND.seam)).toBeUndefined(); expect(steel.get(KIND.seam)).toBeCloseTo(3.1, 1); expect(steel.get(KIND.granite)).toBeUndefined();
}, 30_000);
