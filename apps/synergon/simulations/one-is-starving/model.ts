// Slag collects under the core, and most under the foot of one fuel assembly in lead. It gets less lead and grows hotter, while the mean of all assemblies stays where it was. Hours pass in seconds. The laws are
// those of LFR-01's own calculation, written again: what slag does to the pressure loss of a foot, how the lead shares itself between this assembly and the average one, and ten
// pieces of rod and lead along each of the two. The lead that comes in keeps its temperature: vessel and steam generators are not here.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside, heat in kilowatts.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, LIST, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the core
  power: n("reactor-power", "kW", 1e3, 1e7), inlet: n("inlet-temperature", "K", 610, 900), outlet: n("outlet-temperature", "K", 620, 1100), flow: n("lead-flow", "kg/s", 1, 1e6), share: n("hottest-share", "1", 1, 3), many: n("assemblies", "count", 2, 1000), rods: n("rods-in-one", "count", 1, 1000),
  across: n("rod-diameter", "m", .004, .03), pitch: n("rod-pitch", "m", .005, .05), long: n("fuel-length", "m", .3, 5), loss: n("core-loss", "Pa", 1e3, 1e6),
  // slag and limits
  closes: n("slag-closes", "kg", .1, 1e3), comes: n("slag-rate", "kg/s", 0, 1), there: n("slag-there", "kg", 0, 1e4), alarm: n("slag-alarm", "dK", 1, 500), trip: n("slag-trip", "dK", 1, 500), hot: n("clad-alarm", "K", 700, 1200), after: n("pumps-after", "1", .01, 1),
  inletShare: n("inlet-share", "1", .01, .99, own), average: n("average-share", "1", 0, 1, own), most: n("most-closed", "1", .5, .999, own), bends: n("loss-power", "1", 1, 2, own), rest: n("outside-loss", "Pa", 0, 1e6, own), gives: n("circuit-gives", "1", .3, 2, own), goes: n("slag-goes", "1/h", 0, 10, own),
  column: n("warm-column", "m", 0, 10, own), lighter: n("lead-lighter", "kg/m3", 0, 10, own),
  // rods and lead
  lead: n("lead-heat", "kJ/kg", .05, 5, own), rodKeeps: n("rod-heat", "MJ/K", .01, 1e4, own), inCore: n("lead-in-core", "kg", 1, 1e7, own), passes: n("rods-give", "W/K", 100, 1e9, own), end: n("heat-end", "m", 0, 2, own), steel: n("wall-carries", "W/K", 1, 500, own), bore: n("bore", "m", .003, .03, own), spread: n("inside-spread", "1", 1, 2, own),
  waits: n("trip-after", "s", 0, 600, own), load: n("load-speed", "1", .01, 1000, own), pump: n("pump-speed", "1", .01, 1000, own), before: n("slag-before", "kg", 0, 100, own), atTrip: n("slag-at-trip", "kg", 0, 100, own),
  release: n("decay-heat", "1", 0, 10, LIST), rates: n("decay-rates", "1", 0, 10, LIST), fission: n("fission-heat", "1", 150, 250, own), captures: n("captures", "1", 0, 3, own), uHeat: n("uranium-heat", "1", 0, 5, own), npHeat: n("neptunium-heat", "1", 0, 5, own), uRate: n("uranium-rate", "1", 1e-6, 1, own), npRate: n("neptunium-rate", "1", 1e-8, 1, own), ran: n("time-at-power", "s", 1e5, 1e9, own),
  // what only the picture needs
  rises: n("piece-way", "mm", 1, 5000, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: K extends "release" | "rates" ? readonly number[] : number };

