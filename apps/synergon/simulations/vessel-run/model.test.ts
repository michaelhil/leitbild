// The vessel run, sailed with a stand-in that is nothing but facts, and with four other sets of facts as unlike each other as vessels are: no vessel has a name here.
// The exercise is sailed by a script that holds the order levers as a person holds the arrows, by every vessel of the table too, from its own sheet; and the run
// is put through what the drive check asks of the first component of every steered simulation, for more kinds of vessel than that check drives.
import { describe, expect, test } from "bun:test";
import { COMMON, read } from "@shared/components";
import { FACTS, headingOf, KNOT, MISSES, OPEN, PATTERN, SAILS, TURN, turnTo } from "@leitbild/sea"; import { readFileSync } from "node:fs";
import type { ComponentCard } from "../../shared/component-card.ts";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { SIMULATIONS } from "../index.ts";
import { WATER } from "../practice-water.ts";
import { controls, open, vesselRun, type Vessel } from "./model.ts";
import { pilot } from "./pilot.ts";

const lib = read([import.meta.dir + "/..", import.meta.dir + "/../../assets", COMMON]), own = facts(lib, lib.comps.get("vessel-run")!);
/** A vessel that is only what a fact sheet says, each fact in the unit its sheet would use, a table's figures with commas between them; the run's own facts come from its file, as at a build. */
const vessel = (row: Vessel, sheet: Record<string, string>) => {
  const stated = Object.entries(sheet).map(([name, text]) => { const [value, unit] = text.split(" "), all = value!.split(",").map(Number); return { name, label: name, value: all.length > 1 ? all : all[0]!, unit: unit! }; });
  return { row, values: simulationValues(vesselRun(row), { id: "a-vessel", facts: stated, parts: [] } as unknown as ComponentCard, own, lib.words) };
};
/** The stand-in: a work boat of 15 m of which only the five facts every vessel states are known. */
const STAND_IN = vessel({ states: [] }, { length: "15 m", width: "4.5 m", displacement: "24 t", "top-speed": "22 km/h", power: "300 kW" });
/** Four more, as unlike as vessels are: an open boat that planes, a sailing yacht, a double-ended ferry, a cargo ship with its trial figures. */
const OTHERS = {
  "open boat": vessel({ states: ["service-speed", "turning-circle"] }, { length: "6 m", width: "2.2 m", displacement: "1.3 t", "top-speed": "65 km/h", "service-speed": "40 km/h", power: "85 kW", "turning-circle": "12 m" }),
  "sailing yacht": vessel({ states: ["service-speed"], sails: true }, { length: "11 m", width: "3.5 m", displacement: "6 t", "top-speed": "13 km/h", "service-speed": "11 km/h", power: "21 kW", "wind-speed": "4,7 m/s", "angle-close-hauled": "46,42 deg", "speed-close-hauled": "2.4,3 m/s", "speed-wind-abeam": "2.9,3.6 m/s", "speed-wind-astern": "2.2,3.1 m/s" }),
  ferry: vessel({ states: ["service-speed"], screws: ["propeller"] }, { length: "140 m", width: "21 m", displacement: "5000 t", "top-speed": "28 km/h", "service-speed": "25 km/h", power: "4500 kW", "propeller-speed": "180 rpm" }),
  "cargo ship": vessel({ states: ["service-speed", "stopping-distance", "stopping-speed", "reversal-time", "tactical-diameter"] }, { length: "140 m", width: "22 m", displacement: "13000 t", "top-speed": "33 km/h", "service-speed": "31 km/h", power: "8400 kW", "stopping-distance": "900 m", "stopping-speed": "29 km/h", "reversal-time": "45 s", "tactical-diameter": "600 m" }),
};
type Rig = ReturnType<typeof open>; const begin = ({ row, values }: typeof STAND_IN, start = "open") => open(row, values, start);
const now = (m: Rig) => m.run.read() as Record<string, number>, said = (m: Rig, part: string) => m.run.notes().filter((n) => n.text.includes(part)).length;
const go = (m: Rig, levers: Record<string, number>, seconds: number) => { m.run.steer!(levers); m.run.go(seconds); return now(m); };
/** Sailed by the script until it lies alongside, or for too long: how long it took, s, and how near the quay it ever came, m. */
const sailed = (m: Rig, most = 3 * 3600) => { const hand = pilot(m.g); let least = Infinity; for (; m.run.time < most && !said(m, "Alongside"); least = Math.min(least, now(m).quay!)) go(m, hand(m.run.place!(), m.run.read()).levers, .2); return { took: m.run.time, least }; };

