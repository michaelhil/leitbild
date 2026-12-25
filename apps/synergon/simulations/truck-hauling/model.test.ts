// The truck's run: held against the open lines of its yardstick (table.ts), driven badly on purpose, loaded with the real loader's bucket, and the stone counted, always.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { inside } from "../../shared/ground.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LORRY } from "../wheel-loading/today.ts";
import * as loader from "../wheel-loading/table.ts";
import { given, open, simulation } from "./model.ts";
import { drive, fallen, keep, lines, now, ours, plane, ready, type Rig } from "./table.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const tells = (m: Rig) => m.run.notes().findLast((n) => n.over === undefined)?.text, said = (m: Rig, part: string) => m.run.notes().some((n) => n.text.includes(part)), start = (id: string) => open(ours, id), /** So many seconds with these levers. */ go = (m: Rig, levers: Record<string, number>, seconds: number) => { m.run.steer!(levers); m.run.go(seconds); return now(m); };

describe("beside the yardstick", () => { for (const [id, run] of Object.entries(lines)) test(id, () => { for (const l of run()) if (!l.ok) throw new Error(`${l.what}: ${l.is}`); }); });

describe("stone", () => {
  test("none appears and none is lost, whatever somebody does with the levers", () => {
    let seed = 7; const any = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff;
    for (const id of ["loaded", "damp"]) { const m = start(id), all = m.lot.total(); m.run.set({ "parking-brake": "off" }); for (let i = 0; i < 240; i++) { if (any() < .2) m.run.set({ direction: any() < .5 ? "forward" : "reverse" }); if (any() < .1) m.run.set({ tip: "on" }); m.run.steer!(i % 60 < 20 ? { go: any() * 2 - 1, turn: any() * 2 - 1 } : { throttle: any() * .4, brake: any() < .2 ? 1 : 0, steer: any() * 2 - 1, body: any() < .5 ? any() * 2 - .6 : 0 }); m.run.go(.25); expect(m.lot.total()).toBe(all); } }
  });
  test("a full body spills nothing on the way, and one that is filled too high does", () => {
    const m = start("loaded"); go(m, { go: 1 }, 6); go(m, { brake: 1 }, 5); expect(now(m).spill).toBe(0); expect(now(m).load).toBeCloseTo(16.8, 3);
    const over = ready(), units = Math.round(26e3 / over.v.density / 1e-7); for (let i = 0; i < 20; i++) { over.lot.pour({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, tip: 0 }, [-1.5, 0, 4], [1.5, 0, 4], units / 20); over.run.go(.2); } over.run.go(5); expect(now(over).spill!).toBeGreaterThan(.5); expect(now(over).spill! + now(over).load!).toBeCloseTo(26, 2);
  });
  test("a damp load hangs, and then comes all at once", () => {
    const m = start("damp"); m.run.set({ tip: "on" }); let before = 0, most = 0; while (now(m).angle! < 46) m.run.go(.5); expect(now(m).load).toBeCloseTo(16.8, 3); expect(said(m, "hangs")).toBe(true); before = now(m).load!; for (let i = 0; i < 12; i++) { m.run.go(.5); most = Math.max(most, before - now(m).load!); before = now(m).load!; } expect(most).toBeGreaterThan(1.5);
  });
  test("what the real loader's bucket tips on it lies in the body, and the load that lies aside makes it lean", () => {
    // the loader tips two buckets on a body of the truck's size; what it pours, and when, is poured into the truck
    const { bodyLong, bodyWide, bodyFloor, bodySide } = { bodyLong: ours["long"] as number, bodyWide: ours["wide"] as number, bodyFloor: ours["floor"] as number, bodySide: (ours["floor"] as number) + (ours["side"] as number) }, m = loader.ready("lorry", { ...loader.ours, bodyLong, bodyWide, bodyFloor, bodySide }), poured: { at: number; a: readonly number[]; b: readonly number[]; units: number }[] = [], pour = m.yard.pour.bind(m.yard);
    m.yard.pour = (a, b, units) => { poured.push({ at: m.run.time, a, b, units }); return pour(a, b, units); }; const across = () => (LORRY.x - m.state.x) * Math.sin(LORRY.yaw) - (LORRY.y - m.state.y) * Math.cos(LORRY.yaw), { x, y } = m.state;
    for (let n = 0; n < 2; n++) {
      Object.assign(m.state, { x, y, v: 0, tyres: 0, way: 0, bucket: Math.round(8700 / m.v.density / 1e-7) }); loader.drive(m, (q) => q.height! > 4.62 ? undefined : { lift: 1, throttle: 1 }, 12, .05); m.run.set({ direction: "forward" }); loader.drive(m, (q) => across() < 5.15 ? undefined : { throttle: q.speed! < 3 ? .3 : 0 }, 15, .05); loader.drive(m, (q) => Math.abs(q.speed!) < .05 ? undefined : { brake: 1 }, 5, .05);
      m.run.set({ direction: "neutral" }); loader.drive(m, (q) => q.load! < .05 ? undefined : { tilt: -1, throttle: 1, brake: 1 }, 8, .05); m.run.set({ direction: "reverse" }); loader.drive(m, () => across() > 9 ? undefined : { throttle: .4, tilt: 1 }, 12, .05); loader.drive(m, (q) => Math.abs(q.speed!) < .05 ? undefined : { brake: 1 }, 5, .05); m.run.set({ direction: "neutral" });
    }
    const t = ready(), all = poured.reduce((s, p) => s + p.units, 0), lorry = { ...LORRY, z: 0, pitch: 0, roll: 0 }, to = (p: readonly number[]) => [...inside(lorry, p[0]!, p[1]!), p[2]!] as [number, number, number], bed = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, tip: 0 }; let last = poured[0]!.at;
    for (const p of poured) { t.run.go(Math.min(3, p.at - last)); last = p.at; t.lot.pour(bed, to(p.a), to(p.b), p.units); } t.run.go(5);
    const q = now(t); expect(t.lot.total()).toBe(all); expect(q.load! + q.spill!).toBeCloseTo(all * 1.6e-7, 2); /* as much as the loader finds on its own lorry of that size; the rest runs over the side */ expect(Math.abs(q.load! - m.yard.load.total() * 1.6e-7)).toBeLessThan(.2); expect(q.gross!).toBeGreaterThan(29.5); const { x: ahead, y: aside } = t.lot.body.weight(); expect(Math.abs(ahead)).toBeLessThan(.5); expect(Math.abs(aside)).toBeGreaterThan(.05); expect(Math.sign(t.state.sways)).toBe(-Math.sign(aside));
  });
});

