// The physics of the pressurizer, held against what was measured in two test vessels, against its own accounts of mass and heat, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { given, height, shape, simulation, table } from "./model.ts";
import { line } from "../plant-run.ts";
import { Vessel, steam, water, type Edge, type Shape } from "./vessel.ts";

const lib = read([import.meta.dir + "/..", COMMON]), ours = simulationValues(simulation, card(lib, "coolant-pressurizer", ""), facts(lib, lib.comps.get("holding-pressure")!), lib.words);
const v = given(ours), w = table(v), heat = (celsius: number) => line(celsius + 273.15, w.th, w.h);
/** The sizes the model is drawn with. */
interface Sizes { inside: { water: { pieces: { value: number }; level: { value: number } }; drops: { rings: { value: number }; apart: { value: number } }; bubbles: { climbs: { value: number } } }; lines: { surge_line: { bead: { value: number[] } }; relief_line: { plume_out: { value: number } } } }
const params = (name: string) => Bun.TOML.parse(readFileSync(import.meta.dir + `/../../assets/coolant-pressurizer/params/${name}.toml`, "utf8")), size = { inside: params("inside"), lines: params("lines") } as unknown as Sizes;
type Curve = readonly (readonly [number, number])[];
const at = (c: Curve, t: number) => line(t, c.map((p) => p[0]), c.map((p) => p[1])), curve = (s: string): Curve => s.split(" ").map((x) => x.split(":").map(Number) as [number, number]);

/** A university's small vessel of stainless steel: 1.143 m high, 0.203 m wide, wall 9.5 mm, loses 1.1 kW (both papers below). How heat goes into the wall is the
 *  plant vessel's own; only the steel is another. */
const tall = 1.143, wide = .203, end = Math.PI / 4 * wide ** 2, small: Shape = { room: end * tall, across: wide, loses: 1.1, stirs: v.stirs, wall: { ...shape(v).wall, thick: .0095, conducts: .0163, holds: 3950 } };
/** Pressures in MPa read off the figures of a thesis of 2006 (source [8] of the pressurizer's facts, figures 49, 51 and 52), to about 0.002, and for the last off figure 3 of a paper of
 *  2014 (https://kns.org/files/pre_paper/32/14A-89송찬이.pdf), whose figure 2 gives the flow of three of the four in kg/s. */
const IN = { full: .353 / tall, p: .699, from: 21, flow: curve("21:0 22:0 23:0.272 50:0.258 70:0.238 84.5:0.212 85.5:0 200:0"), seen: curve("21:0.6990 30:0.7163 39:0.7308 48:0.7476 57:0.7673 66:0.7922 75:0.8143 84:0.8499 90:0.8319 96:0.8259 105:0.8190 120:0.8114 135:0.8038 147:0.7978") };
const EARLIER = { full: .4318 / tall, p: .492, from: 0, flow: curve("0:0.41 9:0.38 11:0.32 20:0.31 40:0.275 41:0 100:0"), seen: curve("2.5:0.499 6.7:0.508 10.8:0.516 15:0.522 19:0.530 23:0.538 27:0.546 31.2:0.559 35.3:0.571 39.5:0.584 40.5:0.587 43.5:0.571 47.7:0.5655 51.7:0.5625 55.8:0.5615 60:0.5595") };
/** Outsurge. The flow as published would leave 0.09 m, and 0.24 m were measured (the thesis found the same); it is taken as 0.79 of it, so that the level comes out. */
const OUT = { full: .7493 / tall, p: .8649, from: 4, flow: curve("4:0 7:0 7.5:-0.335 12:-0.308 20:-0.28 28:-0.282 35:-0.31 45:-0.34 52:-0.345 57:-0.385 60:-0.425 63:-0.43 65:0 200:0").map(([t, f]) => [t, f * .79] as const), seen: curve("8:0.8589 12:0.8575 20:0.8513 28:0.8455 36:0.8392 44:0.8318 52:0.8234 60:0.8130 68:0.8168 80:0.8154 100:0.8127 120:0.8101 148:0.8055") };
/** Insurge with a wall some 5 K hotter than the steam. No flow is published: it is what lifts the level from 0.28 to 0.89 m while the pressure rises. */
const HOT = { full: .28 / tall, p: .597, hotter: 5, from: 60.5, flow: curve("60:0.385 110:0.385 110.5:0 200:0"), seen: curve("64:0.6177 68:0.6416 72:0.6658 76:0.6901 80:0.7127 84:0.7414 88:0.7574 92:0.7700 96:0.7857 100:0.8009 104:0.8179 108:0.8382 112:0.8367 116:0.8248 120:0.8191 128:0.8116 140:0.8059 148:0.8015") };
interface Case { full: number; p: number; hotter?: number; from: number; flow: Curve; seen: Curve }
/** How far the run is from what was seen: on average and at most, MPa; and the vessel at the end. */
function against(c: Case, s: Shape, edge: (t: number) => Partial<Edge>, dt = .05) {
  const x = new Vessel(w, s, { p: c.p, full: c.full, wallHotter: c.hotter }), e0 = x.energy, m0 = x.mass, off: number[] = [], ran: number[] = []; let n = 0; const now = () => c.from + n * dt;
  for (const [t, p] of c.seen) { while (now() < t - 1e-9) { x.step(dt, { surge: at(c.flow, now()), surgeHeat: 0, spray: 0, sprayHeat: 0, heaters: 0, vent: 0, ...edge(now()) }); n++; } off.push(Math.abs(x.p - p)); ran.push(x.p); }
  return { mean: off.reduce((a, b) => a + b, 0) / off.length, most: Math.max(...off), top: Math.max(...ran), level: x.full * s.room / (Math.PI / 4 * s.across ** 2), mass: x.mass - m0 - x.gainedMass, heat: x.energy - e0 - x.gainedHeat };
}
const COLD = (celsius: number) => () => ({ surgeHeat: heat(celsius) });

