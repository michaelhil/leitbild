// A steam generator tube breaks, steam blows into the lead, and the gas over it presses a foil open. The gas runs through a pipe into a tank of water: the steam condenses, the
// argon leaves by the vent. Afterwards the steam that is left turns to water in the pipe, and water would climb after it if a flap did not let gas in. The laws of the gas, the
// pipes and the tank are those of LFR-01's own calculation, written again; what the broken unit lets out and how the lead cools are that plant's results, given as
// lists. The climbing water is our own. It reads no clock, no file and no default: all it knows arrives as values. Inside: mol, s, Pa, m, kg, kJ, and degrees Celsius.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the system
  gas: n("gas-pressure", "Pa", 5e4, 5e5), room: n("gas-room", "m3", 1, 1e3), lid: n("lid-below", "K", 280, 1200), supply: n("argon-supply", "kg/s", 0, 1), vent: n("argon-vent", "kg/s", 0, 1),
  trip: n("trip-pressure", "bar", 1, 10), one: n("foil-one", "bar", 1, 10), two: n("foil-two", "bar", 1, 10), limit: n("lid-limit", "bar", 1, 10), low: n("low-alarm", "Pa", 5e4, 5e5),
  bore: n("pipe-bore", "m", .02, 2), flapBore: n("flap-bore", "m", .005, 1), ventBore: n("vent-bore", "m", .01, 2), tank: n("tank-volume", "m3", .1, 1e3), water: n("tank-water", "m3", .1, 1e3), cold: n("water-cold", "K", 274, 372), hot: n("hot-alarm", "K", 280, 373), hottest: n("hot-limit", "K", 280, 373),
  lidHigh: n("lid-above-floor", "m", .5, 50), bend: n("bend-top", "m", .1, 20),
  // what the calculation takes beside it
  air: n("room-air", "Pa", 8e4, 1.1e5, own), shareHot: n("gas-share-hot", "1", 0, 1, own), shareCold: n("gas-share-cold", "1", 0, 1, own), lidSteel: n("lid-steel", "K", 250, 1200, own), lidLead: n("lid-lead", "K", 300, 1200, own), lag: n("gas-lag", "s", 1, 1e4, own), grows: n("lead-grows", "m3", 0, 1, own),
  pipeLoss: n("pipe-loss", "1", .1, 100, own), flapLoss: n("flap-loss", "1", .1, 100, own), ventLoss: n("vent-loss", "1", .1, 100, own), over: n("over-holes", "Pa", 0, 1e5, own),
  supplyFrom: n("supply-from", "Pa", 8e4, 2e5, own), supplyFull: n("supply-full", "Pa", 8e4, 2e5, own), ventFrom: n("vent-from", "Pa", 8e4, 2e5, own), ventFull: n("vent-full", "Pa", 8e4, 2e5, own), hydrogen: n("turns-hydrogen", "1", 0, 1, own), dryer: n("dryer", "kg/s", 0, 1, own),
  firstAt: n("leak-first-at", "s", 0, 100, LIST), first: n("leak-first", "kg/s", 0, 100, LIST), shutAfter: n("shut-off-after", "s", 0, 60, own), afterAt: n("leak-after-at", "s", 0, 1e4, LIST), after: n("leak-after", "kg/s", 0, 100, LIST), stuck: n("leak-stuck", "kg/s", 0, 100, own),
  leadAt: n("lead-at", "s", 0, 1e5, LIST), hotLead: n("hot-lead", "K", 600, 1200, LIST), stillLead: n("still-lead", "K", 600, 1200, LIST), allLead: n("all-lead", "K", 600, 1200, LIST), mean: n("mean-lead", "K", 600, 1200, own),
  condenses: n("condenses", "kg/s", 0, 1, own), holds: n("pipe-holds", "m3", .01, 10, own), overAfter: n("over-after", "s", 1, 1e4, own),
  // what only the picture needs
  beads: n("bead-speed", "m/s", .001, 5, own), step: n("bead-step", "m", .01, 1, own), bubble: n("bubble-step", "m", .01, 1, own), away: n("away", "m", 0, 10, LIST), from: n("shown-from", "kg/s", .01, 10, LIST), sheet: n("sheet", "m", 0, 10, LIST), level: n("level", "m", 0, 50, own), leaf: n("leaf", "rad", 0, 3, own), swing: n("swing", "rad", 0, 3, own),
} satisfies Record<string, Need>;
type Lists = "firstAt" | "first" | "afterAt" | "after" | "leadAt" | "hotLead" | "stillLead" | "allLead" | "sheet" | "away" | "from";
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

