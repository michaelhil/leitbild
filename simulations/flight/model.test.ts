// The six aircraft: beside what is known of them (table.ts), against their own sheets and their own records, and against values that cannot be.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { FIXED } from "../../viewer/src/drive-input.ts";
import { PLACE, ROOM } from "../practice-place.ts";
import { sight, type Point } from "../unmanned.ts";
import { flight, G, given, open, thin, type State } from "./model.ts";
import { ROWS } from "./rows.ts";
import { blow, both, CAGED, cards, corner, cost, flat, flights, HIGH, LIFTER, lines, now, ours, outAndHome, QUAD, rig, said, until, VIEWED, VTOL, type Rig } from "./table.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const IDS = Object.keys(ROWS), ROTORS = IDS.filter((id) => ROWS[id]!.rotors), PLACED = IDS.filter((id) => ROWS[id]!.hands === "place"), WINGS = IDS.filter((id) => ROWS[id]!.hands === "wing"), who = (m: Rig) => m.state.set.flying;
/** The same numbers by chance in every run. */ const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("beside what is known", () => {
  test("the page of five flights can be told, without a hole in it", () => { const page = [...flights()].join("\n"); if (process.env.PAGE) console.log(page); expect(page).not.toMatch(/undefined|NaN|Infinity|GOES OUTSIDE|does NOT/); expect(page).toContain("Lifter, the same in still air: stands"); expect(page).toContain("Vertical take-off, the same in still air: stands"); });
  for (const l of lines) test(`${l.id} ${l.what}`, () => { const r = l.run(); if (!r.in) throw new Error(`ours ${r.ours}; ${l.how}: ${l.wanted}`); });
});

describe("each row against its sheet", () => {
  for (const id of IDS) test(id, () => {
    const r = ROWS[id]!, sim = flight(r), fact = (name: string) => cards[id]!.facts.find((f) => f.name === name)?.value, said = (name: string) => fact(name) !== undefined;
    expect({ link: fact("when-link-lost"), low: fact("when-battery-low"), critical: fact("when-battery-critical"), position: fact("when-position-lost"), fence: fact("when-fence") } as Record<string, unknown>).toEqual({ ...r.when });
    expect({ circles: !!r.circles, pan: !!r.camera.pan, rotors: !!r.rotors, turbo: !!r.turbo }).toEqual({ circles: said("link-circle-time"), pan: said("camera-pan"), rotors: said("rotor-diameter"), turbo: said("engine-power-high") });
    const [down, up] = fact("camera-tilt") as readonly number[]; expect(!!r.camera.tilt).toBe(down !== up); expect(!!r.camera.zooms).toBe((fact("zoom") as number) > 1);
    expect(() => given(r, ours[id]!)).not.toThrow(); for (const m of sim.readings.flatMap((x) => x.marks ?? [])) expect(Object.keys(sim.needs)).toContain(m.need); for (const q of sim.turns!) { expect(sim.readings.map((x) => x.id)).toContain(q.by); for (const part of q.parts) expect(cards[id]!.parts.map((x) => x.id)).toContain(part); } expect(sim.turns!.length).toBe(Number(!!r.rotors) + Number(!!r.propeller));
    // what stands on the small line is short there
    for (const x of [...sim.settings.flatMap((s) => s.id === "flying" || s.id === "load" ? s.options : []), ...sim.readings.filter((q) => !q.unseen)]) expect((x.short ?? x.label).length, x.id).toBeLessThan(13);
    // no name twice, and no key for two things: within one switch the same key goes round its options
    const names = [...sim.readings.map((x) => x.id)], keys = [...sim.controls!.flatMap((c) => c.by.flat()), ...sim.settings.flatMap((s) => s.id === "flying" ? s.options.flatMap((o) => [...(o.by ?? [])]) : [...new Set(s.options.flatMap((o) => [...(o.by ?? [])]))])];
    expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([]); expect(keys.filter((x, i) => keys.indexOf(x) !== i)).toEqual([]); expect(keys.filter((k) => (FIXED as readonly string[]).includes(k))).toEqual([]);
  });
  test("the model names no machine", () => { const text = ["model.ts", "../unmanned.ts"].map((f) => readFileSync(`${import.meta.dir}/${f}`, "utf8")).join(""); for (const id of IDS) expect(text).not.toContain(id); });
  test("every reading it declares has a value, from every start, before the first step and after it", () => { for (const id of IDS) { const sim = flight(ROWS[id]!); for (const { id: start } of sim.starts) { const m = open(ROWS[id]!, ours[id]!, start); for (let i = 0; i < 2; i++) { const q = now(m); expect(sim.readings.filter((r) => ![q[r.id]].flat().every(Number.isFinite)).map((r) => `${id} ${start} ${r.id}`)).toEqual([]); m.run.go(.02); } } } });
  test("values that do not belong together are refused", () => { const v = ours[LIFTER]!, no = (more: Record<string, number>, text: string) => expect(() => given(ROWS[LIFTER]!, { ...v, ...more })).toThrow(text); no({ loadedTime: 1500 }, "do not belong together"); no({ time: 9000, loadedTime: 5600 }, "too long for their size"); no({ thrust: 500 }, "cannot leave the ground"); no({ mass: -1 }, "mass"); expect(() => given(ROWS[VTOL]!, { ...ours[VTOL]!, cruise: 15 })).toThrow("slowest"); });
});

