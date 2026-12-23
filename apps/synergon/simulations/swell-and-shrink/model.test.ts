// The physics of one steam generator, held against what was measured in a plant, against its own account of water and heat, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { given, height, moment, settled, simulation, step, type Inputs, type State } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), generator = card(lib, "recirculating-steam-generator", ""), own = facts(lib, lib.comps.get("swell-and-shrink")!);
const ours = simulationValues(simulation, generator, own, lib.words), v = given(ours), CALM: Inputs = { demand: 1, leaks: false, cut: false, refill: false };
const mean = (x: readonly number[]) => x.reduce((a, b) => a + b, 0) / x.length;
/** Level, steam pressure and time every tenth of a second. `shut`: the reactor is shut down at the start. */
function run(from: State, u: Partial<Inputs>, seconds: number, shut = false) {
  const out: { t: number; level: number; pressure: number; mass: number }[] = []; let s = from;
  for (let i = 0; i <= seconds * 10; i++) { const t = i / 10, now: Inputs = { ...CALM, ...u, ...(shut ? { tripped: t, refill: t > v.delay } : {}) }, m = moment(s, now, v); out.push({ t, level: m.level, pressure: s.p, mass: s.mass }); s = step(s, now, v); }
  return out;
}
const lowest = (r: ReturnType<typeof run>) => Math.min(...r.map((x) => x.level)), highest = (r: ReturnType<typeof run>) => Math.max(...r.map((x) => x.level));

/** Startup test report of a four-loop plant, 1976, tables C-1 to C-9, https://www.nrc.gov/docs/ML1002/ML100271789.pdf: load before and after, and of
 *  the four generators the level before and the furthest it went at first, % narrow range. Of the 5th only the span 44 to 46 can be read. */
const STEPS = [
  [0.35, 0.23, [43, 43, 43, 45], [40, 40, 40, 40]], [0.23, 0.345, [42, 42, 42, 45], [47, 46, 47, 48]], [0.72, 0.58, [50, 50, 48, 53], [46, 45.5, 41.5, 48]],
  [0.58, 0.71, [51, 53.5, 54, 56], [54, 54, 54, 56]], [1, 0.9, [50, 47, 46, 49], [44, 46]], [0.9, 1, [49, 46, 45, 49], [51, 50, 50, 51]],
] as const;

describe("against the plant that was measured, slightly smaller than ours", () => {
  test("six load steps: the level first moves the same way, and as far within 4 % of the range", () => {
    for (const [before, after, was, went] of STEPS) {
      const from = settled(v, before), r = run(from, { demand: after }, 60), measured = mean(went) - mean(was), is = (after > before ? highest(r) : lowest(r)) - r[0]!.level;
      expect(Math.sign(is)).toBe(Math.sign(measured)); expect(Math.abs(is - measured)).toBeLessThan(4);
      // and that is the wrong way: the water inside goes the other
      const at = r.find((x) => x.level === r[0]!.level + is)!; expect(Math.sign(at.mass - r[0]!.mass)).toBe(-Math.sign(is));
    }
  });
  test("a shutdown from full power: to the bottom of the narrow range; from half power: a little less far", () => {
    // measured: 0 % in all four from 99 %, and 0, 4, 1 and 0 % from 46 to 50 %
    const full = lowest(run(settled(v, 0.99), {}, 300, true)), half = lowest(run(settled(v, 0.48), {}, 300, true)); expect(full).toBeWithin(-8, 6); expect(half).toBeWithin(full, 10);
  });
  test("most of the load lost at once: the level falls further than measured, the pressure rises as measured", () => {
    // measured: 48, 46, 45, 48 to 38 %, later up to 58 to 60; the pressure from 760 to 890 psi
    const r = run(settled(v, 0.82), { demand: 0.18 }, 600), fall = r[0]!.level - lowest(r); expect(fall).toBeWithin(9, 16); expect(highest(r)).toBeWithin(56, 62); expect((Math.max(...r.map((x) => x.pressure)) - r[0]!.pressure) / 1e6).toBeWithin(0.8, 1);
  });
  test("all feedwater lost at full power: at 20 % after 21 s, where a published study has about 27", () => { const r = run(settled(v, 1), { feed: 0 }, 60); expect(r.find((x) => x.level < 20)!.t).toBeWithin(19, 28); });
  test("water inside, as published for a generator of this duty: 44 to 48 t at full power, much more with little load", () => { expect(settled(v, 1).mass / 1000).toBeWithin(43.5, 48); expect(settled(v, 0.05).mass / 1000).toBeWithin(58, 74); });
});

