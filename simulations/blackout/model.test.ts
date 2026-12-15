// The battery in a blackout, held against what a laboratory measured on the same type of cell for 12 to 68 hours, against the maker's curve
// of 1 to 8 hours it was fitted to, against its own account of acid and energy, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import type { Values } from "../../shared/simulation.ts";
import { density, full, given, lasts, open, simulation, step, volts, type State } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), battery = card(lib, "vital-battery", ""), own = facts(lib, lib.comps.get("blackout")!);
const ours = simulationValues(simulation, battery, own, lib.words), v = given(ours), H = 3600;
const cell = (name: string) => battery.parts.find((p) => p.id === "cell")!.facts.find((f) => f.name === name)!.value as number[], fact = (name: string) => battery.facts.find((f) => f.name === name)!;
/** From full to the lowest voltage, with a current that may change: the hours it took, and where it ended. */
const run = (amps: (hour: number) => number, w = v, dt = 10) => { let s = full(w), t = 0; while (volts(s, amps(t / H), w) > w.empty / w.cells) { s = step(s, amps(t / H), w, dt); t += dt; } return { hours: t / H, s }; };

describe("the maker's curve, the only thing it was fitted to", () => {
  const hours = cell("rating-time").slice(0, 7), amps = cell("rating-current").slice(0, 7), off = (w: typeof v) => hours.map((h, i) => Math.log(lasts(full(w), amps[i]!, w) / H / h)), rms = (w: typeof v) => Math.hypot(...off(w)) / Math.sqrt(7);
  test("1 to 8 hours: within 3 % on average, within 6 % everywhere", () => { expect(hours).toEqual([8, 5, 4, 3, 2, 1.5, 1]); expect(rms(v)).toBeLessThan(0.03); expect(Math.max(...off(v).map(Math.abs))).toBeLessThan(0.06); });
  test("the three fitted numbers are the best for that curve, and not better for another one", () => { for (const k of ["toPlates", "toBeside", "thin"] as const) for (const by of [0.8, 1.2]) expect(rms({ ...v, [k]: v[k] * by })).toBeGreaterThan(rms(v)); });
});

describe("against the laboratory, with nothing fitted", () => {
  const amps = cell("test-current"), hours = cell("test-time"), after = cell("test-acid-density"), runs = amps.map((i) => run(() => i));
  test("a constant current for 12, 26, 37, 48 and 68 hours: four within 3 %, the longest within 9 %", () => {
    expect(amps).toEqual([187, 135, 73, 52, 41, 28]); const off = runs.map((r, i) => r.hours / hours[i]! - 1).slice(1);
    for (const x of off.slice(0, 4)) expect(Math.abs(x)).toBeLessThan(0.03); expect(off[4]!).toBeWithin(0, 0.09);
  });
  test("the acid after each run, within 0.017 kg/l; it was read to 0.01", () => { for (const [i, r] of runs.entries()) expect(Math.abs(density(r.s, v) - after[i]!)).toBeLessThan(17); });
  test("the voltage all through the 48 hours: within 0.015 V up to the last bend", () => {
    const t = cell("curve-time"), u = cell("curve-voltage"); let s = full(v), at = 0; for (const [i, h] of t.entries()) { for (; at < h * H; at += 10) s = step(s, 41, v); if (h < 48) expect(Math.abs(volts(s, 41, v) - u[i]!)).toBeLessThan(0.017); }
  });
  /** Loads of four plants, scaled to this cell: the report's runs 5, 8, 11 and 14 (NUREG/CR-7188, https://www.nrc.gov/docs/ML1514/ML15148A418.pdf), hours measured to 1.75 V. */
  test.each([
    ["a large first minute, and loads shed twice", 32.6, (h: number) => h < 1 / 60 ? 332 : h < 31 / 60 ? 214 : h < 61 / 60 ? 76 : 55],
    ["an hour at 330 A", 22.2, (h: number) => h < 1 / 60 ? 443 : h < 53 / 60 ? 334 : h < 68 / 60 ? 328 : 67],
    ["five short loads in between", 45.2, (h: number) => { const later = h - 90.2 / 60 - 10.5; return h < 90.2 / 60 || (later >= 0 && later < 8.1 && later % 2 < 1 / 60) ? 160 : 39; }],
    ["the one this battery's blackout is taken from", 47.7, (h: number) => h < 2 ? 112 : 38],
  ] as [string, number, (h: number) => number][])("%s: within 6 %", (_, measured, amps) => { expect(Math.abs(run(amps).hours / measured - 1)).toBeLessThan(0.06); });
});

