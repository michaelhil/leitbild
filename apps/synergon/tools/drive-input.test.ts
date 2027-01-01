// What hands ask of a machine (packages/bar/input.ts): keys, a game controller and a hand on a drawn lever, against a table made up here.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { readJobs } from "../generator/jobs.ts";
import type { Setting } from "../shared/simulation.ts";
import { SIMULATIONS } from "../simulations/index.ts";
import { DriveInput, EASY, easyPad, FIXED, simply, twoWays } from "../packages/bar/input.ts";
import { padSign, PadReader } from "../packages/bar/gamepad.ts";
import { isGlyph } from "../packages/bar/icons.ts";

const page = { window: globalThis.window, document: globalThis.document }; afterAll(() => { Object.assign(globalThis, page); });
const controls: any = [{ signal: "steer", label: "Steer", ends: ["Right", "Left"], from: -1, by: [["KeyD", "axis0"], ["KeyA", "-axis0"]] }, { signal: "lift", label: "Lift", ends: ["Lower", "Raise"], from: -1, by: [["KeyI", "-axis3"], ["KeyK", "axis3"]] }, { signal: "go", label: "Go", ends: ["Up", "Down"], from: 0, by: [[], ["KeyW", "button7"]] }, { signal: "brake", label: "Brake", ends: ["Up", "Down"], from: 0, by: [[], ["Space", "button6"]] }];
controls.push({ signal: "ahead", label: "Ahead", ends: ["Back", "Forward"], from: -1, by: [["ArrowDown"], ["ArrowUp"]] }); const settings: any = [{ id: "carry", label: "Carry", options: [{ id: "on", label: "On", by: ["Digit2"] }, { id: "off", label: "Off" }] }, { id: "way", label: "Way", options: [{ id: "on", label: "F", by: ["KeyF", "button5"] }, { id: "back", label: "R", by: ["KeyR", "button4"] }] }, { id: "gear", label: "First gear", options: [{ id: "on", label: "On", by: ["KeyG", "button0"] }, { id: "off", label: "Off" }] }, { id: "park", label: "Parked", options: [{ id: "on", label: "On", by: ["KeyP", "button2"] }, { id: "off", label: "Off", by: ["KeyP", "button2"] }] }, { id: "engine", label: "Engine", options: [{ id: "on", label: "Runs", by: ["Escape"] }, { id: "off", label: "Stop", by: ["Escape"] }] }];
let list: any[] = [], here = true, said: string[] = [], looks: string[] = [], on = true, i: DriveInput;
const pad = (axes = [0, 0, 0, 0], down: Record<number, number> = {}, more = {}) => ({ connected: true, mapping: "standard", index: 0, axes, buttons: Array.from({ length: 17 }, (_, n) => ({ pressed: (down[n] ?? 0) > .11, value: down[n] ?? 0 })), ...more }) as any;
const key = (code: string, down = true, shiftKey = false) => window.dispatchEvent(Object.assign(new Event(down ? "keydown" : "keyup"), { code, shiftKey })), go = (s = .1) => { let v: any; for (let t = 0; t < s - 1e-9; t += .01) v = i.step(.01, on); return { ...v }; }, set = (...p: any[]) => { list = p; return go(.05); };
const make = (table: any) => new DriveInput(table, settings, { choose: (a, o) => said.push(`${a}:${o.join("/")}`), play: (x) => { on = x ?? !on; said.push(`play ${on}`); }, view: () => said.push("view"), look: (a, u) => looks.push(`${a},${u}`) }, new PadReader(() => list, () => here));
/** A lever that the simple way has too, on its own keys. */
const OWN = { signal: "tilt", label: "Tilt", ends: ["Dump", "Roll back"], from: -1, by: [["KeyL", "axis2"], ["KeyJ", "-axis2"]], simple: true };
beforeEach(() => { Object.assign(globalThis, { window: new EventTarget(), document: new EventTarget() }); list = []; here = true; on = true; said = []; looks = []; i = make(controls); go(); });
test("a stick or a trigger drives without a button first", () => { set(pad()); expect(i.device).toBe("Game controller"); expect(set(pad([1, 0, 0, 0])).steer).toBe(-1); });
test("the pull that wakes it has to be let go, and it says so", () => { expect(set(pad(undefined, { 7: 1 })).go).toBe(0); expect(i.held).toEqual(["Go"]); set(pad()); expect(set(pad(undefined, { 7: 1 })).go).toBe(1); expect(i.held).toEqual([]); });
test("Space brakes while the trigger is down, and the trigger counts again only after it was let go", () => { set(pad()); expect(set(pad(undefined, { 7: 1 })).go).toBe(1); key("Space"); const v = go(.5); expect([v.go, v.brake, i.device]).toEqual([0, 1, "Keyboard"]); key("Space", false); expect(go(.3).go).toBe(0); set(pad()); expect(set(pad(undefined, { 7: 1 })).go).toBe(1); });
test("a key under way gives way to the stick", () => { key("KeyW"); go(.5); set(pad()); expect(set(pad([0, 0, 0, 1]))).toEqual({ steer: 0, lift: 1, go: 0, brake: 0, ahead: 0 }); });
test("a stick that rests at .3 locks nobody out, and takes nothing", () => { set(pad([.3, 0, 0, 0])); key("KeyW"); expect(go(.5)).toEqual({ steer: 0, lift: 0, go: 1, brake: 0, ahead: 0 }); expect(i.held).toEqual([]); });
test("a switch from any device takes no lever away, and the signs stay", () => { set(pad()); set(pad(undefined, { 7: 1 })); key("KeyP"); key("Escape"); expect(go().go).toBe(1); expect(said).toEqual(["park:on/off", "engine:on/off"]); expect(i.device).toBe("Game controller"); key("KeyP", false); set(pad()); key("KeyP"); expect(i.device).toBe("Keyboard"); });
test("while it waits a controller looks round and turns the view without starting it, and a stick that trembles on the table does not start it either", () => { on = false; set(pad()); set(pad([.4, 0, 0, 0], { 14: 1, 8: 1 })); expect([said, looks, on]).toEqual([["view"], ["1,0"], false]); });
test("a stick, a trigger or a button of the machine starts a run that waits, and acts at once; A only starts it; what was held when it began to wait has to be let go first", () => {
  on = false; set(pad()); expect(set(pad([0, 0, 0, 1])).lift).toBe(1); expect(said).toEqual(["play true"]); on = false; said = []; expect(set(pad([0, 0, 0, 1])).lift).toBe(0); expect([said, on]).toEqual([[], false]); set(pad()); expect(set(pad(undefined, { 7: 1 })).go).toBe(1); expect(said).toEqual(["play true"]);
  on = false; said = []; set(pad()); set(pad(undefined, { 5: 1 })); expect(said).toEqual(["play true", "way:on"]); on = false; said = []; set(pad()); set(pad(undefined, { 0: 1 })); expect(said).toEqual(["play true"]);
});
test("where W A S D have levers of their own the arrows are others, both in the simple way; Shift is a lever where the table names it; a tap between two pictures is seen, of a key and of a drawn button", () => {
  const table: any = [{ signal: "go", label: "Go", ends: ["Back", "Ahead"], from: -1, by: [["KeyS"], ["KeyW"]], simple: true }, { signal: "speed", label: "Speed", ends: ["Slower", "Faster"], from: -1, by: [["ArrowDown"], ["ArrowUp"]] }, { signal: "run", label: "Run", ends: ["Off", "On"], from: 0, by: [[], ["ShiftLeft"]], simple: true }];
  i = make(table); i.simple = true; go(); expect(i.apart).toBe(true); key("KeyW"); expect(go(.5)).toEqual({ go: 1, speed: 0, run: 0 }); key("ArrowUp"); expect(go(.5)).toEqual({ go: 1, speed: 1, run: 0 }); key("ShiftLeft", true, true); expect(go(.5)).toEqual({ go: 1, speed: 1, run: 1 });
  for (const k of ["KeyW", "ArrowUp", "ShiftLeft"]) key(k, false); go(.5); key("ArrowUp"); key("ArrowUp", false); expect(i.step(.01, on).speed).toBeGreaterThan(0); expect(go(.5).speed).toBe(0); i.pull("run", 1, "Mouse", true); i.pull("run", undefined, "Mouse"); expect(i.step(.01, on).run).toBeGreaterThan(0); expect(go(.5).run).toBe(0); i = make(controls); expect(i.apart).toBe(false);
  // whoever only looks round does so with the arrows: no letter moves a camera
  i = make([{ signal: "camera-round", label: "Look", ends: ["Left", "Right"], from: -1, by: [["ArrowLeft"], ["ArrowRight"]], stick: "Look" }]); i.simple = true; go(); key("KeyD"); expect(go(.5)["camera-round"]).toBe(0); key("ArrowRight"); expect(go(.5)["camera-round"]).toBe(1);
});
test("in a lesson driven the simple way the left stick is the arrows, its triggers go and stop, and its buttons are the digits; nothing else of the controller is left, and Escape is no switch", () => {
  expect([["ArrowUp"], ["ArrowRight"], ["KeyF", "button5"], ["KeyO", "Digit1", "button13"], ["Digit4"], ["Escape"], ["Space", "button6"]].map(easyPad)).toEqual([["ArrowUp", "-axis1", "button7"], ["ArrowRight", "axis0"], ["KeyF"], ["KeyO", "Digit1", "button0"], ["Digit4", "button12"], [], ["Space", "button6"]]);
});
test("a key of the machine starts a run that waits, and acts at once; one held since before, or of nothing, does not", () => { on = false; go(); key("KeyC"); key("KeyX"); key("Escape"); expect([said, on]).toEqual([["view"], false]); said = []; key("KeyW"); expect(said).toEqual(["play true"]); expect(go(.5).go).toBe(1); window.dispatchEvent(new Event("blur")); go(); said = []; window.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyW", repeat: true })); expect([said, on]).toEqual([[], false]); key("KeyW", false); key("Digit2"); expect(said).toEqual(["play true", "carry:on"]); });
test("A is first gear while it goes; Menu and Enter wait and go on", () => { set(pad()); set(pad(undefined, { 0: 1 })); set(pad()); set(pad(undefined, { 9: 1 })); key("Enter"); expect(said).toEqual(["gear:on", "play false", "play true"]); });
test("the one pressed last is read; the idle one may lie on its trigger or go to sleep; the one in hand may not", () => { const two = pad([1, 0, 0, 0], { 7: 1 }, { index: 1 }); set(pad(), two); { const v = set(pad(undefined, { 7: .56 }), two); expect(v.steer).toBe(0); expect(v.go).toBeCloseTo(.5, 9); } set(pad(undefined, { 7: .56 }), null); expect(said).toEqual([]); set(null, two); expect(said).toEqual(["play false"]); expect(go().go).toBe(0); });
test("not in front: nothing; and the window that is left waits", () => { set(pad()); set(pad(undefined, { 7: 1 })); here = false; window.dispatchEvent(new Event("blur")); expect(go().go).toBe(0); expect(said[0]).toBe("play false"); expect(i.pad).toBe("away"); here = true; on = true; go(.02); set(pad(undefined, { 9: 1, 7: 1 })); expect(go().go).toBe(0); });
test("when the controller goes it waits once; who goes on without it can drive, and the signs are no longer the controller's", () => { set(pad()); set(pad(undefined, { 7: 1 })); set(null); expect([said, i.device, i.pad]).toEqual([["play false"], "Game controller", "none"]); on = true; go(); expect([said, i.device]).toEqual([["play false"], undefined]); key("KeyW"); expect(go(.5).go).toBe(1); });
test("a hand on a drawn lever works together with the keys: a key that is down stays, and of the two on one lever the one further from rest counts, a key as fast as a hand, a hand at once", () => {
  key("KeyW"); go(.5); i.pull("steer", .6, "Mouse"); expect(go()).toEqual({ steer: .6, lift: 0, go: 1, brake: 0, ahead: 0 }); expect(i.device).toBe("Mouse");
  key("KeyD"); expect(go(.05).steer).toBeCloseTo(.6 - .05 / .15, 5); expect(go(.5).steer).toBe(-1); expect(i.device).toBe("Keyboard"); key("KeyD", false); expect(go(.01).steer).toBe(.6); i.pull("steer", undefined, "Mouse"); expect(go(.01).steer).toBe(0);
});
test("keys ramp, with Shift half way", () => { key("KeyD", true, true); expect(go(.5).steer).toBe(-.5); key("KeyD", false); expect(go(.2).steer).toBe(0); });
test("in the simple way W A S D are the arrows and the digits are the digits; a key of the real levers or switches does nothing, and Escape only lets it wait", () => {
  i.simple = true; key("KeyW"); key("Digit2"); expect(go(.5)).toEqual({ steer: 0, lift: 0, go: 0, brake: 0, ahead: 1 }); key("KeyW", false); key("KeyS"); expect(go(.5).ahead).toBe(-1); key("KeyS", false);
  for (const k of ["KeyK", "KeyD", "Space", "KeyP", "KeyF", "KeyG"]) key(k); expect(go(.5)).toEqual({ steer: 0, lift: 0, go: 0, brake: 0, ahead: 0 }); key("Escape"); expect([said, on, i.device]).toEqual([["carry:on", "play false"], false, "Keyboard"]);
});
test("in the simple way a lever the table gives it too is on its own keys, as fast as a hand; with W held and two fingers on two levers at once all three go", () => {
  i = make([...controls, OWN]); go(); i.simple = true; key("KeyJ"); expect(go(.1).tilt).toBeCloseTo(.1 / .35, 5); key("KeyK"); const v = go(.5); expect([v.tilt, v.lift]).toEqual([1, 0]); key("KeyJ", false); key("KeyK", false); go(.5);
  key("KeyW"); go(.5); i.pull("tilt", -.5, "Touch"); i.pull("ahead", .3, "Touch"); const w = go(.1); expect([w.ahead, w.tilt, i.device]).toEqual([1, -.5, "Touch"]); key("KeyW", false); expect(go(.01).ahead).toBe(.3);
});
test("opened, every key is what the table says; a key that is down keeps what it was taken for until it is let go", () => {
  i.simple = true; key("KeyW"); go(.5); i.simple = false; expect(go(.5).ahead).toBe(1); key("KeyW", false); expect(go(.3).ahead).toBe(0); key("KeyW"); key("KeyK"); key("KeyP"); const v = go(.5); expect([v.go, v.lift, v.ahead, said]).toEqual([1, 1, 0, ["park:on/off"]]);
  key("KeyW", false); key("KeyK", false); go(.3); key("ArrowUp"); expect(go(.5).ahead).toBe(1);
});
test("while it waits, W in the simple way starts it and drives it as the up arrow; a key of the real levers starts nothing there", () => { on = false; i.simple = true; go(); key("KeyK"); key("KeyP"); expect([said, on]).toEqual([[], false]); key("KeyW"); expect(said).toEqual(["play true"]); expect(go(.5).ahead).toBe(1); });
test("a lesson is driven the simple way if one of its steps shows or waits for a lever on the arrow keys", () => { const step = (show: string[] | undefined, is: object): any => ({ id: "a", do: "", say: "", show, until: { for: 0, is } });
  expect(simply([step(["lift"], {}), step(["ahead", "carry"], { speed: { least: 1 } })], controls)).toBe(true); expect(simply([step(undefined, { ahead: { least: .5 } })], controls)).toBe(true); expect(simply([step(["lift", "carry"], { steer: { least: .5 }, carry: "on" })], controls)).toBe(false);
  // arrows that the house gives a lever only look: such a machine has one way, in its lessons too
  const look: any = [{ signal: "look", label: "Look", ends: ["Down", "Up"], from: -1, lever: "look up", by: [["ArrowDown"], ["ArrowUp"]] }]; expect([twoWays(controls), twoWays(look), simply([step(["look"], {})], look)]).toEqual([true, false, false]); });

// Every machine that is steered, whatever it is: what its table promises is there for each hand.
const steered = (await Promise.all(Object.entries(SIMULATIONS).map(async ([id, s]) => ({ id, sim: (await s.load()).simulation })))).filter((m) => m.sim.controls), names = (s: Setting) => s.options.flatMap((o) => o.by ?? []);
test("no name in a table is there twice, but for the positions of one switch, and none is one that every machine has", () => {
  for (const { id, sim } of steered) { const all = [...sim.controls!.map((c) => [...c.by.flat()]), ...sim.settings.map((s) => [...new Set(names(s))])].flat(); expect([id, all.filter((k, i) => all.indexOf(k) < i || FIXED.includes(k))]).toEqual([id, []]); }
});
test("every lever and switch a lesson waits for can be reached with a controller and with the keys, or, where it is driven the simple way, with the arrows and digits", () => {
  const jobs = readJobs(join(import.meta.dir, "../jobs")), out: string[] = []; let lessons = 0;
  for (const { id, sim } of steered) for (const job of jobs.get(id) ?? []) if (job.begin) { lessons++; const hands: [string, (k: string) => boolean][] = simply(job.steps.map((s) => ({ ...s, until: { for: 0, is: s.until as any ?? {} } })), sim.controls!) ? [["the arrows and digits", (k) => EASY.test(k)]] : [["a controller", (k) => !!padSign(k)], ["the keys", (k) => /^(Key|Digit|Space|Escape)/.test(k)]]; for (const step of job.steps) for (const [name, to] of Object.entries((step.until ?? {}) as unknown as Record<string, string>)) {
    const c = sim.controls!.find((x) => x.signal === name), s = sim.settings.find((x) => x.id === name), ways = c ? c.by.filter((by, end) => end || c.from < 0) : s ? s.options.filter((o) => o.id === to).map((o) => o.by ?? []) : [];
    if (c || s) for (const [hand, has] of hands) if (!ways.length || !ways.every((by) => by.some(has))) out.push(`${id}, ${job.id}, ${step.id}: ${name} ${to} has no name on ${hand}`);
  } }
  expect(out).toEqual([]); expect(lessons > 0 || !steered.length).toBe(true);
});
test("every picture a simulation's table names is one the viewer can draw", async () => {
  for (const { load } of Object.values(SIMULATIONS)) { const { simulation: { controls = [], settings } } = await load(); for (const name of [...controls.flatMap((c) => c.glyphs ?? []), ...settings.flatMap((x) => x.glyph ? [x.glyph] : [])]) expect([name, isGlyph(name)]).toEqual([name, true]); }
});
test("up is up: I and a stick pushed forward raise the loader's arms, closed and opened; closed, a controller's left stick drives it as the arrows do, and its left trigger stops it", async () => {
  const { simulation: { controls: loader = [], settings: its } } = await SIMULATIONS["wheel-loader"]!.load(), lift = loader.find((c) => c.signal === "lift")!; expect([lift.ends, lift.by[1].includes("KeyI"), lift.by[1].includes("-axis3")]).toEqual([["Lower", "Raise"], true, true]); expect(twoWays(loader)).toBe(true);
  i = make(loader); go(); for (const simple of [true, false]) { i.simple = simple; key("KeyI"); expect(go(.5).lift).toBe(1); key("KeyI", false); go(.5); key("KeyK"); expect(go(.5).lift).toBe(-1); key("KeyK", false); go(.5); }
  for (const simple of [true, false]) { i.simple = simple; set(pad()); const v = set(pad([0, -1, 0, -1])); expect([v.lift, v.go]).toEqual([1, simple ? 1 : 0]); const w = set(pad([-1, 0, 0, 0])); expect([w.turn, w.steer]).toEqual(simple ? [1, 0] : [0, 1]); set(pad()); const b = set(pad(undefined, { 6: 1, 7: 1 })); expect([b.brake, b.throttle]).toEqual(simple ? [1, 0] : [1, 1]); set(pad()); }
  expect(its.find((s) => s.id === "return-to-dig")!.options.flatMap((o) => o.by ?? [])).toContain("Digit1");
});