// Only the two plain insurges are independent: nothing was fitted to them and nothing taken from them. The outsurge's flow is scaled, and that of the hot wall is taken from the level.
describe("against a university's small vessel, 0.5 to 0.9 MPa", () => {
  test("independent, cold water pushed in, 1984: the pressure rises by 0.151 MPa, and falls again when the inflow stops", () => {
    const r = against(IN, small, COLD(24)); expect(r.mean).toBeLessThan(.011); expect(Math.abs(r.top - .8499)).toBeLessThan(.007); expect(r.level).toBeWithin(.83, .86);
  });
  test("independent, the same by others, 1983: 0.095 MPa", () => { const r = against(EARLIER, small, COLD(21)); expect(r.mean).toBeLessThan(.011); expect(r.most).toBeLessThan(.02); });
  test("with the flow scaled so that the level comes out, water drawn out: boiling holds the pressure to within 0.06 MPa while the steam's room doubles", () => { const r = against(OUT, small, COLD(24)); expect(r.mean).toBeLessThan(.007); expect(r.level).toBeWithin(.22, .26); });
  test("with the flow taken from the level, pushed in against a wall that is hotter than the steam: 0.24 MPa; in the first 20 s the run is up to 0.05 ahead", () => { const r = against(HOT, small, COLD(24)); expect(r.mean).toBeLessThan(.015); expect(r.most).toBeLessThan(.05); expect(Math.abs(r.top - .8543)).toBeLessThan(.025); });
  test("what was chosen for the wall decides little: half or twice as much heat", () => {
    for (const more of [.5, 2]) for (const k of ["change", "calm", "dry"] as const) { const s = { ...small, wall: { ...small.wall, [k]: small.wall[k] * more } }; for (const c of [IN, EARLIER, OUT]) expect(against(c, s, COLD(24)).mean).toBeLessThan(.013); }
  });
});

