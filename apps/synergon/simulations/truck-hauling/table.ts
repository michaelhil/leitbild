// How the truck behaves beside what is published of it or wanted of it, line by line as the yardstick numbers them (O1 to O10): bun simulations/truck-hauling/table.ts
// Somebody who does not build the truck wrote the yardstick; these are its open lines, to which the model may be set. Its other lines were kept back until the truck was done.
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { CELL, SIDE } from "../wheel-loading/yard.ts";
import { open, simulation } from "./model.ts";
import type { Layout } from "./lot.ts";

export const lib = read([import.meta.dir + "/..", COMMON]); export const truck = card(lib, "tipper-truck", "");
export const ours: Values = simulationValues(simulation, truck, facts(lib, lib.comps.get("truck-hauling")!), lib.words);
export type Rig = ReturnType<typeof open>;
const HALF = SIDE * CELL / 2, DEG = Math.PI / 180, UNIT = 1e-7;
/** Level or evenly tilted hard ground, whose slopes (nose up, left side up; as rise in a metre) may change while it runs; `loose`: what lies on it. */
export interface Plane { nose: number; side: number }
export const plane = (tilt: Plane = { nose: 0, side: 0 }, loose: Layout["loose"] = () => 0): Layout => ({ corner: [-HALF, -HALF], floor: (x, y) => tilt.nose * x + tilt.side * y, loose, things: [], starts: { here: { x: 0, y: 0, yaw: 0, load: 0 } } });
export interface Set { load?: number; aside?: number; middle?: number; lay?: Layout; letsGo?: number; values?: Values }
/** A truck with so many tonnes, brake off, that has stood three seconds. */
export function ready({ load = 0, aside = 0, middle = 2.9, lay = plane(), letsGo, values = ours }: Set = {}, axle = "down"): Rig {
  const m = open(values, "here", { lay, ...(letsGo === undefined ? {} : { letsGo }) }); if (load) m.lot.body.fill(load * 1000 / m.v.density / UNIT, aside, middle); if (load || axle === "down") m.state.lifted = 0; m.state.emptied = !load; m.run.set({ "parking-brake": "off", "last-axle": axle, direction: "forward" }); m.run.steer!({}); m.run.go(3); return m;
}
export const now = (m: Rig) => m.run.read() as Record<string, number>;
/** Hands that look so often, until there is nothing more to do; the seconds it took. */
export function drive(m: Rig, hands: (q: Record<string, number>, t: number) => Record<string, number> | undefined, most = 60, every = 1 / 60) { let t = 0; for (; t < most - 1e-9; t += every) { const h = hands(now(m), t); if (!h) break; m.run.steer!(h); m.run.go(every); } return t; }
/** Pedals that keep a speed, km/h. */
export const keep = (q: Record<string, number>, speed: number) => ({ throttle: Math.max(0, Math.min(1, (speed - q.speed!) * .5)), brake: Math.max(0, Math.min(1, (q.speed! - speed - .4) * .4)) });
export const fallen = (m: Rig) => m.state.over !== 0 || Math.abs(m.state.roll + m.state.sways) > 45 * DEG, axles = (m: Rig) => [m.state.z - 4.085 * m.state.pitch, m.state.z];
const said = (m: Rig, part: string) => m.run.notes().some((n) => n.text.includes(part));
export interface Line { id: string; what: string; is: string; ok: boolean }
const line = (id: string, what: string, is: string, ok: boolean): Line => ({ id, what, is, ok }), f = (x: number, d = 1) => x.toFixed(d);

