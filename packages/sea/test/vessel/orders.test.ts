// A vessel under way that is given orders: told to wait and to leave, taken over, steered by course and speed, and given back.
import { expect, test } from "bun:test";
import { figures } from "../../src/vessel/figures.ts";
import { ahead, compass, KNOT, range, turnTo } from "../../src/vessel/frame.ts";
import { STEP } from "../../src/vessel/law.ts";
import { begins, berthOf, giveBack, hold, leave, orderedOf, routeFaults, sailOn, steer, takeOver, toGo, type Route, type Voyage } from "../../src/vessel/passage.ts";

const f = figures({ length: 140, width: 21, displacement: 5_000_000, "top-speed": 15 * KNOT, power: 4_500_000 });
const A = { east: 0, north: 0 }, B = { east: 6000, north: 2500 }, cruise = 13 * KNOT, slow = 8 * KNOT;
const route: Route = [
  { ...A, speed: slow, berth: { out: 100, stands: 60 } }, { ...ahead(A, 100, 900), speed: cruise }, { east: 3000, north: 800, speed: cruise },
  { ...ahead(B, 220, 1200), speed: cruise }, { ...B, speed: slow, berth: { out: 220, stands: 90 } }];
const until = (v: Voyage, done: (v: Voyage) => boolean, most = 9000) => { for (let i = 0; i < most / STEP; i++) { if (done(v)) return v; v = sailOn(f, route, v); } throw new Error(`not within ${most} s: ${v.does.is}`); };
const after = (v: Voyage, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) v = sailOn(f, route, v); return v; };
const ok = (v: Voyage | string): Voyage => { if (typeof v === "string") throw new Error(v); return v; };
const start = begins(f, route), sails = until(start, (v) => v.does.is === "sails"), far = until(sails, (v) => v.at === 2), home = until(until(start, (v) => v.does.is === "lies" && v.at === 4), (v) => v.does.is === "sails" && v.at === 3);

