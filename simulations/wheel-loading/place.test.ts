// The loader in other places than the yard it is shown in: the same machine, another layout of heap, lorry and starts.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { open } from "./model.ts";
import { bite, drive, ours, out } from "./table.ts";
import { today } from "./today.ts";
import type { Layout, Made, Stand } from "./yard.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
type Rig = ReturnType<typeof open>; const read = (m: Rig) => m.run.read() as Record<string, number>;
/** Today's yard taken somewhere else, without its wall: so far on and so far to the left. */
const moved = (X: number, Y: number) => (made: Made): Layout => {
  const t = today(made), to = <S extends Stand>(s: S) => ({ ...s, x: s.x + X, y: s.y + Y });
  return { ...t, corner: [t.corner[0] + X, t.corner[1] + Y], loose: (x, y) => t.loose(x - X, y - Y), heaped: (x, y) => t.heaped(x - X, y - Y), lorry: to(t.lorry), things: [], starts: Object.fromEntries(Object.entries(t.starts).map(([id, s]) => [id, to(s)])) };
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
