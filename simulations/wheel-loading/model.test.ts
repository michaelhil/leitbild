// The wheel loader's run: held against the yardstick's lines (table.ts), against its own record, against the model's steel, and against values that cannot be.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildEdition, editions } from "../../server/room-library.ts";
import { worldFrames } from "../../shared/kinematics.ts";
import { HAND, MATERIALS, STANDS, standing } from "../../shared/simulation.ts";
import { controls, given, linkage, open, simulation } from "./model.ts";
import { bite, cycle, drive, lines, nodes, ours, out, ready } from "./table.ts";
import { LORRY } from "./yard.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const DEG = 180 / Math.PI; type Rig = ReturnType<typeof open>; const read = (m: Rig) => m.run.read() as Record<string, number>, said = (m: Rig) => m.run.notes().map((n) => n.text).join(" "), /** What stands in the line now; all notes that say this. */ line = (m: Rig) => standing(m.run.notes(), m.run.time)?.text ?? "", told = (m: Rig, like: string) => m.run.notes().filter((n) => n.text.includes(like));

describe("beside the yardstick", () => { for (const l of lines) test(`${l.id} ${l.what}`, () => { const r = l.run(); if (!r.in) throw new Error(`ours ${r.ours}; ${l.how}: ${l.wanted}`); }, 120_000); });

describe("in the heap", () => {
  test("raising puts weight on the front tyres, and they push harder", () => {
    const [still, raised] = [0, .6].map((lift) => { const m = ready("pile"); bite(m, "push", 3); let most = 0; drive(m, (q, t) => { most = Math.max(most, q.push!); return t > 1.5 ? undefined : { throttle: 1, lift }; }); return most; });
    expect(raised! / still!).toBeGreaterThan(1.15);
  });
  test("arms that went in deep and flat stand still, and rolling the bucket back frees them", () => {
    const m = ready("pile"); bite(m, "push", 3); drive(m, (_, t) => t > 3 ? undefined : { throttle: 1, lift: 1 }); const h = read(m).height!; drive(m, (_, t) => t > 2 ? undefined : { throttle: 1, lift: 1 }); expect(read(m).height! - h).toBeLessThan(.03); expect(said(m)).toContain("the pile holds them");
    drive(m, (_, t) => t > 3 ? undefined : { throttle: 1, lift: 1, tilt: 1 }); expect(read(m).height! - h).toBeGreaterThan(.3);
  });
  test("in a good dig the arms come up in the heap, the wheels do not spin, and no sentence is told", () => { const m = ready("pile"), { spun } = bite(m, "good"); expect(read(m).height).toBeGreaterThan(1); expect(m.state.holds).toBeGreaterThan(5e4); expect(spun).toBeLessThan(.3); out(m); expect(m.run.notes().slice(1)).toEqual([]); });
  test("the heap slows the rolling back", () => { const [free, held] = ["yard", "pile"].map((start) => { const m = ready(start); if (start === "pile") bite(m, "push", 1.5); else { drive(m, (q) => Math.abs(q.angle!) < 2 ? undefined : { tilt: -.3 }, 9); m.run.steer!({}); m.run.go(1); } const a = read(m).angle!; return drive(m, (q) => q.angle! > a + 20 ? undefined : { throttle: 1, tilt: 1 }, 9, .02); }); expect(held! / free!).toBeGreaterThan(1.4); });
  test("pulling away backwards with a full bucket: half the pedal loses nothing, all of it less than a tenth", () => { const lost = [.5, 1].map((throttle) => { const m = ready("lorry"); m.state.x = -500; m.run.go(1); const was = read(m).load!; m.run.set({ direction: "reverse" }); m.run.steer!({ throttle }); m.run.go(3); expect(read(m).speed).toBeGreaterThan(7); return 1 - read(m).load! / was; }); expect(lost[0]).toBeLessThan(.001); expect(lost[1]).toBeLessThan(.1); });
  test("a tail that comes up: lower the load where it can be lowered, lift less where it is low already", () => {
    for (const [lift, text, not] of [[.068, "The tail is light. Lift less", "Lower the load"], [.4, "The rear wheels have left the ground. Lower the load.", "The tail is light"]] as const) { const m = ready("yard", { ...ours, density: 3e3 }); Object.assign(m.state, { x: -500, lift, tilt: .45, bucket: Math.round(17e3 / 3e3 / 1e-7) }); m.run.go(1); expect(said(m)).toContain(text); expect(said(m)).not.toContain(not); }
  });
  test("a bucket a little nose down, as return to dig leaves it, keeps what the heap holds in it", () => { const [flat, down] = [0, -.5].map((nose) => { const m = ready("pile"); m.state.tilt += nose * .0045; bite(m, "push", 2); return m.state.bucket; }); expect(down! / flat!).toBeGreaterThan(.9); });
  test("a bent machine that presses its bucket on the ground stands on the whole width of it, and does not fall over", () => { const m = ready("yard"); Object.assign(m.state, { x: -500, bend: .6 }); let up = 0; drive(m, (_, t) => { up = Math.max(up, Math.abs(m.state.pitch)); return t > 15 ? undefined : { tilt: -1, lift: t > 5 ? -1 : 0, throttle: 1 }; }); expect(up * DEG).toBeGreaterThan(4); expect(m.state.over).toBe(0); });
  test("first gear comes by itself, and goes again behind the machine", () => { const m = ready("pile"); bite(m, "push", 2); expect(read(m).gear).toBe(1); m.run.set({ direction: "reverse" }); drive(m, (_, t) => t > 4 ? undefined : { throttle: 1 }); expect(read(m).gear).toBeLessThan(-1); });
  test("the tail comes up by a hand's breadth at most, and the machine does not climb the heap", () => {
    for (const hands of [{ throttle: 1, lift: 1 }, { throttle: 1, lift: 1, tilt: 1 }]) { const m = ready("pile"); m.run.set({ direction: "forward" }); let nose = 0, up = 0; drive(m, () => { nose = Math.max(nose, m.state.pitch); up = Math.max(up, -m.state.pitch); return hands as Record<string, number>; }, 15); expect(nose * DEG).toBeLessThan(3.2); expect(up * DEG).toBeLessThan(6); }
  });
});

