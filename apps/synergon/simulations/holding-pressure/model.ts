// The pressurizer at work: water pushed in and drawn out by the loops, heaters, spray, and steam let off at the top. What water and steam do in
// the vessel is vessel.ts; here is what stands round it: the reactor and its loops as one body of water that swells, shrinks and, when the
// pressure is gone, boils; the controls; and what a person sets. It reads no clock, no file and no default: all it knows arrives as values.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { LIST, OWN, choice, line, need, telling, uneven } from "../plant-run.ts";
import { Vessel, boiling, water, type Shape, type Table } from "./vessel.ts";

const needs = {
  // the vessel
  room: need("volume", "m3", 1, 200), across: need("inside-diameter", "m", .3, 5), straight: need("cylinder-length", "m", 1, 30), thick: need("wall-thickness", "m", .01, .3), loses: need("heat-loss", "kW", 0, 1000),
  pressure: need("operating-pressure", "MPa", 1, 18), level: need("level", "%", 20, 90), resting: need("level-zero-power", "%", 18, 90), cutoff: need("level-heaters-off", "%", 5, 50),
  bore: need("surge-bore", "m", .05, 1), fine: need("heaters-proportional", "kW", 0, 5000), backup: need("heaters-backup", "kW", 0, 1e4), spray: need("spray-flow", "kg/s", 1, 500), drip: need("spray-bypass", "kg/s", 0, 5),
  // its valves and set points, absolute
  opens: need("relief-opens", "MPa", 1, 18), closes: need("relief-closes", "MPa", 1, 18), relief: need("relief-flow", "kg/s", 1, 200), block: need("block-valve-time", "s", 1, 120),
  lifts: need("safety-opens", "MPa", 1, 18), safety: need("safety-flow", "kg/s", 1, 1000), accumulation: need("safety-accumulation", "1", .001, .2), blowdown: need("safety-blowdown", "1", .001, .3),
  heat: need("heaters-on-below", "MPa", 1, 18), wets: need("spray-on-above", "MPa", 1, 18), low: need("low-pressure-stop", "MPa", 1, 18), high: need("high-pressure-stop", "MPa", 1, 18), injection: need("injection-starts", "MPa", 1, 18),
  // what stands round it
  loops: need("loops-room", "m3", 10, 1000, OWN), hot: need("hot-side", "K", 450, 615, OWN), cold: need("cold-side", "K", 400, 610, OWN), calm: need("resting", "K", 400, 610, OWN), settles: need("settles", "s", 5, 600, OWN), pushes: need("pushes", "kg/s", 1, 200, OWN), yields: need("yields", "kg/s", 50, 4000, OWN),
  wide: need("spray-full-at", "MPa", 1, 18, OWN), fineFrom: need("heaters-fine-from", "MPa", 1, 18, OWN), fineTo: need("heaters-fine-to", "MPa", 1, 18, OWN), watery: need("water-share", "1", 1, 6, OWN), rises: need("relief-rises", "1", .001, .2, OWN),
  conducts: need("wall-conducts", "W/K", 5, 400, OWN), holds: need("wall-holds", "J/K", 1e6, 1e7, OWN), change: need("at-boiling", "W/(m2.K)", 100, 1e5, OWN), still: need("at-water", "W/(m2.K)", 10, 1e5, OWN), dry: need("at-steam", "W/(m2.K)", 0, 1e4, OWN), stirs: need("stirs", "1", 0, 200, OWN),
  // water and steam
  p: need("boiling-pressure", "MPa", .1, 22, LIST), t: need("boiling-temperature", "K", 300, 650, LIST), hw: need("boiling-water-heat", "kJ/kg", 100, 2100, LIST), hs: need("steam-heat", "kJ/kg", 2000, 2900, LIST), ds: need("steam-density", "kg/m3", .5, 330, LIST), tHot: need("hot-steam-temperature", "K", 300, 900, LIST), dHot: need("hot-steam-density", "kg/m3", .5, 330, LIST),
  h: need("water-heat", "kJ/kg", 0, 2100, LIST), th: need("water-temperature", "K", 270, 650, LIST), d: need("water-density", "kg/m3", 300, 1010, LIST), dMore: need("water-density-pressed", "kg/m3", 300, 1020, LIST),
} satisfies Record<string, Need>;
type Lists = keyof Table;
/** The same values, each number a number and each list a list. */
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes, and in which water finds its way between loops and vessel; by how many % the level has to be back before the heaters may work again; how much of the loops' water may be left before the run stops.
 *  What follows is how the run is drawn, not worked out: into how many pieces the water is cut; how far the bubbles rise, m; from one bead of the surge line to the next, m, and how many times
 *  slower than the water they run, so that the eye can follow; and the rings of drops, from one to the next, m, how fast they fall with the spray fully open, m/s, and below which share of it none is drawn. */
