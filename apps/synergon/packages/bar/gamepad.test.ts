// The reader of game controllers (gamepad.ts): its curves, its signs, which controller it reads and when it reads none.
import { expect, test } from "bun:test";
import { PadReader, padSign, stick, trigger } from "./gamepad.ts";

const pad = (axes = [0, 0, 0, 0], down: Record<number, number> = {}, more = {}) => ({ id: "", connected: true, mapping: "standard", index: 0, axes, buttons: Array.from({ length: 17 }, (_, n) => ({ pressed: (down[n] ?? 0) > .11, value: down[n] ?? 0 })), ...more }) as unknown as Gamepad;
test("straight is straight", () => { const push = (m: number, d: number) => stick(m * Math.sin(d * Math.PI / 180), m * Math.cos(d * Math.PI / 180)); expect(push(1, 10)[0]).toBe(0); expect(push(.5, 14)[0]).toBe(0); expect(push(1, 80)[1]).toBe(0); expect(push(1, 45)[0]).toBeCloseTo(.61, 2); expect(push(1.3, 0)).toEqual([0, 1]); expect(push(.24, 0)).toEqual([0, 0]); for (const x of [NaN, Infinity, undefined as any]) expect(stick(x, 0)).toEqual([0, 0]); expect(trigger(1)).toBe(1); expect(trigger(NaN)).toBe(0); });
test("signs", () => expect(["button0", "button7", "axis3", "-axis3", "KeyW", "station:joy_L.x"].map(padSign)).toEqual(["A", "RT", "R", "R", undefined, undefined]));
test("nothing there, one in no order, the window not in front, one that can be used", () => {
  let list: (Gamepad | null)[] = [], here = true; const r = new PadReader(() => list, () => here), state = () => r.read().state;
  expect(state()).toBe("none"); list = [null, pad([1, 1, 1, 1], { 0: 1 }, { mapping: "" })]; { const p = r.read(); expect([p.state, p.pressed, p.at("axis0"), p.at("button0")]).toEqual(["strange", [], 0, 0]); }
  list = [pad([1, 0, 0, 0])]; expect(state()).toBe("ready"); expect(r.read().at("axis0")).toBe(1); expect(r.read().at("-axis0")).toBe(0); for (const other of ["KeyA", "Digit1", "station:pedal_0", "axis", "axis9"]) expect(r.read().at(other)).toBe(0); here = false; expect(state()).toBe("away"); expect(r.read().at("axis0")).toBe(0);
});
test("what is down when it is first read, or when the window comes back, is no press", () => {
  let here = true, list = [pad(undefined, { 2: 1 })]; const r = new PadReader(() => list, () => here); expect(r.read().pressed).toEqual([]); list = [pad()]; r.read(); list = [pad(undefined, { 2: 1 })]; expect(r.read().pressed).toEqual(["button2"]); expect(r.read().pressed).toEqual([]);
  here = false; r.read(); here = true; expect(r.read().pressed).toEqual([]);
});
test("one is read, the one pressed last, and they do not add up; when it goes one reading says so, then the other is there", () => {
  let list: (Gamepad | null)[] = [pad([.9, 0, 0, 0]), pad([0, 0, 0, 0], {}, { index: 1 })]; const r = new PadReader(() => list, () => true); expect(r.read().at("axis0")).toBeGreaterThan(.5); list = [list[0]!, pad([-1, 0, 0, 0], { 0: 1 }, { index: 1 })]; { const p = r.read(); expect([p.at("axis0"), p.at("-axis0"), p.pressed]).toEqual([0, 1, ["button0"]]); }
  list = [list[0]!, null]; expect(r.read().state).toBe("none"); expect(r.read().state).toBe("ready");
});
test("one in no standard order is used only once a button of it goes down: not by what stands on when it comes", () => {
  const other = (down: Record<number, number>) => [pad(undefined, down, { mapping: "", id: "Panel (Vendor: 1234 Product: abcd)" })]; let list: (Gamepad | null)[] = other({ 5: 1 }); const r = new PadReader(() => list, () => true), now = () => { const p = r.read(); return [p.state, p.used, p.pressed]; };
  expect(now()).toEqual(["strange", false, []]); expect(now()).toEqual(["strange", false, []]); list = other({ 5: 1, 2: 1 }); expect(now()).toEqual(["strange", true, ["1234:abcd button 3"]]); expect(now()).toEqual(["strange", true, []]); list = []; r.read(); list = other({}); expect(now()).toEqual(["strange", false, []]);
});
test("a page that may not ask for controllers has none", () => { const was = navigator.getGamepads; Object.defineProperty(navigator, "getGamepads", { value: () => { throw new Error("not here"); }, configurable: true, writable: true }); expect(new PadReader(undefined, () => true).read().state).toBe("none"); Object.defineProperty(navigator, "getGamepads", { value: was, configurable: true, writable: true }); });