describe("what it reads", () => {
  test("the edge stands at 0.00 m where it lies on the ground, rises in the heap with the bucket, and tells whether it clears the lorry's side", () => {
    const m = ready("pile"), edge = (q = m) => read(q).edge!; m.run.go(1); expect(edge()).toBeLessThan(.005); m.run.steer!({ lift: -1 }); m.run.go(2); expect(edge()).toBe(0);
    const d = ready("pile"); bite(d, "push", 2); const flat = edge(d); expect(flat).toBeLessThan(.02); drive(d, (_, t) => t > 2 ? undefined : { throttle: .5, tilt: 1 }); expect(edge(d)).toBeGreaterThan(.5);
    const l = ready("lorry"); drive(l, (q) => q.height! > 4.5 ? undefined : { lift: 1, throttle: 1 }, 12); drive(l, (q) => q.angle! < -40 ? undefined : { tilt: -1, throttle: 1 }, 9); l.run.steer!({}); l.run.go(2); const q = read(l), a = q.angle! / DEG; expect(q.edge!).toBeWithin(q.height! + 1.6 * Math.sin(a) - .41 * Math.cos(a) - .1, q.height! + 1.6 * Math.sin(a) - .41 * Math.cos(a) + .1);
    // leaning to one side it is the lower end that counts
    const y = ready("yard"), was = edge(y); y.state.roll = .05; expect(was - edge(y)).toBeWithin(.07, .09);
  });
  test("every reading it declares has a value, from every start, before the first step and after it", () => {
    for (const { id } of simulation.starts) { const m = open(ours, id); for (let i = 0; i < 2; i++) { const q = read(m); expect(simulation.readings.filter((r) => !Number.isFinite(q[r.id])).map((r) => r.id)).toEqual([]); m.run.go(1 / 120); } }
  });
  test("what is heard: every voice has a reading; the engine's beat and its effort, the tyres; and the pump is read at the end of a rod's way", () => {
    for (const id of [...Object.values(simulation.sounds!), ...simulation.dash!.reads, simulation.dash!.back]) expect(simulation.readings.map((r) => r.id)).toContain(id);
    const m = ready("yard"); m.run.go(2); expect(read(m).beat).toBeWithin(37, 40); expect(read(m).effort).toBeLessThan(.2); expect(read(m).presses).toBe(0);
    // up to the end of the way and on against it; let go, it is quiet again
    m.run.steer!({ lift: 1, throttle: 1 }); m.run.go(3); const way = read(m).presses!; expect(way).toBeWithin(.1, .5); m.run.go(6); expect(read(m).presses).toBe(1); m.run.steer!({}); m.run.go(1); expect(read(m).presses).toBe(0);
    const d = ready("pile"); let low = 99, hard = 0; bite(d, "push", 3); drive(d, (q, t) => { if (t > 1) { low = Math.min(low, q.beat!); hard = Math.max(hard, q.effort!); } return t > 3 ? undefined : { throttle: 1, lift: 1 }; }); expect(low).toBeWithin(60, 80); expect(hard).toBe(1);
    // on free ground the tyres roll; pressed into the heap with all of the pedal they rub
    const rubs = ["yard", "pile"].map((start) => { const r = ready(start); let most = 0; r.run.set({ "parking-brake": "off", direction: "forward" }); drive(r, (q, t) => { most = Math.max(most, q.slip!); return t > (start === "yard" ? 2 : 6) ? undefined : { throttle: start === "yard" ? .5 : 1 }; }); return most; }); expect(rubs[0]).toBeLessThan(.2); expect(rubs[1]).toBeGreaterThan(.5);
    const over = ready("yard"); over.state.roll = .6; over.state.droll = .5; over.run.go(3); const q = read(over); expect([q.effort, q.presses, q.slip, q.gear! < 0, q.beat]).toEqual([0, 0, 0, false, 0]);
  });
  test("over the lorry means over its body: in by the nearest of the near side and the two ends", () => {
    const m = ready("lorry"), over = () => read(m)["over-lorry"]!, s = m.state, { x, y } = s, c = Math.cos(s.yaw), q = Math.sin(s.yaw), long = ours.bodyLong as number, to = (ahead: number, left: number) => Object.assign(s, { x: x + ahead * c - left * q, y: y + ahead * q + left * c }), near = -over();
    to(near + 1, 0); expect(over()).toBeCloseTo(1, 6); const past = long / 2 + 1; for (const left of [past, -past]) { to(near + 1.5, left); expect(over()).toBeCloseTo(-1, 1); } to(near + 1.5, long / 2 - .5); expect(over()).toBeCloseTo(.5, 1);
    // digging in the heap, beyond the lorry's end
    const h = ready("pile"); Object.assign(h.state, { x: 11.2 - 3.5, y: 3.4, yaw: 0 }); expect(read(h)["over-lorry"]!).toBeLessThan(0);
  });
  test("what is tipped past either end of the lorry is told as spilt, also where the heap begins", () => {
    for (const aside of [0, 2.5, -2.5]) {
      const m = ready("lorry"), s = m.state, ahead = 1.2 - read(m)["over-lorry"]!, c = Math.cos(s.yaw), q = Math.sin(s.yaw); drive(m, (q) => q.height! > 4.62 ? undefined : { lift: 1, throttle: 1, brake: 1 }, 12); const kg = read(m).load!;
      Object.assign(s, { x: s.x + ahead * c - aside * q, y: s.y + ahead * q + aside * c }); drive(m, (q) => q.load! < .05 ? undefined : { tilt: -1, throttle: 1, brake: 1 }, 12); m.run.steer!({ brake: 1 }); m.run.go(4);
      const is = read(m), beside = kg - is["on-lorry"]! - is.load!; if (aside) expect(beside).toBeGreaterThan(1); else expect(beside).toBeLessThan(.05); expect(Math.abs(is.spill! / 1e3 - beside)).toBeLessThan(.1);
    }
  });
  test("how much lies on the lorry, and how far the edge is in over its near side", () => {
    for (const { id } of simulation.starts) expect(read(open(ours, id))["on-lorry"]).toBe(0);
    const m = ready("lorry"), over = () => read(m)["over-lorry"]!, wide = ours.bodyWide as number, was = over(); expect(was).toBeWithin(-5, -2);
    // it stands square to the lorry there: a metre ahead is a metre in, wherever along the lorry it is
    const s = m.state, { x, y } = s, c = Math.cos(s.yaw), q = Math.sin(s.yaw); Object.assign(s, { x: x + c, y: y + q }); expect(over() - was).toBeCloseTo(1, 6); Object.assign(s, { x: x - 2 * q, y: y + 2 * c }); expect(over()).toBeCloseTo(was, 6); Object.assign(s, { x: x - 9 * c, y: y - 9 * q }); expect(over() - was).toBeCloseTo(-9, 6); Object.assign(s, { x, y });
    const kg = read(m).load!; drive(m, (q) => q.height! > 4.62 ? undefined : { lift: 1, throttle: 1 }, 12); m.run.set({ direction: "forward" }); drive(m, () => over() > .5 ? undefined : { throttle: read(m).speed! < 3 ? .3 : 0 }, 15); m.run.steer!({ brake: 1 }); m.run.go(1); expect(over()).toBeWithin(.5, wide); expect(read(m)["on-lorry"]).toBe(0); expect(read(m).touches).toBe(0);
    drive(m, (q) => q.load! < kg - 3 ? undefined : { tilt: -1, throttle: 1, brake: 1 }, 9); expect(read(m)["on-lorry"]! + read(m).load!).toBeLessThan(kg - .05); m.run.go(4); m.run.steer!({}); m.run.go(2); expect(read(m)["on-lorry"]).toBeCloseTo(kg, 1);
    // what does not find room runs over the sides, and is off it again
    for (let i = 0; i < m.yard.load.heights.length; i++) m.yard.load.add(i, 2e5); const full = read(m)["on-lorry"]!, all = m.yard.total(); m.run.go(5); expect(read(m)["on-lorry"]!).toBeLessThan(full - 5); expect(m.yard.total()).toBe(all);
  });
  test("nothing moves while it waits, whatever is thrown or held", () => { const m = ready("yard"), was = structuredClone(m.run.read()); for (let i = 0; i < 99; i++) { m.run.steer!({ lift: -1, tilt: -1, throttle: 1 }); m.run.set({ "return-to-dig": i % 2 ? "on" : "off", direction: "forward" }); m.run.world!(); } expect(m.run.read()).toEqual(was); });
  test("what stands in the line above the picture has a short word where its own is long", () => { const seen = simulation.readings.filter((r) => !r.unseen); expect(seen.map((r) => r.short ?? r.label)).toEqual(["Speed", "Load", "Edge", "Angle", "Engine", "Push"]); });
});

