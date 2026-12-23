// One steam generator with a quarter of its reactor: how much water and steam it holds, how the two go round, and what the level says about it.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside, temperatures in kelvin, levels in % of the
// narrow range. Mass and energy are counted exactly; the pressure is whatever makes both fit into the room there is.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST as list, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the steam generator at full power
  steam: n("steam-flow", "kg/s", 50, 2000), pressure: n("steam-pressure", "Pa", 2e6, 8e6), noLoad: n("steam-pressure-no-load", "Pa", 2e6, 8.5e6), ratio: n("recirculation-ratio", "1", 1.5, 15), coolant: n("coolant-flow", "kg/s", 500, 2e4), hot: n("coolant-in", "K", 500, 640), cold: n("coolant-out", "K", 500, 620), loop: n("coolant-pressure", "Pa", 5e6, 2e7), room: n("steam-room", "m3", 20, 600),
  // the level, and what happens at which
  level: n("level", "%", 5, 95), trip: n("level-trip", "%", 1, 60), high: n("level-high", "%", 50, 99), bottom: n("narrow-range-bottom", "m", 1, 20), span: n("narrow-range-span", "m", 0.5, 10), tall: n("bundle-height", "m", 1, 20),
  relief: n("relief-opens", "Pa", 2e6, 1e7), safety: n("safety-opens", "Pa", 2e6, 1e7), auxiliary: n("auxiliary-flow", "kg/s", 1, 200), auxiliaryAt: n("auxiliary-temperature", "K", 274, 400), broken: n("tube-break-flow", "kg/s", 1, 200),
  // the room for the water, and how water and steam move in it
  heights: n("height", "m", 0, 30, list), outside: n("room-outside", "m3", 0, 300, list), tubes: n("room-tubes", "m3", 5, 300, own), riser: n("room-riser", "m3", 1, 200, own), top: n("riser-top", "m", 2, 25, own),
  drift: n("bubble-speed", "m/s", 0.05, 5, own), spread: n("bubble-spread", "1", 1, 1.6, own), loss: n("riser-loss", "1", 0, 5, own), flowLag: n("flow-lag", "s", 0.5, 30, own), dry: n("dry-below", "kg", 100, 5e4, own),
  // the plant round it
  capacity: n("coolant-capacity", "J/K", 5e7, 2e9, own), meanFull: n("mean-full", "K", 500, 640, own), meanNone: n("mean-no-load", "K", 500, 620, own), rods: n("rods", "1", 0.001, 0.2, own), reactorLag: n("reactor-lag", "s", 1, 200, own), rodRate: n("rod-rate", "1", 1e-4, 0.1, own), rate: n("load-rate", "1", 1e-3, 0.5, own), dump: n("dump-size", "1", 0, 1.2, own),
  gain: n("feed-gain", "1", 0, 10, own), feedTime: n("feed-time", "s", 10, 5000, own), feedLag: n("feed-lag", "s", 0.5, 60, own), loads: n("feed-load", "1", 0, 1, list), feedAt: n("feed-temperature", "K", 280, 560, list), delay: n("auxiliary-delay", "s", 0, 600, own),
  lowLoop: n("reactor-low-pressure", "Pa", 5e6, 2e7, own), injects: n("injection-starts", "Pa", 5e6, 2e7, own), makeUp: n("make-up", "kg/s", 0, 50, own), soft: n("loop-softness", "m3", 0.5, 100, own),
  // what only the picture needs
  gauge: n("gauge-length", "m", 0.5, 20, own), bead: n("bead-distance", "m", 0.05, 5, own), beads: n("bead-speed", "m/s", 0.01, 5, own),
  // water and steam
  p: n("boiling-pressure", "Pa", 1e4, 2.2e7, list), boils: n("boiling-temperature", "K", 280, 650, list), hw: n("boiling-water-heat", "J/kg", 1e4, 2.2e6, list), hs: n("steam-heat", "J/kg", 2e6, 3e6, list), vapour: n("steam-density", "kg/m3", 0.01, 330, list),
  heats: n("water-heat", "J/kg", 0, 2.2e6, list), warm: n("water-temperature", "K", 273, 650, list), dense: n("water-density", "kg/m3", 300, 1010, list),
} satisfies Record<string, Need>;
type Curves = "heights" | "outside" | "loads" | "feedAt" | "p" | "boils" | "hw" | "hs" | "vapour" | "heats" | "warm" | "dense";
type Given = { readonly [K in keyof typeof needs]: K extends Curves ? readonly number[] : number };
/** The same values, and what follows from them. `heat`: at full power, W. `carries`: what the coolant carries for each kelvin, W/K. `passes`: what the
 *  tubes pass for each kelvin, W/K. `resists`: pressure the circulation loses for each (kg/s)², without steam. */
