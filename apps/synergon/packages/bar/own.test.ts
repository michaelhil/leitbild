// One's own keys on a bar's table (own.ts), and what the hands then do with it (input.ts): a machine made up here, with two ways to drive it and with one.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { type Keys, reachOf, withControl } from "@leitbild/view";
import type { Control, Setting } from "../../shared/simulation.ts";
import { PadReader } from "./gamepad.ts";
import { DriveInput } from "./input.ts";
import { kept, type Kept, shownOf } from "./own.ts";

const page = { window: globalThis.window, document: globalThis.document }; afterAll(() => { Object.assign(globalThis, page); });
const lift: Control = { signal: "lift", label: "Lift", ends: ["Lower", "Raise"], from: -1, by: [["KeyK", "axis3"], ["KeyI", "-axis3"]], simple: true }, steer: Control = { signal: "steer", label: "Steer", ends: ["Right", "Left"], from: -1, by: [["KeyD", "axis0"], ["KeyA", "-axis0"]] };
const ahead: Control = { signal: "ahead", label: "Ahead", ends: ["Back", "Forward"], from: -1, by: [["ArrowDown"], ["ArrowUp"]] };
const settings: Setting[] = [{ id: "park", label: "Park", options: [{ id: "on", label: "On", by: ["KeyP", "button2"] }, { id: "off", label: "Off", by: ["KeyP", "button2"] }] }, { id: "pose", label: "Pose", options: [{ id: "dig", label: "Dig", by: ["Digit1"] }, { id: "carry", label: "Carry", by: ["Digit2"] }] }, { id: "lights", label: "Lights", options: [{ id: "on", label: "On" }, { id: "off", label: "Off" }] }] as never;
const two = { controls: [lift, steer, ahead], settings }, one = { controls: [lift, { ...steer, simple: true as const }], settings };
/** Gives a control of the house to one thing, as the panel does. */
const gives = (own: readonly Keys[], table: typeof two, control: string, id: string, end: 0 | 1 = 1, way: "real" | "simple" = "real") => { const { hand } = kept(table, ["digger"], own)[way]!; return withControl(own, hand, { work: hand.works.find((w) => w.id === id)!, end }, control); };
const by = (k: Kept, signal: string) => k.controls.find((c) => c.signal === signal)!.by, pos = (k: Kept, s: string, o: string) => k.settings.find((x) => x.id === s)!.options.find((x) => x.id === o)!;

test("without a key of one's own the table is the same one", () => { const k = kept(two, ["digger"], []); expect([k.controls === two.controls, k.settings === two.settings, k.explicit, shownOf(k).controls === two.controls]).toEqual([true, true, false, true]); });
test("what the panel is told finds every lever and every position by its key", () => {
  const { real: { hand, ours } } = kept(two, ["digger"], []), does = (c: string) => { const r = reachOf(c, hand, [ours]); return r && `${r.work.says[r.end]}`; };
  expect(["key i", "key k", "right stick up", "key p", "key 1", "key 2", "arrow up", "key c"].map(does)).toEqual(["Lift: raise", "Lift: lower", "Lift: raise", "Park", "Pose: Dig", "Pose: Carry", "Ahead: forward", undefined]);
});
test("a key is moved and not doubled, on its device alone, and what had it loses it", () => {
  const k = kept(one, ["digger"], gives([], one, "key u", "hold lift")); expect(by(k, "lift")).toEqual([["KeyK", "axis3"], ["KeyU", "-axis3"]]);
  const l = kept(one, ["digger"], gives([], one, "key p", "hold lift")); expect([by(l, "lift")[1], pos(l, "park", "on").by]).toEqual([["KeyP", "-axis3"], ["button2"]]);
  const m = kept(one, ["digger"], gives([], one, "button a", "hold lift")); expect(by(m, "lift")[1]).toEqual(["button0", "KeyI"]);
  // for another kind of machine nothing has changed
  expect(kept(one, ["ferry"], gives([], one, "key u", "hold lift")).controls).toBe(one.controls);
});
test("a switch without a key gets one, for both of its positions, and is then on the bar; a button that no list names has its number", () => {
  const k = kept(one, ["digger"], gives(gives([], one, "key l", "set lights"), one, "1234:abcd button 7", "set park")); expect([pos(k, "lights", "on").by, pos(k, "lights", "off").by, pos(k, "park", "on").by]).toEqual([["KeyL"], ["KeyL"], ["1234:abcd button 7", "KeyP", "button2"]]);
  const { settings: s } = shownOf(k); expect(s[2]!.options[0]!.by).toEqual(["Digit~L"]);
});
test("where there are two ways each has keys of its own", () => {
  const real = kept(two, ["digger"], gives([], two, "key w", "hold lift")); expect([real.explicit, by(real, "lift")[1], real.controls[2]!.easy]).toEqual([true, ["KeyW", "-axis3"], [["KeyS", "ArrowDown", "axis1"], ["KeyW", "ArrowUp", "-axis1"]]]);
  const easy = kept(two, ["digger"], gives([], two, "key t", "hold ahead", 1, "simple")); expect([by(easy, "ahead")[1], easy.controls[2]!.easy![1]]).toEqual([["ArrowUp"], ["KeyT", "-axis1"]]);
  const shown = shownOf(easy); expect(shown.simple.find((c) => c.signal === "ahead")!.by[1]).toEqual(["Arrow~T", "-axis1"]); expect(shown.simple.map((c) => c.signal)).toEqual(["lift", "ahead"]);
});

