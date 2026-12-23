// The turbine-driven feedwater pump from the order to start: water, then steam comes through the supply, trip and governor valves to the wheel, the governor
// follows its own rising wish for speed, the pump lifts water into generators that stand at the pressure of the steam. Too fast, and the trip valve falls shut.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside; speeds in rad/s.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the machine
  wheel: n("wheel-diameter", "m", .2, 1.5), rated: n("rated-flow", "kg/s", 5, 200), head: n("rated-head", "Pa", 1e6, 2e7), shutoff: n("shutoff-head", "Pa", 1e6, 3e7), speed: n("rated-speed", "rpm", 1000, 8000), power: n("rated-power", "W", 1e4, 5e6),
  idle: n("idle-speed", "rpm", 100, 3000), trip: n("electric-trip-speed", "rpm", 1000, 9000), hard: n("mechanical-trip-speed", "rpm", 1000, 1e4), spin: n("spin", "kg.m2", 5, 100), friction: n("friction", "N.m", 0, 200),
  stroke: n("governor-stroke", "mm", 5, 200), tripStroke: n("trip-valve-stroke", "mm", 5, 200),
  // the wheel's law, and what reaches it
  share: n("jet-share", "1", .5, 4, own), away: n("run-away-share", "1", .1, 1, own), jp: n("jet-pressure", "Pa", 1e5, 2e7, LIST), js: n("jet-speed", "m/s", 100, 2000, LIST), through: n("steam-per-pressure", "kg/s", .1, 5, own), start: n("steam-pressure", "Pa", 5e5, 1e7),
  ps: n("boiling-pressure", "Pa", 1e4, 2.2e7, LIST), ts: n("boiling-temperature", "K", 300, 650, LIST),
  still: n("no-flow-torque", "1", .1, .9, own), loss: n("feed-loss", "Pa", 0, 5e6, own),
  // governor and valves
  gain: n("governor-gain", "1", .1, 20, own), memory: n("governor-memory", "s", .1, 60, own), valve: n("governor-valve-time", "s", .1, 60, own), wakes: n("governor-wakes", "rpm", 0, 1000, own), climb: n("climb-time", "s", 1, 120, own),
  supply: n("supply-time", "s", 1, 120, own), wide: n("supply-wide", "1", 1, 50, own), falls: n("trip-falls", "s", .05, 2, own), climbs: n("trip-climbs", "s", 1, 60, own),
  // the water in the line
  water: n("water-in-line", "kg", 0, 1000, own), waterFlow: n("water-flow", "kg/s", 1, 100, own), waterJet: n("water-jet", "m/s", 5, 200, own), cold: n("water-temperature", "K", 273, 350, own),
  change: n("pressure-change", "Pa", 1e3, 1e6, own),
  // what only the picture needs
  bead: n("bead-distance", "mm", 10, 500, own), beads: n("bead-speed", "m/s", .01, 2, own),
} satisfies Record<string, Need>;
type Lists = "ps" | "ts" | "jp" | "js";
/** The same values, each number a number and each list a list. */
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

