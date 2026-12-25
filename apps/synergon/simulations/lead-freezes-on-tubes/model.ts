// Feedwater that has lost its heating enters a steam generator that stands in lead. Lead freezes on the tubes that the water reaches first and shuts the way between them,
// while the lead that leaves is still far from freezing. The laws are those of LFR-01's own calculation, written again: ten pieces along the tubes, each with its
// lead, its tube metal and the lead frozen on it, and the water going the other way inside, warmed, boiled and heated on. The water keeps its own mass and warmth; the pressure of the steam is held.
// It reads no clock, no file and no default: all it knows arrives as values. Inside: kg, s, kJ, kW, m, and degrees Celsius.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the unit
  flow: n("lead-flow", "kg/s", 1, 1e5), feed: n("feed-flow", "kg/s", .01, 1e4), leadIn: n("lead-in-temperature", "K", 601, 1200), feedHot: n("feedwater-temperature", "K", 280, 623), feedCold: n("cold-feedwater", "K", 280, 623),
  area: n("area", "m2", 1, 1e4), tubes: n("tubes", "count", 1, 1e5), long: n("tube-length", "m", .5, 500), across: n("tube-outside", "m", .003, .1), bore: n("tube-inside", "m", .001, .1), spacing: n("tube-spacing", "m", .004, .3), fouling: n("fouling-loss", "dK", 0, 50),
  freezes: n("freezes-at", "K", 550, 700), melting: n("melting-heat", "kJ", 1e3, 1e6), crust: n("crust-conductance", "W/(m2.K)", 1e3, 1e6), notice: n("lead-notice", "K", 601, 900), action: n("lead-action", "K", 601, 900), tubeAlarm: n("tube-alarm", "K", 500, 900), rated: n("heat", "MW", .1, 1e4),
  // what the calculation takes beside them
  shares: n("area-shares", "1", .001, .5, LIST), turn: n("one-turn", "count", 1, 9, own), lead: n("lead-between", "kg", 100, 1e6, own), leadTakes: n("lead-takes", "kJ/kg", 5, 50, own), density: n("lead-density", "kg/m3", 9e3, 1.2e4, own), metal: n("metal-takes", "MJ/K", .01, 100, own),
  still: n("film-still", "W/(m2.K)", 100, 1e5, own), moving: n("film-moving", "W/(m2.K)", 100, 1e5, own), power: n("film-power", "1", .1, 1.5, own), wall: n("wall-conducts", "W/(m2.K)", 1e3, 1e6, own),
  warming: n("water-film", "W/(m2.K)", 1e3, 1e6, own), boiling: n("boiling-film", "W/(m2.K)", 1e4, 1e7, own), dried: n("dried-film", "W/(m2.K)", 1e3, 1e6, own), steamAt: n("steam-film-at", "K", 600, 1100, LIST), steam: n("steam-film", "W/(m2.K)", 1e3, 1e5, LIST),
  h: n("water-heat", "kJ/kg", 0, 5e3, LIST), t: n("water-temperature", "K", 270, 1300, LIST), dense: n("water-density", "kg/m3", 1, 1200, LIST), h0: n("boils-from", "kJ/kg", 100, 2100, own), h1: n("boils-to", "kJ/kg", 2000, 3e3, own),
  shuts: n("valve-shuts", "s", .1, 60, own), refill: n("refill-time", "s", 1, 3600), changes: n("load-changes", "s", 1, 3600, own),
  // what only the picture needs
  beads: n("bead-speed", "m/s", .001, 5, own), step: n("bead-step", "m", .01, 1, own), hidden: n("crust-hidden", "mm", 0, 50, own), slope: n("crust-slope", "mm", .1, 100, own), thin: n("crust-thin", "mm", .1, 100, own), full: n("crust-full", "mm", .1, 100, own),
} satisfies Record<string, Need>;
type Lists = "shares" | "steamAt" | "steam" | "h" | "t" | "dense";
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