describe("it goes on from its record, and from nothing else", () => {
  for (const id of IDS) test(id, () => {
    const a = rig(id, "air", {}, {}, PLACE), b = rig(id, "air", {}, {}, PLACE), same = (m: Rig) => JSON.stringify({ ...m.state, due: 0 }); for (const m of [a, b]) { m.run.set({ wind: "10" }); m.run.steer!({ ahead: .4, turn: .3, "look-up": -.5 }); } a.run.go(10); for (let i = 0; i < 1000; i++) b.run.go(.01); expect(same(b)).toBe(same(a));
    const c = rig(id, "air", structuredClone(a.state), {}, PLACE); for (const m of [a, c]) { m.run.set({ link: "lost" }); m.run.go(60); } expect(same(c)).toBe(same(a));
  });
});

describe("in the wind", () => {
  for (const id of PLACED) test(`${id}: let go in 10 m/s it ${(ours[id]!.top as number) > 13 ? "stays within half a metre" : "is carried off, and that is told"}`, () => { const m = blow(rig(id, "air", { x: 0, y: 0, z: 30 }), 10); /* it blows already; what it gives way by while the wind comes up stands on the page */ m.run.go(60); let far = 0; for (let i = 0; i < 600; i++) { m.run.go(.2); far = Math.max(far, Math.hypot(m.state.x, m.state.y, m.state.z - 30)); } if (m.v.top > 13) { expect(far).toBeLessThan(.5); expect(said(m)).not.toContain("carried off"); } else { expect(far).toBeGreaterThan(20); expect(said(m)).toContain("carried off"); } });
  test("the one that leans levels out when let go, coasts, and ends up going with the wind", () => { const m = rig(VIEWED, "air"), fast = () => Math.hypot(m.state.vx, m.state.vy); m.run.set({ height: "held" }); m.run.steer!({ ahead: .5 }); m.run.go(5); const v = fast(); expect(v).toBeGreaterThan(10); m.run.steer!({}); m.run.go(2); expect(now(m).lean).toBeLessThan(1); expect(fast()).toBeWithin(.5 * v, .8 * v); m.state.vx = 5; m.run.go(10); expect(fast()).toBeLessThan(1); blow(m, 10); m.run.go(120); expect(m.state.vx).toBeWithin(6, 13); expect(m.state.z).toBeWithin(9.9, 10.1); });
  for (const id of WINGS) test(`${id}: let go it flies straight on, at its height`, () => { const m = blow(rig(id, "air", { x: 0, y: 0 }, { fence: [1e5, 9000] }), 10), z = m.state.z; m.run.go(300); expect(Math.abs(m.state.y)).toBeLessThan(1); expect(Math.abs(m.state.z - z)).toBeLessThan(1); expect(m.state.x).toBeGreaterThan(300 * m.v.cruise); expect(now(m).speed).toBeWithin(.95 * m.v.cruise, 1.05 * m.v.cruise); });
});

