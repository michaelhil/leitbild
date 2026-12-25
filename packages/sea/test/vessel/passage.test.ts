// A voyage from berth to berth, on a made-up route and with a ship of round figures: what it does, that nothing jumps, and that it says where it is only guided.
import { expect, test } from "bun:test";
import { figures } from "../../src/vessel/figures.ts";
import { ahead, KNOT, range, turnTo } from "../../src/vessel/frame.ts";
import { STEP } from "../../src/vessel/law.ts";
import { begins, GUIDED, routeFaults, sailOn, toGo, type Route, type Voyage } from "../../src/vessel/passage.ts";

const f = figures({ length: 140, width: 21, displacement: 5_000_000, "top-speed": 15 * KNOT, power: 4_500_000 });
const A = { east: 0, north: 0 }, B = { east: 6000, north: 2500 }, cruise = 13 * KNOT, slow = 8 * KNOT;
const route: Route = { back: true, points: [
  { ...A, speed: slow, berth: { out: 100, stands: 60 } }, { ...ahead(A, 100, 900), speed: cruise }, { east: 3000, north: 800, speed: cruise },
  { ...ahead(B, 220, 1200), speed: cruise }, { ...B, speed: slow, berth: { out: 220, stands: 90 } }] };
/** Sails until `done`, or for so many seconds, and shows every step. */
const sail = (r: Route, v: Voyage, seconds: number, each: (from: Voyage, to: Voyage) => void = () => {}, done: (v: Voyage) => boolean = () => false) => {
  for (let i = 0; i < seconds / STEP && !done(v); i++) { const next = sailOn(f, r, v); each(v, next); v = next; }
  return v;
};
const start = begins(f, route, 100);

test("it goes there with its bow ahead and comes back astern, lies as long as it is told at each berth, and says where it is guided", () => {
  const said: string[] = []; let was = "";
  const end = sail(route, start, 9000, (_, v) => { const now = `${v.does.is} ${v.at} ${v.ends}`; if (v.does.is !== "sails" && now !== was) said.push(now); was = now; }, (v) => v.does.is === "lies" && v.at === 0 && v.m.t > 100);
  expect(said).toEqual(["lies 0 1", "guided-out 0 1", "guided-in 3 1", "lies 4 1", "guided-out 4 -1", "guided-in 1 -1", "lies 0 -1"]);
  expect(range(end.m, A)).toBeLessThan(1e-6); expect(Math.abs(turnTo(end.m.heading, 100))).toBeLessThan(1e-6); expect(end.m.speed).toBe(0);
});

test("nothing jumps: every step takes a tenth of a second and moves it as far as it sails, and neither its heading nor its speed leaps where guiding begins or ends", () => {
  let place = 0, clock = 0, heading = 0, speed = 0, turn = 0;
  sail(route, start, 5000, ({ m: a }, { m: b }) => {
    clock = Math.max(clock, Math.abs(b.t - a.t - STEP)); place = Math.max(place, Math.abs(range(a, b) - Math.abs(a.speed + b.speed) / 2 * STEP));
    heading = Math.max(heading, Math.abs(turnTo(a.heading, b.heading))); speed = Math.max(speed, Math.abs(b.speed - a.speed)); turn = Math.max(turn, Math.abs(b.turn - a.turn));
  });
  expect(clock).toBeLessThan(1e-6); expect(place).toBeLessThan(.01); expect(heading).toBeLessThan(.1); expect(speed).toBeLessThan(.02); expect(turn).toBeLessThan(.05);
});

test("a guided vessel is where its curve says: straight along the berth's line for its last length, however it came", () => {
  let most = 0, times = 0;
  sail(route, start, 5000, (_, v) => {
    const p = v.does.is === "lies" ? undefined : v.does.is === "guided-in" ? route.points[v.at + v.way]! : undefined;
    if (p === undefined || range(v.m, p) > GUIDED.straight * f.length) return;
    times++; const d = range(p, v.m), on = ahead(p, p.berth!.out, d); most = Math.max(most, range(on, v.m));
  });
  expect(times).toBeGreaterThan(100); expect(most).toBeLessThan(1e-6);
});

test("too far beside the berth's line it stops and says so, and stays where it is", () => {
  const v: Voyage = { ...start, m: { ...start.m, ...ahead(ahead(B, 220, 700), 130, 400), heading: 40, speed: slow }, at: 3, does: { is: "sails" } };
  const end = sail(route, v, 900);
  expect(end.does.is).toBe("stopped"); expect((end.does as { why: string }).why).toContain("beside the berth's line"); expect(Math.abs(end.m.speed)).toBeLessThan(.05);
  expect(toGo(f, route, end)).toBeUndefined();
});

test("without a way back it stays at its last berth", () => {
  const one = { ...route, back: false }, end = sail(one, begins(f, one, 100), 6000);
  expect(end.does).toEqual({ is: "lies" }); expect(end.at).toBe(4);
});

test("a voyage is plain data: written down half way and read again, it goes on step for step", () => {
  for (const seconds of [65, 700, 1000, 2100]) {
    const half = sail(route, start, seconds), again = JSON.parse(JSON.stringify(half)) as Voyage;
    expect(sail(route, again, 60)).toEqual(sail(route, half, 60));
  }
});

test("the time it says it has to go is the time it takes, within a tenth", () => {
  const out = sail(route, start, 200), said = toGo(f, route, out)!, end = sail(route, out, 5000, undefined, (v) => v.does.is === "lies");
  expect(said.berth).toBe(4); expect(Math.abs(said.seconds / (end.m.t - out.m.t) - 1)).toBeLessThan(.1); expect(said.metres).toBeGreaterThan(5000);
});

test("a route that cannot be sailed is refused in words", () => {
  type P = Route["points"][number]; const [a, b, c, d, e] = route.points as unknown as [P, P, P, P, P], faults = (...points: Route["points"]) => routeFaults(f, { back: true, points }).join("\n");
  expect(faults(a, b, c, d, e)).toBe(""); expect(faults(a)).toContain("two points"); expect(faults(b, c, e)).toContain("begins and ends at a berth");
  expect(faults(a, { ...b, speed: 99 }, c, d, e)).toContain("top speed"); expect(faults(a, { ...ahead(A, 100, 200), speed: cruise }, c, d, e)).toContain("inside the guided stretch"); expect(faults(a, c, d, e)).toContain("off the berth's line");
});
