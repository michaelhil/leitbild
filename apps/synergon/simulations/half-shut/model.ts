// A main steam isolation valve on the day the steam pipe breaks: gas above a piston pushes the gate down against the friction of its seats, and the friction
// grows with the pressure that the gate holds back. What gets past the gate empties the steam generator and cools the reactor. The lamps know the two ends of
// the way only. It reads no clock, no file and no default: all it knows arrives as values. SI units inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the gate and what holds it back
  bore: n("bore", "m", .1, 1.5), seat: n("seat-diameter", "m", .1, 1.6), stroke: n("stroke", "m", .1, 2), sliding: n("friction-sliding", "1", .05, 1), standing: n("friction-standing", "1", .05, 1), stem: n("stem-diameter", "m", .02, .4), packing: n("packing-friction", "N", 0, 1e6),
  // the gas and the oil
  piston: n("piston-diameter", "m", .1, 1.5), gas: n("gas-pressure", "Pa", 2e6, 5e7), roomy: n("gas-room", "m3", .01, 5), oilHole: n("dump-bore", "m", .005, .1), oil: n("oil-density", "kg/m3", 700, 1200), brake: n("slow-end", "m", 0, .3), delay: n("dump-delay", "s", 0, 2),
  test: n("test-stroke", "m", .01, .5), ends: n("switch-distance", "m", .001, .3), limit: n("closing-limit", "s", 1, 60),
  // steam and water, and the steam generator
  ps: n("boiling-pressure", "Pa", 1e4, 2.2e7, LIST), ts: n("boiling-temperature", "K", 300, 650, LIST), hw: n("boiling-water-heat", "J/kg", 1e5, 2e6, LIST), hs: n("steam-heat", "J/kg", 2e6, 3e6, LIST), rs: n("steam-density", "kg/m3", .05, 330, LIST), wh: n("water-heat", "J/kg", 0, 2.1e6, LIST), rw: n("water-density", "kg/m3", 400, 1100, LIST),
  start: n("no-load-pressure", "Pa", 1e6, 1e7), room: n("room", "m3", 10, 1000, own), water: n("water", "kg", 1e3, 3e5, own), throat: n("throat", "m2", .001, 2, own), wet: n("carried-over", "1", 0, .95, own), wetAbove: n("wet-above", "kg", 0, 3e5, own), bare: n("bare-below", "kg", 100, 3e5, own),
  // the reactor's water
  heat: n("coolant-heat", "J/K", 1e6, 1e8, own), across: n("heat-transfer", "W/(m2.K)", 100, 3e4, own), tubes: n("tube-surface", "m2", 100, 2e4, own), capacity: n("reactor-capacity", "J/K", 1e8, 1e10, own), hot: n("reactor-start", "K", 400, 620, own), hour: n("hour-limit", "K", 300, 620, own),
  // the story
  testAt: n("test-at", "s", 0, 100, own), breakAt: n("break-at", "s", 1, 600, own), protection: n("protection-time", "s", 0, 30, own), left: n("gas-left", "1", .05, 1, own), refill: n("refill-time", "s", .1, 7200, own), raise: n("raise-time", "s", 10, 3600, own), testTime: n("test-time", "s", .5, 60, own),
  exponent: n("gas-exponent", "1", 1, 1.7, own), share: n("gate-flow-share", "1", .3, 1, own), weight: n("weight", "N", 0, 1e5, own), outside: n("broken-end", "Pa", 5e4, 5e5, own),
  // what only the picture needs
  bead: n("bead-distance", "m", .01, 2, own), beads: n("bead-speed", "m/s", .01, 5, own), light: n("lamp-out", "m", 0, .2, own), turn: n("gauge-turn", "deg", 10, 350, own), end: n("gauge-end", "Pa", 1e6, 1e8, own),
} satisfies Record<string, Need>;
type Lists = "ps" | "ts" | "hw" | "hs" | "rs" | "wh" | "rw";
/** The same values, each number a number and each list a list. */
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes; and the speed below which the gate counts as stuck, m/s: a sound one is never as slow. */
const STEP = .02, CRAWL = .02, area = (d: number) => Math.PI / 4 * d * d;
/** The most steam that gets through a square metre at this pressure in front, kg/s for each Pa: Napier's law. */
export const MOST = 1.4588e-3;
/** The open part of the bore below a round gate, a little wider than the bore, that stands `up` above its seat. */
export const uncovered = (v: V, up: number) => { const r = v.bore / 2, R = v.seat / 2, d = up + R - r <= 0 ? 0 : up; if (d <= R - r) return 0; if (d >= R + r) return Math.PI * r * r; return Math.PI * r * r - (r * r * Math.acos((d * d + r * r - R * R) / (2 * d * r)) + R * R * Math.acos((d * d + R * R - r * r) / (2 * d * R)) - .5 * Math.sqrt((r + R - d) * (d + r - R) * (d - r + R) * (d + r + R))); };

