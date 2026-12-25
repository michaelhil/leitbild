// The last feedwater heater loses its steam. What leaves it is soon colder than freezing lead, while the steam generators still get hot water out of the pipe between them.
// The laws are those of LFR-01's own calculation, written again: five pieces along the tubes with the steam that turns to water outside them, a valve that lets in as
// much steam as the water needs, and twenty pieces of pipe with their steel. The water that comes from the heaters before this one is not calculated: it follows that plant's results.
// It reads no clock, no file and no default: all it knows arrives as values. Inside: kg, s, kJ, kW, MPa, and degrees Celsius.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the heater
  feed: n("feed-flow", "kg/s", 1, 1e4), hot: n("water-out-temperature", "K", 280, 640), inFull: n("water-in-temperature", "K", 280, 640), header: n("steam-pressure", "MPa", 12, 17.5),
  area: n("area", "m2", 1, 1e4), passes: n("coefficient", "W/(m2.K)", 100, 1e4), valve: n("valve-flow", "kg/s", .1, 1e3), opens: n("valve-opens", "s", .1, 60), shuts: n("valve-shuts", "s", .1, 60),
  pipeWater: n("pipe-water", "kg", 10, 1e5), pipeSteel: n("pipe-steel", "kg", 10, 1e6), freezes: n("freezes-at", "K", 550, 700), notice: n("cold-notice", "K", 280, 640), urgent: n("cold-urgent", "K", 280, 640),
  // what the calculation takes beside it
  half: n("half-feed", "%", 5, 100, own), off: n("feed-without-turbine", "%", 5, 100, own), inHalf: n("half-in", "K", 280, 640, own), inOff: n("off-in", "K", 280, 640, own), at: n("in-changes-at", "s", 0, 1e4, LIST), upFull: n("in-changes-full", "K", -300, 100, LIST), upHalf: n("in-changes-half", "K", -300, 100, LIST), upOff: n("in-changes-off", "K", -300, 100, LIST), follows: n("in-follows", "s", 1, 1e4, own), changes: n("load-changes", "s", 1, 3600, own),
  steamHeat: n("live-steam-heat", "kJ/kg", 2500, 4000, own), densityAt: n("live-steam-at", "MPa", 1, 25, LIST), density: n("live-steam-density", "kg/m3", 1, 200, LIST), drop: n("valve-drop", "MPa", .01, 10, own), dense: n("valve-density", "kg/m3", 1, 200, own),
  cells: n("tube-pieces-hold", "MJ/K", .1, 100, own), shell: n("shell-holds", "MJ/K", .1, 1e3, own), waterTakes: n("water-takes", "kJ/kg", 100, 1e3, own), steelTakes: n("steel-takes", "kJ/kg", 10, 200, own), always: n("film-always", "1", 0, 1, own), power: n("film-power", "1", .1, 1.5, own),
  t: n("feedwater-temperature", "K", 280, 700, LIST), h: n("feedwater-heat", "kJ/kg", 0, 3e3, LIST), boilP: n("boiling-pressure", "MPa", .001, 25, LIST), boilT: n("boiling-temperature", "K", 270, 700, LIST), boilH: n("boiling-water-heat", "kJ/kg", 0, 3e3, LIST),
  // what only the picture needs
  lift: n("stem-lift", "mm", 1, 500, own),
} satisfies Record<string, Need>;
type Lists = "at" | "upFull" | "upHalf" | "upOff" | "densityAt" | "density" | "t" | "h" | "boilP" | "boilT" | "boilH";
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

