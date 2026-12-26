// Docking by thrusters: a made-up route and a ship of round figures, many arrivals, thrusters that are too weak, and the law at the berth by itself.
import { expect, test } from "bun:test";
import { pilot, type Pushed } from "../../src/vessel/dock.ts";
import { figures, type Stated } from "../../src/vessel/figures.ts";
import { ahead, KNOT, range, turnTo } from "../../src/vessel/frame.ts";
import { drag, type Motion, STEP, under } from "../../src/vessel/law.ts";
import { begins, giveBack, GUIDED, hold, leave, routeFaults, sailOn, steer, takeOver, toGo, type Route, type Voyage } from "../../src/vessel/passage.ts";

const stated: Stated = { length: 140, width: 21, displacement: 5_000_000, "top-speed": 15 * KNOT, power: 4_500_000, "reversal-time": 15, draught: 4.5, "thruster-pull": 250_000, "thruster-place": 60 };
const f = figures(stated), k = f.thrusters!, A = { east: 0, north: 0 }, B = { east: 6000, north: 2500 }, cruise = 13 * KNOT, slow = 8 * KNOT, RAD = Math.PI / 180;
const route: Route = [
  { ...A, speed: slow, berth: { out: 100, stands: 60 } }, { ...ahead(A, 100, 900), speed: cruise }, { east: 3000, north: 800, speed: cruise },
  { ...ahead(B, 220, 1200), speed: cruise }, { ...B, speed: slow, berth: { out: 220, stands: 90 } }];
const until = (v: Voyage, done: (v: Voyage) => boolean, each: (from: Voyage, to: Voyage) => void = () => {}, seconds = 5000, of = f, on = route) => {
  const from = v.m.t; while (!done(v)) { if (v.m.t - from > seconds) throw new Error(`still ${v.does.is} after ${seconds} s`); const next = sailOn(of, on, v); each(v, next); v = next; } return v;
};
const start = begins(f, route), ok = (v: Voyage | string): Voyage => { if (typeof v === "string") throw new Error(v); return v; };
/** How far an end of the hull is beside the line of the berth at B, m, and how far its middle has to go. */
const atB = (v: Voyage) => { const d = range(B, v.m), a = turnTo(220, Math.atan2(v.m.east - B.east, v.m.north - B.north) / RAD) * RAD, off = Math.abs(turnTo(v.ends === 1 ? 40 : 220, v.m.heading)); return { left: d * Math.cos(a), ends: Math.abs(d * Math.sin(a)) + 70 * Math.sin(off * RAD) }; };

test("its thrusters bring it out and in, there with its bow ahead and back astern, and it lies where it comes to rest", () => {
  const said: string[] = []; let was = "";
  const end = until(start, (v) => v.does.is === "lies" && v.at === 0 && v.m.t > 100, (_, v) => { const now = `${v.does.is} ${v.at} ${v.ends}`; if (v.does.is !== "sails" && now !== was) said.push(now); was = now; });
  expect(said).toEqual(["lies 0 1", "undocks 0 1", "docks 3 1", "lies 4 1", "undocks 4 -1", "docks 1 -1", "lies 0 -1"]);
  expect(range(end.m, A)).toBeLessThan(.08); expect(Math.abs(turnTo(end.m.heading, 100))).toBeLessThan(.05); expect([end.m.speed, end.m.turn]).toEqual([0, 0]);
});

test("nothing jumps, neither on the way nor where one law takes over from the other", () => {
  let clock = 0, way = 0, turn = 0, heading = 0; const goes = (a: Voyage, b: Voyage) => [(b.m.east - a.m.east) / STEP, (b.m.north - a.m.north) / STEP] as const; let before: readonly [number, number] = [0, 0];
  until(start, (v) => v.does.is === "lies" && v.at === 0 && v.m.t > 100, (a, b) => {
    const now = goes(a, b); way = Math.max(way, Math.hypot(now[0] - before[0], now[1] - before[1])); before = now;
    clock = Math.max(clock, Math.abs(b.m.t - a.m.t - STEP)); heading = Math.max(heading, Math.abs(turnTo(a.m.heading, b.m.heading))); turn = Math.max(turn, Math.abs(b.m.turn - a.m.turn));
  });
  expect(clock).toBeLessThan(1e-6); expect(way).toBeLessThan(.025); expect(heading).toBeLessThan(.1); expect(turn).toBeLessThan(.05);
});