describe("a fitted comparison, no proof: a test with spray at 12.5 MPa, by which one number was chosen", () => {
  // a vessel of carbon steel 2.51 m high and 0.8 m wide; the thickness of its wall is not published, and heat goes no deeper than 40 mm in a swing
  const big: Shape = { room: Math.PI / 4 * .64 * 2.51, across: .8, loses: 17, stirs: v.stirs, wall: { ...shape(v).wall, thick: .05 } };
  // flows: https://inldigitallibrary.inl.gov/sites/sti/sti/6721635.pdf, figures 4.18-3 and 4.18-4; pressure: the thesis, figure 56, read by eye to about 0.03 MPa and 1 s; water 275 °C, spray 227 to 318 °C, taken as 272
  const spray = curve("0:0 3:0 7.2:0.62 25:1.38 36:0 71:0 75.5:0.8 88.5:1.07 95.5:0 135.5:0 139:0.6 150:0.72 158:0 198:0 203:0.5 212.8:0.5 213:0 300:0");
  const SWING: Case = { full: 1.12 / 2.51, p: 12.5, from: 0, flow: curve("0:0 8:3.2 14:3.83 27:2 35:-3.1 51:-5.55 56:-4.45 61:2 70:4 87:2.8 99:-2.3 111:-5.85 114:-5.65 121:1.4 130:3.6 148.5:2.4 154.5:-0.4 160.5:-2 170.5:-5.72 175:-5.5 178.5:-0.5 190:3.5 196.5:2.78 207:2.15 215:0 235:-5.1"),
    seen: curve("6:12.63 12:12.79 18:12.82 24:12.8 30:12.55 36:12.35 42:12.13 48:11.85 56:11.61 60:11.68 66:12.3 72:12.7 80:12.75 87:12.7 96:12.25 105:11.62 117:11.22 125:11.65 132:12.5 141:12.68 150:12.52 158:12.2 165:11.55 177:11.01 183:11.25 190:11.95 200:12.56 206:12.55 218:12.3 225:11.65 235:11.02") };
  const edge = (t: number) => ({ surgeHeat: heat(275), spray: at(spray, t), sprayHeat: heat(272) });
  test("the run swings with it, but stays too high: 0.36 MPa on average and 0.84 at most, where 1.8 were measured from top to bottom", () => { const r = against(SWING, big, edge); expect(r.mean).toBeLessThan(.37); expect(r.most).toBeLessThan(.85); expect(r.top - 12.82).toBeLessThan(.33); });
  test("without that number it would be twice as far off", () => { const r = against(SWING, { ...big, stirs: 0 }, edge); expect(r.mean).toBeGreaterThan(.68); expect(r.top).toBeGreaterThan(13.7); });
});

describe("its own accounts", () => {
  test("no mass is lost, and no heat worth naming", () => {
    for (const c of [IN, EARLIER, OUT, HOT]) { const r = against(c, small, COLD(24)); expect(Math.abs(r.mass)).toBeLessThan(1e-9); expect(Math.abs(r.heat)).toBeLessThan(.1); }
    const x = new Vessel(w, shape(v), { p: 15.5, full: .55 }), e = x.energy, m = x.mass; let moved = 0;
    for (let i = 0; i < 12_000; i++) { const s = { surge: 40 * Math.sin(i / 900), surgeHeat: heat(322), spray: i % 3000 < 600 ? 39 : .1, sprayHeat: heat(289), heaters: i % 2000 < 900 ? 1800 : 0, vent: i % 5000 < 500 ? 26.5 : 0 }; moved += (Math.abs(s.surge) * 1477 + s.spray * 1290 + s.heaters + s.vent * 2600) * .05; x.step(.05, s); }
    expect(Math.abs(x.mass - m - x.gainedMass)).toBeLessThan(1e-6); expect(Math.abs(x.energy - e - x.gainedHeat) / moved).toBeLessThan(.0005);
  });
  test("steps five times shorter change nothing one could read", () => { for (const c of [IN, OUT]) expect(Math.abs(against(c, small, COLD(24), .01).top - against(c, small, COLD(24)).top)).toBeLessThan(.003); });
  test("its water and steam are those of the tables (IAPWS check values)", () => {
    expect(1 / water(w, 1337.5, 15.5).v).toBeWithin(720, 732);      // 300 °C at 15.5 MPa: 726 kg/m³; the list under more pressure is carried on in a straight line, which makes it up to 0.6 % too dense
    expect(1 / steam(w, 2596.2, 15.5).v).toBeWithin(101.5, 102.4); expect(1 / steam(w, 2725.5 + 50, 10).v).toBeWithin(51, 54);
  });
  test("the height of the water says the same as the facts", () => { expect(height(v, .55)).toBeCloseTo(7.13, 1); expect(height(v, .17)).toBeCloseTo(1.71, 1); });
});