const STEP = 1, CELLS = 10, HOUR = 3600, G = 9.81;
/** One assembly along its length: the rods and the lead beside them, K, and the hottest steel of a rod in each piece. */
interface Channel { rod: number[]; lead: number[]; steel: number[] }

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.rates.length !== v.release.length) wrong.push(`${needs.rates.fact}: there are ${v.release.length} groups and ${v.rates.length} rates`);
    if (v.outlet <= v.inlet) wrong.push(`${needs.outlet.fact}: the lead has to leave hotter than it comes`);
    if (v.trip <= v.alarm) wrong.push(`${needs.trip.fact}: the alarm has to come first`);
    if (!(v.bore < v.across && v.across < v.pitch)) wrong.push(`${needs.pitch.fact}: bore, rod and distance have to follow one another`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** What the core still makes when nothing is split any more, as a share of full power. It remembers how much heat was made before: 23 groups, uranium 239 and neptunium 239, each as a share of
 *  what full power keeps up. */
export function afterglow(v: V) {
  const old = v.rates.map((r) => -Math.expm1(-r * v.ran)), grows = (rate: number, seconds: number) => -Math.expm1(-rate * seconds); let uranium = 1, neptunium = 1;
  return {
    heat: () => (v.release.reduce((sum, a, i) => sum + a / v.rates[i]! * old[i]!, 0) + v.captures * (v.uHeat * uranium + v.npHeat * neptunium)) / v.fission,
    /** `seconds` pass with this share of full power. */
    age(made: number, seconds: number) { v.rates.forEach((r, i) => { old[i]! += (made - old[i]!) * grows(r, seconds); }); neptunium += (uranium - neptunium) * grows(v.npRate, seconds); uranium += (made - uranium) * grows(v.uRate, seconds); },
  };
}
const signed = (x: number, power: number) => Math.sign(x) * Math.abs(x) ** power;
/** How far so much slag shuts the foot of this assembly. */
export const closed = (v: V, kg: number) => Math.min(v.most, kg / v.closes);
/** The pressure loss of an assembly whose foot is shut so far, against a clear one. */
const loses = (v: V, shut: number) => 1 - v.inletShare + v.inletShare / (1 - shut) ** 2;
/** The same for the whole core. */
export const coreLoses = (v: V, kg: number) => loses(v, closed(v, kg) * v.average);
/** The lead through the whole core at this speed of the pumps, as a share of full flow. */
export const coreFlow = (v: V, kg: number, speed: number) => speed * ((v.loss * coreLoses(v, kg) + v.rest) / (v.loss + v.rest)) ** -v.gives;
/** The lead through this assembly as a share of its full flow, when its lead is on average `warmer` than that of the others: warm lead helps itself up. */
export const worstFlow = (v: V, kg: number, core: number, warmer: number) => signed((coreLoses(v, kg) * signed(core, v.bends) + G * v.lighter * warmer * v.column / v.loss) / loses(v, closed(v, kg)), 1 / v.bends);
/** What each piece of a rod makes of its heat: most in the middle. */
const shares = (v: V) => { const at = (i: number) => Math.sin(Math.PI * v.long * (i / CELLS - 1 / 2) / (v.long + 2 * v.end)); return Array.from({ length: CELLS }, (_, i) => (at(i + 1) - at(i)) / (2 * at(CELLS))); };

/** One assembly, `times` an average one, a step on: from the foot upwards, each piece in balance with what comes from below. */
function on(v: V, was: Channel, heat: number, flow: number, seconds: number, times: number): Channel {
  const next: Channel = { rod: [], lead: [], steel: [] }, one = v.many * CELLS, rod = v.rodKeeps * 1000 / one / seconds, lead = v.inCore * v.lead / one / seconds, gives = v.passes / 1000 / one, moves = Math.max(0, flow) * v.lead, parts = shares(v);
  const free = Math.sqrt(3) / 2 * v.pitch ** 2 - Math.PI / 4 * v.across ** 2, wetted = 4 * free / (Math.PI * v.across), piece = v.long / CELLS * v.rods;
  let from = v.inlet;
  for (let i = 0; i < CELLS; i++) {
    // rod: rod·(r - was) = made - gives·(r - l); lead: lead·(l - was) = gives·(r - l) + moves·(from - l)
    const made = heat * parts[i]!, a = rod + gives, r0 = (rod * was.rod[i]! + made) / a, l = (lead * was.lead[i]! + gives * r0 + moves * from) / (lead + moves + gives - gives * gives / a), r = r0 + gives * l / a;
    // from the middle of the steel wall to the lead: half the wall, and the lead's own film
    const carries = 9.2 + .011 * l, peclet = Math.max(0, flow) / (v.rods * free) * wetted * v.lead * 1000 / carries, film = .047 * (1 - Math.exp(-3.8 * (v.pitch / v.across - 1))) * (peclet ** .77 + 250) * carries / wetted;
    const kw = gives * (r - l) / piece, over = kw * 1000 * (Math.log(v.across / v.bore) / (4 * Math.PI * v.steel) + 1 / (film * Math.PI * v.across));
    next.rod.push(r); next.lead.push(l); next.steel.push(l + over + (v.spread - 1) * Math.max(0, l - v.inlet)); from = l;
  }
  return next;
}
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const top = (list: readonly number[]) => list[list.length - 1]!;
/** Both assemblies in balance: `heat` and `core` as shares of full power and full flow. Only the test asks for it. */
export function settled(v: V, kg: number, heat: number, core: number) {
  const level = (): Channel => ({ rod: Array(CELLS).fill(v.outlet), lead: Array(CELLS).fill(v.inlet), steel: Array(CELLS).fill(v.inlet) }); let a = level(), w = level(), share = core;
  for (let i = 0; i < 400; i++) { share = worstFlow(v, kg, core, mean(w.lead) - mean(a.lead)); a = on(v, a, v.power * heat / v.many, v.flow * core / v.many, 1e6, 1); w = on(v, w, v.power * heat * v.share / v.many, v.flow * share * v.share / v.many, 1e6, v.share); }
  return { share, mean: top(a.lead), over: top(w.lead) - top(a.lead), steel: Math.max(...w.steel) };
}

const RATE: Readonly<Record<string, number>> = { none: 0, half: 1 / 2, usual: 1, double: 2 }, LOAD: Readonly<Record<string, number>> = { full: 1, three: 3 / 4, half: 1 / 2 };
const celsius = (kelvin: number) => Math.round(kelvin - 273.15);

function begin(values: Values, start: string): Run {
  const v = given(values), shut = start === "shut", halved = start === "follow";
  let set: Settings = { slag: halved ? "none" : "usual", pumps: "follow", heat: "full" };
  let kg = shut ? v.atTrip : halved ? v.before : 0, came = kg, steps = 0, due = 0, load = 1, speed = 1, tripped = -1, late = 0, waits = halved ? 60 * 5 : Infinity, high = false, back = false;
  const time = () => steps * STEP, { notes, happened, tell } = telling(time);
  // it begins in balance
  let average: Channel, worst: Channel;
  { const level = (): Channel => ({ rod: Array(CELLS).fill(v.outlet), lead: Array(CELLS).fill(v.inlet), steel: Array(CELLS).fill(v.inlet) }); average = level(); worst = level(); }
  const warmer = () => mean(worst.lead) - mean(average.lead), core = () => coreFlow(v, kg, speed), share = () => worstFlow(v, kg, core(), warmer());
  const glow = afterglow(v);
  /** The rods keep the mean of all where it was: with less lead through the core they take heat away. */
  const heat = () => tripped < 0 ? load * core() / speed : glow.heat();
  const flows = (seconds: number) => { const s = share(), h = heat(), c = core(); average = on(v, average, v.power * h / v.many, v.flow * c / v.many, seconds, 1); worst = on(v, worst, v.power * h * v.share / v.many, v.flow * s * v.share / v.many, seconds, v.share); };
  for (let i = 0; i < 400; i++) flows(1e6);
  const over = () => top(worst.lead) - top(average.lead);
  if (shut) { tripped = 0; happened("The reactor has just shut itself down: one assembly was too hot. The slag goes on coming.", 1); }
  else happened(halved ? `Slag has half shut this foot: the assembly is ${Math.round(over())} °C hotter than the mean. In a moment the power goes down to half, and the pumps follow.` : "All is well. Now slag breaks loose from the walls and drifts under the core.");

  /** What stood already at the start is not told as news. */
  const known = { alarm: over() > v.alarm, steel: Math.max(...worst.steel) > v.hot };
  function change(next: Settings) {
    const was = set; set = next;
    if (was.slag !== set.slag) happened(set.slag === "none" ? "No more slag comes." : `Now ${(v.comes * HOUR * RATE[set.slag!]!).toFixed(0)} kg of slag come in an hour.`);
    if (was.pumps !== set.pumps) happened(set.pumps === "fast" ? "All pumps go to full speed and stay there." : tripped < 0 ? "The pumps follow the power." : "The pumps go down to a fifth.");
    if (was.heat !== set.heat) happened(`The reactor goes to ${LOAD[set.heat!]! * 100} % power, 3 % a minute.`);
  }
  function tick() {
    if (time() >= waits) { waits = Infinity; change({ ...set, heat: "half" }); }
    const comes = came < v.there ? v.comes * RATE[set.slag!]! * STEP : 0; came += comes; kg += comes - kg * v.goes / HOUR * STEP;
    const goal = LOAD[set.heat!]!, by = v.load / 100 / 60 * STEP; if (tripped < 0) load += Math.max(-by, Math.min(by, goal - load));
    const wants = set.pumps === "fast" ? 1 : tripped < 0 ? load : v.after, turn = v.pump / 100 * STEP; speed += Math.max(-turn, Math.min(turn, wants - speed));
    glow.age(tripped < 0 ? heat() : 0, STEP); flows(STEP); steps++;
    const d = over(), hot = Math.max(...worst.steel) > v.hot && (tripped < 0 || steps - tripped > 60); known.alarm &&= d > v.alarm; known.steel &&= hot; late = d > v.trip ? late + STEP : 0;
    tell("alarm", d > v.alarm && !known.alarm, () => `Alarm: this assembly is ${v.alarm} °C hotter than the mean. The mean says ${celsius(top(average.lead))} °C.`, 1);
    tell("steel", hot && !known.steel, () => `The hottest steel passes ${celsius(v.hot)} °C. No thermometer is there: we calculate it.`, 1);
    if (tripped < 0 && late > v.waits) { tripped = steps; high = true; happened(`Limit: ${v.trip} °C hotter than the mean. The reactor shuts itself down, and the pumps go down to a fifth.`, 2); }
    if (tripped >= 0 && high && d < v.alarm) high = false;
    if (tripped >= 0 && !high && !back && steps - tripped > 60 && d > v.trip) { back = true; happened(`Shut down, and again ${v.trip} °C hotter than the mean: the foot is almost shut and the pumps are slow. Full pumps would help.`, 2); }
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "heat" && tripped >= 0 && option !== set.heat ? "the reactor is shut down" : setting === "slag" && came >= v.there && option !== "none" && option !== set.slag ? "all of it has come" : undefined,
    set(wish) { const next = { ...set, ...wish } as Record<string, string>; for (const k of Object.keys(next)) if (next[k] !== set[k] && this.cannot(k, next[k]!)) next[k] = set[k]!; if (wish.heat) waits = Infinity; change(next); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(kg + speed + load + top(worst.lead) + top(average.lead))) throw new Error("the simulation lost its numbers");
    },
    read() {
      // the pieces of the rods are drawn in fifths: two pieces of the sum each, by the lead in the middle of them
      const fifth = (c: Channel, i: number) => c.lead[2 * i]!, rises = (i: number) => v.rises * Math.max(0, Math.min(1, kg * 8 / v.closes - i));
      return { mean: top(average.lead), this: top(worst.lead), over: over(), closed: 100 * closed(v, kg), flow: v.flow * share() * v.share / v.many, steel: Math.max(...worst.steel), heat: v.power * heat() / 1000, inlet: v.inlet,
        this1: fifth(worst, 0), this2: fifth(worst, 1), this3: fifth(worst, 2), this4: fifth(worst, 3), this5: fifth(worst, 4), next1: fifth(average, 0), next2: fifth(average, 1), next3: fifth(average, 2), next4: fifth(average, 3), next5: fifth(average, 4),
        piece1: rises(0), piece2: rises(1), piece3: rises(2), piece4: rises(3), piece5: rises(4), piece6: rises(5), piece7: rises(6), piece8: rises(7) };
    },
  };
}

