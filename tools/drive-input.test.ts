// What hands ask of a machine (viewer/src/drive-input.ts): keys, a game controller and a hand on a drawn lever, against a table made up here.
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Control, Setting } from "../shared/simulation.ts";
import { DriveInput, reads } from "../viewer/src/drive-input.ts";

const controls: Control[] = [
  { signal: "turn", label: "Turn", ends: ["Right", "Left"], from: -1, by: [["KeyD", "axis0"], ["KeyA", "-axis0"]] },
  { signal: "go", label: "Go", ends: ["Up", "Down"], from: 0, by: [[], ["KeyW", "button7"]] },
];
const settings: Setting[] = [
  { id: "way", label: "Way", options: [{ id: "on", label: "Forward", by: ["KeyE", "button5"] }, { id: "back", label: "Back", by: ["KeyQ", "button4"] }, { id: "none", label: "None" }] },
  { id: "park", label: "Parked", options: [{ id: "on", label: "On", by: ["KeyP"] }, { id: "off", label: "Off", by: ["KeyP"] }] },
];
let pads: unknown[] = [], said: string[] = [], input: DriveInput; const real = { window: globalThis.window, document: globalThis.document, pads: navigator.getGamepads };
const pad = (axes: number[], down: Record<number, number> = {}) => ({ connected: true, mapping: "standard", axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (down[i] ?? 0) > .1, value: down[i] ?? 0 })) }) as unknown as Gamepad;
const key = (code: string, down: boolean, shiftKey = false) => window.dispatchEvent(Object.assign(new Event(down ? "keydown" : "keyup"), { code, shiftKey })), steps = (seconds: number) => { let v: Readonly<Record<string, number>> = {}; for (let t = 0; t < seconds - 1e-9; t += .01) v = input.step(.01); return { ...v }; };
beforeEach(() => {
  Object.assign(globalThis, { window: new EventTarget(), document: new EventTarget() }); Object.defineProperty(navigator, "getGamepads", { value: () => pads, configurable: true, writable: true }); pads = []; said = [];
  input = new DriveInput(controls, settings, { choose: (s, o) => said.push(`${s} ${o.join("/")}`), play: (on) => said.push(`play ${on}`), view: () => said.push("view"), look: (a, u) => { if (a || u) said.push(`look ${a} ${u}`); } });
});
afterEach(() => { input.dispose(); Object.assign(globalThis, { window: real.window, document: real.document }); Object.defineProperty(navigator, "getGamepads", { value: real.pads, configurable: true, writable: true }); });

test("a key goes to its end in about a third of a second and back quicker; with Shift, half way", () => {
  key("KeyW", true); const part = steps(.1).go!; expect(part).toBeGreaterThan(.2); expect(part).toBeLessThan(.4); expect(steps(.4).go).toBe(1); key("KeyW", false); expect(steps(.2).go).toBe(0);
  key("KeyD", true, true); expect(steps(.5).turn).toBe(-.5); key("KeyD", false); key("KeyA", true); expect(steps(.8).turn).toBe(1); expect(input.device).toBe("Keyboard");
});
test("a key that stands at one position asks for that, one that stands at two for the next", () => { key("KeyQ", true); key("KeyP", true); expect(said).toEqual(["way back", "park on/off"]); });
test("a controller: a small lean is nothing, the end of the way is the end", () => { expect(reads(pad([.1, .05, 0, 0]), "axis0")).toBe(0); expect(reads(pad([1, 0, 0, 0]), "axis0")).toBeCloseTo(1, 5); expect(reads(pad([-1, 0, 0, 0]), "axis0")).toBe(0); expect(reads(pad([-1, 0, 0, 0]), "-axis0")).toBeCloseTo(1, 5); expect(reads(pad([0, 0, 0, 0], { 7: 1 }), "button7")).toBe(1); });
test("a controller takes over with its first button, which does nothing else, and what is not at rest then waits until it was", () => {
  pads = [pad([0, 0, 0, 0], { 7: 1 })]; expect(steps(.1).go).toBe(0); expect(input.device).toBe("Game controller"); expect(input.held).toEqual(["Go"]); expect(said).toEqual([]);
  pads = [pad([0, 0, 0, 0])]; steps(.05); pads = [pad([-1, 0, 0, 0], { 7: 1, 5: 1 })]; expect(steps(.1)).toEqual({ turn: 1, go: 1 }); expect(input.held).toEqual([]); expect(said).toEqual(["way on"]);
});
test("one device drives: another gets nothing until all is at rest", () => {
  key("KeyW", true); steps(.5); input.pull("turn", 1, "Mouse"); expect(steps(.1).turn).toBe(0); pads = [pad([0, 0, 0, 0], { 0: 1 })]; steps(.05); expect(input.device).toBe("Keyboard");
  key("KeyW", false); steps(.3); input.pull("turn", .6, "Mouse"); expect(steps(.05).turn).toBe(.6); expect(input.device).toBe("Mouse"); input.pull("turn", undefined, "Mouse"); expect(steps(.05).turn).toBe(0);
});
test("a window that is left: the run waits and every lever is at rest, whatever is still held", () => { key("KeyW", true); steps(.5); window.dispatchEvent(new Event("blur")); expect(said).toEqual(["play false"]); expect(steps(.1).go).toBe(0); expect(input.device).toBeUndefined(); });
test("a page that forbids controllers can still be driven by keys", () => { Object.defineProperty(navigator, "getGamepads", { value: () => { throw new Error("not here"); }, configurable: true, writable: true }); key("KeyW", true); expect(steps(.5).go).toBe(1); });
