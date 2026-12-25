// Thirteen grams of oxygen in 1,330 tonnes of lead. Steel takes a little of it all the time, dosers give it back, air brings far too much, and what the lead cannot hold falls out as slag
// that shuts the narrow ways into the fuel. Days pass in seconds. The laws are those of LFR-01's own calculation, written again: all the lead is one well-mixed pool, and the
// coolest surface says how much it can hold; slag that the core has caught goes back into the warmer lead that passes it there. A sensor gives a voltage; from that the plant calculates the oxygen.
// It reads no clock, no file and no default: all it knows arrives as values. Grams, seconds, kelvin and millivolts inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the station and the lead
  goal: n("goal", "g", 1, 1000), low: n("low-share", "%", 1, 90), high: n("high-share", "%", 110, 5000), slagFrom: n("slag-from", "g", 10, 1e5), lead: n("lead-mass", "kg", 1e4, 1e8), flow: n("lead-flow", "kg/s", 100, 1e5), cool: n("coldest-surface", "K", 601, 900), warm: n("cold-temperature", "K", 601, 900),
  steel: n("steel-takes", "g/h", 1e-4, 10), doses: n("doses", "g/h", .01, 100), dosers: n("dosers", "count", 1, 9), stock: n("oxygen-stock", "g", 1, 1e6), gas: n("hydrogen-takes", "g/h", .01, 1000), air: n("air-gives", "g/h", .01, 1000), voltage: n("voltage", "mV", 50, 600), drift: n("drift", "mV", 1, 200),
  // how it goes
  first: n("holds-first", "1", 0, 10, own), second: n("holds-second", "1", 1000, 10000, own), perTen: n("per-ten", "mV", 40, 120, own), steelHalf: n("steel-half", "1", .001, 10, own), gasHalf: n("gas-half", "1", .001, 10, own), falls: n("falls-in", "s", 60, 1e6, own), back: n("goes-back", "s", 600, 1e7, own),
  share: n("oxide-share", "1", .01, .5, own), caught: n("caught", "1", 0, .5, own), shuts: n("shuts", "kg", .1, 1000, own), mostShut: n("most-shut", "%", 50, 100, own), third: n("third-shut", "%", 1, 99, own), half: n("half-shut", "%", 1, 99, own), begins: n("begins-at", "%", 1, 100, own), ends: n("ends-at", "%", 100, 500, own), apart: n("apart", "1", 1.1, 100, own), comes: n("air-comes", "s", 0, 1e8, own),
  // what only the picture needs
  foot: n("ball-foot", "1", 1e-4, .9, own), ten: n("ball-ten", "mm", 10, 5000, own), way: n("ball-way", "mm", 10, 9000, own), sinks: n("skin-way", "mm", 1, 500, own), narrow: n("slag-way", "mm", 1, 500, own), hides: n("slag-hides", "mm", 0, 500, own), turn: n("needle-turn", "1", .01, 5, own), step: n("bead-step", "mm", 1, 5000, own), pace: n("bead-time", "s", 1, 1e7, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: number };

const STEP = 60, PIECES = 5, NEEDLE_ENDS = 500;
const HOUR = 3600, DAY = 86400;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.cool > v.warm) wrong.push(`${needs.cool.fact}: the coolest surface cannot be warmer than the lead`);
    if (!(v.begins < v.ends && v.ends < v.high && v.low < v.begins)) wrong.push(`${needs.begins.fact}: low alarm, on, off and high alarm have to follow one another`);
    if (v.goal * v.high / 100 >= holds(v, v.cool)) wrong.push(`${needs.high.fact}: slag would fall out before the high alarm`);
    if (Math.abs(holds(v, v.cool) / v.slagFrom - 1) > .01) wrong.push(`${needs.slagFrom.fact}: it does not fit the coolest surface`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}
/** The most oxygen that all the lead holds at this temperature, g. */
export const holds = (v: V, kelvin: number) => v.lead * 10 * 10 ** (v.first - v.second / kelvin);
/** The voltage of a sensor beside lead with so many grams of oxygen in it, mV; the less oxygen, the more. */
export const volts = (v: V, grams: number, drift = 0) => v.voltage + v.perTen * Math.log10(v.goal / Math.max(grams, 1e-9)) + drift;
/** What the plant calculates from a voltage, g. It knows of no drift. */
export const reckoned = (v: V, mv: number) => v.goal * 10 ** ((v.voltage - mv) / v.perTen);

