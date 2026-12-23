// The feedwater control valve and the level it holds: the control system gives a demand, the positioner lets air under the diaphragm or out, the air lifts the stem
// against its spring, the water through the valve holds the level against the steam that leaves. The diaphragm can tear, and the stem can stick.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside; openings and levels as shares of one.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // what the valve holds
  rated: n("rated-flow", "kg/s", 50, 2000), service: n("opening-at-power", "1", .1, 1), set: n("level", "1", .1, .9), low: n("level-trip", "1", .01, .8), high: n("level-high", "1", .2, .99), lowAt: n("level-trip", "%", 1, 80), highAt: n("level-high", "%", 20, 99),
  gain: n("control-gain", "1", .1, 20), band: n("control-deadband", "1", 0, .1), lag: n("control-lag", "s", .1, 120), least: n("control-least", "1", 0, .5),
  // its drive
  travel: n("travel", "m", .02, .5), shut: n("air-shut", "Pa(g)", 1e4, 5e5), open: n("air-open", "Pa(g)", 2e4, 6e5), supply: n("air-supply", "Pa(g)", 5e4, 1e6), moves: n("travel-time", "s", 1, 120), closes: n("close-time", "s", .5, 60),
  // the steam generator, the tear and the sticking
  water: n("water-per-percent", "kg", 20, 5000, own), after: n("steam-after", "kg/s", 0, 200, own), auxiliary: n("auxiliary-flow", "kg/s", 0, 200, own),
  quiet: n("tear-after", "s", 0, 600, own), tears: n("tear-rate", "1/s", .001, 10, own), torn: n("tear-most", "1", 1, 100, own), stick: n("stick", "1", .001, .5, own), jump: n("jump", "1", .001, .5, own), stuck: n("stuck-at", "1", 0, 1, own),
  // what only the picture needs
  scale: n("scale-length", "m", .1, 5, own), arrow: n("arrow-distance", "m", .01, .5, own), arrows: n("arrow-speed", "m/s", .01, 2, own), wall: n("arrow-wall", "m", 0, .5, own), airOut: n("air-out", "m", 0, .5, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: number };

/** Seconds a step takes; how sharply the positioner acts: fully open or shut when stem and demand are a twentieth of the travel apart. */
const STEP = .02, SHARP = 20;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** The opening at which the spring holds this air pressure, Pa above the room. */
export const held = (v: V, p: number) => clamp((p - v.shut) / (v.open - v.shut), 0, 1);
/** The air under the diaphragm after a short time: `want` is the demand, `hole` the tear as a share of the positioner's largest opening, `letOff` when the protection empties it.
 *  The positioner's openings are those that give the stated time from shut to open and back. */
