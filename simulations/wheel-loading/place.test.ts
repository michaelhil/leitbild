// The loader in other places than the yard it is shown in: the same machine, another layout of heap, lorry and starts.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { open, simulation } from "./model.ts";
import { bite, drive, lib, ours, out, stone } from "./table.ts";
import { today } from "./today.ts";
import type { Layout, Made, Stand } from "./yard.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
type Rig = ReturnType<typeof open>; const read = (m: Rig) => m.run.read() as Record<string, number>;
/** Today's yard taken somewhere else, without its wall: so far on and so far to the left, on a floor so high at each point of the yard as it was. */
const moved = (X: number, Y: number, floor = (_x: number, _y: number) => 0) => (made: Made): Layout => {
  const t = today(made), to = <S extends Stand>(s: S) => ({ ...s, x: s.x + X, y: s.y + Y });
  return { ...t, corner: [t.corner[0] + X, t.corner[1] + Y], floor: (x, y) => floor(x - X, y - Y), loose: (x, y) => t.loose(x - X, y - Y), heaped: (x, y) => t.heaped(x - X, y - Y), lorry: to(t.lorry), things: [], starts: Object.fromEntries(Object.entries(t.starts).map(([id, s]) => [id, to(s)])) };
};
const begin = (start: string, lay: (made: Made) => Layout = today, values = ours) => { const m = open(values, start, undefined, lay); m.run.set({ "parking-brake": "off" }); return m; };
/** Fills the bucket, backs off and stands: what is in it, t. */
const fill = (m: Rig) => { bite(m, "good"); return out(m) / 1000; };
/** From before the lorry, full: up with the arms, on until the driver stops by himself, and tip. What lies on the lorry then, t. */
const load = (m: Rig) => { m.run.set({ "raise-to-height": "on" }); m.run.go(8); m.run.steer!({ go: 1 }); m.run.go(12); m.run.steer!({}); m.run.set({ tip: "on" }); m.run.go(6); return read(m)["on-lorry"]!; };

describe("another yard", () => {
  test("100 m on and 40 m to the left, with no wall: the good bucket and the load on the lorry are what they are at home, and beyond the heap nothing stops it", () => {
    const there = moved(100, 40), [a, b] = [begin("pile"), begin("pile", there)]; expect(b.state.x - a.state.x).toBe(100); expect(Math.abs(fill(b) - fill(a))).toBeLessThan(.05); expect(b.state.x - a.state.x).toBeWithin(99.95, 100.05); expect(b.state.y - a.state.y).toBeWithin(39.95, 40.05);
    const [c, d] = [begin("lorry"), begin("lorry", there)].map((m) => ({ t: load(m), touches: read(m).touches })); expect(d!.t).toBeGreaterThan(8); expect(Math.abs(d!.t - c!.t)).toBeLessThan(.05); expect(d!.touches).toBe(0);
    // where the wall stands at home, 8 m beside the heap's end
    const [e, f] = [begin("yard"), begin("yard", there)].map((m) => { m.state.x += 14; m.state.y -= 22; m.run.set({ direction: "forward" }); drive(m, (_, t) => t > 8 ? undefined : { throttle: 1 }); return read(m).touches; }); expect([e, f]).toEqual([1, 0]);
  });
});

describe("a floor that is not at height 0", () => {
  test("12 m up or 3 m down: it stands there, its edge rests on the floor, and the good bucket and the load on the lorry are what they are at home", () => {
    const home = [fill(begin("pile")), load(begin("lorry"))]; for (const z of [12, -3]) {
      const there = moved(0, 0, () => z), m = begin("pile", there), l = begin("lorry", there); m.run.steer!({ lift: -1 }); m.run.go(2); expect(read(m).edge).toBe(0); expect(m.state.z).toBeWithin(z - .05, z + .25); m.run.steer!({});
      const n = begin("pile", there); expect(fill(n)).toBeCloseTo(home[0]!, 2); expect(load(l)).toBeCloseTo(home[1]!, 2); expect(read(l).touches).toBe(0); expect(l.yard.body.z).toBeCloseTo(z + (ours.bodyFloor as number), 9);
    }
  });
  test("up to the heap, down to it and across, 10 % each: it stands as the floor does, fills 8 t and more, takes nothing of the floor and loses nothing", () => {
    const home = fill(begin("pile")); for (const [ahead, left] of [[.1, 0], [-.1, 0], [0, .1], [0, -.1]] as const) {
      const m = begin("pile", moved(0, 0, (x, y) => ahead * x + left * y)), all = m.yard.total(); m.run.go(1); expect(m.state.pitch).toBeCloseTo(-ahead, 1); expect(m.state.roll).toBeCloseTo(left, 1); expect(read(m).edge).toBeLessThan(.02);
      const t = fill(m); expect(t).toBeWithin(8, home + .1); if (left) expect(Math.abs(t - home)).toBeLessThan(.05); const g = m.yard.ground; expect(g.heights.every((h, i) => h >= g.floor[i]!)).toBe(true); expect(m.yard.total() + m.state.bucket).toBe(all);
    }
  });
});