/** The circle the outer edge of the outer front tyre runs on, m. */
export function circle(m: Rig, way: number) {
  const pts: [number, number][] = []; m.state.v = 5 / 3.6; drive(m, (q) => ({ steer: way, ...keep(q, 5) }), 8); const from = m.state.yaw; drive(m, (q) => { const s = m.state, y = -way * (2.06 + .315) / 2, c = Math.cos(s.yaw), w = Math.sin(s.yaw); pts.push([s.x + 4.085 * c - y * w, s.y + 4.085 * w + y * c]); return Math.abs(s.yaw - from) > 2 * Math.PI ? undefined : { steer: way, ...keep(q, 5) }; }, 60);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 2;
}
/** Seconds up and down again, and the greatest angle, degrees. */
export function strokes(load: number) { const m = ready({ load }); let top = 0; const go = (body: number) => { let last = -1, still = 0; return drive(m, (q) => { top = Math.max(top, q.angle!); still = q.angle === last ? still + 1 : 0; last = q.angle!; return still > 30 ? undefined : { body, brake: 1 }; }, 90) - .5; }; const up = go(1), down = go(-1); return { up, down, top }; }
/** Tips it, creeping from 30 degrees on or not at all; seconds until 0.1 t is left (or none), the angle then, whether a unit was lost, and how far an axle rose while it stood. */
export function tips(creep: boolean, set: Set = {}) {
  const m = ready({ load: 16.8, ...set }), all = m.lot.total(); let lost = 0, at = 0, angle = 0, rose = 0; const [f0, r0] = axles(m); let quiet = 0;
  const t = drive(m, (q, t) => { lost = Math.max(lost, Math.abs(m.lot.total() - all)); if (!at && q.load! < .1) { at = t; angle = q.angle!; } if (!creep) { const [a, b] = axles(m); rose = Math.max(rose, a! - f0!, b! - r0!); quiet = q.angle! > 49.9 && !m.lot.body.runs && !m.lot.state.air.length && m.lot.ground.still ? quiet + 1 : 0; if (quiet > 60) return; } else if (at && t > at + 3) return; return { body: 1, ...(creep && q.angle! > 30 ? keep(q, 2) : { brake: 1 }) }; }, 90);
  return { m, at, angle, lost, rose, left: now(m).load!, t };
}
/** The side slope, degrees, at which it falls with its body up and a load that does not let go; and that at which it is first told that it leans. */
export function slope(aside: number, load = 16.8) {
  const tilt = { nose: 0, side: 0 }, m = ready({ load, aside, lay: plane(tilt), letsGo: 90 }); drive(m, (q) => q.angle! > 49.9 ? undefined : { body: 1, brake: 1 }, 60); let deg = 0, told = 0;
  for (; deg < 40; deg += .5) { tilt.side = Math.tan(deg * DEG); m.run.steer!({ brake: 1 }); m.run.go(5); if (!told && said(m, "It leans")) told = deg; if (fallen(m)) break; } return { falls: deg, told };
}
/** Straight at a heap 2 m high: how high the axles came, and how far the truck went past the point where its end met stone, m. */
export function bump(way: number) {
  const steep = Math.tan(35 * DEG), foot = 20, m = ready({ load: 16.8, lay: plane(undefined, (x) => Math.min(2, (way * x - foot) * steep)) }); m.run.set({ direction: way > 0 ? "forward" : "reverse" }); let rose = 0, met = 0; const end = way > 0 ? 5.605 : 3.105, meets = foot + .505 / steep;
  drive(m, (q) => way * m.state.x + end > foot - 2 ? undefined : keep(q, 10), 30); drive(m, () => { rose = Math.max(rose, ...axles(m) as number[]); met = Math.max(met, way * m.state.x + end - meets); return { throttle: 1 }; }, 10); return { rose, met, speed: now(m).speed! };
}