test("at a berth it waits until it is told to leave, and leaves at once when it is", () => {
  const waits = after(ok(hold(f, route, start)), 600); expect(waits.does.is).toBe("lies"); expect(range(waits.m, A)).toBe(0);
  expect(sailOn(f, route, ok(leave(waits))).does.is).toBe("guided-out");
  // before its time as well
  expect(sailOn(f, route, ok(leave(after(start, 10)))).does.is).toBe("guided-out");
});
test("on open water it stops where it is, stands there, and sails on to its berth when it is told to leave", () => {
  const waits = after(ok(hold(f, route, far)), 900), later = after(waits, 600);
  expect(waits.does.is).toBe("sails"); expect(Math.abs(waits.m.speed)).toBeLessThan(.05); expect(range(waits.m, later.m)).toBeLessThan(5); expect(range(far.m, waits.m)).toBeLessThan(1200);
  expect(toGo(f, route, waits)).toBeUndefined();
  expect(until(ok(leave(later)), (v) => v.does.is === "lies" || v.does.is === "stopped").at).toBe(4);
});
test("wherever it is told to wait, it stands clear of the guided stretch or goes in and waits at the berth", () => {
  const seen = new Set<string>(); let v = sails;
  for (; v.does.is !== "lies"; v = after(v, 11)) {
    const told = ok(hold(f, route, v)), end = after(told, 2400); seen.add(`${v.does.is} ${told.waits}`);
    expect(Math.abs(end.m.speed)).toBeLessThan(.05); expect(end.does.is).toBe(told.waits === "here" ? "sails" : "lies");
    expect(until(ok(leave(end)), (w) => w.does.is === (told.waits === "here" ? "guided-in" : "guided-out") || w.does.is === "stopped").does.is).not.toBe("stopped");
  }
  expect([...seen]).toEqual(["sails here", "sails berth", "guided-in berth"]);
});
test("between two berths so near each other that it cannot stand between them, it goes in and says that it waits there", () => {
  const near: Route = [{ ...A, speed: slow, berth: { out: 90, stands: 10 } }, { east: 6.5 * f.length, north: 0, speed: slow, berth: { out: 270, stands: 10 } }];
  expect(routeFaults(f, near)).toEqual([]);
  let v = begins(f, near); while (v.does.is !== "guided-out") v = sailOn(f, near, v);
  v = ok(hold(f, near, v)); for (let i = 0; i < 2400 / STEP; i++) v = sailOn(f, near, v);
  expect([v.does.is, v.at, v.waits]).toEqual(["lies", 1, "berth"]);
});
test("told to wait while it is guided out, it stops as soon as it is on open water", () => {
  const out = until(start, (v) => v.does.is === "guided-out"), end = after(ok(hold(f, route, after(out, 30))), 1500);
  expect(end.does.is).toBe("sails"); expect(Math.abs(end.m.speed)).toBeLessThan(.05);
});
test("taken over it goes on as it was, then keeps the course and speed it is ordered, with the end ahead that leads", () => {
  for (const [v, ends] of [[far, 1], [home, -1]] as const) {
    const mine = ok(takeOver(v)); expect(mine.ends).toBe(ends);
    const on = after(mine, 5); expect(Math.abs(turnTo(on.m.heading, after(v, 5).m.heading))).toBeLessThan(1); expect(Math.abs(on.m.speed - v.m.speed)).toBeLessThan(.3);
    const end = after(ok(steer(f, mine, { course: 355, speed: 6 * KNOT })), 1200);
    expect(end.does.is).toBe("hand"); expect(end.m.speed * ends).toBeCloseTo(6 * KNOT, 1); expect(Math.abs(turnTo(compass(end.m.heading + (ends === 1 ? 0 : 180)), 355))).toBeLessThan(.5);
    expect(orderedOf(end).course).toBeCloseTo(355); expect(orderedOf(end).speed).toBeCloseTo(6 * KNOT); expect(toGo(f, route, end)).toBeUndefined(); expect(berthOf(route, end)).toBe(ends === 1 ? 4 : 0);
    // the course alone, and the speed alone
    expect(orderedOf(ok(steer(f, end, { course: 10 })))).toEqual({ course: 10, speed: orderedOf(end).speed }); expect(Math.abs(after(ok(steer(f, end, { speed: 0 })), 900).m.speed)).toBeLessThan(.05);
  }
});
test("given back it takes the nearest leg of its way and comes into the berth it was bound for", () => {
  let taken = 0;
  for (const [v, berth] of [[far, 4], [home, 0], [sails, 4]] as const) for (const [course, seconds] of [[0, 300], [90, 400], [180, 300], [270, 300], [30, 900]] as const) {
    const back = giveBack(f, route, after(ok(steer(f, ok(takeOver(v)), { course, speed: 12 * KNOT })), seconds));
    if (typeof back === "string") { expect(back).toContain("From here it would not come into its berth."); continue; }
    const end = until(back, (w) => w.does.is === "lies" || w.does.is === "stopped"); expect([end.does.is, end.at]).toEqual(["lies", berth]); taken++;
  }
  expect(taken).toBeGreaterThan(8);
});
test("beside or past its berth it is not taken back: it says why, and goes on as it was ordered", () => {
  const beside: Voyage = { ...far, m: { ...far.m, ...ahead(ahead(B, 220, 400), 130, 300), heading: 40, speed: slow }, at: 3 }, mine = ok(takeOver(beside));
  expect(giveBack(f, route, mine)).toContain("From here it would not come into its berth.");
  expect(giveBack(f, route, { ...mine, m: { ...mine.m, ...ahead(B, 40, 300) } })).toContain("too near the berth, or past it");
});
test("an order that makes no sense where it is, is refused in words", () => {
  const lies = start, out = until(start, (v) => v.does.is === "guided-out"), inwards = until(far, (v) => v.does.is === "guided-in"), mine = ok(takeOver(far));
  const stopped = until({ ...far, m: { ...far.m, ...ahead(ahead(B, 220, 700), 130, 400), heading: 40, speed: slow }, at: 3 }, (v) => v.does.is === "stopped");
  for (const [said, word] of [
    [takeOver(lies), "tell it to leave"], [takeOver(out), "comes in or leaves"], [takeOver(inwards), "comes in or leaves"], [takeOver(mine), "already"], [leave(far), "on its way"], [leave(mine), "give it back"], [leave(stopped), "take it over"],
    [hold(f, route, mine), "taken over"], [hold(f, route, stopped), "stopped already"], [hold(f, route, ok(hold(f, route, far))), "already"], [steer(f, far, { course: 10 }), "take it over first"], [steer(f, mine, { speed: 20 * KNOT }), "between 0 and 15 knots"], [steer(f, mine, { speed: -1 }), "between"], [giveBack(f, route, far), "by itself already"],
  ] as const) expect(said).toContain(word);
  expect(ok(takeOver(stopped)).does.is).toBe("hand");
});
test("orders are plain data: written down and read again it goes on step for step", () => {
  for (const v of [ok(hold(f, route, far)), ok(steer(f, ok(takeOver(far)), { course: 200 }))]) expect(after(JSON.parse(JSON.stringify(v)), 200)).toEqual(after(v, 200));
});
test("more than a day from its berth it is not taken back, and one that would not come to stand is not told to wait", () => {
  expect(giveBack(f, route, { ...ok(takeOver(far)), m: { ...far.m, east: -700_000, heading: 90 } })).toContain("The way from here to its berth takes it more than a day. Take it nearer");
  // it has next to no power for its weight, and only water before it
  const weak = figures({ length: 140, width: 21, displacement: 1e10, "top-speed": 15 * KNOT, power: 100 }), long: Route = [{ ...A, speed: cruise, berth: { out: 90, stands: 0 } }, { east: 2_000_000, north: 0, speed: cruise, berth: { out: 270, stands: 0 } }];
  expect(hold(weak, long, { ...begins(weak, long), does: { is: "sails" }, m: { ...begins(weak, long).m, east: 5000, speed: 15 * KNOT } })).toContain("would not come to stand in time");
});
