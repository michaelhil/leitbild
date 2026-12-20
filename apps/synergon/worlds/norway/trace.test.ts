// The timing marks (./trace.ts): nothing while nobody listens, events on one clock once the lab does.
import { expect, test } from "bun:test";
import { gather, handover, lapped, laps, listen, now, span, take } from "./trace.ts";

test("while nobody listens a mark keeps nothing, reads no clock and makes no laps", () => {
  expect(now()).toBe(0); span("x", now(), "1/2", 3); expect(take()).toEqual([]);
  expect(laps()).toBeUndefined(); expect(lapped(7, laps())).toBe(7); expect(handover()).toBeUndefined();
});

test("once listened to, marks are events on one clock; laps add up under their names and are handed over once", () => {
  listen(); const s = now(); expect(s).toBeGreaterThan(1.7e12);
  span("open", s, "3/4", 2); const [e] = take(); expect(e).toMatchObject({ k: "open", s, sq: "3/4", n: 2 }); expect(e!.e).toBeGreaterThanOrEqual(s); expect(take()).toEqual([]);
  const l = laps()!; l.lap("a"); l.lap("b"); l.lap("a"); expect(Object.keys(l.r)).toEqual(["a", "b"]);
  expect(lapped("piece", l)).toBe("piece"); expect(Object.keys(handover()!)).toEqual(["a", "b", "pack"]); expect(handover()).toBeUndefined();
  gather([{ k: "piece", s: 1, e: 2 }], 1); expect(take()).toEqual([{ k: "piece", s: 1, e: 2, by: 1 }]);
});
