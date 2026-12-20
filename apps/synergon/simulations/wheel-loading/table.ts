// How the machine behaves beside what is published of it or wanted of it, line by line as the yardstick numbers them (D1 to D21): bun simulations/wheel-loading/table.ts
// Each line says what it knows: "fitted", a number of the model was set by it; "held back", it was not, and the model has to meet it.
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues, traced } from "../../generator/simulations.ts";
import { buildEdition, editions } from "../../server/room-library.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import { nodesFromGlb } from "../../shared/kinematics.ts";
import type { Fact } from "../../shared/component-card.ts";
import type { Values } from "../../shared/simulation.ts";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { first, open, simulation } from "./model.ts";
import { LORRY } from "./today.ts";

export const lib = read([import.meta.dir + "/..", COMMON]); const loader = card(lib, "wheel-loader", "");
/** The model as it is built now: the run reads its linkage. */
export const nodes = await (async () => { const dir = mkdtempSync(join(tmpdir(), "wheel-loading-")), e = editions.find((e) => e.asset === loader.id)!; try { await buildEdition(e, dir); return nodesFromGlb(readFileSync(join(dir, e.asset + ".glb"))); } finally { rmSync(dir, { recursive: true, force: true }); } })();
const own = lib.comps.get("wheel-loading")!, given = (more: Fact[]): Values => ({ ...simulationValues(simulation, { ...loader, facts: [...more, ...loader.facts] }, [...more, ...facts(lib, own)], lib.words), ...traced(simulation, nodes) });
/** In gravel, and in crushed stone: what component.toml says of the stuff, laid over the loader's own values. */
export const ours = given([]), stone = given(facts(lib, own.types["crushed-stone"]!));
const fact = (name: string) => loader.facts.find((f) => f.name === name)!.value as number, T = 1.6e-7, DEG = 180 / Math.PI, RATED = 10425;

type Rig = ReturnType<typeof open>; type Hands = Record<string, number>;
/** The readings, the speed below nought in reverse. */
const now = (m: Rig) => ({ ...m.run.read(), speed: m.state.v * 3.6 }) as Record<string, number>;
/** Hands that look every tenth of a second, until there is nothing more to do. */
export function drive(m: Rig, hands: (q: Record<string, number>, t: number) => Hands | undefined, most = 60, every = .1) { let t = 0; for (; t < most - 1e-9; t += every) { const h = hands(now(m), t); if (!h) break; m.run.steer!(h); m.run.go(every); } return t; }
export const ready = (start: string, values: Values = ours, direction = "neutral") => { const m = open(values, start); m.run.set({ "parking-brake": "off", direction }); return m; };
const loaded = (m: Rig, kg: number) => { m.state.bucket = Math.round(kg / m.v.density / 1e-7); return m; }, /** Alone on hard ground, far from heap, lorry and wall. */
  flat = (m: Rig) => { m.state.x = -500; return m; }, total = (m: Rig) => m.yard.total() + m.state.bucket, stop = (m: Rig) => drive(m, (q) => Math.abs(q.speed!) < .05 ? undefined : { brake: 1 }, 15);
/** Heavier stuff, so that the standard's loads fit in the bucket. */
const DENSE = 3e3, WEIGHT = { ...ours, "density": DENSE };