// what the hands do with it
let said: string[] = [], list: any[] = [], i: DriveInput; beforeEach(() => { Object.assign(globalThis, { window: new EventTarget(), document: new EventTarget() }); said = []; list = []; });
const make = (k: Kept) => { i = new DriveInput(k.controls, k.settings, { choose: (s, o) => said.push(`${s}:${o.join("/")}`), play: () => {}, view: () => {}, look: () => {} }, new PadReader(() => list, () => true), undefined, k); i.step(.01, true); };
const key = (code: string, down = true) => window.dispatchEvent(Object.assign(new Event(down ? "keydown" : "keyup"), { code })), go = (s = .5) => ({ ...i.step(s, true) }), press = (code: string) => { key(code); const v = go(); key(code, false); go(); return v; };
test("the new key moves the lever and the old one does nothing, closed and opened", () => {
  make(kept(two, ["digger"], gives(gives([], two, "key u", "hold lift"), two, "key u", "hold lift", 1, "simple")));
  for (const simple of [false, true]) { i.simple = simple; expect([press("KeyU").lift, press("KeyI").lift, press("KeyK").lift]).toEqual([1, 0, -1]); }
});
test("W is what it was given to, and the arrow goes on driving", () => {
  make(kept(two, ["digger"], gives([], two, "key w", "set park", 1, "simple"))); i.simple = true; expect(press("KeyW").ahead).toBe(0); expect(said).toEqual(["park:on/off"]); expect(press("KeyS").ahead).toBe(-1);
  // in the real way nothing has changed: W is for nothing there, P is the brake's
  said = []; i.simple = false; press("KeyW"); press("KeyP"); expect(said).toEqual(["park:on/off"]);
});
test("a button of a panel that no list names works what it was given to, once it was seen let go", () => {
  make(kept(one, ["digger"], gives(gives([], one, "1234:abcd button 7", "set park"), one, "1234:abcd button 3", "hold lift")));
  const panel = (...down: number[]) => [{ connected: true, mapping: "", index: 0, id: "Panel (Vendor: 1234 Product: abcd)", axes: [], buttons: Array.from({ length: 9 }, (_, n) => ({ pressed: down.includes(n + 1), value: +down.includes(n + 1) })) }];
  list = panel(3); expect(go().lift).toBe(0); list = panel(); go(); list = panel(3); expect(go().lift).toBe(1); list = panel(); go(); list = panel(7); go(); go(); expect(said).toEqual(["park:on/off"]);
});