export type V = Given & { readonly heat: number; readonly carries: number; readonly passes: number; readonly resists: number };

/** Seconds a step takes; parts of the sinking water, one after another; and points along the tubes where the share of steam is worked out, with their weights. */
const STEP = 0.1, PARTS = 3, ALONG = [0.0469, 0.2308, 0.5, 0.7692, 0.9531], WEIGHT = [0.1185, 0.2393, 0.2844, 0.2393, 0.1185], G = 9.81;
/** Water of the four loops of a kilogram, m³, near 300 °C; and how much the water of four loops grows with a kelvin, m³. */
const LITRES = 1 / 730, GROWS = 1.1;
const within = (x: number, least: number, most: number) => Math.min(most, Math.max(least, x));
/** Boiling water and its steam at a pressure. */
export const boiling = (p: number, v: Given) => { const hw = line(p, v.p, v.hw); return { at: line(p, v.p, v.boils), water: line(hw, v.heats, v.dense), steam: line(p, v.p, v.vapour), hw, hs: line(p, v.p, v.hs) }; };
type Boiling = ReturnType<typeof boiling>;
const heatOf = (temperature: number, v: Given) => line(temperature, v.warm, v.heats);
/** Heat a kilogram of feedwater holds at a load (share of full). */
export const feedHeat = (load: number, v: Given) => heatOf(line(within(load, 0, 1), v.loads, v.feedAt), v);
/** Height above the tube sheet, m, as the narrow range shows it, %; and back. */
export const percent = (height: number, v: Given) => (height - v.bottom) / v.span * 100, height = (level: number, v: Given) => v.bottom + v.span * level / 100;
const wanted = (load: number, v: Given) => v.meanNone + (v.meanFull - v.meanNone) * within(load, 0, 1);

/** `mass` kg and `energy` J of all water and steam; `rising` kg of steam among the tubes and above them; `round` kg/s of water the separators throw back;
 *  `down` J/kg in the parts of the sinking water, from the top; `hot`, `cold` K and `loop` Pa of the reactor's water; `power` of the reactor and `load` of
 *  the turbine, shares of full; `feed`, `spare` (auxiliary) kg/s; `error`: what the feedwater control has worked off so far; `p` Pa, `climbs` Pa/s. */
export interface State { mass: number; energy: number; rising: number; round: number; down: readonly number[]; hot: number; cold: number; loop: number; power: number; load: number; feed: number; spare: number; error: number; p: number; climbs: number }
/** `demand`: load asked of the turbine. `feed`: share of full flow set by hand, else the control has it. `tripped`: seconds since the reactor was shut
 *  down. `leaks`: a tube is broken. `cut`: main feedwater is shut off. `refill`: auxiliary feedwater is wanted. */
export interface Inputs { demand: number; feed?: number; tripped?: number; leaks: boolean; cut: boolean; refill: boolean }

/** Share of the room that steam takes where so much of it passes (m³/s through each m²). */
const share = (steam: number, water: number, v: Given) => steam / (v.spread * (steam + water) + v.drift);
/** Where the steam among and above the tubes is, and how much of it leaves. `cool`: share of the heat that only warms the water up to boiling. */
function risen(s: Pick<State, "rising" | "round">, b: Boiling, cool: number, room: number, v: Given) {
  const area = v.tubes / v.tall, water = s.round / b.water / area, above = Math.max(0, room - v.tubes), among = Math.min(room, v.tubes) * (1 - cool), volume = Math.min(s.rising / b.steam, 0.95 * room);
  const holds = (j: number) => { let a = 0; for (let i = 0; i < ALONG.length; i++) a += WEIGHT[i]! * share(j * ALONG[i]!, water, v); return among * a + above * share(j, water, v); };
  let low = 0, high = 1; while (holds(high) < volume && high < 1e3) high *= 2; for (let i = 0; i < 22; i++) { const j = (low + high) / 2; if (holds(j) < volume) low = j; else high = j; }
  const j = (low + high) / 2; return { out: j * area * b.steam, volume, share: share(j, water, v) };
}
/** Room among and above the tubes up to a height. */
const roomUpTo = (h: number, v: Given) => h < v.tall ? v.tubes * h / v.tall : v.tubes + v.riser * (h - v.tall) / (v.top - v.tall);