describe("what a visitor can bring about", () => {
  /** Plays settings one after the other, each for so many seconds, and tells what is read every ten. */
  const play = (acts: [Settings, number][], start = "power", values: Values = ours) => { const run = simulation.begin(values, start), seen: Record<string, number>[] = []; for (const [s, t] of acts) { run.set(s); for (let i = 0; i < t; i += 10) { run.go(10); seen.push({ t: run.time, ...run.read() } as Record<string, number>); } } return { run, seen, end: seen.at(-1)!, told: run.notes().map((x) => x.text).join("\n") }; };
  test("left alone it stays as it is", () => { for (const [start, level] of [["power", 55], ["rest", 25]] as const) { const { end } = play([[{}, 1800]], start); expect(end.pressure).toBeWithin(15.4, 15.65); expect(Math.abs(end.level! - level)).toBeLessThan(1); expect(end.heaters).toBeWithin(.05, .4); } });
  test("a relief valve that sticks open: the pressure falls, the level first falls and then rises until the gauge is full, and all the while the reactor loses water", () => {
    const { seen, told } = play([[{ relief: "stuck" }, 900]]), low = seen.reduce((a, b) => b.level! < a.level! ? b : a), end = seen.at(-1)!;
    expect(low.level).toBeWithin(20, 35); expect(end.pressure).toBeLessThan(8.5); expect(end.level).toBeGreaterThan(98); expect(end.loops).toBeLessThan(85); expect(told).toContain("The gauge says full");
  });
  test("block valve shut in time: the pressure comes back, and the level only then shows what is missing", () => {
    const soon = play([[{ relief: "stuck" }, 30], [{ relief: "shut" }, 600]]); expect(soon.end.pressure).toBeWithin(15.3, 15.8); expect(soon.end.loops).toBeGreaterThan(99); expect(soon.told).not.toContain("shut itself down");
    const late = play([[{ relief: "stuck" }, 1500], [{ relief: "shut" }, 3000]]); expect(late.end.vent).toBe(0); expect(late.end.level).toBeLessThan(30); expect(late.end.loops).toBeLessThan(99.5);
  });
  test("spray beats the heaters", () => { const { end } = play([[{ control: "both" }, 60]]), hot = play([[{ control: "heat" }, 60]]).end, wet = play([[{ control: "spray" }, 60]]).end; expect(end.pressure).toBeLessThan(15); expect(hot.pressure).toBeGreaterThan(15.6); expect(wet.pressure).toBeLessThan(end.pressure!); });
  test("water pushed in: spray holds the pressure until no steam is left", () => { const { seen, told } = play([[{ loops: "warm" }, 480]]); expect(Math.max(...seen.slice(0, 34).map((x) => x.pressure!))).toBeLessThan(15.85); expect(told).toContain("full of water"); expect(told).toContain("opened by itself"); });
  test("water drawn out: heaters slow the fall and are cut off in time", () => { const { told, seen } = play([[{ loops: "cool" }, 420]]); expect(told).toContain("heaters are cut off"); expect(seen.find((x) => x.level! < 16.9)!.heaters).toBe(0); });
  test("many short calls add up to one long one", () => { const a = simulation.begin(ours, "power"), b = simulation.begin(ours, "power"); for (const r of [a, b]) r.set({ relief: "stuck" }); a.go(120); for (let i = 0; i < 7200; i++) b.go(1 / 60); expect(b.time).toBeCloseTo(a.time, 1); expect(Math.abs((a.read().pressure as number) - (b.read().pressure as number))).toBeLessThan(.01); });
  test("the first start: within a minute at its first speed the level is seen to fall, and to climb while the reactor's water goes", () => {
    const start = simulation.starts[0]!.id, run = simulation.begin(ours, start), fast = simulation.speeds![0]!, seen = Array.from({ length: 60 }, () => { run.go(fast); return run.read() as Record<string, number>; }), low = seen.findIndex((x) => x.level === Math.min(...seen.map((y) => y.level!)));
    expect(run.settings.relief).toBe("stuck"); expect(low).toBeWithin(2, 30); expect(seen[low]!.level).toBeLessThan(35); expect(seen.at(-1)!.level).toBeGreaterThan(95); expect(seen.at(-1)!.loops).toBeLessThan(90);
  });
  test("a block valve that is shut does not mend the relief valve: open again, the steam leaves again; works, and it is shut", () => {
    const run = simulation.begin(ours, "stuck"); run.go(10); run.set({ relief: "shut" }); run.go(60); expect(run.read().vent).toBe(0); run.set({ relief: "stuck" }); run.go(20); expect(run.read().vent as number).toBeGreaterThan(5); run.set({ relief: "works" }); run.go(1); expect(run.read().vent).toBe(0);
  });
  test("the surface of the drawn water stands where the level says, and its joint can always go there", () => {
    const { seen } = play([[{ loops: "warm" }, 480], [{ loops: "cool" }, 900], [{ loops: "steady", relief: "stuck" }, 900]]), r = simulation.readings.find((x) => x.id === "surface")!, long = v.straight / size.inside.water.pieces.value, drawn = height(v, v.level / 100);
    for (const x of seen) { expect(x.surface! + drawn).toBeCloseTo(Math.max(long, height(v, x.level! / 100)), 6); expect(x.surface!).toBeWithin(r.from, r.to); expect(x.surface!).toBeWithin(long - drawn - 1e-9, v.straight - drawn + 1e-9); }
  });
  test("beads run up and down with the surge line's water, and begin again after one step of their row", () => {
    const run = simulation.begin(ours, "power"), all = size.lines.surge_line.bead.value[2]!, way = () => { let sum = 0, last = run.read().beads as number; for (let i = 0; i < 100; i++) { run.go(.2); const x = run.read().beads as number; expect(x).toBeWithin(0, all + 1e-9); let d = x - last; if (d > all / 2) d -= all; if (d < -all / 2) d += all; sum += d; last = x; } return sum; };
    run.set({ loops: "warm" }); run.go(5); expect(way()).toBeGreaterThan(.3); run.set({ loops: "cool" }); run.go(5); expect(way()).toBeLessThan(-.3);
  });
  test("no drop hangs in the steam while next to nothing is sprayed; with spray the rings come out one after the other and go on falling", () => {
    const { rings, apart } = size.inside.drops, run = simulation.begin(ours, "power"), is = () => run.read().drops as number; run.go(600); expect(is()).toBe(0);
    run.set({ control: "spray" }); run.go(1); expect(is()).toBeWithin(.01, apart.value * 2); let most = 0; for (let i = 0; i < 100; i++) { run.go(.5); most = Math.max(most, is()); if (i > 20) expect(is()).toBeGreaterThanOrEqual((rings.value - 1) * apart.value - 1e-9); }
    expect(most).toBeLessThanOrEqual(rings.value * apart.value); run.set({ control: "off" }); run.go(1); expect(is()).toBe(0);
  });
  test("the model is drawn with the sizes the run moves it by", () => {
    const { inside, lines } = size, up = (id: string) => simulation.readings.find((r) => r.id === id)!.to;
    expect(inside.water.pieces.value).toBe(6); expect(inside.water.level.value).toBeCloseTo(height(v, v.level / 100), 1); expect(up("drops")).toBeCloseTo(inside.drops.rings.value * inside.drops.apart.value, 9); expect(up("beads")).toBe(lines.surge_line.bead.value[2]!); expect(up("bubbles")).toBe(inside.bubbles.climbs.value); expect(up("plume")).toBe(lines.relief_line.plume_out.value);
  });
});

test("values that cannot be are refused with the reason", () => {
  for (const [change, says] of [[{ opens: 17.5 }, "relief-opens is not below safety-opens"], [{ fine: 100, backup: 0 }, "could not make up for it"], [{ hot: 614 }, "would boil in service"], [{ room: -1 }, "volume"]] as const) expect(() => given({ ...ours, ...change })).toThrow(says);
});
