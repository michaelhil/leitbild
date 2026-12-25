// The law held against the one published pair of sea trials that was found: a container ship of 149 m with one screw of controllable pitch,
// 8,400 kW, 18.3 knots on trial. Turning trial, zig-zag and the 10 degrees: the manoeuvring manual as printed in report 117/11 of the German
// marine casualty investigators (BSU), pages 80 to 84. Crash stop of a sister of the same hull: their report 52/18, pages 72 and 73; the times
// its pitch needs, page 47. https://www.bsu-bund.de/SharedDocs/pdf/EN/Investigation_Report/2014/Investigation_Report_117_11.pdf and
// .../2019/Investigation_Report_52_18.pdf
//
// What is assumed, because nobody publishes it:
//  - its displacement. The stop was measured at a draught of 8.6 m: 18,000 t at a block coefficient of 0.65; the turn at a draught that is
//    not stated. Every case below is held at 13,300 t and at 18,300 t.
//  - the time its thrust took to reverse on the day. On the sister it was measured as 93 s with the normal lever and 36 s with the
//    emergency control; a ship of the same kind states 47 s on its pilot card. Every case is held at 36 s and at 93 s.
//  - that the trial's "hard over" is the law's hard over, and 10 degrees of rudder two sevenths of it (35 degrees).
// The stopping distance and the tactical diameter are the ship's facts: the law is fitted to them, so they prove nothing. Held back, and
// so a test of the law: the time of the stop and its speed on the way, the advance, the 10 degrees, the overshoots, the speed kept.
import { expect, test } from "bun:test";
import { figures, stopping, turning, type Stated } from "../../src/vessel/figures.ts";
import { KNOT } from "../../src/vessel/frame.ts";
import { type Figures, STEP, step, under } from "../../src/vessel/law.ts";

const O = { east: 0, north: 0 }, TRIAL = 18.3 * KNOT, FROM = 15.7 * KNOT;
const ship = (displacement: number, reversal: number): Stated => ({ length: 149.14, width: 22.5, displacement, "top-speed": TRIAL, power: 8_400_000, "stopping-distance": 938.1, "stopping-speed": FROM, "reversal-time": reversal, "tactical-diameter": 640 });
const CASES = [[13_300_000, 36], [13_300_000, 93], [18_300_000, 36], [18_300_000, 93]].map(([d, r]) => figures(ship(d!, r!)));
/** The first overshoot of a zig-zag: so many degrees of helm one way until the heading has changed as much, then the other way; how far the heading swings on. */
const overshoot = (f: Figures, degrees: number) => {
  let m = under(f, O, 0, f.top), turned = 0, most = 0, over = false; const thrust = m.thrust;
  while (m.t < 600) { m = step(f, m, { thrust, helm: (over ? -1 : 1) * degrees / 35 }); turned += m.turn * STEP; if (turned >= degrees) over = true; if (over) { if (turned < most - .01) break; most = Math.max(most, turned); } }
  return most - degrees;
};

test("fitted: it stops in its stated distance and turns in its stated tactical diameter", () => {
  for (const f of CASES) { expect(stopping(f, FROM).reach).toBeCloseTo(938.1, 0); expect(turning(f, TRIAL, 180).aside).toBeCloseTo(640, 0); }
});

test("held back: the crash stop took 234 s, with 10 knots left after 94 s and 5 after 141 s", () => {
  for (const f of CASES) {
    expect(Math.abs(stopping(f, FROM).time / 234 - 1)).toBeLessThan(.15);
    let m = under(f, O, 0, FROM); const left: Record<number, number> = {};
    while (m.speed > 0) { m = step(f, m, { thrust: -1, helm: 0 }); for (const t of [94, 141]) if (Math.abs(m.t - t) < STEP / 2) left[t] = m.speed / KNOT; }
    expect(Math.abs(left[94]! - 10)).toBeLessThan(2); expect(Math.abs(left[141]! - 5)).toBeLessThan(2);      // read off a printed curve by eye
  }
});

test("held back: the advance was 558 m. The law's is short, by a tenth: its hull does not slide on along its first course", () => {
  for (const f of CASES) { const advance = turning(f, TRIAL, 90).along; expect(advance).toBeLessThan(558); expect(advance).toBeGreaterThan(558 * .85); }
});

test("held back: in a hard turn a ship keeps 0.074 of its speed for each length of tactical diameter, and 0.149 (the rule from many trials)", () => {
  for (const f of CASES) expect(Math.abs(turning(f, TRIAL, 360).speed / TRIAL - (.074 * 640 / 149.14 + .149))).toBeLessThan(.12);
});

test("a miss, stated: 10 degrees of heading came 30 s and 282 m after 10 degrees of rudder; the law's come up to three tenths late", () => {
  for (const f of CASES) { const ten = turning(f, TRIAL, 10, 10 / 35); expect(ten.time).toBeGreaterThan(30); expect(ten.time).toBeLessThan(30 * 1.3); expect(ten.along).toBeLessThan(2.5 * 149.14); }     // and inside what ships are allowed: two and a half lengths
});

test("a miss, stated: it swung on by 6.4 degrees in the zig-zag of 10 degrees and 15.5 in that of 20; the law's hull checks its swing sooner", () => {
  for (const f of CASES) { const ten = overshoot(f, 10), twenty = overshoot(f, 20); expect(ten).toBeGreaterThan(6.4 * .45); expect(ten).toBeLessThan(6.4); expect(twenty).toBeGreaterThan(15.5 * .55); expect(twenty).toBeLessThan(15.5); }
});

test("a miss, stated: with the engine stopped it ran on 1,171 m from 18 knots to 1.9; the law's runs on some four times as far", () => {
  // the real ship was light then, its screw set flat, which holds it like a disc; the law knows one drag, the one it has at top speed
  let m = under(CASES[0]!, O, 0, 18 * KNOT), from = m;
  while (m.speed > 1.9 * KNOT) m = step(CASES[0]!, m, { thrust: 0, helm: 0 });
  expect(m.north - from.north).toBeGreaterThan(3 * 1170.8); expect(m.north - from.north).toBeLessThan(6 * 1170.8);
});
