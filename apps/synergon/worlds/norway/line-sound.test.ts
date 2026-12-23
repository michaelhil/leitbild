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