describe("the exercise, sailed by orders alone", () => {
  test("the stand-in goes once round the four marks and lies alongside the quay, without touching it", () => {
    const m = begin(STAND_IN), { took, least } = sailed(m), is = now(m);
    for (const n of [1, 2, 3]) expect(said(m, `Mark ${n} of 4 rounded`)).toBe(1); expect(said(m, "The last mark is rounded")).toBe(1); expect(said(m, "Alongside: stopped")).toBe(1);
    expect(is.touches).toBe(0); expect(least).toBeGreaterThan(0); expect(is.quay).toBeWithin(0, WATER.alongside.off * m.g.f.width); expect(Math.abs(is.knots!) * KNOT).toBeLessThanOrEqual(WATER.alongside.still);
    expect(Math.min(is.heading!, 360 - is.heading!)).toBeLessThan(WATER.alongside.turned); expect(took).toBeLessThan(900);
  });
  for (const [what, v] of Object.entries(OTHERS)) test(`so does a ${what}, on a water laid out by its own turning and stopping`, () => {
    const m = begin(v), { least } = sailed(m); expect(said(m, "The last mark is rounded")).toBe(1); expect(said(m, "Alongside: stopped")).toBe(1); expect(now(m).touches).toBe(0); expect(least).toBeGreaterThan(0);
  });
  const table = Object.entries(SIMULATIONS).filter(([, s]) => s.name === "vessel-run"); test("the table has a vessel", () => { expect(table.length).toBeGreaterThan(0); });
  for (const [id, { load }] of table) test(`so does the ${id} of the library, by the facts of its own sheet`, async () => {
    const { needs } = (await load()).simulation, row: Vessel = { states: (Object.keys(OPEN) as (keyof typeof OPEN)[]).filter((k) => k in needs), ...(Object.keys(SAILS).every((k) => k in needs) ? { sails: true } : {}), ...("ballast-tanks" in needs ? { carries: true } : {}) };
    const values = simulationValues(vesselRun(row), card(lib, id), own, lib.words), m = begin({ row, values }), { least } = sailed(m);
    expect(said(m, "The last mark is rounded")).toBe(1); expect(said(m, "Alongside: stopped")).toBe(1); expect(now(m).touches).toBe(0); expect(least).toBeGreaterThan(0);
  });
  test("a leg is ten lengths at least, and longer for what turns wide or stops late; marks and quay keep their places in legs", () => {
    const small = begin(STAND_IN).g, ship = begin(OTHERS["cargo ship"]).g; expect(small.leg).toBeGreaterThanOrEqual(10 * 15); expect(ship.leg).toBeGreaterThan(1.5 * 900); expect(ship.leg / 140).toBeGreaterThan(small.leg / 15);
    for (const g of [small, ship]) { expect(g.sea.marks.map((p) => [p.east / g.leg, p.north / g.leg])).toEqual(WATER.marks.map(([e, n]) => [e, n])); expect(g.sea.world.water).toBe(true); expect(g.sea.world.things.map((t) => t.is)).toEqual(["buoy", "buoy", "buoy", "buoy", "quay"]); }
  });
});

