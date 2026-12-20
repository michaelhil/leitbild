import { expect, test } from "bun:test";
import { adjWords } from "./words.ts";

test("the words the model gives for a joint's ends come before the table's and the general ones", () => {
  const ends = (id: string, says?: [string, string]) => { const w = adjWords({ id, type: "revolute", says })[0]!; return [w.lo, w.hi, w.flip]; };
  expect(ends("J_lid")).toEqual(["less", "more", false]);
  expect(ends("J_lid", ["Shut", "Open"])).toEqual(["Shut", "Open", false]);
  expect(ends("J_mon_tilt")).toEqual(["down", "up", false]);
  expect(ends("J_mon_tilt", ["Floor", "Ceiling"])).toEqual(["Floor", "Ceiling", false]);
  expect(ends("J_seat_swivel", ["Right", "Left"])).toEqual(["Left", "Right", true]);
});