const STEP = .1, PLACES = 5, ZERO = 273.15, LEAST = .002;
/** Seconds of quiet running before the feedwater of a start goes cold: at the first speed about four seconds of the visitor's time. */
export const BEFORE = 20;

/** What the values come to, once for a run. */
function made(v: V) {
  const ri = v.across / 2, cells = v.shares.length, reach2 = ri ** 2 + v.lead / v.density / (Math.PI * v.tubes * v.long), touch = v.spacing / 2;
  /** Radius of the crust on the tubes of a piece when so much of its lead is solid, m. */
  const radius = (share: number) => Math.sqrt(ri ** 2 + share * (reach2 - ri ** 2));
  return {
    cells, ri, radius, room: v.dense.map((x) => 1 / x), m3: Math.PI / 4 * v.bore ** 2 * v.tubes * v.long, holds: v.leadTakes / 100, touch,
    /** What is left of the gap between two tubes; a last sliver stays, so that a shut unit lets through next to nothing and not nothing. */
    gap: (share: number) => Math.max(LEAST, 1 - (radius(share) - ri) / (touch - ri)),
    /** How a crust keeps heat back, m2 K/W on the tube's own surface. The stated value is for 1 mm. */
    crust: (share: number) => ri * Math.log(radius(share) / ri) / (v.crust / 1000),
    film: (part: number) => 1 / (v.still + v.moving * part ** v.power),
    steam: (t: number) => t <= v.steamAt[0]! ? 1 / v.steam[0]! : t >= v.steamAt.at(-1)! ? 1 / v.steam.at(-1)! : line(t, v.steamAt, v.steam.map((x) => 1 / x)),
  };
}
type Made = ReturnType<typeof made>;
/** Lead to clean, bare tubes, W/(m2 K), at a share of full flow. */
export const leadFilm = (v: V, part: number) => 1 / made(v).film(part);

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ "water-heat": v.h, "water-temperature": v.t, "water-density": v.dense }), ...uneven({ "steam-film-at": v.steamAt, "steam-film": v.steam }));
    const all = v.shares.reduce((a, b) => a + b, 0); if (Math.abs(all - 1) > 1e-6) wrong.push(`area-shares: the pieces of a tube have to add up to 1, and make ${all.toFixed(3)}`);
    if (v.across >= v.spacing) wrong.push("tube-spacing: the tubes would touch each other");
    if (v.h0 >= v.h1) wrong.push("boils-from: water has to begin to boil before it has boiled away");
    if (v.leadIn <= v.freezes) wrong.push("lead-in-temperature: the lead that comes in would be solid");
    if (v.turn >= v.shares.length) wrong.push("one-turn: there are not so many pieces");
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** The unit as it stands: per piece, from the feedwater on, its lead and its metal, K, and the frozen lead, kg; and per place in the tubes the heat of its water, kJ/kg. */
interface Unit { lead: number[]; metal: number[]; frozen: number[]; water: number[]; out: number; steam: number; heat: number }