export function aired(v: V, p: number, want: number, hole: number, letOff: boolean, dt: number): number {
  const fill = Math.log((v.supply - v.shut) / (v.supply - v.open)) / v.moves, empty = Math.log(v.open / v.shut) / v.moves;
  if (letOff) return Math.max(0, p - p * empty * v.moves / v.closes * dt);
  const act = clamp(SHARP * (want - (p - v.shut) / (v.open - v.shut)), -1, 1);
  return clamp(p + ((act > 0 ? act * fill * (v.supply - p) : act * empty * p) - hole * fill * p) * dt, 0, v.supply);
}
/** What the control system asks for at this level. */
export const asked = (v: V, level: number) => { const off = level - v.set, counts = Math.abs(off) <= v.band ? 0 : off - Math.sign(off) * v.band; return clamp(v.service - v.gain * counts, v.least, 1); };

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (!(v.low < v.set && v.set < v.high)) wrong.push("the levels have to rise in this order: reactor shut down, level it holds, feedwater shut off");
    if (!(v.shut < v.open && v.open < v.supply)) wrong.push(`${needs.supply.fact}: the air has to be able to open the valve fully`);
    if (v.jump > v.stick) wrong.push(`${needs.jump.fact}: the stem would jump further than the air pulls it`);
    if (v.least >= v.service) wrong.push(`${needs.least.fact}: the control could not close the valve`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const percent = (x: number) => `${Math.round(x * 100)} %`;

function begin(values: Values, start: string): Run {
  const v = given(values);
  let set: Settings = { demand: "auto", valve: start === "leaks" || start === "sticks" ? start : "works" }, steps = 0, due = 0, level = v.set, want = v.service, stem = start === "sticks" ? v.stuck : v.service, p = v.shut + (v.open - v.shut) * stem;
  let hole = 0, tornAt = v.quiet, moving = false, jumps = 0, off = false, arrow = 0;
  const now = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(now), flow = () => v.rated * stem / v.service;
  happened(`Full power. ${Math.round(v.rated)} kg of water a second go in, and as much steam leaves.${start === "sticks" ? " The packing grips the stem, which stands a little too far open." : start === "leaks" ? " The rubber diaphragm in the drive is about to tear." : ""}`);

  function tick() {
    const t = now(), goal = off ? 0 : set.demand === "auto" ? asked(v, level) : Number(set.demand) / 100;
    want += (goal - want) * STEP / v.lag;
    if (set.valve === "leaks" && t >= tornAt) { if (hole === 0) happened("The diaphragm begins to tear. Air escapes at the top of the drive.", 1); hole = Math.min(v.torn, hole + v.tears * STEP); }
    p = aired(v, p, want, hole, off, STEP);
    const pulled = held(v, p), most = STEP / v.closes;
    if (set.valve === "sticks") {
      const apart = pulled - stem;
      if (!moving && Math.abs(apart) >= v.stick) { moving = true; if (++jumps <= 3) happened(`The stem lets go and jumps. It moves only when the air has pulled ${percent(v.stick)} too far.`); }
      if (moving) { const rest = Math.abs(apart) - (v.stick - v.jump); if (rest <= most) moving = false; stem = clamp(stem + Math.sign(apart) * Math.min(Math.max(0, rest), most), 0, 1); }
    } else { moving = false; stem += clamp(pulled - stem, -most, most); }
    level = clamp(level + (flow() + (off ? v.auxiliary - v.after : -v.rated)) / v.water / 100 * STEP, 0, 1);
    arrow = stem > 0 ? (arrow + v.arrows * flow() / v.rated * STEP) % v.arrow : 0;
    tell("apart", !off && want > v.service + .04 && want - stem > .3, () => `The demand has climbed to ${percent(want)}. The stem has sunk to ${percent(stem)}. The demand is an order, not the valve.`, 2);
    if (!off && level <= v.low) { off = true; happened(`Level at ${percent(v.low)}: the plant's protection shuts the reactor down. Auxiliary pumps bring water through another pipe, and this valve is shut.`, 2); }
    if (!off && level >= v.high) { off = true; happened(`Level at ${percent(v.high)}: too much water. The protection shuts this valve and stops the turbine, and the reactor is shut down.`, 2); }
    steps++;
  }
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: () => undefined,
    set(change) {
      const was = set, next = { ...set, ...change } as Settings; set = next;
      if (was.valve !== next.valve) { hole = 0; jumps = 0; tornAt = now(); if (next.valve !== "leaks") happened(next.valve === "works" ? "The valve does as it is told." : `The packing grips the stem at ${percent(stem)}.`); }
      if (was.demand !== next.demand) happened(off ? "The protection has shut the valve: the demand is not listened to." : next.demand === "auto" ? "The control system gives the demand." : `By hand: the demand goes to ${next.demand} %.`);
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(level + want + stem + p)) throw new Error("the simulation lost its numbers");
    },
    read() { return { level: level * 100, demand: want * 100, stem: stem * 100, flow: flow(), air: p / 1e6, lift: stem * v.travel * 1000, asked: want * v.scale * 1000, stands: level * v.scale * 1000, arrows: arrow * 1000, flows: stem > 0 ? v.wall * 1000 : 0, escapes: hole > 0 && p > v.shut / 20 ? v.airOut * 1000 : 0 }; },
  };
}

