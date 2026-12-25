// The belt as one mass on its slope: the motor pushes, the stone pulls it back down, everything that turns or bends rubs. Stone lies on it from one place to
// another; both go along with the belt. A lock in the gear lets it turn one way only. It reads no clock, no file and no default: all it knows arrives as values.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  long: n("length", "m", 6, 60), slope: n("slope", "rad", 0, .35), pace: n("belt-speed", "m/s", .5, 4), stone: n("stone-on-a-metre", "kg/m", 1, 500), belt: n("belt-mass", "kg/m", 2, 60), over: n("carrying-rollers-mass", "kg/m", 1, 80), back: n("return-rollers-mass", "kg/m", .5, 60),
  rub: n("rolling-friction", "1", .01, .05), drum: n("drum-diameter", "m", .2, 1.5), motor: n("motor-power", "W", 1e3, 2e5),
  ends: n("end-resistance", "N", 0, 5000, own), skirts: n("end-resistance-stone", "N", 0, 5000, own), share: n("drive-efficiency", "1", .7, .99, own), slip: n("slip", "1", .005, .1, own), most: n("start-ratio", "1", 1.2, 4, own), spins: n("motor-inertia", "kg", 50, 5000, own),
  g: n("gravity", "m/s2", 9.7, 9.9, own), begins: n("stone-begins", "m", 0, 3, own), leaves: n("stone-ends", "m", 0, 3, own), step: n("stone-step", "m", .3, 5, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: number };

/** Seconds a step takes. */
const STEP = .005;
/** What holds the belt back while it moves, N, with `kg` of stone on it: rubbing along its length and at its ends, and the pull down the slope. */
export function against(v: Pick<V, "long" | "slope" | "belt" | "over" | "back" | "rub" | "g" | "ends" | "skirts">, kg: number, fed: boolean) {
  const rubs = v.rub * v.g * (v.long * (v.over + v.back) + (2 * v.belt * v.long + kg) * Math.cos(v.slope));
  return { rubs: rubs + v.ends + (fed ? v.skirts : 0), pulls: kg * v.g * Math.sin(v.slope) };
}
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.begins + v.leaves >= v.long) wrong.push(`${needs.long.fact}: shorter than its two ends`);
    const { rubs, pulls } = against(v, v.stone * v.long, true); if (rubs + pulls > v.motor * v.share / v.pace * v.most) wrong.push(`${needs.motor.fact}: too weak to start the belt full`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}
const metres = (x: number) => x.toFixed(1);

function begin(values: Values, start: string): Run {
  const v = given(values), reach = v.long - v.begins - v.leaves, rated = v.motor * v.share / v.pace, full = v.pace * (1 + v.slip);
  let set: Settings = { motor: "runs", feed: start === "full" ? "on" : "off", cord: "ready" }, steps = 0, due = 0;
  // the belt's speed, how far it has gone, and between which places it carries stone; `ran`: how far since the cord was pulled
  let speed = v.pace, gone = 0, from = start === "full" ? 0 : reach, to = reach, force = 0, off = 0, ran = 0, pulled = false, told = true;
  const time = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(time), kg = () => v.stone * Math.max(0, to - from);
  happened(start === "full" ? "The belt runs, full of stone from end to end." : "The belt runs empty. Nothing comes from the crusher.");

  function tick() {
    const fed = set.feed === "on" && speed > 0, { rubs, pulls } = against(v, kg(), fed);
    force = set.motor === "runs" ? Math.min(v.most * rated, Math.max(0, rated * (full - speed) / (full - v.pace))) : 0;
    const mass = v.long * (2 * v.belt + v.over + v.back) + v.spins + kg(), was = speed; speed = Math.max(0, speed + (force - pulls - rubs) / mass * STEP);
    const way = (was + speed) / 2 * STEP; gone += way; if (pulled) ran += way;
    if (to > from || set.feed === "on") {
      const had = to; to = Math.min(reach, to + way); off = v.stone * (had + way - to) / STEP;
      if (set.feed === "off") { from += way; if (from >= to) { from = to = reach; off = 0; happened("The last stone falls off. The belt runs empty."); } }
    } else off = 0;
    if (was > 0 && speed === 0) { off = 0; happened(pulled ? `The belt stands. After the cord was pulled it still ran ${metres(ran)} m.${kg() > v.stone ? ` ${Math.round(kg() / 100) / 10} t of stone lie on the slope; a lock in the gear keeps them from pulling it backwards.` : ""}` : "The belt stands."); }
    if (!told && speed > .98 * v.pace) { told = true; happened("The belt is up to speed."); }
    tell("heavy", set.motor === "runs" && force * v.pace / v.share > v.motor * 1.05, () => "The motor gives more than its rated power to get the belt moving.", 1);
    steps++;
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "motor" && option === "runs" && set.cord === "pulled" ? "the cord switch is off" : setting === "feed" && option === "on" && set.motor !== "runs" ? "the belt has no drive" : setting === "feed" && option === "on" && set.feed === "off" && from < to ? "wait until it is empty" : undefined,
    set(change) {
      const was = set, next = { ...set, ...change } as Record<string, string>;
      if (next.cord === "pulled") next.motor = "stopped";
      // the feeder has no current without the belt: else it would bury the foot of it
      if (next.motor !== "runs") next.feed = "off";
      if (was.feed === "off" && next.feed === "on") { if (from < to) next.feed = "off"; else { from = to = 0; happened("The feeder starts. Stone falls onto the foot of the belt."); } }
      set = next;
      if (was.cord !== next.cord) { pulled = next.cord === "pulled"; ran = 0; happened(pulled ? speed > 0 ? "Somebody pulls the cord. The motor is off at once; the belt is not." : "Somebody pulls the cord. The belt stands already." : "The cord switch is reset by hand, at the belt. Nothing starts by itself.", pulled ? 1 : undefined); }
      if (was.motor !== next.motor) { told = next.motor !== "runs"; if (was.cord === next.cord) happened(next.motor === "runs" ? `The motor starts${kg() > 0 ? ", with the stone still on the belt" : ""}.` : "The motor is switched off, and the feeder with it."); }
      else if (was.feed === "on" && next.feed === "off") happened("The feeder stops. The belt carries on what lies on it.");
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(speed + gone + force)) throw new Error("the simulation lost its numbers");
    },
    read() {
      // the drawn stone repeats after a step: what lies between two places is shown in whole pieces, which slide on by what is left
      const slides = gone % v.step, turned = ((gone / v.drum * 360 / Math.PI + 180) % 360) - 180, piece = (x: number) => Math.max(0, Math.round((x - slides) / v.step)) * v.step, has = to > from;
      return { speed, power: force * speed / v.share / 1000, stone: kg() / 1000, off: off * 3.6, ran, tail: turned, head: turned, slides: slides * 1000, load: has ? 1000 : 0, first: piece(from) * 1000, past: (to >= reach ? v.long : piece(to)) * 1000 };
    },
  };
}

