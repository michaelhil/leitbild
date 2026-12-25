// The two surfaces of the lead in a pool reactor: the pumps hold the cold lead higher than the hot, and that height presses it through the core. When all pumps stop, the high
// lead still runs down through the core until both are level; then only heat moves it. Or the vessel leaks, and the gap round it fills until the lead stands as high outside as
// inside. The laws are those of LFR-01's own calculation, written again: eight equal legs, one way back through the core, two free levels between them, a pump's
// pressure and torque from one curve for every way of flowing and turning. The heat is simpler than there; the leak is our own, the plant has none.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside; flows and speeds as shares of the full ones, temperatures in kelvin.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the vessel
  flow: n("flow", "kg/s", 1, 1e5), megawatts: n("heat", "MW", .1, 1e4), pumps: n("pumps", "count", 2, 40), coreLoss: n("core-loss", "Pa", 1e3, 1e7), halving: n("halving-time", "s", .1, 600),
  coldLevel: n("cold-level", "m", 1, 50), hotLevel: n("hot-level", "m", 1, 50), tubeTop: n("tube-top", "m", 1, 50), hotKg: n("hot-mass", "kg", 1e3, 1e8), coldKg: n("cold-mass", "kg", 1e3, 1e8), standingKg: n("standing-mass", "kg", 1e3, 1e8),
  coldK: n("cold-temperature", "K", 601, 2000), hotK: n("hot-temperature", "K", 601, 2000), standingK: n("standing-temperature", "K", 601, 2000), gapBottom: n("gap-bottom", "m3", .01, 1e3), gapArea: n("gap-area", "m2", .01, 1e3), leakStop: n("leak-stop", "m", .01, 5), stroke: n("rod-stroke", "mm", 10, 1e4),
  // the pumps
  head48: n("head-curve", "1", -10, 10, LIST), torque48: n("torque-curve", "1", -10, 10, LIST), head: n("head-pressure", "Pa", 1e3, 1e7, own), drag: n("drag-share", "1", 0, .5, own), most: n("most-torque", "1", 1, 5, own), rate: n("drive-rate", "1/s", .001, 5, own), slowing: n("slowing-rate", "1/s", .001, 5, own), slow: n("slow-speed", "%", 1, 99, own),
  // the circuit
  power: n("loss-power", "1", 1, 2.5, own), middle: n("generator-height", "m", 0, 50, own), outlet: n("outlet-height", "m", 0, 50, own), fuel: n("fuel-height", "m", 0, 50, own), hotArea: n("hot-area", "m2", .1, 1e3, own), coldArea: n("cold-area", "m2", .1, 1e3, own), core: n("core-inertia", "1/m", .01, 1e3, own), leg: n("leg-inertia", "1/m", .01, 1e4, own),
  legKg: n("leg-mass", "kg", 1, 1e7, own), bottomKg: n("bottom-mass", "kg", 1, 1e8, own), hotSteel: n("hot-steel", "kJ/K", 0, 1e7, own), coldSteel: n("cold-steel", "kJ/K", 0, 1e7, own), bottomSteel: n("bottom-steel", "kJ/K", 0, 1e7, own), legSteel: n("leg-steel", "kJ/K", 0, 1e7, own), cp: n("lead-heat", "kJ/(kg.K)", .01, 10, own),
  store: n("core-store", "kJ/K", 1, 1e7, own), fuelTime: n("fuel-time", "s", .1, 600, own), times: n("heat-times", "1", 0, 1e6, LIST), shares: n("heat-shares", "1", 0, 101, LIST), water: n("water-temperature", "K", 300, 800, own), cooling: n("cooling-shares", "1", 0, 101, LIST),
  // the leak
  hole: n("hole", "m", .001, 1, own), holeShare: n("hole-share", "1", .1, 1, own),
  // what only the picture needs
  beads: n("bead-speed", "m/s", .001, 5, own), step: n("bead-step", "mm", 10, 2000, own), rodTime: n("rod-time", "s", .1, 60, own), gapTop: n("gap-top", "mm", 1, 1e4, own), gapLow: n("gap-low", "mm", -1e4, 0, own), travel: n("leak-travel", "mm", 1, 2e4, own),
} satisfies Record<string, Need>;
type Lists = "head48" | "torque48" | "times" | "shares" | "cooling";
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