function begin(values: Values, start: string): Run {
  const v = given(values), cool = holds(v, v.cool), warm = holds(v, v.warm), goes = v.lead / v.flow;
  let set: Settings = { dosers: start === "stuck" ? "stuck" : start === "drift" ? "auto" : "off", enters: start === "air" ? "air" : "nothing", sensors: start === "drift" ? "alone" : "good" };
  // all in grams of oxygen: in the lead, loose slag, slag in the core, in the baskets; what comes past the sensors is one turn late
  let inLead = v.goal, loose = 0, core = 0, stock = v.stock, passing = v.goal, on = false, steps = 0, due = 0, beads = 0, waits = start === "nobody" ? v.comes : Infinity, gaveOnce = false;
  const sum = { doses: 0, air: 0, steel: 0, gas: 0 }, time = () => steps * STEP, { notes, happened, tell } = telling(time);
  const kg = (g: number) => g / 1000 / v.share, drift = () => set.sensors === "good" ? 0 : v.drift, one = () => reckoned(v, volts(v, passing, drift())), sorted = () => [one(), passing, passing, passing].sort((a, b) => a - b), mean = () => { const s = sorted(); return (s[1]! + s[2]!) / 2; }, shown = () => set.sensors === "alone" ? one() : mean();
  const shut = () => Math.min(v.mostShut, 100 * kg(core) / v.shuts), per = (g: number) => 100 * g / v.goal, heals = () => Math.min(1, (1 + v.steelHalf) * inLead / (inLead + v.steelHalf * v.goal));
  const after = () => { const t = time(); return t < 3 * DAY ? `${Math.round(t / HOUR)} hours` : `${(t / DAY).toFixed(1)} days`; };
  happened(start === "stuck" ? "One doser does not switch off any more. Its lead goes on dissolving orange grains." : start === "air" ? "The argon for a pump's seal is not clean: one litre of air a minute comes with it. Nobody sees it." : start === "drift" ? "Sensor 1 is 35 mV too high: it says 4 grams (yellow pointer) where there are 13. The automatic asks no other sensor, and believes that oxygen is missing." : "All is well: 13 grams of oxygen in all the lead. From now on nobody doses.");

  function change(next: Settings, why?: string) {
    const was = set; set = next;
    if (was.dosers !== set.dosers) happened(set.dosers === "auto" ? "The dosers work by themselves again." : set.dosers === "off" ? "Both dosers are off." : "One doser sticks: it stays on, whatever the sensors say.", set.dosers === "stuck" ? 1 : undefined);
    // no visitor is offered hydrogen: the law stays, for the test holds it against the plant
    if (was.enters !== set.enters && set.enters !== "hydrogen") happened(why ?? (set.enters === "air" ? "Air gets in with the argon, one litre a minute." : "Nothing gets into the lead any more."), set.enters === "air" ? 1 : undefined);
    if (was.sensors !== set.sensors) happened(set.sensors === "good" ? "Sensor 1 is right again." : set.sensors === "one" ? "Sensor 1 has crept up by 35 mV: it says a third of the oxygen there is (yellow pointer). The plant takes the mean of the two sensors in the middle." : "Sensor 1 has crept up by 35 mV: it says a third of the oxygen there is (yellow pointer). The plant asks no other.", set.sensors === "good" ? undefined : 1);
  }
  function tick() {
    if (time() >= waits) { waits = Infinity; change({ ...set, enters: "air" }, "Now air comes with the argon for a seal, one litre a minute. That is as much oxygen as 45 dosers give."); }
    const seen = per(shown()), s = sorted(), trusted = set.sensors === "alone" || s[2]! <= v.apart * s[1]!;
    on = stock > 0 && (set.dosers === "auto" ? trusted && (seen < v.begins || on && seen < v.ends) : set.dosers === "stuck");
    const doses = on ? Math.min(stock / STEP, v.doses / HOUR * (set.dosers === "auto" ? v.dosers : 1) * (1 - Math.min(1, inLead / warm))) : 0, air = set.enters === "air" ? v.air / HOUR : 0;
    const steel = (1 + v.steelHalf) * v.steel / HOUR * inLead / (inLead + v.steelHalf * v.goal), gas = set.enters === "hydrogen" ? v.gas / HOUR * inLead / (inLead + v.gasHalf * v.goal) : 0;
    const falls = Math.max(0, inLead - cool) / v.falls, returns = (most: number) => Math.max(0, 1 - inLead / most) / v.back, looseBack = loose * returns(cool), coreBack = core * returns(warm), caught = v.caught * loose / goes;
    inLead += STEP * (doses + air + looseBack + coreBack - steel - gas - falls); loose += STEP * (falls - looseBack - caught); core += STEP * (caught - coreBack); stock -= STEP * doses;
    passing += (inLead - passing) * STEP / (goes + STEP); sum.doses += STEP * doses; sum.air += STEP * air; sum.steel += STEP * steel; sum.gas += STEP * gas; if (on) beads = (beads + STEP / v.pace) % 1; steps++;
    if (on && set.dosers === "auto" && !gaveOnce) { gaveOnce = true; happened("The dosers switch on by themselves."); }
    const now = per(shown());
    tell("low", now < v.low, () => `Low alarm after ${after()}. The skin on the hot steel now wears faster than it heals.`, 1);
    tell("high", now > v.high, () => `High alarm after ${after()}. No slag yet.`, 1);
    tell("misled", set.sensors === "alone" && set.dosers === "auto" && !on && gaveOnce && inLead > 3 * v.goal, () => `The dosers stop. The plant believes in ${Math.round(shown())} grams. In truth there are ${Math.round(inLead)}.`, 1);
    tell("slag", loose > 0 && inLead > cool, () => `After ${after()} the coolest places can hold no more. Orange slag falls out and goes round with the lead.`, 2);
    tell("third", shut() >= v.third, () => "A third of the worst fuel inlet is shut. Its fuel gets too hot, and the plant can see it.", 2);
    tell("half", shut() >= v.half, () => "Half of it is shut. The plant would shut its reactor down now. This run goes on as if it did not.", 2);
  }
  const place = (g: number) => Math.max(0, Math.min(v.way, v.ten * Math.log10(Math.max(g, 1e-9) / v.goal / v.foot)));
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(wish) { if (wish.enters) waits = Infinity; change({ ...set, ...wish } as Settings); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(inLead + loose + core + passing)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const mv = volts(v, passing, drift()), skin = heals(), piece = (i: number) => v.sinks * Math.max(0, Math.min(1, PIECES * (1 - skin) - i));
      // what sensor 1 says, its voltage and the loose slag have no curve: pointer, needle and event lines tell of them, and the tests read them
      return { oxygen: inLead, shown: shown(), first: one(), voltage: mv, skin: 100 * skin, loose: kg(loose), shut: shut(), ball: place(inLead), pointer: place(one()), needle: v.turn * Math.max(0, Math.min(NEEDLE_ENDS, mv)), slag: v.narrow * shut() / 100 + v.hides * Math.min(1, shut() / 5), beads: beads * v.step,
        skin1: piece(0), skin2: piece(1), skin3: piece(2), skin4: piece(3), skin5: piece(4), balance: inLead - v.goal + loose + core + sum.steel + sum.gas - sum.doses - sum.air, inCore: kg(core), given: sum.doses };
    },
  };
}