const BAR = 1e5, STEP = .1, PARTS = 5, ZERO = 273.15, R = 8.314, ARGON = .040, STEAM = .018, HYDROGEN = .002, G = 9.81, WATER = 1000;
/** Clean argon pressed into the seals of the pumps, and what leaks through the lid, mol/s and mol/s for each bar; as that plant. */
const SEALS = 8.3e-4, LID = .02;
/** Gas that still moves in the pipe, kg/s, beyond which nothing gathers there. */
const SWEEPS = .005;
/** Seconds of quiet before the tube breaks: time to look. */
export const BEFORE = 3;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ "leak-first-at": v.firstAt, "leak-first": v.first }), ...uneven({ "leak-after-at": v.afterAt, "leak-after": v.after }), ...uneven({ "lead-at": v.leadAt, "hot-lead": v.hotLead, "still-lead": v.stillLead, "all-lead": v.allLead }));
    if (v.water >= v.tank) wrong.push("tank-water: the tank has no room left for gas");
    if (v.trip * BAR <= v.gas) wrong.push("trip-pressure: the reactor would be shut down all the time");
    if (v.one <= v.trip) wrong.push("foil-one: the foil would burst before the reactor is shut down");
    if (v.two <= v.one) wrong.push("foil-two: both foils would burst at once");
    if (v.shareHot + v.shareCold > 1) wrong.push("gas-share-hot: the shares of the gas's warmth make more than a whole");
    if (v.lidLead <= v.lidSteel) wrong.push("lid-lead: the lead would be colder than the steel of the lid");
    if (v.sheet.length < 2) wrong.push("sheet: a number is missing");
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const area = (bore: number) => Math.PI / 4 * bore ** 2, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** Between the first and the last point of a table, and as at its ends beyond them. */
const held = (x: number, xs: readonly number[], ys: readonly number[]) => line(clamp(x, xs[0]!, xs.at(-1)!), xs, ys);
/** Gas through a pipe, kg/s: from one pressure to the other, its loss given in times what stops the gas. */
export const through = (m2: number, loss: number, high: number, low: number, kgPerMol: number, celsius: number) => high <= low ? 0 : m2 * Math.sqrt((high ** 2 - low ** 2) / (R / kgPerMol * (celsius + ZERO) * (loss + 2 * Math.log(high / low))));