test("however it comes, it docks straight on its line, or is told before it begins that it cannot: from up to 120 m aside, 20 degrees off, 5 to 7.5 knots, either end ahead", () => {
  let seed = 7, docked = 0, refused = 0, worst = 0; const any = (least: number, most: number) => { seed = seed * 16807 % 2147483647; return least + (most - least) * seed / 2147483647; };
  for (let i = 0; i < 80; i++) {
    const ends = i % 2 ? 1 : -1, aside = any(-120, 120), at = ahead(ahead(B, 220, GUIDED.in * f.length), 130, aside), towards = 40 + any(-20, 20);
    const v: Voyage = { ...start, m: under(f, at, ends === 1 ? towards : towards + 180, ends * any(5, 7.5) * KNOT), at: 3, ends, does: { is: "sails" } };
    const end = until(v, (w) => w.does.is === "lies" || w.does.is === "stopped", (_, w) => { const { left, ends: aside } = atB(w); if (left < 70) worst = Math.max(worst, aside); });
    if (end.does.is === "stopped" && end.does.why.includes("too far to be brought in")) { refused++; continue; }
    expect({ i, does: end.does.is, why: (end.does as { why?: string }).why }).toEqual({ i, does: "lies", why: undefined }); expect(range(end.m, B)).toBeLessThan(.08); docked++;
  }
  expect(docked).toBeGreaterThan(40); expect(refused).toBeGreaterThan(0); expect(worst).toBeLessThan(1);
});

test("thrusters that are too weak for the way it comes stop it, in words, and a route that asks this of them is refused; it never goes on for ever", () => {
  for (const pull of [100, 5_000, 15_000]) {
    const weak = figures({ ...stated, "thruster-pull": pull }), faults = routeFaults(weak, route);
    expect({ pull, faults: faults.length }).toEqual({ pull, faults: 1 }); expect(faults[0]).toContain("Its thrusters do not hold it");
  }
  expect(routeFaults(f, route)).toEqual([]);
});

test("a boat docks as a ship does", () => {
  const boat = figures({ length: 8, width: 2.6, displacement: 3000, "top-speed": 8 * KNOT, power: 30_000, draught: .6, "thruster-pull": 1500, "thruster-place": 3 });
  const short: Route = [{ ...A, speed: 2, berth: { out: 90, stands: 5 } }, { east: 100, north: 0, speed: 3 }, { east: 300, north: 80, speed: 3 }, { east: 400, north: 80, speed: 2, berth: { out: 270, stands: 5 } }];
  expect(routeFaults(boat, short)).toEqual([]);
});

test("told to wait as it docks, it goes in and waits; nobody takes it over there; and it says how long it has, within a tenth", () => {
  const comes = until(start, (v) => v.does.is === "docks"), said = toGo(f, route, comes)!, waits = ok(hold(f, route, comes)), lies = until(waits, (v) => v.does.is === "lies");
  expect(takeOver(comes)).toContain("nobody takes it over there"); expect(waits.waits).toBe("berth"); expect(until(lies, (v) => v.m.t > lies.m.t + 300).does.is).toBe("lies");
  expect(Math.abs(said.seconds / (lies.m.t - comes.m.t) - 1)).toBeLessThan(.1); expect(sailOn(f, route, ok(leave(lies))).does.is).toBe("undocks");
  const leaves = until(start, (v) => v.does.is === "undocks"), all = toGo(f, route, leaves)!, there = until(leaves, (v) => v.does.is === "lies"); expect(Math.abs(all.seconds / (there.m.t - leaves.m.t) - 1)).toBeLessThan(.1);
});

