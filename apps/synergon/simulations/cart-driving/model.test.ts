// The golf cart's run, held against its fact sheet, driven badly on purpose, and driven once round the course by the careful driver.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import { KINDS, type World } from "../../shared/simulation.ts";
import type { State } from "../patrol-driving/model.ts";
import { BEGIN, GREENS, high, HOLLOW, kind, PATH, PATH_WIDE, SOLIDS, WORLD } from "../practice-course.ts";
import { open, simulation } from "./row.ts";

const lib = read([import.meta.dir + "/..", import.meta.dir + "/../../assets", COMMON]), sheet = card(lib, "golf-cart", ""), ours = simulationValues(simulation, sheet, facts(lib, lib.comps.get("cart-driving")!), lib.words), fact = (name: string) => sheet.facts.find((f) => f.name === name)!.value as number;
type Rig = ReturnType<typeof open>; const G = 9.81, DEG = 180 / Math.PI, now = (m: Rig) => m.run.read() as Record<string, number>, said = (m: Rig, part: string) => m.run.notes().filter((n) => n.text.includes(part)).length, is = (name: typeof KINDS[number]) => KINDS.indexOf(name);
/** Somewhere on the course, brake off, in gear, at so many km/h; or on a ground of our own, endless and with nothing on it. */
const at = (speed = 0, more: Partial<State> = {}, start = "dry") => { const m = open(ours, start); m.run.set({ "parking-brake": "off", direction: speed < 0 ? "reverse" : "forward" }); Object.assign(m.state, { v: speed / 3.6, brakes: 0, driver: false, ...more }); return m; };
const go = (m: Rig, levers: Record<string, number>, seconds: number) => { m.run.steer!(levers); m.run.go(seconds); return now(m); };
/** Seconds until something is so. */
const until = (m: Rig, levers: Record<string, number>, so: (q: Record<string, number>) => boolean, most = 60) => { let t = 0; for (; t < most && !so(now(m)); t += 1 / 120) go(m, levers, 1 / 120); return t; };
/** Metres to a stand. */
const stop = (m: Rig, levers: Record<string, number> = { brake: 1 }) => { const { x, y } = m.state; until(m, levers, (q) => q.speed === 0); return Math.hypot(m.state.x - x, m.state.y - y); };
/** Far outside the field the land is level, and long grass; there is room for anything. */
const OUTSIDE = { x: 400, y: 400, yaw: 0 };
/** Level short grass with room to stop on, and the way along it: on the first fairway. */
const LAWN = { x: -20, y: -16.5, yaw: .12 };

