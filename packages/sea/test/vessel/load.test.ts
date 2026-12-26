// Boxes stowed and the ship afloat with them, on a ship that is only a plain block: everything about it can be worked out by hand.
import { describe, expect, test } from "bun:test";
import { ballast, floats, laden, leans, rolled, type Table, together } from "../../src/vessel/load.ts";
import { colourOf, spots, stow, weighed } from "../../src/vessel/stow.ts";
import { figures, stopping } from "../../src/vessel/figures.ts";

/** A block 100 m long and 20 m wide in water of 1,000 kg/m3: 2,000 t for each metre of draught; metacentre: half the draught and a twelfth of width² (or length²) over the draught. */
const D = [1, 2, 4, 6, 8], table: Table = { draught: D, displacement: D.map((d) => d * 2e6), metacentre: D.map((d) => d / 2 + 400 / 12 / d), "metacentre-along": D.map((d) => d / 2 + 1e4 / 12 / d), buoyancy: D.map(() => 0), flotation: D.map(() => 0) }, hull = { between: 100, width: 20 };
const SIZE = { length: 12, width: 2.4, height: 2.6, gap: .1 }, deck = spots({ ahead: [-20, 0, 20], up: [9, 9, 9], rows: [6, 6, 4], tiers: [3, 3, 2], fewer: [0, 0, 1] }, SIZE, true), hold = spots({ ahead: [-20, 0, 20], up: [1, 1, 1], rows: [4, 4, 4], tiers: [2, 2, 2] }, SIZE, false), BOX = { tare: 3600, limit: 28_000 };

describe("afloat", () => {
  test("a load in the middle sinks it evenly; one off the middle leans it by its moment over the weight and the metacentric height", () => {
    const s = floats(table, hull, [{ mass: 8e6, ahead: 0, port: 0, up: 5 }]); expect(s.draught).toBeCloseTo(4, 9); expect(s.trim).toBe(0); expect(Math.abs(s.heel)).toBe(0); expect(s.stiff).toBeCloseTo(2 + 400 / 48 - 5, 9);
    const port = floats(table, hull, [{ mass: 7.9e6, ahead: 0, port: 0, up: 5 }, { mass: 1e5, ahead: 0, port: 8, up: 5 }]); expect(port.heel).toBeCloseTo(-Math.atan(.1 / port.stiff), 9);
    const bow = floats(table, hull, [{ mass: 8e6, ahead: 2, port: 0, up: 5 }]); expect(bow.fore - bow.aft).toBeCloseTo(100 * 2 / (2 + 1e4 / 48 - 5), 6); expect(bow.fore).toBeGreaterThan(bow.aft);
  });
  test("weight put higher makes it less stiff and its roll slower; too high, or too much, is refused", () => {
    const at = (up: number) => floats(table, hull, [{ mass: 8e6, ahead: 0, port: 0, up }]); expect(at(9).stiff).toBeLessThan(at(5).stiff); expect(at(9).roll).toBeGreaterThan(at(5).roll); expect(() => at(11)).toThrow("would not stay upright"); expect(() => floats(table, hull, [{ mass: 2e7, ahead: 0, port: 0, up: 1 }])).toThrow("outside its table");
  });
  test("ballast is taken until it lies deep enough, stands stiffly enough and trims well, and no more", () => {
    const own = [{ mass: 6e6, ahead: -3, port: 0, up: 7 }], tanks = [{ mass: 2e6, ahead: 40, port: 0, up: 1 }, { mass: 3e6, ahead: 0, port: 0, up: 1 }], aims = { draught: 4, stiff: 1, stern: .5, within: .3, most: 14e6 }, water = ballast(table, hull, own, tanks, aims), s = floats(table, hull, [...own, ...water]);
    expect(s.draught).toBeWithin(3.99, 4.3); expect(Math.abs(s.aft - s.fore - .5)).toBeLessThan(.32); expect(water[0]!.mass).toBeGreaterThan(0); water.forEach((w, i) => expect(w.mass).toBeLessThanOrEqual(tanks[i]!.mass));
    expect(ballast(table, hull, [{ mass: 1e7, ahead: 0, port: 0, up: 5 }], tanks, { ...aims, stern: 0 }).every((w) => w.mass === 0)).toBe(true);
  });
  test("a turn to starboard lays it over to port, harder when it stands less stiffly; let go, it swings back and comes to rest", () => {
    const s = floats(table, hull, [{ mass: 8e6, ahead: 0, port: 0, up: 8 }]), over = leans(s, 8, 1); expect(over).toBeLessThan(0); expect(leans(s, 8, -1)).toBeCloseTo(-over, 12); expect(leans(floats(table, hull, [{ mass: 8e6, ahead: 0, port: 0, up: 5 }]), 8, 1)).toBeGreaterThan(over);
    let r: [number, number] = [over, 0], crossed = 0; for (let t = 0; t < 40 * s.roll; t += .1) { const next = rolled(r, 0, s.roll, .1); if (Math.sign(next[0]) !== Math.sign(r[0])) crossed ||= t; expect(Math.abs(next[0])).toBeLessThanOrEqual(Math.abs(over) * 1.01); r = next; } expect(crossed).toBeWithin(s.roll * .2, s.roll * .3); expect(Math.abs(r[0])).toBeLessThan(1e-6);
  });
  test("a heavier ship gathers way and stops more slowly", () => {
    const at = (displacement: number) => ({ displacement, draught: displacement / 2e6 }), f = figures({ length: 100, width: 20, displacement: 8e6, "top-speed": 8, power: 4e6 }), heavy = laden(f, at(8e6), at(12e6), 8), light = laden(f, at(8e6), at(5e6), 8.5); expect(laden(f, at(8e6), at(8e6), 8)).toEqual(f); expect(heavy.gains).toBeCloseTo(f.gains * 2 / 3, 12); expect(stopping(heavy, 7).reach).toBeGreaterThan(stopping(f, 7).reach); expect(stopping(light, 7).reach).toBeLessThan(stopping(f, 7).reach); expect(light.top).toBe(8.5);
  });
  test("a heavier ship's thrusters push it as those of a ship whose facts state that weight and draught", () => {
    const of = (displacement: number, draught: number) => ({ length: 100, width: 20, displacement, draught, "top-speed": 8, power: 4e6, "thruster-pull": 2e5, "thruster-place": 40 }), light = of(8e6, 4), heavy = of(12e6, 6), got = laden(figures(light), light, heavy, 8).thrusters!, want = figures(heavy).thrusters!;
    expect(laden(figures(light), light, light, 8)).toEqual(figures(light)); expect(got.at).toBe(want.at); for (const what of ["pull", "water", "side"] as const) expect(got[what] / want[what]).toBeCloseTo(1, 12);
  });
});

