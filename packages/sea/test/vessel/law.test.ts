// The law by itself, on vessels made here from round facts: none of them is anybody's ship.
import { expect, test } from "bun:test";
import { figures, FACTS, OPEN, stopping, turning, type Stated } from "../../src/vessel/figures.ts";
import { KNOT, turnTo } from "../../src/vessel/frame.ts";
import { EASY, HALF, holds, lift, MISSES, order, SIDE, steersman, STEP, step, under, type Figures, type Hands, type Motion } from "../../src/vessel/law.ts";

const O = { east: 0, north: 0 };
/** A ship, a work boat and a fast boat, each from the five facts alone; and the ship again with everything stated. */
const SHIP: Stated = { length: 140, width: 22, displacement: 13_000_000, "top-speed": 9, power: 8_000_000 }, WORK: Stated = { length: 15, width: 4.5, displacement: 24_000, "top-speed": 6, power: 300_000 }, FAST: Stated = { length: 6, width: 2.2, displacement: 1300, "top-speed": 18, power: 85_000 };
const STATED: Stated = { ...SHIP, "service-speed": 8.5, "stopping-distance": 900, "stopping-speed": 8, "reversal-time": 45, "helm-time": 28, "tactical-diameter": 600 };
const ALL = [SHIP, WORK, FAST, STATED].map(figures), [ship, work, fast] = ALL as [Figures, Figures, Figures, Figures];
const sail = (f: Figures, m: Motion, hands: Hands | "steersman", seconds: number, each?: (m: Motion) => void) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { m = step(f, m, hands === "steersman" ? steersman(f, m) : hands); each?.(m); } return m; };

test("a vessel states five facts, and is refused without one of them", () => {
  expect(Object.keys(FACTS)).toEqual(["length", "width", "displacement", "top-speed", "power"]);
  for (const fact of Object.keys(FACTS)) expect(() => figures({ ...SHIP, [fact]: undefined } as unknown as Stated)).toThrow(`A vessel states its ${fact}`);
  expect(() => figures({ ...SHIP, power: 0 })).toThrow("power"); expect(() => figures({ ...SHIP, "helm-time": -1 })).toThrow("helm-time");
});

test("every rule that stood in for a fact is said, with what it gave; a stated fact is not", () => {
  const bare = ship.assumed.join("\n"), full = figures(STATED).assumed.join("\n");
  for (const said of ["No reversal time is stated", "No helm time is stated", "No stopping distance is stated", "No turning figure is stated", "Full ahead brings it", "With the handle at stop it runs on", "Its rate of turn comes"]) expect(bare).toContain(said);
  for (const said of ["No reversal time", "No helm time", "No stopping distance", "No stopping speed", "No turning figure"]) expect(full).not.toContain(said);
  expect(figures({ ...SHIP, "stopping-distance": 900 }).assumed.join("\n")).toContain("taken as measured from top speed");
  expect(figures({ ...SHIP, "service-speed": 8.5, "stopping-distance": 900 }).assumed.join("\n")).toContain("taken as measured from service speed, 16.5 knots");
  expect(figures({ ...SHIP, "tactical-diameter": 600, "turning-circle": 500 }).assumed.join("\n")).toContain("Its turning circle of 500 m is not read");
  expect(Object.keys(OPEN)).toEqual(["service-speed", "stopping-distance", "stopping-speed", "reversal-time", "helm-time", "tactical-diameter", "turning-circle"]);
  expect(MISSES.length).toBeGreaterThan(5); expect(MISSES[0]).toContain("does not slide sideways");
});

test("the rules: six tenths of the power, astern as hard as ahead, lags of two and of one length, a circle of three and a half", () => {
  expect(ship.gains).toBeCloseTo(.6 * 8e6 / (9 * 13e6), 12); expect(ship.loses).toBe(ship.gains); expect(ship.reverses).toBeCloseTo(2 * 140 / 9, 12); expect(ship.helms).toBeCloseTo(2 * 140 / 9, 12); expect(ship.answers).toBeCloseTo(140 / 9, 12); expect(ship.circle).toBe(490);
  expect(figures({ ...WORK, "turning-circle": 30 }).circle).toBe(30);
});

test("a stated stop and a stated tactical diameter are sailed as stated, and one that cannot be is refused", () => {
  const f = figures(STATED); expect(stopping(f, 8).reach).toBeCloseTo(900, 0); expect(turning(f, f.top, 180).aside).toBeCloseTo(600, 0); expect(f.loses).not.toBe(f.gains);
  expect(() => figures({ ...SHIP, "stopping-distance": 150, "reversal-time": 60 })).toThrow("does not stop from"); expect(() => figures({ ...SHIP, "stopping-distance": 30_000 })).toThrow("by the water alone");
  expect(() => figures({ ...FAST, "tactical-diameter": 20 })).toThrow("does not turn at");
});

