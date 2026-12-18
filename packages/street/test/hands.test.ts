// The hands: arrows pressed tell the vehicle, W A S D held are the person's own; a mistake shows its help and is counted.
import { expect, test } from "bun:test";
import { CAR, Hands, type Seen } from "../src/index.ts";

const seen = (more: Partial<Seen> = {}): Seen => ({ allowsKmh: 50, kmh: 0, set: undefined, side: undefined, ...more });
/** Keys held for so many pictures of 1/60 s. */
const hold = (H: Hands, keys: string[], frames: number, s: Seen = seen()) => { const outs = []; for (let i = 0; i < frames; i++) outs.push(H.step(1 / 60, new Set(keys), s)); return outs; };
const said = (outs: ReturnType<Hands["step"]>[]) => outs.flatMap((o) => o.words.map((w) => `${w.word}${w.with && Object.keys(w.with).length ? " " + Object.values(w.with).join(" ") : ""}`));

test("up: from nothing to what the road allows, never past it; down counts from what the road allows, at last no set speed", () => {
  const H = new Hands(); expect(said(hold(H, ["ArrowUp"], 1))).toEqual(["speed road"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowUp"], 1, seen({ set: "road" })))).toEqual(["speed road"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowDown"], 1, seen({ set: "road" })))).toEqual(["speed 45"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowDown"], 1, seen({ set: 60, allowsKmh: 30 })))).toEqual(["speed 25"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowUp"], 1, seen({ set: 45 })))).toEqual(["speed road"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowDown"], 1, seen({ set: 5 })))).toEqual(["speed"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowDown"], 1, seen()))).toEqual([]);
});

test("held up steps on every 0.4 s after 0.6 s, and on letting go says it drives on by itself", () => {
  const H = new Hands(), outs = hold(H, ["ArrowUp"], 90, seen({ set: 20 })); expect(said(outs).length).toBe(4);
  const after = H.step(1 / 60, new Set(), seen({ set: 30 })); expect(after.hint?.id).toBe("drives-on");
});

test("left: the same side again does nothing, the other side takes it back, pressed once more it chooses that side", () => {
  const H = new Hands(); expect(said(hold(H, ["ArrowLeft"], 1))).toEqual(["turn left"]); hold(H, [], 1, seen({ side: 1 }));
  expect(said(hold(H, ["ArrowLeft"], 1, seen({ side: 1 })))).toEqual([]); hold(H, [], 1, seen({ side: 1 }));
  expect(said(hold(H, ["ArrowRight"], 1, seen({ side: 1 })))).toEqual(["turn"]); hold(H, [], 1);
  expect(said(hold(H, ["ArrowRight"], 1))).toEqual(["turn right"]);
});

test("W A S D held are levers; let go, the levers are let go; braking ends the set speed; Space stops and never starts", () => {
  const H = new Hands(), w = hold(H, ["KeyW", "KeyA"], 3); expect(w.at(-1)!.levers).toEqual({ steer: 1, go: 1 });
  expect(H.step(1 / 60, new Set(), seen()).levers).toBeNull(); expect(H.step(1 / 60, new Set(), seen()).levers).toBeUndefined();
  expect(said(hold(H, ["KeyS"], 1, seen({ set: "road" })))).toEqual(["speed"]); hold(H, [], 1);
  expect(said(hold(H, ["Space"], 1, seen({ set: 40 })))).toEqual(["speed", "stop"]); hold(H, [], 1);
  expect(said(hold(H, ["KeyT"], 1))).toEqual(["turn-round"]);
});

test("the mistakes: an arrow held to steer, A tapped to turn, W tapped to drive; each shows its help once and is counted", () => {
  const H = new Hands(), held = hold(H, ["ArrowLeft"], 60); expect(held.filter((o) => o.hint).map((o) => o.hint!.id)).toEqual(["steer-with-hands"]); hold(H, [], 1);
  hold(H, ["KeyA"], 5); expect(H.step(1 / 60, new Set(), seen()).hint?.id).toBe("turn-with-arrows");
  hold(H, ["KeyW"], 5); expect(H.step(1 / 60, new Set(), seen()).hint?.id).toBe("hold-to-go");
  expect(H.mistakes).toEqual({ "steer-with-hands": 1, "turn-with-arrows": 1, "hold-to-go": 1, "drives-on": 0 });
});

test("the switched way (one sitting only): telling, every key is pressed; own hands, every key is held; a key held at the switch waits to be let go", () => {
  const H = new Hands({ ...CAR, scheme: "switch" }); expect(H.mode).toBe("telling"); expect(said(hold(H, ["KeyW"], 1))).toEqual(["speed road"]); hold(H, [], 1);
  hold(H, ["ArrowUp", "KeyQ"], 1); expect(H.mode).toBe("own hands"); expect(hold(H, ["ArrowUp"], 5).some((o) => o.levers)).toBe(false); hold(H, [], 1);
  expect(hold(H, ["ArrowUp"], 2).at(-1)!.levers).toEqual({ steer: 0, go: 1 });
});