/** How water and steam share the room at a pressure. If the sinking water is too low to lift the mixture up to the separators, the mixture stands lower. */
function shared(s: State, p: number, v: Given) {
  const b = boiling(p, v), h = s.down.reduce((a, x) => a + x, 0) / PARTS, density = line(h, v.heats, v.dense), steam = s.rising / b.steam;
  const at = (up: number) => {
    const room = roomUpTo(up, v), inside = Math.min(steam, 0.95 * room), wet = (room - inside) * b.water, rest = v.room - room, sinking = (s.mass - wet - inside * b.steam - b.steam * rest) / (density - b.steam);
    const stands = line(sinking, v.outside, v.heights); return { room, inside, wet, sinking, rest, stands, lifts: density * stands - (wet + inside * b.steam) / room * up };
  };
  let up = v.top, x = at(up); if (x.lifts < 0) { let low = 0.2, high = up; for (let i = 0; i < 26; i++) { up = (low + high) / 2; x = at(up); if (x.lifts < 0) high = up; else low = up; } }
  const energy = (x.inside * b.steam + b.steam * (x.rest - x.sinking)) * b.hs + x.wet * b.hw + density * x.sinking * h - p * v.room;
  return { b, density, up, energy, ...x };
}
/** The pressure at which the energy is what it is. */
function pressure(s: State, v: Given): number {
  let p = s.p; for (let i = 0; i < 8; i++) { const a = shared(s, p, v).energy, d = (s.energy - a) / ((shared(s, p + 1e4, v).energy - a) / 1e4); p = within(p + within(d, -3e5, 3e5), v.p[0]!, v.p.at(-1)!); if (Math.abs(d) < 1) break; } return p;
}
/** What the water would do that sinks and rises: kg/s of all of it. */
const circulates = (lifts: number, part: number, b: Boiling, v: V) => Math.sqrt(Math.max(0, lifts) * G / v.resists / (1 + v.loss * part * b.water / b.steam));

/** All that happens at one moment, kg/s and W; what a person reads is in here too. */
export function moment(s: State, u: Inputs, v: V) {
  const x = shared(s, s.p, v), { b } = x, off = u.tripped !== undefined, level = percent(x.stands, v);
  const wetted = Math.min(1, x.wet / v.dry), back = b.at + (s.hot - b.at) * Math.exp(-v.passes * wetted / v.carries), heat = v.carries * (s.hot - back);
  const inlet = s.down.at(-1)!, first = risen(s, b, 0.2, x.room, v).out, cool = within((s.round + first) * (b.hw - inlet) / Math.max(heat, 1e6), 0, 0.95), r = risen(s, b, cool, x.room, v);
  const mean = (s.hot + s.cold) / 2, needed = v.heat / (b.hs - feedHeat(1, v)), turbine = s.load * v.heat / (b.hs - feedHeat(s.load, v));
  const above = mean - wanted(off ? 0 : s.load, v), bypass = v.dump * needed * Math.min(1, s.p / v.pressure) * within(off ? above / 15 : (above - 2.8) / 9, 0, 1);
  const relief = 0.1 * v.steam * within((s.p - v.relief) / 0.15e6, 0, 1), safety = 1.1 * v.steam * within((s.p - v.safety) / 0.35e6, 0, 1), steam = turbine + bypass + relief + safety;
  const leak = u.leaks ? v.broken * Math.sqrt(Math.max(0, s.loop - s.p) / (v.loop - v.pressure)) : 0;
  const into = s.feed + s.spare + leak, brought = s.feed * feedHeat(Math.min(1, s.feed / v.steam), v) + s.spare * heatOf(v.auxiliaryAt, v) + leak * line(s.hot, v.warm, v.heats);
  // boiling water flashes when the pressure falls, and bubbles collapse when it rises
  const flash = -x.wet * (line(s.p + 5e4, v.p, v.hw) - line(s.p - 5e4, v.p, v.hw)) / 1e5 * s.climbs / (b.hs - b.hw), boils = (heat * (1 - cool)) / (b.hs - b.hw) + flash;
  return { ...x, level, heat, back, boils, out: r.out, bubbles: r.volume / x.room, turbine, steam, relief: relief + safety, bypass, leak, into, brought, mean, round: s.round + r.out };
}