describe("what the drive check asks of the first vessel in the table", () => {
  /** A lever held until something is so, as the check holds a key: for eight seconds at most. */
  const hold = (m: Rig, levers: Record<string, number>, so: () => boolean) => { for (let t = 0; t < 8 && !so(); t += .05) go(m, levers, .05); return so(); };
  const gone = (m: Rig, from: { x: number; y: number }) => Math.hypot(m.run.place!().x - from.x, m.run.place!().y - from.y);
  for (const [what, v] of [["the stand-in", STAND_IN], ["an open boat", OTHERS["open boat"]]] as const) {
    test(`${what}: the thrust handle drives it, and the helm to "Right" turns it to the right`, () => {
      const m = begin(v), from = m.run.place!(); expect(hold(m, { ahead: 1 }, () => gone(m, from) > 1)).toBe(true); const yaw = m.run.place!().yaw; expect(hold(m, { ahead: 1, steer: -1 }, () => m.run.place!().yaw - yaw < -.05)).toBe(true); expect(Math.abs(turnTo(headingOf(m.run.place!().yaw), now(m).heading!))).toBeLessThan(2);
    });
    test(`${what}: the up arrow drives it and the left arrow turns it to the left, and the settings say that orders steer`, () => {
      const m = begin(v), from = m.run.place!(); expect(hold(m, { go: 1 }, () => gone(m, from) > 1)).toBe(true); const yaw = m.run.place!().yaw; expect(hold(m, { go: 1, turn: 1 }, () => m.run.place!().yaw - yaw > .05)).toBe(true); expect(m.run.settings.steers).toBe("orders");
    });
    test(`${what}: a switch stands where its key puts it, and a lever still held has the vessel again`, () => {
      const m = begin(v); go(m, { go: 1 }, 3); for (const to of ["stop", "steady"]) { m.run.set({ steers: to }); expect(m.run.settings.steers).toBe(to); } const from = m.run.place!(); m.run.steer!({ go: -1 }); m.run.set({ steers: "stop" }); expect(hold(m, { go: -1 }, () => gone(m, from) > .3)).toBe(true);
    });
  }
  test("its table: the levers the check looks for, under names no other lever has, with a way to the right and none called back", () => {
    const all = [...controls.flatMap((c) => c.by.flat()), ...vesselRun({ states: [], sails: true }).settings.flatMap((s) => [...new Set(s.options.flatMap((o) => o.by ?? []))])]; expect(all.filter((k, i) => all.indexOf(k) < i)).toEqual([]);
    expect(controls.find((c) => c.signal === "ahead")!.by[1]).toEqual(["KeyW", "button7"]); expect(controls.find((c) => c.signal === "steer")!.ends[0]).toBe("Right"); expect(controls.map((c) => c.ends[0])).not.toContain("Back");
  });
});

