// A voyage from berth to berth, on a made-up route and with a ship of round figures: what it does, that nothing jumps, and that it says where it is only guided.
import { expect, test } from "bun:test";
import { figures } from "../../src/vessel/figures.ts";
import { ahead, KNOT, range, turnTo } from "../../src/vessel/frame.ts";
import { STEP } from "../../src/vessel/law.ts";
import { begins, giveBack, GUIDED, routeFaults, routeOf, sailOn, toGo, type Route, type Voyage } from "../../src/vessel/passage.ts";

const f = figures({ length: 140, width: 21, displacement: 5_000_000, "top-speed": 15 * KNOT, power: 4_500_000 });
const A = { east: 0, north: 0 }, B = { east: 6000, north: 2500 }, cruise = 13 * KNOT, slow = 8 * KNOT;
const route: Route = [
  { ...A, speed: slow, berth: { out: 100, stands: 60 } }, { ...ahead(A, 100, 900), speed: cruise }, { east: 3000, north: 800, speed: cruise },
  { ...ahead(B, 220, 1200), speed: cruise }, { ...B, speed: slow, berth: { out: 220, stands: 90 } }];
/** Sails until `done`, or for so many seconds, and shows every step. */
const sail = (r: Route, v: Voyage, seconds: number, each: (from: Voyage, to: Voyage) => void = () => {}, done: (v: Voyage) => boolean = () => false) => {
  for (let i = 0; i < seconds / STEP && !done(v); i++) { const next = sailOn(f, r, v); each(v, next); v = next; }
  return v;
};
const start = begins(f, route);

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
    const p = v.does.is === "lies" ? undefined : v.does.is === "guided-in" ? route[v.at + v.way]! : undefined;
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

test("it sails no faster than the slower of a leg's two ends, and comes to a slower leg at that leg's speed, however short the leg before it", () => {
  const legs: Route = [{ ...A, speed: slow, berth: { out: 90, stands: 10 } }, { east: 2000, north: 0, speed: cruise }, { east: 7000, north: 0, speed: cruise }, { east: 7300, north: 0, speed: 5 * KNOT }, { east: 9000, north: 0, speed: 3 * KNOT }, { east: 11000, north: 0, speed: 6 * KNOT, berth: { out: 270, stands: 10 } }];
  const most = [0, 0, 0, 0, 0]; let end = begins(f, legs);
  end = sail(legs, end, 12000, (_, v) => { most[v.at] = Math.max(most[v.at]!, Math.abs(v.m.speed) / KNOT); }, (v) => v.at === 5);
  expect(end.at).toBe(5); for (const [i, knots] of [8, 13, 5, 3, 3].entries()) { expect(most[i]!).toBeLessThan(knots + .3); expect(most[i]!).toBeGreaterThan(knots - .2); }
});

test("it lies at each berth as long as that berth says", () => {
  const lay: number[] = []; let since = 0;
  sail(route, start, 4000, (a, b) => { if (a.does.is !== "lies" && b.does.is === "lies") since = b.m.t; if (a.does.is === "lies" && b.does.is !== "lies") lay.push(Math.round(b.m.t - since)); });
  expect(lay).toEqual([60, 90, 60]);
});

test("it comes round a sharp last corner onto the berth's line, at any speed, there and back", () => {
  for (const knots of [8, 11, 13.5]) for (const turn of [45, 90]) for (const long of [1700, 2000, 3000, 4500]) {
    const corner = { east: 5000, north: 0 }, into = 90 + turn, r: Route = [{ ...A, speed: slow, berth: { out: 90, stands: 10 } }, { ...corner, speed: knots * KNOT }, { ...ahead(corner, into, long), speed: knots * KNOT, berth: { out: (into + 180) % 360, stands: 10 } }];
    expect({ knots, turn, long, faults: routeFaults(f, r) }).toEqual({ knots, turn, long, faults: [] });
  }
});

