// How a component's address keeps where a joint stands (viewer/src/component-address.ts).
import { expect, test } from "bun:test";
import { valueText } from "../viewer/src/component-address.ts";

test("an address keeps a joint as finely as its travel asks for, and says nothing of one that stands as usual", () => {
  const lift = { lower: 0, upper: .01675, neutral: 0 }, at = .0084321987, kept = Number(valueText(at, lift)); expect(Math.abs(kept - at)).toBeLessThan(.01675 / 1e4);   // a latch that turns 81 rad for each metre of this lift stays where the hand left it
  expect([valueText(1.23456789, { lower: 0, upper: 3, neutral: 0 }), valueText(0, lift), valueText(.02, lift), valueText(.00005, lift), valueText(.5, { ...lift, upper: 1, shown: .5 })]).toEqual(["1.2346", undefined, "0.01675", "0.00005", undefined]);
});