const warm = (id: string, label: string) => ({ id, label, unit: "K", from: 600, to: 1200, digits: 0, unseen: true as const });
export const simulation: Simulation = {
  label: "One is starving",
  about: "Slag slowly shuts the foot of one fuel assembly. Watch two temperatures: the mean of all 84, and this one. The power falls a little too, but that does not say where. After 44 minutes the reactor shuts itself down: that is 15 seconds here. Is the danger over then?",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same.",
    "Our guess: 8 kg of slag in the core shut its worst foot. If half as much did it, all would go twice as fast.",
    "The assembly with the slag is the hottest one, the bad case. If the slag chose a cooler one, everything would come later.",
    "The lead that comes in keeps its 420 °C here. In the plant it gets up to 33 °C warmer after the shutdown. The difference between this one and the mean is nearly the same.",
    "The thermometers here are exact and show each change at once. Real ones are late by seconds and may be wrong by a few degrees.",
    "The colour of the rods is that of the lead beside them. Their steel is up to 25 °C hotter, more when an assembly starves.",
    "The slag is drawn as a layer of 5 mm in eight pieces, each an eighth of what shuts this foot, about 35 g. Real slag would come as crumbs.",
  ],
  needs,
  settings: [choice("slag", "Slag that comes", ["none", "None"], ["half", "3 kg/h"], ["usual", "6 kg/h"], ["double", "12 kg/h"]), choice("pumps", "Pumps", ["follow", "Follow the power"], ["fast", "Full speed"]), choice("heat", "Power", ["full", "100 %"], ["three", "75 %"], ["half", "50 %"])],
  readings: [
    { id: "mean", label: "Mean of all assemblies", unit: "K", from: 673.15, to: 873.15, digits: 0 },
    { id: "this", label: "This assembly", unit: "K", from: 673.15, to: 873.15, end: 1173.15, digits: 0 },
    { id: "over", label: "This one above the mean", unit: "dK", from: 0, to: 80, end: 500, digits: 0, marks: [{ need: "alarm", label: "alarm" }, { need: "trip", label: "limit" }] },
    { id: "closed", label: "Its foot is shut", unit: "%", from: 0, to: 100, digits: 0, part: "strainer" },
    { id: "flow", label: "Its lead", unit: "kg/s", from: 0, to: 140, digits: 0, unseen: true },
    { id: "steel", label: "Its hottest steel, calculated", unit: "K", from: 673.15, to: 923.15, end: 1173.15, digits: 0, unseen: true },
    { id: "heat", label: "Power of the reactor", unit: "MW", from: 0, to: 150, digits: 1 },
    warm("inlet", "Lead that comes in"), warm("this1", "This one, lowest fifth"), warm("this2", "This one, second fifth"), warm("this3", "This one, middle fifth"), warm("this4", "This one, fourth fifth"), warm("this5", "This one, highest fifth"),
    warm("next1", "Neighbours, lowest fifth"), warm("next2", "Neighbours, second fifth"), warm("next3", "Neighbours, middle fifth"), warm("next4", "Neighbours, fourth fifth"), warm("next5", "Neighbours, highest fifth"),
    ...Array.from({ length: 8 }, (_, i) => ({ id: `piece${i + 1}`, label: `Slag, piece ${i + 1}`, unit: "mm", from: 0, to: 400, digits: 0, joint: `J_slag_${i + 1}`, unseen: true as const })),
  ],
  // the middle of the scale is the 550 °C that is right: whatever turns red is too hot
  warmth: { what: "Lead", unit: "K", from: 723.15, to: 923.15, of: [
    { by: "inlet", parts: ["rods_1", "next_1", "lead_below", "lead_in", "close:lead_cold"] }, { by: "this", parts: ["rods_7", "lead_out", "plume", "tip"] }, { by: "mean", parts: ["next_7", "plume_next", "tip_next", "lead_mixed"] },
    ...[1, 2, 3, 4, 5].flatMap((i) => [{ by: `this${i}`, parts: [`rods_${i + 1}`] }, { by: `next${i}`, parts: [`next_${i + 1}`] }]),
  ] },
  starts: [{ id: "slag", label: "Slag comes" }, { id: "follow", label: "Half the power" }, { id: "shut", label: "After the shutdown" }],
  speeds: [180, 30, 600],
  begin,
};