const G = 9.81, STEP = .05, FINE = .01, POINTS = 48;
/** Of lead at this temperature, kg/m3. */
export const density = (kelvin: number) => 11441 - 1.2795 * kelvin;
/** One of the pump's curves at a share of speed and of flow, with how it changes with the angle. */
const curve = (c: readonly number[], speed: number, flow: number) => { const one = 2 * Math.PI / POINTS, at = (Math.atan2(flow, speed) / one + POINTS) % POINTS, i = Math.floor(at) % POINTS, a = c[i]!, b = c[(i + 1) % POINTS]!; return { value: a + (b - a) * (at - Math.floor(at)), slope: (b - a) / one }; };
/** Pressure a pump gives the lead, Pa, and how it changes with the share of flow. Below nought it holds the lead back. */
export const press = (v: V, speed: number, flow: number) => { const { value, slope } = curve(v.head48, speed, flow); return { pa: v.head * (speed ** 2 + flow ** 2) * value, slope: v.head * (2 * flow * value + speed * slope) }; };
/** Torque of the lead on the wheel, share of the usual one. */
const torque = (v: V, speed: number, flow: number) => (speed ** 2 + flow ** 2) * curve(v.torque48, speed, flow).value;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    for (const key of ["head48", "torque48"] as const) if (v[key].length !== POINTS) wrong.push(`${needs[key].fact}: ${POINTS} points are needed, and there are ${v[key].length}`);
    if (v.times.length !== v.shares.length || v.times.length !== v.cooling.length || v.times.some((t, i) => i > 0 && t <= v.times[i - 1]!)) wrong.push(`${needs.shares.fact}: every moment needs one share, and the moments have to rise`);
    if (v.coreLoss >= v.head) wrong.push(`${needs.coreLoss.fact}: the pumps could not press the lead through the core`);
    if (v.hotK <= v.coldK) wrong.push(`${needs.hotK.fact}: the lead that leaves the core has to be hotter than what goes in`);
    if (v.water >= v.coldK) wrong.push(`${needs.water.fact}: the steam generators could not cool the lead so far`);
    if (v.coldLevel <= v.hotLevel) wrong.push(`${needs.coldLevel.fact}: the cold lead has to stand higher than the hot one`);
    if (v.standingKg + v.bottomKg >= v.coldKg) wrong.push(`${needs.coldKg.fact}: less than what stands still and what lies in the bottom`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** The lead. Flows and speed are shares of the full ones; masses in kg, temperatures in kelvin. Heights are above the lowest point inside the vessel. */
interface Lead { core: number; leg: number; speed: number; hotKg: number; upperKg: number; gapM3: number; hotK: number; legK: number; ringK: number; bottomK: number; upperK: number; coreK: number; /** Heat the fuel holds above its lead, kJ. */ fuelKj: number }
const ringKg = (v: V) => v.coldKg - v.standingKg - v.bottomKg;
export const hotLevel = (v: V, c: Lead) => v.hotLevel + (c.hotKg / density(c.hotK) - v.hotKg / density(v.hotK)) / v.hotArea;
export const coldLevel = (v: V, c: Lead) => v.coldLevel + (c.upperKg / density(c.upperK) - v.standingKg / density(v.standingK) + ringKg(v) * (1 / density(c.ringK) - 1 / density(v.coldK))) / v.coldArea;
/** How high the lead stands in the gap, above the lowest point inside the vessel; the round bottom is taken to fill evenly. */
export const gapLevel = (v: V, c: Lead) => { const low = v.gapLow / 1000, top = v.gapTop / 1000; return c.gapM3 < v.gapBottom ? low + (top - low) * c.gapM3 / v.gapBottom : top + (c.gapM3 - v.gapBottom) / v.gapArea; };
/** What the columns of lead push with, Pa: up through the core, and down through a steam generator and its pump. */
function columns(v: V, c: Lead) {
  const hot = density(c.hotK), hotM = hotLevel(v, c) - v.fuel, over = density(c.upperK) * (coldLevel(v, c) - v.fuel - v.outlet);
  return { core: G * (density(c.ringK) * v.outlet + over - hot * hotM), leg: G * (hot * (hotM - v.middle) + density(c.legK) * (v.middle - v.outlet) - over) };
}
/** The flows one step on: each keeps going by its mass, pressed by the pumps and the columns, held by its loss, and both move the levels. */
function flows(v: V, c: Lead): void {
  const one = v.flow / v.pumps, legLoss = v.head + columns(v, full(v)).leg, coreLoss = columns(v, full(v)).core, push = columns(v, c), raise = G * STEP * (1 / v.hotArea + 1 / v.coldArea), was = c.leg, wasCore = c.core;
  const loss = (at: number, share: number) => ({ pa: at * share * Math.abs(share) ** (v.power - 1), slope: at * v.power * Math.abs(share) ** (v.power - 1) });
  for (let round = 0; round < 60; round++) {
    const back = raise * (c.leg - c.core) * v.flow, k = loss(coreLoss, c.core), p = press(v, c.speed, c.leg), l = loss(legLoss, c.leg);
    const coreMiss = v.core / STEP * (c.core - wasCore) * v.flow + k.pa - push.core - back, coreSlope = v.core / STEP + k.slope / v.flow;
    const legMiss = v.leg / STEP * (c.leg - was) * one + l.pa - push.leg - p.pa + back, legSlope = v.leg / STEP + (l.slope - p.slope) / one;
    const change = (coreMiss / coreSlope - v.pumps * legMiss / legSlope) / (1 + raise * (1 / coreSlope + v.pumps / legSlope));
    const core = (coreMiss - raise * change) / coreSlope / v.flow, leg = (legMiss + raise * change) / legSlope / one;
    c.core -= core; c.leg -= leg;
    if (Math.max(Math.abs(core), Math.abs(leg)) < 1e-9) return;
  }
  throw new Error("the simulation found no flow that agrees with its pumps, levels and losses");
}
const full = (v: V): Lead => ({ core: 1, leg: 1, speed: 1, hotKg: v.hotKg, upperKg: v.standingKg, gapM3: 0, hotK: v.hotK, legK: v.coldK, ringK: v.coldK, bottomK: v.coldK, upperK: v.standingK, coreK: v.hotK, fuelKj: v.megawatts * 1000 * v.fuelTime });

/** The speed of the pumps one step on: brought to what is asked, or run down against the lead and their bearings. A clutch keeps them from turning back. */
function turning(v: V, c: Lead, asked: number | undefined): number {
  let coast = c.speed; for (let i = 0; i < STEP / FINE - 1e-9; i++) coast = Math.max(0, coast - (torque(v, coast, c.leg) + v.drag) / v.halving * FINE);
  if (asked === undefined) return coast;
  if (asked < c.speed) return Math.min(c.speed, Math.max(asked, c.speed - v.slowing * STEP, coast));
  const next = Math.min(asked, c.speed + v.rate * STEP); return torque(v, next, c.leg) > v.most ? c.speed : next;
}
/** The heat one step on: every volume is mixed, and solved in the order the lead meets it. `made`: heat of the core; `least`: what the steam generators can take, both in kW. */
function heat(v: V, c: Lead, made: number, least: number): void {
  const core = c.core * v.flow, leg = c.leg * v.flow, over = leg - core, mixed = (holds: number, was: number, inKw: number, out: number) => (holds * was + STEP * inKw) / (holds + STEP * out * v.cp), cp = v.cp;
  // the steam generators: lead comes the nearer to the water the slower it goes
  const reach = Math.log((v.hotK - v.water) / (v.coldK - v.water)) * v.flow, cooled = (from: number, kg: number) => { const takes = kg * cp * (from - v.water) * (1 - Math.exp(-reach / Math.max(kg, 1e-6))); return from - Math.min(takes, least) / Math.max(kg * cp, 1e-6); };
  const legHolds = v.pumps * (v.legKg * cp + v.legSteel), ringHolds = ringKg(v) * cp + v.coldSteel, hotHolds = c.hotKg * cp + v.hotSteel, bottomHolds = v.bottomKg * cp + v.bottomSteel;
  if (leg >= 0) c.legK = mixed(legHolds, c.legK, leg * cp * cooled(c.hotK, leg), leg); else c.legK = mixed(legHolds, c.legK, -leg * cp * c.ringK, -leg);
  // what the legs bring and the core does not take lifts the standing lead; what the core takes more comes down from it
  c.ringK = mixed(ringHolds, c.ringK, Math.max(0, leg) * cp * c.legK + Math.max(0, -over) * cp * c.upperK + Math.max(0, -core) * cp * c.bottomK, Math.max(0, leg) + Math.max(0, -over) + Math.max(0, -core));
  if (over > 0) c.upperK = (c.upperKg * c.upperK + STEP * over * c.ringK) / (c.upperKg + STEP * over);
  c.bottomK = mixed(bottomHolds, c.bottomK, Math.abs(core) * cp * (core >= 0 ? c.ringK : c.coreK), Math.abs(core));
  c.fuelKj = (c.fuelKj + STEP * made) / (1 + STEP / v.fuelTime);
  c.coreK = mixed(v.store, c.coreK, c.fuelKj / v.fuelTime + Math.abs(core) * cp * (core >= 0 ? c.bottomK : c.hotK), Math.abs(core));
  c.hotK = mixed(hotHolds, c.hotK, Math.max(0, core) * cp * c.coreK + Math.max(0, -leg) * cp * cooled(c.legK, -leg), Math.max(0, core) + Math.max(0, -leg));
  c.hotKg -= STEP * over; c.upperKg += STEP * over;
}
/** What runs out through the hole at the lowest point, kg in one step: driven by what the lead stands higher inside than in the gap, or back. */
function leaks(v: V, c: Lead): void {
  const higher = (hotLevel(v, c) + coldLevel(v, c)) / 2 - gapLevel(v, c); if (higher <= 1e-4) return;
  // never more than what makes both equal
  const m3 = Math.min(v.holeShare * Math.PI / 4 * v.hole ** 2 * Math.sqrt(2 * G * higher) * STEP, higher / 2 / (1 / v.gapArea + 1 / (v.hotArea + v.coldArea))); c.gapM3 += m3; c.upperKg -= m3 * density(c.bottomK);
}

/** Seconds of full flow before anything happens: long enough to see the two heights. */
export const BEFORE = 4;
const hundred = (x: number) => Math.round(100 * x), cm = (x: number) => Math.round(100 * x), celsius = (k: number) => Math.round(k - 273.15);

function begin(values: Values, start: string): Run {
  const v = given(values), c = full(v);
  let set: Settings = { pumps: "full", vessel: "sound" }, steps = 0, due = 0, bead = 0, rods = 0, off = Infinity, waits = BEFORE, level = false;
  const time = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(time);
  happened(`All ${v.pumps} pumps run. They hold the cold lead ${cm(v.coldLevel - v.hotLevel)} cm higher than the hot. That height presses it through the core.`);
  const trip = (why: string) => { if (off !== Infinity) return; off = time(); happened(why); };

  function change(next: Settings) {
    const was = set; set = next;
    if (was.pumps !== set.pumps) {
      level = false;
      if (set.pumps === "none") { happened("All pumps lose their power. Only their flywheels still turn them.", 1); trip("The reactor shuts itself down. The rods go in, and the heat falls to a few per cent."); }
      else if (set.pumps === "slow") { trip("The reactor shuts itself down. The rods go in, and the heat falls to a few per cent."); happened(`The pumps go down to ${v.slow} % of their speed.`); }
      else happened("The pumps are brought up to full speed.");
    }
    if (was.vessel !== set.vessel) happened(set.vessel === "leaks" ? `The vessel leaks at its lowest point, through a hole of ${cm(v.hole)} cm. The lead runs into the gap.` : "The hole is closed. What has run out stays in the gap.", set.vessel === "leaks" ? 2 : undefined);
  }
  function tick() {
    if (time() >= waits) { waits = Infinity; change(start === "leak" ? { ...set, vessel: "leaks" } : { ...set, pumps: "none" }); }
    const since = Math.min(time() - off, v.times.at(-1)!), then = (list: readonly number[]) => line(since, v.times, list) / 100 * v.megawatts * 1000;
    c.speed = turning(v, c, set.pumps === "none" ? undefined : set.pumps === "slow" ? v.slow / 100 : 1);
    flows(v, c); if (off === Infinity) heat(v, c, v.megawatts * 1000, Infinity); else heat(v, c, then(v.shares), then(v.cooling));
    if (set.vessel === "leaks") leaks(v, c);
    if (off !== Infinity) rods = Math.min(1, rods + STEP / v.rodTime);
    const moved = v.beads * c.core * STEP * 1000; bead = ((bead + moved) % v.step + v.step) % v.step;
    const gap = gapLevel(v, c), apart = coldLevel(v, c) - hotLevel(v, c);
    if (gap - v.gapLow / 1000 > v.leakStop && set.pumps === "full" && set.vessel === "leaks") { trip(`The float in the gap has risen by ${cm(v.leakStop)} cm. The reactor shuts itself down.`); change({ ...set, pumps: "slow" }); }
    if (set.pumps === "none") {
      tell("falls", c.speed < 1 / 3 && c.core > .5 && !level, () => `The pumps are down to ${hundred(c.speed)} % of their speed, and the core still gets ${hundred(c.core)} % of its lead. No pump does that: the high cold lead runs down through the core.`, 1);
      if (!level && apart < .03) { level = true; happened("The two surfaces have met. What the pumps had lifted has run through the core."); }
      tell("heat", level && c.speed < .06 && c.core < .2, () => `The pumps hardly turn any more. Still ${Math.max(1, hundred(c.core))} % of the lead goes round. Now it is the heat that moves it: hot lead is lighter and rises.`, 1);
    }
    tell("full", set.vessel === "leaks" && (hotLevel(v, c) + coldLevel(v, c)) / 2 - gap < .02, () => `The gap is full. The lead stands ${gap.toFixed(1)} m high outside and inside, and no more runs out. The tubes of the steam generators are still ${cm(hotLevel(v, c) - v.tubeTop)} cm under it.`, 1);
    tell("bare", hotLevel(v, c) < v.tubeTop, () => "The upper tubes of the steam generators are out of the lead.", 2);
    steps++;
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "pumps" && option === "full" && off !== Infinity ? "the reactor is off" : undefined,
    set(wish) { const next = { ...set, ...wish } as Record<string, string>; if (next.pumps !== set.pumps && this.cannot("pumps", next.pumps!)) next.pumps = set.pumps!; waits = Infinity; change(next); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(c.core + c.leg + c.speed + c.hotK + c.upperKg + c.gapM3)) throw new Error("the simulation lost its numbers");
    },
    read() {
      // "out" has no curve: the test holds it against the plant
      const hot = hotLevel(v, c), cold = coldLevel(v, c), gap = gapLevel(v, c), risen = Math.min(v.travel, Math.max(0, gap * 1000 - v.gapTop));
      return { core: 100 * c.core, cold, hot, speed: 100 * c.speed, out: c.coreK, gap: gap - v.gapLow / 1000,
        coldAt: (cold - v.coldLevel) * 1000, hotAt: (hot - v.hotLevel) * 1000, floats: risen, rods: rods * v.stroke, beads: bead, up: bead };
    },
  };
}