/** One step of `dt` seconds. */
export function step(s: State, u: Inputs, v: V, dt = STEP): State {
  const m = moment(s, u, v), { b } = m, off = u.tripped !== undefined, full = v.steam;
  // the turbine, the feedwater and its control
  const load = off ? Math.max(0, s.load - dt) : s.load + within(u.demand - s.load, -v.rate * dt, v.rate * dt);
  const lacks = (v.level - m.level) / 100, ruled = !u.cut && !off && u.feed === undefined, error = ruled ? within(s.error + lacks * v.gain * dt / v.feedTime, -1, 1) : s.error;
  const asked = u.cut ? 0 : u.feed !== undefined ? u.feed * full : off ? (m.mean > v.meanNone + 3.9 ? s.feed : 0) : within(m.steam + full * (v.gain * lacks + error), 0, 1.2 * full), feed = s.feed + (asked - s.feed) * Math.min(1, dt / v.feedLag);
  const spare = within(s.spare + (u.refill ? 1 : -1) * v.auxiliary * dt / 10, 0, v.auxiliary);
  // the reactor: it follows the load and the mean temperature; shut down, its fuel still gives heat
  const power = off ? Math.min(s.power, 0.066 * Math.max(1, u.tripped!) ** -0.2 + 0.9 * Math.exp(-u.tripped! / 1.5)) : s.power + within((load + v.rods * (wanted(load, v) - m.mean) - s.power) / v.reactorLag, -v.rodRate, v.rodRate) * dt;
  const hot = s.hot + (power * v.heat + v.carries * (s.cold - s.hot)) * dt / (v.capacity / 2), cold = s.cold + v.carries * (m.back - s.cold) * dt / (v.capacity / 2);
  // the loops' pressure: what leaks out and what cooling water leaves room for, against heaters, make-up and injection
  const added = Math.min(m.leak, v.makeUp) + 45 * within((v.injects - s.loop) / 1e6, 0, 1), short = (m.leak - added) * LITRES - GROWS * ((hot + cold) / 2 - m.mean) / dt, warmed = 0.02 * within((v.loop - s.loop) / 1e5, -10, 1);
  const loop = within(s.loop - (short - warmed) / v.soft * 1e6 * dt, s.p, v.loop + 5e5);
  // steam among the tubes, the water that goes round, and the sinking water with the feedwater mixed in
  const rising = Math.max(0, s.rising + (m.boils - m.out) * dt), flows = m.up >= v.top ? circulates(m.lifts, Math.min(1, m.out / Math.max(m.round, 1)), b, v) - m.out : 0, round = s.round + (Math.max(0, flows) - s.round) * dt / v.flowLag;
  let from = (s.round * b.hw + m.brought) / (s.round + m.into + 1e-9); const passes = 1 - Math.exp(-Math.max(m.round, 1) * dt * PARTS / Math.max(1500, m.density * m.sinking)), down = s.down.map((h) => { const next = Math.min(h + (from - h) * passes, b.hw); from = h; return next; });
  const next = { mass: s.mass + (m.into - m.steam) * dt, energy: s.energy + (m.heat + m.brought - m.steam * b.hs) * dt, rising, round, down, hot, cold, loop, power, load, feed, spare, error, p: s.p, climbs: 0 }, p = pressure(next, v);
  return { ...next, p, climbs: s.climbs + ((p - s.p) / dt - s.climbs) * Math.min(1, dt) };
}