const moves = (id: string, label: string, joint: string, to: number, unit = "mm") => ({ id, label, unit, from: 0, to, digits: 0, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "The green window",
  about: "The blue ball shows how much oxygen is in the lead. It has to stay in the green window. From now on nobody adds any. A day passes in two seconds. Watch the pale skin on the steel below. After twelve days air gets in. Which is faster, the way down or the way up?",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same.",
    "All the lead is mixed at once here. In truth a third of it stands almost still, and two of the four sensors and both dosers hang in that third. Fresh oxygen needs hours to the rest, perhaps half a day (an estimate, not calculated), and until then these two sensors read more.",
    "How much oxygen the steel takes is a guess: 0.05 grams an hour, perhaps ten times more in a new plant. Then the eleven days are one day.",
    "The skin is our picture of how fast it heals. We do not calculate how thick it is: in truth it grows thin over weeks, not days.",
    "How much slag the core catches is our own guess.",
    "Hot parts, cool parts and pumps stay as at full power, whatever happens.",
    "The voltage is counted as if the lead at the sensor had 420 °C. It has 468, where the goal gives 298 mV and not 255. Such a voltage is good to about 13 mV, a factor of 1.5 in the oxygen.",
    "A plant that asks one sensor alone is our own question. LFR-01 does not.",
    "The beads are far slower than the lead.",
  ],
  needs,
  settings: [choice("dosers", "Dosers", ["auto", "Automatic"], ["off", "Off"], ["stuck", "One stuck on"]), choice("enters", "Gets into the lead", ["nothing", "Nothing"], ["air", "Air"]), choice("sensors", "Sensors", ["good", "Good"], ["one", "One is wrong"], ["alone", "Only the wrong one is asked"])],
  readings: [
    { id: "oxygen", label: "Oxygen in all the lead", unit: "g", from: 0, to: 100, end: 5000, digits: 1, marks: [{ need: "slagFrom", label: "slag limit" }] },
    { id: "shown", label: "What the plant believes", unit: "g", from: 0, to: 100, end: 5000, digits: 1 },
    { id: "skin", label: "Skin of the steel heals", unit: "%", from: 0, to: 100, digits: 0 },
    { id: "shut", label: "Worst fuel inlet shut", unit: "%", from: 0, to: 100, digits: 0, marks: [{ need: "third", label: "alarm" }, { need: "half", label: "shutdown" }] },
    moves("ball", "Ball", "J_ball", 1770), moves("pointer", "Yellow pointer", "J_pointer", 1770), moves("needle", "Needle", "J_needle", 150, "deg"), moves("slag", "Slag in the narrow way", "J_slag_left", 160), moves("beads", "Beads", "J_beads", 90),
    moves("skin1", "Skin, piece 1", "J_skin_1", 14), moves("skin2", "Skin, piece 2", "J_skin_2", 14), moves("skin3", "Skin, piece 3", "J_skin_3", 14), moves("skin4", "Skin, piece 4", "J_skin_4", 14), moves("skin5", "Skin, piece 5", "J_skin_5", 14),
  ],
  starts: [{ id: "nobody", label: "Nobody doses" }, { id: "stuck", label: "A doser sticks" }, { id: "air", label: "Air gets in" }, { id: "drift", label: "A sensor drifts" }],
  speeds: [43200, 3600, 600],
  begin,
};