describe("wind and what the air allows", () => {
  test("more wind than the sheet allows is told, gusts and all, and it flies on", () => { for (const [id, wind, so] of [[LIFTER, "5", false], [LIFTER, "10", true], [CAGED, "0", false], [CAGED, "5", true], [VIEWED, "15", false], [VTOL, "10", false], [VTOL, "15", true]] as const) { const m = rig(id, "air"); m.run.set({ wind }); m.run.go(20); expect(said(m).includes("More wind than it may fly in"), `${id} ${wind}`).toBe(so); expect(who(m)).not.toBe("down"); } });
  test("never faster through the air than its top speed: against 10 m/s full and empty make the same way, and 10 less than that", () => { for (const [id, loads] of [[LIFTER, [undefined, "tank"]], [QUAD, [undefined]]] as const) { const go = loads.map((load) => { const m = blow(rig(id, "pad", { x: 0, y: 0 }, { fence: [5e4, 8000] }), 10); if (load) m.run.set({ load }); m.run.set({ flying: "rise" }); m.run.go(20); m.run.steer!({ ahead: -1 }); let most = 0, sum = 0; for (let i = 0; i < 600; i++) { m.run.go(.1); if (i >= 200) { sum -= m.state.vx / 400; most = Math.max(most, 10 - m.state.vx); } } return [sum, most, m.v.top - 10] as const; }); for (const [mean, most, want] of go) { expect(mean).toBeWithin(want - 1.2, want + .3); expect(most).toBeLessThan(want + 10 + 4); } } });
  test("let go, the rotors' drag takes some 0.2 of its speed a second, and its top speed is the stated one", () => { for (const id of [LIFTER, QUAD, VIEWED]) { const p = rig(id, "air").plan.law!, v = ours[id]! as Record<string, number>, T = (c: number, k: number) => v.mass! * G / (c * (1 + k * Math.sqrt(1 - c * c))), c = Math.cos(v.lean!), k = v.rub! * v.top!; /* at top speed pull, body and rotors balance */ expect(T(c, k) * (Math.sin(v.lean!) - k * c * c)).toBeCloseTo(.5 * v.air! * p.area * v.top! ** 2, 6); expect(v.rub! * G).toBeWithin(.15, .3); } });
});

describe("fence and ceiling are never passed", () => {
  for (const id of IDS.filter((id) => ROWS[id]!.fence)) test(id, () => {
    for (const wind of [0, 5, 15]) expect(corner(id, wind).least).toBeGreaterThan(0);
    // hands that do anything, near a side, in any wind
    for (let seed = 1; seed <= 24; seed++) { const r = dice(seed * 7919), f = (ours[id]!.fence as readonly number[])[0]!, wing = ROWS[id]!.hands === "wing", in_ = wing ? 3000 : 120, side = seed % 2 ? 1 : -1, m = blow(rig(id, "air", { x: side * (f - in_), y: (seed % 3 - 1) * (f - in_), z: 100 }), [0, 10, 15][seed % 3]!), s = m.state; let least = f, high = 0; if (wing) s.vx = m.v.cruise + s.wind;
      for (let i = 0; i < 3000; i++) { if (i % 40 === 0) m.run.steer!({ ahead: r() * 2 - .6, aside: r() * 2 - 1, turn: (r() * 2 - 1) * (wing ? 1 : .3), up: r() * 1.4 - .4 }); m.run.go(.1); least = Math.min(least, f - Math.abs(s.x), f - Math.abs(s.y)); high = Math.max(high, s.z); if (who(m) === "down" || who(m) === "ground") break; } expect(least).toBeGreaterThan(0); expect(high).toBeLessThan((ours[id]!.fence as readonly number[])[1]!); expect(who(m)).not.toBe("down"); }
  });
  test("up with all it has, it stops below the ceiling", () => { for (const id of [LIFTER, QUAD]) { const m = rig(id, "air"); let high = 0; m.run.steer!({ up: 1 }); for (let i = 0; i < 600; i++) { m.run.go(.1); high = Math.max(high, m.state.z); } expect(high).toBeWithin(118, 120); } });
});

describe("what it costs", () => {
  test("100 m up cost at least weight times height", () => { for (const id of IDS) { const m = rig(id, "air", { x: 0, y: 0 }, { fence: [1e5, 1e4] }), s = m.state, wing = ROWS[id]!.hands === "wing", z = s.z, used = s.used, kg = now(m).mass!; m.run.steer!({ up: 1 }); until(m, () => s.z >= z + 100, 400, .02); expect(s.z).toBeGreaterThanOrEqual(z + 100); expect((s.used - used) / (wing ? m.plan.burns : 1)).toBeGreaterThan(kg * G * 100); } });
  test("on ground below the sea and at 900 m it answers the same, and hovering costs more by the thinner air", () => { for (const id of ROTORS) { const [a, b] = [-40, 900].map((high) => { const m = rig(id, "pad", {}, {}, flat(high)); m.run.set({ flying: "rise" }); m.run.go(60); return m; }) as [Rig, Rig]; expect(b.state.z - 900 - (a.state.z + 40)).toBeWithin(-.05, .05); const power = (m: Rig) => m.plan.law!.power(m.state.thrust, 0, 0, thin(m.state.z), now(m).mass! * G); expect(power(b) / power(a)).toBeCloseTo(Math.sqrt(thin(-40) / thin(900)), 2); } });
  test("what it says the way home will take is what it takes", () => { for (const id of [LIFTER, QUAD, VIEWED].filter((id) => ROWS[id]!.when.position !== "none")) for (const load of [undefined, ROWS[id]!.loads[0]!.id]) { const q = outAndHome(id, load), at = q.there.battery! - 15 * (id === LIFTER ? 1 : .4), said = at / 100 * q.m.v.store - q.back * 60 * q.m.plan.law!.level(q.there.mass!, 10); expect(q.home).toBe(true); expect(said / q.used).toBeWithin(.8, 1.35); } });
  test("30 and 100 of them for ten minutes", () => { for (const n of [30, 100]) console.log(`      ${n} aircraft, ten minutes: ${cost(n).toFixed(1)} s of one processor`); });
});