test("a voyage is plain data: written down half way and read again, it goes on step for step", () => {
  for (const seconds of [65, 700, 1000, 2100]) {
    const half = sail(route, start, seconds), again = JSON.parse(JSON.stringify(half)) as Voyage;
    expect(sail(route, again, 60)).toEqual(sail(route, half, 60));
  }
});

test("the time it says it has to go is the time it takes, within a tenth", () => {
  const out = sail(route, start, 200), said = toGo(f, route, out)!, end = sail(route, out, 5000, undefined, (v) => v.does.is === "lies");
  expect(Math.abs(said.seconds / (end.m.t - out.m.t) - 1)).toBeLessThan(.1); expect(said.metres).toBeGreaterThan(5000);
});

test("a route that cannot be sailed is refused in words", () => {
  type P = Route[number]; const [a, b, c, d, e] = route as unknown as [P, P, P, P, P], faults = (...points: Route) => routeFaults(f, points).join("\n");
  expect(faults(a, b, c, d, e)).toBe(""); expect(faults(a)).toContain("two points"); expect(faults(b, c, e)).toContain("begins and ends at a berth");
  expect(faults(a, { ...b, speed: 99 }, c, d, e)).toContain("top speed"); expect(faults(a, { ...ahead(A, 100, 200), speed: cruise }, c, d, e)).toContain("too near for it"); expect(faults(a, c, d, e)).toContain("off the berth's line");
  // every point is where it should be, but at this speed it cannot come round in so short a way
  const fast = 14 * KNOT, sharp: Route = [{ ...A, speed: fast, berth: { out: 90, stands: 10 } }, { east: 4000, north: 0, speed: fast }, { ...ahead({ east: 4000, north: 0 }, 215, 600), speed: fast, berth: { out: 35, stands: 10 } }];
  expect(routeFaults(f, sharp).join("\n")).toContain("to be brought in. Let it sail slower there");
});

test("a route given by places on the map lies where they lie, and takes the speed in service where a place says none", () => {
  const [a, b] = routeOf({ lon: 10, lat: 59 }, [{ at: [10, 59], knots: 8, berth: { out: 90, stands: 5 } }, { at: [10.1, 59] }], 7);
  expect(a).toEqual({ east: 0, north: 0, speed: 8 * KNOT, berth: { out: 90, stands: 5 } }); expect(b!.speed).toBe(7); expect(b!.east).toBeCloseTo(5745, -2); expect("berth" in b!).toBe(false);
});

test("a route is refused that takes the vessel more than two days there and back, and one of so many points that sailing it is more work than that", () => {
  /** Straight on for so many metres, by so many points. */
  const straight = (long: number, points: number, knots: number): Route => Array.from({ length: points }, (_, i) => ({
    east: i === 0 ? 0 : i === points - 1 ? long : 1000 + (long - 2000) * (i - 1) / Math.max(1, points - 3), north: 0, speed: knots * KNOT, ...(i === 0 ? { berth: { out: 90, stands: 0 } } : i === points - 1 ? { berth: { out: 270, stands: 0 } } : {}) }));
  const hours = (knots: number, long: number) => long * 3600 * knots * KNOT;
  expect(routeFaults(f, straight(hours(2, 22), 4, 2))).toEqual([]);
  expect(routeFaults(f, straight(hours(2, 26), 4, 2)).join()).toContain("there and back takes it more than 2 days. Let it sail faster");
  expect(routeFaults(f, straight(hours(.001, 1000), 4, .001)).join()).toContain("more than 2 days");
  // one that gathers way and loses it over many kilometres looks at every leg before it
  const heavy = figures({ length: 100, width: 20, displacement: 1e9, "top-speed": 60 * KNOT, power: 200_000 });
  expect(routeFaults(heavy, straight(80_000, 100, 2)).join()).toContain("too many points for a vessel that has to slow down so early");
  // there is an end also where its clock stands still, since a second is nothing beside so great a number
  expect(typeof giveBack(f, straight(hours(.01, 60), 4, .01), { ...begins(f, route), m: { ...begins(f, route).m, t: 1e18, east: 5000 }, does: { is: "hand" } })).toBe("string");
});
