// The heat that stays. A reactor is shut down: the rods fall, the chain reaction dies away, the heat of the decaying fragments does not. Then the same vessel some
// hours later, its loops empty: the water boils away unless it is replaced, and where the fuel stands dry it heats up. It reads no clock, no file and no default.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { LIST, OWN, choice, line, need, telling, uneven } from "../plant-run.ts";

const needs = {
  // the reactor
  power: need("thermal-power", "MW", 10, 6000), pressure: need("operating-pressure", "MPa", 1, 18), inlet: need("inlet-temperature", "K", 400, 610), calm: need("shutdown-temperature", "K", 400, 610), flow: need("coolant-flow", "kg/s", 100, 40000), bypass: need("core-bypass", "%", 0, 20),
  long: need("heated-length", "m", 1, 6), assemblies: need("fuel-assemblies", "count", 10, 400), rods: need("rods-per-assembly", "count", 40, 400), thick: need("fuel-rod-diameter", "m", .005, .02), between: need("core-flow-area", "m2", .1, 20),
  falls: need("rod-fall-time", "s", .5, 10), travel: need("rod-travel", "m", 1, 6), nozzles: need("nozzle-height", "m", .5, 5), brim: need("full-height", "m", .5, 8), limit: need("cladding-limit", "K", 700, 2000),
  // the chain reaction, and the heat that stays
  late: need("delayed-share", "1", .002, .01, OWN), yields: need("delayed-yields", "1", 0, 1, LIST), lives: need("delayed-times", "s", .05, 1000, LIST), worth: need("rods-worth", "1", .005, .3, OWN),
  shares: need("decay-shares", "1", 0, .1, LIST), times: need("decay-times", "s", .1, 1e9, LIST), delay: need("fuel-delay", "s", .5, 30, OWN), settles: need("settles", "s", 5, 600, OWN),
  // water in the vessel
  below: need("room-below", "m3", 1, 200, OWN), beside: need("room-beside", "m2", 0, 40, OWN), above: need("room-above", "m2", .1, 60, OWN), froth: need("froth", "1", 0, 2, LIST),
  // a dry rod
  climbs: need("wetting-speed", "m/s", .0005, .1, OWN), stores: need("core-holds", "MJ/K", .5, 500, OWN), film: need("rod-to-steam", "W/(m2.K)", 1, 1000, OWN), takesAt: need("steam-takes-at", "MPa", .05, 22, LIST), takes: need("steam-takes", "kJ/kg", 100, 1000, LIST), warmer: need("cladding-warmer", "dK", 0, 100, OWN), peak: need("peak", "1", 1, 1.57, OWN),
  // where a run begins
  over: need("water-left", "m", .05, 5, OWN), later: need("later", "s", 0, 1e5, OWN), next: need("next-day", "s", 0, 1e5, OWN), cooled: need("cooled", "K", 280, 372, OWN), open: need("open-pressure", "MPa", .1, 18, OWN), sent: need("sent-in", "K", 274, 372, OWN),
  // water and steam
  p: need("boiling-pressure", "MPa", .1, 22, LIST), t: need("boiling-temperature", "K", 300, 650, LIST), hw: need("boiling-water-heat", "kJ/kg", 100, 2100, LIST), hs: need("steam-heat", "kJ/kg", 2000, 2900, LIST), ds: need("steam-density", "kg/m3", .5, 330, LIST),
  h: need("water-heat", "kJ/kg", 0, 2100, LIST), th: need("water-temperature", "K", 270, 650, LIST), d: need("water-density", "kg/m3", 300, 1010, LIST),
} satisfies Record<string, Need>;
type Lists = "yields" | "lives" | "shares" | "times" | "takesAt" | "takes" | "froth" | "p" | "t" | "hw" | "hs" | "ds" | "h" | "th" | "d";
/** The same values, each number a number and each list a list. */
export type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes; into how many pieces the length of a rod is cut; how far a rod has fallen when its lower end meets the narrow part of its tube, which brakes it, and the
 *  seconds of the rest; seconds before the rods fall in the first start; and how fast a rod that is wet
 *  again comes back to the water's temperature, s. What follows is how it is drawn: from one bead to the next, m, and how many times slower than the water they run. */