/** Every open line of the yardstick. */
export const lines: Record<string, () => Line[]> = {
  O1: () => { const [l, r] = [1, -1].map((w) => circle(ready({ load: 10 }), w)) as [number, number]; return [line("O1", "turning circle, left and right, m: 14.1 to 14.9, within 0.1", `${f(l, 2)} and ${f(r, 2)}`, [l, r].every((d) => d >= 14.1 && d <= 14.9) && Math.abs(l - r) <= .1)]; },
  O2: () => { const front = now(ready()).front!, sums = [0, 5, 10, 16.8].map((t) => { const q = now(ready({ load: t })); return q.front! + q.rear! - 15.1 - t; }), over = ready({ load: 17.1 }), under = ready({ load: 16.8 }); return [line("O2", "weights add up, t: within 0.1", sums.map((x) => f(x, 2)).join(", "), sums.every((x) => Math.abs(x) <= .1)), line("O2", "in front, empty, last axle down, t: 6.4 to 7.2", f(front, 2), front >= 6.4 - 1e-6 && front <= 7.2), line("O2", "says too heavy above 32.0 t, not below", `${said(over, "Too heavy")}, ${said(under, "Too heavy")}`, said(over, "Too heavy") && !said(under, "Too heavy"))]; },
  O3: () => [0, 16.8].map((t) => { const { up, down, top } = strokes(t); return line("O3", `body with ${t} t: up 27 to 35 s, down 15 to 24, 47 to 53 degrees`, `${f(up)} s, ${f(down)} s, ${f(top)}`, up >= 27 && up <= 35 && down >= 15 && down <= 24 && top >= 47 && top <= 53); }),
  O4: () => [0, 16.8].map((t) => { const m = ready({ load: t }, "auto"); let most = 0; drive(m, (q) => { most = Math.max(most, q.speed!); return { throttle: 1 }; }, 180); const { speed } = now(m); return line("O4", `flat out for 180 s with ${t} t, km/h: 78 to 81, never above 81`, `${f(speed!)}, at most ${f(most)}`, speed! >= 78 && speed! <= 81 && most <= 81); }),
  O5: () => { const m = ready({ load: 16.8, lay: plane({ nose: -.1, side: 0 }) }); m.state.v = m.state.keep = 30 / 3.6; let most = 0, jump = 0, turned = false, was = 30; drive(m, () => { const v = m.state.v * 3.6; most = Math.max(most, v); jump = Math.max(jump, Math.abs(v - was)); turned ||= v < 0; was = v; return {}; }, 60); return [line("O5", "down 10 % from 30 km/h, foot off: never above 32, no jump above 0.5", `at most ${f(most)}, at the end ${f(was)}, jumps ${f(jump, 2)}`, most <= 32 && jump <= .5 && !turned)]; },
  O6: () => [line("O6", "stands on 10 % for 60 s, nose up and down, full and empty, m: less than 0.1", ...(() => { const went = [.1, -.1].flatMap((nose) => [16.8, 0].map((load) => { const m = ready({ load, lay: plane({ nose, side: 0 }) }), x = m.state.x; drive(m, () => ({}), 60, 1); return Math.abs(m.state.x - x); })); return [went.map((x) => f(x, 3)).join(", "), went.every((x) => x < .1)] as const; })())],
  O7: () => { const r = tips(true); return [line("O7", "tipped while creeping: not a unit lost", String(r.lost), r.lost === 0), line("O7", "down to 0.1 t: after 18 to 45 s, at 28 to 53 degrees", `${f(r.at)} s, ${f(r.angle)}`, r.at >= 18 && r.at <= 45 && r.angle >= 28 && r.angle <= 53)]; },
  O8: () => { const r = tips(false), { m } = r, x = m.state.x; drive(m, (q) => m.state.x - x > 3 ? undefined : { body: 1, ...keep(q, 2) }, 30); drive(m, () => ({ body: 1, brake: 1 }), 4); const after = now(m).load!; return [line("O8", "tipped standing: at least 1 t stays, no axle rises above 0.05 m", `${f(r.left, 2)} t, ${f(r.rose, 3)} m`, r.left >= 1 && r.rose <= .05), line("O8", "after 3 m more, t: less than 0.3", f(after, 2), after < .3)]; },
  O9: () => { const a = slope(0), b = slope(-.3); return [line("O9", "body up, load hangs, side slope: stands at 5 degrees, falls between 8 and 17", f(a.falls), a.falls > 8 && a.falls <= 17), line("O9", "load 0.3 m aside: falls at least 2 sooner", f(b.falls), a.falls - b.falls >= 2), line("O9", "told at least 1 degree before", `${f(a.told)}, ${f(b.told)}`, !!a.told && !!b.told && a.falls - a.told >= 1 && b.falls - b.told >= 1)]; },
  O10: () => [1, -1].map((way) => { const { rose, met, speed } = bump(way); return line("O10", `${way > 0 ? "ahead" : "back"} into a heap at 10 km/h: no axle above 0.5 m, held within a few steps`, `${f(rose, 2)} m, ${f(met, 2)} m in, ${f(speed)} km/h`, rose <= .5 && speed < .1); }),
};
if (import.meta.main) { const only = process.argv.slice(2); for (const [id, run] of Object.entries(lines)) if (!only.length || only.includes(id)) { const t = performance.now(); for (const l of run()) console.log(`${l.ok ? "ok  " : "MISS"} ${l.id.padEnd(4)} ${l.what}: ${l.is}`); console.log(`          (${((performance.now() - t) / 1000).toFixed(1)} s)`); } }