describe("the hands", () => {
  test("forward, neutral and reverse are the letters they begin with; no sentence names a key, for the device may be another", () => {
    const { options } = simulation.settings.find((s) => s.id === "direction")!; for (const o of options) expect(o.by![0]).toBe("Key" + o.label[0]);
    const m = ready("yard"); m.run.steer!({ throttle: 1 }); m.run.go(.5); expect(said(m)).toContain("Choose forward or reverse."); expect(readFileSync(join(import.meta.dir, "model.ts"), "utf8")).not.toMatch(/Press [A-Z]/);
  });
  test("the arms answer a little after the lever, the added delay comes on top, and the readings show it", () => {
    const starts = ["0", "0.5"].map((delay) => { const m = ready("yard"); m.run.set({ delay }); const h = read(m).lifted!; return drive(m, (q) => q.lifted! > h + .002 ? undefined : { lift: 1, throttle: 1 }, 3, 1 / 120); }); expect(starts[0]).toBeWithin(.2, .6); expect(starts[1]! - starts[0]!).toBeWithin(.45, .55);
    const m = ready("yard"); m.run.set({ delay: "0.5" }); m.run.steer!({ steer: 1 }); m.run.go(.4); expect(read(m).steer).toBe(0); m.run.go(.2); expect(read(m).steer).toBe(1);
  });
  test("what is let go stays: the bend, the arms and the bucket", () => { const m = ready("yard"); drive(m, (_, t) => t > 1 ? undefined : { steer: 1, lift: 1, tilt: -1, throttle: 1 }); m.run.steer!({}); m.run.go(2); const a = read(m); m.run.go(5); const b = read(m); for (const k of ["bend", "lifted", "tilted"]) expect(b[k]).toBeCloseTo(a[k]!, 2); });
  test("float is refused with a load and with the arms high, the levers are dead when locked, and stop holds the machine", () => {
    const m = ready("yard"); expect(m.run.cannot("float", "on")).toBeUndefined(); m.state.lift = .7; expect(m.run.cannot("float", "on")).toBe("the arms are high"); for (const id of ["float", "return-to-dig"]) expect(ready("lorry").run.cannot(id, "on")).toBe("the bucket is loaded");
    const l = ready("yard"); l.run.set({ "lever-lock": "on" }); const h = read(l).lifted!; drive(l, (_, t) => t > 2 ? undefined : { lift: 1, throttle: 1 }); expect(read(l).lifted).toBeCloseTo(h, 4);
    const s = ready("yard", ours, "forward"); s.state.x = -500; drive(s, (q) => q.speed! > 15 ? undefined : { throttle: 1 }); s.run.set({ engine: "off" }); s.run.steer!({ throttle: 1 }); s.run.go(5); expect(read(s).speed).toBe(0); expect(s.run.cannot("direction", "forward")).toBe("start the engine");
  });
  test("one slip does not empty the bucket: with more than 0.3 t in it return to dig and float stay off, and the run says why", () => {
    for (const [id, label] of [["return-to-dig", "Dig"], ["float", "Float"]] as const) {
      const m = ready("lorry"), kg = m.state.bucket; m.run.set({ [id]: "on" }); expect(line(m)).toBe(`${label}: the bucket is loaded.`); m.run.go(4); expect(m.run.settings[id]).toBe("off"); expect(m.state.bucket).toBe(kg);
      const few = ready("yard"); few.state.bucket = Math.round(250 / few.v.density / 1e-7); few.run.set({ [id]: "on" }); expect(few.run.settings[id]).toBe("on"); few.run.set({ [id]: "off" }); few.state.bucket = Math.round(350 / few.v.density / 1e-7); few.run.set({ [id]: "on" }); expect(few.run.settings[id]).toBe("off");
    }
  });
  test("an added delay holds back every switch as long as the levers, one after the other", () => {
    for (const [id, to] of [["direction", "forward"], ["parking-brake", "on"], ["raise-to-height", "on"], ["lever-lock", "on"], ["kick-down", "on"], ["engine", "off"]] as const) {
      const m = ready("yard"); m.run.set({ delay: "0.5" }); m.run.steer!({ horn: 1 }); const was = m.run.settings[id]; m.run.set({ [id]: to }); let lever = 0, throws = 0; for (let i = 1; i <= 90 && !(lever && throws); i++) { m.run.go(1 / 120); if (!lever && read(m).horn) lever = i; if (!throws && m.run.settings[id] !== was) throws = i; } expect([id, throws]).toEqual([id, 61]); expect(Math.abs(throws - lever)).toBeLessThan(2);
    }
    const m = ready("yard"); m.run.set({ delay: "0.5", direction: "forward" }); m.run.go(.3); m.run.set({ direction: "reverse" }); m.run.go(.3); expect(m.run.settings.direction).toBe("forward"); m.run.go(.3); expect(m.run.settings.direction).toBe("reverse");
    // what cannot be when it arrives is refused there
    const l = ready("lorry"); l.run.set({ delay: "0.5" }); l.run.set({ float: "on" }); expect(said(l)).not.toContain("Float"); l.run.go(.6); expect(line(l)).toBe("Float: the bucket is loaded."); expect(simulation.settings.find((s) => s.id === "delay")!.label).toContain("constant");
  });
  test("raise to height and return to dig go there by themselves and put themselves back", () => {
    const m = ready("yard"); m.run.set({ "raise-to-height": "on" }); m.run.steer!({ throttle: 1 }); m.run.go(12); expect(m.run.settings["raise-to-height"]).toBe("off"); expect(read(m).height).toBeGreaterThan(3.4);
    m.run.set({ "return-to-dig": "on" }); m.run.go(12); expect(m.run.settings["return-to-dig"]).toBe("off"); expect(read(m).height).toBeLessThan(.5); expect(Math.abs(read(m).angle!)).toBeLessThan(3);
  });
  test("carry rolls the bucket back and brings it to where it is carried, tip empties it and leaves it so; the newest switch wins, a bucket lever ends them", () => {
    const m = ready("yard"), on = () => ["return-to-dig", "carry", "raise-to-height", "tip", "float"].filter((id) => m.run.settings[id] === "on"), throws = (id: string, most = 15) => { m.run.set({ [id]: "on" }); expect(on()).toEqual([id]); const t = drive(m, () => on().length ? { throttle: 1 } : undefined, most); m.run.steer!({}); m.run.go(1); expect(on()).toEqual([]); return t; };
    throws("raise-to-height"); m.state.bucket = 5e7; const high = read(m).height!; expect(throws("tip")).toBeLessThan(4); expect(m.state.bucket).toBe(0); expect(read(m).angle).toBeLessThan(-40); expect(read(m).height).toBeCloseTo(high, 1);
    throws("carry"); expect(read(m).angle).toBeGreaterThan(44); expect(read(m).height).toBeWithin(.5, .7); throws("return-to-dig"); expect(Math.abs(read(m).angle!)).toBeLessThan(3); throws("carry"); expect(read(m).angle).toBeGreaterThan(44);
    for (const [id, lever, stays] of [["carry", "tilt", false], ["tip", "tilt", false], ["raise-to-height", "tilt", true], ["raise-to-height", "lift", false], ["tip", "lift", false]] as const) { for (const other of ["return-to-dig", "float", "tip", "carry"]) m.run.set({ [other]: "on" }); m.run.set({ [id]: "on" }); expect(on()).toEqual([id]); m.run.steer!({ [lever]: .5 }); m.run.go(.6); expect(on()).toEqual(stays ? [id] : []); m.run.steer!({}); m.run.go(.6); }
  });
  test("the parking brake holds it against the pedal in any gear, says so once, and lets it go again", () => {
    for (const direction of ["forward", "reverse"]) { const m = ready("yard", ours, direction); m.run.set({ "parking-brake": "on" }); const x = m.state.x; m.run.steer!({ throttle: 1 }); m.run.go(6); expect(Math.abs(m.state.x - x)).toBeLessThan(.01); expect(read(m).speed).toBe(0); expect(read(m).spin).toBe(0); expect(m.run.notes().filter((n) => n.text.includes("Let it off")).length).toBe(1); m.run.set({ "parking-brake": "off" }); m.run.go(3); expect(read(m).speed).toBeGreaterThan(5); }
    const on = ready("yard", ours, "forward"); on.state.x = -500; drive(on, (q) => q.speed! > 15 ? undefined : { throttle: 1 }); on.run.set({ "parking-brake": "on" }); on.run.go(3); expect(read(on).speed).toBe(0);
  });
  test("a floating bucket lies on the ground with its own weight", () => { const m = ready("pile", ours, "reverse"); m.state.x = -500; m.run.set({ float: "on" }); let most = 0; drive(m, (_, t) => { if (t > 2) most = Math.max(most, m.state.load); return t > 8 ? undefined : { throttle: .4 }; }); expect(m.run.settings.float).toBe("on"); expect(m.state.load).toBeGreaterThan(1e4); expect(most).toBeLessThan(4e4); });
  test("the pedal in neutral is answered once, and no longer once the oil is put to use: that is what the pedal is for then", () => {
    const m = ready("yard"); m.run.steer!({ throttle: 1 }); m.run.go(5); const all = () => told(m, "It is in neutral"); expect(all().length).toBe(1); expect(all()[0]!.over).toBeUndefined();
    m.run.steer!({ throttle: 1, lift: 1 }); m.run.go(.6); expect(all()[0]!.over).toBeWithin(5, 5.5); m.run.steer!({ throttle: 1 }); m.run.go(6); m.run.steer!({ throttle: 1, steer: 1 }); m.run.go(1); m.run.steer!({ throttle: 1 }); m.run.go(6); expect(all().length).toBe(1); expect(all()[0]!.over).toBeWithin(5, 5.5);
    m.run.steer!({}); m.run.go(1); m.run.steer!({ throttle: 1 }); m.run.go(1); expect(all().length).toBe(2);
  });
  test("every lever is read back under its own name, and no two keys clash", () => {
    const ids = new Set(simulation.readings.map((r) => r.id)), by = [...controls.flatMap((c) => c.by.flat()), ...simulation.settings.flatMap((s) => [...new Set(s.options.flatMap((o) => o.by ?? []))])]; for (const c of controls) expect(ids.has(c.signal)).toBe(true); expect(new Set(by).size).toBe(by.length);
  });
});

