// A vital battery in a blackout: equal cells in a row, so one cell is followed, and its acid in three places: in the pores of the plates,
// beside the plates, and over and under them. The plates take acid out of their pores; how fast more of it arrives decides how long the
// battery lasts. It reads no clock, no file and no default: all it knows arrives as values. SI units inside.
import { refused, type Need, type Note, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more });
const list = { as: "list" } as const, own = { own: true } as const;
const needs = {
  cells: n("cells", "count", 1, 400), empty: n("end-voltage", "V", 1, 800), charge: n("rated-charge", "A.h", 1, 3e4), current: n("rated-current", "A", 0.1, 5e3), warmth: n("room-temperature", "K", 293, 303),
  loads: n("load-current", "A", 0.1, 5e3, list), since: n("load-time", "s", 0, 4e5, list), measured: n("blackout-time", "s", 3600, 1e6), planned: n("blackout-time-planned", "s", 3600, 1e6),
  acid: n("cell/acid-volume", "m3", 1e-4, 1), full: n("cell/acid-density", "kg/m3", 1100, 1300), loss: n("cell/voltage-loss", "V", 1e-4, 1),
  open: n("voltage-by-strength", "V", -5, 5, { ...own, ...list }), share: n("mass-fraction", "1", 0, 0.6, { ...own, ...list }), dense: n("density", "kg/m3", 990, 1500, { ...own, ...list }),
  pores: n("share-in-plates", "1", 0.05, 0.6, own), around: n("share-around", "1", 0.05, 0.8, own), toPlates: n("exchange-plates", "kg/s", 1e-5, 1, own), toBeside: n("exchange-around", "kg/s", 1e-6, 1, own), thin: n("acid-share-of-loss", "1", 0, 1, own),
} satisfies Record<string, Need>;
type Lists = "loads" | "since" | "open" | "share" | "dense";
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Nature's own numbers: the charge of a mole of electrons (C), and the mass of a mole of sulphuric acid and of water (kg). For each
 *  electron that flows the plates take up one molecule of acid, and one of water is made. */
const MOLE = 96485.33, ACID = 0.098079 / MOLE, WATER = 0.018015 / MOLE;
/** Seconds a step takes; and one of those that look ahead, where a little less exact will do. */
const STEP = 10, AHEAD = 120;

/** y at x on a curve: straight between its points and beyond them. */
function at(x: number, xs: readonly number[], ys: readonly number[]): number {
  let i = 1; while (i < xs.length - 1 && xs[i]! < x) i++;
  return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!);
}
/** Voltage of a cell without a load, when the acid in its plates has this share of pure acid. */
export function open(share: number, v: V): number {
  const l = Math.log10(Math.max(share, 1e-9) / (1 - share) / 0.098079), at = Math.max(l, -1); let y = 0, slope = 0;
  for (let i = v.open.length - 1; i >= 0; i--) { slope = slope * at + y; y = y * at + v.open[i]!; }
  return y + slope * (l - at);
}

/** One cell. Pure acid, and all that is liquid, in the pores of the plates, beside the plates, and over and under them: kg. Charge and
 *  energy it has given since it was full: C, J. */
