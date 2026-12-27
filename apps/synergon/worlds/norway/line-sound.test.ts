import { expect, test } from "bun:test"; import { air, humsOf, mix } from "./line-sound.ts";

const hums = { gear: 8.65, current: .865, switches: 2000 }, at = (kmh: number, pull = 0, inside = true) => mix({ speed: kmh / 3.6, pull, inside }, hums), dB = (a: number, b: number) => 20 * Math.log10(a / b);
test("a motor's tones come from its wheel, gear and poles, and a missing fact is a missing tone", () => { const h = humsOf({ wheel: .92, ratio: 4.5, teeth: 20, poles: 4, switches: 2000 }); expect(h.gear).toBeCloseTo(8.65, 2); expect(h.current).toBeCloseTo(.865, 3); expect(humsOf({ wheel: .92, ratio: 4.5 })).toEqual({}); expect(humsOf({ teeth: 20, switches: 2000 })).toEqual({ switches: 2000 }); });
test("rolling grows by nine decibels when the speed doubles, and a train that stands does not roll", () => { expect(at(0).rolls).toEqual([0, 0, 0]); expect(dB(at(160).rolls[0], at(80).rolls[0])).toBeCloseTo(9.03, 1); expect(at(80, 0, false).rolls[0]).toBeGreaterThan(at(80).rolls[0]); expect(at(130).sleepers).toBeCloseTo(60.2, 1); });
test("motors and gears are heard with the pull or the brake, not with the speed alone", () => {
  for (const kmh of [0, 40, 130]) for (const [, loud] of at(kmh).tones) expect(loud).toBe(0);
  const [below, above, , , gear] = at(50, 1).tones; expect(below![0]).toBeCloseTo(1956.75, 1); expect(above![0]).toBeCloseTo(2043.25, 1); expect(gear![0]).toBeCloseTo(432.5, 1); expect(gear![1]).toBeGreaterThan(0); expect(at(50, -1).tones[4]).toEqual(gear!);
  expect(at(5, 1).tones[0]![1]).toBeGreaterThan(at(60, 1).tones[0]![1]); expect(at(90, 1).tones[0]![1]).toBe(0); expect(at(0, 1).tones[0]![1]).toBeGreaterThan(0); expect(at(0, -1).tones[0]![1]).toBeCloseTo(0);
});
test("a train whose component says nothing of its motors has no tones, and all of it at top speed with the horn leaves room below what a loudspeaker can: noise peaks at up to four times its mean, and the bands play at about half their share", () => {
  for (const [, loud] of mix({ speed: 20, pull: 1, inside: true }).tones) expect(loud).toBe(0);
  for (const inside of [true, false]) { const m = mix({ speed: 200 / 3.6, pull: 1, inside, horn: true }, hums); expect(Math.hypot(m.hush, m.horn, m.rubs, ...m.rolls, ...m.tones.map(([, l]) => l))).toBeWithin(.1, .45); }
});
test("air goes in with a short hiss for each step of more brake, and out with a sigh when the brake lets go", () => { expect(air(0, -.17)).toBe("on"); expect(air(-.17, -.33)).toBe("on"); expect(air(-.33, -.17)).toBeUndefined(); expect(air(-.17, 0)).toBe("off"); expect(air(.2, .6)).toBeUndefined(); expect(air(.4, 0)).toBeUndefined(); });
test("the brakes rub only at a walk, and only while they are on", () => { expect(at(5, -.5).rubs).toBeGreaterThan(0); expect(at(5, .5).rubs).toBe(0); expect(at(60, -.5).rubs).toBe(0); expect(at(0, -.5).rubs).toBe(0); });
test("in a tunnel the wheels are louder to who is in the train, and next to nothing of it is heard on the hill", () => {
  const is = (inside: boolean, tunnel: boolean) => mix({ speed: 30, pull: 1, inside, tunnel, horn: true }, hums); expect(dB(is(true, true).rolls[0], is(true, false).rolls[0])).toBeCloseTo(4, 1); expect(is(true, true).horn).toBe(is(true, false).horn);
  const [hill, open] = [is(false, true), is(false, false)]; for (const [a, b] of [[hill.hush, open.hush], [hill.horn, open.horn], [hill.rolls[0], open.rolls[0]], [hill.tones[4]![1], open.tones[4]![1]]] as const) expect(dB(a, b)).toBeCloseTo(-20, 1);
});
test("a bogie on a gap in the rails knocks twice, the nearer the louder, and not while the train stands", () => {
  const { knocks } = mix({ speed: 26, pull: 0, inside: true, knocks: [2, 20, 90] }); expect(knocks).toHaveLength(2); expect(knocks[0]![0]).toBeGreaterThan(knocks[1]![0]); expect(knocks[0]![1]).toBeCloseTo(.1); expect(mix({ speed: 0, pull: 0, inside: true, knocks: [2] }).knocks).toEqual([]); expect(at(80).knocks).toEqual([]);
});
test("another train is heard as it goes by, by its own speed and how near it is", () => {
  const by = (speed: number, off: number, inside = true) => mix({ speed: 0, pull: 0, inside, other: { speed, off } }).other; expect(at(80).other).toBe(0); expect(by(0, 4)).toBe(0); expect(by(20, 4)).toBeGreaterThan(by(20, 40)); expect(by(40, 4)).toBeGreaterThan(by(20, 4)); expect(by(20, 40, false)).toBeGreaterThan(by(20, 40)); expect(by(20, 400)).toBeLessThan(at(80).rolls[0] / 5);
});
test("the loudest there is, in a tunnel beside another train and with the horn, still leaves room", () => {
  const m = mix({ speed: 200 / 3.6, pull: 1, inside: true, horn: true, tunnel: true, other: { speed: 200 / 3.6, off: 4 } }, hums); expect(Math.hypot(m.hush, m.horn, m.other, ...m.rolls, ...m.tones.map(([, l]) => l))).toBeLessThan(.55);
});