const unseen = (id: string, label: string, to: number, joint: string) => ({ id, label, unit: "mm", from: 0, to, digits: 0, joint, unseen: true as const });
const turns = (id: string, label: string, joint: string) => ({ id, label, unit: "deg", from: -180, to: 180, digits: 0, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "Pull the cord",
  about: "The belt runs at walking pace, full of stone. Pull the cord and see how far it still runs. Then let the belt run empty, bring it up to speed again, and pull once more. Which of the two is more dangerous for somebody whose sleeve is caught?",
  note: "For understanding, not for predicting a real conveyor.",
  misses: [
    "The power is held against a published worked example with four methods, and lies among them. These are calculations, not a measurement: no open measurement was found that also tells lift and load.",
    "What rubs at the two ends is our own estimate, and an empty belt is stopped by little else. A clean new belt runs on farther than ours, a badly kept one less far.",
    "The conveyor is the one of 30 m at 15 degrees, whatever is set beside the model. A longer or flatter one stops more slowly.",
    "The belt neither stretches nor slips on its drum. A real one does both, above all when it starts full and wet.",
    "The lock in the gear always holds, and the cord always works. The feeder gives as much stone on each metre at any speed; the rollers are not drawn turning.",
  ],
  needs,
  settings: [choice("cord", "Pull cord", ["ready", "Ready"], ["pulled", "Pulled"]), choice("motor", "Motor", ["runs", "Runs"], ["stopped", "Off"]), choice("feed", "Stone from the crusher", ["on", "Comes"], ["off", "None"])],
  readings: [
    { id: "speed", label: "Speed of the belt", unit: "m/s", from: 0, to: 2, digits: 2 },
    { id: "ran", label: "Run on since the cord was pulled", unit: "m", from: 0, to: 6, digits: 1 },
    { id: "power", label: "Power taken by the motor", unit: "kW", from: 0, to: 36, digits: 1, part: "drive" },
    { id: "stone", label: "Stone on the belt", unit: "t", from: 0, to: 2.5, digits: 2, part: "stone" },
    { id: "off", label: "Stone delivered", unit: "t/h", from: 0, to: 500, digits: 0 },
    turns("tail", "Tail drum: turned", "J_tail_drum"), turns("head", "Head drum: turned", "J_head_drum"),
    unseen("slides", "Stone: way of one piece", 1500, "J_stone"), unseen("load", "Stone: there or not", 1000, "J_stone_load"), unseen("first", "Stone: from here", 60000, "J_load_from"), unseen("past", "Stone: to here", 60000, "J_load_to"),
  ],
  starts: [{ id: "full", label: "Full of stone" }, { id: "empty", label: "Empty" }],
  speeds: [1, 10],
  begin,
};