describe("loads", () => {
  test("they come on and off on the ground only, weigh what is written, and stand in the world when nobody carries them", () => {
    const m = rig(LIFTER, "pad"), there = () => m.run.world!().things.filter((t) => t.is === "load").map((t) => t.id).sort(), all = there(); expect(all.length).toBe(ROWS[LIFTER]!.loads.length); expect(now(m).mass).toBe(65); expect(m.run.cannot!("load", "heavy")).toBe("too heavy"); m.run.set({ load: "tank" }); expect(now(m).mass).toBe(95); expect(there()).not.toContain("load-tank");
    m.run.steer!({ up: 1 }); m.run.go(5); expect(m.run.cannot!("load", "none")).toBe("in the air"); m.run.set({ load: "none" }); expect(m.state.set.load).toBe("tank"); m.run.steer!({}); m.run.set({ flying: "land" }); until(m, () => who(m) === "ground", 60); m.run.set({ load: "none" }); expect(there()).toEqual(all); expect(now(m).mass).toBe(65);
  });
  test("a load makes it hover dearer, climb with less to spare and turn its rotors faster", () => { const [o, w] = [undefined, "tank"].map((load) => { const m = rig(LIFTER, "pad"); if (load) m.run.set({ load }); m.run.set({ flying: "rise" }); m.run.go(40); return now(m); }) as [Record<string, number>, Record<string, number>]; expect(w.power! / o.power!).toBeWithin(1.5, 1.75); expect(w.rotor! / o.rotor!).toBeCloseTo(Math.sqrt(95 / 65), 2); expect(o["turn-back"]).toBe(o["turn-back-without"]!); expect(w["turn-back-without"]).toBeGreaterThan(w["turn-back"]!); });
});