/** The steam generator: all that is in it, kg and J, and its pressure, Pa. */
export interface Boiler { mass: number; energy: number; p: number }
const boiling = (v: V, p: number) => { const hw = line(p, v.ps, v.hw), rs = line(p, v.ps, v.rs), rw = line(hw, v.wh, v.rw); return { t: line(p, v.ps, v.ts), hw, hs: line(p, v.ps, v.hs), rs, rw }; };
const liquid = (v: V, b: Pick<Boiler, "mass">, z: { rs: number; rw: number }) => Math.max(0, (b.mass - v.room * z.rs) / (1 - z.rs / z.rw));
export function filled(v: V): Boiler { const z = boiling(v, v.start), steam = (v.room - v.water / z.rw) * z.rs; return { mass: v.water + steam, energy: v.water * z.hw + steam * z.hs - v.start * v.room, p: v.start }; }
/** The generator and the reactor's water, `hot` K, after a short time in which `dry` kg/s of steam alone would get out. */
export function boiled(v: V, b: Boiler, hot: number, dry: number, dt: number): { b: Boiler; hot: number; out: number } {
  const z = boiling(v, b.p), water = liquid(v, b, z), wet = water > v.wetAbove ? v.wet : 0, out = dry / Math.sqrt(1 - wet), c = v.heat;      // water in the steam makes it heavier: more kilograms, not more litres
  const heat = c * (hot - z.t) * (1 - Math.exp(-v.across * v.tubes * Math.min(1, water / v.bare) / c)), mass = Math.max(1, b.mass - out * dt), energy = b.energy + (heat - out * ((1 - wet) * z.hs + wet * z.hw)) * dt;
  let lo = v.ps[0]!, hi = 1.2 * v.start;      // the pressure at which this mass holds this energy
  for (let i = 0; i < 26; i++) { const p = (lo + hi) / 2, y = boiling(v, p), w = liquid(v, { mass }, y), s = (v.room - w / y.rw) * y.rs; if ((w * y.hw + s * y.hs) / (w + s) * mass - p * v.room < energy) lo = p; else hi = p; }
  return { b: { mass, energy, p: (lo + hi) / 2 }, hot: hot - heat / v.capacity * dt, out };
}
/** Steam that gets out of the open pipe, kg/s, and the pressure before and behind the gate. The generator's own throat and the gap under the gate stand one behind the other. */
export function past(v: V, p: number, up: number) {
  const gap = v.share * uncovered(v, up), live = Math.min(1, Math.max(0, (p - v.outside) / v.outside)), steam = MOST * p * live * Math.min(v.throat, gap);
  return { steam, front: gap > 1e-6 ? Math.min(p, steam / MOST / gap) : p, behind: Math.max(v.outside, steam / MOST / area(v.bore)) };
}
/** What holds the gate back on its way down, N: the pressure on its seats, the steam that pushes the stem out, the packing. */
export function holds(v: V, up: number, front: number, behind: number, moves: boolean) {
  const covered = area(v.seat) * (1 - uncovered(v, up) / area(v.bore)); return (moves ? v.sliding : v.standing) * Math.max(0, front - behind) * covered + front * area(v.stem) + v.packing;
}
/** The gas above the piston, Pa, when `charge` of the full filling is there. */
export const gasAt = (v: V, charge: number, up: number) => v.gas * charge * (v.roomy / (v.roomy + area(v.piston) * (v.stroke - up))) ** v.exponent;
/** How fast the gate goes down, m/s, when so much push is left over and `holes` dump valves let the oil out. */
export const speed = (v: V, over: number, holes: number, up: number) => { const under = area(v.piston) - area(v.stem); return over <= 0 ? 0 : (up < v.brake ? .4 : 1) * .7 * holes * area(v.oilHole) * Math.sqrt(2 * over / under / v.oil) / under; };

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ [needs.ps.fact]: v.ps, [needs.ts.fact]: v.ts, [needs.hw.fact]: v.hw, [needs.hs.fact]: v.hs, [needs.rs.fact]: v.rs }), ...uneven({ [needs.wh.fact]: v.wh, [needs.rw.fact]: v.rw }));
    if (v.seat <= v.bore) wrong.push(`${needs.seat.fact}: a gate no wider than the bore would fall through it`);
    if (v.stroke < (v.bore + v.seat) / 2) wrong.push(`${needs.stroke.fact}: the gate would stay in the way`);
    if (v.standing < v.sliding) wrong.push(`${needs.standing.fact}: less than when it slides`);
    if (v.stem >= v.piston) wrong.push(`${needs.stem.fact}: no room for oil under the piston`);
    if (v.test + v.ends >= v.stroke) wrong.push(`${needs.test.fact}: no longer a small part of the way`);
    if (v.hot <= line(v.start, v.ps, v.ts) - 5) wrong.push(`${needs.hot.fact}: colder than the steam it makes`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const celsius = (t: number) => Math.round(t - 273.15), mpa = (p: number) => (p / 1e6).toFixed(1);

function begin(values: Values, start: string): Run {
  const v = given(values);
  let set: Settings = { order: "auto", gas: start === "leaked" ? "leaked" : "full" }, steps = 0, due = 0, boiler = filled(v), hot = v.hot, up = v.stroke, charge = set.gas === "full" ? 1 : v.left, steam = 0, bead = 0, moves = false, pace = 0, need = 0, push = 0;
  // the test: 0 not begun, 1 down, 2 up again. The order: when it came (or never), and whether its end was told
  let test = 0, ordered: number | undefined, told = false, stuck = false;
  const now = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(now);
  happened("The reactor has just been shut down. All is hot, and no steam is used. The gate is held up by oil.");
  const lamps = () => ({ open: up > v.ends, shut: up < v.stroke - v.ends });

  function gate(t: number, broken: boolean) {
    const at = past(v, boiler.p, up), front = broken ? at.front : boiler.p, behind = broken ? at.behind : boiler.p;
    need = holds(v, up, front, behind, moves); push = gasAt(v, charge, up) * area(v.piston) + v.weight; const was = up, over = push - need;
    if (ordered !== undefined) {
      if (t - ordered >= v.delay && up > 0) { pace = speed(v, over, 2, up); up = Math.max(0, up - pace * STEP); moves = up < was; if (pace < CRAWL) stuck = true; else if (pace > 5 * CRAWL) stuck = false; }
      if (up === 0) { moves = false; if (!told) { told = true; happened(t - ordered < v.limit ? `Shut, ${(t + STEP - ordered).toFixed(1)} s after the order.${broken ? " No more steam gets out, and the reactor stops cooling." : ""}` : `Now the gate shuts by itself, ${Math.round(t - ordered)} s after the order: the pressure on it has become small enough. The reactor's water is at ${celsius(hot)} °C.`); } }
      return;
    }
    if (test === 1) { up = Math.max(v.stroke - v.test, up - v.test / v.testTime * STEP); if (up <= v.stroke - v.test) { test = 2; happened("A tenth of the way down: both lamps are lit. The pump raises the gate again."); } }
    else if (up < v.stroke) { up = Math.min(v.stroke, up + v.stroke / v.raise * STEP); if (up === v.stroke && test === 2) { test = 3; happened("Test passed: the gate moves."); } }
    moves = up !== was;
  }
  function tick() {
    const t = now(), broken = t >= v.breakAt, full = set.gas === "full" ? 1 : v.left;
    charge = charge < full ? Math.min(full, charge + (1 - v.left) / v.refill * STEP) : full;
    if (test === 0 && set.order === "auto" && t >= v.testAt) { test = 1; happened("The usual test: the gate goes down a tenth of its way, no further. All the way would stop a running plant."); }
    if (t >= v.breakAt && t - STEP < v.breakAt - 1e-9) happened("The steam pipe breaks, behind the valve. Steam rushes out and carries the reactor's heat away.", 2);
    if (ordered === undefined && ((broken && t >= v.breakAt + v.protection) || set.order === "shut")) { ordered = t; happened(set.order === "shut" && !broken ? "Order from the control room: shut." : "The plant's protection gives the order: shut. Both dump valves open and let the oil out."); }
    gate(t, broken);
    const next = boiled(v, boiler, hot, broken ? past(v, boiler.p, up).steam : 0, STEP); boiler = next.b; hot = next.hot; steam = next.out;
    bead = (bead + v.beads * steam / (MOST * v.start * v.throat) * STEP) % v.bead;
    const down = Math.round((1 - up / v.stroke) * 100), through = Math.round(Math.min(1, v.share * uncovered(v, up) / v.throat) * 100);
    tell("stuck", ordered !== undefined && stuck && up > 0, () => `The gate is stuck, ${down} % of the way down. The steam presses it against its seat, and the gas is too weak to push it on. Both lamps are lit, just as in the test: "neither open nor shut" is all they say.`, 2);
    tell("late", ordered !== undefined && up > 0 && t - ordered > 2 * v.limit, () => `The gate is ${down} % down, and ${through} % of the steam still gets out: the narrow outlet of the steam generator lets no more through anyway. The pressure gauge on the cylinder had shown it all the time: too little gas.`, 1);
    tell("half", hot < v.hot - (v.hot - v.hour) / 2, () => `The reactor's water has cooled by ${Math.round((v.hot - v.hour) / 2)} °C in ${Math.round((t - v.breakAt) / 60 * 2) / 2} minutes. Allowed are ${Math.round(v.hot - v.hour)} °C in a whole hour.`, 2);
    tell("shutlamp", ordered !== undefined && stuck && up > 0 && up <= v.ends, () => `Now the lamps say shut. The gate still stands ${Math.round(up * 1000)} mm open, and steam gets out.`, 1);
    steps++;
  }
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: (id, option) => id === "order" && option === "auto" && ordered !== undefined ? "already ordered" : undefined,
    set(change) {
      const was = set, next = { ...set, ...change } as { -readonly [K in keyof Settings]: Settings[K] }; if (ordered !== undefined && was.order === "shut") next.order = "shut"; set = next;
      if (was.gas !== next.gas) happened(next.gas === "full" ? `Gas is filled in again, up to the full charge.` : "The gas leaks away through a seal, slowly and without a sound. Only the pressure gauge on the cylinder shows it.");
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(up + boiler.p + hot + steam)) throw new Error("the simulation lost its numbers");
    },
    read() { const l = lamps(), g = gasAt(v, charge, up); return { gate: up * 1000, push: push / 1e6, need: need / 1e6, steam, pressure: boiler.p / 1e6, reactor: hot, pointer: v.turn * Math.min(1, g / v.end), open: l.open ? v.light * 1000 : 0, shut: l.shut ? v.light * 1000 : 0, beads: bead * 1000 }; },
  };
}