export interface State { acid: [number, number, number]; liquid: [number, number, number]; given: number; energy: number }
export const full = (v: V): State => {
  const all = v.acid * v.full, share = at(v.full, v.dense, v.share), liquid: State["liquid"] = [all * v.pores, all * (1 - v.pores - v.around), all * v.around];
  return { liquid, acid: liquid.map((x) => x * share) as State["acid"], given: 0, energy: 0 };
};
/** Voltage of one cell at this current. */
export function volts(s: State, amps: number, v: V): number {
  const share = Math.max(1e-6, s.acid[0] / s.liquid[0]), thinner = at(v.full, v.dense, v.share) * v.full / (share * at(share, v.share, v.dense));
  return open(share, v) - amps * v.loss / 100 * (1 - v.thin + v.thin * thinner);
}
/** Density of its acid, as it would be well mixed. */
export const density = (s: State, v: V) => at((s.acid[0] + s.acid[1] + s.acid[2]) / (s.liquid[0] + s.liquid[1] + s.liquid[2]), v.share, v.dense);
/** So many seconds on. */
export function step(s: State, amps: number, v: V, dt = STEP): State {
  const [a, b, c] = s.acid, [p, q, r] = s.liquid, into = v.toPlates * (b / q - a / p) * dt, up = v.toBeside * (c / r - b / q) * dt, flows = amps * dt;
  return { acid: [a + into - ACID * flows, b + up - into, c - up], liquid: [p + into + (WATER - ACID) * flows, q + up - into, r - up], given: s.given + flows, energy: s.energy + volts(s, amps, v) * flows };
}
/** Seconds until its voltage is down to the lowest at this current; 0 if it is already. It looks no further than `most`. */
export function lasts(from: State, amps: number, v: V, dt = AHEAD, most = Infinity): number {
  const end = v.empty / v.cells; let s = from, t = 0, now = volts(s, amps, v);
  while (now > end && t < most) { const was = now; s = step(s, amps, v, dt); now = s.acid[0] > 0 ? volts(s, amps, v) : 0; t += now > end ? dt : dt * (was - end) / (was - now); }
  return t;
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.share.length !== v.dense.length) wrong.push(`density has ${v.dense.length} points and mass-fraction ${v.share.length}`);
    for (const k of ["share", "dense"] as const) if (v[k].some((x, i, all) => i > 0 && x <= all[i - 1]!)) wrong.push(`${needs[k].fact} does not rise from point to point`);
    if (v.full > v.dense.at(-1)!) wrong.push("density: the table of acid has to reach to that of a charged cell");
    if (v.loads.length !== 2 || v.loads[1]! >= v.loads[0]!) wrong.push("load-current: all the loads, and then the smaller current of those that are needed, are wanted");
    if (v.since.length !== 2 || v.since[0] !== 0) wrong.push("load-time: 0, and when loads are switched off, are wanted");
    if (v.pores + v.around > 0.95) wrong.push("share-in-plates and share-around leave no acid beside the plates");
  }
  if (!wrong.length) {
    const s = full(v), quickest = v.toPlates * (1 / s.liquid[0] + 1 / s.liquid[1]) + v.toBeside * (1 / s.liquid[1] + 1 / s.liquid[2]);
    if (quickest * AHEAD > 0.5) wrong.push(`with these values the acid changes within ${Math.round(1 / quickest)} s, too quick for steps of ${AHEAD} s`);
    else {
      const gives = lasts(s, v.current, v) * v.current / 3600;
      if (Math.abs(gives / v.charge - 1) > 0.1) wrong.push(`at its rated current it would give ${Math.round(gives)} A.h, and not its rated ${Math.round(v.charge)} A.h`);
    }
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return v;
}

/** "14.9 h", "48 min". */
const long = (t: number) => t < 5940 ? `${Math.round(t / 60)} min` : `${(t / 3600).toFixed(1)} h`;
function begin(values: Values, start: string): Run {
  const v = given(values), amps = (loads: string) => loads === "all" ? v.loads[0]! : loads === "needed" ? v.loads[1]! : 0, whole = (x: number) => Math.round(x).toLocaleString("en-GB");
  // a run that begins later has had all its loads on until then
  const before = start === "shed" ? v.since[1]! : 0; let s = full(v), steps = 0, due = 0; for (let t = 0; t < before; t += STEP) s = step(s, v.loads[0]!, v);
  let set: Settings = { loads: start === "shed" ? "needed" : "all" }; const now = () => steps * STEP, notes: Note[] = []; let hour: Note | undefined;
  const happened = (text: string, grave?: 1 | 2) => { notes.push({ t: now(), text, ...(grave ? { grave } : {}) }); }, left = (loads: string) => lasts(s, amps(loads), v), can = (loads: string) => !amps(loads) || volts(s, amps(loads), v) > v.empty / v.cells;
  // the model's hours beside those measured and those the plant planned with, the same loads in all three
  const others = `a new battery with these loads, the needed ones from ${long(v.since[1]!)} on, measured ${long(v.measured)}, and the plant they come from planned with ${long(v.planned)}`;
  const compared = () => ` With the needed loads that is ${long(before + now() + left("needed"))} in all by this model; ${others}.`;
  happened(start === "shed" ? `The blackout began ${long(before)} ago, with all loads on. Now only the needed ones are. The battery lasts another ${long(left("needed"))}; a measured one lasted ${long(v.measured - before)}.${compared()}`
    : `Every other supply is gone, and the battery carries all loads. Like this it lasts ${long(left("all"))}. Loads can be switched off. In all, ${others}.`);
  function watch() {
    const a = amps(set.loads!);
    if (a && volts(s, a, v) <= v.empty / v.cells) {
      const other = set.loads === "all" ? left("needed") : 0; set = { loads: "none" };
      happened(`The lowest voltage, ${whole(v.empty)} V, is reached ${long(before + now())} after the blackout began. The battery has given ${whole(s.given / 3600)} A.h and ${whole(s.energy * v.cells / 3.6e6)} kWh. The loads are switched off here, as in the tests.${other > 600 ? ` The needed ones alone would last another ${long(other)} by this model, though no test went on below this limit.` : ""}`, 2);
    }
    // looked at once a minute, and no further than the hour
    if (steps % 6 === 0 || set.loads === "none") { const short = set.loads !== "none" && lasts(s, amps(set.loads!), v, AHEAD, 3600) < 3600; if (short && !hour) notes.push(hour = { t: now(), text: "Less than an hour left with these loads.", grave: 1 }); else if (!short && hour) { hour.over = now(); hour = undefined; } }
  }
  let read: { at: number; is: Record<string, number> } | undefined;
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "loads" && !can(option) ? "too empty for that" : undefined,
    set(change) {
      const was = set.loads, to = change.loads ?? was!; if (to === was || !can(to)) return; set = { loads: to };
      happened(to === "needed" ? `Only the needed loads are on. The battery lasts another ${long(left("needed"))}; with all of them on it would be ${long(left("all"))}.${compared()}`
        : to === "all" ? `All loads are on. The battery lasts another ${long(left("all"))}; with the needed ones alone it would be ${long(left("needed"))}.${compared()}`
        : "No load: the instruments, controls and breakers it feeds are dead. The voltage rises: a part at once, because nothing is lost in the resistance any more, and the rest slowly, as acid from around the plates gets into their pores. No charge is added, but more of what is there can be used.");
      watch(); read = undefined;
    },
    go(seconds) { for (due += seconds; due >= STEP - 1e-6; due -= STEP) { s = step(s, amps(set.loads!), v); steps++; watch(); } },
    read() {
      // what lies ahead is the same until the next step
      if (read?.at !== steps) { const all = left("all"), needed = left("needed"); read = { at: steps, is: { voltage: volts(s, amps(set.loads!), v) * v.cells, current: amps(set.loads!), left: (set.loads === "all" ? all * v.loads[0]! : needed * v.loads[1]!) / 3600, density: density(s, v), all: all / 3600, needed: needed / 3600 } }; }
      return read.is;
    },
  };
}