const STEP = .1, ZERO = 273.15, CELLS = 5, PIECES = 20, SHOWN = 10, STRAIGHT = .01, SAVED = 1750, FAR = 3, TRIM = 5;
/** Seconds of quiet running before a start's trouble begins: at the first speed three seconds of the visitor's time. */
export const BEFORE = 6;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ "feedwater-temperature": v.t, "feedwater-heat": v.h }), ...uneven({ "live-steam-at": v.densityAt, "live-steam-density": v.density }), ...uneven({ "boiling-pressure": v.boilP, "boiling-temperature": v.boilT, "boiling-water-heat": v.boilH }));
    for (const [name, up] of [["full", v.upFull], ["half", v.upHalf], ["off", v.upOff]] as const) if (up.length !== v.at.length || v.at.some((t, i) => i && t <= v.at[i - 1]!)) wrong.push(`in-changes-${name}: a value is needed for each time, and the times in their order`);
    if (v.hot >= line(v.header, v.boilP, v.boilT)) wrong.push("water-out-temperature: the water cannot get hotter than the steam at which it turns to water");
    if (v.inFull >= v.hot) wrong.push("water-in-temperature: there would be nothing to heat"); if (v.urgent >= v.notice) wrong.push("cold-urgent: it has to lie below cold-notice");
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** What the values come to, once for a run. Temperatures in degrees Celsius. */
function made(v: V) {
  const C = (xs: readonly number[]) => xs.map((x) => x - ZERO), t = C(v.t), boilT = C(v.boilT);
  return {
    heat: (x: number) => line(x, t, v.h), takes: (x: number) => (line(x + 1, t, v.h) - line(x - 1, t, v.h)) / 2, boils: (mpa: number) => line(mpa, v.boilP, boilT), presses: (x: number) => line(x, boilT, v.boilP), drains: (x: number) => line(x, boilT, v.boilH),
    cell: v.cells * 1000 / CELLS, shell: v.shell * 1000, piece: (v.pipeWater * v.waterTakes + v.pipeSteel * v.steelTakes) / 100 / PIECES, factor: v.valve / Math.sqrt(v.dense * v.drop),
    hot: v.hot - ZERO, freezes: v.freezes - ZERO, notice: v.notice - ZERO, urgent: v.urgent - ZERO,
  };
}
type Made = ReturnType<typeof made>;
interface Heater { cells: number[]; shell: number; pipe: number[]; valve: number; trim: number; steam: number; heat: number }

/** Steam through the valve, kg/s. None comes back out of the heater. Below a very small drop a straight line takes the place of the root, or the flow would swing. */
function steamThrough(v: V, m: Made, position: number, header: number, shell: number): number {
  const drop = header - m.presses(shell), dense = line(header, v.densityAt, v.density); return drop <= 0 ? 0 : m.factor * position * (drop > STRAIGHT ? Math.sqrt(drop * dense) : drop * Math.sqrt(dense / STRAIGHT));
}
/** One step: water along the tubes, the steam round them, and the water along the pipe. */
function heater(v: V, m: Made, u: Heater, flow: number, inC: number, header: number) {
  const each = v.area * v.passes / 1000 * (v.always + (1 - v.always) * (flow / v.feed) ** v.power) / CELLS, drains = m.drains(u.shell); let arriving = m.heat(inC), heat = 0;
  for (let i = 0; i < CELLS; i++) {
    // the water leaves a piece as warm as if it had been warmed all along it: so its end lies nearer to the steam than its middle
    const t = u.cells[i]!, leaves = m.heat(t), lengths = Math.min(FAR, each / Math.max(1e-9, flow * m.takes(t))), kw = each * (Math.exp(lengths) - 1) / lengths * (u.shell - t);
    u.cells[i] = t + STEP * (flow * (arriving - leaves) + kw) / m.cell; arriving = leaves; heat += kw;
  }
  for (let i = 0; i < PIECES; i++) { const t = u.pipe[i]!, leaves = m.heat(t); u.pipe[i] = t + STEP * flow * (arriving - leaves) / m.piece; arriving = leaves; }
  // never more than the steam generators make of this feedwater
  u.steam = Math.min(flow, steamThrough(v, m, u.valve, header, u.shell)); u.shell += STEP * (u.steam * (v.steamHeat - drains) - heat) / m.shell; u.heat = heat;
}
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x)), toward = (x: number, to: number, by: number) => x < to ? Math.min(to, x + by) : Math.max(to, x - by);
/** The valve's own control: the steam that this water needs, and a slow correction by the temperature that it reaches. */
function control(v: V, m: Made, u: Heater, flow: number, inC: number, header: number) {
  const short = m.hot - u.cells.at(-1)!, needed = flow * Math.max(0, m.heat(m.hot) - m.heat(inC)) / SAVED, open = Math.max(.1, steamThrough(v, m, 1, header, u.shell)), asked = (needed + u.trim + short / 2) / open;
  if (!(asked > 1 && short > 0 || asked < 0 && short < 0)) u.trim = clamp(u.trim + short / 2 * STEP / 30, -TRIM, TRIM);
  u.valve = toward(u.valve, clamp(asked, 0, 1), STEP / v.opens);
}

type Load = "full" | "half" | "off";
const LOADS: readonly Load[] = ["full", "half", "off"], isLoad = (x: string | undefined): x is Load => LOADS.some((l) => l === x);

