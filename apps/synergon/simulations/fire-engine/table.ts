// What the fire engine does beside what was wanted of it before it was built: bun simulations/fire-engine/table.ts
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { open, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]); export const engine = card(lib, "emergency-fire-engine", "");
export const ours: Values = simulationValues(simulation, engine, facts(lib, lib.comps.get("fire-engine")!), lib.words);
export type Rig = ReturnType<typeof open>;
/** On a level road without end, brake off and in gear. */
export function ready(start = "dry", way = "forward"): Rig { const m = open(ours, start, { solids: [] }); m.run.set({ "parking-brake": "off", direction: way }); m.run.go(.5); return m; }
export const now = (m: Rig) => m.run.read() as Record<string, number>, told = (m: Rig, part: string) => m.run.notes().some((n) => n.text.includes(part));
/** Hands that look sixty times a second, until there is nothing more to do; the seconds it took. */
export function drive(m: Rig, hands: (q: Record<string, number>, t: number) => Record<string, number> | undefined, most = 90) { let t = 0; for (; t < most; t += 1 / 60) { const h = hands(now(m), t); if (!h) break; m.run.steer!(h); m.run.go(1 / 60); } return t; }
export const keep = (q: Record<string, number>, speed: number) => ({ throttle: Math.max(0, Math.min(1, (speed - q.speed!) * .5)), brake: Math.max(0, Math.min(1, (q.speed! - speed - .4) * .4)) });
/** Seconds from standing to a speed, km/h. */
export const gets = (start: string, speed: number) => { const m = ready(start); return drive(m, (q) => q.speed! >= speed ? undefined : { throttle: 1 }); };
/** Metres from the foot on the brake to standing. */
export const stops = (start: string, speed: number) => { const m = ready(start); m.state.v = speed / 3.6; m.run.steer!({ throttle: .06 }); m.run.go(1); m.state.v = speed / 3.6; const x = m.state.x; drive(m, (q) => q.speed! < .05 ? undefined : { brake: 1 }); return m.state.x - x; };
/** Radius in metres of the way of the rear axle's middle at full lock, at a walk, and the circle between kerbs. */
export function circle(way: number) { const m = ready(); drive(m, (q, t) => t > 8 ? undefined : { steer: way, ...keep(q, 5) }); const { x, y, yaw } = m.state; drive(m, (q) => Math.abs(m.state.yaw - yaw) > Math.PI ? undefined : { steer: way, ...keep(q, 5) }); const r = Math.hypot(m.state.x - x, m.state.y - y) / 2; return 2 * Math.hypot(r + (m.v.track + m.v.tyre) / 2, m.v.base); }
/** Held in a bend of 40 m radius while the speed grows: at how many km/h it is told, slides wide and falls; and how many g it had then. */
export function bend(start: string) {
  const m = ready(start), wheel = Math.atan(m.v.base / 40) / Math.atan(m.v.base / (Math.sqrt((m.v.circle / 2) ** 2 - m.v.base ** 2) - (m.v.track + m.v.tyre) / 2)); let warned = 0, wide = 0, fell = 0, want = 15; m.state.v = 15 / 3.6;
  drive(m, (q) => { if (!warned && told(m, "Fast for")) warned = q.speed!; if (!wide && told(m, "It slides wide")) wide = q.speed!; if (m.state.over) return; fell = q.speed!; want += .005; return { steer: wheel, ...keep(q, want) }; }, 180); return { warned, wide, fell: m.state.over ? fell : 0, g: m.state.over ? (fell / 3.6) ** 2 / 40 / 9.81 : 0 };
}
/** Minutes until the tank is empty, or full again. */
export function water(pump: string, supply = "tank") { const m = open(ours, "scene"); m.run.set({ pump: "on" }); m.run.set({ crew: "out" }); m.run.set({ pump, supply }); if (supply === "hydrant") { m.state.water = 0; m.state.laying = 0; } let t = 0; for (; t < 3600; t++) { if (supply === "hydrant" ? m.state.water >= m.v.water : m.state.water <= 0) break; m.run.go(1); } return t / 60; }

if (import.meta.main) {
  for (const s of ["dry", "empty", "wet", "snow"]) console.log(s.padEnd(6), "0-50", gets(s, 50).toFixed(1), "0-80", gets(s, 80).toFixed(1), "stops from 50", stops(s, 50).toFixed(1), "from 80", stops(s, 80).toFixed(1), "bend", JSON.stringify(bend(s), (_, v) => typeof v === "number" ? +v.toFixed(2) : v));
  console.log("circle", circle(1).toFixed(2), circle(-1).toFixed(2)); const m = ready(); let top = 0; drive(m, (q) => { top = Math.max(top, q.speed!); return { throttle: 1 }; }, 120); console.log("top", top.toFixed(1));
  console.log("water, min: one", water("one").toFixed(1), "two", water("two").toFixed(1), "fills", water("on", "hydrant").toFixed(1), "fills with one", water("one", "hydrant").toFixed(1));
}
