// The loader in other places than the yard it is shown in: the same machine, another layout of heap, lorry and starts.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { open } from "./model.ts";
import { bite, drive, ours, out } from "./table.ts";
import { today } from "./today.ts";
import type { Layout, Made, Stand } from "./yard.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
type Rig = ReturnType<typeof open>; const read = (m: Rig) => m.run.read() as Record<string, number>;
/** Today's yard taken somewhere else, without its wall: so far on and so far to the left, on a floor so high at each point of the yard as it was. */
const moved = (X: number, Y: number, floor = (_x: number, _y: number) => 0) => (made: Made): Layout => {
  const t = today(made), to = <S extends Stand>(s: S) => ({ ...s, x: s.x + X, y: s.y + Y });
  return { ...t, corner: [t.corner[0] + X, t.corner[1] + Y], floor: (x, y) => floor(x - X, y - Y), loose: (x, y) => t.loose(x - X, y - Y), heaped: (x, y) => t.heaped(x - X, y - Y), lorry: to(t.lorry), things: [], starts: Object.fromEntries(Object.entries(t.starts).map(([id, s]) => [id, to(s)])) };
};
const begin = (start: string, lay: (made: Made) => Layout = today) => { const m = open(ours, start, undefined, lay); m.run.set({ "parking-brake": "off" }); return m; };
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