/** How much of its turn of the spirals is open to the lead, for each piece. The first few lie side by side on the outermost turn: where one is shut, the lead goes round it. */
function open(v: V, m: Made, frozen: readonly number[]): number[] {
  const own = frozen.map((kg, i) => m.gap(kg / (v.lead * v.shares[i]!))), first = own.slice(0, v.turn), whole = v.shares.slice(0, v.turn).reduce((a, b) => a + b, 0), mean = first.reduce((s, x, i) => s + x * v.shares[i]!, 0) / whole;
  return own.map((x, i) => i < v.turn ? mean : x);
}
/** Lead against the way of the water, from the innermost piece outwards: what it gives to each piece's metal, kW, and what freezes or melts on the way. */
function lead(v: V, m: Made, u: Unit, part: number): number[] {
  const gives = u.lead.map(() => 0), ways = open(v, m, u.frozen), carries = v.flow * part * m.holds, dirt = v.fouling / 1e5, half = 1 / v.wall / 2; let coming = v.leadIn;
  for (let i = m.cells - 1; i >= 0; i--) {
    const m2 = v.area * v.shares[i]! / 1000, kg = v.lead * v.shares[i]!, keeps = kg * m.holds / STEP, share = u.frozen[i]! / kg, layer = m.crust(share);
    const outside = m.film(part / ways[i]!) * m.ri / m.radius(share) + dirt, meets = (r: number, other: number) => { const k = m2 / r, t = (keeps * u.lead[i]! + carries * coming + k * other) / (keeps + carries + k); return { t, kw: k * (t - other) }; };
    const bare = meets(outside + half, u.metal[i]!);
    if (share === 0 && bare.t - bare.kw * outside / m2 >= v.freezes) { u.lead[i] = coming = bare.t; gives[i] = bare.kw; continue; }
    const passes = m2 / (layer + half);
    if (share >= 1 && u.lead[i]! < v.freezes) {
      // all of it is solid: it only cools or warms, until it can melt; the trickle that still finds a way leaves at the freezing point
      const t = (keeps * u.lead[i]! + carries * (coming - v.freezes) + passes * u.metal[i]!) / (keeps + passes), melts = Math.min(kg, Math.max(0, t - v.freezes) * keeps * STEP / (v.melting / 1000));
      u.frozen[i] = kg - melts; u.lead[i] = t - melts * v.melting / 1000 / (keeps * STEP); gives[i] = passes * (t - u.metal[i]!); coming = v.freezes; continue;
    }
    // the lead gives its heat to the face of the crust, which is as warm as freezing lead; what the crust passes on beyond that comes from freezing more
    const face = meets(outside, v.freezes), passed = passes * (v.freezes - u.metal[i]!), wish = u.frozen[i]! + (passed - face.kw) * STEP / (v.melting / 1000), now = Math.min(kg, Math.max(0, wish)), from = (now - u.frozen[i]!) * v.melting / 1000 / STEP, cools = wish > kg ? passed - face.kw - from : 0;
    u.frozen[i] = now; u.lead[i] = face.t - cools / keeps; gives[i] = face.kw + from + cools; coming = face.t;
  }
  u.out = coming; return gives;
}
/** Resistance between the water and its wall, m2 K/W: warming, boiling, drying out, steam, each blending into the next. `slow`: how much a smaller flow adds. */
function inside(v: V, m: Made, h: number, t: number, slow: number): number {
  const x = (h - v.h0) / (v.h1 - v.h0), warming = slow / v.warming, boils = 1 / v.boiling, dried = 1 / v.dried, first = 1 / v.steam[0]!, mix = (a: number, b: number, q: number) => a + (b - a) * q;
  return x < -.1 ? warming : x < 0 ? mix(warming, boils, 1 + x / .1) : x < .5 ? boils : x < .7 ? mix(boils, dried * slow, (x - .5) / .2) : x < 1 ? mix(dried, first, (x - .7) / .3) * slow : m.steam(t) * slow;
}
/** The water one step on, place by place from the feedwater on: what comes in, what the metal gives, what the place can hold. The rest goes on to the next one. What each piece gets, kW. */
function water(v: V, m: Made, u: Unit, feed: number, hIn: number): number[] {
  const half = 1 / v.wall / 2, at = (h: number) => line(h, v.h, v.t), was = [...u.water], gets = u.metal.map(() => 0); let flow = feed * v.feed, heat = flow * hIn, slow = 1;
  for (let k = 0; k < was.length; k++) {
    const i = Math.floor(k / PLACES), share = v.shares[i]! / PLACES, m2 = v.area * share / 1000, metal = u.metal[i]!, m3 = m.m3 * share, h0 = was[k]!, kg = m3 / line(h0, v.h, m.room); if (k % PLACES === 0) slow = Math.max(.01, Math.abs(flow) / v.feed) ** -.8;
    // water that cools draws together, and may take some back from the place after it
    let back = Math.max(0, -flow), leaves = 0, h = h0, now = kg;
    for (let round = 0; round < 4; round++) {
      const through = Math.max(.01 * kg, kg + STEP * (flow + back)), has = kg * h0 + STEP * (heat + back * (was[k + 1] ?? h0)), miss = (h: number) => { const t = at(h); return through * h - has - STEP * m2 / (inside(v, m, h, t, slow) + half) * (metal - t); };
      let a = v.h[0]!, b = v.h.at(-1)!, fa = miss(a), fb = miss(b); if (fa > 0 || fb < 0) throw new Error("the water in the tubes left the table of water and steam");
      for (let n = 0; n < 80 && b - a > 1e-6; n++) { h = n % 3 === 2 ? (a + b) / 2 : b - fb * (b - a) / (fb - fa); const f = miss(h); if (f < 0) { a = h; fa = f; } else { b = h; fb = f; } if (Math.abs(f) < 1e-7) break; }
      now = m3 / line(h, v.h, m.room); leaves = flow - (now - kg) / STEP; const again = Math.max(0, -leaves); if (Math.abs(again - back) < 1e-6) break; back = again;
    }
    const t = at(h), kw = m2 / (inside(v, m, h, t, slow) + half) * (metal - t); gets[i] = gets[i]! + kw;
    // what goes on is what is left over, so that no heat is lost whatever the search has left
    heat += kw + (kg * h0 - now * h) / STEP; flow = leaves; u.water[k] = h;
  }
  u.steam = at(u.water.at(-1)!); return gets;
}