describe("when something goes", () => {
  for (const id of [LIFTER, QUAD, VTOL]) test(`${id}: link lost, it waits, goes home and lands on the pad`, () => { const m = rig(id, "air", {}, {}, PLACE), wait = m.v.wait; m.run.steer!({ ahead: .5 }); m.run.go(5); m.run.set({ link: "lost" }); m.run.go(wait - .5); expect(who(m)).toBe("hold"); m.run.go(1); expect(who(m)).toBe(ROWS[id]!.circles ? "circle" : "home"); until(m, () => who(m) === "ground" || who(m) === "down", 1200); expect(who(m)).toBe("ground"); expect(Math.hypot(m.state.x, m.state.y)).toBeLessThan(1.5); expect(m.run.cannot!("flying", "rise")).toBe("the link is lost"); });
  test("the way back through the hole: link lost in the dark room, it flies out the way it came and touches nothing", () => { const m = rig(CAGED, "room", {}, {}, PLACE), s = m.state; m.run.steer!({ ahead: .5 }); until(m, () => s.x < ROOM.x - 2, 20); m.run.steer!({}); m.run.go(3); m.run.set({ link: "lost" }); m.run.go(60); expect(who(m)).toBe("own-track"); expect(Math.hypot(s.x + 47, s.y + 35)).toBeLessThan(1); expect(s.hits).toBe(0); m.run.set({ link: "on" }); m.run.go(1); expect(who(m)).toBe("hold"); });
  test("the link comes back while it waits: it has not gone", () => { const m = rig(LIFTER, "air"); m.run.set({ link: "lost" }); m.run.go(2); m.run.set({ link: "on" }); m.run.go(5); expect(who(m)).toBe("hold"); });
  test("battery low: it goes home by itself, Hold stops that once; nearly empty: it lands, and nobody stops that", () => { const m = rig(LIFTER, "late"); until(m, () => who(m) === "home", 200); expect(now(m).battery).toBeWithin(29.9, 30.1); m.run.go(1); m.run.set({ flying: "hold" }); m.run.go(30); expect(who(m)).toBe("hold"); m.state.used = .851 * m.v.store; m.run.go(1); expect(who(m)).toBe("land"); expect(m.run.cannot!("flying", "hold")).toBe("battery nearly empty"); });
  test("the tank runs dry: one glides, sixteen metres for each metre of height; the other comes down on its rotors", () => { const dry = rig(HIGH, "high", { used: 299.9 }); until(dry, () => who(dry) === "glide", 200); expect(who(dry)).toBe("glide"); expect(dry.state.used).toBeGreaterThan(296); /* at full weight, as the sheet's own sum has it */ const m = rig(HIGH, "high", {}, { fence: [1e6, 9000] }), s = m.state; s.set = { ...s.set, flying: "glide" }; m.run.go(60); const z = s.z; let way = 0, [a, b] = [s.x, s.y]; for (let i = 0; i < 600; i++) { m.run.go(.5); way += Math.hypot(s.x - a, s.y - b); [a, b] = [s.x, s.y]; } expect(way / (z - s.z)).toBeWithin(15, 18.5); const w = rig(VTOL, "air", { used: 7.49 }); until(w, () => who(w) === "ground" || who(w) === "down", 600); expect(who(w)).toBe("ground"); });
  test("without its position it goes by lean, and says neither how far home is nor how long it may stay", () => { const m = blow(rig(LIFTER, "air"), 5); m.run.set({ position: "lost" }); m.run.go(60); expect(m.state.vx).toBeGreaterThan(3); const q = m.run.read(); expect(Array.isArray(q["distance-home"])).toBe(true); expect(Array.isArray(q["turn-back"])).toBe(true); expect(m.run.cannot!("flying", "home")).toBe("it does not know where it is"); });
  test("link and position lost together: in still air their rotors stop them and they stand, wind carries them along; the first-person one falls", () => { const v = both(VTOL); expect(said(v.m)).toContain("then lands where it is"); expect(who(both(VTOL, 0).m)).toBe("ground"); expect(who(both(LIFTER, 0).m)).toBe("ground"); const q = both(LIFTER, 5).m; expect(who(q)).toBe("down"); expect(said(q)).toContain("still drifting at"); expect(said(q)).toContain("could not feel that it drifted"); expect(both(VIEWED).m.state.set.flying).toBe("down"); expect(who(both(HIGH).m)).toBe("circle"); });
});

describe("on its wing and on its rotors", () => {
  test("up, over to the wing, home and down on the pad: it loses less than 8 m at either change", () => { 
    const m = rig(VTOL, "pad", {}, {}, PLACE), s = m.state; expect(m.run.cannot!("lift", "wing")).toBe("it is on the ground"); m.run.set({ flying: "rise" }); m.run.go(5); expect(m.run.cannot!("lift", "wing")).toContain("first"); until(m, () => who(m) === "hold", 60); expect(m.run.cannot!("flying", "circle")).toBe("it is on its rotors"); m.run.set({ lift: "wing" }); let low = 99; for (let i = 0; i < 400; i++) { m.run.go(.1); low = Math.min(low, s.z); } expect(low).toBeGreaterThan(22); expect(now(m).speed).toBeWithin(24, 26); expect(s.thrust).toBe(0);
    m.run.set({ flying: "home" }); until(m, () => s.set.lift === "rotors", 300); low = 99; for (let i = 0; i < 100; i++) { m.run.go(.1); low = Math.min(low, s.z); } expect(low).toBeGreaterThan(22); until(m, () => who(m) === "ground", 200); expect(who(m)).toBe("ground"); expect(Math.hypot(s.x, s.y)).toBeLessThan(1.5); expect(now(m).hover).toBeGreaterThan(60); });
  test("the slowest it accepts lies above its stall, also in a turn and in gusts", () => { for (const id of WINGS) { const m = blow(rig(id, "air", {}, { fence: [1e5, 9000] }), 15); m.run.steer!({ ahead: -1, turn: 1 }); const z = m.state.z; let low = 99; for (let i = 0; i < 1800; i++) { m.run.go(.1); if (i > 300) low = Math.min(low, now(m).speed!); } expect(low).toBeGreaterThan(m.v.stall); expect(Math.abs(m.state.z - z)).toBeLessThan(10); } });
  test("the lift battery empty in the air: it falls; long before that it is told", () => { const m = rig(VTOL, "pad"); m.run.set({ flying: "rise" }); until(m, () => who(m) === "down", 400); expect(m.run.time).toBeWithin(230, 260); /* 200 s as stated, and the fifth that is kept */ expect(said(m)).toContain("The lift battery is low"); });
});