export const simulation: Simulation = {
  label: "A valve that passes its test and does not shut",
  about: "First the usual test: the gate goes down a tenth and up again. Then the steam pipe breaks behind the valve, and the valve is told to shut. Watch the gate, the steam and the two lamps drawn beside the stem: red for open, green for shut, both for in between. Did the test tell you what you need to know? The pressure gauge at the top would have. End it: fill the gas. Then see the same with a sound valve.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "Held against a published test, in which the steam pipe of a model steam generator broke: over the first 70 s the pressure here is 1 to 20 % lower than measured. After that this one dries out too slowly: at 80 and 90 s its pressure is a quarter to a third higher. Two of its numbers were set with the help of this test, so its first seconds prove little.",
    "In the test of 2012 it was not the gas that failed but the friction: rusty rings held the valves back. Too little gas does the same, and it can be seen.",
    "Weak gas gives an alarm in many plants. Here nobody has looked at the gauge.",
    "It is assumed that the valves of the other three steam generators have shut. Their hot water would give heat back to the reactor's water and slow the cooling; that is left out. So is the heat the shut-down reactor still makes, which would do the same, by some 5 °C in the first minute.",
    "Nobody feeds the steam generator here. In a real plant the emergency pumps would, until somebody stops them, and the cooling would last longer.",
    "The gate slides with one number for its friction, measured on other valves. A seat that is scratched under the load can hold much harder.",
    "Filling the gas takes 5 s here. In truth somebody has to bring bottles and work for an hour or more. The pump, too, raises the gate faster here than a real one.",
  ],
  needs,
  settings: [
    choice("order", "Valve", ["auto", "Automatic"], ["shut", "Shut"]),
    choice("gas", "Gas", ["full", "Full"], ["leaked", "Leaked"]),
  ],
  readings: [
    { id: "gate", label: "Gate above its seat", unit: "mm", from: 0, to: 800, digits: 0, part: "gate", joint: "J_gate" },
    { id: "steam", label: "Steam and water let out", unit: "kg/s", from: 0, to: 2700, digits: 0 },
    { id: "push", label: "Push of the gas", unit: "MN", from: 0, to: 5.5, digits: 2, part: "piston" },
    { id: "need", label: "Push needed", unit: "MN", from: 0, to: 5.5, digits: 2 },
    { id: "pressure", label: "Steam generator", unit: "MPa", from: 0, to: 8, digits: 2 },
    { id: "reactor", label: "Reactor water", unit: "K", from: 503.15, to: 573.15, digits: 0, marks: [{ need: "hour", label: "limit for one hour", low: true }] },
    { id: "pointer", label: "Pointer of the gas gauge", unit: "deg", from: 0, to: 270, digits: 0, joint: "J_gauge", unseen: true },
    { id: "open", label: "Lamp: open, forward", unit: "mm", from: 0, to: 50, digits: 0, joint: "J_lamp_open", unseen: true },
    { id: "shut", label: "Lamp: shut, forward", unit: "mm", from: 0, to: 50, digits: 0, joint: "J_lamp_shut", unseen: true },
    { id: "beads", label: "Beads of steam", unit: "mm", from: 0, to: 250, digits: 0, joint: "J_steam", unseen: true },
  ],
  starts: [{ id: "leaked", label: "Gas leaked away" }, { id: "sound", label: "Sound valve" }],
  begin,
};
