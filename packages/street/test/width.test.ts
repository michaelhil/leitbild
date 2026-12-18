// A vehicle's sides keep inside the road: on a narrow two-way road a wide one keeps towards the middle (its width comes from its
// component's facts); one whose width is not known keeps its lane as before.
import { expect, test } from "bun:test";
import { roadsOf, street, type Box, type RoadLine, type Row, type XY } from "../src/index.ts";

const road = (kind: string, ...pts: XY[]): RoadLine => ({ kind, line: pts.map(([e, n]) => [e, -n]) });
/** A two-way service road 3.6 m wide along the east axis; going east, its right edge is 1.8 m south of the middle. */
const service = () => roadsOf([road("service", [-300, 0], [300, 0])]);
/** Cars 4.5 m long and 1.8 m wide parked in a row from 0.7 m past that edge. */
const row: Box[] = Array.from({ length: 20 }, (_, k) => ({ at: { east: -60 + k * 6, north: -(1.8 + 0.7 + 0.9), yaw: 0 }, long: 4.5, speed: 0 }));
/** The ambulance's facts: 2.02 m wide without its mirrors. */
const AMBULANCE = { length: 5.932, width: 2.02 };
/** Sent east along the road past the row (500 m at 15 km/h): how far south of the middle it drove at each step, until it arrived. */
const drive = (thing: { length: number; width?: number }) => {
  const S = street.begin({ roads: service(), seed: "w", cars: 0, things: [{ id: "v", at: { east: -250, north: -1.3, yaw: 0 }, ...thing }] });
  const south: number[] = [], rows: Row[] = []; let arrived = false;
  S.step([{ thing: "v", word: "send", with: { to: [250, -1.3] } }], row);
  for (let i = 0; i < 3000 && !arrived; i++) { const o = S.step([], row), r = o.rows.find((x) => x[0] === "v")!; rows.push(r); south.push(-r[1].north); arrived = o.facts.some((f) => f.what === "arrived"); }
  return { S, south, arrived, rows };
};

test("an ambulance 2.02 m wide on a two-way service road 3.6 m wide keeps its sides inside the road, clear of the row parked beside it", () => {
  const { south, arrived } = drive(AMBULANCE), half = AMBULANCE.width / 2;
  expect(arrived).toBe(true);
  expect(Math.max(...south) + half).toBeLessThanOrEqual(1.8 - 0.2 + 1e-9); // its right side 0.2 m inside the road's edge, all the way
  expect(Math.min(...south)).toBeGreaterThanOrEqual(-1e-9); // never left of the middle
});

test("a vehicle whose width is not known drives as before: in its lane 1.3 m from the middle, and out by 1 m while it passes the row", () => {
  const { south, arrived, rows } = drive({ length: 4.5 });
  expect(arrived).toBe(true);
  const before = south.filter((_, i) => rows[i]![1].east > -200 && rows[i]![1].east < -100); expect(before.length).toBeGreaterThan(20);
  for (const s of before) expect(s).toBeCloseTo(1.3, 6);
  expect(Math.min(...south)).toBeCloseTo(0.3, 6);
});

test("its width is kept: begun again from how it stood, the ambulance drives on to the last digit", () => {
  const S = street.begin({ roads: service(), seed: "w", cars: 0, things: [{ id: "v", at: { east: -250, north: -1.3, yaw: 0 }, ...AMBULANCE }] });
  S.step([{ thing: "v", word: "send", with: { to: [250, -1.3] } }], row); for (let i = 0; i < 100; i++) S.step([], row);
  const T = street.begin({ roads: service(), seed: "w", cars: 0, things: [], kept: S.kept() });
  for (let i = 0; i < 300; i++) expect(T.step([], row).rows).toEqual(S.step([], row).rows);
});
