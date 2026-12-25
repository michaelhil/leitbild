// Two shutdown rods in liquid lead: a heavy one that sinks, and a light one that a spring pushes in and a latch holds. The laws are those of LFR-01's own calculation,
// written again: weight less the lead pushed aside, less what the pumps press up, less the drag in the tube; the lead beside the rod has to be moved too. Here a rod
// can also go back up, which the plant leaves out. The temperature stays as it is.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside; `in` counts from out (0) to the whole way.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  stroke: n("stroke", "m", .1, 5), delay: n("delay", "s", 0, 5), limit: n("limit", "s", .5, 60), heavyKg: n("heavy-mass", "kg", 1, 5e3), heavyL: n("heavy-volume", "l", .1, 500), ballastKg: n("ballast-mass", "kg", 0, 5e3), ballastL: n("ballast-volume", "l", 0, 500),
  lightKg: n("light-mass", "kg", 1, 5e3), lightL: n("light-volume", "l", .1, 500), spring: n("spring-force", "N", 0, 1e5), springEnd: n("spring-end-force", "N", 0, 1e5), section: n("rod-section", "m2", 1e-4, 1), bore: n("tube-bore", "m", .01, 2),
  loss: n("core-loss", "Pa", 0, 1e7), share: n("push-share", "1", 0, 1), heat: n("hot-temperature", "K", 601, 2000),
  line: n("density-line", "kg/m3", 5e3, 2e4, own), slope: n("density-slope", "1", 0, 5, own), fetch: n("fetch-speed", "m/s", .001, 5, own), draw: n("draw-speed", "m/s", .001, 5, own), way: n("aside-way", "mm", 1, 5e3, own), takes: n("aside-time", "s", .1, 20, own),
  latch: n("latch-way", "mm", .1, 100, own), beads: n("bead-speed", "m/s", .001, 5, own), step: n("bead-step", "m", .01, 1, own), rate: n("flow-rate", "1/s", .01, 10, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: number };

