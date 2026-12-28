// Several drives on one net: each drives as on a net of its own, and none of them changes it.
import { expect, test } from "bun:test";
import { netOf, roadsOf, street, traffic, type Net, type RoadLine, type Roads, type Sign, type Traffic, type TrafficSetup, type XY } from "../src/index.ts";

const place = async () => { const d = await Bun.file(new URL("../fixtures/aurland-roads.json", import.meta.url)).json() as { roads: RoadLine[]; signs: Sign[] }; return roadsOf(d.roads, d.signs); };
const roads = await place();
/** Everything the net holds that a drive reads; what the router keeps shows in its answers. */
const told = ({ roads: R, lanes: L, zones: Z, router }: Net) => {
  const text = JSON.stringify([R, L, Z], (_, v) => v instanceof Map || v instanceof Set || ArrayBuffer.isView(v) ? [...v as Iterable<unknown>] : v);
  const lanes = L.pieces.filter((p) => p.kind === "lane"), some = lanes.filter((_, i) => i % 40 === 0), end = (p: (typeof some)[number]): XY => [p.pts.at(-2)!, p.pts.at(-1)!];
  return Bun.hash(text + JSON.stringify(some.map((p, i) => [router.near(end(p)), router.route({ from: { piece: p.id, m: 0 }, to: end(some[(i * 7 + 3) % some.length]!) })]))).toString();
};
/** A road a drive that is on its way uses soon, so that closing it is felt: one that most cars have ahead of them. */
const busy = (T: Traffic, not: ReadonlySet<number>) => {
  const many = new Map<number, number>();
  for (const c of T.cars) for (const id of c.path.slice(1)) { const p = T.lanes.pieces[id]!, road = T.roads.edges[p.kind === "lane" ? p.edge : p.to]!.piece; if (!not.has(road)) many.set(road, (many.get(road) ?? 0) + 1); }
  return [...many].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
};
const SECONDS = 180, plans = [{ seed: "one", closes: 20 }, { seed: "two", closes: 45 }, { seed: "none closed", closes: Infinity }];
type Plan = (typeof plans)[number] & { shut: Set<number> };
const second = (T: Traffic, plan: Plan, t: number) => {
  if (t === 0) { const p = roads.edges[(plan.seed.length * 31) % roads.edges.length]!.line[0]!; T.unit("van", p); T.speed("van", "road"); }
  // three roads one after the other, and the first is opened again
  if (t >= plan.closes && t < plan.closes + 3) { const road = busy(T, plan.shut); plan.shut.add(road); T.close(road); }
  if (t === plan.closes + 60) T.open([...plan.shut][0]!);
  for (let k = 0; k < 10; k++) T.step();
};
const begin = (seed: string, more: Partial<TrafficSetup> = {}) => traffic({ roads, seed, cars: 40, ...more });

test("drives with other seeds and other closed roads, step by step beside each other on one net, stand to the last digit as each does on a net of its own, and the net is as it was", () => {
  const net = netOf(roads), before = told(net);
  const alone = plans.map((plan) => { const T = begin(plan.seed), mine = { ...plan, shut: new Set<number>() }; for (let t = 0; t < SECONDS; t++) second(T, mine, t); return { kept: T.kept(), closed: [...T.closed], stats: T.stats, shut: mine.shut }; });
  const together = plans.map((plan) => ({ T: begin(plan.seed, { net }), mine: { ...plan, shut: new Set<number>() } }));
  for (let t = 0; t < SECONDS; t++) for (const { T, mine } of together) second(T, mine, t);
  for (const [i, { T }] of together.entries()) { expect([...T.closed]).toEqual(alone[i]!.closed); expect(T.kept() === alone[i]!.kept).toBe(true); expect(T.stats).toEqual(alone[i]!.stats); }
  expect(alone[0]!.closed).toHaveLength(2); expect(alone[1]!.closed).toHaveLength(2); expect(alone[2]!.closed).toEqual([]); expect(alone[0]!.closed).not.toEqual(alone[1]!.closed);
  // the closed roads were felt: without them the same drive stands otherwise
  const open = begin("one"), none: Plan = { seed: "one", closes: Infinity, shut: new Set() }; for (let t = 0; t < SECONDS; t++) second(open, none, t);
  expect(JSON.parse(open.kept()).cars).not.toEqual(JSON.parse(alone[0]!.kept).cars);
  expect(told(net)).toBe(before);
  // kept on the one net, it goes on there as on its own
  const on = begin("one", { net, kept: alone[0]!.kept }), own = begin("one", { kept: alone[0]!.kept }); for (let k = 0; k < 300; k++) { on.step(); own.step(); }
  expect(on.kept() === own.kept()).toBe(true);
  expect(told(net)).toBe(before);
}, 60_000);

test("a net that is not of these roads, not whole, or of another grip is refused, and says which; the engine takes one too", async () => {
  const net = netOf(roads), other: Roads = await place();
  expect(() => begin("one", { roads: other, net })).toThrow("the net is of other roads");
  expect(() => begin("one", { net: { ...net, lanes: { ...net.lanes, fills: 0 } } })).toThrow("the net is not whole");
  expect(() => begin("one", { net: { ...net, zones: { ...net.zones, met: 0 } } })).toThrow("the net is not whole");
  expect(() => begin("one", { conditions: "wet", net })).toThrow("the net is of another grip");
  expect(begin("one", { conditions: "wet", net: netOf(roads, "wet") }).lanes.grip).toBe(0.8);
  expect(() => begin("one", { net, kept: JSON.stringify({ ...JSON.parse(begin("one").kept()), fills: 0 }) })).toThrow("this drive was kept with other parcels than the net has");
  expect(() => begin("one", { net }).fill({ roads: [], nodes: [] })).toThrow("this drive is on a net that was given: it takes no more roads");
  const things = [{ id: "van", at: { east: roads.edges[0]!.line[0]![0], north: roads.edges[0]!.line[0]![1], yaw: 0 }, length: 5 }];
  const [a, b] = [street.begin({ roads, seed: "one", cars: 5, things, net }), street.begin({ roads, seed: "one", cars: 5, things })];
  expect(a.step([], [])).toEqual(b.step([], []));
});