describe("orders", () => {
  test("an arrow that is only pushed part of its way gives one step however long", () => { const m = begin(STAND_IN); go(m, { turn: -.5, go: .9 }, 5); expect(now(m).course).toBe(5); expect(now(m).ordered).toBeCloseTo(1, 9); go(m, {}, .2); go(m, { turn: -.5 }, 5); expect(now(m).course).toBe(10); });
  test("one touch of an arrow is one step: five degrees, one knot; held, it goes on step by step", () => {
    const m = begin(STAND_IN); go(m, { turn: -1 }, .1); go(m, {}, .5); expect(now(m).course).toBe(5); go(m, { go: 1 }, .1); go(m, {}, .5); expect(now(m).ordered).toBeCloseTo(1, 9);
    go(m, { turn: 1 }, 2); go(m, {}, .5); expect(now(m).course).toBe(340); go(m, { go: 1 }, 1.2); expect(now(m).ordered).toBeCloseTo(4, 9);
  });
  test("an order takes effect after its delay and not before, and the steersman then brings the vessel there", () => {
    const m = begin(STAND_IN); go(m, { go: 1 }, .1); go(m, {}, .8); expect(now(m).thrust).toBe(0); go(m, {}, .4); expect(now(m).thrust).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) { go(m, { go: 1 }, .1); go(m, {}, .1); } go(m, { turn: -1 }, 2.4); const is = go(m, {}, 60); expect(is.ordered).toBeCloseTo(6, 6); expect(is.knots).toBeCloseTo(6, 1); expect(is.course).toBe(30); expect(is.heading).toBeCloseTo(30, 0);
  });
  test("the ordered speed stops at what the vessel can do, ahead and astern", () => { const m = begin(STAND_IN); go(m, { go: 1 }, 20); expect(now(m).ordered).toBeCloseTo(11, 9); go(m, { go: -1 }, 40); expect(now(m).ordered).toBeLessThan(0); expect(now(m).ordered).toBeGreaterThanOrEqual(-11); });
  test("Stop takes the way off; Steady brings it back to the heading it had when that was said", () => {
    const m = begin(STAND_IN), off = () => Math.abs(turnTo(now(m).heading!, held)); go(m, { ahead: 1 }, 15); expect(now(m).knots).toBeGreaterThan(8); go(m, { steer: 1 }, 4); m.run.set({ steers: "steady" }); const held = now(m).course!; go(m, {}, 10); const swung = off(); expect(swung).toBeGreaterThan(10); go(m, {}, 30); expect(off()).toBeLessThan(swung / 5); expect(now(m).knots).toBeGreaterThan(8);
    m.run.set({ steers: "stop" }); go(m, {}, 60); expect(Math.abs(now(m).knots!)).toBeLessThan(.2); expect(said(m, "Stop: the steersman takes the way off")).toBe(1);
  });
});

describe("by hand", () => {
  test("the thrust handle stays where it was put, and the vessel comes to its top speed and no more", () => {
    const m = begin(STAND_IN); go(m, { ahead: 1 }, 1); expect(now(m).ahead).toBeCloseTo(.5, 6); go(m, {}, 5); expect(now(m).ahead).toBeCloseTo(.5, 6); expect(now(m).knots).toBeGreaterThan(2); go(m, { ahead: 1 }, 5); expect(go(m, {}, 120).knots).toBeCloseTo(22 / 3.6 / KNOT, 1);
  });
  test("the helm comes back when it is let go; it turns to starboard for \"Right\", and the wheel's reading says left is up, as in every vehicle of the house", () => {
    const m = begin(STAND_IN); go(m, { ahead: 1 }, 10); const is = go(m, { steer: -1 }, 6); expect(is.heading).toBeGreaterThan(5); expect(is.heading).toBeLessThan(180); expect(is.steer).toBeLessThan(-.5); expect(is.helm).toBeGreaterThan(50); expect(go(m, {}, 10).steer).toBeCloseTo(0, 6);
  });
  test("a hand on the helm takes the course from the steersman and leaves him the speed; a hand on the handle takes that too", () => {
    const m = begin(STAND_IN); for (let i = 0; i < 6; i++) { go(m, { go: 1 }, .1); go(m, {}, .1); } go(m, {}, 30); expect(m.run.settings.steers).toBe("orders"); go(m, { steer: -1 }, 5); expect(m.run.settings.steers).toBe("orders"); expect(now(m).course).toBe(now(m).heading);
    expect(go(m, {}, 30).knots).toBeCloseTo(6, 0); go(m, { ahead: -1 }, .5); expect(m.run.settings.steers).toBe("hand"); expect(now(m).ordered).toBe(now(m).knots);
  });
  test("into the quay it stops dead and says so; it comes away the other way", () => {
    const m = begin(STAND_IN, "quay"); go(m, { ahead: 1 }, 6); go(m, { ahead: 1, steer: 1 }, 40); expect(now(m).touches).toBe(1); expect(said(m, "It has touched the quay")).toBe(1); expect(now(m).knots).toBe(0); expect(now(m).quay).toBeGreaterThan(0);
    go(m, { ahead: -1 }, 20); expect(now(m).quay).toBeGreaterThan(1); expect(now(m).touches).toBe(1);
  });
});