export const simulation: Simulation = {
  label: "The demand is not the valve",
  about: "At full power the diaphragm of the valve tears. Watch the three arrows on the board: the level falls, so the control system demands more and more; but the stem sinks, because its spring is stronger than the air that is left. Set the demand to 100 % by hand: does it help? Then see a stem that sticks, ten times faster: the level swings, though the control system does nothing wrong.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The steam generator is one number: so much water missing, so much less level. In truth its water swells and shrinks with its bubbles; the run of the steam generator in this library shows that.",
    "With no feedwater at all the level needs 25 s here from where it is held to where the reactor is shut down. A published study of a four-loop plant has 27.",
    "The tear grows within seconds here. In the plant where it happened the torn valve stayed partly open for ten minutes, and then shut at once.",
    "How hard the stem sticks is our own choice, made after we had tried several and with the swing of a real plant in view: 2.5 % up and down there, 2.8 here. A stem that sticks by 2 % of its travel would give 1.1, by 15 % 4.8; a small one can also die away, depending on how it begins. So the likeness proves nothing; it only shows that a sticking of this size is enough.",
    "The positioner of a real valve sees that the stem stands still, and pushes harder. Here it only sees the air, so the stem stands still for longer.",
    "The control system looks only at the level. Real ones compare the water with the steam too, and act before the level has moved.",
    "The feedwater pumps hold the pressure in front of the valve here, however far it is open. The crew of a real plant would speed them up, or lower the power.",
  ],
  needs,
  settings: [
    choice("demand", "Demand", ["auto", "Automatic"], ["100", "100 %"], ["50", "50 %"]),
    choice("valve", "Valve", ["works", "Works"], ["leaks", "Loses air"], ["sticks", "Sticks"]),
  ],
  readings: [
    { id: "level", label: "Water level", unit: "%", from: 0, to: 100, digits: 0, marks: [{ need: "highAt", label: "water off" }, { need: "lowAt", label: "stop", low: true }] },
    { id: "demand", label: "Demand on the screen", unit: "%", from: 0, to: 100, digits: 0, part: "positioner" },
    { id: "stem", label: "Stem, really open", unit: "%", from: 0, to: 100, digits: 0, part: "stem-connector" },
    { id: "flow", label: "Water through the valve", unit: "kg/s", from: 0, to: 700, digits: 0, part: "valve-body" },
    { id: "air", label: "Air under the diaphragm, gauge", unit: "MPa(g)", from: 0, to: .4, digits: 2, part: "diaphragm" },
    { id: "lift", label: "Stem", unit: "mm", from: 0, to: 100, digits: 0, joint: "J_stem", unseen: true },
    { id: "asked", label: "Arrow of the demand", unit: "mm", from: 0, to: 760, digits: 0, joint: "J_demand", unseen: true },
    { id: "stands", label: "Arrow of the level", unit: "mm", from: 0, to: 760, digits: 0, joint: "J_level", unseen: true },
    { id: "arrows", label: "Arrows of water", unit: "mm", from: 0, to: 100, digits: 0, joint: "J_water", unseen: true },
    { id: "flows", label: "Arrows of water, out of the wall", unit: "mm", from: 0, to: 168, digits: 0, joint: "J_water_in", unseen: true },
    { id: "escapes", label: "Air out of the vent", unit: "mm", from: 0, to: 90, digits: 0, joint: "J_air", unseen: true },
  ],
  starts: [{ id: "leaks", label: "Diaphragm tears" }, { id: "sticks", label: "Stem sticks" }, { id: "steady", label: "Valve works as it should" }],
  speeds: [1, 10, 60],
  begin,
};