/** A guest who knows four arrows and four digits, and looks five times a second: the whole round, from driving up to the bucket flat on the ground again. */
function guest(m: Rig) {
  const { state: s, run } = m, on = (id: string) => run.settings[id] === "on", hold = (is: () => boolean, go: number, turn = () => 0, most = 40) => { const t = run.time; while (!is() && run.time - t < most) { run.steer!({ go, turn: turn() }); run.go(.2); } }, press = (id: string, go = 0) => { run.set({ [id]: "on" }); hold(() => !on(id), go); }, stop = () => hold(() => Math.abs(s.v) < .05, 0);
  const far = (x: number, y: number) => Math.hypot(s.x - x, s.y - y), across = () => (LORRY.x - s.x) * Math.sin(LORRY.yaw) - (LORRY.y - s.y) * Math.cos(LORRY.yaw), aim = () => { const e = Math.atan2(LORRY.y - s.y, LORRY.x - s.x) - s.yaw - s.bend / 2, a = Math.atan2(Math.sin(e), Math.cos(e)); return Math.abs(a) < .08 ? 0 : Math.sign(a); };
  press("return-to-dig"); let still = 0; hold(() => (still = s.holds > 5e3 && Math.abs(s.v) < .12 ? still + 1 : 0) > 3, 1); press("carry", 1); const { x, y } = s; hold(() => far(x, y) > 8.5, -1, () => far(x, y) > 1.5 ? -1 : 0); stop();
  press("raise-to-height"); hold(() => across() < 5.4, 1, aim); stop(); press("tip"); hold(() => across() > 8, -1); stop(); press("return-to-dig");
}
const PLACES = ["return-to-dig", "carry", "raise-to-height", "tip"];
describe("the simple way", () => {
  test("a guest's whole round with four arrows and four digits, from the first start and from before the heap: under 90 s, 5 t on the lorry, nothing touched, nothing to complain of", () => {
    for (const start of ["yard", "pile"]) { const m = open(ours, start); guest(m); const q = read(m); expect(q["on-lorry"]).toBeGreaterThan(5); expect(m.run.time).toBeLessThan(90); expect(q.touches).toBe(0); expect(q.edge).toBeLessThan(.02); expect(m.run.settings.direction).toBe("neutral"); expect(m.run.notes().slice(1).filter((n) => !n.text.startsWith("The bucket is down already"))).toEqual([]); }
  });
  test("hundreds of presses of the eight keys, whichever come: it never tips over, never leaves its speed, and never loses its numbers", () => {
    for (let n = 0; n < 12; n++) {
      let seed = 11 + n, go = 0, turn = 0; const any = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff, m = open(ours, simulation.starts[n % 3]!.id);
      for (let i = 0; i < 60; i++) { const k = Math.floor(any() * 8); if (k < 4) m.run.set({ [PLACES[k]!]: "on" }); else if (k < 6) go = any() < .25 ? 0 : k === 4 ? 1 : -1; else turn = any() < .3 ? 0 : k === 6 ? 1 : -1; m.run.steer!({ go, turn }); for (let j = Math.ceil(any() * 20); j--;) { m.run.go(.1); expect(Math.abs(m.state.roll)).toBeLessThan(.3); expect(Math.abs(m.state.v)).toBeLessThan((ours["pace"] as number) + .2); } }
      expect(m.state.over).toBe(0); for (const [id, x] of Object.entries(read(m))) if (!Number.isFinite(x)) throw new Error(id + " is no number");
    }
  }, 120_000);
  test("the driver moves the real levers and switches: parking brake, direction, accelerator, the levers as fast as a hand moves them; let go, he lets it roll and stops within five metres, with the arms up within one, loses next to nothing, and puts it in neutral", () => {
    const m = open(ours, "yard"); m.run.steer!({ go: 1 }); m.run.go(.1); expect(m.run.settings).toMatchObject({ "parking-brake": "off", direction: "forward" }); expect(read(m).throttle).toBeWithin(.2, .1 / HAND.rise + 1e-9); m.run.go(4); expect(read(m).speed).toBeWithin(10, 12.5);
    for (const [lift, most, way] of [[.07, 5, 1], [.07, 5, -1], [.768, 1, 1]] as const) { const l = open(ours, "lorry"); Object.assign(l.state, { x: -500, lift }); l.run.go(1); const kg = l.state.bucket; l.run.steer!({ go: way }); l.run.go(5); const top = read(l).speed!, x = l.state.x, y = l.state.y; if (lift > .7) expect(top).toBeLessThan(5); l.run.steer!({}); l.run.go(.45); expect(read(l)["brake-left"]).toBeGreaterThan(.5); l.run.go(4); expect(read(l).speed).toBe(0); expect(Math.hypot(l.state.x - x, l.state.y - y)).toBeLessThan(most); expect(l.run.settings.direction).toBe("neutral"); expect(l.state.bucket / kg).toBeGreaterThan(.97); }
  });
  test("with a load up and the lorry before him he finds the way to its middle by himself and stops there: the whole load lands on it and nothing is touched; who steers has the machine, and with the arms low nobody helps", () => {
    const before = (far: number, aside: number, slant: number, up = true) => { const m = open(ours, "lorry"), c = Math.cos(LORRY.yaw), q = Math.sin(LORRY.yaw); if (up) { m.run.set({ "raise-to-height": "on" }); m.run.go(8); } Object.assign(m.state, { x: LORRY.x + aside * c - far * q, y: LORRY.y + aside * q + far * c, yaw: LORRY.yaw - Math.PI / 2 + slant / DEG }); return m; };
    for (const [far, aside, slant] of [[9, 0, 0], [12, -2, 15], [12, 2, -30], [16, -3, 20], [13, 0, 30]] as const) { const m = before(far, aside, slant), kg = read(m).load!; m.run.steer!({ go: 1 }); m.run.go(20); expect(m.state.v).toBeWithin(-.02, .02); expect(read(m)["over-lorry"]).toBeWithin(.8, 1.3); m.run.steer!({}); m.run.set({ tip: "on" }); m.run.go(6); expect(read(m)["on-lorry"]! / kg).toBeGreaterThan(.97); expect(read(m).touches).toBe(0); }
    const own = before(16, -3, 0); own.run.steer!({ go: 1, turn: 1 }); own.run.go(3); expect(own.state.bend).toBeGreaterThan(.5); const low = before(16, -3, 0, false); low.run.steer!({ go: 1 }); low.run.go(2); expect(Math.abs(low.state.bend)).toBeLessThan(.01);
  });
  test("told to go the other way he lets go of the accelerator as a hand does, brakes until it stands, and only then changes", () => { const m = open(ours, "yard"); m.run.steer!({ go: 1 }); m.run.go(4); m.run.steer!({ go: -1 }); let v = 9; for (let i = 0; i < 400 && m.run.settings.direction === "forward"; i++) { v = m.state.v; expect(read(m).throttle).toBeLessThan(i / 120 > HAND.fall + .02 ? .01 : 1); m.run.go(1 / 120); } expect(m.run.settings.direction).toBe("reverse"); expect(v).toBeLessThan(.1); m.run.go(3); expect(m.state.v).toBeLessThan(-1); });
  test("short presses add up: half a second on, half a second off, and it is under way after three; and a machine told to turn round goes the other way within two seconds", () => {
    const m = open(ours, "yard"); m.state.x = -500; for (let i = 0; i < 6; i++) { m.run.steer!({ go: 1 }); m.run.go(.5); m.run.steer!({}); m.run.go(.5); expect(m.run.settings.direction).toBe("forward"); } expect(read(m).speed).toBeGreaterThan(4); expect(m.state.x).toBeGreaterThan(-497);
    m.run.steer!({ go: 1 }); m.run.go(4); m.run.steer!({ go: -1 }); m.run.go(2); expect(m.state.v).toBeLessThan(-.1);
  });
  test("every wheel turns on and on, as far as its joint goes and round again, as fast as the ground passes under it", () => {
    const l = open(ours, "yard"), wheels = ["front-left", "front-right", "rear-left", "rear-right"].map((w) => "wheel-" + w); l.run.steer!({ go: -1 }); l.run.go(4); let was = read(l);
    for (let i = 0; i < 240; i++) { l.run.go(1 / 60); const is = read(l); for (const w of wheels) { expect(is[w]!).toBeWithin(-.5, .5001); const d = is[w]! - was[w]!, turned = d - Math.round(d); expect(turned * 2 * Math.PI * .85 * 60 / l.state.v).toBeWithin(.8, 1.2); } was = is; }
  });
  test("he is slower in a bend than straight on, and slower still with the arms up", () => { const [straight, bent, up] = [{ go: 1, turn: 0 }, { go: 1, turn: 1 }, { go: 1, turn: 0 }].map((h, i) => { const m = open(ours, "yard"); Object.assign(m.state, { x: -500, lift: i > 1 ? .7 : .05 }); m.run.steer!(h); m.run.go(6); return read(m).speed!; }); expect(straight!).toBeGreaterThan(bent! + 2); expect(bent!).toBeGreaterThan(up! + 2); });
  test("turn is a place: the bend goes all the way there, and back to straight only while it rolls", () => {
    const m = open(ours, "yard"); m.run.steer!({ go: 1, turn: 1 }); m.run.go(4); expect(read(m).bend).toBeGreaterThan(33); m.run.steer!({ go: 1 }); m.run.go(3); expect(Math.abs(read(m).bend!)).toBeLessThan(2); m.run.steer!({}); m.run.go(3); m.run.steer!({ turn: -1 }); m.run.go(3.5); expect(read(m).bend).toBeLessThan(-30); m.run.steer!({}); m.run.go(HAND.fall); const bend = read(m).bend!; m.run.go(4); expect(read(m).bend).toBeCloseTo(bend, 0);
  });
  test("a real steering lever, pedal, direction or parking brake takes over at once, and the bucket's lever and the brake do not", () => {
    for (const real of [{ throttle: .3 }, { steer: .5 }, { "brake-left": .5 }] as Record<string, number>[]) { const m = open(ours, "yard"); m.run.steer!({ go: 1 }); m.run.go(3); m.run.steer!({ go: 1, ...real }); m.run.go(.1); expect(m.state.driver).toBe(false); const q = read(m); for (const id of ["throttle", "steer", "brake", "brake-left"]) expect(q[id]).toBe(real[id] ?? 0); m.run.steer!({}); m.run.go(1); expect(m.run.settings.direction).toBe("forward"); expect(read(m)["brake-left"]).toBe(0); }
    for (const change of [{ direction: "neutral" }, { "parking-brake": "on" }] as Record<string, string>[]) { const m = open(ours, "yard"); m.run.steer!({ go: 1 }); m.run.go(3); m.run.steer!({}); m.run.set(change); m.run.go(.1); expect(m.state.driver).toBe(false); }
    const m = open(ours, "yard"); m.run.steer!({ go: 1 }); m.run.go(2); m.run.steer!({ go: 1, lift: 1 }); m.run.go(2); expect(m.state.driver).toBe(true); expect(read(m).speed).toBeGreaterThan(4); expect(read(m).height).toBeGreaterThan(.9);
    const b = open(ours, "yard"); b.run.steer!({ go: 1 }); b.run.go(2); b.run.steer!({ go: 1, brake: .5 }); b.run.go(.1); expect(b.state.driver).toBe(true); expect(read(b).brake).toBe(.5); b.run.go(.6); expect(read(b).throttle).toBeLessThan(.05);
  });
  test("the brake is a guest's own too: held, it stops the machine, whatever else is held, and never takes it back; let go, it stands", () => {
    for (const go of [1, -1]) { const m = open(ours, "yard"); m.run.steer!({ go: 1 }); m.run.go(4); expect(read(m).speed).toBeGreaterThan(4); m.run.steer!({ go, brake: 1 }); m.run.go(3); expect(Math.abs(read(m).speed)).toBeLessThan(.2); let most = 0; for (let i = 0; i < 20; i++) { m.run.go(.1); most = Math.max(most, Math.abs(read(m).speed)); } expect(most).toBeLessThan(.2); m.run.steer!({}); m.run.go(3); expect(Math.abs(read(m).speed)).toBeLessThan(.3); }
  });
  test("the loader lever is a guest's own too: standing, the driver gives it the accelerator as for a switch and holds the machine; the lever raises nearly as fast as raise to height (its valve answers a little late), and ends what a switch does to the bucket", () => {
    const [hand, by] = [{ lift: 1 }, undefined].map((h) => { const m = open(ours, "yard"); if (h) m.run.steer!(h); else m.run.set({ "raise-to-height": "on" }); m.run.go(1.5); return { m, q: read(m) }; });
    expect(hand!.m.state.driver).toBe(true); expect(hand!.q.throttle).toBeGreaterThan(.9); expect(Math.abs(hand!.q.speed)).toBeLessThan(.1); expect(hand!.q.height).toBeGreaterThan(by!.q.height! * .8);
    const m = open(ours, "yard"); m.run.set({ carry: "on" }); m.run.go(.2); m.run.steer!({ tilt: -1 }); m.run.go(.2); expect(m.run.settings.carry).toBe("off");
  });
  test("an added delay holds him back as long as it holds back a lever", () => { const starts = ["0", "0.5"].map((delay) => { const m = open(ours, "yard"); m.run.set({ delay }); m.run.steer!({ go: 1 }); let t = 0; while (!read(m).throttle && t < 2) { m.run.go(1 / 120); t += 1 / 120; } return t; }); expect(starts[1]! - starts[0]!).toBeWithin(.48, .52); });
  test("carry in the heap fills the bucket by more than 60 %, whether the key is held or let go, and the wheels do not spin however long it is held", () => {
    for (const start of ["yard", "pile"]) for (const held of [true, false]) {
      const m = open(ours, start); if (start === "yard") { m.run.set({ "return-to-dig": "on" }); m.run.go(3); } m.run.steer!({ go: 1 }); drive(m, () => m.state.holds > 5e3 ? undefined : { go: 1 }); m.run.go(1.5); if (!held) { m.run.steer!({}); m.run.go(.4); } m.run.set({ carry: "on" }); m.run.go(8); expect(m.run.settings.carry).toBe("off"); m.run.steer!({ go: -1 }); m.run.go(4);
      expect(read(m).load! * 1000 / (ours.bucket as number) / (ours.fill as number) / (ours.density as number)).toBeGreaterThan(held ? .9 : .6); expect(read(m).spin).toBeLessThan(.1); expect(m.run.notes().length).toBe(1);
    }
  });
  test("tip with the bucket low lifts the arms, not the machine; what is asked for over the lorry waits until it has backed off", () => {
    for (const start of ["yard", "pile", "lorry"]) { const m = open(ours, start); m.state.x = -500; m.run.set({ tip: "on" }); let nose = 0; for (let i = 0; i < 80; i++) { m.run.go(.1); nose = Math.max(nose, Math.abs(m.state.pitch)); } expect(m.run.settings.tip).toBe("off"); expect(m.state.bucket).toBe(0); expect(nose * DEG).toBeLessThan(2); expect(read(m).angle).toBeWithin(-60, -38); }
    const m = open(ours, "lorry"); m.run.set({ "raise-to-height": "on" }); m.run.go(8); m.run.steer!({ go: 1 }); drive(m, () => read(m)["over-lorry"]! > 1 ? undefined : { go: 1 }); m.run.steer!({}); m.run.set({ tip: "on" }); m.run.go(4); const h = read(m).height!; m.run.set({ "return-to-dig": "on" }); m.run.go(6); expect(read(m).height).toBeCloseTo(h, 1); expect(m.run.settings["return-to-dig"]).toBe("on"); m.run.steer!({ go: -1 }); m.run.go(8); expect(read(m).edge).toBeLessThan(.02); expect(read(m).touches).toBe(0);
  });
});