const toward = (x: number, to: number, by: number) => x < to ? Math.min(to, x + by) : Math.max(to, x - by);
const LOADS: Record<string, number> = { full: 1, half: .5 };

function begin(values: Values, start: string): Run {
  const v = given(values), m = made(v), heatOf = (t: number) => line(t, v.t, v.h), temps: Record<string, number> = { hot: v.feedHot, cold: v.feedCold }, C = (k: number) => Math.round(k - ZERO);
  let set: Settings = { load: "half", feedwater: "hot", valve: "open" }, steps = 0, due = 0, bead = 0, waits: number = BEFORE, most = 0;
  const goes: Settings = start === "shut" ? { valve: "shut" } : { feedwater: "cold" };
  let load = LOADS[set.load!]!, valve = 1;
  const u: Unit = { lead: v.shares.map((_, i) => ZERO + 420 + 13 * i), metal: v.shares.map((_, i) => ZERO + 390 + 14 * i), frozen: v.shares.map(() => 0), water: Array.from({ length: PLACES * v.shares.length }, (_, k) => 1600 + 1750 * k / PLACES / v.shares.length), out: v.leadIn, steam: v.leadIn, heat: 0 };
  const calculate = () => {
    const gives = lead(v, m, u, load), takes = water(v, m, u, load * valve, heatOf(temps[set.feedwater!]!)); u.heat = gives.reduce((a, b) => a + b, 0);
    u.metal.forEach((_, i) => { u.metal[i] = u.metal[i]! + STEP * (gives[i]! - takes[i]!) / (v.metal * 1000 * v.shares[i]!); });
  };
  for (let i = 0; i < 1500; i++) calculate();
  const time = () => Math.round(steps * STEP * 10) / 10, { notes, happened, tell } = telling(time), shares = () => u.frozen.map((kg, i) => kg / (v.lead * v.shares[i]!));
  const solid = () => u.frozen.reduce((a, b) => a + b, 0), shut = () => 1 - Math.min(...open(v, m, u.frozen));
  /** The coldest tube surface, where the feedwater comes in. */
  const coldest = () => {
    const s = shares()[0]!, warm = s > 0 ? Math.min(v.freezes, u.lead[0]!) : u.lead[0]!; const feed = load * valve; if (feed <= 0) return warm;
    const outside = s > 0 ? m.crust(s) : m.film(load) + v.fouling / 1e5, within = Math.max(.01, feed) ** -.8 / v.warming + 1 / v.wall; return warm - (warm - Math.min(temps[set.feedwater!]!, line(v.h0, v.h, v.t))) * outside / (outside + within);
  };
  happened(`The reactor runs at half power. The feedwater comes with ${C(v.feedHot)} °C, hotter than freezing lead.`);

  function change(next: Settings) {
    const was = set; set = next; const t = temps[set.feedwater!]!;
    if (was.feedwater !== set.feedwater) happened(t >= v.freezes ? `The feedwater is heated again, to ${C(t)} °C.` : `The feedwater has lost all its heating. It now comes with ${C(t)} °C, and lead freezes at ${C(v.freezes)}.`, t >= v.freezes ? undefined : 1);
    if (was.valve !== set.valve) happened(set.valve === "shut" ? "The feedwater valve shuts. The little water in the tubes boils away within seconds." : `The feedwater valve opens slowly, in ${v.refill} seconds: water on hot, dry tubes would crack their ends.`);
    if (was.load !== set.load) happened(set.load === "full" ? "Lead and feedwater go up to full flow." : "Lead and feedwater go down to half flow.");
  }
  function tick() {
    if (time() >= waits) { waits = Infinity; change({ ...set, ...goes } as Settings); }
    load = toward(load, LOADS[set.load!]!, STEP / v.changes); valve = toward(valve, set.valve === "open" ? 1 : 0, STEP / (set.valve === "open" ? v.refill : v.shuts)); calculate(); bead = (bead + v.beads * load * STEP) % v.step;
    const kg = solid(), closed = shut(), was = most; most = Math.max(most, kg);
    tell("frozen", kg > .5, () => "Lead freezes on the outermost tubes, just where the feedwater comes in.", 2);
    tell("touching", m.radius(shares()[0]!) >= m.touch, () => `On the first half metre of every tube the lead is now solid from tube to tube. The lead that leaves still has ${C(u.out)} °C.`, 2);
    tell("cold", u.out < v.notice, () => `The lead that leaves is below ${C(v.notice)} °C: alarm.`, 1);
    tell("closed", closed > .4, () => `${Math.round(100 * closed)} % of the way between the outer tubes is shut. The thermometer behind them still shows ${C(u.out)} °C. It does not see the frozen lead.`, 2);
    tell("melted", was > 5 && kg < .5, () => { most = 0; return "The crust has melted. The way is free again."; }, 1);
    tell("dry", u.water[0]! >= v.h1, () => "The tubes are dry. Nothing cools the lead here any more, and nothing freezes.", 1);
    steps++;
  }
  const joint = (share: number) => { const r = Math.min(v.full, m.radius(share) * 1000); return r - m.ri * 1000 < .01 ? 0 : v.hidden + v.slope * (r - v.thin) / (v.full - v.thin); };
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(wish) { waits = Infinity; change({ ...set, ...wish } as Settings); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(u.out + u.steam + u.heat + solid())) throw new Error("the simulation lost its numbers");
    },
    read() {
      // heat and steam have no curve: the test holds them against the plant
      const s = shares();
      return { coldest: coldest(), out: u.out, solid: solid(), shut: 100 * shut(), heat: u.heat / 1000, steam: u.steam, crust1: joint(s[0]!), crust2: joint(s[1]!), crust3: joint(s[2]!), large1: joint(s[0]!), large2: joint(s[1]!), large3: joint(s[2]!), bead1: bead * 1000, bead2: bead * 1000, bead3: bead * 1000, bead4: bead * 1000 };
    },
  };
}

