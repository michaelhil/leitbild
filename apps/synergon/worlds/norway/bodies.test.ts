import { expect, test } from "bun:test"; import { lonLat, mercator } from "../../packages/ground/frame.ts"; import { Aboard, along, deep, gapsAlong, handleIn, ON, onward, sightIn, Teller, type Body } from "./bodies.ts"; import { Course, courseIn } from "./course.ts";

const flat = (n0: number, k: number) => Array.from({ length: k + 1 }, (_, i) => [...lonLat(...mercator(250_000, n0 + i * 5)), 40]).flat(), course = new Course(courseIn({ type: "line", tracks: { a: { long: 500, at: flat(6_550_000, 100) }, b: { long: 500, at: flat(6_550_500, 100) } }, spans: [], masts: [], gates: [] })!);
const body: Body = { id: "t", way: [["a", 300, 500], ["b", 0, 400]], front: 250, run: 1000, speed: 20, gain: -.5, long: 105 }, word = { type: "set", eye: { from: "body", body: "t" }, vehicles: [], when: 5000, rate: 1, bodies: [body], lit: { m: "dld" }, shut: [] };

test("a message about bodies is read, and one that names a track the line has not is left out", () => { expect(sightIn(word, course)!.bodies).toHaveLength(1); expect(sightIn({ ...word, bodies: [{ ...body, way: [["c", 0, 1]] }] }, course)!.bodies).toHaveLength(0); for (const bad of [null, {}, { ...word, eye: { from: "seat", vehicle: "t" } }, { ...word, when: "now" }]) expect(sightIn(bad, course)).toBeUndefined(); });
test("a place along a body's way runs over the joint of two tracks, either way", () => {
  expect(along(course, body.way, 150).n).toBeCloseTo(6_550_450, 1); expect(along(course, body.way, 250).n).toBeCloseTo(6_550_550, 1); expect(along(course, body.way, 250).dn).toBeCloseTo(1, 3);
  const back = [["b", 100, 0], ["a", 500, 200]] as const; expect(along(course, back, 150).n).toBeCloseTo(6_550_450, 1); expect(along(course, back, 150).dn).toBeCloseTo(-1, 3);
});
test("a place lies deep in a tunnel where it is one 30 m on and back too, over the joint of two tracks as well", () => {
  const told = new Course(courseIn({ type: "line", tracks: { a: { long: 500, at: flat(6_550_000, 100) }, b: { long: 500, at: flat(6_550_500, 100) } }, spans: [["a", 200, 500, "tunnel"], ["b", 0, 100, "tunnel"], ["b", 200, 500, "bridge"]], masts: [], gates: [] })!), at = (m: number) => { const p = along(told, [["a", 0, 500], ["b", 0, 500]], m); return [deep(told, p), deep(told, { ...p, de: -p.de, dn: -p.dn })]; };
  for (const m of [100, 199, 228, 572, 601, 850]) expect(at(m)).toEqual([false, false]); for (const m of [232, 400, 499, 501, 568]) expect(at(m)).toEqual([true, true]);
});
test("the gaps a way leads over are found along it, either way, each once where two pieces of a track meet", () => {
  const told = new Course({ ...course.word, gaps: [["a", 0], ["a", 350], ["b", 100]] }); expect(gapsAlong(told, [["a", 300, 500], ["b", 0, 400]])).toEqual([50, 300]); expect(gapsAlong(told, [["b", 400, 0], ["a", 500, 300]])).toEqual([300, 550]); expect(gapsAlong(told, [["a", 300, 350], ["a", 350, 500]])).toEqual([50]); expect(gapsAlong(course, [["a", 0, 500]])).toEqual([]);
});
test("between two words a body runs on by its speed, never backwards, and no longer than so long", () => { expect(onward(body, 1000).run).toBeCloseTo(1019.75); const rest = onward({ run: 0, speed: .2, gain: -1 }, 1000); expect(rest.run).toBeCloseTo(.02); expect(rest.speed).toBe(0); expect(onward(body, 60_000)).toEqual(onward(body, ON)); });
test("the teller's clock is read from its quickest word, and stands while it is paused", () => {
  const t = new Teller(); t.hear(1000, 1, 50_080); t.hear(1200, 1, 50_230); t.hear(1400, 1, 50_480); expect(t.since(50_480)).toBe(50); expect(t.since(50_680)).toBe(250); t.hear(1500, 0, 50_700); expect(t.since(90_000)).toBe(0); t.hear(1500, 1, 95_000); expect(t.since(95_100)).toBe(100);
});
const HAND = { at: .4, says: "Power 2", keys: [{ id: "awake", label: "Awake", key: "KeyQ" }] }, given = (hand: unknown) => handleIn({ ...word, eye: { ...word.eye, hand } });
test("a handle is given into a person's hands in this form only, and with no key that is taken", () => {
  expect(given(HAND)).toEqual(HAND); expect(given({ ...HAND, at: -7 })!.at).toBe(-1); expect(given({ ...HAND, keys: [...HAND.keys, { id: "x", label: "X", key: "KeyW" }, { id: "y", label: "Y", key: "Enter" }] })!.keys).toEqual(HAND.keys); for (const bad of [undefined, "drives", { ...HAND, at: "1" }, { ...HAND, keys: 1 }]) expect(given(bad)).toBeUndefined();
});
test("who has the handle has W and S for it and one stick to look; who only rides has the look alone", () => {
  const a = new Aboard(undefined as never), names = () => a.controls.map((c) => c.signal); expect(names()).toEqual(["camera-round", "camera-up"]); expect(a.takes(HAND)).toBe(true); expect(names()).toEqual(["handle", "hand awake", "camera-round", "camera-up"]); expect(a.takes({ ...HAND, at: 0 })).toBe(false); expect(a.controls.flatMap((c) => c.by.flat())).not.toContain("KeyA"); expect(a.takes(undefined)).toBe(true); expect(names()).toEqual(["camera-round", "camera-up"]);
});
test("a press is a step of the handle, a held key goes on by itself, and a button is asked for once", () => {
  const said: string[] = [], a = new Aboard(undefined as never); a.asks = (d) => said.push(d); a.takes(HAND); a.bodies = { of: () => undefined } as never; const w = { camera: { position: { x: 0, y: 0, z: 0 }, getWorldDirection: (v: unknown) => v, fov: 50 } } as never, go = (s: number, at = {}) => { for (let t = 0; t < s - 1e-9; t += .02) a.step(w, .02, { at, look: [0, 0] }); };
  go(.1, { handle: 1 }); go(.1); go(.1, { handle: 1 }); expect(said).toEqual(["up", "up"]); go(.1); said.length = 0; go(1, { handle: -1 }); expect(said.length).toBeWithin(3, 5); expect(new Set(said)).toEqual(new Set(["down"])); said.length = 0; go(1, { "hand awake": 1 }); go(.1); go(.1, { "hand awake": 1 }); expect(said).toEqual(["awake", "awake"]);
  // Held from power, it rests where the train rolls.
  let at = .4; const steps: number[] = []; a.asks = () => { at = Math.max(-1, at - .2); if (Math.abs(at) < 1e-9) at = 0; steps.push(at); a.takes({ ...HAND, at }); }; a.takes({ ...HAND, at }); go(1.4, { handle: -1 }); expect(steps).toEqual([.2, 0]); go(.4, { handle: -1 }); expect(steps.at(-1)).toBeLessThan(0);
});
test("what pulls or brakes a body is read, and heard whatever its handle says", () => {
  const of = (more: object) => sightIn({ ...word, bodies: [{ ...body, ...more }] }, course)!.bodies; expect(of({ pull: -1, model: "some-train" })[0]).toMatchObject({ pull: -1, model: "some-train" }); expect(of({ pull: -2 })).toHaveLength(0); expect(of({ model: "../x" })).toHaveLength(0); expect(of({ open: true })[0]!.open).toBe(true); expect(of({ open: 1 })).toHaveLength(0);
  const heard: { pull?: number }[] = [], a = new Aboard({ eye: () => ({ icon: "view-cab" }) } as never), sounds = a as unknown as { heard: unknown; sounds(r: unknown, world: unknown): void }; sounds.heard = { hear: (is: { pull: number }) => heard.push(is) }; a.takes({ ...HAND, at: 1 }); a.bodies = { sound: true, stands: false, silent: 0, hears: () => ({ knocks: [], tunnel: false }) } as never; const world = { camera: { position: {} } }; sounds.sounds({ told: { ...body, pull: -1 }, speed: 20 }, world); sounds.sounds({ told: { ...body, gain: .4 }, speed: 20 }, world); expect(heard.map((h) => h.pull)).toEqual([-1, .5]);
});