/** Into the heap from where it stands, by one of the ways people do it: the good one until the bucket is back, the others for so many seconds. */
export function bite(m: Rig, way: "good" | "curl" | "push", patience = 4) {
  let met = -1, low = 9e9, spun = 0; m.run.set({ direction: "forward" });
  const took = drive(m, (q, t): Hands | undefined => {
    if (met < 0) { if (m.state.holds > 5e3) { met = t; spun = q.spin!; } else return { throttle: q.speed! < 4 ? .5 : 0 }; }
    const since = t - met, full = q.load! * 1000 / fact("bucket-load"); if (since > 1) low = Math.min(low, q.engine!);
    if (way === "push") return since > patience ? undefined : { throttle: 1 }; if (way === "curl") return since > patience ? undefined : { throttle: 1, tilt: 1 };
    if (q.angle! > 46 || since > 14) return; if (full > .93 || q.angle! > 40) return { throttle: .5, tilt: 1, lift: .3 };
    return { throttle: 1, lift: since > .2 && q.speed! < 3.4 ? .5 : 0, tilt: since > 1.2 ? q.speed! < 1.8 || full > .6 ? .6 : .15 : 0 };
  }, 25); return { took: took - met, low, spun: now(m).spin! - spun };
}
/** Back, level off and stand: what is in the bucket then, kg. */
export function out(m: Rig, far = 5) { const x = m.state.x, y = m.state.y; m.run.steer!({ brake: 1, tilt: 1 }); m.run.go(.4); m.run.set({ direction: "reverse" }); drive(m, (q) => Math.hypot(m.state.x - x, m.state.y - y) > far ? undefined : { throttle: q.speed! > -8 ? .6 : 0, tilt: q.angle! < 46 ? 1 : 0, lift: q.height! < .55 ? .3 : 0 }, 20); stop(m); m.run.set({ direction: "neutral" }); return m.state.bucket * T * 1000; }