test("full ahead ends at top speed, a handle part of the way at less, and astern it goes astern", () => {
  for (const f of ALL) {
    expect(sail(f, under(f, O, 0), { thrust: 1, helm: 0 }, 40 * f.top / f.gains).speed).toBeCloseTo(f.top, 3);
    const half = sail(f, under(f, O, 0), { thrust: .25, helm: 0 }, 60 * f.top / f.gains); expect(half.speed).toBeCloseTo(f.top / 2, 3); expect(holds(f, f.top / 2)).toBeCloseTo(.25, 12);
    const back = sail(f, under(f, O, 0), { thrust: -1, helm: 0 }, 40 * f.top / f.gains); expect(back.speed).toBeCloseTo(-f.top * Math.sqrt(f.loses / f.gains), 3); expect(back.north).toBeLessThan(0); expect(back.east).toBeCloseTo(0, 6);
    expect(holds(f, back.speed)).toBeCloseTo(-1, 6); expect(under(f, O, 0, f.top / 2).thrust).toBeCloseTo(.25, 12);
  }
});

test("from rest it gains what its figures say, and with the handle at stop the water alone takes its way, never all of it", () => {
  const m = sail(ship, { ...under(ship, O, 0), thrust: 1 }, { thrust: 1, helm: 0 }, 10); expect(m.speed).toBeCloseTo(ship.gains * 10, 2);
  const on = sail(ship, under(ship, O, 0, 8), { thrust: 0, helm: 0 }, 600); expect(on.speed).toBeGreaterThan(0); expect(on.speed).toBeLessThan(4);
  expect(sail(ship, under(ship, O, 0), { thrust: 0, helm: 1 }, 60)).toMatchObject({ speed: 0, east: 0, north: 0, heading: 0 });      // and at rest nothing moves it
});

test("thrust and helm follow their handles no faster than the vessel's own times", () => {
  const m = sail(ship, under(ship, O, 0, 5), { thrust: -1, helm: 1 }, 10);
  expect(m.thrust).toBeCloseTo(holds(ship, 5) - 2 * 10 / ship.reverses, 9); expect(m.helm).toBeCloseTo(2 * 10 / ship.helms, 9);
  const there = sail(ship, m, { thrust: -1, helm: 1 }, 60); expect(there.thrust).toBe(-1); expect(there.helm).toBe(1);
  expect(sail(ship, under(ship, O, 0), { thrust: 7, helm: -7 }, 100)).toMatchObject({ thrust: 1, helm: -1 });      // a handle has ends
});

test("helm to starboard turns it to starboard on a circle of its own, and it loses way in the turn", () => {
  for (const f of [ship, work]) {
    let east = 0; const m = sail(f, under(f, O, 0, f.top), { thrust: 1, helm: 1 }, 30 * f.circle / f.top, (x) => { east = Math.max(east, x.east); });
    expect(m.turn).toBeGreaterThan(0); expect(m.speed).toBeLessThan(.9 * f.top); expect(m.speed / (m.turn * Math.PI / 180)).toBeCloseTo(f.circle / 2, 1);      // radius: speed over rate of turn
    expect(east).toBeGreaterThan(.8 * f.circle); expect(east).toBeLessThan(1.4 * f.circle);
    const port = sail(f, under(f, O, 0, f.top), { thrust: 1, helm: -1 }, 20); expect(port.turn).toBeLessThan(0); expect(port.east).toBeLessThan(0);
  }
});

test("going astern the helm works the other way round", () => {
  const m = sail(work, under(work, O, 0, -3), { thrust: holds(work, -3), helm: 1 }, 10);
  expect(m.turn).toBeLessThan(0); expect(m.north).toBeLessThan(0); expect(m.east).toBeGreaterThan(0);      // the stern goes to starboard, the bow to port
});

test("nobody is pressed sideways harder than half their weight: a fast boat's circle grows with its speed", () => {
  const boat = figures({ ...FAST, "turning-circle": 12 }), slow = sail(boat, under(boat, O, 0, 3), { thrust: holds(boat, 3), helm: 1 }, 10), flat = sail(boat, under(boat, O, 0, 18), { thrust: 1, helm: 1 }, 1.5);
  expect(slow.speed / (slow.turn * Math.PI / 180)).toBeCloseTo(6, 0);
  expect(flat.speed * flat.turn * Math.PI / 180).toBeCloseTo(SIDE, 6); expect(flat.speed / (flat.turn * Math.PI / 180)).toBeGreaterThan(40);
});