function begin(values: Values, start: string): Run {
  const v = given(values), m = made(v), share: Record<Load, number> = { full: 1, half: v.half / 100, off: v.off / 100 }, ups: Record<Load, readonly number[]> = { full: v.upFull, half: v.upHalf, off: v.upOff }, comes: Record<Load, number> = { full: v.inFull - ZERO, half: v.inHalf - ZERO, off: v.inOff - ZERO }, header = v.header;
  let set: Settings = { load: isLoad(start) ? start : "full", valve: "works" }, steps = 0, due = 0, waits = start === "well" ? Infinity : BEFORE, lostAt = -1;
  const goes: Settings = { valve: "lost" }, load = (): Load => isLoad(set.load) ? set.load : "full", C = (x: number) => Math.round(x);
  let flow = v.feed * share[load()], base = comes[load()], more = 0, inC = base;
  const u: Heater = { cells: Array.from({ length: CELLS }, (_, i) => m.hot - 6 * (CELLS - 1 - i)), shell: m.boils(v.header) - 6, pipe: Array.from({ length: PIECES }, () => m.hot), valve: .7, trim: 0, steam: 0, heat: 0 };
  const calculate = () => {
    if (set.valve === "works") control(v, m, u, flow, inC, header); else if (set.valve === "lost") u.valve = Math.max(0, u.valve - STEP / v.shuts);
    heater(v, m, u, flow, inC, header);
    // the heaters before this one: their own temperature, and what they gain or lose because this one takes no steam. That is read from the plant and not calculated
    base += (comes[load()] - base) * STEP / v.follows; more = set.valve === "lost" && lostAt >= 0 ? line(Math.min(time() - lostAt, v.at.at(-1)!), v.at, ups[load()]) : more * (1 - STEP / v.follows); inC = base + more;
  };
  const time = () => Math.round(steps * STEP * 10) / 10;
  for (let i = 0; i < 9000; i++) calculate();
  const { notes, happened, tell } = telling(time), leaves = () => u.cells.at(-1)!, arrives = () => u.pipe.at(-1)!, stands = () => Math.sqrt(u.valve);   // its opening grows with the square of its way, as in the plant
  happened(`All is well. The water leaves the heater with ${C(leaves())} °C and reaches the steam generators with the same.`);

  function change(next: Settings) {
    const was = set; set = next;
    if (was.valve !== set.valve) {
      if (set.valve === "lost") { lostAt = time(); happened("A wrong signal shuts the steam valve, and it stays shut. No steam comes any more, and the feedwater goes on running.", 2); }
      else { lostAt = -1; happened("The steam valve works again and opens. Now the hot water has to travel through the pipe too."); }
    }
    if (was.load !== set.load) happened(set.load === "off" ? `The turbine is switched off. It gives the heaters before this one no steam any more: their water soon comes with ${C(comes.off)} °C.` : `The feedwater goes to ${Math.round(100 * share[load()])} % of full flow.`, set.load === "off" ? 1 : undefined);
  }
  function tick() {
    if (time() >= waits) { waits = Infinity; change({ ...set, ...goes }); }
    flow = toward(flow, v.feed * share[load()], v.feed * STEP / v.changes); calculate();
    const out = leaves(), there = arrives(), lost = set.valve === "lost";
    tell("notice", out < m.notice, () => `Alarm: the water that leaves the heater is below ${C(m.notice)} °C.`, 1);
    tell("freezing", out < m.freezes && there >= m.freezes, () => `The water behind the heater is now colder than freezing lead. At the steam generators it still has ${C(there)} °C: the pipe between is full of hot water. Only the alarm at the heater tells of it.`, 2);
    tell("arrived", there < m.urgent, () => `Alarm: the cold water is at the steam generators${lost && lostAt >= 0 ? `, ${Math.round(time() - lostAt)} seconds after the steam was lost` : ""}. Lead is not frozen yet: the tubes are warmer than the water in them.`, 2);
    tell("harmless", there < m.urgent - 20 && load() === "full", () => `At full power the heaters before this one still bring ${C(inC)} °C, and the lead is hot and fast. By the plant's own calculation no lead freezes. The crew has time to act.`, 1);
    tell("half", there < m.urgent - 45 && load() === "half", () => "At half power the water gets colder than at full power. By the plant's own calculation the tubes stay just warmer than freezing lead.", 1);
    tell("ice", there < m.urgent - 87 && load() === "off", () => "Now lead begins to freeze on the tubes of the steam generators. The page of the steam generator shows how that goes on.", 2);
    steps++;
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(wish) { waits = Infinity; change({ ...set, ...wish } as Settings); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(u.shell + leaves() + arrives() + u.steam)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const pairs = PIECES / SHOWN;
      // the steam, the valve and the shell have no curve: the tests hold them against the plant
      return {
        out: leaves() + ZERO, there: arrives() + ZERO, comes: inC + ZERO, steam: u.steam, valve: 100 * stands(), shell: u.shell + ZERO, stem: v.lift * stands(),
        ...Object.fromEntries(u.cells.map((t, i) => [`tube${i + 1}`, t + ZERO])), ...Object.fromEntries(Array.from({ length: SHOWN }, (_, i) => [`pipe${i + 1}`, u.pipe.slice(i * pairs, (i + 1) * pairs).reduce((a, b) => a + b, 0) / pairs + ZERO])),
      };
    },
  };
}