const STEP = .1, PIECES = 24, BRAKED = .912, SOFT = .8, WAITS = 2, QUENCH = 5, BEADS = .8, SLOWER = 5;
/** Metres of water over the fuel from which on it counts as covered again. */
const WET = .4;
/** How many times faster than life it can run; the first start shows the fuel fall dry within half a minute at the first of them. */
const SPEEDS = [20, 1, 120] as const, CLOCK = `The clock shows time in the vessel and begins ${SPEEDS[0]} times faster than life.`;
/** Of the room beside the fuel, the share outside the barrel: no steam rises there. */
const OUTSIDE = 2 / 3;
const G = 9.81, C0 = 273.15, sum = (x: readonly number[]) => x.reduce((a, b) => a + b, 0);

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    const named = (...keys: Lists[]) => uneven(Object.fromEntries(keys.map((k) => [needs[k].fact, v[k]])));
    wrong.push(...named("p", "t", "hw", "hs", "ds"), ...named("t"), ...named("h", "th", "d"), ...named("th"), ...named("lives", "yields"), ...named("times", "shares"), ...named("takesAt", "takes"));
    if (Math.abs(sum(v.yields) - 1) > .01) wrong.push(`${needs.yields.fact}: the groups add up to ${sum(v.yields).toFixed(3)}, not to 1`);
    if (v.froth.length !== 4) wrong.push(`${needs.froth.fact}: four numbers are needed`);
    if (sum(v.shares) >= .2) wrong.push(`${needs.shares.fact}: the groups add up to more than a fifth`);
    if (!wrong.length && line(v.pressure, v.p, v.t) <= Math.max(v.inlet, v.calm)) wrong.push(`${needs.pressure.fact}: the loops would boil in service`);
    if (v.cooled >= line(v.open, v.p, v.t)) wrong.push(`${needs.cooled.fact}: that water would boil already`);
    if (v.limit <= line(v.pressure, v.p, v.t)) wrong.push(`${needs.limit.fact} is below the temperature of boiling water`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** Decay heat as a share of the power the reactor had for a long time, so many seconds after the chain reaction ended. */
export const decay = (v: Pick<V, "shares" | "times">, seconds: number) => sum(v.shares.map((e, i) => e * Math.exp(-seconds / v.times[i]!)));

/** Boiling water at a pressure: temperature, K; heat in water and steam, kJ/kg; densities, kg/m³; and the share of the room that bubbles take between rods where so many cubic metres of steam rise each second through a square metre. */
export function boiling(v: Pick<V, "p" | "t" | "hw" | "hs" | "ds" | "h" | "th" | "d" | "froth">, p: number) {
  const t = line(p, v.p, v.t), hw = line(p, v.p, v.hw), hs = line(p, v.p, v.hs), steam = line(p, v.p, v.ds), water = line(hw, v.h, v.d);
  const cold = 1 - t / 647.096, skin = .2358 * cold ** 1.256 * (1 - .625 * cold);   // surface tension of water, N/m, the international formula
  const [most, thin, slow, fast] = v.froth as [number, number, number, number], turns = 2 / 3 * Math.sqrt(G * (1.53 * 1.5) ** 2 * Math.sqrt(skin / (G * water)));
  const bubbles = (rises: number) => rises <= 0 ? 0 : Math.min(.95, most * (steam / water) ** thin * (rises / turns) ** (rises < turns ? slow : fast));
  return { t, hw, hs, steam, water, bubbles };
}
/** How high the boiling water stands, m above the lower end of the heated length, if the same water without bubbles stood at `flat`: from piece to piece the
 *  heat below makes the steam. `made`: steam that rises through a square metre at a height, m³/s. */
export function swollen(flat: number, long: number, made: (z: number) => number, holds: (steam: number) => number) {
  let left = flat, z = 0; const dz = long / PIECES;
  for (; left > 0 && z < 3 * long; z += dz) { const water = (1 - holds(made(z + dz / 2))) * dz; if (water >= left) return z + dz * left / water; left -= water; }
  return z;
}
/** Heat along a rod, as a share of its average, for each piece from below. */
export const along = (peak: number, pieces = PIECES) => { const x = Array.from({ length: pieces }, (_, i) => Math.cos(Math.PI * ((i + .5) / pieces - .5))), mean = sum(x) / pieces; return x.map((c) => 1 + (peak - 1) * (c - mean) / (1 - mean)); };

const mw = (x: number) => x >= 100 ? Math.round(x / 10) * 10 : Math.round(x), celsius = (k: number) => Math.round(k - C0).toLocaleString("en");
/** How long, as one would say it. */
export const spell = (s: number) => s < 100 ? `${Math.round(s)} second${Math.round(s) === 1 ? "" : "s"}` : s < 5400 ? `${Math.round(s / 60)} minutes` : `${+(s / 3600).toFixed(1)} hours`;

function begin(values: Values, start: string): Run {
  const v = given(values), wet = start === "shutdown" || start === "power", p = start === "next-day" ? v.open : v.pressure, w = boiling(v, p), since = start === "later" ? v.later : v.next;
  const shape = along(v.peak), dz = v.long / PIECES, holds = v.stores / PIECES, skin = v.assemblies * v.rods * Math.PI * v.thick * dz * v.film / 1e6, cp = line(p, v.takesAt, v.takes) / 1e5, heatIn = line(v.sent, v.th, v.h);
  // the chain reaction, as a share of full power; its late neutrons; the decay heat; the heat on its way through the fuel
  const kept = v.lives.map((t) => Math.exp(-STEP / t)), fades = v.times.map((t) => Math.exp(-STEP / t)), all = sum(v.shares);
  let chain = wet ? 1 : 0, late = v.yields.map(() => chain), groups = v.shares.map((e, i) => wet ? e : e * Math.exp(-since / v.times[i]!)), flows = wet ? 1 : sum(groups), rods = wet ? 0 : 1, falling = -1, cold = v.inlet;
  // the water of the vessel: its kilograms and the heat in each, where the run has its own boiling; the rod in pieces
  const across = v.between + v.beside, full = v.below + across * v.long + v.above * v.nozzles, begins = start === "next-day" ? line(v.cooled, v.th, v.h) : w.hw;
  let heat = begins, mass = full * line(begins, v.h, v.d), boil = 0, level = wet ? v.brim : v.nozzles, front = v.long + level, rod = shape.map((q) => (wet ? 0 : line(begins, v.h, v.th)) + v.warmer * q * flows);
  let set: Settings = { rods: start === "power" ? "out" : "in", water: "0" }, steps = 0, due = 0, ended = false, dry = false, beads = 0, overflow = false;
  const now = () => Math.round(steps * STEP * 10) / 10, { notes, happened, tell } = telling(now), once = new Set<string>();
  const first = (id: string, so: boolean, text: () => string, grave?: 1 | 2) => { if (so && !once.has(id)) { once.add(id); happened(text(), grave); } };
  const total = () => chain * (1 - all) + sum(groups), sends = () => Number(set.water), tub = 57;   // MJ that bring a bath of 150 litres from 10 °C to the boil

  happened(wet ? `Full power: ${v.power.toLocaleString("en")} MW of heat go into the water. ${start === "power" ? `Choose ${SPEEDS[1]}× and let the rods fall.` : `The rods fall within seconds: to see it, choose ${SPEEDS[1]}× and begin again.`}`
    : start === "later" ? `The reactor was shut down ${spell(since)} ago, and its fuel still makes ${mw(flows * v.power)} MW. The loops, the pipes that lead this heat away, are empty. What water the vessel had above the fuel has boiled off, but for the last ${v.over} m. ${CLOCK} What do you send in?`
    : `The reactor was shut down ${spell(since)} ago, cooled to ${celsius(v.cooled)} °C and opened. The water stands at the nozzles, and its cooling has stopped. This takes hours: choose ${SPEEDS[2]}×.`);

  /** How far the rods have fallen, as a share of their way, so many seconds after they were let go. */
  const fallen = (t: number) => t < v.falls ? BRAKED * (t / v.falls) ** 1.4 : Math.min(1, BRAKED + (1 - BRAKED) * (t - v.falls) / SOFT);
  function neutrons() {
    if (wet && set.rods === "in" && rods < 1) {
      if (falling < 0) falling = steps * STEP + (start === "shutdown" && !steps ? WAITS : 0);
      const t = steps * STEP - falling; if (t >= 0) { first("falls", true, () => "The rods are let go and fall into the core."); rods = fallen(t); }
    }
    if (rods > 0 && chain > 0) {   // the prompt neutrons follow at once, and the late ones carry the rest; a rod takes most where the core is brightest, in the middle
      const takes = v.worth * (rods - Math.sin(2 * Math.PI * rods) / (2 * Math.PI)), a = v.yields.map((y, i) => y * kept[i]!);
      chain = sum(a.map((x, i) => x * late[i]!)) / (sum(a) + takes / v.late);
      late = late.map((s, i) => chain + (s - chain) * kept[i]!); if (chain < 1e-12) chain = 0;
    }
    groups = groups.map((g, i) => { const rest = v.shares[i]! * chain; return rest + (g - rest) * fades[i]!; });
    flows += (total() - flows) * Math.min(1, STEP / v.delay);
  }
  /** The heat goes with the loops. */
  function loops() { if (rods > 0) cold += (v.calm - cold) * STEP / v.settles; }
  const outlet = () => { const more = flows * v.power * 1000 / (v.flow * (1 - v.bypass / 100)), h0 = line(cold, v.th, v.h); return Math.min(w.t, line(h0 + more, v.h, v.th)); };
  /** Height the water would stand at without bubbles, m above the lower end of the heated length. */
  const flat = () => { const room = mass / line(heat, v.h, v.d) - v.below; return room <= 0 ? 0 : room <= across * v.long ? room / across : v.long + (room - across * v.long) / v.above; };
  // steam comes from the heat below each height; the water stands higher by its bubbles
  const upTo = (z: number) => { let s = 0; for (let i = 0; i < PIECES; i++) s += shape[i]! / PIECES * Math.max(0, Math.min(1, z / dz - i)); return s; }, inside = v.above - v.beside * OUTSIDE;
  const froth = (still: number, rises: number, covered: number) => swollen(still, v.long, (z) => rises * Math.min(1, upTo(z) / covered) / (z < v.long ? v.between : inside), w.bubbles);
  if (start === "later") {   // it boils already: so much water that it reaches the height at which this start begins, with its bubbles
    level = v.over; front = v.long + level; boil = flows * v.power * 1000 / (w.hs - w.hw); let least = 0, most = front;
    for (let k = 0; k < 40; k++) { const m = (least + most) / 2; if (froth(m, boil / w.steam, 1) > front) most = m; else least = m; }
    mass = (v.below + across * Math.min(least, v.long) + v.above * Math.max(0, least - v.long)) * w.water;
  }
  /** The heat stays in the vessel. */
  function pot() {
    const q = flows * v.power, still = flat(), hot = heat >= w.hw - 1e-6, rises = hot ? boil / w.steam : 0;
    const covered = Math.max(.02, upTo(Math.max(0, front))), high = rises > 0 ? froth(still, rises, covered) : still;
    const drawn = Math.min(v.nozzles, high - v.long); level += (drawn - level) * Math.min(1, STEP / 2);
    // rods that stood dry are too hot to be wetted at once: the wet part of them grows slowly, however fast the froth comes up
    front = Math.min(level + v.long, Math.max(0, front) + v.climbs * STEP);
    // the rod: wet pieces give their heat to the water, dry ones to the steam that rises past them, which gets hotter on the way
    let toWater = 0, vapour = w.t, streams = boil * (1 - w.steam / w.water); const bath = line(heat, v.h, v.th);
    rod = rod.map((t, i) => {
      const makes = q * shape[i]! / PIECES, wetted = Math.max(0, Math.min(1, front / dz - i)); let gives = 0;
      if (wetted > 0) gives += wetted * (makes + holds * (t - bath - v.warmer * shape[i]! * flows) / QUENCH);
      toWater += gives;
      if (wetted < 1) { const can = streams * cp, away = can > 1e-9 ? can * (t - vapour) * (1 - Math.exp(-skin * (1 - wetted) / can)) : 0; if (can > 1e-9) vapour += away / can; gives += away; }
      return t + (makes - gives) * STEP / holds;
    });
    // cold water sent in has to be warmed first; what is left boils
    const comes = sends(), into = toWater * 1000 * STEP, m = mass + comes * STEP; let h = (heat * mass + heatIn * comes * STEP + into) / m; boil = 0;
    if (h > w.hw) { const off = (h - w.hw) * m / (w.hs - w.hw); boil = off / STEP; mass = m - off; h = w.hw; } else mass = m;
    heat = h; const most = full * line(heat, v.h, v.d); if (mass > most) { mass = most; overflow = true; } else if (mass < most * .995) overflow = false;
    if (mass < 1) mass = 1;
  }
  function tick() {
    if (ended) return; neutrons(); if (wet) loops(); else pot();
    const speed = wet ? v.flow / line(line(cold, v.th, v.h), v.h, v.d) / v.between : 0; beads = (beads + speed / SLOWER * STEP) % BEADS;
    steps++; tellAll();
  }
  function tellAll() {
    if (wet) {
      const t = steps * STEP - falling, mwNow = total() * v.power, tubs = mwNow / tub, left = sum(groups) * v.power; if (falling < 0 || t < 0) return;
      first("in", rods >= 1, () => `All rods are in, ${t.toFixed(0)} seconds after they were let go. The chain reaction dies away. ${mw(left)} MW do not come from it: they come from what the split atoms left behind, and no rod can stop them.`, 1);
      first("minute", t >= 55, () => `A minute after the shutdown: still ${mw(mwNow)} MW, ${(total() * 100).toFixed(1)} % of full power, and ${mw(left)} of them no rod can stop. Every second that would bring ${Math.round(tubs)} baths of cold water to the boil.`, 1);
      first("hour", t >= 3600, () => `An hour after: ${mw(mwNow)} MW. It falls ever more slowly. The pumps and the steam generators have to carry it away all the time.`);
      first("ten", t >= 36000, () => `Ten hours after: ${mw(mwNow)} MW.`); return;
    }
    const hottest = Math.max(...rod), q = flows * v.power;
    first("boils", start === "next-day" && boil > 0, () => `The water has begun to boil, ${spell(now())} after its cooling stopped. The fuel makes ${mw(q)} MW.`, 1);
    dry = level < (dry ? WET : -.02);   // the froth swings: covered again only when it stands well above the fuel
    tell("dry", dry, () => `The top of the fuel stands dry, ${spell(now())} after this start. ${sends() ? "The cold water stops much of the boiling, and with fewer bubbles in it the water stands lower. " : ""}Where the fuel is covered it stays as warm as the water; where it is dry it gets hotter and hotter.`, 2);
    first("half", level < -v.long / 2, () => `Half of the fuel stands dry. Less water boils now, so less steam cools the dry part: it gets hotter faster.`, 2);
    tell("hot", hottest > 1073, () => `The hottest place is above 800 °C. From about here the thin metal tubes round the fuel swell and can burst.`, 2);
    tell("held", sends() > 0 && boil < sends() && !dry && level > WET, () => `More water comes in than boils away. The fuel makes ${mw(q)} MW, and ${sends()} kg/s are enough for that.`, 1);
    tell("full", overflow && sends() > 0, () => "The vessel is full to its nozzles. What comes in now runs on into the loops.", 1);
    if (hottest >= v.limit) { ended = true; happened(`The run ends here, at ${celsius(v.limit)} °C, ${spell(now())} after its beginning. This is the most that is allowed in any accident a plant is built for. Hotter still, the metal burns in the steam and makes heat of its own, which this run does not know.`, 2); }
  }
  const LEFT = "Rods that have fallen stay in: begin again";
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "rods" ? (option === "out" && set.rods === "in" ? LEFT : undefined) : wet && option !== "0" ? "The loops are full: choose a start hours later" : undefined,
    set(change) {
      if (change.rods === "in" && set.rods === "out") set = { ...set, rods: "in" };
      if (change.water !== undefined && change.water !== set.water && !(wet && change.water !== "0")) { set = { ...set, water: change.water }; happened(sends() ? `${sends()} kg/s of cold water run into the vessel.` : "No more water comes in."); }
    },
    go(seconds) { due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick(); if (!Number.isFinite(chain + mass + level + sum(rod))) throw new Error("the simulation lost its numbers"); },
    read() {
      const bath = wet ? cold : line(heat, v.h, v.th), out = wet ? outlet() : bath, third = PIECES / 3, part = (i: number) => wet ? cold + (out - cold) * (i + .5) / 3 + v.warmer * flows : Math.max(...rod.slice(i * third, (i + 1) * third));
      return { heat: total() * v.power, decay: sum(groups) * v.power, outlet: out, fuel: wet ? out + v.warmer * flows : Math.max(...rod), level: Math.max(-v.long, level), boil, rods: rods * v.travel, beads, inlet: bath, low: part(0), middle: part(1), top: part(2) };
    },
  };
}