test("given back at sea after being steered about, it docks, or the giving back is refused", () => {
  let seed = 11, back = 0, not = 0; const any = (least: number, most: number) => { seed = seed * 16807 % 2147483647; return least + (most - least) * seed / 2147483647; };
  const out = until(start, (v) => v.does.is === "sails" && v.at === 1);
  for (let i = 0; i < 12; i++) {
    let v = until(out, (w) => w.m.t > out.m.t + any(0, 500)); v = ok(steer(f, ok(takeOver(v)), { course: any(0, 360), speed: any(1, 13) * KNOT })); v = until(v, (w) => w.m.t > v.m.t + 200);
    const given = giveBack(f, route, v); if (typeof given === "string") { not++; continue; }
    expect(until(given, (w) => w.does.is === "lies" || w.does.is === "stopped").does.is).toBe("lies"); back++;
  }
  expect(back).toBeGreaterThan(6); expect(back + not).toBe(12);
});

test("the law at the berth: straight ahead it is the law of open water; the water only ever takes its way from it; a pull at both ends moves it sideways, one each way turns it on the spot", () => {
  const none = { along: 0, gains: 0, aside: 0, line: 0, turn: 0 }, off = { ...k, pull: 0 }, still: Pushed = { side: 0, push: [0, 0, 0, 0] };
  expect(pilot(f, off, under(f, A, 0, 4), still, none).m.speed).toBeCloseTo(4 - drag(f, 4) * STEP, 12);
  const J = f.length ** 2 * (.25 ** 2 + k.water / 12), energy = (m: { speed: number; turn: number }, side: number) => m.speed ** 2 + (1 + k.water) * side ** 2 + J * (m.turn * RAD) ** 2;
  for (const [speed, side, turn] of [[4, .5, .2], [-4, .5, .2], [3, -1, -.3], [0, .5, 0], [0, 0, .5], [-2, -.6, .4]] as const) {
    let m: Motion = { ...under(f, A, 30, speed), turn }, p: Pushed = { side, push: [0, 0, 0, 0] };
    for (let i = 0; i < 3000; i++) { const next = pilot(f, off, m, p, none), was = energy(m, p.side); expect(energy(next.m, next.p.side)).toBeLessThanOrEqual(was * (1 + 2e-5)); ({ m, p } = next); }
  }
  let m = under(f, A, 0), p = still; for (let i = 0; i < 600; i++) ({ m, p } = pilot(f, k, m, p, { ...none, aside: .3 }));
  expect(m.east).toBeGreaterThan(10); expect(Math.abs(m.north)).toBeLessThan(.01); expect(Math.abs(turnTo(0, m.heading))).toBeLessThan(.01); expect(p.push[1]).toBeCloseTo(p.push[3], 6);
  m = under(f, A, 0); p = still; for (let i = 0; i < 600; i++) ({ m, p } = pilot(f, k, m, p, { ...none, line: 20 }));
  expect(turnTo(0, m.heading)).toBeGreaterThan(10); expect(range(m, A)).toBeLessThan(.5); expect(p.push[1] * p.push[3]).toBeLessThanOrEqual(0);
});

test("a vessel states all three facts of its thrusters or none, and they sit within its length", () => {
  expect(figures({ ...stated, draught: undefined, "thruster-pull": undefined, "thruster-place": undefined }).thrusters).toBeUndefined();
  expect(figures({ ...stated, "thruster-pull": undefined, "thruster-place": undefined }).thrusters).toBeUndefined();
  expect(() => figures({ ...stated, draught: undefined })).toThrow("all of them"); expect(() => figures({ ...stated, "thruster-place": 80 })).toThrow("no further from its middle"); expect(() => figures({ ...stated, "thruster-pull": 0 })).toThrow("above nought");
});

test("held shortly before its way into the berth and told to sail on, it says within a tenth when it arrives, though it gathers little way", () => {
  const near = (v: Voyage) => v.does.is === "sails" && v.at + v.way === route.length - 1, took: number[] = [];
  for (const left of [900, 780, 740]) {
    const held = until(ok(hold(f, route, until(start, (v) => near(v) && range(v.m, route.at(-1)!) < left))), (v) => Math.abs(v.m.speed) < .02), goes = ok(leave(held)), said = toGo(f, route, goes)!, lies = until(goes, (v) => v.does.is === "lies");
    expect(held.waits).toBe("here"); took.push(lies.m.t - goes.m.t); expect(Math.abs(said.seconds / took.at(-1)! - 1)).toBeLessThan(.1);
  }
  expect(took[2]!).toBeGreaterThan(took[0]!);   // the nearer it stood, the slower it comes in
});