const unseen = (id: string, label: string, from: number, to: number, joint: string) => ({ id, label, unit: "mm", from, to, digits: 0, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "The two levels of lead",
  about: "Eight pumps hold the cold lead (blue) 70 cm higher than the hot (red). In a moment all eight lose their power. Watch the two surfaces meet, and the first curve: the core still gets lead.",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "The vessel is full of lead all round. The picture shows it only on the left; on the right it is left out, so that the machines behind it are seen. The surfaces are drawn on both sides.",
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same.",
    "We found no published measurement of two surfaces that meet when the pumps of a lead pool stop. Tests in pools of lead and bismuth have shown that heat alone keeps the lead moving afterwards, but they are built otherwise, so our numbers cannot be checked with them.",
    "How a pump behaves while it runs down is taken from curves for water pumps of nearly this kind, written down from memory.",
    "The heat after the reactor is off is a table taken from the plant, and the steam generators are much simpler here than there. That matters for the flow after some minutes, not for the first ones.",
    "The leak is our own sum. The plant simulation has none yet, and no signal that shuts the reactor down for one. The hole is far larger than any crack one would expect, so that nobody waits for hours. Where the lead ends does not depend on it.",
    "The beads are far too large, and their speed is chosen so that an eye can follow them.",
  ],
  needs,
  settings: [choice("pumps", "The eight pumps", ["full", "Full speed"], ["slow", "Slow"], ["none", "No power"]), choice("vessel", "Vessel", ["sound", "Tight"], ["leaks", "Leaks"])],
  readings: [
    { id: "core", label: "Lead through the core", unit: "%", from: -20, to: 120, digits: 0, part: "fuel" },
    { id: "speed", label: "Speed of the pumps", unit: "%", from: -20, to: 120, digits: 0, part: "pump" },
    { id: "cold", label: "Cold lead stands", unit: "m", from: 4.5, to: 6.5, digits: 2 },
    { id: "hot", label: "Hot lead stands", unit: "m", from: 4.5, to: 6.5, digits: 2, marks: [{ need: "tubeTop", label: "top of the tubes", low: true }] },
    { id: "gap", label: "Lead in the gap", unit: "m", from: 0, to: 6, digits: 1, part: "guard-vessel" },
    unseen("coldAt", "Surface of the cold lead", -1200, 100, "J_cold_level"), unseen("hotAt", "Surface of the hot lead", -380, 520, "J_hot_level"),
    unseen("floats", "Floats in the gap", 0, 3960, "J_leak"),
    unseen("rods", "Rods", 0, 1400, "J_rods"), unseen("beads", "Beads in the cold lead", 0, 300, "J_beads_down"), unseen("up", "Beads in the hot lead", 0, 300, "J_beads_up"),
  ],
  starts: [{ id: "stop", label: "All eight stop" }, { id: "leak", label: "The vessel leaks" }],
  speeds: [1, 10, 60],
  begin,
};