/** The gas over the lead, mol, with its warmth; the foils; the tank; `pipe`: argon that has gathered in the open pipe, mol. `gone`: argon that has left through the foil, mol; `came`: steam let in, kg; `kj`: heat brought to the tank. */
export interface Gas { argon: number; steam: number; hydrogen: number; celsius: number; burst: [boolean, boolean]; water: number; waterC: number; tank: number; pipe: number; gone: number; came: number; kj: number; flow: number; bubbles: number; back: number }
/** The underside of the lid is its insulation: it stands a small share of the way from the lead below to the steel above. */
const under = (v: V, t: number) => v.lidSteel + (v.lid - v.lidSteel) * ((held(t, v.leadAt, v.hotLead) + held(t, v.leadAt, v.stillLead)) / 2 - v.lidSteel) / (v.lidLead - v.lidSteel);
const warmth = (v: V, t: number) => v.shareHot * (held(t, v.leadAt, v.hotLead) - ZERO) + v.shareCold * (held(t, v.leadAt, v.stillLead) - ZERO) + (1 - v.shareHot - v.shareCold) * (under(v, t) - ZERO);
const volume = (v: V, t: number) => v.room - v.grows * (held(t, v.leadAt, v.allLead) - v.mean);
export const pressure = (v: V, g: Gas, t: number) => (g.argon + g.steam + g.hydrogen) * R * (g.celsius + ZERO) / volume(v, t);
export const tankPressure = (v: V, g: Gas) => g.tank * R * (g.waterC + ZERO) / (v.tank - g.water / WATER);
export function quiet(v: V): Gas {
  const celsius = warmth(v, 0), all = v.gas * v.room / (R * (celsius + ZERO)), water = v.water * WATER, waterC = v.cold - ZERO;
  return { argon: all, steam: 0, hydrogen: 0, celsius, burst: [false, false], water, waterC, tank: v.air * (v.tank - v.water) / (R * (waterC + ZERO)), pipe: 0, gone: 0, came: 0, kj: 0, flow: 0, bubbles: 0, back: 0 };
}
/** One step of 0.1 s, `t` seconds after the break: so much steam comes in; the flap works or does not. */
export function advance(v: V, g: Gas, t: number, leak: number, flap: boolean): void {
  const p = pressure(v, g, t), all = g.argon + g.steam + g.hydrogen, opens = (from: number, full: number) => clamp((p - from) / (full - from), 0, 1), over = (p - v.air) / BAR;
  const supply = opens(v.supplyFrom, v.supplyFull) * v.supply / ARGON, vent = opens(v.ventFrom, v.ventFull) * v.vent / ARGON, out = vent + LID * Math.max(0, over), next = (mol: number, comes: number, dried = 0) => (mol + STEP * comes) / (1 + STEP * (out + dried) / all);
  g.celsius += (warmth(v, t) - g.celsius) * STEP / (v.lag + STEP); g.came += leak * STEP;
  g.argon = next(g.argon, supply + SEALS + LID * Math.max(0, -over)); g.steam = next(g.steam, leak / STEAM * (1 - v.hydrogen), v.dryer / ARGON); g.hydrogen = next(g.hydrogen, leak / STEAM * v.hydrogen);
  const now = pressure(v, g, t); if (now > v.one * BAR) g.burst[0] = true; if (now > v.two * BAR) g.burst[1] = true;
  g.flow = 0; g.bubbles = 0; g.back = 0; if (!g.burst[0]) return;
  for (let part = 0, s = STEP / PARTS; part < PARTS; part++) {
    const p = pressure(v, g, t), q = tankPressure(v, g), all = g.argon + g.steam + g.hydrogen, open = g.burst.filter(Boolean).length, each = (g.argon * ARGON + g.steam * STEAM + g.hydrogen * HYDROGEN) / all, perPa = all / p, tankPerPa = g.tank / q;
    // never more than what would make the two pressures equal: a pipe does not pump
    const least = (kg: number, over: number, mol: number) => Math.min(kg * s, .5 * Math.max(0, over) * mol);
    const gone = least(open * through(area(v.bore), v.pipeLoss, p, q + v.over, each, g.celsius) / each, p - q - v.over, perPa), back = flap ? least(open * through(area(v.flapBore), v.flapLoss, q, p, ARGON, g.waterC) / ARGON, q - p, Math.min(perPa, tankPerPa)) : 0;
    const away = least(through(area(v.ventBore), v.ventLoss, q, v.air, ARGON, g.waterC) / ARGON, q - v.air, tankPerPa), inward = least(through(area(v.ventBore), v.ventLoss, v.air, q, ARGON, g.waterC) / ARGON, v.air - q, tankPerPa);
    const steam = g.steam * gone / all, argon = g.argon * gone / all, hydrogen = g.hydrogen * gone / all, kg = steam * STEAM, dry = argon + hydrogen;
    // the steam turns to water in the tank and warms it; argon only cools down to it
    const kj = kg * (2501 + 1.9 * g.celsius - 4.19 * g.waterC) + dry * .0208 * (g.celsius - g.waterC); g.water += kg; g.waterC += kj / (g.water * 4.19); g.kj += kj;
    g.tank += dry + inward - back - away; g.argon += back - argon; g.steam -= steam; g.hydrogen -= hydrogen; g.gone += argon; g.flow += gone * each / STEP; g.bubbles += away * ARGON / STEP; g.back += back / STEP;
    // gas on its way sweeps the pipe; when it has stopped, what does not turn to water gathers there
    g.pipe = gone * each / s > SWEEPS ? 0 : g.pipe + back;
  }
  if (g.flow > SWEEPS) return;
  const mol = g.argon + g.steam + g.hydrogen, full = pressure(v, g, t) * v.holds / (R * 373), turns = v.condenses / STEAM * clamp(1 - g.pipe / full, 0, 1) * g.steam / mol * STEP;
  g.steam -= turns; g.pipe = Math.min(full, g.pipe + turns * (g.argon + g.hydrogen) / Math.max(1, g.steam));
}
/** How high the water stands in the open pipe above that in the tank, m; below it while gas presses it down. */
export const climbs = (v: V, g: Gas, t: number) => g.burst[0] ? Math.max(-v.over / (WATER * G), (tankPressure(v, g) - pressure(v, g, t)) / (WATER * G)) : 0;