test("an order takes effect after its delay, the later one of a kind stands, and a lifted one is gone", () => {
  let m = order(order(under(work, O, 0), { course: 90 }, 2), { speed: 3 }, 5);
  m = sail(work, m, "steersman", 1.9); expect(m.ordered).toEqual({}); expect(m.helm).toBe(0); expect(m.coming.length).toBe(2);
  m = sail(work, m, "steersman", .2); expect(m.ordered).toEqual({ course: 90 }); m = sail(work, m, "steersman", 3); expect(m.ordered).toEqual({ course: 90, speed: 3 }); expect(m.coming).toEqual([]);
  m = sail(work, order(order(m, { course: 100 }, 1), { course: 365 }, 1), "steersman", 1.1); expect(m.ordered).toEqual({ course: 5, speed: 3 });
  m = lift(order(m, { course: 200, speed: 1 }, 9), "course"); expect(m.ordered).toEqual({ speed: 3 }); expect(m.coming).toEqual([{ speed: 1, at: m.t + 9 }]);
  expect(lift(m, "speed")).toMatchObject({ ordered: {}, coming: [] });
});

test("the steersman brings it to the ordered course and speed and keeps it there, without swinging past and without hunting", () => {
  for (const f of ALL) {
    const speed = .7 * f.top, wait = 12 * f.top / f.gains + 40 * f.circle / f.top; let past = 0, helm = 0, side = 0;
    let m = sail(f, order(under(f, O, 0, speed), { course: 120, speed }, 0), "steersman", wait, (x) => { past = Math.max(past, turnTo(120, x.heading)); helm = Math.max(helm, Math.abs(x.helm)); side = Math.max(side, Math.abs(x.speed * x.turn * Math.PI / 180)); });
    expect(Math.abs(turnTo(m.heading, 120))).toBeLessThan(.2); expect(past).toBeLessThan(.5); expect(helm).toBeLessThanOrEqual(HALF + 1e-9); expect(side).toBeLessThan(EASY * 1.05);
    expect(m.speed).toBeCloseTo(speed, 2); expect(Math.abs(m.turn)).toBeLessThan(.01);
    // to port the short way round, then stop: it comes to rest and stays there, without going astern
    m = sail(f, order(m, { course: 30 }, 0), "steersman", wait); expect(Math.abs(turnTo(m.heading, 30))).toBeLessThan(.2);
    let astern = 0; m = sail(f, order(m, { speed: 0 }, 0), "steersman", wait, (x) => { astern = Math.min(astern, x.speed); });
    expect(Math.abs(m.speed)).toBeLessThan(.01 * f.top); expect(astern).toBeGreaterThan(-.03 * f.top); expect(Math.abs(m.thrust)).toBeLessThan(.02);
    // and astern, where the helm is reversed
    m = sail(f, order(m, { speed: -.3 * f.top, course: 60 }, 0), "steersman", wait); expect(m.speed).toBeCloseTo(-.3 * f.top, 2); expect(Math.abs(turnTo(m.heading, 60))).toBeLessThan(.5);
  }
});

test("where nothing is ordered the caller's own hand stays, and one order leaves the other handle alone", () => {
  const m = under(work, O, 0, 3); expect(steersman(work, m, { thrust: .4, helm: -.3 })).toEqual({ thrust: .4, helm: -.3 }); expect(steersman(work, m)).toEqual({ thrust: m.thrust, helm: 0 });
  const held = steersman(work, { ...m, ordered: { course: 90 } }, { thrust: .4, helm: -.3 }); expect(held.thrust).toBe(.4); expect(held.helm).toBeGreaterThan(0);
});

test("ships made from the five facts alone lie inside what ships are allowed: advance 4.5 lengths, tactical diameter 5, a stop within 15", () => {
  for (const s of [SHIP, { ...SHIP, length: 250, displacement: 90_000_000, power: 20_000_000, "top-speed": 8 }, { ...SHIP, length: 90, displacement: 4_000_000, power: 2_500_000, "top-speed": 7 }]) {
    const f = figures(s); expect(turning(f, f.top, 90).along / f.length).toBeLessThan(4.5); expect(turning(f, f.top, 180).aside / f.length).toBeLessThan(5); expect(stopping(f, f.top).reach / f.length).toBeLessThan(15);
    expect(turning(f, f.top, 10, 10 / 35).along / f.length).toBeLessThan(2.5);
  }
});

test("short calls add up: the law is stepped at its own step and gives the same motion every time", () => {
  const run = () => sail(ship, order(under(ship, O, 37, 6), { course: 300, speed: 4 }, 3), "steersman", 200);
  expect(run()).toEqual(run()); expect(run().t).toBeCloseTo(200, 6);
});