/** Running steadily at a load, as near as a sum by hand gets it; the run itself then settles it. */
function guessed(load: number, v: Omit<V, "resists"> & { resists?: number }): State & { resists: number } {
  const heat = load * v.heat, mean = wanted(load, v), half = heat / v.carries / 2, hot = mean + half, cold = mean - half, p = line(hot - 2 * half / (1 - Math.exp(-v.passes / v.carries)), v.boils, v.p), b = boiling(p, v), steam = heat / (b.hs - feedHeat(load, v)), area = v.tubes / v.tall;
  let all = v.ratio * v.steam, resists = v.resists ?? 0, s!: State;
  for (let i = 0; i < 60; i++) {
    const round = Math.max(all - steam, steam), inlet = (round * b.hw + steam * feedHeat(load, v)) / (round + steam), cool = within((round + steam) * (b.hw - inlet) / Math.max(heat, 1e6), 0, 0.95), a = share(steam / b.steam / area, round / b.water / area, v);
    let among = 0; for (let k = 0; k < ALONG.length; k++) among += WEIGHT[k]! * share(steam / b.steam / area * ALONG[k]!, round / b.water / area, v);
    const volume = v.tubes * (1 - cool) * among + v.riser * a, room = v.tubes + v.riser, wet = (room - volume) * b.water, density = line(inlet, v.heats, v.dense), stands = height(v.level, v), sinking = line(stands, v.heights, v.outside);
    s = { mass: volume * b.steam + wet + density * sinking + b.steam * (v.room - room - sinking), energy: 0, rising: volume * b.steam, round, down: Array<number>(PARTS).fill(inlet), hot, cold, loop: v.loop, power: load, load, feed: steam, spare: 0, error: 0, p, climbs: 0 };
    const x = shared(s, p, v as V); s.energy = x.energy; if (!v.resists) { resists = x.lifts * G / all ** 2 / (1 + v.loss / v.ratio * b.water / b.steam); break; }
    all += 0.3 * (circulates(x.lifts, steam / (round + steam), b, v as V) - all);
  }
  return { ...s, resists };
}
/** Running at a load for so long that nothing changes any more. */
export function settled(v: V, load: number, seconds = 1200): State {
  const { resists: _, ...from } = guessed(load, v); let s: State = from; for (let i = 0; i < seconds / STEP; i++) s = step(s, { demand: load, leaks: false, cut: false, refill: false }, v); return s;
}
/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as Given;
  if (!wrong.length) {
    const table = (...names: Curves[]) => uneven(Object.fromEntries(names.map((k) => [needs[k].fact, v[k]])));
    wrong.push(...table("heights", "outside"), ...table("loads", "feedAt"), ...table("p", "boils", "hw", "hs", "vapour"), ...table("heats", "warm", "dense"), ...(["outside", "boils", "hw", "warm"] as const).flatMap((k) => table(k)));
    const up = (names: readonly (keyof typeof needs)[]) => { for (const [i, a] of names.entries()) { const b = names[i + 1]; if (b && (v[a] as number) >= (v[b] as number)) wrong.push(`${needs[a].fact} is not below ${needs[b].fact}`); } };
    up(["trip", "level", "high"]); up(["pressure", "noLoad", "relief", "safety", "injects", "lowLoop", "loop"]); up(["tall", "bottom", "top"]); up(["cold", "hot"]); up(["meanNone", "meanFull"]);
    if (v.p[0]! > 1e6 || v.p.at(-1)! < v.safety * 1.05) wrong.push("pressure: the table of water and steam has to reach from 1 MPa to a little above the safety valves");
    if (v.heights.at(-1)! < height(100, v) || v.heights[0] !== 0) wrong.push("height: the room for the water has to be stated from 0 to the top of the level scale");
    const boils = line(v.pressure, v.p, v.boils), most = v.tubes + v.riser + v.outside.at(-1)!;
    if (v.cold <= boils + 0.5) wrong.push(`coolant-out: ${v.cold} K is not above the ${boils.toFixed(1)} K at which the water outside boils: no tube could cool it that far`);
    if (v.room < v.tubes + v.riser + line(height(100, v), v.heights, v.outside)) wrong.push(`steam-room: ${v.room} m3 cannot hold the rooms inside it, ${Math.round(most)} m3`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  const b = boiling(v.pressure, v), heat = v.steam * (b.hs - feedHeat(1, v)), carries = heat / (v.hot - v.cold), passes = carries * Math.log((v.hot - b.at) / (v.cold - b.at)), most = { ...v, heat, carries, passes };
  return { ...most, resists: guessed(1, most).resists };
}

const LOADS = [100, 50, 30, 10], HANDS = [0, 120];
/** Where a run can begin: the load, and what then happens without anybody's hand, at which second. A step falls away once a person has set the same thing. */
const STARTS: Record<string, { label: string; load: number; says: string; leaks?: true; then?: readonly { at: number; set: Settings; says: string }[] }> = {
  swings: { label: "The turbine wants more steam, then less", load: 0.3, says: "30 % power. In a moment the turbine takes more steam. What will the level do?", then: [
    { at: 4, set: { demand: "50" }, says: "The turbine takes more steam: 50 %." }, { at: 26, set: { demand: "10" }, says: "Now it takes much less: 10 %. What will the level do this time?" },
  ] },
  dry: { label: "Feedwater is lost", load: 1, says: "Full power, and all is well.", then: [{ at: 4, set: { feed: "0" }, says: "All feedwater is lost. The turbine still takes 475 kg of steam a second." }] },
  broken: { label: "A tube breaks", load: 1, says: "Full power. One tube has just broken. Watch steam and feedwater, not only the level.", leaks: true },
  full: { label: "Full power, nothing wrong", load: 1, says: "The plant has been running at full power for hours. Change the load, or take the feedwater in hand." },
};
/** Seconds the bypass and the control get to answer before a note says what the two flows mean; and the height at which water runs into the steam pipe, m below the end of the table. */
const LATER = 120, SPILLS = 0.5;
function begin(values: Values, start: string): Run {
  const v = given(values), { load: first, leaks = false, says, then = [] } = STARTS[start] ?? STARTS.full!;
  let s = settled(v, first), steps = 0, due = 0, tripped: number | undefined, refill = false, cut = false, over = false, changed = 0, bead = 0, plan = [...then];
  const now = () => Math.round(steps * STEP * 10) / 10, { notes, happened, tell } = telling(now);
  const calm = moment(s, { demand: first, leaks: false, cut: false, refill: false }, v), rated = v.steam * v.ratio;
  if (Math.abs(calm.level - v.level) > 3 || Math.abs(calm.mean - wanted(first, v)) > 3) throw new Error(`The simulation cannot run: with these values\n  it would settle at a level of ${Math.round(calm.level)} %, and not at ${v.level} %`);
  let set: Settings = { demand: String(100 * first), feed: "auto", reactor: "on" };
  const inputs = (): Inputs => ({ demand: Number(set.demand) / 100, ...(set.feed === "auto" ? {} : { feed: Number(set.feed) / 100 }), ...(tripped === undefined ? {} : { tripped: now() - tripped }), leaks, cut, refill });
  let m = moment(s, inputs(), v), from = { level: m.level, mass: s.mass };
  happened(says);
  const trip = (why: string, grave: 1 | 2 = 2) => { tripped = now(); plan = []; set = { ...set, reactor: "off", demand: "0" }; happened(`${why} The reactor is shut down and the turbine stops. The fuel still gives some heat.`, grave); };
  /** Something is set, by a person or by the start: from here on the level is compared with now. */
  const turn = (change: Settings, text: string) => { set = { ...set, ...change }; changed = now(); from = { level: m.level, mass: s.mass }; for (const k of ["swell", "shrink"]) tell(k, false, String, 1); happened(text); };
  function watch() {
    const off = tripped !== undefined, rise = m.level - from.level, gain = s.mass - from.mass, soon = now() - changed < 90;
    if (!off && m.level < v.trip) trip(`The level is below ${v.trip} %.`);
    if (!cut && m.level > v.high) { cut = true; happened(`The level is above ${v.high} %. Feedwater is cut off, so that no water goes to the turbine with the steam.`, 2); if (tripped === undefined) trip("The turbine is stopped to save its blades."); }
    if (tripped === undefined && s.loop < v.lowLoop) trip("The pressure of the reactor's water is too low.");
    if (tripped !== undefined && !cut && m.mean < v.meanNone + 3.9) { cut = true; if (s.feed > 1) happened("The reactor's water is cool enough: main feedwater is shut off, and only auxiliary feedwater is left."); }
    const wants = tripped !== undefined && now() - tripped >= v.delay && m.level < (refill ? 50 : 45);
    if (wants !== refill) { refill = wants; happened(refill ? `Auxiliary feedwater starts, ${Math.round(v.auxiliary)} kg/s from a cold tank.` : "The level is back. Auxiliary feedwater is stopped."); }
    const tonnes = (Math.abs(gain) / 1000).toFixed(1), points = Math.round(Math.abs(rise));
    tell("swell", !off && !leaks && soon && rise > 5 && gain < -200, () => `Swell: the level is ${points} % higher, and yet there is ${tonnes} t less water inside. New bubbles between the tubes push water out to where the level is measured.`, 1);
    tell("shrink", !off && soon && rise < -5 && gain > 200, () => `Shrink: the level is ${points} % lower, and yet there is ${tonnes} t more water inside. Bubbles have vanished, and water has moved in between the tubes. Who adds much feedwater now has too much later.`, 1);
    tell("empty", m.level < 0, () => "The scale beside the vessel ends here: 0 % says no more. Read the level over the whole height.", 1);
    tell("full", m.level > 100, () => "The scale beside the vessel ends here: 100 % says no more.", 2);
    tell("bare", m.up < v.tall - 0.5 && tripped !== undefined, () => "Water no longer reaches the tops of the tubes. What is left still takes the heat of the fuel, while auxiliary feedwater comes.", 1);
    if (leaks) {
      tell("differs", now() >= LATER && tripped === undefined, () => `The level looks normal. But ${Math.round(m.steam - s.feed)} kg/s less feedwater goes in than steam comes out, and the radiation monitor at the steam pipe has its alarm: the rest comes from the reactor.`, 1);
      tell("injects", s.loop < v.injects, () => `The reactor's water is down to ${(s.loop / 1e6).toFixed(1)} MPa. Emergency injection pumps water into the loop. That keeps the pressure up, and so the leak goes on.`, 1);
      tell("fills", tripped !== undefined && m.leak > 5 && s.spare < 1 && s.feed < 1, () => "The level rises, and nobody feeds it: that is the reactor's water. In a plant the crew now shuts this generator off and brings the pressure of the loop down to that of the steam. This run cannot do that.", 1);
    }
    tell("relief", m.relief > 0, () => `Steam blows off into the open air${leaks ? ", with radioactivity from the reactor's water" : ": the pressure is too high"}.`, leaks ? 2 : 1);
    if (m.stands > v.heights.at(-1)! - SPILLS) { over = true; happened("Water runs into the steam pipe. The run ends here: nothing after this is calculated.", 2); }
  }
  function tick() {
    while (plan[0] && now() >= plan[0].at) { const next = plan.shift()!; turn(next.set, next.says); }
    s = step(s, inputs(), v); steps++; m = moment(s, inputs(), v); bead = (bead + v.beads * m.round / rated * STEP) % v.bead; watch();
  }
  watch();
  return {
    get time() { return now(); }, get settings() { return set; },
    cannot(id, option) {
      if (over) return "the run has ended"; if (id === "reactor") return option === "on" && tripped !== undefined ? "takes hours" : undefined;
      if (id === "demand") return tripped !== undefined ? "turbine stopped" : undefined; return id === "feed" && cut && option !== "auto" && option !== "0" ? "shut off" : undefined;
    },
    set(change) {
      for (const [id, option] of Object.entries(change)) {
        if (set[id] === option || !simulation.settings.find((x) => x.id === id)?.options.some((o) => o.id === option) || this.cannot(id, option)) continue;
        plan = plan.filter((x) => !(id in x.set));
        if (id === "reactor") { trip("Shut down by hand.", 1); continue; }
        turn({ [id]: option }, id === "demand" ? `Turbine load to ${option} %.` : option === "auto" ? "The control has the feedwater again." : option === "0" ? "Feedwater shut." : `Feedwater by hand: ${option} % of full flow.`);
      }
    },
    go(seconds) { due += seconds; while (due >= STEP - 1e-9 && !over) { tick(); due -= STEP; } },
    read() {
      const level = within(m.level, 0, 100), feed = s.feed + s.spare, warm = (heat: number) => line(heat, v.heats, v.warm), sinks = warm(s.down.reduce((a, x) => a + x, 0) / PARTS);
      return {
        level, water: s.mass / 1000, bubbles: m.bubbles * 100, steam: m.steam, feed, pressure: s.p / 1e6, wide: within(m.stands / height(100, v) * 100, 0, 100),
        pointer: level / 100 * v.gauge, beads: bead * 1000,
        hot: s.hot, bend: m.b.at + Math.sqrt(Math.max(0, (s.hot - m.b.at) * (m.back - m.b.at))), cold: s.cold, sinks, fed: feed > 1 ? warm((s.feed * feedHeat(Math.min(1, s.feed / v.steam), v) + s.spare * heatOf(v.auxiliaryAt, v)) / feed) : sinks,
      };
    },
    notes: () => notes,
  };
}

const KELVIN = { unit: "K", from: 480, to: 610, digits: 0, unseen: true } as const;
export const simulation: Simulation = {
  label: "The level that goes the wrong way",
  about: "The turbine takes more steam, and the level in the steam generator rises although water is being lost. Then it takes less, and the level falls. See why, then change the load or take the feedwater in hand yourself.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "Our own model of one steam generator with a quarter of its reactor. All four are taken to do the same; only the broken tube is in this one alone.",
    "Held against load steps of about ten percent, measured in a similar plant in 1976. The level first moves the same way in all six, and in five of them as far within 2 % of the range. In the sixth, from 58 to 71 %, it rises by 4.4 % here, and 0.9 were measured.",
    "When the turbine suddenly takes only a small part of the steam, the level falls by 14 % here, and 9 were measured. How fast the reactor follows was set with this one test in view, so its result proves little.",
    "After a shutdown the level falls to 4 % from full power, where 0 was measured, and to 8 % from half power, where 0 to 4 were measured: here it falls a little less than in the plant.",
    "All feedwater lost at full power: the level is at 20 % after 21 seconds here, and after about 27 in a published study.",
    "Its water at full power and its circulation at low power were fitted to published figures.",
    "Cold feedwater makes the level of a real one fall at first, mostly at low power. Here the level only stands still for a while: bubbles that are dragged down with the sinking water are not in it.",
    "The water between the tubes is one body with bubbles, not a flow in three dimensions. The hot and the cold side boil alike.",
    "The crew's work after a tube has broken is not in it: shutting this generator off, and bringing the pressure of the loop down.",
    "In the picture, the water surface follows the level down to 20 %; below that only the pointer beside the vessel goes on. The pale arrow is the level that is usually kept. The beads show which way the water goes round, not its real speed. Water colder than 480 K is drawn as blue as water of 480 K.",
  ],
  needs,
  settings: [
    choice("demand", "Turbine load", ...LOADS.map((x): [string, string] => [String(x), `${x} %`])),
    choice("feed", "Feedwater", ["auto", "Automatic"], ...HANDS.map((x): [string, string] => [String(x), x ? `${x} %` : "Shut"])),
    choice("reactor", "Reactor", ["on", "Running"], ["off", "Shut down"]),
  ],
  readings: [
    { id: "level", label: "Level, as on the scale", unit: "%", from: 0, to: 100, digits: 0, part: "level-taps", marks: [{ need: "high", label: "feed off" }, { need: "trip", label: "stop", low: true }] },
    { id: "water", label: "Water inside: no control room shows it", unit: "t", from: 30, to: 56, digits: 1, part: "shell" },
    { id: "bubbles", label: "Steam among the tubes, by volume", unit: "%", from: 0, to: 60, digits: 0, part: "tube-bundle" },
    { id: "steam", label: "Steam out", unit: "kg/s", from: 0, to: 600, digits: 0, part: "flow-restrictor" },
    { id: "feed", label: "Feedwater in", unit: "kg/s", from: 0, to: 600, digits: 0, part: "feed-ring" },
    { id: "pressure", label: "Steam pressure, absolute", unit: "MPa", from: 4, to: 9, digits: 2, part: "steam-dome" },
    { id: "wide", label: "Level over the whole height", unit: "%", from: 0, to: 100, digits: 0, part: "level-taps" },
    // what only the picture needs: the pointer, which takes the water surface with it; the beads; and how warm each water is
    { id: "pointer", label: "Pointer on the scale", unit: "m", from: 0, to: 14, digits: 1, joint: "J_pointer", unseen: true },
    { id: "beads", label: "Beads that go round with the water", unit: "mm", from: 0, to: 1200, digits: 0, joint: "J_beads", unseen: true },
    { id: "hot", label: "Reactor's water, coming in", ...KELVIN }, { id: "bend", label: "The same at the top of the tubes", ...KELVIN }, { id: "cold", label: "The same, going out", ...KELVIN },
    { id: "sinks", label: "Sinking water", ...KELVIN, from: 300 }, { id: "fed", label: "Feedwater", ...KELVIN, from: 300 },
  ],
  warmth: { what: "Water", unit: "K", from: 480, to: 610, of: [
    { by: "hot", parts: ["coolant:coolant_hot", "tube-bundle:tube_hot"] }, { by: "bend", parts: ["tube-bundle:tube_bend"] }, { by: "cold", parts: ["coolant:coolant_cold", "tube-bundle:tube_cold"] },
    { by: "sinks", parts: ["sinking_water:water_blue"] }, { by: "fed", parts: ["feed-ring:feed_steel"] },
  ] },
  starts: Object.entries(STARTS).map(([id, { label }]) => ({ id, label })),
  begin,
};