/** One short cycle as a trained person drives it: fill, back with a bend, to the lorry while the arms go up, tip, back, and before the heap again. Seconds of each part. */
export function cycle(m: Rig, place: number) {
  const s = m.state, began = [m.run.time], far = (x: number, y: number) => Math.hypot(s.x - x, s.y - y), to = (x: number, y: number) => { const e = Math.atan2(y - s.y, x - s.x) - s.yaw - s.bend; return Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 3)); }, part = () => began.push(m.run.time), go = (direction: string) => m.run.set({ direction });
  bite(m, "good"); part(); m.run.steer!({ "brake-left": 1, tilt: 1 }); m.run.go(.3); go("reverse"); const { x, y } = s;
  drive(m, (q) => far(x, y) > 8.5 ? undefined : { throttle: q.speed! > -9 ? .9 : 0, tilt: q.angle! < 45 ? 1 : 0, lift: far(x, y) > 2 ? 1 : 0, steer: far(x, y) > 1.5 && q.bend! > -33 ? -1 : 0 }, 20); part(); go("forward");
  drive(m, (q) => { const room = across(m) - 5.2, near = room < 2.5 && q.height! < 4.4; return room <= 0 ? undefined : { throttle: near ? 1 : q.speed! < Math.max(3, room * 2) ? room < 2.5 ? .5 : 1 : 0, lift: q.height! < 4.62 ? 1 : 0, steer: to(LORRY.x, LORRY.y), "brake-left": near || q.speed! > Math.max(4, room * 3) ? .8 : 0 }; }, 30); part();
  drive(m, (q) => q.load! < .15 ? undefined : { tilt: -1, throttle: 1, "brake-left": 1 }, 6); part(); go("reverse"); const at = { x: s.x, y: s.y }; drive(m, (q) => far(at.x, at.y) > 7.5 ? undefined : { throttle: q.speed! > -9 ? .9 : 0, tilt: q.angle! < 0 ? 1 : 0, lift: across(m) > 7.4 ? -1 : 0, steer: across(m) > 6.4 && q.bend! < 33 ? 1 : 0 }, 20); part();
  m.run.set({ direction: "forward", "return-to-dig": "on" }); drive(m, (q) => s.x > 5.5 && (q.height! < .45 || s.x > 8) ? undefined : { throttle: q.speed! < 8 && (s.x < 4.5 || q.height! < 1) ? .9 : 0, lift: q.height! > .42 ? -1 : 0, steer: to(s.x + 5, place) }, 20); part(); return began.slice(1).map((b, i) => b - began[i]!);
}
/** How far the middle of the machine is from the middle of the lorry, straight across it, m. */
const across = (m: Rig) => (LORRY.x - m.state.x) * Math.sin(LORRY.yaw) - (LORRY.y - m.state.y) * Math.cos(LORRY.yaw);
const round = (x: number, d = 1) => x.toFixed(d), near = (x: number, to: number, share: number) => Math.abs(x / to - 1) <= share;
export interface Line { id: string; what: string; wanted: string; how: "fitted" | "held back" | "wanted"; run(): { ours: string; in: boolean } }
export const lines: readonly Line[] = [
  { id: "D1", what: "Top speed in each gear, forward and reverse, km/h", wanted: "6.7 11.6 21.7 36.5 and 6.6 11.4 21.4 36.1, within 5 %", how: "fitted", run() {
    const all = [1, -1].map((way) => [1, 2, 3, 4].map((gears) => { const r = ours.ratios as number[], m = flat(ready("yard", { ...ours, ratios: gears === 1 ? [r[0]!, r[0]! - .01] : r.slice(0, gears) }, way > 0 ? "forward" : "reverse")); drive(m, () => ({ throttle: 1 }), 12 + gears * 4); return Math.abs(now(m).speed!); }));
    return { ours: all.map((a) => a.map((x) => round(x)).join(" ")).join(" and "), in: all.every((a, i) => a.every((x, k) => near(x, (i ? [6.6, 11.4, 21.4, 36.1] : [6.7, 11.6, 21.7, 36.5])[k]!, .05))) }; } },
  { id: "D2", what: "Standstill to 20 km/h, empty, s", wanted: "4 to 8, never under 3", how: "wanted", run() { const t = drive(flat(ready("yard", ours, "forward")), (q) => q.speed! >= 20 ? undefined : { throttle: 1 }, 30); return { ours: round(t), in: t >= 4 && t <= 8 }; } },
  { id: "D3", what: "Full bend, slow: circle outside the bucket; outer and inner tyre, m", wanted: "15.76; 7.10, 3.96, within 3 %", how: "held back", run() {
    const m = flat(ready("yard", ours, "forward")); drive(m, (q) => q.bend! > 36.9 ? undefined : { steer: 1, throttle: .3 }, 12); const at = (x: number, y: number) => { const s = m.state, a = s.yaw + s.bend; return [s.x + x * Math.cos(a) - y * Math.sin(a), s.y + x * Math.sin(a) + y * Math.cos(a)]; };
    const tip = 1.85 + 3.14, on = [[tip, -1.7], [1.85, -1.575], [1.85, 1.575]], seen = on.map(() => [9e9, -9e9, 9e9, -9e9]); drive(m, () => { for (const [i, [x, y]] of on.entries()) { const p = at(x!, y!), b = seen[i]!; b[0] = Math.min(b[0]!, p[0]!); b[1] = Math.max(b[1]!, p[0]!); b[2] = Math.min(b[2]!, p[1]!); b[3] = Math.max(b[3]!, p[1]!); } return { throttle: .3 }; }, 40);
    const [a, b, c] = seen.map((s) => (s[1]! - s[0]! + s[3]! - s[2]!) / 4); return { ours: `${round(2 * a!, 2)}; ${round(b!, 2)}, ${round(c!, 2)}`, in: near(2 * a!, 15.76, .03) && near(b!, 7.1, .03) && near(c!, 3.96, .03) }; } },
  { id: "D4", what: "Bending stop to stop with the engine up, s; let go half way: drift in 10 s, degrees", wanted: "2 to 4; under 1", how: "held back", run() {
    const m = flat(ready("yard")); drive(m, (q, t) => q.bend! < -36.99 && t > 2 ? undefined : { steer: -1, throttle: 1 }); const t = drive(m, (q) => q.bend! > 36.99 ? undefined : { steer: 1, throttle: 1 }, 20, .02), n = flat(ready("yard")); drive(n, (q) => q.bend! > 18 ? undefined : { steer: 1, throttle: 1 }); n.run.steer!({}); n.run.go(.5); const b = now(n).bend!; n.run.go(10); const drift = now(n).bend! - b;
    return { ours: `${round(t)}; ${round(drift, 2)} at ${round(b)}`, in: t >= 2 && t <= 4 && Math.abs(drift) < 1 }; } },
  { id: "D5", what: "Bending while it stands: front half and rear half swing, degrees", wanted: "both, against each other", how: "wanted", run() { const m = flat(ready("yard")); m.run.steer!({ steer: 1, throttle: 1 }); m.run.go(1.2); const rear = m.state.yaw * DEG, front = rear + now(m).bend!; return { ours: `${round(front)} and ${round(rear)}`, in: front > 5 && rear < -5 }; } },
  { id: "D6", what: "Raise 10.4 t, dump, lower empty, engine up, s", wanted: "6.8, 1.6, 3.2, together 11.6, within 10 %", how: "fitted", run() {
    const m = loaded(flat(ready("yard", WEIGHT)), RATED), lag = fact("lever-delay"); drive(m, (q, t) => t > 3 ? undefined : { lift: -1, throttle: 1 }); m.run.go(1); const up = drive(m, (q) => q.lifted! > .767 ? undefined : { lift: 1, throttle: 1 }, 30, .02) - lag, a = now(m).height!; m.state.bucket = 0; m.run.steer!({ tilt: 1, throttle: 1 }); m.run.go(3);
    const dump = drive(m, (q) => q.angle! < -47.5 ? undefined : { tilt: -1, throttle: 1 }, 9, .02) - lag; m.run.steer!({ tilt: 1, throttle: 1 }); m.run.go(3); const down = drive(m, (q) => q.lifted! < .03 ? undefined : { lift: -1 }, 20, .02) - lag, all = up + dump + down;
    return { ours: `${round(up)}, ${round(dump)}, ${round(down)}, together ${round(all)}`, in: a > 4.6 && near(up, 6.8, .1) && near(dump, 1.6, .1) && near(down, 3.2, .1) && near(all, 11.6, .1) }; } },
  { id: "D7", what: "The same raise with the pedal up takes longer by", wanted: "at least 2 times", how: "wanted", run() { const t = [1, 0].map((throttle) => { const m = loaded(flat(ready("yard", WEIGHT)), RATED); return drive(m, (q) => q.lifted! > .767 ? undefined : { lift: 1, throttle }, 40, .05); }); return { ours: round(t[1]! / t[0]!), in: t[1]! / t[0]! >= 2 }; } },
  { id: "D8", what: "Raise and push at once against the heap: the engine drops to, rpm", wanted: "at least a fifth under 1,980, over 800", how: "wanted", run() { const m = ready("pile"), low = bite(m, "good").low; return { ours: round(low, 0), in: low < 1584 && low > 800 }; } },
  { id: "D9", what: "The good bucket, five places: part of 5.2 m3, %; load, t; time in the heap, s", wanted: "95 to 110; 8 to 9.5 (an expert 5 to 10)", how: "held back", run() { const all = [0, 1.1, -2.2, 3.05, -4.4].map((y) => { const m = ready("pile"); m.state.y = y; const { took } = bite(m, "good"); return [out(m), took]; }), p = all.map((a) => a[0]! / 1600 / 5.2 * 100); return { ours: `${p.map((x) => round(x, 0)).join(" ")}; ${round(Math.min(...all.map((a) => a[0]!)) / 1000)} to ${round(Math.max(...all.map((a) => a[0]!)) / 1000)}; ${round(all[0]![1]!)}`, in: p.every((x) => x >= 95 && x <= 110) && all.every((a) => a[0]! >= 8000 && a[0]! <= 9500) }; } },
  { id: "D10", what: "Wrong: roll back at once and push on, for 4 s and for 7. Part of the good bucket, %; wheels spin, s; t a minute with 20 s for the rest of the round; each beside the good way", wanted: "50 to 75; longer; at least a tenth fewer", how: "fitted", run() {
    const way = (how: "good" | "curl", patience?: number) => { const m = ready("pile"), { took, spun } = bite(m, how, patience), t = out(m) / 1000; return { t, spun, pace: t / (took + 20) * 60 }; }, good = way("good"), bad = [4, 7].map((s) => way("curl", s));
    return { ours: `${bad.map((b) => round(b.t / good.t * 100, 0)).join(" ")}; ${bad.map((b) => round(b.spun)).join(" ")} and ${round(good.spun)}; ${bad.map((b) => round(b.pace)).join(" ")} and ${round(good.pace)}`, in: bad.every((b) => b.t >= good.t * .5 && b.t <= good.t * .75 && b.spun > good.spun && b.pace < good.pace * .9) }; } },
  { id: "D11", what: "Wrong: push only. Part of the good bucket, %; wheels spin after, s", wanted: "at most 70; within 3", how: "held back", run() {
    const m = ready("pile"), g = ready("pile"); bite(g, "good"); const good = out(g); let spin = 99; { const n = ready("pile"); let met = -1; n.run.set({ direction: "forward" }); drive(n, (q, t): Hands | undefined => { if (met < 0 && n.state.holds > 5e3) met = t; if (q.spin! > .1) { spin = t - met; return; } return { throttle: met < 0 && q.speed! >= 4 ? 0 : met < 0 ? .5 : 1 }; }, 12); }
    bite(m, "push"); const part = out(m) / good * 100; return { ours: `${round(part, 0)}; ${round(spin)}`, in: part <= 70 && spin <= 3 }; } },
  { id: "D12", what: "Out of D11: the spin stops after raising a little, or easing the pedal, s", wanted: "within 1, the answer of the arms aside", how: "held back", run() { const t = ([{ throttle: 1, lift: .6 }, { throttle: .3 }] as Hands[]).map((h) => { const m = ready("pile"); bite(m, "push", 3); let last = now(m).spin!; return drive(m, (q, t): Hands | undefined => { const on = q.spin! > last; last = q.spin!; return t && !on ? undefined : h; }, 6); }); return { ours: t.map((x) => round(x)).join(" and "), in: t[0]! <= 1 + fact("lever-delay") && t[1]! <= 1 }; } },
  { id: "D14", what: "Ten buckets, dug and tipped beside: gravel lost, units; the heap's face comes to rest at, degrees", wanted: "under 2 %; 35 to 40", how: "held back", run() {
    const m = ready("pile"), all = total(m); for (let k = 0; k < 10; k++) { Object.assign(m.state, { x: 4, y: (k % 5 - 2) * 2.5, yaw: 0, bend: 0, v: 0, tyres: 0 }); drive(m, (q) => q.height! < .42 && Math.abs(q.angle!) < 1 ? undefined : { tilt: Math.max(-1, Math.min(1, -q.angle! / 10)), lift: q.height! > .42 ? -.5 : 0 }, 12); bite(m, "good"); out(m, 4); m.run.steer!({ tilt: -1, throttle: 1 }); m.run.go(5); } m.run.steer!({}); m.run.go(10);
    let steep = 0; for (const y of [0, 2.5, -2.5, 4]) { const h = (x: number) => m.yard.high(x, y); for (let x = 12; x < 18; x += .5) if (h(x) > .4) steep = Math.max(steep, Math.atan((h(x + 1) - h(x)) * 1) * DEG); } return { ours: `${total(m) - all}; ${round(steep)}`, in: total(m) === all && steep > 33 && steep < 41 }; } },
  { id: "D15", what: "Full against empty: to 10 km/h, s; stop from 10, m; nose down, degrees; raise, s", wanted: "each more when full", how: "wanted", run() { const [e, f] = [0, 8700].map((kg) => { const m = loaded(flat(ready("yard", ours, "forward")), kg); m.run.go(1); const nose = m.state.pitch * DEG, t = drive(m, (q) => q.speed! >= 10 ? undefined : { throttle: 1 }, 20, .02), x = m.state.x; stop(m); const far = m.state.x - x; m.run.set({ direction: "neutral" }); const up = drive(m, (q) => q.lifted! > .767 ? undefined : { lift: 1, throttle: 1 }, 30, .05); return [t, far, nose, up]; }); return { ours: f!.map((x, i) => `${round(e![i]!, 2)} to ${round(x, 2)}`).join("; "), in: f!.every((x, i) => x > e![i]! + (i < 2 ? .05 : 0)) }; } },
  { id: "D16", what: "Spilt of a full bucket: 10 km/h on flat ground; 20 km/h over bumps; bucket not rolled back, %", wanted: "at most 1; 1 to 10; over 10", how: "held back", run() {
    const go = (kmh: number, bump: number, angle: number) => { const m = ready("yard", ours, "forward"); m.yard.ground.lay((x, y) => bump * (1 + Math.sin(x * 1.9) * Math.sin(y * 1.3 + x * .4))); m.state.x = -24; loaded(m, 8700); drive(m, (q) => q.angle! <= angle ? undefined : { tilt: -.3 }, 6); m.run.steer!({}); m.run.go(.5); drive(m, (q) => m.state.x > 8 ? undefined : { throttle: q.speed! < kmh ? 1 : .2 }, 30); drive(m, (q) => q.speed! < .05 ? undefined : { brake: .4 }, 15); return (1 - m.state.bucket * T * 1000 / 8700) * 100; };
    const a = go(10, 0, 47), b = go(20, .07, 47), c = go(10, 0, 10); return { ours: [a, b, c].map((x) => round(x)).join("; "), in: a <= 1 && b >= 1 && b <= 10 && c > 10 }; } },
  { id: "D17", what: "Tip on the lorry: edge clears its side by, m; time to empty, s; buckets to fill it", wanted: "0.2 or more; about 1.6; 3 or 4", how: "held back", run() {
    const m = ready("lorry"), room = (ours.bodyLong as number) * (ours.bodyWide as number) * ((ours.bodySide as number) - (ours.bodyFloor as number)); let clear = 0, took = 0, n = 0;
    for (; n < 8 && m.yard.load.total() * 1e-7 < room * .75; n++) { const was = first(m.v, "lorry"); Object.assign(m.state, { x: was.x, y: was.y, v: 0, tyres: 0, way: 0 }); loaded(m, 8700); tip(m, (c, t) => { clear = c; took = t; }); m.run.set({ direction: "reverse" }); drive(m, () => across(m) > 9 ? undefined : { throttle: .4, tilt: 1 }, 12); stop(m); m.run.set({ direction: "neutral" }); }
    return { ours: `${round(clear, 2)}; ${round(took)}; ${n}`, in: clear >= .2 && took < 2.6 && (n === 3 || n === 4) && !now(m).touches }; } },
  { id: "D18", what: "Short cycle, heap to lorry and back, from three places, s; of which filling; on the lorry, t; spilt, %; touched", wanted: "22 to 45; about 10; a bucket each; at most 1; never", how: "held back", run() {
    const all = [0, 1, -1].map((y) => { const m = ready("pile"); m.state.y = y; const c = cycle(m, y); return { t: c.reduce((a, b) => a + b, 0), fill: c[0]!, on: m.yard.load.total() * T, spilt: now(m).spill! / 1000, touches: m.state.touches }; });
    return { ours: `${all.map((c) => round(c.t)).join(" ")}; ${round(all[0]!.fill)}; ${all.map((c) => round(c.on)).join(" ")}; ${round(Math.max(...all.map((c) => c.spilt / c.on)) * 100)}; ${all.reduce((a, c) => a + c.touches, 0)}`, in: all.every((c) => c.t >= 22 && c.t <= 45 && c.on > 7.5 && c.spilt < c.on * .01 && !c.touches) }; } },
  { id: "D19", what: "Load that lifts the rear wheels, arms level: straight, bent 35, bent 37 degrees, t", wanted: "23.77, 21.15, 20.85, within 7 %", how: "fitted", run() {
    // what is left on the rear wheels falls evenly with the load: two loads say where it ends
    const at = [0, 35, 37].map((bend) => { const m = flat(ready("yard", { ...WEIGHT, damp: .9 })); Object.assign(m.state, { lift: .405, tilt: .455, bend: bend / DEG }); const [a, b] = [1e4, 18e3].map((kg) => { for (let k = 1; k <= 20; k++) { loaded(m, Math.max(now(m).load! * 1000, kg * k / 20)); m.run.go(.3); } m.run.go(4); return now(m).rear!; }); return 18 + 8 * b! / (a! - b!); }); return { ours: at.map((x) => round(x, 2)).join(", "), in: at.every((x, i) => near(x, [23.77, 21.15, 20.85][i]!, .07)) }; } },
  { id: "D20", what: "Full bucket: least weight on the rear tyres, braking hard, t: high, then carried low", wanted: "high much less than low", how: "wanted", run() { const at = [.768, .068].map((lift) => { const m = loaded(flat(ready("yard", ours, "forward")), 8700); Object.assign(m.state, { lift, tilt: .45 }); m.run.go(1); drive(m, (q) => q.speed! > 12 ? undefined : { throttle: .7 }, 12); let least = 9e9; drive(m, (q, t) => { least = Math.min(least, now(m).rear!); return Math.abs(q.speed!) < .05 && t > .5 ? undefined : { brake: 1 }; }, 6, .02); if (lift > .5) drive(m, (q, t): Hands | undefined => { least = Math.min(least, now(m).rear!); return t > 2 ? undefined : { lift: t < 1.2 ? -1 : 0 }; }, 3, .02); return least; }); return { ours: at.map((x) => round(x)).join(", "), in: at[0]! < at[1]! * .6 }; } },
  { id: "D21", what: "Service brake, loaded, from 20 and 30 km/h, m", wanted: "2.6 to 10.3, under 20.7 (likely 3 to 6 from 20)", how: "held back", run() { const d = [20, 30].map((v) => { const m = loaded(flat(ready("yard", ours, "forward")), 8700); drive(m, (q) => q.speed! >= v ? undefined : { throttle: 1 }, 40); const x = m.state.x; stop(m); return m.state.x - x; }); return { ours: d.map((x) => round(x)).join(", "), in: d[0]! > 2.6 && d[0]! < 10.3 && d[1]! < 20.7 }; } },
];
/** Raise, close up to the lorry, tip. */
function tip(m: Rig, say: (clear: number, took: number) => void) {
  drive(m, (q) => q.height! > 4.62 ? undefined : { lift: 1, throttle: 1 }, 12); m.run.set({ direction: "forward" }); drive(m, (q) => across(m) < 5.15 ? undefined : { throttle: q.speed! < 3 ? .3 : 0 }, 15); stop(m); m.run.set({ direction: "neutral" });
  let low = 9, t0 = -1; const t = drive(m, (q, t) => { if (t0 < 0 && m.state.pours) t0 = t; const a = q.angle! / DEG; low = Math.min(low, q.height! + 1.6 * Math.sin(a) - .41 * Math.cos(a)); return q.load! < .05 ? undefined : { tilt: -1, throttle: 1, brake: 1 }; }, 8); say(low - (ours.bodySide as number), t - t0); m.run.steer!({}); m.run.go(1.5);
}

if (import.meta.main) {
  const only = process.argv.slice(2); let out = 0; for (const l of lines) { if (only.length && !only.includes(l.id)) continue; const t = performance.now(), r = l.run(); if (!r.in) out++; console.log(`${r.in ? "in " : "OUT"} ${l.id.padEnd(4)} ${l.what}\n         ours ${r.ours}   |   ${l.how}: ${l.wanted}   (${((performance.now() - t) / 1000).toFixed(1)} s)`); }
  console.log(out ? `${out} outside` : "all inside");
}