describe("what it meets", () => {
  const wall = (id: string, x: number, more: Partial<State> = {}) => rig(id, "air", { x, y: ROOM.y, z: 2.2, yaw: Math.PI, ...more }, {}, PLACE);
  test("a wall breaks open blades at the first touch, however slowly", () => { const m = wall(QUAD, -20); m.run.steer!({ ahead: 1 }); until(m, () => who(m) === "down", 30); expect(who(m)).toBe("down"); expect(said(m)).toContain("It ran into the room"); const s = wall(QUAD, -48); s.run.set({ slow: "on" }); s.run.steer!({ ahead: .4 }); s.run.go(20); expect(who(s)).toBe("down"); expect(s.state.hits).toBe(1); expect(said(s)).toContain("its blades broke"); expect(said(s)).not.toContain("Back off"); });
  test("the caged one bounces off at its usual speed, and breaks above the bump it is stated to take", () => { const f = wall(CAGED, -49, { vx: -4 }); f.run.steer!({ ahead: 1 }); f.run.go(3); expect(who(f)).toBe("down"); const m = wall(CAGED, -48); m.run.steer!({ ahead: 1 }); m.run.go(15); expect(who(m)).toBe("hand"); expect(m.state.hits).toBeGreaterThan(1); });
  test("it stands on the pad, not on the steep bank, and not where it comes down too fast", () => { const land = (x: number, y: number) => { const m = rig(LIFTER, "air", { x, y, z: PLACE.high(x, y) + 8 }, {}, PLACE); m.run.set({ flying: "land" }); until(m, () => who(m) !== "land", 60); return who(m); }; expect(land(0, 0)).toBe("ground"); expect(land(0, 50)).toBe("down"); const a = rig(LIFTER, "air"); a.run.set({ flying: "land" }); a.run.steer!({ aside: 1 }); until(a, () => who(a) !== "land", 60); expect(who(a)).toBe("ground"); expect(Math.abs(a.state.y)).toBeGreaterThan(5); const f = rig(VIEWED, "air", { z: 12 }); f.state.vz = -9; f.run.steer!({ up: -1 }); until(f, () => who(f) === "down" || who(f) === "ground", 20); expect(who(f)).toBe("down"); });
});

describe("what its camera sees", () => {
  test("it looks at the mark through the dark room, keeps looking while it moves, and the picture says how far it is", () => {
    const m = rig(QUAD, "air", { x: -20, y: 0, z: 12, yaw: Math.PI }, {}, PLACE), s = m.state; m.run.steer!({ "look-up": -1 }); m.run.go(.5); m.run.steer!({}); m.run.go(.1); expect(now(m).distance).toBeWithin(5, 60); m.run.set({ lock: "on" }); const at = s.lock!; m.run.steer!({ aside: .3, turn: .3 }); m.run.go(8);
    const c = now(m), far = Math.hypot(at[0] - s.x, at[1] - s.y, at[2] - s.z - m.plan.half); expect(c.distance).toBeWithin(far - .7, far + .7); m.run.set({ picture: "on" }); expect(said(m)).toContain("Picture 1: "); expect(s.set.picture).toBe("off");
    m.run.steer!({ "look-up": 1 }); m.run.go(6); expect(s.set.lock).toBe("off"); expect(now(m).distance).toBeGreaterThan(1e4); expect(m.run.cannot!("lock", "on")).toBe("nothing there");
  });
  test("a line of sight stops at the first thing it meets, and runs past what is beside it", () => { const eye: Point = [ROOM.x + 20, ROOM.y, 1.4]; expect(sight(eye, [-1, 0, 0], PLACE, PLACE.solids, 500)).toMatchObject({ is: "mark" }); expect(sight([eye[0], eye[1], 2.5], [-1, 0, 0], PLACE, PLACE.solids, 500)).toMatchObject({ is: "room" }); expect(sight([0, 0, 2], [0, 1, 0], PLACE, PLACE.solids, 500)).toMatchObject({ is: "ground" }); expect(sight([0, 0, 30], [0, 1, 0], PLACE, PLACE.solids, 500)).toBeUndefined(); });
});