describe("what it tells", () => {
  test("its first notes say what was taken for every fact the vessel does not state; a vessel that states them hears less", () => {
    const first = (m: Rig) => m.run.notes().filter((n) => n.t === 0).map((n) => n.text), bare = first(begin(STAND_IN)), full = first(begin(OTHERS["cargo ship"])); expect(bare.length).toBeGreaterThan(full.length);
    expect(bare.at(-1)).toContain("Round the four marks"); expect(first(begin(STAND_IN, "quay")).at(-1)).toContain("The quay is ahead to port");
  });
  test("what it leaves out is the law's own list, and something about this water", () => { const { misses } = vesselRun({ states: [] }); for (const x of MISSES) expect(misses).toContain(x); expect(misses.length).toBeGreaterThan(MISSES.length); });
  test("it needs the five facts of every vessel and those its row says it states, each in the law's unit, and refuses a vessel that lacks one", () => {
    const sim = vesselRun({ states: ["stopping-distance"], sails: true }), stated = Object.values(sim.needs).filter((n) => !n.own).map((n) => [n.fact, n.unit]);
    expect(stated).toEqual([...Object.entries(FACTS), ["stopping-distance", OPEN["stopping-distance"]], ["wind-speed", "m/s"], ["angle-close-hauled", "deg"], ["speed-close-hauled", "m/s"], ["speed-wind-abeam", "m/s"], ["speed-wind-astern", "m/s"]]);
    const { power: _, ...less } = STAND_IN.values as Record<string, number>; expect(() => open({ states: [] }, less, "open")).toThrow("power (W) is not stated"); expect(() => open({ states: [] }, { ...STAND_IN.values, length: 0 }, "open")).toThrow("length: 0 m is impossible");
  });
  test("every reading it names it gives, and no other; the screw turns only for a vessel whose row names one", () => {
    const m = begin(OTHERS.ferry), sim = vesselRun(OTHERS.ferry.row); expect(Object.keys(m.run.read()).sort()).toEqual(sim.readings.map((r) => r.id).sort()); expect(sim.turns).toEqual([{ by: "screw", parts: ["propeller"] }]); expect(vesselRun({ states: [] }).turns).toBeUndefined();
    go(m, { ahead: 1 }, 60); expect(now(m).screw).toBeGreaterThan(100); expect(go(begin(STAND_IN), { ahead: 1 }, 10).screw).toBe(0);
  });
  test("between two steps it is drawn between them, heading as the house draws a yaw; and what was kept goes on as if nothing had been", () => {
    const m = begin(STAND_IN); go(m, { ahead: 1 }, 20); const a = m.run.place!(); m.run.go(.05); const b = m.run.place!(); m.run.go(.05); const c = m.run.place!(); expect(b.y - a.y).toBeCloseTo(c.y - b.y, 3); expect(b.y).toBeGreaterThan(a.y); expect(headingOf(a.yaw)).toBeCloseTo(now(m).heading!, 6);
    const kept = JSON.parse(JSON.stringify(m.state)), on = open(STAND_IN.row, STAND_IN.values, "open", kept); for (const x of [m, on]) go(x, { ahead: 1, steer: .5 }, 7.3); expect(on.run.place!()).toEqual(m.run.place!()); expect(on.run.read()).toEqual(m.run.read());
  });
});