const STEP = .05, EVENS = .5, AGAIN = 3, ENDS = .4, PIECES = 6, CLIMBS = 1.8, BEADS = .4, SLOWER = 20, RINGS = 5, DROPS = .36, FALLS = .3, TRICKLE = .05;
/** On by so much, and round again. */
const round = (x: number, by: number, all: number) => ((x + by) % all + all) % all;
/** The room of the two half balls is one ball's. Height of the water above the lower end of the straight part, m, for a share of the room. */
export const height = (v: V, share: number) => { const r = v.across / 2; return Math.max(0, Math.min(v.straight, (share * v.room - 2 / 3 * Math.PI * r ** 3) / (Math.PI * r * r))); };

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    const rising = ["injection", "low", "heat", "fineFrom", "fineTo", "wets", "wide"] as const; for (let i = 1; i < rising.length; i++) if (v[rising[i]!] < v[rising[i - 1]!]) wrong.push(`${needs[rising[i]!].fact} is below ${needs[rising[i - 1]!].fact}`);
    for (const [a, b] of [["closes", "opens"], ["wets", "opens"], ["opens", "lifts"], ["pressure", "wide"], ["cold", "hot"], ["cutoff", "resting"], ["resting", "level"]] as const) if (v[a] >= v[b]) wrong.push(`${needs[a].fact} is not below ${needs[b].fact}`);
    const named = (...keys: Lists[]) => uneven(Object.fromEntries(keys.map((k) => [needs[k].fact, v[k]])));
    wrong.push(...named("p", "t", "hw", "hs", "ds", "tHot", "dHot"), ...named("t"), ...named("hw"), ...named("h", "th", "d", "dMore"), ...named("th"));
    if (!wrong.length && line(v.lifts * (1 + v.accumulation), v.p, v.t) > v.t.at(-1)!) wrong.push(`${needs.p.fact} ends below the pressure at which the safety valves are open`);
    if (v.fine + v.backup <= v.loses) wrong.push(`${needs.loses.fact}: the heaters could not make up for it`);
    if (!wrong.length && line(v.hot, v.t, v.p) >= v.low) wrong.push(`${needs.hot.fact}: the loops would boil in service`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}
export const table = (v: V): Table => ({ p: v.p, t: v.t, hw: v.hw, hs: v.hs, ds: v.ds, tHot: v.tHot, dHot: v.dHot, h: v.h, th: v.th, d: v.d, dMore: v.dMore });
export const shape = (v: V): Shape => ({ room: v.room, across: v.across, loses: v.loses, stirs: v.stirs, wall: { thick: v.thick, conducts: v.conducts / 1000, holds: v.holds / 1000, change: v.change / 1000, calm: v.still / 1000, dry: v.dry / 1000 } });

const JAMMED = "The relief valve has opened and does not close. Steam leaves at the top.";
const REST: Settings = { loops: "steady", control: "auto", relief: "works" };
const share = (x: number) => Math.max(0, Math.min(1, x));
const mpa = (x: number) => x.toFixed(1), pc = (x: number) => Math.round(x * 100);