describe("what it says", () => {
  test("a sentence stands as long as its trouble, however long that is, and four seconds at least", () => {
    const m = ready("pile"); bite(m, "push", 3); m.run.steer!({ throttle: 1, lift: 1 }); m.run.go(12); expect(line(m)).toContain("The arms stand still"); expect(told(m, "The arms stand still")[0]!.over).toBeUndefined();
    const n = ready("yard"); n.run.steer!({ throttle: 1 }); n.run.go(1); n.run.set({ direction: "forward" }); n.run.go(.1); const [was] = told(n, "It is in neutral"); expect(was!.over).toBeCloseTo(1, 1); n.run.go(STANDS - 1.3); expect(line(n)).toBe(was!.text); n.run.go(.4); expect(line(n)).toBe("");
  });
  test("the lorry and the wall: it stands at them until it has backed off, whatever is tried meanwhile", () => {
    const m = ready("lorry", ours, "forward"); m.run.steer!({ throttle: 1 }); m.run.go(6); expect(line(m)).toBe("It touches the lorry. Back off a little."); m.run.steer!({}); m.run.go(6); m.run.steer!({ tilt: -1 }); m.run.go(3); m.run.steer!({ throttle: 1 }); m.run.go(6); expect(line(m)).toBe("It touches the lorry. Back off a little."); expect(m.run.notes().filter((n) => n.over === undefined).length).toBe(1); expect(read(m).touches).toBe(1);
    m.run.set({ direction: "reverse" }); m.run.go(2); expect(line(m)).toBe(""); expect(told(m, "It touches")[0]!.over).toBeLessThan(m.run.time - .5);
    const w = ready("yard", ours, "forward"); Object.assign(w.state, { x: 8, y: -22 }); w.run.steer!({ throttle: 1 }); w.run.go(8); expect(line(w)).toBe("It touches the wall. Back off a little.");
  });
  test("a blow is as hard as it closed, and on what it struck, and only a hard one makes the driver react; sliding along is heard while it touches, and neither pressed nor backed off", () => {
    // into the wall, gently and with all of the pedal: the blow is the speed it had, within a tenth, on concrete; only the second is hard
    const blow = (x: number, throttle: number) => { const m = ready("yard", ours, "forward"); Object.assign(m.state, { x, y: -22 }); m.run.steer!({ throttle }); let v = 0; for (let t = 0; !m.state.touches && t < 10; t += 1 / 120) { v = m.state.v; m.run.go(1 / 120); } const q = read(m); expect(q.touches).toBe(1); expect(q.blow).toBeWithin(v * .95, v * 1.1); expect(q.struck).toBe(MATERIALS.indexOf("concrete")); expect(q["hard-blows"]).toBe(q.blow! >= m.v.hardBlow ? 1 : 0); return q.blow!; };
    expect(blow(14.95, .1)).toBeLessThan(.4); expect(blow(7, 1)).toBeGreaterThan(3);
    // the bucket half up into the lorry's side, a panel: pressed on, it does not slide; pulled away at a slant it does, until it is off
    const m = ready("lorry"); m.run.steer!({ lift: 1 }); m.run.go(3.5); m.run.steer!({}); m.run.set({ direction: "forward" }); m.run.go(.5); m.run.steer!({ throttle: 1 }); m.run.go(4); expect(read(m).struck).toBe(MATERIALS.indexOf("steel panel")); expect(read(m).scrape).toBeLessThan(.01);
    let most = 0; m.run.set({ direction: "reverse" }); drive(m, (q, t) => { most = Math.max(most, q.scrape!); return t > 2 ? undefined : { steer: -1, throttle: .5 }; }, 3, 1 / 60); expect(most).toBeGreaterThan(.3); expect(m.state.touching).toBe(false); expect(read(m).scrape).toBeLessThan(.01);
  });
  test("what is refused says why, and says it once however often it is tried", () => { const m = ready("lorry"); for (let i = 0; i < 9; i++) { m.run.set({ float: "on" }); m.run.go(.2); } expect(told(m, "Float: the bucket is loaded.").length).toBe(1); m.run.go(STANDS); expect(line(m)).toBe(""); });
  test("the key that stops the engine starts it again, and a sentence stands meanwhile", () => {
    const { options } = simulation.settings.find((s) => s.id === "engine")!; for (const o of options) expect(o.by).toContain("Escape");
    const m = ready("yard", ours, "forward"); m.run.set({ engine: "off" }); m.run.steer!({ throttle: 1 }); m.run.go(20); expect(line(m)).toBe("The engine is off and the brakes hold. Start it to go on."); m.run.steer!({}); m.run.set({ direction: "forward" }); expect(line(m)).toBe("Direction: start the engine."); m.run.go(5); expect(line(m)).toContain("Start it"); m.run.set({ engine: "on" }); expect(line(m)).toBe("The engine runs."); expect(read(m).engine).toBeGreaterThan(500); m.run.go(5); expect(line(m)).toBe("");
  });
  test("too fast for the bend: told two seconds before it lies on its side, and never in an ordinary round", () => {
    for (const [kmh, lift, kg] of [[28, .07, 0], [20, .07, 0], [28, .07, 8700], [16, .768, 8700], [16, .768, 0]] as const) {
      const m = ready("yard", ours, "forward"); Object.assign(m.state, { x: -500, lift, tilt: .45, bucket: Math.round(kg / m.v.density / 1e-7) }); drive(m, (q) => q.speed! > kmh ? undefined : { throttle: 1 }, 40); let lies = 0; drive(m, (q, t) => { if (Math.abs(m.run.place!().roll) > 1.4) { lies = m.run.time; return; } return t > 20 ? undefined : { throttle: q.speed! < kmh ? 1 : .2, steer: 1 }; }, 30, .02);
      expect(lies).toBeGreaterThan(0); expect(lies - told(m, "Too fast for this bend")[0]!.t).toBeGreaterThanOrEqual(2); expect(line(m)).toContain("It has tipped over"); expect(m.run.notes().filter((n) => n.over === undefined).length).toBe(1);
    }
    for (const y of [0, 1, -1]) { const m = ready("pile"); m.state.y = y; cycle(m, y); expect(told(m, "Too fast").length).toBe(0); }
  });
});

