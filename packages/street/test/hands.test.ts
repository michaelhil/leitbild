// The hands: W A S D held are the person's own, F lets the vehicle drive by itself, and only then Q and E choose the next road.
import { expect, test } from "bun:test";
import { Hands, type Seen } from "../src/index.ts";

const alone: Seen = { drives: true, side: undefined }, mine: Seen = { drives: false, side: undefined };
/** Keys held for so many pictures. */
const hold = (H: Hands, keys: string[], frames = 1, s = mine) => { const outs = []; for (let i = 0; i < frames; i++) outs.push(H.step(new Set(keys), s)); return outs; };
const said = (outs: ReturnType<Hands["step"]>[]) => outs.flatMap((o) => o.words.map((w) => `${w.word}${w.with && Object.keys(w.with).length ? " " + Object.values(w.with).join(" ") : ""}`));

test("F lets it drive by itself, held or not only once, and F again ends that with the road it had chosen", () => {
  const H = new Hands(); expect(said(hold(H, ["KeyF"], 30))).toEqual(["speed road"]); hold(H, [], 1, alone);
  expect(said(hold(H, ["KeyF"], 1, alone))).toEqual(["speed"]); hold(H, []);
  expect(said(hold(H, ["KeyF"], 1, { drives: true, side: 1 }))).toEqual(["speed", "turn"]);
});

test("Q and E do nothing for whoever drives; while it drives itself the same side again does nothing, the other side takes it back", () => {
  const H = new Hands(); expect(said(hold(H, ["KeyQ"]))).toEqual([]); hold(H, []);
  expect(said(hold(H, ["KeyQ"], 5, alone))).toEqual(["turn left"]); hold(H, [], 1, alone);
  expect(said(hold(H, ["KeyQ"], 1, { drives: true, side: 1 }))).toEqual([]); hold(H, [], 1, alone);
  expect(said(hold(H, ["KeyE"], 1, { drives: true, side: 1 }))).toEqual(["turn"]); hold(H, [], 1, alone);
  expect(said(hold(H, ["KeyE"], 1, alone))).toEqual(["turn right"]);
});

test("each of W A S D held is a lever and ends the driving by itself; let go, the levers are let go once", () => {
  for (const [key, levers] of [["KeyW", { steer: 0, go: 1 }], ["KeyS", { steer: 0, go: -1 }], ["KeyA", { steer: 1, go: 0 }], ["KeyD", { steer: -1, go: 0 }]] as const) {
    const H = new Hands(), [first] = hold(H, [key], 1, alone); expect(first!.levers).toEqual(levers); expect(said([first!])).toEqual(["speed"]);
    expect(H.step(new Set(), mine).levers).toBeNull(); expect(H.step(new Set(), mine).levers).toBeUndefined();
  }
});

test("Space stops, whoever drives and whatever else is held, and never starts; T turns round", () => {
  const H = new Hands(); expect(said(hold(H, ["Space"], 5))).toEqual(["stop"]); hold(H, []); expect(said(hold(H, ["Space"], 1, alone))).toEqual(["speed", "stop"]); hold(H, []);
  hold(H, ["KeyW", "KeyA"]); expect(hold(H, ["KeyW", "KeyA", "Space"]).at(-1)).toEqual({ words: [{ word: "stop" }], levers: { steer: 1, go: 0 } }); hold(H, []);
  expect(said(hold(H, ["KeyT"]))).toEqual(["turn-round"]);
});