function begin(values: Values, start: string): Run {
  const v = given(values), w = table(v), busy = start !== "rest", heatAt = (t: number) => line(t, v.th, v.h);
  const vessel = new Vessel(w, shape(v), { p: v.pressure, full: (busy ? v.level : v.resting) / 100 });
  // the loops: how warm their hot and their middle part are, the kilograms in them, and the kilograms that fill them, which are fewer the warmer they are
  let hot = busy ? v.hot : v.calm, mean = busy ? (v.hot + v.cold) / 2 : v.calm, runs = busy, swollen = 0;
  const fills = () => v.loops / water(w, heatAt(mean), Math.max(vessel.p, line(mean, v.t, v.p))).v - swollen; let loops = fills();
  let set: Settings = start === "stuck" ? { ...REST, relief: "stuck" } : REST, jammed = start === "stuck", solid = false, steps = 0, due = 0, ended = false, open = false, lift = 0, blocked = 0, surge = 0, dry = false, heaters = 0, spray = 0, vent = 0, beads = 0, drops = 0;
  const now = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(now);
  const once = new Set<string>(), first = (id: string, so: boolean, text: () => string, grave?: 1 | 2) => { if (so && !once.has(id)) { once.add(id); happened(text(), grave); } };
  happened(busy ? `Full power. The pressure is ${mpa(v.pressure)} MPa, and water boils here at ${Math.round(boiling(w, v.pressure).t - 273.15)} °C.` : `The reactor is shut down and hot. The pressure is still ${mpa(v.pressure)} MPa, and the level lower: the loops are cooler and take less room.`);
  if (jammed) happened(JAMMED, 2);

  /** What the heaters and the spray do now: by themselves, or as somebody has set them. */
  function control() {
    const p = vessel.p, wet = vessel.full * 100 >= v.cutoff + (dry ? AGAIN : 0), by = set.control;
    const fine = by === "auto" ? share((v.fineTo - p) / (v.fineTo - v.fineFrom)) : by === "heat" || by === "both" ? 1 : 0, all = by === "auto" ? (p < v.heat ? 1 : p > v.fineFrom ? 0 : heaters > v.fine ? 1 : 0) : by === "heat" || by === "both" ? 1 : 0;
    dry = !wet; heaters = wet ? fine * v.fine + all * v.backup : 0; spray = Math.max(v.drip, by === "auto" ? share((p - v.wets) / (v.wide - v.wets)) * v.spray : by === "spray" || by === "both" ? v.spray : 0);
    tell("dry", !wet, () => `The level is below ${Math.round(v.cutoff)} %. The heaters are cut off, before they stand dry and burn out.`, 2);
  }
  /** What the relief path and the safety valves let off, kg/s as steam. */
  function valves() {
    const p = vessel.p, was = open; open = open ? p > v.closes : p >= v.opens; const at = jammed ? 1 : open ? Math.max(.25, share((p - v.closes) / (v.opens * (1 + v.rises) - v.closes))) : 0;
    if (open !== was && !jammed) happened(open ? `The relief valve has opened by itself at ${mpa(p)} MPa.` : `The relief valve has closed again at ${mpa(p)} MPa.`);
    blocked = share(blocked + (set.relief === "shut" ? 1 : -1) * STEP / v.block);
    const full = v.lifts * (1 + v.accumulation), seats = v.lifts * (1 - v.blowdown); lift = lift > 0 ? (p > seats ? Math.max(.05, share((p - seats) / (full - seats))) : 0) : p >= v.lifts ? .05 : 0;
    tell("safety", lift > 0, () => `The safety valves have opened at ${mpa(p)} MPa. Nothing and nobody can hold them shut.`, 2);
    vent = (at * (1 - blocked) * v.relief / v.opens + lift * v.safety / full) * p * (vessel.steam.m > 1 ? 1 : v.watery);
  }
  /** Water between the loops and the vessel, kg/s: up is above 0. */
  function between() {
    if (runs) { const p = vessel.p, why = p < v.low ? "low" : p > v.high ? "high" : ""; if (why) { runs = false; happened(`The reactor has shut itself down: the pressure is ${why === "low" ? "below" : "above"} ${why === "low" ? v.low : v.high} MPa. The loops cool and their water shrinks, so water runs down out of the vessel.`, 1); } }
    if (!runs) { const f = STEP / (v.settles / 2); mean += (v.calm - mean) * f; hot += (v.calm - hot) * f; }
    swollen += (set.loops === "warm" ? v.pushes : set.loops === "cool" ? -v.pushes : 0) * STEP;
    // what the loops cannot hold goes up, and what they lack comes down; but once their water boils, its steam fills the room and pushes, as long as the vessel stands under less
    const over = (loops - fills()) / EVENS, steam = (line(hot, v.t, v.p) - vessel.p) * v.yields, most = v.yields / 2;
    surge = Math.max(-Math.min(most, (vessel.upper.m + vessel.lower.m) / 2 / STEP), Math.min(most, Math.max(over, steam))); loops -= (surge + spray) * STEP;
  }
  /** Rings of drops come out of the head one after the other; once all are out the row falls by one ring and begins again. With next to no spray none is drawn. */
  function rain() { const all = RINGS * DROPS, share = spray / v.spray; drops = share < TRICKLE ? 0 : drops + share * FALLS * STEP; if (drops >= all) drops -= DROPS; }
  function tick() {
    if (ended) return; control(); valves(); between();
    vessel.step(STEP, { surge, surgeHeat: heatAt(hot), spray, sprayHeat: heatAt(runs ? v.cold : Math.min(v.cold, mean)), heaters, vent });
    beads = round(beads, surge * water(w, heatAt(hot), vessel.p).v / (Math.PI / 4 * v.bore ** 2) / SLOWER * STEP, BEADS); rain();
    steps++; tellAll();
  }
  function tellAll() {
    const p = vessel.p, full = vessel.full, left = loops / fills(), leaks = jammed && blocked < 1;
    first("injection", p < v.injection, () => `Below ${mpa(v.injection)} MPa a real plant pumps water into its loops by itself. This run leaves that out.`);
    first("boils", left < .99 && surge > 1 && p < line(hot, v.t, v.p) + .1, () => `The water in the loops has begun to boil. Its steam pushes water up into this vessel: the level rises, and the reactor is losing its water.`, 2);
    solid = full > (solid ? .9 : .985); tell("solid", solid, () => leaks || left < .97 ? `The gauge says full. ${pc(1 - left)} % of the water of the reactor and its loops is gone.${leaks ? " In 1979 the crew saw a full gauge like this one and cut back the water that was being pumped in." : ""}` : "The vessel is full of water. Nothing is left in it that can be squeezed: from now on every litre more makes the pressure jump.", 2);
    for (const gone of [.2, .4]) first(`gone-${gone}`, left < 1 - gone && full > .5, () => `The level still stands at ${pc(full)} %, and ${pc(gone)} % of the water of the reactor and its loops is gone. No gauge on this vessel shows it.`, 2);
    first("falls-back", once.has("gone-0.2") && blocked >= 1 && full < .5, () => "The leak is shut and the heaters have raised the pressure. The steam in the loops turns to water again, and what stood in this vessel runs back down. Only now does the level show that water is missing.", 1);
    if (left < ENDS) { ended = true; happened("The run ends here. What happens in a reactor with so little water is beyond it.", 2); }
  }
  control(); valves();
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(change) {
      const was = set; set = { ...set, ...change } as Settings;
      if (was.loops !== set.loops) happened({ steady: "The loops keep their temperature: no more water comes or goes because of temperature.", warm: `The loops warm up. Their water swells, and ${v.pushes} kg/s of it come in from below.`, cool: `The loops cool down. Their water shrinks, and ${v.pushes} kg/s run out below.` }[set.loops!]!);
      if (was.control !== set.control) happened({ auto: "Heaters and spray work by themselves again.", heat: "All heaters on, spray shut.", spray: "Spray fully open, heaters off.", both: `Heaters and spray are both fully on. They pull against each other, and the spray is far stronger.`, off: "Heaters and spray are off." }[set.control!]!);
      if (was.relief !== set.relief) {
        if (set.relief !== "shut") jammed = set.relief === "stuck";
        happened(set.relief === "shut" ? `The block valve is closing: it takes ${v.block} s.` : `${was.relief === "shut" ? "The block valve is opening. " : ""}${jammed ? JAMMED : "The relief valve works again."}`, jammed && set.relief !== "shut" ? 2 : undefined);
      }
    },
    go(seconds) { due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick(); if (!Number.isFinite(vessel.p + vessel.full + loops)) throw new Error("the simulation lost its numbers"); },
    read() {
      const piece = v.straight / PIECES;
      // the drawn water: pieces of one length, the lowest at rest, the others spread evenly between it and the surface; the highest is moved, and the others follow it in the model
      const surface = Math.max(piece, height(v, vessel.full)) - height(v, v.level / 100);
      return { pressure: vessel.p, level: vessel.full * 100, loops: Math.min(100, loops / fills() * 100), surge, heaters: heaters / 1000, spray, vent, surface, beads, drops, bubbles: heaters / (v.fine + v.backup) * CLIMBS, plume: Math.min(1, vent / v.relief) };
    },
  };
}

