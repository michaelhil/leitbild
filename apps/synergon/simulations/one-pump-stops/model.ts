// One of eight lead pumps loses its motor while the others press on: the lead turns round and runs back through it, the shaft slows, and a one-way clutch holds it. The laws
// are those of LFR-01's own calculation in Leitbild, written again: eight legs side by side from a hot to a cold pool, each with its pump, and one way back through the core;
// two free levels between them; a pump's pressure and torque from one curve for every way of flowing and turning. Temperatures stay as they are.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside; flows and speeds as shares of the full ones.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, LIST, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the pump
  flow: n("flow", "kg/s", 1, 1e5), head: n("head-pressure", "Pa", 1e3, 1e7), full: n("speed", "rpm", 10, 1e4), kw: n("shaft-power", "kW", .1, 1e5), halving: n("halving-time", "s", .1, 600), drag: n("drag-share", "1", 0, .5), pumps: n("pumps", "count", 3, 40),
  coreLoss: n("core-loss", "Pa", 1e3, 1e7), density: n("lead-density", "kg/m3", 500, 2e4),
  head48: n("head-curve", "1", -10, 10, LIST), torque48: n("torque-curve", "1", -10, 10, LIST), most: n("most-torque", "1", 1, 5, own), rate: n("drive-rate", "1/s", .001, 5, own),
  // the circuit
  hot: n("hot-lead-density", "kg/m3", 500, 2e4, own), power: n("loss-power", "1", 1, 2.5, own), up: n("buoyancy-height", "m", 0, 50, own), hotArea: n("hot-area", "m2", .1, 1e3, own), coldArea: n("cold-area", "m2", .1, 1e3, own), core: n("core-inertia", "1/m", .01, 1e3, own), leg: n("leg-inertia", "1/m", .01, 1e4, own),
  // what only the picture needs
  beads: n("bead-speed", "m/s", .001, 5, own), step: n("bead-step", "m", .01, 1, own), scale: n("scale-step", "mm", .1, 100, own), shift: n("roller-shift", "deg", .1, 30, own), stick: n("roller-time", "s", .01, 5, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: K extends "head48" | "torque48" ? readonly number[] : number };

