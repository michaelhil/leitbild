// What a picture sees of the keys (keys.ts), and what the car is told by it.
import { expect, test } from "bun:test"; import { Hands } from "@leitbild/street"; import { Keys } from "../../packages/bar/keys.ts"; import { SIMULATIONS } from "../../simulations/index.ts"; import type { Control } from "../../shared/simulation.ts"; import { Drive } from "./drive.ts"; import { Pilot } from "./pilot.ts"; import { Fly, Walk } from "./visit.ts"; import { seatTable } from "./works.ts";
const KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyT", "KeyV", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft"];
const drives = { drives: true, side: undefined };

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
test("the car is told once by each quick tap: F, Q, E, Space and T; the arrows tell it nothing", () => {
  for (const [k, words] of [["KeyF", ["speed"]], ["KeyQ", ["turn"]], ["KeyE", ["turn"]], ["Space", ["speed", "stop"]], ["KeyT", ["turn-round"]], ["ArrowUp", []], ["ArrowLeft", []]] as const) {
    const keys = new Keys(), hands = new Hands(), said: string[] = []; keys.add(k); keys.delete(k);
    for (let n = 0; n < 6; n++) said.push(...hands.step(keys.picture(), drives).words.map((w) => w.word)); expect(said).toEqual([...words]);
  }
});
test("in every seat W A S D go and turn, the arrows only look, and no key does two things", async () => {
  const keys = (table: readonly Control[]) => { const by: Record<string, string[]> = {}; for (const c of table) for (const k of new Set(c.by.flat())) (by[k] ??= []).push(c.signal); return by; };
  const seats: [string, readonly Control[], string, string][] = [["drive", new Drive().controls, "go", "steer"], ["pilot", new Pilot(undefined as never, undefined as never).controls, "ahead", "round"], ["walk", new Walk().controls, "on", "side"], ["fly", new Fly().controls, "on", "side"]];
  for (const id of ["wheel-loader", "tipper-truck"]) seats.push([id, seatTable(await SIMULATIONS[id]!.load().then(({ simulation: { controls = [], settings } }) => ({ controls, settings }))).controls, "go", "turn"]);
  for (const [seat, table, go, aside] of seats) { const by = keys(table); expect([seat, ...["KeyW", "KeyS", "KeyA", "KeyD", "ArrowLeft", "ArrowUp"].map((k) => by[k])]).toEqual([seat, [go], [go], [aside], [aside], ["camera-round"], ["camera-up"]]); expect([seat, Object.entries(by).filter(([, s]) => s.length > 1)]).toEqual([seat, []]); }
});