export const simulation: Simulation = {
  label: "Hold the pressure",
  about: "Push water in, draw it out, heat it, spray it, or let the relief valve stick open. Watch the pressure and the level, and whether they tell the same story. The loops are the pipes in which the reactor's water goes round, through the reactor and the steam generators.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The reactor and its loops are one body of water, everywhere equally warm once the reactor is shut down. In truth the hottest places boil first, and the pumps mix steam and water for a long time. How fast the level climbs is therefore a guide, not a forecast.",
    "Emergency injection, charging and let-down are left out. In a real plant they add or take water, and hide or slow what is shown here.",
    "Cooler water that comes in stays below, in one even layer, as it did in the tests. At a plant the inflow stirs it more.",
    "What the spray does was fitted to one test at 12.5 MPa. Even so the run follows that test only roughly: it comes out too high.",
    "Bubbles are taken to leave the water at once. In truth they lift the level a little while the pressure falls fast.",
    "Heaters are cut off in time. What a dry heater does is not shown.",
    "The published plants have two relief valves; here, as in the plant simulation, there is one.",
  ],
  needs,
  settings: [
    choice("loops", "Water in the loops", ["cool", "Cools"], ["steady", "Steady"], ["warm", "Warms up"]),
    choice("control", "Heaters and spray", ["auto", "Automatic"], ["heat", "Heaters"], ["spray", "Spray"], ["both", "Both"], ["off", "Off"]),
    choice("relief", "Relief valve", ["works", "Works"], ["stuck", "Sticks open"], ["shut", "Block valve shut"]),
  ],
  readings: [
    { id: "pressure", label: "Pressure", unit: "MPa", from: 6, to: 18, digits: 1, part: "vessel", marks: [{ need: "opens", label: "relief" }, { need: "lifts", label: "safety" }] },
    { id: "level", label: "Level on the gauge", unit: "%", from: 0, to: 100, digits: 0, part: "water", marks: [{ need: "cutoff", label: "heaters off", low: true }] },
    { id: "loops", label: "Water left in reactor and loops", unit: "%", from: 0, to: 100, digits: 0, part: "surge-line" },
    { id: "surge", label: "Water coming in", unit: "kg/s", from: -300, to: 300, digits: 0, part: "surge-line" },
    { id: "vent", label: "Let out at the top", unit: "kg/s", from: 0, to: 40, digits: 1, part: "relief-line" },
    { id: "heaters", label: "Heaters", unit: "MW", from: 0, to: 2, digits: 1, part: "heaters" },
    { id: "spray", label: "Spray", unit: "kg/s", from: 0, to: 50, digits: 1, part: "spray-head" },
    { id: "plume", label: "Steam leaving", unit: "m", from: 0, to: 1, digits: 2, joint: "J_plume", unseen: true },
    { id: "beads", label: "Drawn beads", unit: "m", from: 0, to: BEADS, digits: 2, joint: "J_beads", unseen: true },
    { id: "drops", label: "Drawn drops", unit: "m", from: 0, to: RINGS * DROPS, digits: 2, joint: "J_drops", unseen: true },
    { id: "surface", label: "Drawn water", unit: "m", from: -5, to: 6, digits: 2, joint: "J_surface", unseen: true },
    { id: "bubbles", label: "Drawn bubbles", unit: "m", from: 0, to: CLIMBS, digits: 2, joint: "J_bubbles", unseen: true },
  ],
  starts: [{ id: "stuck", label: "Relief valve sticks open" }, { id: "power", label: "Full power" }, { id: "rest", label: "Shut down, hot" }],
  speeds: [20, 1, 60],
  begin,
};