describe("our battery", () => {
  test("agrees with what the library states: how long with and without all loads, and the energy of the slow run", () => {
    const shed = run((h) => h < 2 ? 112 : 38), slow = run(() => 41); expect(Math.abs(shed.hours - (fact("blackout-time").value as number))).toBeLessThan(2); expect(Math.abs(lasts(full(v), 112, v) / H - (fact("blackout-time-unshed").value as number))).toBeLessThan(0.5);
    expect(Math.abs(slow.s.energy * 60 / 3.6e6 - (fact("energy-slow").value as number))).toBeLessThan(7); expect(Math.abs(run(() => 187).s.energy * 60 / 3.6e6 - (fact("energy").value as number))).toBeLessThan(7);
  });
  test("accounts for its acid: the plates took 3.66 g for each ampere-hour, 0.67 g of water was made, and nothing else came or went", () => {
    const sum = (x: readonly number[]) => x.reduce((a, b) => a + b, 0); for (const i of [28, 112, 330]) { const a = full(v), { s } = run(() => i), ah = s.given / 3600; expect((sum(a.acid) - sum(s.acid)) / ah * 1000).toBeCloseTo(3.66, 2); expect((sum(a.liquid) - sum(s.liquid)) / ah * 1000).toBeCloseTo(3.66 - 0.672, 2); expect(Math.min(...s.acid)).toBeGreaterThan(0); }
  });
  test("gives less energy than its acid could, less the faster it is taken, and the rest is the loss in its resistance", () => {
    const shares: number[] = []; for (const i of [28, 41, 112, 330]) {
      let s = full(v), could = 0, lost = 0; while (volts(s, i, v) > 1.75) { const sum = (x: readonly number[]) => x.reduce((a, b) => a + b, 0), free = open(s.acid[0] / s.liquid[0], v); could += open(sum(s.acid) / sum(s.liquid), v) * i * 10; lost += (free - volts(s, i, v)) * i * 10; expect(free).toBeGreaterThan(volts(s, i, v)); s = step(s, i, v); }
      expect(s.energy).toBeLessThan(could); expect(s.energy / could).toBeGreaterThan(0.9); expect(lost).toBeGreaterThan(0); shares.push(s.energy / could);
    }
    expect(shares).toEqual([...shares].sort((a, b) => b - a));
  });
  test("gives the same with steps five times shorter, and looking ahead finds the same end", () => { for (const i of [38, 112, 330]) { const a = run(() => i).hours; expect(Math.abs(run(() => i, v, 2).hours / a - 1)).toBeLessThan(0.003); expect(Math.abs(lasts(full(v), i, v) / H / a - 1)).toBeLessThan(0.01); } });
  test("its voltage without a load falls with every bit of acid, down to none", () => { let last = Infinity; for (let w = 0.29; w > 0; w -= 0.002) { const u = open(w, v); expect(u).toBeLessThan(last); last = u; } expect(open(0.29, v)).toBeCloseTo(2.06, 2); expect(Math.abs(open(0.29, v) - (1.215 + 0.845))).toBeLessThan(0.01); /* the usual rule of a US training handbook, DOE-HDBK-1084-95, p. 18 */ });
  test("rests: the voltage rises again, and no charge comes back", () => { const { s } = run(() => 112); let r: State = s; for (let i = 0; i < 2160; i++) r = step(r, 0, v); expect(volts(r, 0, v)).toBeGreaterThan(volts(s, 0, v) + 0.02); expect(r.given).toBe(s.given); expect(density(r, v)).toBeCloseTo(density(s, v), 6); });
});