describe("ramps", () => {
  /** Level ground, and from 420 m behind the yard a ramp so many metres up in each; the loader stands 10 m before it. */
  const foot = (steep: number) => { const m = begin("yard", moved(0, 0, (x) => Math.max(0, x + 420) * steep)); Object.assign(m.state, { x: -430, z: 0, pitch: 0, roll: 0 }); m.run.set({ direction: "forward" }); return m; };
  test("full pedal at a firm ramp of 30 % (17 degrees): up it goes, at a walk and with no wheel spinning; as loose ground it stopped it dead", () => { const m = foot(.3); m.run.steer!({ throttle: 1 }); m.run.go(15); expect(read(m).speed).toBeWithin(4, 9); expect(m.state.z).toBeGreaterThan(4); expect(read(m).spin).toBe(0); });
  test("loose gravel as steep still stops a tyre, on the level as on a ramp", () => {
    for (const steep of [0, .1]) { const m = foot(steep), g = m.yard, high = g.loose.bind(g); g.loose = (x, y) => high(x, y) + Math.max(0, Math.min(2, (x + 410) * .5)); m.run.steer!({ throttle: 1 }); m.run.go(15); expect(read(m).speed).toBe(0); expect(m.state.x).toBeLessThan(-405); }
  });
});

/** On a floor that rises so much in each metre ahead and to the left, far from heap and lorry, as it stands there. */
const slope = (start: string, ahead: number, left: number, more: object = {}) => { const m = begin(start, moved(0, 0, (x, y) => ahead * x + left * y)); Object.assign(m.state, { x: -500, y: 0, yaw: 0, z: ahead * -500, pitch: -ahead, roll: left, ...more }); return m; };
describe("the weight on a slope", () => {
  test("parked up or down a slope: the rear tyres carry what a calculation beside it says, within 2 % up to a slope of 15 %; before, they carried the same on every slope", () => {
    const o = ours as Record<string, number>, rear = (start: string, ahead: number) => { const m = slope(start, ahead, 0); m.run.set({ "parking-brake": "on" }); m.run.go(6); expect(Math.abs(m.state.x + 500)).toBeLessThan(.02); return { t: read(m).rear!, q: read(m), kg: m.state.bucket * 1e-7 * o.density! }; };
    for (const start of ["yard", "lorry"]) {
      const level = rear(start, 0), { kg, q } = level, a = q.angle! * Math.PI / 180, all = o.mass! + kg, high = ((o.mass! - o.arms!) * o.middle! + o.arms! * (.75 * q.height! + .5) + kg * (q.height! + o.loadX! * Math.sin(a) + o.loadZ! * Math.cos(a))) / all;
      for (const ahead of [-.15, -.1, .1, .15]) { const t = Math.atan(ahead); expect(rear(start, ahead).t / (level.t * Math.cos(t) + all / 1e3 * high * Math.sin(t) / (2 * o.half!))).toBeWithin(.98, 1.02); }
      expect(rear(start, .1).t - level.t).toBeWithin(1, 1.6); expect(level.t - rear(start, -.1).t).toBeWithin(1, 1.6);
    }
  });
  test("across a slope, bucket full and high, bent downhill: on 10 % it stands, on 30 % it goes over to the lower side; carried low and straight it still stands there", () => {
    const lies = (left: number, bend: number, lift: number) => { const m = slope("lorry", 0, left, { bend, lift, tilt: .45 }); m.run.set({ "parking-brake": "on" }); m.run.go(12); return m.state; };
    for (const way of [1, -1]) { const s = lies(.1 * way, -.64 * way, .768); expect(s.over).toBe(0); expect(Math.abs(s.roll)).toBeWithin(.12, .18); expect(lies(.3 * way, -.64 * way, .768).over).toBe(way); expect(lies(.3 * way, 0, .068).over).toBe(0); }
  });
  test("full pedal for 8 s: 24 km/h on the level, 14 up 10 %; and it brakes to a stand down 10 % and stays there", () => {
    const [level, up] = [0, .1].map((ahead) => { const m = slope("yard", ahead, 0); m.run.set({ direction: "forward" }); m.run.steer!({ throttle: 1 }); m.run.go(8); return read(m).speed!; }); expect(level).toBeWithin(23, 25.5); expect(up).toBeWithin(13, 15);
    const m = slope("lorry", -.1, 0); m.run.set({ direction: "forward" }); drive(m, (q) => q.speed! > 15 ? undefined : { throttle: 1 }); m.run.steer!({ brake: 1 }); m.run.go(6); const x = m.state.x; m.run.go(5); expect(read(m).speed).toBe(0); expect(m.state.x).toBe(x);
  });
  test("the simple way on 10 %, up and down: he gets away without rolling back a hand's breadth, stops when let go, and holds it there", () => {
    for (const start of ["yard", "lorry"]) for (const ahead of [.1, -.1]) for (const go of [1, -1]) {
      const m = slope(start, ahead, 0), s = m.state; s.driver = true; m.run.go(1); const x = s.x; let back = 0; for (let i = 0; i < 50; i++) { m.run.steer!({ go }); m.run.go(.1); back = Math.min(back, (s.x - x) * go); } expect(back).toBeGreaterThan(-.1); expect(read(m).speed).toBeGreaterThan(5);
      m.run.steer!({}); m.run.go(8); const stands = s.x; m.run.go(20); expect(read(m).speed).toBe(0); expect(Math.abs(s.x - stands)).toBeLessThan(.02);
    }
  });
});

