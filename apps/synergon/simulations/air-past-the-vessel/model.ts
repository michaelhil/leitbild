// Air past the vessel. All power is lost, no water comes to the steam generators any more, and only air that rises by itself along the vessel carries heat away. The lead is one lump
// here: it warms while the core makes more heat than the air takes, and cools afterwards. It reads no clock, no file and no default: all it knows arrives as values. SI units inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { LIST, OWN, choice, need, telling, uneven } from "../plant-run.ts";

const needs = {
  // the building
  usual: need("heat-by-air", "W", 1e4, 1e8),
  // what holds the heat
  lead: need("lead-mass", "kg", 1e4, 1e7, OWN), holds: need("lead-heat", "kJ/(kg.K)", .1, .2, OWN), steel: need("steel-heat", "kJ/K", 0, 1e6, OWN), melts: need("melting-heat", "J/kg", 1e4, 5e4, OWN), freezing: need("freezing", "K", 500, 700, OWN),
  // what the core still makes
  power: need("power", "W", 1e6, 1e10, OWN), at: need("decay-at", "s", 1, 1e8, LIST), share: need("decay-share", "1", 1e-5, .1, LIST),
  atPower: need("lead-at-power", "K", 600, 1000, OWN), kept: need("lead-kept", "K", 600, 1000, OWN), later: need("later", "s", 0, 1e7, OWN),
  // the air
  hotter: need("heat-hotter", "W", 1e4, 1e8, OWN), rise: need("air-rise", "dK", 10, 400, OWN), drop: need("wall-drop", "K/MW", 0, 200, OWN), leaks: need("leaks", "1", 0, .5, OWN), wide: need("stack-inside", "m", .2, 10, OWN),
  cold: need("too-cold", "K", 600, 900, OWN), hot: need("too-hot", "K", 700, 1300, OWN),
} satisfies Record<string, Need>;
type Lists = "at" | "share";
export type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes; how many times faster than life it runs: ten days pass in four minutes at the first. */
const STEP = 60, SPEEDS = [3600, 14400, 600] as const;
const C0 = 273.15, CP_AIR = 1007, R_AIR = 287, ROOM = 101325;
/** The two points the law of the wall is laid through: the wall's temperature at each, and the air outside it holds for, K. */
const POINT = [420 + C0, 550 + C0] as const, STANDARD = 15 + C0;
const OUTSIDE: Record<string, number> = { mild: STANDARD, frost: -20 + C0, heat: 35 + C0 }, OPEN: Record<string, number> = { open: 1, half: .5, shut: 0 };

/** Decay heat as a share of full power, between the points of the table on straight lines of its logarithms, and beyond the last one on along the last. */
export function decay(v: Pick<V, "at" | "share">, seconds: number): number {
  const s = Math.max(seconds, v.at[0]!); let i = 1; while (i < v.at.length - 1 && v.at[i]! < s) i++;
  return v.share[i - 1]! * (s / v.at[i - 1]!) ** (Math.log(v.share[i]! / v.share[i - 1]!) / Math.log(v.at[i]! / v.at[i - 1]!));
}
/** Heat that all the lead and the steel in it take for each kelvin, J/K. */
export const storeOf = (v: Pick<V, "lead" | "holds" | "steel">) => (v.lead * v.holds + v.steel) * 1000;
/** What the air takes from the vessel. The stack pulls with the root of the air's rise in temperature, so what the air can carry grows with that rise; what the wall gives falls with it.
 *  The rise is where both agree. `damper`: share that is open. */