describe("our steam generator", () => {
  test("runs at its rated point, at every load on its level, and stays there", () => {
    for (const load of [1, 0.7, 0.5, 0.3, 0.1]) {
      const s = settled(v, load), m = moment(s, { ...CALM, demand: load }, v), later = settled(v, load, 4000); expect(m.level).toBeCloseTo(v.level, 0); expect(later.p / s.p).toBeCloseTo(1, 3); expect(later.mass / s.mass).toBeCloseTo(1, 2);
      expect(s.feed / m.steam).toBeCloseTo(1, 1); expect(Math.abs(m.heat / v.heat - load)).toBeLessThan(0.01);
    }
    const s = settled(v, 1), m = moment(s, CALM, v); expect(s.p / v.pressure).toBeCloseTo(1, 2); expect(m.steam / v.steam).toBeCloseTo(1, 2); expect(m.round / m.steam).toBeCloseTo(v.ratio, 1); expect(s.hot).toBeCloseTo(v.hot, 0); expect(s.cold).toBeCloseTo(v.cold, 0);
    expect(settled(v, 0).p).toBeWithin(v.noLoad - 1e5, v.noLoad + 1e5);
  });
  test("accounts for its water and its heat, whatever happens", () => {
    for (const [load, u, shut] of [[1, { demand: 0.5 }, false], [0.1, { demand: 0.5, feed: 0.3 }, false], [1, { feed: 0 }, true], [1, { leaks: true }, true]] as const) {
      let s = settled(v, load), water = 0, heat = 0, through = 0; const from = s;
      for (let i = 0; i < 3000; i++) { const now: Inputs = { ...CALM, ...u, ...(shut ? { tripped: i / 10, refill: i > 300 } : {}) }, m = moment(s, now, v); water += (m.into - m.steam) / 10; heat += (m.heat + m.brought - m.steam * m.b.hs) / 10; through += m.heat / 10; s = step(s, now, v); }
      const m = moment(s, CALM, v); expect(s.mass - from.mass).toBeCloseTo(water, 3); expect(Math.abs(s.energy - from.energy - heat) / through).toBeLessThan(1e-9);
      // and what is counted is what fills the room at the pressure it reads
      expect(Math.abs(m.energy - s.energy) / through).toBeLessThan(1e-4); expect(m.wet + m.inside * m.b.steam + m.density * m.sinking + m.b.steam * (m.rest - m.sinking)).toBeCloseTo(s.mass, 1);
    }
  });
  test("gives the same with steps five times shorter", () => {
    for (const [load, u] of [[1, { demand: 0.5 }], [0.1, { demand: 0.3 }], [1, { feed: 0, demand: 0.9 }]] as const) {
      let a = settled(v, load), b = a; for (let i = 0; i < 250; i++) { a = step(a, { ...CALM, ...u }, v); for (let k = 0; k < 5; k++) b = step(b, { ...CALM, ...u }, v, 0.02); if (i % 25 === 0) { expect(Math.abs(moment(a, CALM, v).level - moment(b, CALM, v).level)).toBeLessThan(2); expect(Math.abs(a.p - b.p)).toBeLessThan(2e4); } }
    }
  });
  test("the room for the water is that of the stated shell: narrow below the deck, wide above", () => {
    // outside width of the upper shell less twice its wall of 89 mm, less the 16 pipes of the separators
    const wide = Math.PI * (4.477 / 2 - 0.0885) ** 2 - 16 * Math.PI * 0.205 ** 2, i = v.heights.indexOf(12), above = (v.outside[i + 1]! - v.outside[i]!) / (v.heights[i + 1]! - v.heights[i]!); expect(Math.abs(above / wide - 1)).toBeLessThan(0.01);
    expect(v.tubes).toBeCloseTo(Math.PI * 1.562 ** 2 * 8.8 - 5626 * Math.PI * 0.00873 ** 2 * 16.57, 0); expect(height(v.high, v)).toBeLessThan(v.top);
  });
});