const unseen = (id: string, label: string, to: number, joint: string) => ({ id, label, unit: "mm", from: 0, to, digits: 1, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "Lead freezes on the tubes",
  about: "The heating of the feedwater fails. The water now comes with 170 °C instead of 340. Lead freezes at 327. Watch the white rims in the large piece on the right. Does the thermometer in the lead notice them?",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "How well lead gives its heat to the tubes at our low speed is uncertain by about 30 %: we found no measurement for so slow a flow. The 30 % are our own estimate. In the first start about 290 kg freeze in the end; if the heat passes 30 % better or worse, it is about 250 or 370 kg. All of it is our own calculation, nothing is measured. The tube surface and the times could be off accordingly.",
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same. We found no measurement of lead freezing across a bundle of tubes.",
    "Here the cold water comes at once and stays at 170 °C. In the whole plant the pipes are still warm, so the first lead freezes after about three minutes. But then the water gets colder still, down to about 40 °C, and more lead freezes: in one trial each and with nobody stepping in, about 400 kg in each steam generator within the hour with the feedwater on automatic, and up to 650 kg by hand. That happens only when the reactor runs without its turbine; with it, the heaters before keep the water warm enough.",
    "The lead flow stays as it is. In the plant the pump could push it past the frozen tubes too: they cost it only a few pascals.",
    "All 80 tubes count as one mean tube, in ten pieces. In truth the lowest and the uppermost tubes, and those behind a feed pipe, freeze sooner or later than the others.",
    "The coldest tube is calculated from the water's temperature, not measured. A real steam generator has no thermometer there, unless somebody puts one there because of this.",
    "The pressure of the steam stays as it is, whatever the valve does. In the plant it falls when one steam generator stops, and the others make up for it.",
    "The beads are far too large. A white rim is as thick as the crust, but only where the page cuts the model. In truth it covers the first metres of every tube all round.",
  ],
  needs,
  settings: [choice("feedwater", "Feedwater comes with", ["hot", "340 °C"], ["cold", "170 °C"]), choice("valve", "Feedwater valve", ["open", "Open"], ["shut", "Shut"]), choice("load", "Power", ["full", "Full"], ["half", "Half"])],
  readings: [
    { id: "coldest", label: "Coldest tube (calculated)", unit: "K", from: 423.15, to: 823.15, digits: 0, marks: [{ need: "freezes", label: "freezing point of lead", low: true }] },
    { id: "out", label: "Lead that leaves (measured)", unit: "K", from: 423.15, to: 823.15, digits: 0, part: "outlet-thermometer", marks: [{ need: "notice", label: "alarm", low: true }, { need: "action", label: "limit", low: true }] },
    { id: "solid", label: "Frozen lead", unit: "kg", from: 0, to: 2000, digits: 0, part: "crust" },
    { id: "shut", label: "Way between outer tubes shut", unit: "%", from: 0, to: 100, digits: 0 },
    unseen("crust1", "Crust: first half metre", 7.15, "J_crust"), unseen("crust2", "Crust: to 1.2 m", 7.15, "J_crust_second"), unseen("crust3", "Crust: to 2.4 m", 7.15, "J_crust_third"),
    unseen("large1", "Crust drawn large: first half metre", 7.15, "J_closeup_crust"), unseen("large2", "Crust drawn large: to 1.2 m", 7.15, "J_closeup_crust_second"), unseen("large3", "Crust drawn large: to 2.4 m", 7.15, "J_closeup_crust_third"),
    unseen("bead1", "Beads downwards", 120, "J_beads_down"), unseen("bead2", "Beads outwards", 120, "J_beads_right"), unseen("bead3", "Beads outwards on the other side", 120, "J_beads_left"), unseen("bead4", "Beads to the pump", 120, "J_beads_out"),
  ],
  starts: [{ id: "cold", label: "Heating lost" }, { id: "shut", label: "Feed stops" }],
  speeds: [5, 1, 20],
  begin,
};