describe("under sail", () => {
  const yacht = OTHERS["sailing yacht"];
  test("with the wind abeam it sails at the speed its sheet gives for that, engine stopped; head to wind it does not sail", () => {
    const m = begin(yacht); m.run.set({ sails: "set" }); expect(said(m, "Sails set. The wind is from 250°, 13.6 knots")).toBe(1); m.run.set({ sails: "down" }); expect(said(m, "Sails down")).toBe(1);
    const beam = begin(yacht); beam.state.m = { ...beam.state.m, heading: WATER.wind.from + 90 - 360 }; beam.run.set({ sails: "set" }); expect(go(beam, {}, 40).knots! * KNOT).toBeCloseTo(3.6, 1); expect(now(beam).thrust).toBeCloseTo(0, 6);
    const head = begin(yacht); head.state.m = { ...head.state.m, heading: WATER.wind.from }; head.run.set({ sails: "set" }); expect(Math.abs(go(head, {}, 40).knots!)).toBeLessThan(.05);
  });
  test("a vessel without sails has no such switch, and is told why not if it is asked", () => { expect(vesselRun({ states: [] }).settings.map((s) => s.id)).toEqual(["steers"]); const m = begin(STAND_IN); expect(m.run.cannot("sails", "set")).toBe("No sails"); m.run.set({ sails: "set" }); expect(m.run.settings).toEqual({ steers: "hand" }); expect(() => begin(STAND_IN, "harbour")).toThrow("has no start"); });
});