describe("crushed stone", () => {
  test("every value it has of its own is one the run reads, and all the others are those of gravel", () => {
    const said = Object.keys(lib.comps.get("wheel-loading")!.types["crushed-stone"]!.props), reads = Object.entries(simulation.needs).filter(([, n]) => said.includes(n.fact)).map(([k]) => k); expect(reads.length).toBe(said.length);
    for (const k of Object.keys(ours)) if (!reads.includes(k)) expect([k, stone[k]]).toEqual([k, ours[k]!]); expect([ours.repose, stone.repose, ours.fill, stone.fill]).toEqual([36, 35, 1.05, 1]);
  });
  test("beside gravel: the good bucket brings 2 to 4 % less, full pedal drives half a metre less deep into the heap, and the face comes to rest a degree flatter", () => {
    const [gravel, crushed] = [ours, stone].map((values) => {
      const t = fill(begin("pile", today, values)), deep = begin("pile", today, values); deep.run.set({ direction: "forward" }); deep.run.steer!({ throttle: 1 }); deep.run.go(8);
      const d = begin("pile", today, values), all: number[] = []; for (const y of [-2.5, 0, 2.5]) { Object.assign(d.state, { x: 6, y, yaw: 0, bend: 0, v: 0, tyres: 0 }); drive(d, (q) => q.height! < .42 && Math.abs(q.angle!) < 1 ? undefined : { tilt: Math.max(-1, Math.min(1, -q.angle! / 10)), lift: q.height! > .42 ? -.5 : 0 }, 12); bite(d, "good"); out(d); d.state.bucket = 0; } d.run.steer!({}); d.run.go(10);
      for (let y = -4; y <= 4; y += .5) for (let x = 13; x < 18; x += .5) if (d.yard.high(x, y) > .4) all.push(Math.atan(d.yard.high(x + 1, y) - d.yard.high(x, y)) * 180 / Math.PI); return { t, x: deep.state.x, face: all.sort((a, b) => a - b)[all.length >> 1]! };
    }); expect(crushed!.t / gravel!.t).toBeWithin(.96, .98); expect(gravel!.x - crushed!.x).toBeWithin(.3, .8); expect(gravel!.face - crushed!.face).toBeWithin(.6, 1.4);
  });
});