const STEP = .01, TURN = Math.PI / 30, STEAM = { high: 7e6, middle: 3e6, low: 1e6 } as const, FEED = { some: 15, full: 55 } as const;
/** What the jets give the wheel, N.m: `flow` kg/s that arrives with `jet` m/s, at `w` rad/s. */
export const push = (v: Pick<V, "share" | "away" | "wheel">, flow: number, jet: number, w: number) => { const r = v.wheel / 2; return v.share * flow * r * (jet - r * w / v.away); };
/** What the pump takes, N.m, at a share `s` of its rated speed with `flow` kg/s of water. */
export const load = (v: V, s: number, flow: number) => v.power / (v.speed * TURN) * (v.still * s * s + (1 - v.still) * s * flow / v.rated);
/** The pressure the pump adds, Pa. */
export const lifted = (v: V, s: number, flow: number) => v.shutoff * s * s - (v.shutoff - v.head) * (flow / v.rated) ** 2;
/** The water it brings into generators at `p`, with the feed valves asking for `asked` kg/s. */
export const fed = (v: V, s: number, p: number, asked: number) => Math.min(asked, v.rated * Math.sqrt(Math.max(0, v.shutoff * s * s - p) / (v.shutoff - v.head + v.loss)));

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ [needs.ps.fact]: v.ps, [needs.ts.fact]: v.ts }), ...uneven({ [needs.jp.fact]: v.jp, [needs.js.fact]: v.js }));
    if (!(v.wakes < v.idle && v.idle < v.speed && v.speed < v.trip && v.trip < v.hard)) wrong.push("the speeds have to rise in this order: governor has oil, first speed, rated, electric trip, mechanical trip");
    if (v.head >= v.shutoff) wrong.push(`${needs.shutoff.fact}: a pump adds more when no water flows than at its rated flow`);
    if (v.head <= v.start) wrong.push(`${needs.head.fact}: it could not push water into generators at the pressure of the steam`);
    if (push(v, v.through * v.start / 1e6, line(v.start, v.jp, v.js), v.speed * TURN) <= v.power / (v.speed * TURN)) wrong.push(`${needs.through.fact}: too little steam for the rated power`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const count = (x: number) => Math.round(x).toLocaleString("en-US");

function begin(values: Values, start: string): Run {
  const v = given(values);
  let set: Settings = { pump: "run", steam: "high", feed: "some" }, steps = 0, due = 0, since = 0, calm = 0, reached = false, met = false;
  // speed, rad/s; valves from 0 to 1; what the governor remembers; water in the line, kg; steam, Pa; the flows, kg/s
  let w = 0, supply = 0, trip = 1, governor = 1, held = 1, tripped = false, water = start === "cold" ? v.water : 0, p: number = v.start, steam = 0, feed = 0, bead = 0, wet = water > 0;
  const now = () => Math.round(steps * STEP * 100) / 100, rpm = () => w / TURN, { notes, happened, tell } = telling(now), on = () => set.pump === "run";
  happened(water > 0 ? `The normal feedwater has stopped. The steam supply valve opens. The line behind it has been cold for weeks: ${count(water)} kg of water lie in it.` : "The normal feedwater has stopped. The steam supply valve opens. The line behind it has been drained and is warm.");

  function tick() {
    const s = w / (v.speed * TURN), aim = STEAM[set.steam as keyof typeof STEAM], target = aim === STEAM.high ? v.start : aim;
    p += Math.max(-v.change * STEP, Math.min(v.change * STEP, target - p));
    supply = Math.min(1, Math.max(0, supply + (on() ? 1 : -1) * STEP / v.supply));
    // tripped it falls; it is latched and climbs again only when it is told to stop and no steam stands in front of it
    if (!on() && tripped && supply === 0) { tripped = false; happened("No steam stands in front of the trip valve any more. Its motor latches it and opens it again."); }
    trip = Math.min(1, Math.max(0, trip + (tripped ? -STEP / v.falls : STEP / v.climbs)));
    // three valves, one behind the other
    const way = supply > 0 && trip > 0 && governor > 0 ? 1 / Math.sqrt(1 / governor ** 2 + 1 / (v.wide * supply) ** 2 + 1 / (v.wide * trip) ** 2) : 0;
    const flow = way * (water > 0 ? v.waterFlow * Math.sqrt(p / v.start) : v.through * p / 1e6), jet = water > 0 ? v.waterJet : line(p, v.jp, v.js);
    steam = water > 0 ? 0 : flow; feed = fed(v, s, p, FEED[set.feed as keyof typeof FEED]);
    const force = push(v, flow, jet, w);
    w = Math.max(0, w + (force - load(v, s, feed) - (w > 0 || force > v.friction ? v.friction : 0)) / v.spin * STEP);
    if (water > 0) {
      if (flow > 0 && now() > 2 && !met) { met = true; happened("Water reaches the wheel before the steam. Its jets are slow, and the wheel hardly turns. The governor valve stands wide open.", 1); }
      water = Math.max(0, water - flow * STEP);
      if (water === 0) happened("The last water has left. Now steam comes, through a governor valve that is still wide open.", 1);
    }
    // the governor: without oil its valve stands open; with oil it follows a speed that it lets rise by itself
    const wish = Math.min(v.speed, v.idle + (v.speed - v.idle) * since / v.climb), off = (wish - rpm()) / v.speed, oil = rpm() > v.wakes;
    held = oil ? Math.min(1, Math.max(0, held + off * v.gain / v.memory * STEP)) : 1;
    const to = oil ? Math.min(1, Math.max(0, v.gain * off + held)) : 1; governor += Math.max(-STEP / v.valve, Math.min(STEP / v.valve, to - governor));
    since = on() ? since + STEP : 0; bead = (bead + v.beads * 1000 * way * 2 * STEP) % v.bead;
    if (!tripped && rpm() >= v.trip) {
      tripped = true; happened(`${count(v.trip)} rpm: too fast. The trip valve falls shut, and the generators soon get no more water. ${wet ? "The line is blown dry and warm now: press Stop, wait until the wheel is slow, and start again." : "Press Stop, wait until the wheel is slow, and start again."}`, 2);
    }
    calm = on() && !tripped && since > v.climb && Math.abs(rpm() / v.speed - 1) < .02 ? calm + STEP : 0;      // it only counts when it stays there
    if (!reached && calm > 5) { reached = true; happened(`The governor holds ${count(v.speed)} rpm, ${Math.round(since - calm)} s after the order.${wet && water === 0 ? "" : " The trip valve has not moved."}`); }
    tell("slow", on() && !tripped && governor >= .999 && since > 2 * v.climb && rpm() < .985 * v.speed, () => "The governor valve is fully open and the speed still falls short: there is too little steam pressure for this flow.", 1);
    steps++;
  }
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "pump" && option === "run" && !on() && (rpm() > v.idle || trip < 1) ? rpm() > v.idle ? "still turning" : "trip valve still shut" : undefined,
    set(change) {
      const was = set, asked = { ...set, ...change } as Settings, next = asked.pump !== was.pump && this.cannot("pump", asked.pump!) ? { ...asked, pump: was.pump! } : asked;
      set = next;
      if (was.pump !== next.pump) { reached = false; if (next.pump === "run") { wet = water > 0; happened("The order to start. The steam supply valve opens."); } else happened("The order to stop. The steam supply valve shuts."); }
      if (was.steam !== next.steam) happened(`The steam pressure goes to ${(next.steam === "high" ? v.start : STEAM[next.steam as keyof typeof STEAM]) / 1e6} MPa, and the generators with it.`);
      if (was.feed !== next.feed) happened(`The feed valves ask for ${FEED[next.feed as keyof typeof FEED]} kg/s.`);
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(w + governor + water + p + feed)) throw new Error("the simulation lost its numbers");
    },
    read() {
      return { speed: rpm(), governor: governor * v.stroke, trip: trip * v.tripStroke, water, steam, feed, discharge: lifted(v, w / (v.speed * TURN), feed) / 1e6, beads: bead, reaches: water > 0 ? v.cold : line(p, v.ps, v.ts) };
    },
  };
}