describe("a ship that carries boxes", () => {
  const row: Vessel = { states: ["service-speed", "stopping-distance", "stopping-speed", "reversal-time", "tactical-diameter"], carries: true }, id = "container-feeder-ship", ship = { row, values: simulationValues(vesselRun(row), card(lib, id), own, lib.words) }, at = (load: string) => { const m = begin(ship); m.run.set({ load }); return m; }, V = ship.values as Record<string, number>;
  test("it begins with a full deck and says what is on board; every place on deck has its box, those in the holds are not shown", () => { const m = begin(ship); expect(m.run.settings.load).toBe("full"); expect(said(m, "361 boxes")).toBe(1); expect(m.run.aboard!().length).toBe(264); expect(at("half").run.aboard!().length).toBe(132); expect(at("empty").run.aboard!().length).toBe(0); });
  test("the more it carries the deeper it lies, the less stiffly it stands and the slower it rolls", () => {
    const [empty, half, full] = ["empty", "half", "full"].map((l) => now(at(l))); for (const [a, b] of [[empty!, half!], [half!, full!]]) { expect(b!.weight).toBeGreaterThan(a!.weight!); expect(b!.fore! + b!.aft!).toBeGreaterThan(a!.fore! + a!.aft!); expect(b!.stiff).toBeLessThan(a!.stiff!); expect(b!.roll).toBeGreaterThan(a!.roll!); }
    expect(empty!.fore! / 2 + empty!.aft! / 2).toBeCloseTo(4.8, 0); expect(full!.fore! / 2 + full!.aft! / 2).toBeWithin(6.5, 7.4); expect(full!.stiff).toBeWithin(.8, 2); for (const s of [empty!, half!, full!]) { expect(Math.abs(s.heel!)).toBeLessThan(.3); expect(s.aft! - s.fore!).toBeWithin(-.1, 1.4); expect(s.weight! * 1000).toBeLessThanOrEqual(V.displacement!); }
  });
  test("the same boxes stowed heavy to port lay it over to port, and it is drawn so: lower, trimmed and leaning", () => { const m = at("aside"); go(m, {}, 200); expect(now(m).cargo).toBeCloseTo(now(at("full")).cargo!, 6); expect(now(m).heel).toBeWithin(-8, -2); const p = m.run.place!(); expect(p.roll * 180 / Math.PI).toBeCloseTo(now(m).heel!, 1); expect(p.z).toBeCloseTo(7.33 - (now(m).fore! + now(m).aft!) / 2, 1); expect(Math.sign(p.pitch)).toBe(Math.sign(now(m).fore! - now(m).aft!)); });
  test("light it is quicker off the mark and faster in the end; the load changes only while it lies still", () => {
    const [light, full] = ["empty", "full"].map((l) => { const m = at(l); go(m, { ahead: 1 }, 60); return m; }); expect(now(light!).knots).toBeGreaterThan(now(full!).knots!); expect(light!.run.cannot("load", "full")).toBe("Stop first"); light!.run.set({ load: "full" }); expect(light!.run.settings.load).toBe("empty"); expect(said(light!, "only while the ship lies still")).toBe(1);
    go(light!, {}, 1500); go(full!, {}, 1500); expect(now(light!).knots).toBeCloseTo(19, 0); expect(now(full!).knots).toBeWithin(18, 18.6);
  });
  test("a hard turn to starboard lays it over to port, and then it comes upright again", () => { const m = at("full"); go(m, { ahead: 1 }, 400); go(m, { steer: -1 }, 60); const heel = now(m).heel!; expect(heel).toBeWithin(-15, -1); go(m, {}, 400); expect(Math.abs(now(m).heel!)).toBeLessThan(.4); });
  test("what was kept goes on as if nothing had been", () => { const m = at("half"); go(m, { ahead: 1, steer: 1 }, 40); const on = open(row, ship.values, "open", JSON.parse(JSON.stringify(m.state))); for (const x of [m, on]) go(x, { ahead: 1 }, 9); expect(on.run.place!()).toEqual(m.run.place!()); expect(on.run.read()).toEqual(m.run.read()); });
  test("the plain boxes of its model stand where the run has the real ones, in the same colours", () => {
    const { cargo, hull } = Object.fromEntries(["cargo", "hull"].map((k) => [k, Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/${id}/params/${k}.toml`, "utf8"))])) as Record<string, Record<string, Record<string, { value: unknown }>>>, c = cargo!.cargo!, length = hull!.hull!.length!.value as number, l = (k: string) => ship.values[k] as readonly number[];
    (c.bays!.value as number[][]).forEach(([s, base, rows, fewer], i) => { expect(l("deck-bays-ahead")[i]).toBeCloseTo(s! + V["carries/length"]! / 2 - length / 2, 1); expect(l("deck-bays-up")[i]).toBeCloseTo(base! + V.draught!, 6); expect(l("deck-bays-rows")[i]).toBe(rows!); expect(l("deck-bays-fewer")[i]).toBe(fewer!); }); expect(c.full!.value).toEqual(l("deck-bays-tiers")); expect(c.part!.value).toEqual(l("deck-bays-half")); expect(c.gap!.value).toBe(V["row-gap"]!); expect(c.box!.value).toEqual([V["carries/length"]!, V["carries/width"]!, V["carries/height"]!]); expect(c.pattern!.value).toEqual([...PATTERN]); expect(c.turn!.value).toEqual([...TURN]);
  });
  test("the table it floats by is that of the hull as it is drawn", async () => {
    const { breadth, sectionAt } = await import("../../assets/container-feeder-ship/src/lib/lines.ts"), told = Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/${id}/params/hull.toml`, "utf8")) as unknown as { lines: Record<string, { value: number[] }>; hull: Record<string, { value: number }> }, lines = Object.fromEntries(Object.entries(told.lines).map(([k, v]) => [k, v.value])) as never, T = told.hull.draught!.value, long = told.hull.length!.value, l = (k: string) => ship.values[k] as readonly number[];
    l("table-draught").forEach((draught, i) => {
      let volume = 0, ahead = 0, up = 0, across = 0; const ds = 1, n = Math.round(draught / .1), dz = draught / n;
      for (let s = ds / 2; s < long; s += ds) { const q = sectionAt(lines, s), wide = q.keel < draught - T ? breadth(q, draught - T - 1e-6) : 0; across += 2 / 3 * wide ** 3 * ds; for (let k = 0; k < n; k++) { const z = (k + .5) * dz, piece = 2 * breadth(q, z - T) * ds * dz; volume += piece; ahead += piece * (s - long / 2); up += piece * z; } }
      expect(volume * 1025 / l("table-displacement")[i]!).toBeCloseTo(1, 1.7); expect(ahead / volume).toBeCloseTo(l("table-buoyancy")[i]!, 0); expect((up + across) / volume).toBeCloseTo(l("table-metacentre")[i]!, 0.5);
    });
  });
});