export const simulation: Simulation = {
  label: "Run a blackout",
  about: "Every other supply is gone. Switch loads off, sooner or later, and watch how long the battery lasts.",
  note: "For understanding, not for deciding how long a real plant can last.",
  misses: [
    "A new battery, fully charged, at 25 °C, with all cells equal. An old, cold or half charged one gives less, and the weakest cell decides.",
    "The loads draw the same current all the time. Many real ones draw more as the voltage falls, and pumps and breakers draw a lot for a moment when they start.",
    "It is right for loads that last an hour or longer. What happens within minutes at very large currents is not in it.",
    "It is a little hopeful: held against nine measured runs of 12 to 68 hours with the same type of cell, it lasts too long in eight of them, by 1 to 9 %.",
    "The limit is the voltage at which those tests stopped. Many plants need a higher one, and then the battery lasts less long.",
    "The acid's density is that of well mixed acid. In a real cell it is lower in the plates and higher at the bottom.",
    "How much charge is left depends on how fast it is taken. With no load it is counted as for the needed loads.",
    "Charging is not in it: no measurement of it was found. Below the lowest voltage nothing was measured, so the loads go off there.",
  ],
  needs,
  settings: [{ id: "loads", label: "Loads", options: [{ id: "all", label: "All" }, { id: "needed", label: "Needed" }, { id: "none", label: "None" }] }],
  readings: [
    { id: "voltage", label: "Battery voltage", unit: "V", from: 100, to: 125, digits: 1, part: "terminal-plates", marks: [{ need: "empty", label: "limit", low: true }] },
    { id: "current", label: "Current", unit: "A", from: 0, to: 120, digits: 0, part: "row-cables" },
    { id: "left", label: "Charge left at this load", unit: "A.h", from: 0, to: 2000, digits: 0, part: "cell/positive-plates" },
    { id: "density", label: "Density of the acid", unit: "kg/m3", from: 1000, to: 1240, digits: 0, part: "cell/acid" },
    { id: "all", label: "Lasts with all loads", unit: "h", from: 0, to: 16, digits: 1 },
    { id: "needed", label: "Lasts with the needed loads", unit: "h", from: 0, to: 60, digits: 1 },
  ],
  speeds: [3600, 600, 60],
  starts: [{ id: "blackout", label: "Blackout" }, { id: "shed", label: "Loads shed" }],
  begin,
};