describe("driven badly", () => {
  test("a full truck falls over in a bend that an empty one, and a slow one, takes", () => {
    const bend = (load: number, speed: number) => { const m = ready({ load }, "auto"); drive(m, (q) => q.speed! >= speed ? undefined : { throttle: 1 }, 60); drive(m, (q) => fallen(m) ? undefined : { steer: 1, ...keep(q, speed) }, 10); m.run.go(6); return m; }, fast = bend(16.8, 30);
    expect(fallen(fast)).toBe(true); expect(said(fast, "Too fast for this bend")).toBe(true); expect(now(fast).load!).toBeLessThan(1); expect(fast.run.settings.engine).toBe("off"); expect(fallen(bend(16.8, 10))).toBe(false); expect(fallen(bend(0, 30))).toBe(false);
  });
  test("with the body up it falls over at a speed that is nothing with the body down", () => {
    const goes = (up: boolean) => { const m = ready({ load: 16.8, letsGo: 90 }); if (up) drive(m, (q) => q.angle! > 49.9 ? undefined : { body: 1, brake: 1 }, 60); drive(m, (q) => fallen(m) ? undefined : { steer: .6, ...keep(q, 15) }, 20); return m; }; const up = goes(true); expect(fallen(up)).toBe(true); expect(said(up, "The body is up")).toBe(true); expect(said(up, "It leans")).toBe(true); expect(fallen(goes(false))).toBe(false);
  });
  test("a run into the wall stops it, and it can drive away again", () => {
    const m = start("empty"); m.run.set({ "parking-brake": "off", direction: "forward" }); Object.assign(m.state, { x: 12, y: 3.5 }); go(m, { throttle: 1 }, 8); const { x } = m.state; expect(now(m).touches).toBe(1); expect(x + 5.605).toBeLessThan(22.05); m.run.set({ direction: "reverse" }); go(m, { throttle: .5 }, 4); expect(m.state.x).toBeLessThan(x - 2);
  });
  test("raising needs the engine, and nothing works on its side", () => {
    const m = start("loaded"); m.run.set({ engine: "off" }); go(m, { body: 1 }, 5); expect(now(m).angle).toBe(0); m.run.set({ tip: "on" }); expect(m.run.settings.tip).toBe("off"); expect(said(m, "start the engine")).toBe(true); m.state.over = 1; expect(m.run.cannot("engine", "on")).toBe("it has fallen over");
  });
});