describe("stowed", () => {
  const places = [...hold, ...deck], boxes = weighed(places.length, 3, BOX), plan = stow(places, boxes, 60_000, { ahead: 0, port: 0 }), heavy = (b: { tare: number; cargo: number }) => b.tare + b.cargo;
  test("every place once, the outer rows as many tiers lower as said, and the same plan for the same seed", () => { expect(deck.length).toBe(6 * 3 * 2 + 4 * 2 - 2); expect(new Set(places.map((s) => [s.deck, s.bay, s.row, s.tier].join())).size).toBe(places.length); expect(stow(places, weighed(places.length, 3, BOX), 60_000, { ahead: 0, port: 0 })).toEqual(plan); });
  test("boxes differ: some empty, none over its limit, no two weights the same rule of all", () => { const many = weighed(2000, 1, BOX), empty = many.filter((b) => !b.cargo).length / 2000; expect(empty).toBeWithin(.12, .18); expect(Math.max(...many.map((b) => b.cargo))).toBeLessThanOrEqual(BOX.limit); expect(new Set(many.map(heavy)).size).toBeGreaterThan(1500); });
  test("the heavy ones lie below, no box hangs, no stack on deck weighs more than it may, and what finds no place stays ashore", () => {
    const mean = (l: typeof plan) => l.reduce((a, b) => a + heavy(b), 0) / l.length; expect(mean(plan.filter((b) => !b.deck))).toBeGreaterThan(mean(plan.filter((b) => b.deck))); const at = new Map(plan.map((b) => [[b.deck, b.bay, b.row, b.tier].join(), b])); for (const b of plan) if (b.tier) expect(at.has([b.deck, b.bay, b.row, b.tier - 1].join())).toBe(true);
    const stacks = new Map<string, number>(); for (const b of plan) if (b.deck) stacks.set(`${b.bay}/${b.row}`, (stacks.get(`${b.bay}/${b.row}`) ?? 0) + heavy(b)); expect(Math.max(...stacks.values())).toBeLessThanOrEqual(60_000); expect(stow(deck, boxes, 20_000, { ahead: 0, port: 0 }).length).toBeLessThan(deck.length);
  });
  test("the sides balance, or lean to where the planner is told", () => { const middle = (l: typeof plan) => together(l.map((b) => ({ mass: heavy(b), ahead: b.ahead, port: b.port, up: b.up }))); expect(Math.abs(middle(plan).port)).toBeLessThan(.05); expect(middle(stow(places, boxes, 60_000, { ahead: 0, port: .4 })).port).toBeGreaterThan(.15); });
  test("a colour follows from the place alone", () => expect(plan.every((b) => b.colour === colourOf(b))).toBe(true));
});