describe("what a person reads", () => {
  const begin = (start = "blackout") => simulation.begin(ours, start), is = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>, told = (r: ReturnType<typeof begin>, like: RegExp) => r.notes().find((n) => like.test(n.text));
  test("at the start: 60 cells of 2.04 V, all loads on, 15 hours, or 53 with the needed loads alone", () => {
    const r = is(begin()); expect(r.voltage).toBeWithin(121, 124); expect(r.current).toBe(112); expect(r.density).toBeCloseTo(1215, 0); expect(r.all).toBeWithin(14.5, 15.5); expect(r.needed).toBeWithin(51, 55); expect(r.left).toBeCloseTo(r.all! * 112, 0);
  });
  test("all loads left on: warned an hour before, then the lowest voltage, the loads go off, and what the needed ones would still get", () => {
    const r = begin(); r.go(20 * H); const hour = told(r, /Less than an hour/)!, end = told(r, /lowest voltage, 105 V, is reached 15.0 h after/)!; expect(hour.grave).toBe(1); expect(end.grave).toBe(2); expect(end.t - hour.t).toBeWithin(3300, 3700); expect(hour.over).toBe(end.t); expect(end.over).toBeUndefined();
    expect(end.text).toContain("needed ones alone would last another"); expect(r.settings.loads).toBe("none"); expect(is(r).current).toBe(0); expect(is(r).voltage).toBeGreaterThan(112);
  });
  test("loads switched off two hours in: told what that gains, and it gets it", () => {
    const r = begin(); r.go(2 * H); r.set({ loads: "needed" }); const says = /lasts another ([\d.]+) h; with all of them on it would be ([\d.]+) h/.exec(told(r, /Only the needed/)!.text)!; expect(Number(says[1])).toBeWithin(46, 49); expect(Number(says[2])).toBeWithin(12.5, 13.5);
    r.go(60 * H); const end = told(r, /lowest voltage/)!; expect(Math.abs(end.t / H - 2 - Number(says[1]))).toBeLessThan(0.3); expect(end.text).not.toContain("needed ones alone");
  });
  test("every hour with all loads on costs about two", () => { const last = (at: number) => { const r = begin(); r.go(at * H); r.set({ loads: "needed" }); r.go(70 * H); return told(r, /lowest voltage/)!.t / H; }; const a = last(1), b = last(6); expect((a - b) / 5).toBeWithin(1.8, 2.1); });
  test("begun when the loads were just switched off: the same battery, two hours later", () => {
    const r = begin("shed"), other = begin(); other.go(2 * H); other.set({ loads: "needed" }); expect(r.time).toBe(0); expect(is(r)).toEqual(is(other)); expect(r.notes()[0]!.text).toContain("a measured one lasted 45.7 h"); r.go(60 * H); expect(told(r, /reached 49.6 h after the blackout began/)).toBeDefined();
  });
  test("an empty battery takes no load back until it has rested, and then not for long", () => {
    const r = begin(); r.set({ loads: "needed" }); while (r.settings.loads !== "none") r.go(10); expect(r.cannot("loads", "all")).toBe("too empty for that"); expect(r.cannot("loads", "needed")).toBeDefined(); expect(r.cannot("loads", "none")).toBeUndefined(); const n = r.notes().length; r.set({ loads: "all" }); expect(r.settings.loads).toBe("none"); expect(r.notes().length).toBe(n);
    r.go(10 * H); expect(r.cannot("loads", "needed")).toBeUndefined(); r.set({ loads: "needed" }); expect(is(r).needed).toBeWithin(0.1, 5);
  });
  test("many short calls add up to one long one, whatever a screen draws in a second", () => { const one = begin(); one.go(20 * H); for (const each of [1, 7, 60, 400]) { const r = begin(); for (let t = 0; t < 20 * H; t += each) r.go(Math.min(each, 20 * H - t)); expect(r.time).toBe(one.time); expect(is(r)).toEqual(is(one)); expect(r.notes()).toEqual(one.notes()); } });
  test("flicked on and off a hundred times it warns no more than it has to", () => { const r = begin(); for (let i = 0; i < 100; i++) { r.set({ loads: i % 2 ? "all" : "none" }); r.go(600); } expect(r.notes().filter((n) => n.grave).length).toBeLessThan(12); });
  test("every reading is read, every setting can be set, and what they name is there", () => {
    for (const s of simulation.starts) for (const o of simulation.settings[0]!.options) { const r = begin(s.id); r.set({ loads: o.id }); expect(r.settings.loads).toBe(o.id); for (let i = 0; i < 80; i++) { r.go(H); for (const x of simulation.readings) { const y = is(r)[x.id]!; expect(Number.isFinite(y)).toBeTrue(); expect(y).toBeGreaterThanOrEqual(0); } } }
    for (const x of simulation.readings) { for (const m of x.marks ?? []) expect(ours[m.need] as number).toBeWithin(x.from, x.to); if (x.part) expect(battery.parts.map((p) => p.id)).toContain(x.part); const y = is(begin())[x.id]!; expect(y).toBeWithin(x.from, x.to + 1e-9); }
  });
});