describe("driving", () => {
  test("the simple way: forward, back, and it stops and holds when told nothing more, on the hill too", () => {
    const m = start("hill"), x0 = m.state.x; go(m, { go: 1 }, 6); expect(m.state.x).toBeGreaterThan(x0 + 5); expect(said(m, "spin")).toBe(false); go(m, {}, 5); const x1 = m.state.x; go(m, {}, 30); expect(Math.abs(m.state.x - x1)).toBeLessThan(.05); go(m, { go: -1 }, 6); expect(m.state.x).toBeLessThan(x1 - 3);
  });
  test("a guest who holds go and turn does not fall over, full or empty", () => { for (const id of ["loaded", "empty"]) { const m = open(ours, id, { lay: { ...plane(), starts: { [id]: { x: 0, y: 0, yaw: 0, load: id === "loaded" ? 1 : 0 } } } }); go(m, { go: 1 }, 12); expect(now(m).speed!).toBeGreaterThan(22); go(m, { go: 1, turn: 1 }, 15); expect(fallen(m)).toBe(false); expect(Math.abs(m.state.yaw)).toBeGreaterThan(1.5); } });
  test("a guest tips and lowers with one switch each", () => { const m = start("loaded"); m.run.set({ tip: "on" }); go(m, {}, 18); go(m, { go: 1 }, 14); expect(now(m).load).toBeLessThan(.1); expect(now(m).speed!).toBeLessThan(3); m.run.set({ lower: "on" }); expect(m.run.settings.tip).toBe("off"); go(m, {}, 45); expect(now(m).angle).toBe(0); expect(m.run.settings.lower).toBe("off"); });
  test("short steps and long ones add up to the same, and what was kept goes on the same", () => {
    const a = start("loaded"), b = start("loaded"); for (const m of [a, b]) m.run.steer!({ go: 1, turn: .4, body: .5 }); a.run.go(6); for (let i = 0; i < 360; i++) b.run.go(1 / 60); expect(b.state.x).toBe(a.state.x); expect(b.lot.body.load.heights).toEqual(a.lot.body.load.heights);
    const c = open(ours, "loaded", { kept: structuredClone(a.kept) }); for (const m of [a, c]) m.run.go(4); expect(c.state).toEqual(a.state); expect(c.lot.ground.heights).toEqual(a.lot.ground.heights);
  });
});

test("the cylinder reaches from pin to pin wherever the body is", () => {
  const file = Bun.TOML.parse(readFileSync(join(import.meta.dir, "../../assets/tipper-truck/params/body.toml"), "utf8")) as Record<string, Record<string, { value: number | number[] }>>, of = (group: string, key: string) => file[group]![key]!.value, [hx, hz] = of("tip", "hinge") as number[], [fx, fz] = of("cylinder", "foot") as number[], closed = of("cylinder", "closed") as number;
  for (const [i, deg] of (of("cylinder", "at") as number[]).entries()) { const a = deg * Math.PI / 180, x = fx! - hx!, z = fz! + closed - hz!, px = hx! + x * Math.cos(a) - z * Math.sin(a) - fx!, pz = hz! + x * Math.sin(a) + z * Math.cos(a) - fz!; expect(Math.abs(Math.hypot(px, pz) - closed - 4 * (of("cylinder", "out") as number[])[i]!)).toBeLessThan(.001); expect(Math.abs(Math.atan2(-px, pz) * 180 / Math.PI - (of("cylinder", "leans") as number[])[i]!)).toBeLessThan(.01); }
  expect(of("gate", "opens")).toBeCloseTo((ours["opens"] as number) * 180 / Math.PI, 6);
});
test("the steering is told as a share of its end; the beacons turn while the body is up", () => {
  for (const way of [1, -1]) { const m = ready({ load: 0 }); expect(go(m, { steer: way, brake: 1 }, 6).steer!).toBeCloseTo(way, 6); }
  const m = ready({ load: 0 }); expect(m.run.lamps!()).not.toContain("beacon"); go(m, { body: 1, brake: 1 }, 10); expect(m.run.lamps!()).toEqual(["head", "brake", "beacon"]);
});
test("values that cannot be are refused, all at once", () => { expect(() => given({ ...ours, mass: 3500, circle: 8 })).toThrow(/heavier than the truck[\s\S]*so small a circle/); expect(simulation.starts.map((s) => s.id)).toEqual(Object.keys(start("loaded").lot.layout.starts)); });
test("a truck that tips where it stands is told to drive on when the heap holds stone back, and not before; that empties it", () => {
  const m = start("loaded"); m.run.set({ tip: "on" }); go(m, {}, 15); expect(said(m, "holds stone back")).toBe(false); go(m, {}, 20); expect(said(m, "holds stone back")).toBe(true); expect(now(m).load).toBeGreaterThan(1); go(m, { go: 1 }, 10); expect(now(m).load).toBeLessThan(.1);
});
test("with a heap ahead of it too it is told that there is no room, and no longer to drive on", () => {
  const m = ready({ load: 16.8 }), lies = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, tip: 0 }; for (let i = 0; i < 40; i++) { m.lot.pour(lies, [7.6, -1.5, 3], [7.6, 1.5, 3], 25e3 / m.v.density / 1e-7 / 40); m.run.go(.2); } m.run.set({ tip: "on" }); go(m, {}, 30); expect(tells(m)).toContain("Drive forward slowly");
  go(m, { go: 1 }, 6); expect(tells(m)).toContain("No room ahead"); go(m, {}, 5); expect(tells(m)).toContain("No room ahead"); expect(now(m).load).toBeGreaterThan(.3);
});
