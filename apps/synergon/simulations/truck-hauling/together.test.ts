// The loader and the truck in one yard: what one pours the other carries away, and neither goes through the other.
import { describe, expect, test } from "bun:test";
import * as loader from "../wheel-loading/table.ts";
import { LORRY } from "../wheel-loading/today.ts";
import { join } from "./model.ts";
import { ours } from "./table.ts";

const T = 1.6e-7, read = (r: { read(): unknown }) => r.read() as Record<string, number>;
/** A loader before the truck, which stands where the lorry stood; both go on together. */
function both(bucket = 8700) {
  const body = { bodyLong: ours["long"], bodyWide: ours["wide"], bodyFloor: ours["floor"], bodySide: (ours["floor"] as number) + (ours["side"] as number) }, m = loader.ready("lorry", { ...loader.ours, ...body } as typeof loader.ours), off = (ours["ahead"] as number) - (ours["long"] as number) / 2;
  const t = join(ours, m.yard, { x: LORRY.x - off * Math.cos(LORRY.yaw), y: LORRY.y - off * Math.sin(LORRY.yaw), yaw: LORRY.yaw }, () => m.run.boxes!()), go = m.run.go.bind(m.run); m.state.bucket = Math.round(bucket / m.v.density / 1e-7);
  m.run.go = (seconds) => { for (let i = Math.round(seconds * 60); i > 0; i--) { t.run.go(1 / 60); go(1 / 60); } };
  return { m, t, all: () => m.yard.total() + m.state.bucket };
}
type Both = ReturnType<typeof both>;
/** Lifts, drives in over the side, tips, and backs off. */
function bucket({ m }: Both) {
  const across = () => (LORRY.x - m.state.x) * Math.sin(LORRY.yaw) - (LORRY.y - m.state.y) * Math.cos(LORRY.yaw), stop = () => { loader.drive(m, (q) => Math.abs(q.speed!) < .05 ? undefined : { brake: 1 }, 5, .05); m.run.set({ direction: "neutral" }); };
  loader.drive(m, (q) => q.height! > 4.62 ? undefined : { lift: 1, throttle: 1 }, 12, .05); m.run.set({ direction: "forward" }); loader.drive(m, (q) => across() < 5.15 ? undefined : { throttle: q.speed! < 3 ? .3 : 0 }, 15, .05); stop();
  loader.drive(m, (q) => q.load! < .05 ? undefined : { tilt: -1, throttle: 1, brake: 1 }, 8, .05); m.run.set({ direction: "reverse" }); loader.drive(m, () => across() > 9 ? undefined : { throttle: .4, tilt: 1 }, 12, .05); stop();
}

describe("loader and truck in one yard", () => {
  test("two buckets make it heavy, what runs over its sides counts as spilt, and it drives off and tips", () => {
    const b = both(), { m, t } = b, start = { ...m.state }, all = b.all(), empty = read(t.run).gross!;
    bucket(b); m.run.go(2); const one = read(t.run); expect(one.load!).toBeGreaterThan(7.5); expect(one.gross! - empty).toBeCloseTo(one.load!, 6); expect(read(m.run)["on-lorry"]).toBeCloseTo(one.load!, 6); expect(b.all()).toBe(all);
    Object.assign(m.state, { x: start.x, y: start.y, v: 0, tyres: 0, way: 0, bucket: start.bucket }); const more = b.all(); bucket(b); m.run.go(3);
    const two = read(t.run), spilt = read(m.run).spill! / 1e3; expect(two.load!).toBeGreaterThan(14); expect(spilt).toBeGreaterThan(.5); expect(two.load! + spilt).toBeCloseTo(2 * 8.7, 1); expect(b.all()).toBe(more); expect(read(m.run).touches).toBe(0); expect(two.touches).toBe(0);
    // away from the loader, and its body up
    const from = { x: t.state.x, y: t.state.y }; t.run.steer!({ go: 1 }); m.run.go(6); t.run.steer!({}); m.run.go(3); expect(Math.hypot(t.state.x - from.x, t.state.y - from.y)).toBeGreaterThan(8); expect(read(t.run).load).toBeCloseTo(two.load!, 6); expect(m.yard.lorry.x).not.toBeCloseTo(LORRY.x, 0);
    t.run.set({ tip: "on" }); m.run.go(18); t.run.steer!({ go: 1 }); m.run.go(12); expect(read(t.run).load!).toBeLessThan(.5); expect(b.all()).toBe(more); expect(read(t.run).tipped! + read(t.run).load!).toBeCloseTo(two.load!, 1); const { x, y, yaw } = t.state, back = [3, 5, 7, 9, 11, 13].map((d) => m.yard.loose(x - d * Math.cos(yaw), y - d * Math.sin(yaw))); expect(Math.max(...back)).toBeGreaterThan(.3);
  }, 60_000);
  test("the loader stops at the truck, and can go when the truck has pushed against it", () => {
    const { m, t } = both(0); m.run.set({ direction: "forward", "parking-brake": "off" }); loader.drive(m, () => ({ throttle: .3 }), 12, .05); expect(read(m.run).touches).toBe(1); expect(m.run.notes().some((n) => n.text.includes("touches the truck"))).toBe(true);
    const at = { x: m.state.x, y: m.state.y }; t.run.steer!({ go: 1 }); m.run.go(3); m.run.set({ direction: "reverse" }); loader.drive(m, () => ({ throttle: .5 }), 5, .05); expect(Math.hypot(m.state.x - at.x, m.state.y - at.y)).toBeGreaterThan(2);
  }, 60_000);
  test("no stone is tipped where the ground cannot hold it", () => {
    const { m, t } = both(0); t.body.fill(5e7); Object.assign(t.state, { x: m.yard.at.x - 60, y: 0, yaw: 0 }); m.run.go(.1); t.run.set({ tip: "on" }); expect(t.run.settings.tip).toBe("off"); t.run.steer!({ body: 1 }); m.run.go(3); expect(read(t.run).angle).toBe(0); expect(t.run.notes().some((n) => n.text.includes("cannot be tipped here"))).toBe(true);
  });
});
