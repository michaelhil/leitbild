// What a picture sees of the keys (keys.ts), and what the car is told by it.
import { expect, test } from "bun:test"; import { Hands } from "@leitbild/street"; import { Keys } from "../../packages/bar/keys.ts";
const KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyT", "KeyV", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft"];
const seen = { allowsKmh: 50, kmh: 0, set: 10, side: undefined };

test("a tap shorter than a picture shows in exactly one, whatever the key", () => {
  for (const k of KEYS) { const keys = new Keys(); keys.picture(); keys.add(k); keys.delete(k); expect([...keys.picture()]).toEqual([k]); expect([...keys.picture()]).toEqual([]); expect([...keys.picture()]).toEqual([]); }
});
test("two taps within a picture are two, and a key let go and pressed again within one is a new press", () => {
  const keys = new Keys(), on = () => keys.picture().has("ArrowUp"); for (let k = 0; k < 2; k++) { keys.add("ArrowUp"); keys.delete("ArrowUp"); }
  expect([on(), on(), on(), on(), on()]).toEqual([true, false, true, false, false]);
  keys.add("ArrowUp"); expect(on()).toBe(true); keys.delete("ArrowUp"); keys.add("ArrowUp"); expect([on(), on(), on()]).toEqual([false, true, true]);
});
test("a held key stays down however often the keyboard repeats it, and is up in the picture after it is let go", () => {
  const keys = new Keys(), on = () => keys.picture().has("KeyW"); for (let k = 0; k < 5; k++) { keys.add("KeyW"); expect(on()).toBe(true); } keys.delete("KeyW"); expect(on()).toBe(false); expect(on()).toBe(false);
  keys.delete("KeyW"); expect(on()).toBe(false);   // let go when it was never down: pressed in another window
});
test("keys do not wait for one another, and leaving the window lets all of them go", () => {
  const keys = new Keys(); keys.add("KeyW"); keys.picture(); keys.add("KeyV"); keys.delete("KeyV"); expect(new Set(keys.picture())).toEqual(new Set(["KeyW", "KeyV"])); expect([...keys.picture()]).toEqual(["KeyW"]);
  keys.add("KeyT"); keys.clear(); expect([...keys.picture()]).toEqual([]);
});
test("the car is told once by each quick tap: the arrows, Space and T", () => {
  for (const [k, words] of [["ArrowUp", ["speed"]], ["ArrowDown", ["speed"]], ["ArrowLeft", ["turn"]], ["ArrowRight", ["turn"]], ["Space", ["speed", "stop"]], ["KeyT", ["turn-round"]]] as const) {
    const keys = new Keys(), hands = new Hands(), said: string[] = []; keys.add(k); keys.delete(k);
    for (let n = 0; n < 6; n++) said.push(...hands.step(1 / 60, keys.picture(), seen).words.map((w) => w.word)); expect(said).toEqual([...words]);
  }
});