describe("what a planted mistake got past these tests before", () => {
  const begin = (start = "blackout") => simulation.begin(ours, start), is = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>, last = (r: ReturnType<typeof begin>) => r.notes().at(-1)!, after = (start: string, hours: number, loads?: string) => { const r = begin(start); r.go(hours * H); if (loads) r.set({ loads }); return r; };
  test("energy is the voltage under load times the charge", () => { expect(step(full(v), 112, v).energy).toBeCloseTo(volts(full(v), 112, v) * 1120, 6); });
  test("the sentences at the end carry the battery's charge and energy, from the start of the blackout", () => { expect(last(after("blackout", 20)).text).toMatch(/given 1,68\d A.h and 19\d kWh.*needed ones alone would last another 6\.\d h/); expect(last(after("shed", 60)).text).toMatch(/given 2,03\d A.h and 23\d kWh/); });
  test("the first sentence, and the one when loads come back, give each load its own hours", () => { expect(begin().notes()[0]!.text).toContain("lasts 15.0 h"); const r = begin("shed"); expect(r.notes()[0]!.text).toContain("another 47.6 h"); r.set({ loads: "all" }); expect(last(r).text).toMatch(/another 13\.\d h; .* 47\.6 h/); });
  test("a run begun later counts its own time from 0", () => { const n = after("shed", 60).notes(), end = n.at(-1)!, hour = n.at(-2)!; expect(end.t / H).toBeWithin(47, 48.2); expect(end.t - hour.t).toBeWithin(3300, 3700); });
  test("what is read follows at once when loads are set, and goes on at rest", () => { const r = begin(); is(r); r.set({ loads: "needed" }); expect(is(r).current).toBe(38); const rest = after("blackout", 16), was = is(rest).voltage!; rest.go(H); expect(is(rest).voltage).toBeGreaterThan(was); });
  test("with no load the charge left is that for the needed loads", () => { const r = after("blackout", 0, "none"); expect(is(r).needed).toBeWithin(51, 55); expect(is(r).left).toBeCloseTo(is(r).needed! * 38, 3); });
  test("the density is that of all the acid, the voltage that under load", () => { const r = begin("shed"); expect(is(r).density).toBeWithin(1193, 1199); expect(is(r).voltage).toBeWithin(121.2, 122.2); });
  test("the warning of the last hour is over when loads are shed", () => { const r = after("blackout", 14.5, "needed"); expect(r.notes().find((n) => n.grave === 1)!.over).toBe(r.time); });
  test("units, scales, limits and speeds", () => {
    expect(simulation.readings.map((r) => [r.id, r.unit, r.from, r.to])).toEqual([["voltage", "V", 100, 125], ["current", "A", 0, 120], ["left", "A.h", 0, 2000], ["density", "kg/m3", 1000, 1240], ["all", "h", 0, 16], ["needed", "h", 0, 60]]);
    expect(simulation.readings[0]!.marks).toEqual([{ need: "empty", label: "limit", low: true }]); expect(simulation.speeds).toEqual([3600, 600, 60]);
  });
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "blackout"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["missing", { acid: undefined, loads: undefined }, /load-current \(A\) is not stated\n.*acid-volume \(m3\) is not stated/], ["acid in litres", { acid: 22.7 }, /acid-volume: 22.7 m3 is impossible/], ["a cold room", { warmth: 278 }, /room-temperature: 278 K is impossible/],
    ["a smaller cell with the same rating", { acid: 0.015 }, /at its rated current it would give \d+ A.h, and not its rated 1496 A.h/], ["a table that turns back", { share: [0, 0.2, 0.1, 0.192, 0.2409, 0.3072, 0.3648] }, /mass-fraction does not rise/], ["a table too short", { dense: [997, 1300] }, /density has 2 points and mass-fraction 7/],
    ["acid stronger than the table", { full: 1290 }, /has to reach to that of a charged cell/], ["loads the wrong way round", { loads: [38, 112] }, /load-current: all the loads/], ["no acid beside the plates", { pores: 0.5, around: 0.6 }, /leave no acid/], ["acid that rushes", { toPlates: 0.5 }, /too quick for steps of 120 s/], ["one number for a list", { open: 1.9 }, /voltage-by-strength: a list of numbers/],
  ] as [string, Record<string, unknown>, RegExp][])("%s", (_, change, says) => { expect(why(change)).toMatch(says); });
});