describe("what a person brings about, and reads", () => {
  const begin = (start: string) => simulation.begin(ours, start), find = (r: ReturnType<typeof begin>, like: RegExp) => r.notes().find((n) => like.test(n.text)), num = (r: ReturnType<typeof begin>, id: string) => r.read()[id] as number;
  test("the first start shows it within a minute, without a hand: up with less water, down with more", () => {
    expect(simulation.starts[0]!.id).toBe("swings"); const r = begin("swings"), all: { t: number; level: number; water: number; bubbles: number }[] = [];
    for (let t = 0; t <= 60; t++) { all.push({ t, level: num(r, "level"), water: num(r, "water"), bubbles: num(r, "bubbles") }); r.go(1); }
    const [top, low] = [all.reduce((a, x) => x.level > a.level ? x : a), all.reduce((a, x) => x.level < a.level ? x : a)], before = all[26]!;
    expect(top.level - all[0]!.level).toBeWithin(7, 12); expect(top.t).toBeLessThan(26); expect(top.water).toBeLessThan(all[0]!.water - 0.4); expect(top.bubbles).toBeGreaterThan(all[0]!.bubbles + 5);
    expect(before.level - low.level).toBeWithin(15, 30); expect(low.t).toBeWithin(27, 50); expect(low.water).toBeGreaterThan(before.water + 0.3); expect(low.bubbles).toBeLessThan(before.bubbles - 8);
    expect(find(r, /^Swell/)!.t).toBeLessThan(15); expect(find(r, /^Shrink/)!.t).toBeLessThan(45); expect(r.settings.demand).toBe("10"); r.go(600); expect(num(r, "level")).toBeWithin(52, 58); expect(find(r, /^Swell/)!.over).toBeDefined();
    // whoever takes the turbine in hand first has it
    const mine = begin("swings"); mine.set({ demand: "50" }); mine.go(60); expect(mine.settings.demand).toBe("50");
  });
  test("less load: shrink, with more water; who then feeds by hand has too much a minute later", () => {
    const calm = begin("full"); calm.set({ demand: "50" }); calm.go(300); expect(find(calm, /^Shrink/)!.t).toBeLessThan(15); expect(calm.settings.reactor).toBe("on"); expect(num(calm, "level")).toBeWithin(50, 62);
    const r = begin("full"); r.set({ demand: "50" }); r.go(15); expect(num(r, "level")).toBeLessThan(50); r.set({ feed: "120" }); r.go(180); expect(find(r, /above 82 %/)!.t).toBeWithin(40, 180); expect(r.settings.reactor).toBe("off"); expect(r.cannot("feed", "120")).toBe("shut off"); expect(r.cannot("demand", "50")).toBe("turbine stopped");
  });
  test("feedwater lost after 4 s: shut down at 20 %, off the scale, auxiliary feedwater half a minute later", () => {
    const r = begin("dry"); r.go(120); expect(r.settings.feed).toBe("0"); const shut = find(r, /below 20 %/)!; expect(shut.t).toBeWithin(23, 32); expect(shut.grave).toBe(2); expect(find(r, /Auxiliary feedwater starts/)!.t).toBeCloseTo(shut.t + 30, 0);
    expect(num(r, "level")).toBe(0); expect(num(r, "wide")).toBeWithin(20, 60); r.go(1800); expect(num(r, "water")).toBeGreaterThan(45); expect(num(r, "level")).toBeGreaterThan(20);
  });
  test("a broken tube: the level says nothing, steam and feedwater do; after the shutdown the level rises by itself", () => {
    const r = begin("broken"); r.go(600); expect(num(r, "level")).toBeWithin(52, 59); expect(num(r, "steam") - num(r, "feed")).toBeWithin(24, 34); expect(find(r, /radiation monitor/)!.grave).toBe(1);
    r.set({ reactor: "off" }); r.go(3600); expect(find(r, /that is the reactor's water/)).toBeDefined(); expect(find(r, /reactor's water is down to 12\.7 MPa/)).toBeDefined(); expect(num(r, "level")).toBe(100); r.go(7200); expect(find(r, /The run ends here/)!.grave).toBe(2);
    const t = r.time; r.go(100); expect(r.time).toBe(t); expect(r.cannot("feed", "auto")).toBe("the run has ended");
  });
  test("a shut-down reactor is not started again, and what is no option is left alone", () => { const r = begin("full"); r.set({ reactor: "off" }); expect(r.cannot("reactor", "on")).toBe("takes hours"); r.set({ reactor: "on", feed: "7" }); expect(r.settings).toEqual({ demand: "0", feed: "auto", reactor: "off" }); });
  test("what the picture shows: the pointer stands at the level, the beads go round, and every water is as warm as it should be", () => {
    const r = begin("full"); expect(num(r, "pointer") / v.gauge * 100).toBeCloseTo(num(r, "level"), 6); let most = 0; for (let i = 0; i < 40; i++) { r.go(0.1); most = Math.max(most, num(r, "beads")); } expect(most).toBeWithin(1000 * v.bead - 100, 1000 * v.bead);
    const warm = ["fed", "sinks", "cold", "bend", "hot"].map((id) => num(r, id)); expect(warm).toEqual([...warm].sort((a, b) => a - b)); expect(warm[0]!).toBeCloseTo(500, 0); expect(warm[2]!).toBeCloseTo(v.cold, 0); expect(warm[4]!).toBeCloseTo(v.hot, 0);
    const w = simulation.warmth!; for (const { by } of w.of) expect(simulation.readings.find((x) => x.id === by)!.unit).toBe(w.unit);
  });
  test("the scale that is drawn is the one the run points at: as long, and its marks where the facts have them", async () => {
    const drawn = (Bun.TOML.parse(await Bun.file(import.meta.dir + "/../../assets/recirculating-steam-generator/params/around.toml").text()) as { scale: { length: { value: number }; kept: { value: number }; limits: { value: number[] } } }).scale;
    expect(drawn.length.value).toBe(v.gauge); expect(simulation.readings.find((x) => x.id === "pointer")!.to).toBe(v.gauge); expect(100 * drawn.kept.value).toBeCloseTo(v.level, 6); expect(drawn.limits.value.map((x) => 100 * x)).toEqual([v.trip, v.high]);
  });
  test("many short calls add up to one long one", () => { const a = begin("full"), b = begin("full"); for (const r of [a, b]) r.set({ demand: "50" }); a.go(20); for (let i = 0; i < 1200; i++) b.go(1 / 60); expect(b.time).toBeCloseTo(a.time, 0); expect(num(b, "level")).toBeWithin(num(a, "level") - 1, num(a, "level") + 1); });
  test("every reading is a number on its own scale whatever is set, and the parts they name are there", () => {
    // a curve that is drawn stretches upwards; what only moves or colours the picture may not leave its scale at all
    const off = new Set<string>();
    for (const s of simulation.starts) for (const x of simulation.settings) for (const o of x.options) { const r = begin(s.id); r.set({ [x.id]: o.id }); for (let i = 0; i < 8; i++) { r.go(40); const is = r.read(); expect(Object.values(is).every(Number.isFinite)).toBeTrue(); for (const { id, from, to, unseen } of simulation.readings) if ((is[id] as number) < from || (unseen && (is[id] as number) > to)) off.add(id); } expect(Object.keys(r.read()).sort()).toEqual(simulation.readings.map((y) => y.id).sort()); expect(r.notes().length).toBeLessThan(40); }
    expect([...off]).toEqual([]);
    const drawn = simulation.readings.filter((x) => !x.unseen); expect(drawn.length).toBeLessThanOrEqual(7); expect(simulation.settings.length).toBeLessThanOrEqual(3); expect(drawn.slice(0, 2).map((x) => x.id)).toEqual(["level", "water"]);
    for (const x of drawn) { expect(generator.parts.map((p) => p.id)).toContain(x.part!); for (const m of x.marks ?? []) expect(ours[m.need] as number).toBeWithin(x.from, x.to); }
  });
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "full"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["missing", { ratio: undefined, room: undefined }, /recirculation-ratio \(1\) is not stated\n.*steam-room \(m3\) is not stated/], ["no number", { steam: NaN }, /steam-flow: NaN/], ["one number for a list", { dense: 700 }, /water-density: a list of numbers/],
    ["a level kept below the shutdown", { level: 15 }, /level-trip is not below level/], ["water colder than what boils outside", { cold: 555 }, /no tube could cool it that far/], ["too small a room", { room: 60 }, /cannot hold the rooms inside it/],
    ["a table that turns back", { p: [...(ours.p as number[])].reverse() }, /boiling-pressure does not rise/], ["a table that is too short", { boils: [400, 500] }, /boiling-temperature has 2 points/], ["a relief valve above the safety valve", { relief: 9e6 }, /relief-opens is not below safety-opens/],
  ] as [string, Record<string, unknown>, RegExp][])("%s", (_, change, says) => { expect(why(change)).toMatch(says); });
});
