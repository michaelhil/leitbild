// What stands beside a track, in the plan of one square made from a few facts: no lamp on its sleepers.
import { expect, test } from "bun:test";
import { setFrame, setGround } from "./data.ts"; import { nothing, type Facts, type RoadFact } from "./facts.ts"; import { make } from "./make.ts"; import { prepare } from "./squares.ts";

const way = (id: number, kind: string, north: number) => ({ id, kind, from: 0, long: 60000, surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, line: [20000, north * 100, 80000, north * 100] }) as unknown as RoadFact;
/** Flat ground in a town, with a street 500 m north of the square's south edge and what else is told. */
const planOf = async (roads: RoadFact[]) => { const f = { ...nothing(253, 6595), roads: [way(1, "tertiary", 500), ...roads] } as Facts; f.classes = f.classes.map(() => "town"); const { place, bed } = await make(f, async () => () => 5); setGround({ steps: bed, base: place.base }); setFrame(place.frame); return { place, plan: () => prepare(place) }; };

test("a street's lamps stand on both its sides, but none on a track that runs beside it", async () => {
  const lamps = async (roads: RoadFact[]) => (await planOf(roads)).plan().lamps.map(({ f }) => f.z), free = await lamps([]), side = Math.max(...free);
  expect(free.filter((z) => z > 0).length).toBeGreaterThan(3); expect(free.filter((z) => z < 0).length).toBeGreaterThan(3);
  // a track right under the lamps south of the street (z runs south, the street is at 0)
  const beside = await lamps([way(2, "rail", 500 - side)]); expect(beside.filter((z) => z > 0)).toEqual([]); expect(beside.filter((z) => z < 0)).toEqual(free.filter((z) => z < 0));
});