export const simulation: Simulation = {
  label: "The heat that stays",
  about: "The reactor was shut down two hours ago, and its fuel still makes heat. The water over it boils away: watch what happens to dry fuel, and find out how much has to be sent in to save it. Then shut a reactor down yourself, and see which part of the heat the rods do not stop.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The heat after the shutdown was held against a table of the US regulator. It is within 5 % of what a computer code gives for fuel used for three cycles, from one minute to three hours, and 10 % above it at 10 s. A standard for a reactor that ran for ever gives 6 to 14 % more than this run. Metals that form in the fuel and decay for days are left out, so on the second day the true heat is higher.",
    "The first start begins with the loops empty and the water boiled down nearly to the fuel, so that nobody has to wait for it. A real plant first has to lose the water of its steam generators and loops: in a published calculation of a plant without any power that takes two and a half hours. There the fuel, once dry at the top, also needs about 25 minutes until its metal begins to burn; here 10 to 15, because no water drains in from the loops any more.",
    "How much the bubbles lift the water comes from a law for bundles of rods. For 22 tests with 336 heated rods a report states 0.2 to 0.7 m more water than this law gives; so in truth the fuel may fall dry a minute or two sooner.",
    "All rods are taken as average. The hottest make about half as much heat again and would heat up faster.",
    "The run ends at 1,204 °C. The metal round the fuel burns in steam, noticeably from about 1,000 °C on; that heat, bursting, melting and hydrogen are left out.",
    "The pressure is held steady. In truth it swings with the valves that let the steam off, and the water swells and sinks with it.",
    "Cold water sent in mixes at once with all the water in the vessel.",
  ],
  needs,
  settings: [
    choice("rods", "Control rods", ["out", "Out"], ["in", "Fall in"]),
    choice("water", "Water sent in", ["0", "None"], ["5", "5 kg/s"], ["10", "10 kg/s"], ["20", "20 kg/s"], ["40", "40 kg/s"]),
  ],
  readings: [
    { id: "heat", label: "Heat made in the fuel", unit: "MW", from: 0, to: 3500, digits: 0, part: "fuel" },
    { id: "decay", label: "Heat no rod can stop", unit: "MW", from: 0, to: 250, digits: 0, part: "fuel" },
    { id: "fuel", label: "Hottest fuel rod, outside", unit: "K", from: 300, to: 1500, digits: 0, part: "fuel", marks: [{ need: "limit", label: "limit" }] },
    { id: "outlet", label: "Water leaving the core", unit: "K", from: 300, to: 640, digits: 0, part: "upper-internals" },
    { id: "level", label: "Water above the top of the fuel", unit: "m", from: -3.658, to: 3.6, digits: 1, part: "water", joint: "J_level" },
    { id: "boil", label: "Water boiled away", unit: "kg/s", from: 0, to: 60, digits: 1, part: "water" },
    { id: "rods", label: "Rods in the core", unit: "m", from: 0, to: 3.62, digits: 2, joint: "J_rods", unseen: true },
    { id: "beads", label: "Drawn beads", unit: "m", from: 0, to: BEADS, digits: 2, joint: "J_beads", unseen: true },
    { id: "inlet", label: "Water going down", unit: "K", from: 300, to: 640, digits: 0, unseen: true },
    { id: "low", label: "Lower third of the fuel", unit: "K", from: 300, to: 1500, digits: 0, unseen: true },
    { id: "middle", label: "Middle third of the fuel", unit: "K", from: 300, to: 1500, digits: 0, unseen: true },
    { id: "top", label: "Upper third of the fuel", unit: "K", from: 300, to: 1500, digits: 0, unseen: true },
  ],
  warmth: { what: "Water and fuel", unit: "K", from: 550, to: 900, of: [{ by: "inlet", parts: ["water:water_down"] }, { by: "outlet", parts: ["water:water_up"] }, { by: "low", parts: ["fuel:fuel_low", "fuel-assembly:fuel_low"] }, { by: "middle", parts: ["fuel:fuel_middle", "fuel-assembly:fuel_middle"] }, { by: "top", parts: ["fuel:fuel_top", "fuel-assembly:fuel_top"] }] },
  starts: [{ id: "later", label: "Two hours later, water low" }, { id: "shutdown", label: "Shut the reactor down" }, { id: "power", label: "Full power" }, { id: "next-day", label: "One day later, opened" }],
  speeds: SPEEDS,
  begin,
};