const G = 9.81, STEP = .02;
/** Weight of a cubic metre of lead at this heat, kg. */
export const lead = (v: V) => v.line - v.slope * v.heat;
/** How much of its tube a rod fills. */
export const fills = (v: V) => v.section / (Math.PI / 4 * v.bore ** 2);
export interface Body { kg: number; m3: number; spring: boolean }
export const bodies = (v: V) => ({ heavy: { kg: v.heavyKg, m3: v.heavyL / 1000, spring: false }, bare: { kg: v.heavyKg - v.ballastKg, m3: (v.heavyL - v.ballastL) / 1000, spring: false }, light: { kg: v.lightKg, m3: v.lightL / 1000, spring: true }, loose: { kg: v.lightKg, m3: v.lightL / 1000, spring: false } });
/** What pulls a rod that stands still down, N: below nought it wants up. */
export const pull = (v: V, b: Body, at: number, flow: number) => (b.kg - lead(v) * b.m3) * G + (b.spring ? v.spring + (v.springEnd - v.spring) * at / v.stroke : 0) - v.share * v.loss * v.section * flow * Math.abs(flow);
/** What the lead does against a rod that moves down at `speed`, N. */
export const drag = (v: V, speed: number) => lead(v) * v.section * speed * Math.abs(speed) / (1 - fills(v)) ** 2;
/** What has to be set moving with it, kg: the rod, and the lead that has to get past it. */
const moved = (v: V, b: Body) => b.kg + fills(v) / (1 - fills(v)) * lead(v) * b.m3;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (fills(v) >= .95) wrong.push(`${needs.section.fact}: the rod does not fit into its tube`);
    if (v.ballastKg >= v.heavyKg || v.ballastL >= v.heavyL) wrong.push(`${needs.ballastKg.fact}: the tungsten is more than the whole rod`);
    if (v.springEnd > v.spring) wrong.push(`${needs.springEnd.fact}: a spring that pushes down gets weaker on its way`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** `hangs`: on its magnet; `free`: the magnet has let go; `fetched`: the magnet is on its way down to it; `drawn`: the magnet takes it up. */
interface Rod { at: number; speed: number; magnet: number; is: "hangs" | "free" | "fetched" | "drawn"; clock?: number; count: boolean }
/** What a start does by itself, and when. Whoever sets the rods or takes something away stops it. */
type Plan = readonly (readonly [number, Settings])[];
const PLANS: Record<string, Plan> = {
  both: [[3, { order: "go" }], [7.5, { order: "hold" }], [12.5, { missing: "tungsten" }], [14.5, { order: "go" }]],
  spring: [[4, { missing: "spring" }]],
};
/** The spring is drawn as twelve rings: the lowest goes with the rod, the last stays. */
const LAST = 12, RINGS = Array.from({ length: LAST - 1 }, (_, i) => i + 1);
const CLOCK = 30, metres = (x: number) => x.toFixed(1);

function begin(values: Values, start: string): Run {
  const v = given(values), kinds = bodies(v), inside = start === "spring";
  let set: Settings = { order: inside ? "go" : "hold", missing: "nothing", pumps: "run" }, steps = 0, due = 0, bead = 0, aside = 0, plan = [...(PLANS[start] ?? [])];
  const wants = () => set.pumps === "run" ? 1 : set.pumps === "low" ? .2 : 0; let flow = wants();
  const rod = (): Rod => ({ at: inside ? v.stroke : 0, speed: 0, magnet: 0, is: inside ? "free" : "hangs", count: false }), heavy = rod(), light = rod(), pair = [heavy, light] as const;
  const time = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(time);
  const body = (r: Rod): Body => r === heavy ? (set.missing === "tungsten" ? kinds.bare : kinds.heavy) : set.missing === "spring" ? kinds.loose : kinds.light;
  const isIn = (r: Rod) => r.at >= v.stroke - 1e-9, latched = () => isIn(light) && set.missing !== "spring" && light.is !== "drawn";
  happened(inside ? "Both rods are in. A latch holds the light one, for the spring alone is weak at the end." : "Both rods hang on their magnets above the core. The pumps press lead up past them.");

  function cannot(setting: string, option: string): string | undefined {
    if (setting !== "missing" || option === set.missing) return undefined;
    if ((option === "tungsten" || set.missing === "tungsten") && heavy.is !== "hangs") return "draw the heavy rod out first";
    if (option !== "spring" && set.missing === "spring" && light.is !== "hangs") return "draw the light rod out first";
    return undefined;
  }
  function change(next: Settings) {
    const was = set; set = next;
    if (was.pumps !== set.pumps) happened(set.pumps === "run" ? "The pumps run at full speed." : set.pumps === "low" ? "The pumps go down to 20 %. That is what the plant does at every shutdown." : "The pumps stop.");
    if (was.missing !== set.missing) happened(set.missing === "tungsten" ? `The tungsten is taken off. The heavy rod still weighs ${Math.round(kinds.bare.kg)} kg, but in the lead only ${Math.round(kinds.bare.kg - lead(v) * kinds.bare.m3)} are left.` : set.missing === "spring" ? "The spring breaks, and the latch lets go." : "Both rods are whole again.", set.missing === "nothing" ? undefined : 1);
    if (was.order === set.order) return;
    for (const r of pair) if (set.order === "go") { r.clock = 0; r.count = !isIn(r); if (r.is !== "free") r.is = r.is === "fetched" ? "free" : r.is; } else if (r.is === "free") { r.is = "fetched"; r.count = false; }
    if (set.order === "go") happened("Shut down! The magnets lose their current.", 1);
    else happened("The magnets come down and fetch the rods. Here it takes seconds; in truth almost five minutes.");
  }
  function move(r: Rod) {
    const b = body(r);
    if (set.order === "go" && r.clock !== undefined && r.clock >= v.delay - 1e-9 && r.is !== "free") { r.is = "free"; r.speed = 0; }
    if (set.order === "hold" && r.is === "fetched") { r.magnet = Math.min(r.at, r.magnet + v.fetch * STEP); if (r.magnet >= r.at - 1e-9) r.is = "drawn"; }
    if (set.order === "hold" && r.is === "drawn") { r.at = r.magnet = Math.max(0, r.at - v.draw * STEP); r.speed = 0; if (r.at === 0) { r.is = "hangs"; if (heavy.is === "hangs" && light.is === "hangs") happened("Both rods hang on their magnets again."); } }
    if (r.is === "free" || r.is === "fetched") {
      if (r === light && latched()) r.speed = 0;
      else {
        r.speed += (pull(v, b, r.at, flow) - drag(v, r.speed)) / moved(v, b) * STEP; r.at += r.speed * STEP;
        if (r.at <= r.magnet) { r.at = r.magnet; r.speed = Math.max(0, r.speed); } else if (r.at >= v.stroke) { r.at = v.stroke; r.speed = Math.min(0, r.speed); }
      }
    }
    // the clock stops when the rod is quite in
    if (r.count && r.clock !== undefined) { r.clock += STEP; if (isIn(r)) { r.count = false; const t = r.clock.toFixed(1); happened(r === light ? `The light rod is in, ${t} s after the order. Its latch snaps shut.` : `The heavy rod is in, ${t} s after the order.${r.clock > v.limit ? ` That is too late: the alarm comes at ${v.limit} s.` : ""}`, r.clock > v.limit ? 1 : undefined); } }
  }
  function tick() {
    while (plan.length && time() >= plan[0]![0]) change({ ...set, ...plan.shift()![1] });
    const to = wants(); flow += Math.sign(to - flow) * Math.min(Math.abs(to - flow), v.rate * STEP);
    for (const r of pair) move(r);
    aside = Math.min(1, Math.max(0, aside + (set.missing === "tungsten" ? 1 : -1) * STEP / v.takes)); bead = (bead + v.beads * flow * STEP) % v.step;
    const waits = (r: Rod) => r.is === "free" && r.count && (r.clock ?? 0) > v.limit;
    tell("heavy late", waits(heavy) && heavy.at < .01, () => `Alarm: ${v.limit} s are over, and the heavy rod has not moved. Without tungsten it hardly sinks, and the pumps hold it up. The six light rods alone have to stop the reactor.`, 2);
    tell("light late", waits(light) && light.at < .01, () => "Alarm: the light rod stays out. Without its spring it floats.", 2);
    tell("floats", light.is === "free" && !light.count && light.at < v.stroke - .02, () => "The light rod shoots up like a cork, back out of the core. Nothing was holding it but the spring and the latch.", 2);
    tell("out again", light.is === "free" && !light.count && light.at <= light.magnet, () => `It is out again, ${metres(v.stroke)} m higher. The six heavy rods alone have to keep the reactor shut down.`, 2);
    steps++;
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes, cannot,
    set(wish) { const next = { ...set, ...wish } as Record<string, string>; if (cannot("missing", next.missing!)) next.missing = set.missing!; if (wish.order || wish.missing) plan = []; change(next); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(heavy.at + light.at + flow)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const clock = (r: Rod) => Math.min(CLOCK, r.clock ?? 0), mm = (x: number) => 1000 * x;
      return { heavy: mm(heavy.at), light: mm(light.at), heavyTime: clock(heavy), lightTime: clock(light),
        magnet1: mm(heavy.magnet), magnet2: mm(light.magnet), latch: latched() ? 0 : v.latch, bead: mm(bead), behind: aside > 0 ? mm(heavy.at) : 0, aside: aside * v.way, ...Object.fromEntries(RINGS.map((i) => [`ring${i}`, mm(light.at) * (LAST - i) / (LAST - 1)])) };
    },
  };
}

const unseen = (id: string, label: string, to: number, joint: string) => ({ id, label, unit: "mm", from: 0, to, digits: 0, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "Do both rods go in?",
  about: "A dark, heavy rod and a pale, light one hang over the core. In a moment the order to shut down comes. Which is in first? Then the golden tungsten is taken off the heavy one, and the order comes once more.",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same.",
    "We found no measured fall of such a rod in pure lead. One published calculation for lead-bismuth gives 0.585 s for 0.8 m; our equation gives 0.80 s for the same rod.",
    "The stem is left out, as in the plant. It would slow the heavy rod by about a tenth of a second. Without tungsten the rod would sink a few decimetres with it and hang there: it stays out of the core all the same. The braking at the last centimetres is left out too.",
    "A rod without tungsten, a broken spring and a rod that floats out again are not in the plant's simulation. They are our own sums with the same laws.",
    "The turns of a broken spring are drawn as before. That it is broken is seen from the rod.",
    "Magnets and motors are far too fast here: in truth it takes almost five minutes to draw a rod out. Nobody can take the tungsten off a rod in the lead. The beads are far too large.",
    `The two clocks stop at ${CLOCK} seconds.`,
  ],
  needs,
  settings: [choice("order", "Magnets", ["hold", "Hold"], ["go", "Let go"]), choice("missing", "What is missing", ["nothing", "Nothing"], ["tungsten", "Tungsten"], ["spring", "Spring"]), choice("pumps", "Pumps", ["run", "Full"], ["low", "20 %"], ["off", "Off"])],
  readings: [
    { id: "heavy", label: "Heavy rod: how far in", unit: "mm", from: 0, to: 1400, digits: 0, part: "heavy-rod", joint: "J_heavy" },
    { id: "light", label: "Light rod: how far in", unit: "mm", from: 0, to: 1400, digits: 0, part: "light-rod", joint: "J_light" },
    { id: "heavyTime", label: "Heavy rod: time since the order", unit: "s", from: 0, to: CLOCK, digits: 1, marks: [{ need: "limit", label: "alarm" }] },
    { id: "lightTime", label: "Light rod: time since the order", unit: "s", from: 0, to: CLOCK, digits: 1, marks: [{ need: "limit", label: "alarm" }] },
    unseen("magnet1", "Magnet of the heavy rod", 1400, "J_heavy_magnet"), unseen("magnet2", "Magnet of the light rod", 1400, "J_light_magnet"), unseen("latch", "Latch pushed back", 15, "J_latch"),
    unseen("bead", "Beads beside the rods", 150, "J_beads"), unseen("behind", "Tungsten left behind by the rod", 1400, "J_tungsten_back"), unseen("aside", "Tungsten taken aside", 430, "J_tungsten_aside"),
    ...RINGS.map((i) => unseen(`ring${i}`, `Ring ${i} of the spring`, 1400 * (LAST - i) / (LAST - 1), `J_spring_${i}`)),
  ],
  starts: [{ id: "both", label: "Both rods" }, { id: "spring", label: "The spring breaks" }],
  speeds: [1, .2],
  begin,
};