describe("the course", () => {
  test("it is gentle: the path nowhere steeper than 4 degrees, the grass hardly over 5, the greens almost level, the edges at height 0", () => {
    const n = PATH.length, rise = Math.max(...PATH.map(([x, y], i) => { const [p, q] = PATH[(i + 6) % n]!; return Math.abs(high(p, q) - high(x, y)) / Math.hypot(p - x, q - y); })); expect(Math.atan(rise) * DEG).toBeLessThan(4);
    let steep = 0; for (let x = -79; x < 79; x++) for (let y = -59; y < 59; y++) if (kind(x, y) !== is("sand") && kind(x + 1, y) !== is("sand") && kind(x, y + 1) !== is("sand") && Math.min(...HOLLOW.along.map(([a, b]) => Math.hypot(x - a, y - b))) > HOLLOW.slope + 1) steep = Math.max(steep, Math.hypot(high(x + 1, y) - high(x, y), high(x, y + 1) - high(x, y))); expect(Math.atan(steep) * DEG).toBeLessThan(5.5);
    for (const g of GREENS) { const z = Array.from({ length: 60 }, (_, i) => high(g.x + g.radius * (i % 3 + 1) / 3 * Math.cos(i), g.y + g.radius * (i % 3 + 1) / 3 * Math.sin(i))); expect(Math.max(...z) - Math.min(...z)).toBeLessThan(.15); expect(kind(g.x, g.y)).toBe(is("green")); }
    for (let x = -80; x <= 80; x++) for (const y of [-59.7, 59.7]) expect(Math.abs(high(x, y))).toBeLessThan(.01);
  });
  test("the path is closed and stone all the way, its tightest bend about 6 m; the start stands on it and looks towards the first green", () => {
    const n = PATH.length, round = PATH.map((_, i) => { const [a, b, c] = [PATH[(i + n - 8) % n]!, PATH[i]!, PATH[(i + 8) % n]!], p = Math.atan2(b[1] - a[1], b[0] - a[0]), q = Math.atan2(c[1] - b[1], c[0] - b[0]), turn = Math.abs(Math.atan2(Math.sin(q - p), Math.cos(q - p))); return (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2 / Math.max(turn, 1e-6); });
    expect(Math.min(...round)).toBeWithin(5, 7.5); expect(PATH.every(([x, y]) => kind(x, y) === is("path"))).toBe(true); expect(Math.max(...PATH.map(([x, y], i) => Math.hypot(x - PATH[(i + 1) % n]![0], y - PATH[(i + 1) % n]![1])))).toBeLessThan(.6);
    expect(kind(BEGIN.x, BEGIN.y)).toBe(is("path")); expect(Math.abs(Math.atan2(GREENS[0].y - BEGIN.y, GREENS[0].x - BEGIN.x) - BEGIN.yaw) * DEG).toBeLessThan(15);
  });
  test("whoever only holds the pedal down at the start hits nothing for ten seconds", () => { const m = at(0); go(m, { throttle: 1 }, 10); expect(now(m).touches).toBe(0); expect(now(m).speed!).toBeGreaterThan(18); });
  test("what stands on it stands on the ground, off the path, and once under each name; every kind of ground is there", () => {
    const w: World = WORLD, names = w.things.map((t) => t.id); expect(new Set(names).size).toBe(names.length); expect(new Set(w.things.map((t) => t.is))).toEqual(new Set(["house", "flag", "tree", "post"])); expect(w.grass).toBe(true);
    for (const t of w.things) { expect(t.at.z).toBe(high(t.at.x, t.at.y)); expect(Math.hypot(t.at.x - BEGIN.x, t.at.y - BEGIN.y)).toBeGreaterThan(8); expect(Math.min(...PATH.map(([x, y]) => Math.hypot(x - t.at.x, y - t.at.y)))).toBeGreaterThan(PATH_WIDE / 2 + (t.is === "post" ? .3 : 1)); }
    const { kinds, heights, long, wide } = w.fields[0]!.field; expect([kinds!.length, heights.length]).toEqual([long * wide, long * wide]); expect(KINDS.map((_, k) => kinds!.includes(k))).toEqual(KINDS.map(() => true));
  });
});
describe("beside its fact sheet", () => {
  test("every reading has a value inside its scale, from every start and at top speed", () => {
    for (const { id } of simulation.starts) { const m = open(ours, id); for (const s of [0, 1 / 120, 6]) { go(m, { go: 1 }, s); const q = now(m); expect(simulation.readings.filter((r) => !Number.isFinite(q[r.id]!) || q[r.id]! < r.from - 1e-6 || q[r.id]! > r.to + 1e-6).map((r) => `${r.id} ${q[r.id]}`)).toEqual([]); } }
    const by = [...simulation.settings.map((s) => [...new Set(s.options.flatMap((o) => o.by ?? []))]), ...simulation.controls!.map((c) => c.by.flat())].flat(); expect(by.filter((k, i) => by.indexOf(k) !== i || ["Enter", "KeyC", "KeyM", "button8", "button9", "button14", "button15"].includes(k))).toEqual([]);
    for (const reading of Object.values(simulation.sounds!)) expect(simulation.readings.map((r) => r.id)).toContain(reading);
  });
  test("forward it reaches its top speed on the path and no more; in reverse its slower one; long grass and sand hold it back", () => {
    const m = at(0, OUTSIDE), rough = (until(m, { throttle: 1 }, () => false, 30), now(m).speed!); expect(rough).toBeWithin(17, 22); const free = at(0, LAWN); let top = 0; until(free, { throttle: 1 }, (q) => (top = Math.max(top, q.speed!), free.state.x > 28)); expect(top).toBeWithin(23, 24.3);
    const back = at(-1, { ...LAWN, x: 20 }); let most = 0; until(back, { throttle: 1 }, (q) => (most = Math.max(most, q.speed!), back.state.x < -10)); expect(most).toBeWithin(9.4, 10.2); expect(now(back).back).toBe(-1);
  });
  test("strong from a stand: 10 km/h in a second and a half, 20 in five", () => { const m = at(0, LAWN); expect(until(m, { throttle: 1 }, (q) => q.speed! >= 10)).toBeWithin(.8, 1.6); expect(until(at(0, LAWN), { throttle: 1 }, (q) => q.speed! >= 20)).toBeWithin(2.5, 5); });
  test("from 24 km/h it stops on short grass in what its sheet says, and what the page foretells comes true; wet, it takes longer", () => {
    const run = (start: string) => { const m = at(24, LAWN, start); m.run.go(1 / 120); const told = now(m).braking!; return [stop(m), told] as const; }, [dry, told] = run("dry"), [wet] = run("wet"); console.log(`stops: ${dry.toFixed(2)} m dry, ${wet.toFixed(2)} m wet, foretold ${told.toFixed(2)} m`);
    expect(Math.abs(dry - fact("stops-in"))).toBeLessThan(1); expect(Math.abs(dry - told)).toBeLessThan(.8); expect(wet / dry).toBeWithin(1.25, 1.8);
  });
  test("its tightest circle is the stated one, over the outer front tyre", () => {
    const m = at(4, OUTSIDE), v = m.v; until(m, { steer: 1, throttle: .5 }, () => false, 3); const pts: number[] = []; for (let i = 0; i < 2400; i++) { const u = now(m).speed!; go(m, { steer: 1, throttle: u < 4 ? .6 : .2 }, 1 / 60); const { x, y, yaw } = m.state; pts.push(x + v.base * Math.cos(yaw) + (v.track + v.tyre) / 2 * Math.sin(yaw)); }
    const across = Math.max(...pts) - Math.min(...pts); console.log(`circle: ${across.toFixed(2)} m`); expect(across).toBeWithin(5.4, 5.8);
  });
  test("with the foot off it gets slower by itself, gently at the end, stands, and stays on a slope", () => {
    const m = at(20, LAWN); go(m, {}, 1); expect(20 - now(m).speed!).toBeWithin(3.4, 4.8); expect(now(m).battery!).toBeLessThan(-.5); const t = until(m, {}, (q) => q.speed === 0); expect(t).toBeLessThan(8);
    // the steepest place of the grass, down it, across it and up it
    let steep = 0, x = 0, y = 0; for (let i = -70; i < 70; i++) for (let j = -50; j < 50; j++) { const s = Math.hypot(high(i + 1, j) - high(i - 1, j), high(i, j + 1) - high(i, j - 1)); if (s > steep && kind(i, j) !== is("sand") && SOLIDS.every((q) => Math.hypot(q.x - i, q.y - j) > 6)) { steep = s; x = i; y = j; } }
    const down = Math.atan2(high(x, y - 1) - high(x, y + 1), high(x - 1, y) - high(x + 1, y)); for (const yaw of [down, down + Math.PI / 2, down + Math.PI]) for (const direction of ["forward", "neutral"]) { const c = at(0, { x, y, yaw }); c.run.set({ direction }); go(c, {}, 10); expect(Math.hypot(c.state.x - x, c.state.y - y)).toBeLessThan(.01); expect(go(c, { throttle: direction === "forward" ? 1 : 0 }, 2).speed! > 5).toBe(direction === "forward"); }
  });
});
describe("on the course", () => {
  test("downhill it goes no faster than its top speed, pedal down or in neutral", () => {
    let most = 0; for (let a = 0; a < 12; a++) for (const direction of ["forward", "neutral"]) { const yaw = a * Math.PI / 6, m = at(24, { x: -6, y: 2, yaw }); m.run.set({ direction }); for (let i = 0; i < 90 && !m.state.touches; i++) { most = Math.max(most, go(m, { throttle: 1 }, 1 / 20).speed!); } } expect(most).toBeWithin(23.5, 24.4);
  });
  test("it lies on its four wheels: nose up where the ground rises before it, left side up where it rises to its left, and nothing trembles", () => {
    for (const [x, y, yaw] of [[-20, 0, 0], [10, 14, 1], [50, 30, 2.4]] as const) { const c = at(0, { x, y, yaw }); go(c, {}, .1); const p = c.run.place!(), ahead = high(x + 1.65 * Math.cos(yaw), y + 1.65 * Math.sin(yaw)) - high(x, y), left = high(x - .45 * Math.sin(yaw), y + .45 * Math.cos(yaw)) - high(x + .45 * Math.sin(yaw), y - .45 * Math.cos(yaw)); expect(-Math.tan(p.pitch) * 1.65).toBeCloseTo(ahead, 1); expect(Math.tan(p.roll) * .9).toBeCloseTo(left, 1); expect(p.z).toBeCloseTo(high(x, y), 1); }
    let jump = 0; const f = at(24, LAWN); go(f, {}, 1 / 60); for (let i = 0; i < 300; i++) { const a = f.run.place!(); go(f, { throttle: 1 }, 1 / 60); const b = f.run.place!(); jump = Math.max(jump, Math.abs(b.pitch - a.pitch), Math.abs(b.roll - a.roll)); } expect(jump * DEG).toBeLessThan(.25);
  });
  test("a tree, a flag, a marker and the hut each stop it, and the way back stays open", () => {
    for (const id of ["tree-1", "flag-1", "post-3-left", "hut"]) { const t = WORLD.things.find((q) => q.id === id)!, m = at(12, { x: t.at.x + 6 * Math.cos(1), y: t.at.y + 6 * Math.sin(1), yaw: 1 + Math.PI }); let near = Infinity; until(m, { throttle: 1 }, (q) => (near = Math.min(near, Math.hypot(m.state.x - t.at.x, m.state.y - t.at.y)), q.touches! > 0), 8); expect([id, now(m).touches, now(m).speed]).toEqual([id, 1, 0]); expect(near).toBeGreaterThan(1.6); go(m, { throttle: 1 }, 1); expect(now(m).speed).toBe(0); m.run.set({ direction: "reverse" }); expect(go(m, { throttle: 1 }, 2).speed!).toBeGreaterThan(3); expect(said(m, "hit something")).toBe(1); }
  });
  test("the hollow: in the sand it only crawls, and it gets out from a stand in its middle whatever way it looks, by the pedal and the simple way; also when it is wet", () => {
    const [x, y] = HOLLOW.along[12]!, fast: number[] = [], times: number[] = []; expect(kind(x, y)).toBe(is("sand")); for (const start of ["dry", "wet"]) for (let a = 0; a < 8; a++) for (const levers of [{ throttle: 1 }, { go: 1 }] as Record<string, number>[]) { const m = open(ours, start); m.run.set({ "parking-brake": "off", direction: "forward" }); Object.assign(m.state, { x, y, yaw: a * Math.PI / 4 }); let most = 0; times.push(until(m, levers, (q) => (kind(m.state.x, m.state.y) === is("sand") && kind(m.state.x + 1.65 * Math.cos(m.state.yaw), m.state.y + 1.65 * Math.sin(m.state.yaw)) === is("sand") && (most = Math.max(most, q.speed!)), kind(m.state.x, m.state.y) !== is("sand")), 30)); fast.push(most); expect(said(m, "Sand")).toBe(1); }
    console.log(`sand: ${Math.max(...fast).toFixed(1)} km/h at most, out after ${Math.min(...times).toFixed(1)} to ${Math.max(...times).toFixed(1)} s`); expect(Math.max(...fast)).toBeLessThan(13); expect(Math.max(...times)).toBeLessThan(15);
    // driven into fast, it gets much slower and comes out on the other side
    const m = at(24, { x: x - 14, y, yaw: 0 }); let least = 99; until(m, { throttle: 1 }, (q) => ((least = Math.min(least, q.speed!)), m.state.x > x + 9), 20); expect(m.state.x).toBeGreaterThan(x + 9); expect(least).toBeLessThan(15);
  });
});
describe("the body on its springs", () => {
  test("in a bend to the left its left side comes up, a little; to the right the right one", () => {
    for (const side of [1, -1]) { const m = at(18, OUTSIDE); let most = 0; for (let i = 0; i < 240; i++) most = Math.max(most, side * go(m, { steer: side, throttle: 1 }, 1 / 60).lean!); console.log(`lean ${(side * most).toFixed(2)} deg at ${(m.state.bend * m.state.v ** 2).toFixed(2)} m/s2`); expect(most).toBeWithin(2, 4.4); expect(side * now(m).lean!).toBeWithin(1.5, 4); }
  });
  test("braking its nose goes down, pulling away up; then it comes to rest, and never jumps", () => {
    const m = at(24, LAWN); let down = 0, up = 0, jump = 0, last = now(m).dip!; for (let i = 0; i < 200; i++) { const { dip } = go(m, { brake: 1 }, 1 / 60) as { dip: number }; down = Math.max(down, dip); jump = Math.max(jump, Math.abs(dip - last)); last = dip; } expect(Math.abs(last)).toBeLessThan(.3); for (let i = 0; i < 90; i++) up = Math.min(up, go(m, { throttle: 1 }, 1 / 60).dip!); console.log(`dip ${down.toFixed(2)} braking, ${up.toFixed(2)} pulling away`); expect(down).toBeWithin(1.4, 2.8); expect(up).toBeWithin(-2.6, -.7); expect(jump).toBeLessThan(.4);
  });
  test("whatever somebody does with the levers, it stays a cart, and never comes near to tipping", () => {
    let seed = 11, side = 0; const any = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff; for (const start of ["dry", "wet"]) { const m = open(ours, start); let levers: Record<string, number> = {}; for (let i = 0; i < 6000; i++) {
      if (any() < .03) m.run.set({ direction: ["forward", "forward", "forward", "reverse", "neutral"][Math.floor(any() * 5)]!, "parking-brake": any() < .2 ? "on" : "off", windscreen: any() < .5 ? "up" : "folded" }); if (i % 400 === 399) Object.assign(m.state, { x: any() * 120 - 60, y: any() * 80 - 40 }); if (any() < .15) levers = any() < .3 ? { go: any() * 2 - 1, turn: any() * 2 - 1 } : { throttle: any() < .7 ? 1 : any(), brake: any() < .15 ? any() : 0, steer: any() < .4 ? Math.sign(any() - .5) : any() * 2 - 1 }; const q = go(m, levers, .1); side = Math.max(side, Math.abs(m.state.bend * m.state.v ** 2 + G * Math.sin(m.state.roll)));
      const wrong = simulation.readings.filter((r) => !(q[r.id]! >= r.from - 1e-6 && q[r.id]! <= r.to + 1e-6) && r.id !== "touches"); if (wrong.length) throw new Error(wrong.map((r) => `${r.id} ${q[r.id]}`).join(", ")); } } console.log(`side push ${side.toFixed(2)} m/s2 at most`); expect(side).toBeWithin(3, 4.6);
  });
});
describe("switches, lamps and sounds", () => {
  test("no reading moves a joint further than the model lets it go", () => {
    const params = (file: string) => Bun.TOML.parse(readFileSync(import.meta.dir + `/../../assets/golf-cart/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>, { main, screen } = params("body"), { direction } = params("cabin"), most: Record<string, number> = { J_lean: (main!.sways!.value as number[])[0]!, J_dip: (main!.sways!.value as number[])[1]!, J_windscreen: screen!.folds!.value as number, J_direction_switch: direction!.throw!.value as number };
    for (const [joint, far] of Object.entries(most)) { const r = simulation.readings.find((q) => q.joint === joint)!; expect([joint, r.to <= far, r.from >= -far]).toEqual([joint, true, true]); }
    const rig = Bun.TOML.parse(readFileSync(import.meta.dir + "/../../assets/golf-cart/spec/rig.toml", "utf8")) as { joints: Record<string, object> }, moved = simulation.readings.flatMap((r) => r.joint ?? []); expect(moved.length).toBe(8); expect(new Set(moved).size).toBe(8); expect(moved.filter((j) => !rig.joints[j])).toEqual([]);
  });
  test("the direction switch tips up for forward, the windscreen folds smoothly, and a note says so", () => {
    const m = open(ours, "dry"); expect([now(m).direction, now(m).windscreen]).toEqual([0, 0]); m.run.set({ direction: "forward", windscreen: "folded" }); go(m, {}, .5); expect(now(m).direction).toBeCloseTo(20, 6); expect(now(m).windscreen!).toBeWithin(40, 120); go(m, {}, 1); expect(now(m).windscreen).toBeCloseTo(178, 6); expect(said(m, "folded down")).toBe(1); m.run.set({ direction: "reverse" }); go(m, {}, .5); expect(now(m).direction).toBeCloseTo(-20, 6); expect(now(m).back).toBe(0); m.run.set({ "parking-brake": "off" }); expect(now(m).back).toBe(-1); expect(said(m, "parking brake is off")).toBe(1);
  });
  test("the lamps follow, the motor turns with the wheels, and it is quiet", () => {
    const m = at(20, LAWN); expect(m.run.lamps!()).toEqual(["head"]); go(m, { brake: 1 }, .3); expect([...m.run.lamps!()].sort()).toEqual(["brake", "head"]); m.run.set({ direction: "reverse" }); expect(m.run.lamps!()).not.toContain("reverse"); const q = go(at(24, LAWN), {}, 1 / 60); expect(q.hum!).toBeWithin(45, 70); expect(q.rolls!).toBeLessThan(8); expect(open(ours, "dry").run.lamps!()).toEqual([]);
  });
});
describe("the simple way", () => {
  /** Towards a point: the lever for the bend that leads there. */
  const steers = (m: Rig, [px, py]: readonly [number, number]) => { const { x, y, yaw } = m.state, dx = px - x, dy = py - y, far = Math.hypot(dx, dy), aside = -Math.sin(yaw) * dx + Math.cos(yaw) * dy, bend = 2 * aside / far ** 2, tight = 1 / 1.704; return Math.sign(bend) * Math.min(1, Math.sqrt(Math.abs(bend) / tight)); };
  for (const start of ["dry", "wet"]) test(`told only forward and where to turn, the driver goes once round the path, touches nothing and stays on the stone (${start})`, () => {
    const m = open(ours, start), n = PATH.length; let i = 0, off = 0, t = 0, least = 99, most = 0; for (; t < 240 && i < n; t += 1 / 60) { const { x, y } = m.state, d = (k: number) => Math.hypot(PATH[k % n]![0] - x, PATH[k % n]![1] - y); while (d(i + 1) <= d(i)) i++; off = Math.max(off, d(i)); m.run.steer!({ go: 1, turn: steers(m, PATH[(i + 8) % n]!) }); m.run.go(1 / 60); if (t > 5) { const u = now(m).speed!; least = Math.min(least, u); most = Math.max(most, u); } }
    console.log(`round the path, ${start}: ${t.toFixed(0)} s, ${least.toFixed(1)} to ${most.toFixed(1)} km/h, ${off.toFixed(2)} m off its middle at most`); expect(i).toBeGreaterThanOrEqual(n); expect(now(m).touches).toBe(0); expect(off).toBeLessThan(.7); expect(most).toBeWithin(17, 21); expect(least).toBeWithin(6, 16);
  });
  test("on the green it goes slowly, and stops when told nothing more", () => {
    const g = GREENS[0], m = open(ours, "dry"); Object.assign(m.state, { x: g.x - 32, y: g.y - 2, yaw: .02 }); let fast = 0, on = 0; until(m, { go: 1 }, (q) => { if (kind(m.state.x + 1.65, m.state.y) === is("green")) { fast = Math.max(fast, q.speed!); on++; } return on > 0 && m.state.x > g.x - 2; }, 40); expect(on).toBeGreaterThan(100); expect(fast).toBeWithin(6, 9.5); expect(go(m, {}, 5).speed).toBe(0); expect(said(m, "You are on a green")).toBe(0);
    const h = at(20, { x: g.x - 14, y: g.y - 2, yaw: 0 }); go(h, { throttle: 1 }, 1.5); expect(said(h, "You are on a green")).toBe(1);
  });
  test("back it goes slowly too, and the switch goes with it", () => { const m = open(ours, "dry"); expect(go(m, { go: -1 }, 4).speed!).toBeWithin(4, 6); expect(m.run.settings.direction).toBe("reverse"); });
});
