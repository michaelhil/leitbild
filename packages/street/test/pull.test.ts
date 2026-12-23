// How hard a heavy vehicle can pull (`pull`): it bounds what speeds it up, never what brakes it, and a hill that slows it lights no brake lamps.
import { expect, test } from "bun:test";
import { roadsOf, SIGNALS, traffic } from "../src/index.ts";

const put = () => { const T = traffic({ roads: roadsOf([{ kind: "primary", line: [[0, 800], [0, -800]] }]), seed: "g", cars: 0 }), c = T.unit("me", [1.9, -700], { len: 9 }, Math.PI / 2); if (typeof c === "string") throw new Error(c); return { T, c }; };
const brakes = ({ T, c }: ReturnType<typeof put>) => !!(T.signals(c) & (1 << SIGNALS.indexOf("brake")));

test("on its lane it speeds up as its engine lets it, a steep hill slows it without brake lamps, and told nothing it drives as any", () => {
  const a = put(), b = put(); for (const { T } of [a, b]) T.speed("me", "road"); a.T.pull("me", .3); for (let i = 0; i < 100; i++) { a.T.step(); b.T.step(); }
  expect(a.c.v).toBeGreaterThan(2.5); expect(a.c.v).toBeLessThan(3.05); expect(b.c.v).toBeGreaterThan(9);
  b.T.pull("me", -1.2); const was = b.c.v; for (let i = 0; i < 20; i++) b.T.step(); expect(b.c.v).toBeCloseTo(was - 2.4, 1); expect(brakes(b)).toBe(false);
  b.T.pull("me"); b.T.speed("me", 0); for (let i = 0; i < 5; i++) b.T.step(); expect(brakes(b)).toBe(true);
});
test("in somebody's hands off the road too: a hill it cannot climb stops it, and it does not roll back while it is asked to go", () => {
  const { T, c } = put(); T.levers("me", { steer: .3, go: 1 }); T.pull("me", .5); for (let i = 0; i < 40; i++) T.step(); expect(c.v).toBeCloseTo(2, 1);
  T.pull("me", -1); for (let i = 0; i < 40; i++) T.step(); expect(c.v).toBe(0); expect(T.pull("me", NaN)).toContain("m/s²"); expect(T.pull("you", 1)).toBeString();
});