export function air(v: V, lead: number, outside: number, damper: number) {
  const open = v.leaks + (1 - v.leaks) * damper, gap = POINT[0] - STANDARD - v.rise / 2, k = v.hotter / v.usual, power = Math.log(k) / Math.log((POINT[1] - STANDARD - v.rise * k ** (2 / 3) / 2) / gap);
  const carried = (rise: number) => v.usual * open * STANDARD / outside * (rise / v.rise) ** 1.5, given = (rise: number, wall: number) => v.usual * (Math.max(0, wall - outside - rise / 2) / gap) ** power;
  let lo = 0, hi = Math.max(1e-3, lead - outside);
  for (let n = 0; n < 32; n++) { const m = (lo + hi) / 2, heat = carried(m); if (heat < given(m, lead - v.drop * heat / 1e6)) lo = m; else hi = m; }
  const rise = (lo + hi) / 2, heat = carried(rise), flow = heat / (CP_AIR * rise), leaves = outside + rise;
  return { heat, flow, leaves, speed: flow * R_AIR * leaves / ROOM / (Math.PI / 4 * v.wide ** 2) };
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ [needs.at.fact]: v.at, [needs.share.fact]: v.share }));
    if (v.hotter <= v.usual) wrong.push(`${needs.hotter.fact}: a hotter wall gives more heat than ${needs.usual.fact}`);
    if (!(v.freezing < v.cold && v.cold < v.kept && v.atPower < v.hot)) wrong.push(`${needs.freezing.fact}, ${needs.cold.fact}, ${needs.kept.fact} and ${needs.hot.fact} have to rise in this order`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

function begin(values: Values, start: string): Run {
  const v = given(values), since = start === "later" ? v.later : 0, store = storeOf(v);
  let set: Settings = { dampers: "open", outside: "mild" }, steps = 0, due = 0, t = since ? v.kept : v.atPower, frozen = 0, top = t, turned = false;
  const now = () => steps * STEP, { notes, happened, tell } = telling(now), draught = () => air(v, t, OUTSIDE[set.outside as string]!, OPEN[set.dampers as string]!), made = () => v.power * decay(v, since + now());
  const said = (k: number) => `${Math.round(k - C0)} °C`; let out = draught();

  function tick() {
    out = draught(); const more = (made() - out.heat) * STEP;
    // lead that has begun to freeze keeps its temperature until all of it is solid, and again until all has melted
    if (t <= v.freezing && (more < 0 ? frozen < 1 : frozen > 0)) { frozen = Math.min(1, Math.max(0, frozen - more / (v.lead * v.melts))); t = v.freezing; }
    else { const next = t + more / store; t = (t - v.freezing) * (next - v.freezing) < 0 ? v.freezing : next; }
    steps++;
    if (t > top) { top = t; turned = false; } else if (!turned && top - t > .5 && now() > 3600) { turned = true; happened(`The lead was hottest at ${said(top)}. From here on the air takes more than the core makes.`); }
    tell("hot", t > v.hot, () => `The lead has passed ${said(v.hot)}. The cladding round the fuel is not made for much more.`, 2);
    tell("cold", t < v.cold && frozen === 0, () => `The lead is below ${said(v.cold)}, some ${Math.round(v.cold - v.freezing)} K above freezing. It is time to close the dampers.`, 1);
    tell("frozen", frozen > 0, () => "Lead begins to freeze. In truth it starts on the outer wall, where it is coldest.", 2);
  }
  happened(since ? "Three days after the shutdown all power is lost. The lead has 400 °C, and only air cools it now." : "All power is lost. The rods fall in, the pumps run down, and no water comes to the steam generators.", 1);
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(change) {
      const was = set, next = { ...set, ...change } as Settings; set = next;
      if (was.dampers !== next.dampers) happened(next.dampers === "open" ? "The dampers are wound open." : next.dampers === "half" ? "The dampers are wound half shut." : "The dampers are wound shut. A little air still gets past them.");
      if (was.outside !== next.outside) happened(`The air outside has ${said(OUTSIDE[next.outside as string]!)} now.`);
      out = draught();
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(t + frozen)) throw new Error("the simulation lost its numbers");
    },
    read: () => ({ lead: t, made: made() / 1e6, taken: out.heat / 1e6, leaves: out.leaves, flow: out.flow, speed: out.speed, frozen: 100 * frozen }),
  };
}

export const simulation: Simulation = {
  label: "Only air cools it",
  about: "All power is lost. No pump runs and no water comes, but the core goes on making heat. Air falls down to the pit, warms up along the vessel and rises through the stack, by itself. For half a day the core makes more than the air can take, and the lead gets warmer. Then it turns, and after some days there is another danger: the lead gets too cold and freezes. Wind the dampers so that it stays between the two.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "All the lead has one temperature here. In truth the lead above the core is hotter and the outer wall colder, so it begins to freeze there earlier.",
    "How much heat the air takes is the plant simulation's own choice. Estimates run from 0.4 to 1.3 megawatts at 420 °C, and that is the least certain thing here.",
    "Heat that goes into the concrete, and through the lid, is left out. So is wind, which can help the draught or hinder it.",
    "The electric heaters stay off, for there is no power. With power they would keep the lead from freezing.",
    "Above about 700 °C the numbers go on, but steel would no longer be what it was.",
  ],
  needs,
  settings: [
    choice("dampers", "Air dampers", ["open", "Open"], ["half", "Half open"], ["shut", "Shut"]),
    choice("outside", "Air outside", ["mild", "15 °C"], ["frost", "−20 °C"], ["heat", "35 °C"]),
  ],
  readings: [
    { id: "lead", label: "Lead in the vessel", unit: "K", from: 573.15, to: 923.15, end: 1323.15, digits: 0, marks: [{ need: "hot", label: "cladding hot" }] },
    { id: "made", label: "Heat the core still makes", unit: "MW", from: 0, to: 2, digits: 2 },
    { id: "taken", label: "Heat the air takes", unit: "MW", from: 0, to: 2, digits: 2 },
    { id: "leaves", label: "Air that leaves the stack", unit: "K", from: 253.15, to: 553.15, digits: 0 },
    { id: "flow", label: "Air past the vessel", unit: "kg/s", from: 0, to: 10, digits: 1 },
    { id: "speed", label: "Air in the stack", unit: "m/s", from: 0, to: 8, digits: 1 },
    { id: "frozen", label: "Lead that is frozen", unit: "%", from: 0, to: 100, digits: 0 },
  ],
  speeds: SPEEDS,
  starts: [{ id: "power", label: "At full power" }, { id: "later", label: "Third day" }],
  begin,
};