const unseen = (id: string, label: string) => ({ id, label, unit: "K", from: 393.15, to: 633.15, digits: 0, unseen: true as const });
const tubes = Array.from({ length: CELLS }, (_, i) => i + 1), pipes = Array.from({ length: SHOWN }, (_, i) => i + 1);
export const simulation: Simulation = {
  label: "Hot water in the pipe",
  about: "In a moment the heater loses its steam. Its water is soon colder than freezing lead, and it runs to steam generators that stand in lead. Red is hotter than freezing lead, blue is colder. Watch the blue run through the tubes and along the pipe. How long do the steam generators notice nothing?",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "How long the pipe hides the loss hangs on its length. We guessed 60 m and eight branches of 10 m. A pipe half as long would leave some 10 seconds less.",
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same. We found no measured record of a heater that loses live steam.",
    "How warm the water comes from the heaters before this one is not calculated here. It follows that plant's results: 287 °C at full power, 240 at half power, 177 without the turbine. Once this heater has lost its steam it changes, for five minutes; then we let it stay. In the plant it goes on falling slowly.",
    "What the lead does is not calculated here. When we say that lead freezes or does not, that is the plant's own result.",
    "The pressure of the steam line stays the same here. In the plant it moves when this heater takes more steam or none, and falls far when the steam is given back at once. Here the heater then takes at most as much steam as the generators make.",
    "The feedwater goes on running all the time. In the plant the crew would cut it back.",
    "All 504 tubes count as one mean tube in five pieces, and the pipe as twenty. So the edge between hot and cold is drawn softer than it is.",
    "The pipe is drawn about six times too short, and its eight branches are not drawn.",
  ],
  needs,
  settings: [choice("valve", "Steam valve", ["works", "Works"], ["lost", "Shut"]), choice("load", "Power", ["full", "Full"], ["half", "Half"], ["off", "Half and turbine off"])],
  readings: [
    { id: "out", label: "Water behind the heater", unit: "K", from: 393.15, to: 633.15, digits: 0, marks: [{ need: "notice", label: "alarm", low: true }, { need: "freezes", label: "freezing point of lead", low: true }] },
    { id: "there", label: "Water at the steam generators", unit: "K", from: 393.15, to: 633.15, digits: 0, marks: [{ need: "freezes", label: "freezing point of lead", low: true }] },
    { id: "stem", label: "Stem of the steam valve", unit: "mm", from: 0, to: 45, digits: 0, joint: "J_steam_valve", unseen: true }, unseen("comes", "Water that comes in"),
    ...tubes.map((i) => unseen(`tube${i}`, `Water in the tubes, piece ${i}`)), ...pipes.map((i) => unseen(`pipe${i}`, `Water in the pipe, piece ${i}`)),
  ],
  warmth: { what: "Feedwater", unit: "K", from: 587.45, to: 613.15, of: [{ by: "comes", parts: ["water_in:water_in"] }, ...tubes.map((i) => ({ by: `tube${i}`, parts: [`tube-bundle:tube_${i}`] })), { by: "out", parts: ["water_out:water_out"] }, ...pipes.map((i) => ({ by: `pipe${i}`, parts: [`pipe:pipe_${i}`] }))] },
  starts: [{ id: "full", label: "Steam lost" }, { id: "half", label: "At half power" }, { id: "off", label: "Turbine off too" }, { id: "well", label: "All well" }],
  speeds: [2, 1, 10],
  begin,
};