describe("on the way", () => {
  test("a fast bend tips it over; then it lies, and only a new start helps", () => {
    const m = ready("yard", ours, "forward"); m.state.x = -500; drive(m, (q) => q.speed! > 28 ? undefined : { throttle: 1 }, 40); drive(m, (_, t) => t > 6 ? undefined : { throttle: 1, steer: 1 }); expect(m.state.over).toBe(1); expect(said(m)).toContain("tipped over"); expect(read(m).speed).toBe(0); expect(m.run.cannot("engine", "on")).toBe("it has tipped over"); expect(m.run.place!().roll * DEG).toBeGreaterThan(70);
    const slow = ready("yard", ours, "forward"); slow.state.x = -500; drive(slow, (q, t) => t > 25 ? undefined : { throttle: q.speed! < 10 ? .5 : 0, steer: 1 }); expect(slow.state.over).toBe(0);
  });
  test("a record taken in the middle of a bite goes on the same", () => {
    const m = ready("pile"), on = (a: Rig) => { a.run.steer!({ throttle: 1, lift: .4, tilt: .5 }); a.run.go(3); a.run.set({ direction: "reverse" }); a.run.steer!({ throttle: 1, steer: -.6 }); a.run.go(4); return a; };
    m.run.set({ direction: "forward" }); m.run.steer!({ throttle: 1 }); m.run.go(3.5); expect(m.state.bucket).toBeGreaterThan(1e6); const kept = structuredClone(m.kept), one = on(m), two = on(open(ours, "yard", kept)); expect(two.kept).toEqual(one.kept); expect(two.run.read()).toEqual(one.run.read());
  });
  test("short steps and long ones come to the same", () => { const [a, b] = [1 / 60, .5].map((step) => { const m = ready("pile"); m.run.set({ direction: "forward" }); m.run.steer!({ throttle: 1, lift: .2 }); for (let t = 0; t < 5 - 1e-9; t += step) m.run.go(step); return m; }); expect(b!.state).toEqual({ ...a!.state, due: b!.state.due }); });
});