/** The tube that is broken, and its unit: both valves shut some time after the reactor has been shut down, or the steam valve does not. */
interface Unit { since: number; tripped: number; shut: number }
const leaks = (v: V, u: Unit, sticks: boolean) => {
  if (u.since < 0) return 0; if (u.shut >= 0) return held(u.shut, v.afterAt, v.after);
  return sticks && u.tripped >= v.shutAfter ? v.stuck : held(u.since, v.firstAt, v.first);
};
function onward(v: V, u: Unit, sticks: boolean, tripped: boolean) {
  if (u.since < 0) return; u.since += STEP; if (tripped || u.tripped >= 0) u.tripped = Math.max(0, u.tripped) + STEP;
  if (u.shut >= 0) u.shut += STEP; else if (!sticks && u.tripped >= v.shutAfter) u.shut = 0;
}
function begin(values: Values, start: string): Run {
  const v = given(values), g = quiet(v), u: Unit = { since: -1, tripped: -1, shut: -1 };
  let set: Settings = { valve: start === "sticks" ? "sticks" : "shuts", flap: start === "stuck" ? "stuck" : "works" }, steps = 0, due = 0, waits = BEFORE, bead = 0, bubble = 0, most = 0, opened = 0, flapAt = 0, quietly = false; const early = start === "stuck";
  const time = () => Math.round(steps * STEP * 10) / 10, { notes, happened, tell } = telling(time), bar = (pa: number) => (pa / BAR).toFixed(2), C = (k: number) => Math.round(k - ZERO);
  const now = () => Math.max(0, u.since), step = () => { const leak = leaks(v, u, set.valve === "sticks"); advance(v, g, now(), leak, set.flap === "works"); onward(v, u, set.valve === "sticks", pressure(v, g, now()) > v.trip * BAR); return leak; };
  if (start === "stuck") {
    // the third start: the rush is already over
    u.since = 0; for (let i = 0; i < v.overAfter / STEP; i++) step(); waits = Infinity; opened = v.leaf; quietly = true;
    happened(`A tube broke ${Math.round(v.overAfter)} seconds ago. The first foil is open for good, and the rush is over. The pipe is full of steam, and the flap that should let gas into it is stuck shut.`, 1);
  } else happened(`All is quiet. The gas over the lead has ${bar(v.gas)} bar, a little more than the air outside. Both foils are whole.`);

  function change(next: Settings) {
    const was = set; set = next;
    if (was.valve !== set.valve) happened(set.valve === "sticks" ? (u.shut >= 0 ? "The steam valve of the broken steam generator opens again. The other seven feed the broken tube." : "The steam valve of the broken steam generator will not shut.") : "The second steam valve of the broken steam generator is shut by hand. Only what is still in its tubes comes out.", set.valve === "sticks" ? 1 : undefined);
    if (was.valve !== set.valve && set.valve === "sticks" && u.shut >= 0) u.shut = -1;
    if (was.flap !== set.flap) happened(set.flap === "stuck" ? "The flap in the first pipe is stuck shut." : "The flap in the first pipe is free again.", set.flap === "stuck" ? 1 : undefined);
  }
  function tick() {
    if (time() >= waits - 1e-9) { waits = Infinity; u.since = 0; happened("A tube of a steam generator breaks right through. Steam and water blow into the lead and rise beside the generator.", 1); }
    const leak = step(), p = pressure(v, g, now()), rises = climbs(v, g, now()), warm = g.waterC + ZERO;
    opened = clamp(opened + (g.burst[0] ? 1 : 0) * STEP / .2 * v.leaf, 0, v.leaf); const flaps = g.back > .02 ? v.swing * clamp(.35 + g.back, 0, 1) : 0; flapAt += clamp(flaps - flapAt, -.35, .35);
    bead = (bead + v.beads * g.flow * STEP) % (2 * v.step); bubble = (bubble + (leak > .02 ? .35 : 0) * STEP) % v.bubble; most = Math.max(most, rises);
    tell("trip", !early && u.tripped >= 0, () => `The gas reaches ${v.trip.toFixed(2)} bar. The reactor shuts itself down.`, 1);
    tell("foil", !early && g.burst[0], () => `The first foil bursts at ${v.one.toFixed(2)} bar. Nobody gave an order. The gas runs to the tank: at first it is nearly all argon.`, 2);
    tell("second", g.burst[1], () => `The second foil bursts too, at ${v.two.toFixed(2)} bar.`, 2);
    tell("off", !early && u.shut >= 0, () => set.valve === "shuts" && u.since < 10 ? "The broken steam generator is shut off. Only what is still in its tubes comes out now." : "The broken steam generator is shut off.", 1);
    tell("stuck", set.valve === "sticks" && u.tripped >= v.shutAfter, () => "The feedwater is shut off, but the steam valve of the broken steam generator does not shut. The other seven blow their steam through the broken tube.", 2);
    if (!quietly && g.burst[0] && g.flow < v.from[0]!) {
      quietly = true; happened("The rush is over, but the foil stays open. Most of the argon is gone, and steam lies over the lead instead. The second foil is whole. The plant cannot run again before a new first foil is in.", 1);
    }
    tell("hot", warm > v.hot, () => `The water in the tank passes ${C(v.hot)} °C. After one broken tube that was shut off it would stay below 30.`, 1);
    tell("hottest", warm > v.hottest, () => `The water passes ${C(v.hottest)} °C, ${Math.round(now())} seconds after the break. Soon it can take up no more steam. The second steam valve has to be shut by hand before this.`, 2);
    tell("flap", set.flap === "works" && g.back > .05, () => "Steam in the pipe turns to water, and the pressure there falls below that of the tank. The flap swings inwards and lets gas in, so the water stays where it is.", 1);
    tell("climbs", rises > .3, () => "Steam in the pipe turns to water and leaves hardly anything behind. The tank presses its water up the pipe, towards the hot lead. No gas can get in, for the flap is stuck.", 2);
    tell("high", rises > .8, () => `The water stands ${rises.toFixed(1)} m higher in the pipe than in the tank. At ${(v.lidHigh + v.bend - v.bore - .02 - v.level).toFixed(1)} m it would run over the bend and onto lead of more than 400 °C.`, 2);
    if (most > .5 && rises < .15 && set.flap === "works") { most = 0; happened("Gas has come in through the flap, and the water has gone back down."); }
    steps++;
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    // the calculation means nothing any more once the water of the tank is about to boil
    cannot: () => undefined, set(wish) { change({ ...set, ...wish } as Settings); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) { if (g.waterC < 95) tick(); else { tell("boils", true, () => "The water of the tank is about to boil. It no longer turns the steam to water, and the run ends here.", 2); } }
      if (!Number.isFinite(g.argon + g.steam + g.waterC + g.tank)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const p = pressure(v, g, now()), rises = climbs(v, g, now()), runs = g.flow > .03, sheets = v.sheet as [number, number], up = g.burst[0] && runs ? 0 : clamp(v.level + rises - sheets[1], 0, sheets[0]), leak = leaks(v, u, set.valve === "sticks"), [some, many] = v.from as [number, number], hidden = (x: boolean, of: 0 | 1 | 2) => x ? 0 : v.away[of]!;
      // the gas through the foil has no curve, for the beads show it: the tests read it
      return {
        pressure: p / BAR, came: g.came, flow: g.flow, argon: g.argon * ARGON, tank: g.waterC + ZERO, climbs: rises,
        foil: opened, flap: flapAt, water: up, beads: bead, beadsAway: hidden(g.flow > some, 0), moreAway: hidden(g.flow > many, 0), ventAway: hidden(g.flow > some && g.bubbles > .03, 1), steam: bubble, steamAway: hidden(leak > some, 2),
      };
    },
  };
}

