// The page turns the look by two levers of its own, whatever is driven: no machine may have one of the same name, or the driver's view turns with its wheel.
import { expect, test } from "bun:test"; import { SIMULATIONS } from "../../simulations/index.ts"; import { Ride } from "./ride.ts"; import { Fly, Walk } from "./visit.ts";
const LOOK = ["camera-round", "camera-up"], names = (controls: readonly { signal: string }[]) => controls.map((c) => c.signal);

test("walking, flying and riding along look round by levers that no machine has", async () => {
  for (const way of [new Walk(), new Fly(), new Ride(undefined as never, undefined as never)]) for (const n of LOOK) expect(names(way.controls)).toContain(n);
  let steered = 0; for (const s of Object.values(SIMULATIONS)) { const { controls = [] } = (await s.load()).simulation; if (controls.length) steered++; expect(names(controls).filter((n) => LOOK.includes(n))).toEqual([]); } expect(steered).toBeGreaterThan(1);
});