describe("with the model", async () => {
  const steel = await corners(), v = given(ours), arms = linkage(v);
  test("the pins stand where the model has them within 2 mm, between the points of the grid too, and the bucket turns with it", () => {
    let pins = 0, turns = 0; for (let i = 0; i <= 37; i++) for (let j = 0; j <= 41; j++) { const l = v.liftStroke * i / 37, k = v.tiltStroke * j / 41, a = arms(l, k), { t, q } = worldFrames(nodes, { J_lift: l, J_tilt: k }).C_bucket!; pins = Math.max(pins, Math.hypot(a.x - t[0], a.z - t[2])); if (k > a.least + .012 && k < a.most - .012) turns = Math.max(turns, Math.abs(a.tilt + 2 * Math.atan2(q[1], q[3]))); }
    expect(pins).toBeLessThan(.002); expect(turns * DEG).toBeLessThan(.25);
  });
  test("full throttle into the lorry and the wall for 10 s: none of its steel comes deeper than 5 cm, and it gets out again", () => {
    const t = LORRY.yaw + .15, ways = [[12.5, -4, Math.PI / 2], ...[1, 2, 3].map((k) => [LORRY.x - Math.cos(t + k * Math.PI / 2) * (k % 2 ? 11 : 13.5), LORRY.y - Math.sin(t + k * Math.PI / 2) * (k % 2 ? 11 : 13.5), t + k * Math.PI / 2]), [8, -12, 0]] as [number, number, number][];
    for (const [x, y, yaw] of ways) for (const way of ["forward", "reverse"]) for (const high of [false, true]) {
      const from = ready("yard", ours, way); from.yard.ground.lay(() => 0); Object.assign(from.state, { x, y, yaw: way === "forward" ? yaw : yaw + Math.PI, ...(high ? { lift: .768, tilt: .3 } : {}) }); const m = open(ours, "yard", from.kept); let most = 0;
      m.run.steer!({ throttle: 1 }); for (let i = 0; i < 20; i++) { m.run.go(.5); most = Math.max(most, steel(m)); } expect(most).toBeLessThan(.05); expect(m.state.touches).toBeGreaterThan(0); expect(read(m).speed).toBe(0);
      const s = [m.state.x, m.state.y]; m.run.set({ direction: way === "forward" ? "reverse" : "forward" }); m.run.steer!({ throttle: 1, steer: .5 }); m.run.go(3); expect(Math.hypot(m.state.x - s[0]!, m.state.y - s[1]!)).toBeGreaterThan(2);
    }
  }, 180_000);
  test("small pushes with the bucket over the lorry, and hands that do anything: the same", () => {
    const m = ready("lorry"); m.run.steer!({ throttle: 1, lift: 1 }); m.run.go(7.2); m.run.set({ direction: "forward" }); for (let i = 0; i < 20; i++) { m.run.steer!({ throttle: 1 }); m.run.go(.25); m.run.steer!({}); m.run.go(.15); } expect(steel(m)).toBeLessThan(.05);
    let seed = 7; const any = () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff; for (let n = 0; n < 4; n++) { const r = ready("lorry"); for (let i = 0; i < 60; i++) { if (i % 6 === 0) r.run.set({ direction: any() < .5 ? "forward" : "reverse" }); r.run.steer!({ throttle: any(), steer: any() * 2 - 1, lift: any() * 2 - 1, tilt: any() * 2 - 1 }); r.run.go(.5); if (!r.state.over) expect(steel(r)).toBeLessThan(.05); } }
  }, 120_000);
});