const unseen = (id: string, label: string, unit: string, to: number, joint: string) => ({ id, label, unit, from: 0, to, digits: 2, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "The foil lets go",
  about: "In three seconds a tube of a steam generator breaks. Watch the foil, drawn large on the right: it opens by itself. Then follow the beads. White is steam: it stays in the water. Green is argon: it leaves by the filter. When it is quiet again, look at the foil once more: it cannot shut.",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same. How much steam the broken steam generator lets out and how the lead cools are taken from there as they are.",
    "How fast steam turns to water in the pipe is our own estimate, and could be wrong by a factor of three. So the third start shows what happens, not how fast. What comes back through the flap counts as argon. If the tank's 6 kg were not enough, air would follow through the vent, and that is not good for the lead. With no argon and all the steam turned to water, the water would reach the bend.",
    "The first blow beside the broken tube, which lasts milliseconds, is left out, and so is lead that is thrown up or carried into the pipe.",
    "The gas over the lead counts as one room, evenly mixed. In truth the steam comes up beside one steam generator, and more argon or less may leave.",
    "The foils burst exactly at their settings here. Real ones hold within 0.14 bar, so a bad pair could cost both. And a foil feels only the difference between its sides: while the first pipe blows, the tank presses on the second foil from behind, and it opens a little later than here.",
    "In truth it takes about a second for the gas to push the water out of the pipe and the first bubbles to appear. Beads and bubbles are far too large and too slow. Below 0.3 kg a second none are drawn, though a little gas still moves.",
  ],
  needs,
  settings: [choice("valve", "Steam valve", ["shuts", "Shuts"], ["sticks", "Sticks"]), choice("flap", "Flap in the pipe", ["works", "Works"], ["stuck", "Stuck"])],
  readings: [
    { id: "pressure", label: "Gas over the lead", unit: "bar", from: .8, to: 2.1, digits: 2, part: "first-foil", marks: [{ need: "trip", label: "shutdown" }, { need: "one", label: "foil's limit" }, { need: "limit", label: "lid's limit" }] },
    { id: "came", label: "Steam let into the lead", unit: "kg", from: 0, to: 40, end: 1000, digits: 0 },
    { id: "argon", label: "Argon left over the lead", unit: "kg", from: 0, to: 30, digits: 0 },
    { id: "tank", label: "Water in the tank", unit: "K", from: 293.15, to: 373.15, digits: 0, part: "tank-thermometer", marks: [{ need: "hot", label: "alarm" }, { need: "hottest", label: "limit" }] },
    { id: "climbs", label: "Water level in the pipe", unit: "m", from: -.7, to: 2, end: 5, digits: 1, part: "breaker" },
    // what else moves in the picture follows these: the real leaves the large one, the beads in the bends and the vent those in the standpipe
    unseen("foil", "Leaves of the foil", "rad", 1.44, "J_large_leaf_1"), unseen("flap", "Flap", "rad", 1.15, "J_large_flap"), unseen("water", "Drawn water in the pipe", "m", 2.3, "J_climb_1"),
    unseen("beads", "Beads in the pipes", "m", .6, "J_beads_up"), unseen("beadsAway", "Beads in the pipe: out of sight while next to nothing flows", "m", 2.45, "J_beads_up_away"), unseen("moreAway", "Every other bead: out of sight while little flows", "m", 2.45, "J_more_up_away"), unseen("ventAway", "Beads in the vent: the same", "m", 1.2, "J_beads_vent_away"),
    unseen("steam", "Steam that rises through the lead", "m", .16, "J_steam"), unseen("steamAway", "Steam in the lead: out of sight while next to none comes", "m", 3.35, "J_steam_away"),
  ],
  warmth: { what: "Water", unit: "K", from: 293.15, to: 353.15, of: [{ by: "tank", parts: ["tank-water", "climb_1", "climb_2", "climb_3", "climb_4", "climb_5", "climb_6", "climb_7"] }] },
  starts: [{ id: "isolated", label: "One tube breaks" }, { id: "sticks", label: "Steam valve sticks" }, { id: "stuck", label: "Flap stuck" }],
  speeds: [1, 10, 60],
  begin,
};