const G = 9.81, STEP = .05, FINE = .01, POINTS = 48;
/** One of the pump's curves at a share of speed and of flow, with how it changes with the angle. */
const curve = (c: readonly number[], speed: number, flow: number) => { const one = 2 * Math.PI / POINTS, at = (Math.atan2(flow, speed) / one + POINTS) % POINTS, i = Math.floor(at) % POINTS, a = c[i]!, b = c[(i + 1) % POINTS]!; return { value: a + (b - a) * (at - Math.floor(at)), slope: (b - a) / one }; };
/** Pressure the pump gives the lead, Pa, and how it changes with the share of flow. Below nought it holds the lead back. */
export const press = (v: V, speed: number, flow: number) => { const { value, slope } = curve(v.head48, speed, flow); return { pa: v.head * (speed ** 2 + flow ** 2) * value, slope: v.head * (2 * flow * value + speed * slope) }; };
/** Torque of the lead on the wheel, share of the usual one. Below nought the lead drives it forwards. */
export const torque = (v: V, speed: number, flow: number) => (speed ** 2 + flow ** 2) * curve(v.torque48, speed, flow).value;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    for (const key of ["head48", "torque48"] as const) if (v[key].length !== POINTS) wrong.push(`${needs[key].fact}: ${POINTS} points are needed, and there are ${v[key].length}`);
    if (v.coreLoss >= v.head) wrong.push(`${needs.coreLoss.fact}: the pumps could not press the lead through the core`);
    if (v.hot >= v.density) wrong.push(`${needs.hot.fact}: hot lead has to be lighter than cold`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** Legs of the circuit that do the same: how many, the flow through each, the speed of its pump, both as shares of the full ones; whether a motor drives it. */
interface Legs { count: number; flow: number; speed: number; driven: boolean }
interface Circuit { core: number; legs: Legs[]; /** How far the two levels have moved from where they stand at full flow, m. */ hot: number; cold: number }
/** The flows one step on: each stream keeps going by its mass, pressed by its pump, the levels and the light hot lead, held by its loss. All at once, for each moves the levels for all. */
function flows(v: V, c: Circuit, dt: number): void {
  const one = v.flow, all = one * v.pumps, legLoss = v.head - v.coreLoss + G * (v.density - v.hot) * v.up, raise = G * dt * (1 / v.hotArea + 1 / v.coldArea), levels = G * (v.density * c.cold - v.hot * c.hot), was = c.legs.map((l) => l.flow), wasCore = c.core;
  // what each stream misses, in Pa, against its own flow in kg/s
  const loss = (at: number, share: number) => ({ pa: at * share * Math.abs(share) ** (v.power - 1), slope: at * v.power * Math.abs(share) ** (v.power - 1) });
  for (let round = 0; round < 60; round++) {
    const back = raise * (c.legs.reduce((s, l) => s + l.count * l.flow * one, 0) - c.core * all), k = loss(v.coreLoss, c.core), coreSlope = v.core / dt + k.slope / all, coreMiss = v.core / dt * (c.core - wasCore) * all + k.pa - v.coreLoss - levels - back;
    const lines = c.legs.map((l, i) => { const p = press(v, l.speed, l.flow), k = loss(legLoss, l.flow); return { count: l.count, miss: v.leg / dt * (l.flow - was[i]!) * one + k.pa - legPush(v) - p.pa + levels + back, slope: v.leg / dt + (k.slope - p.slope) / one }; });
    const change = (coreMiss / coreSlope - lines.reduce((s, x) => s + x.count * x.miss / x.slope, 0)) / (1 + raise * (1 / coreSlope + lines.reduce((s, x) => s + x.count / x.slope, 0)));
    const core = (coreMiss - raise * change) / coreSlope; c.core -= core / all; let far = Math.abs(core / all);
    lines.forEach((x, i) => { const move = (x.miss + raise * change) / x.slope / one; c.legs[i]!.flow -= move; far = Math.max(far, Math.abs(move)); });
    if (far < 1e-9) { const into = c.legs.reduce((s, l) => s + l.count * l.flow * one, 0) - c.core * all; c.cold += dt * into / v.density / v.coldArea; c.hot -= dt * into / v.hot / v.hotArea; return; }
  }
  throw new Error("the simulation found no flow that agrees with its pumps, levels and losses");
}
/** What the columns of lead press through a leg at full flow, Pa: the lighter hot lead helps, the higher cold level holds back. */
const legPush = (v: V) => G * (v.density - v.hot) * v.up - v.coreLoss;

/** The speed of a pump one step on. Driven it is brought up evenly. Without its motor the lead and the bearings slow it, and a clutch that holds lets it stand, but never turn back. */
function turning(v: V, l: Legs, holds: boolean): number {
  if (l.driven) { const next = Math.min(1, l.speed + v.rate * STEP); return torque(v, next, l.flow) > v.most ? l.speed : next; }
  let speed = l.speed;
  for (let i = 0; i < STEP / FINE - 1e-9; i++) {
    const push = -torque(v, speed, l.flow), rub = speed ? Math.sign(speed) * v.drag : Math.sign(push) * Math.min(v.drag, Math.abs(push)), next = speed + (push - rub) / v.halving * FINE;
    speed = holds ? Math.max(0, next) : speed && Math.sign(next) !== Math.sign(speed) && Math.abs(push) < v.drag ? 0 : next;
  }
  return speed;
}

/** Seconds of full flow before the motor of the first start fails: long enough to see which way the lead runs. */
export const BEFORE = 4;
const hundred = (x: number) => Math.round(100 * x);

function begin(values: Values, start: string): Run {
  const v = given(values);
  let set: Settings = { pump: "runs", clutch: start === "broken" ? "broken" : "sound", others: "run" }, steps = 0, due = 0, shift = 0, bead = 0, waits = start === "full" ? Infinity : BEFORE;
  const leg = (count: number): Legs => ({ count, flow: 1, speed: 1, driven: true }), mine = leg(1), mate = leg(1), rest = leg(v.pumps - 2), c: Circuit = { core: 1, legs: [mine, mate, rest], hot: 0, cold: 0 };
  const time = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(time);
  const beside = () => rest.driven ? (mate.driven ? `The other ${v.pumps - 1} press on.` : `${v.pumps - 2} others press on.`) : "The others have stopped too.";
  happened(`All ${v.pumps} pumps run. The lead comes down through the steam generator and is pressed out below.`);

  function change(next: Settings) {
    const was = set; set = next; mine.driven = set.pump === "runs"; mate.driven = set.others === "run"; rest.driven = set.others !== "all";
    if (was.pump !== set.pump) happened(mine.driven ? "This pump gets its motor back. The drive speeds it up slowly, against the lead that comes towards it." : `The motor of this pump has lost its power. Only the flywheel keeps it turning. ${beside()}`, mine.driven ? undefined : 1);
    if (was.others !== set.others) happened(set.others === "run" ? "The other pumps are driven again." : set.others === "one" ? "One more pump stops. In the plant this shuts the reactor down." : `All the other pumps lose their power. ${mine.driven ? "This one runs alone." : "Only the flywheels turn them now."}`, set.others === "run" ? undefined : 1);
    if (was.clutch !== set.clutch) happened(set.clutch === "sound" ? "The clutch is whole again." : "The clutch is broken: its rollers no longer hold the shaft.", set.clutch === "sound" ? undefined : 1);
  }
  function tick() {
    if (time() >= waits) { waits = Infinity; if (set.pump === "runs") change({ ...set, pump: "stopped", others: start === "all" ? "all" : set.others } as Settings); }
    const holds = set.clutch === "sound"; mine.speed = turning(v, mine, holds); mate.speed = turning(v, mate, true); rest.speed = turning(v, rest, true);
    flows(v, c, STEP);
    const back = mine.flow < -.02, stands = !mine.driven && mine.speed === 0;
    shift = Math.min(1, Math.max(0, shift + (holds && stands && back ? 1 : -1) * STEP / v.stick));
    bead = (bead + v.beads * mine.flow * STEP) % v.step; if (bead < 0) bead += v.step;
    tell("back", back, () => mine.driven ? "The lead runs backwards through this pump although it is driven: it is too slow against the others." : `The lead has turned round. It runs up through this pump and back through its steam generator, while the wheel still turns forwards at ${Math.round(mine.speed * v.full)} rpm.`, 1);
    tell("held", holds && stands && back, () => "The shaft stands. The lead wants to turn it backwards. The rollers of the clutch are carried into the narrow end and hold it.", 1);
    tell("driven back", mine.speed < -.05, () => "Nothing holds the shaft, and the lead turns it backwards, like a water wheel. A wheel that turns lets more lead through than one that stands.", 2);
    tell("core", rest.driven && c.core < .905, () => `The core still gets ${hundred(c.core)} % of its lead. The other pumps move more than before, ${hundred(rest.flow)} % each, but part of it runs back through this one.`, 1);
    tell("still", !mine.driven && !rest.driven && c.core < .25, () => `All pumps have run down. ${hundred(c.core)} % of the lead still moves. More and more it is only the heat that keeps it going: hot lead is lighter and rises.`, 1);
    steps++;
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => mine.speed < -.02 && ((setting === "pump" && option === "runs") || (setting === "clutch" && option === "sound")) ? "the shaft turns backwards" : undefined,
    set(wish) { const next = { ...set, ...wish } as Record<string, string>; for (const k of ["pump", "clutch"]) if (next[k] !== set[k] && this.cannot(k, next[k]!)) next[k] = set[k]!; if (wish.pump) waits = Infinity; change(next); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(c.core + mine.flow + mine.speed + c.hot + c.cold)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const at = (x: number) => 100 * x, mm = (x: number) => 100 * x * v.scale;
      return { mine: at(mine.flow), core: at(c.core), others: at(rest.flow), speed: mine.speed * v.full, power: mine.driven ? v.kw * mine.speed * Math.max(0, torque(v, mine.speed, mine.flow)) : 0,
        needle: mm(mine.flow), needle2: mm(c.core), needle3: mm(rest.flow), rollers: -shift * v.shift || 0, bead1: bead * 1000, bead2: bead * 1000, bead3: bead * 1000, bead4: bead * 1000 };
    },
  };
}

const unseen = (id: string, label: string, from: number, to: number, joint: string, unit = "mm") => ({ id, label, unit, from, to, digits: 0, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "One of eight pumps stops",
  about: "Eight pumps press lead side by side into the same pool. In a moment the motor of this one loses its power. Watch the orange beads, the shaft and the orange pointer on the board. Which way does the lead run after a few seconds, and how much does the core still get (blue)? Then break the clutch and look again.",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "It follows the laws of the simulated plant LFR-01, written again, and was held against that plant's own results. That shows that the two agree, not that a real plant does the same.",
    "How a pump behaves with the lead running the wrong way is taken from curves for water pumps of nearly this kind, written down from memory. No measured curve of a lead pump with backflow was found.",
    "The temperatures stay as they are at full power. In the plant the lead that runs back is colder than what it meets, and the core gets hotter.",
    "A broken clutch is not in the plant's simulation. What is shown is our own sum with the same laws.",
    "When a second pump stops, the plant shuts its reactor down and slows all pumps to 20 %. Here the others run on at full speed, so that the backflow can be seen.",
    "The free surfaces of the lead are drawn where they stand at full flow. When all pumps stop, they really move by some tens of centimetres until they are level. The beads are far too large and too slow.",
    "What was asked of the start with all eight pumps was changed after this run had been written. First the core was to have 84, 64 and 20 % of its flow after 3, 5 and 10 seconds. That was for a smaller vessel. The vessel of the plant was then made 6 m wide. Its pools take longer to level out, and the plant itself now gives 89, 75 and 33 %, with up to 14 % running backwards for some seconds. The run is held to these.",
  ],
  needs,
  settings: [choice("pump", "This pump", ["runs", "Runs"], ["stopped", "No power"]), choice("clutch", "One-way clutch", ["sound", "Whole"], ["broken", "Broken"]), choice("others", "The other seven", ["run", "Run"], ["one", "One stops"], ["all", "All stop"])],
  readings: [
    { id: "mine", label: "Lead through this pump", unit: "%", from: -80, to: 130, digits: 0 },
    { id: "core", label: "Lead through the core", unit: "%", from: -80, to: 130, digits: 0 },
    { id: "others", label: "Lead through each other pump", unit: "%", from: -80, to: 130, digits: 0 },
    { id: "speed", label: "Speed of this pump", unit: "rpm", from: -450, to: 450, digits: 0, part: "flywheel" },
    { id: "power", label: "Power its motor gives", unit: "kW", from: 0, to: 30, digits: 1, part: "motor" },
    unseen("needle", "Pointer: this pump", -1530, 2340, "J_pointer_this"), unseen("needle2", "Pointer: the core", -1530, 2340, "J_pointer_core"), unseen("needle3", "Pointer: each other pump", -1530, 2340, "J_pointer_others"),
    unseen("rollers", "Rollers of the clutch", -9, 0, "J_rollers", "deg"),
    unseen("bead1", "Beads in the steam generator", 0, 150, "J_beads_generator"), unseen("bead2", "Beads on their way to the pump", 0, 150, "J_beads_duct"), unseen("bead3", "Beads in the pump", 0, 150, "J_beads_pump"), unseen("bead4", "Beads that leave the pump", 0, 150, "J_beads_out"),
  ],
  turns: [{ by: "speed", parts: ["shaft", "impeller", "lead-bearing-sleeve", "flywheel", "motor-rotor"] }],
  starts: [{ id: "one", label: "One pump stops" }, { id: "broken", label: "Its clutch is broken" }, { id: "all", label: "All eight stop" }, { id: "full", label: "Full flow" }],
  speeds: [1, 10],
  begin,
};