describe("what it is made of", () => {
  test("machine, yard and ground know nothing but each other and the form of a simulation", () => {
    const may: Record<string, string[]> = { "shared/ground.ts": ["./simulation.ts"], "simulations/wheel-loading/yard.ts": ["../../shared/ground.ts", "../../shared/simulation.ts"], "simulations/wheel-loading/model.ts": ["../../shared/ground.ts", "../../shared/simulation.ts", "./yard.ts"] };
    for (const [file, known] of Object.entries(may)) for (const [, from] of readFileSync(join(import.meta.dir, "../..", file), "utf8").matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)) expect([file, known.includes(from!) ? "known" : from!]).toEqual([file, "known"]);
  });
  test("a value that is missing or cannot be is refused, all at once and by name", () => {
    const wrong = () => given({ ...ours, mass: undefined as never, ratios: [20, 30], bent: 3e4, pinUp: [1] }), say = (() => { try { wrong(); return ""; } catch (e) { return String(e); } })(); expect(say).toContain("mass (kg) is not stated");
    expect(() => given({ ...ours, ratios: [20, 30], bent: 3e4, pinUp: [1] })).toThrow(/fall from gear to gear[\s\S]*tips earlier[\s\S]*pinUp is not read off the model/); expect(() => given({ ...ours, grip: 7 })).toThrow("grip: 7 1 is impossible");
  });
});

/** How deep the model's own steel stands in the lorry or the wall, m: every corner of its parts, posed as the page poses them. */
async function corners() {
  const e = editions.find((x) => x.asset === "wheel-loader")!, dir = mkdtempSync(join(tmpdir(), "wheel-steel-")); await buildEdition(e, dir); const g = readFileSync(join(dir, e.asset + ".glb")); rmSync(dir, { recursive: true, force: true });
  const { scene } = await new GLTFLoader().parseAsync(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, ""), rest = worldFrames(nodes, {}), parts = new Map<string, Map<string, THREE.Vector3>>(); scene.updateMatrixWorld(true);
  const matrix = (t: readonly number[], q: readonly number[]) => new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...q), new THREE.Vector3(1, 1, 1));
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return; let part: THREE.Object3D = o; while (!rest[part.name]) part = part.parent!; const f = rest[part.name]!, back = matrix(f.t, f.q).invert(), to = parts.get(part.name) ?? new Map(), a = o.geometry.attributes.position!; parts.set(part.name, to);
    for (let i = 0; i < a.count; i++) { const p = new THREE.Vector3().fromBufferAttribute(a as THREE.BufferAttribute, i).applyMatrix4(o.matrixWorld); p.set(p.x, -p.z, p.y).applyMatrix4(back); to.set(p.toArray().map((x) => x.toFixed(2)).join(), p); }
  });
  const moved = simulation.readings.filter((r) => r.joint), unit: Record<string, number> = { deg: 1 / DEG, turn: 2 * Math.PI, m: 1 };
  return (m: Rig) => {
    const q = read(m), w = worldFrames(nodes, Object.fromEntries(moved.map((r) => [r.joint!, q[r.id]! * unit[r.unit]!]))), { x, y, z, yaw, pitch, roll } = m.run.place!(), root = matrix([x, y, z], new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, pitch, yaw, "ZYX")).toArray()), p = new THREE.Vector3(); let most = 0;
    for (const [name, all] of parts) { const at = root.clone().multiply(matrix(w[name]!.t, w[name]!.q)); for (const c of all.values()) { p.copy(c).applyMatrix4(at); for (const b of m.yard.solid) { const dx = p.x - b.x, dy = p.y - b.y, cos = Math.cos(b.yaw), sin = Math.sin(b.yaw); most = Math.max(most, Math.min(b.a - Math.abs(dx * cos + dy * sin), b.b - Math.abs(dy * cos - dx * sin), b.hi - p.z, p.z - b.lo)); } } }
    return most;
  };
}