export const simulation: Simulation = {
  label: "Start with water in the steam line",
  about: "The pump is needed at once, but water lies in its cold steam line. Blue beads are water, red ones steam. Watch the orange lever, which opens the governor valve, and then the speed. If the wheel gets too fast it trips: the trip valve on the left falls shut. Then press Stop, wait, and start again.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "How much water lies in the line and how slow the governor is are our own choice, made so that the wheel trips. It is close: with 80 kg of water, with a governor valve that needs 6 s instead of 8, or with the full flow of 55 kg/s from the start, it runs fast and does not trip.",
    "No published curve of speed against time was found. That water makes such turbines trip is reported by several plants; the seconds here are ours.",
    "The wheel's push is fitted to two points of a test with air and comes within 12 % of the seven others. How it takes water is our own guess.",
    "The generators stand at the pressure of the steam and never run dry or full here. Real ones can be overfilled: an hour after the shutdown about 17 kg/s are enough, and this pump can bring 55. If nobody throttles it, water spills over into the steam line and reaches this turbine.",
    "Which speed trips differs from plant to plant: from 106 to 125 % for the electric trip, 125 to 150 % for the mechanical one. The mechanical one acts here at no time.",
    "In a real plant the shaft should stand still, and the governor's oil may need up to 30 minutes, before the next start. Here it is enough that the wheel is slow.",
    "The run goes on below 0.93 MPa of steam in principle; the published pump is given up near there. The least flow back to the tank is left out.",
  ],
  needs,
  settings: [
    choice("pump", "Pump", ["run", "Start"], ["stop", "Stop"]),
    choice("steam", "Steam, MPa", ["high", "7"], ["middle", "3"], ["low", "1"]),
    choice("feed", "Feed, kg/s", ["some", "15"], ["full", "55"]),
  ],
  readings: [
    { id: "speed", label: "Speed", unit: "rpm", from: 0, to: 6000, digits: 0, part: "turbine-rotor", marks: [{ need: "trip", label: "trips at" }] },
    { id: "governor", label: "Governor valve open", unit: "mm", from: 0, to: 60, digits: 0, part: "governor-stem", joint: "J_governor" },
    { id: "water", label: "Water in the steam line", unit: "kg", from: 0, to: 120, digits: 0, part: "steam-pipe" },
    { id: "steam", label: "Steam to the wheel", unit: "kg/s", from: 0, to: 6, digits: 1, part: "governor-valve" },
    { id: "trip", label: "Trip valve open", unit: "mm", from: 0, to: 50, digits: 0, part: "trip-stem", joint: "J_trip" },
    { id: "discharge", label: "Pressure the pump adds", unit: "MPa", from: 0, to: 16, digits: 1, part: "discharge-gauge" },
    { id: "feed", label: "Water to the generators", unit: "kg/s", from: 0, to: 60, digits: 0, part: "pump-rotor" },
    { id: "beads", label: "Beads of water and steam", unit: "mm", from: 0, to: 70, digits: 0, joint: "J_steam", unseen: true },
    { id: "reaches", label: "What reaches the wheel", unit: "K", from: 293.15, to: 573.15, digits: 0, unseen: true },
  ],
  starts: [{ id: "cold", label: "Cold line" }, { id: "drained", label: "Drained line" }],
  turns: [{ by: "speed", parts: ["turbine-rotor", "coupling", "pump-rotor"] }],
  warmth: { what: "What reaches the wheel", unit: "K", from: 293.15, to: 573.15, of: [{ by: "reaches", parts: ["steam"] }] },
  speeds: [1, 10, 60],
  begin,
};
