// The runs of both ground vehicles: held against their sheets of facts (a check of the code, not of the world), against plain mechanics, and against the place they drive in.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, convert, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { high, PLACE, type Where } from "../practice-place.ts";
import { KINDS, STEP } from "./model.ts";
import { carrier, scout } from "./rows.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const G = 9.81, DEG = 180 / Math.PI, lib = read([import.meta.dir + "/..", COMMON]), own = facts(lib, lib.comps.get("ground")!);
const made = (id: string, way: typeof carrier) => { const c = card(lib, id, ""); return { id, ...way, card: c, values: simulationValues(way.simulation, c, own, lib.words) }; };
const C = made("supply-ground-vehicle", carrier), S = made("scout-ground-vehicle", scout), BOTH = [C, S] as const; type Made = typeof C; type Rig = ReturnType<Made["open"]>;
const says = (m: Made, name: string) => m.card.facts.find((f) => f.name === name)!, fact = (m: Made, name: string, unit: string) => convert(lib.words, says(m, name).value as number, says(m, name).unit ?? "1", unit) as number;
const now = (m: Rig) => m.run.read() as Record<string, number>, said = (m: Rig) => m.run.notes().map((n) => n.text).join(" "), state = (m: Rig) => m.run.settings.flying;
/** Ground of one shape with nothing on it; level; rising to the east, and to the north. */
const shape = (high: Where["high"]): Where => ({ high, solids: [] }), level = shape(() => 0), east = (a: number) => shape((x) => x * Math.tan(a / DEG)), north = (a: number) => shape((_, y) => y * Math.tan(a / DEG));
/** On ground of our own it begins 24 m east of home and heads east; no fence unless one is asked for. */
const on = (m: Made, where: Where = level, set: Record<string, string> = {}, more: Values = { fence: 1e6 }) => { const g = m.open({ ...m.values, ...more }, "bank", where); g.run.set(set); return g; };
const hold = (m: Rig, levers: Record<string, number>, seconds: number) => { m.run.steer!(levers); m.run.go(seconds); return m; };

describe("rows against their sheets", () => {
  for (const m of BOTH) test(m.id, () => {
    const words = { link: "when-link-lost", low: "when-battery-low", critical: "when-battery-critical", position: "when-position-lost", fence: "when-fence" } as const;
    expect(Object.fromEntries(Object.entries(words).map(([k, name]) => [k, says(m, name).value as string]))).toEqual({ ...m.row.when });
    const flips = m.simulation.settings.find((s) => s.id === "flippers"); if (m.row.flippers) expect(flips!.options.filter((o) => o.id !== "lever").map((o) => o.label)).toEqual(says(m, "flipper-presets").value as unknown as string[]); else expect(flips).toBeUndefined();
    for (const l of m.row.loads) { const kg = m.values["load:" + l.id] as number, most = m.values.payload as number; if (l.heavy) expect(kg).toBeGreaterThan(most); else expect(kg).toBeLessThanOrEqual(most); }
    // no key or button twice, and none that the page keeps for itself; no joint and no reading twice
    const by = [...m.simulation.settings.map((s) => [...new Set(s.options.flatMap((o) => o.by ?? []))]), ...m.simulation.controls!.map((c) => c.by.flat())].flat(), joints = m.simulation.readings.flatMap((r) => r.joint ?? []), ids = m.simulation.readings.map((r) => r.id);
    expect(by.filter((k, i) => by.indexOf(k) !== i)).toEqual([]); expect(by.filter((k) => ["Enter", "KeyC", "KeyM", "button8", "button9", "button14", "button15"].includes(k))).toEqual([]);
    expect(new Set(joints).size).toBe(joints.length); expect(new Set(ids).size).toBe(ids.length); for (const j of [m.row.sides.left, m.row.sides.right, m.row.camera.pan, m.row.camera.tilt, m.row.mast?.joint, m.row.flippers]) if (j) expect(joints).toContain(j);
  });
  test("every reading has a value inside its scale, from every start, before the first step and after it", () => {
    for (const m of BOTH) for (const { id } of m.simulation.starts) { const g = m.open(m.values, id); for (let i = 0; i < 2; i++) { const q = g.run.read(); expect(m.simulation.readings.filter((r) => [q[r.id]].flat().some((x) => !Number.isFinite(x) || (r.id !== "distance" && ((x as number) < r.from - 1e-6 || (x as number) > (r.end ?? r.to) + 1e-6)))).map((r) => `${id}: ${r.id} ${q[r.id]}`)).toEqual([]); g.run.go(STEP); } }
  });
  test("values that cannot be are refused, each with its reason", () => {
    expect(() => C.open({ ...C.values, base: 5 }, "pad")).toThrow("cannot turn by its two sides"); expect(() => S.open({ ...S.values, heights: [.5, .3] }, "pad")).toThrow("mass-height has to rise"); expect(() => C.open({ ...C.values, critical: 40 }, "pad")).toThrow("battery-critical"); expect(() => C.open({ ...C.values, grips: [.8, .6] }, "pad")).toThrow("ground-grip"); expect(() => C.open({ ...C.values, mass: undefined as unknown as number }, "pad")).toThrow("mass");
  });
});

describe("as far, as fast and as steep as the sheets say", () => {
  /** How far a full battery takes it until it stops by itself at a tenth, as the sheets reckon: from two kilometres at the pace it keeps by itself. And how far it says so itself, there and back. */
  const range = (m: Made, ground: string, load: string) => { const g = on(m, level, { ground, load }), v = m.values.alone as number, used = g.state.used, x = g.state.x, may = (m.values.energy as number) * (1 - (m.values.critical as number) / 100), told = 2 * now(g).farther!; expect(g.run.settings.load).toBe(load); expect(may / fact(m, "usable-energy", "J")).toBeWithin(.99, 1.01); g.run.to(1e5, g.state.y, 0, v); g.run.go(2000 / v); return [may / (g.state.used - used) * (g.state.x - x) / 1000, told]; };
  for (const [m, name, ground, load] of [[C, "range-empty", "gravel", "none"], [C, "range-loaded", "gravel", "full"], [C, "range-rough", "field", "rough"], [S, "range-empty", "gravel", "none"], [S, "range-rough", "field", "none"]] as const) test(`${m.id}: ${name}`, () => {
    // the loads stand beside the pad: it takes them there
    const wanted = fact(m, name, "km"); for (const is of range({ ...m, values: { ...m.values, reach: 100 } }, ground, load)) expect(Math.abs(is / wanted - 1)).toBeLessThan(.05);
  });
  for (const m of BOTH) {
    test(`${m.id}: top speed, stopping distance, slow gear`, () => {
      const top = fact(m, "top-speed", "km/h"), g = hold(on(m), { ahead: 1 }, 15); expect(now(g).speed).toBeCloseTo(top, 1); const x = g.state.x; hold(g, {}, 6); expect(now(g).speed).toBe(0); expect((g.state.x - x) / fact(m, "stopping-distance", "m")).toBeWithin(.95, 1.05);
      const before = g.run.notes().length; g.run.set({ slow: "on" }); expect(g.run.notes().slice(before).map((n) => n.text)).toEqual([`Slow gear: ${(top / 10).toFixed(1)} km/h at most.`]); g.run.set({ slow: "on" }); expect(g.run.notes().length).toBe(before + 1); hold(g, { ahead: 1 }, 5); expect(now(g).speed).toBeCloseTo(top / 10, 1);
    });
    test(`${m.id}: climbs its steepest slope with all it may carry, and not one that is 5 degrees steeper`, () => {
      const steep = fact(m, "slope", "deg"), load = m.row.loads.filter((l) => !l.heavy).at(-1)!.id, far = { fence: 1e6, reach: 100 }, up = (a: number) => hold(on(m, east(a), { ground: "road", load, ...(m.row.flippers ? { flippers: "climb" } : {}) }, far), {}, 4);
      const g = hold(up(steep), { ahead: 1 }, 10); expect(now(g).carries).toBeGreaterThan(0); expect(now(g).speed).toBeGreaterThan(1.5); expect(now(g).tips).toBeLessThan(100); hold(g, {}, 5); const x = g.state.x; hold(g, {}, 60); expect(g.state.x).toBeCloseTo(x, 6);
      const no = up(steep + 5), from = no.state.x; hold(no, { ahead: 1 }, 5); expect(no.state.x - from).toBeLessThan(.1); expect(said(no)).toMatch(/Too high or too steep|Its wheels slip/);
    });
    test(`${m.id}: 100 m up cost its weight times the height, beyond what the way costs on the level`, () => {
      const v = m.values.alone as number, go = (where: Where) => { const g = on(m, where), from = g.state.z; g.run.to(1e5, g.state.y, 0, v); g.run.go(100 / Math.sin(10 / DEG) / v); return { used: g.state.used, up: g.state.z - from }; }, a = go(level), b = go(east(10)), lift = (m.values.mass as number) * G * b.up;
      expect(b.up).toBeWithin(95, 105); expect((b.used - a.used) * (m.values.gives as number) / lift).toBeWithin(.97, 1.03); expect(b.used).toBeGreaterThan(lift);
    });
  }
});

describe("two sides, and what the ground leaves them", () => {
  for (const m of BOTH) {
    test(`${m.id}: turns on the spot, also on mud, and its sides run against each other`, () => { for (const ground of ["gravel", "mud"]) { const g = hold(on(m, level, { ground }), { turn: 1 }, 5); expect(g.state.yaw * DEG).toBeWithin(150, 181); expect(Math.hypot(g.state.x - 24, g.state.y + 40)).toBeLessThan(.01); expect(Math.sign(g.state.left) * Math.sign(g.state.right)).toBeLessThan(1); expect(now(g).power).toBeGreaterThan((m.values.standby as number) / 1000); } });
    test(`${m.id}: cannot turn on the spot where a slope takes the grip, but can while it drives`, () => {
      const still = hold(on(m, east(27)), { turn: 1 }, 5); expect(Math.abs(still.state.yaw) * DEG).toBeLessThan(2); expect(said(still)).toContain("It cannot turn here");
      const goes = hold(on(m, east(20)), { ahead: 1, turn: .3 }, 4); expect(goes.state.yaw * DEG).toBeGreaterThan(5);
    });
    test(`${m.id}: slides back on a slope of mud, and says so`, () => { const g = hold(on(m, east(18), { ground: "mud" }), { ahead: 1 }, 3); expect(g.state.v).toBeLessThan(0); expect(said(g)).toContain("Its wheels slip"); });
  }
  test("a step is climbed up to the height on the sheet; with the flippers back by less", () => {
    const step = (h: number) => shape((x) => x > 30 ? h : 0), up = (m: Made, h: number, set = {}) => { const g = hold(on(m, step(h), set), {}, 4); g.run.to(36, -40, 0, 1); g.run.go(20); return g.state.z; };
    expect(up(C, .24)).toBeCloseTo(.24, 2); expect(up(C, .3)).toBeLessThan(.01); expect(up(S, .29, { flippers: "climb" })).toBeCloseTo(.29, 2); expect(up(S, .24)).toBeLessThan(.01); expect(up(S, .35, { flippers: "climb" })).toBeLessThan(.01);
  });
  test("it tips where half its track is less than its weight leans over: the scout with its mast up sooner than with it down", () => {
    const lean = (a: number, up: boolean) => { const g = on(S, north(a)); if (up) Object.assign(g.state, { mast: 1.65, set: { ...g.state.set, mast: "up" } }); g.run.go(3); return g; };
    expect(state(lean(30, false))).toBe("hold"); const g = lean(30, true); expect(state(g)).toBe("down"); expect(g.state.roll * DEG).toBeCloseTo(90, 0); expect(said(g)).toContain("tipped over"); expect(g.run.cannot("flying", "hand")).toBe("it is down"); const { x, y } = g.state; hold(g, { ahead: 1, turn: 1 }, 5); expect([g.state.x, g.state.y]).toEqual([x, y]);
    expect(said(lean(22, false))).toContain("Too steep to drive along: 20 degrees"); expect(state(lean(36, false))).toBe("down");
  });
});

describe("mast, camera and loads", () => {
  test("the mast goes up in the time on the sheet, and then it creeps; not on a slope, not with a load", () => {
    const g = on(S); g.run.set({ mast: "up" }); g.run.go(fact(S, "mast-time", "s") / 2); expect(now(g)["mast-out"]).toBeCloseTo(.825, 1); g.run.go(12); expect(now(g)["mast-out"]).toBeCloseTo(1.65, 3); expect(now(g)["mast-tube"]).toBeCloseTo(.55, 3); hold(g, { ahead: 1 }, 5); expect(now(g).speed).toBeCloseTo(2, 1); hold(g, {}, 2);
    expect(g.run.cannot("load", "case")).toBe("the mast is up"); expect(on(S, east(12)).run.cannot("mast", "up")).toBe("too steep here"); const pad = S.open(S.values, "loaded"); expect(pad.run.cannot("mast", "up")).toBe("not with a load");
  });
  test("the higher the mast, the farther it looks at the same angle", () => { const g = on(S); g.state.tilt = -.2; expect(now(g).distance).toBeCloseTo(1.35 / Math.sin(.2), 1); g.state.mast = 1.65; expect(now(g).distance).toBeCloseTo(3 / Math.sin(.2), 1); });
  test("a load comes on beside the pad, is refused where it is too heavy, and stands beside the machine when it is off", () => {
    const g = C.open(C.values, "pad"), thing = () => g.run.world!().things.find((t) => t.id === "load-full"); expect(g.run.cannot("load", "heavy")).toBe("too heavy"); expect(thing()!.at.x).toBe(5); g.run.set({ load: "full" }); expect(now(g).carries).toBe(1000); expect(thing()).toBeUndefined();
    hold(g, { ahead: 1 }, 3); expect(g.run.cannot("load", "none")).toBe("it is moving"); hold(g, {}, 4); g.run.set({ load: "none" }); expect(now(g).carries).toBe(0); expect(Math.hypot(thing()!.at.x - g.state.x, thing()!.at.y - g.state.y)).toBeWithin(1.2, 3); g.run.go(1); hold(g, { ahead: -1 }, 2); expect(g.state.v).toBeLessThan(-1);
    const rough = C.open(C.values, "pad"); rough.run.set({ ground: "field" }); expect(rough.run.cannot("load", "full")).toBe("too heavy for this ground"); expect(rough.run.cannot("load", "rough")).toBeUndefined(); const soft = C.open(C.values, "loaded"); soft.run.set({ ground: "mud" }); soft.run.go(1); expect(said(soft)).toContain("Too much load for this ground: 750 kg");
  });
});

describe("by itself", () => {
  for (const m of BOTH) {
    test(`${m.id}: told to stand while a lever is still moved, it stops and stands until a lever is moved anew`, () => {
      const g = hold(m.open(m.values, "pad"), { ahead: 1 }, 2); expect(state(g)).toBe("hand"); g.run.set({ flying: "hold" }); g.run.go(4); expect(state(g)).toBe("hold"); expect(now(g).speed).toBe(0);
      hold(g, {}, .1); expect(state(g)).toBe("hold"); hold(g, { ahead: 1 }, 1); expect(state(g)).toBe("hand"); expect(now(g).speed).toBeGreaterThan(0);
    });
    test(`${m.id}: link lost: it brakes, waits a minute, goes back the way it came, and stays there until the link is back`, () => {
      const g = hold(m.open(m.values, "bank"), { ahead: 1 }, 2); expect(state(g)).toBe("hand"); g.run.set({ link: "lost" }); g.run.go(4); expect(state(g)).toBe("hold"); expect(now(g).speed).toBe(0); expect(now(g).ahead).toBe(0); expect(now(g)["acts-in"]).toBeWithin(55, 57); expect(g.run.cannot("flying", "hand")).toBe("the link is lost");
      const x = g.state.x; g.run.go(55); expect(g.state.x).toBe(x); g.run.go(3); expect(state(g)).toBe("own-track"); g.run.go(150); expect(Math.hypot(g.state.x, g.state.y)).toBeLessThan(3); expect(now(g).speed).toBe(0); expect(state(g)).toBe("own-track"); g.run.set({ link: "on" }); g.run.steer!({}); g.run.go(1); expect(state(g)).toBe("hold");
    });
    test(`${m.id}: from beyond the ditch it comes back over the crossing, and never touches anything`, () => { const g = m.open(m.values, "far"); g.run.go(1); expect(said(g)).toContain("Battery low"); g.run.set({ flying: "own-track" }); let low = 0; for (let i = 0; i < 300 && state(g) === "own-track"; i++) { g.run.go(.5); low = Math.min(low, g.state.z); } expect(Math.hypot(g.state.x, g.state.y)).toBeLessThan(3); expect(state(g)).toBe("hold"); expect(low).toBeGreaterThan(-.05); expect(said(g)).not.toContain("touches"); expect(said(g)).toContain("It is back where its track began."); });
    test(`${m.id}: battery nearly empty: it stops for good, whatever is asked of it`, () => { const g = hold(on(m), { ahead: 1 }, 4); g.state.used = .901 * (m.values.energy as number); g.run.go(5); expect(state(g)).toBe("stop"); expect(now(g).speed).toBe(0); expect(g.run.cannot("flying", "hand")).toBe("battery nearly empty"); g.run.set({ flying: "hand" }); hold(g, { ahead: 1 }, 5); expect(now(g).speed).toBe(0); });
    test(`${m.id}: position lost: it slows down, does not know the way back, and says between what and what it could be`, () => { const g = hold(on(m), { ahead: 1 }, 8); g.run.set({ position: "lost" }); g.run.go(5); expect(now(g).speed).toBeCloseTo(5, 1); const q = g.run.read(); expect(q.home).toEqual([0, 300]); expect(q["turn-back"]).toEqual([0, 600]); expect(g.run.cannot("flying", "own-track")).toBe("it does not know where it is"); g.run.set({ link: "lost" }); g.run.go(70); expect(state(g)).toBe("hold"); expect(now(g).speed).toBe(0); });
    test(`${m.id}: never passes its fence, straight or weaving, and not either when it turns into it at full speed`, () => {
      const fence = m.values.fence as number, far = (g: Rig, turn: (t: number) => number, seconds: number) => { let most = 0; for (let t = 0; t < seconds; t += .1) { hold(g, { ahead: 1, turn: turn(t) }, .1); most = Math.max(most, Math.abs(g.state.x), Math.abs(g.state.y)); } return most; }, none = { fence };
      // outwards from 20 m beside the pad, for the loads stand next to it
      for (const yaw of [0, .6, Math.PI / 4, 2, -2.5]) { const g = on(m, level, {}, none); Object.assign(g.state, { x: 20 * Math.cos(yaw), y: 20 * Math.sin(yaw), yaw }); expect(far(g, () => 0, 90)).toBeWithin(fence - 4, fence - 2.5); } const w = on(m, level, {}, none); Object.assign(w.state, { x: 20, y: 20 }); expect(far(w, (t) => Math.sin(t / 3), 200)).toBeWithin(fence - 4, fence);
      const g = on(m, level, {}, none); Object.assign(g.state, { x: 0, y: fence - 3.1, yaw: 0, v: m.values.top as number }); expect(far(g, () => 1, 3)).toBeLessThan(fence); expect(said(g)).toContain("At the fence"); hold(g, { ahead: -1 }, 3); expect(g.state.y).toBeLessThan(fence - 3);
    });
  }
  test("the mast comes down before it drives back", () => { const g = S.open(S.values, "far"); Object.assign(g.state, { mast: 1.65, set: { ...g.state.set, mast: "up", flying: "own-track" } }); const x = g.state.x; g.run.go(10); expect(g.state.x).toBe(x); g.run.go(30); expect(g.state.mast).toBe(0); expect(Math.abs(g.state.x - x)).toBeGreaterThan(5); });
});

describe("in the practice place", () => {
  const at = (m: Made, x: number, y: number, yaw: number) => { const g = m.open(m.values, "pad"); Object.assign(g.state, { x, y, yaw, z: high(x, y) }); g.run.go(STEP); return g; };
  test("the ditch stops it, the crossing lets it over", () => { for (const m of BOTH) { const g = hold(at(m, -15, 10, Math.PI), { ahead: .4 }, 25); expect(g.state.x).toBeWithin(-26, -23); expect(said(g)).toContain("Too high or too steep"); const o = m.open(m.values, "pad"); o.run.to(-40, 0, 0, 2); o.run.go(40); expect(o.state.x).toBeCloseTo(-40, 0); } });
  test("the carrier, longer than the ditch is wide at its bottom, backs out of it again", () => { const g = hold(at(C, -15, 10, Math.PI), { ahead: .4 }, 25); hold(g, { ahead: -.4 }, 10); expect(g.state.x).toBeGreaterThan(-18); });
  test("nobody drives up the ridge, from either side", () => { for (const m of BOTH) for (const [y, yaw] of [[35, Math.PI / 2], [90, -Math.PI / 2]] as const) { const g = hold(at(m, 0, y, yaw), { ahead: .5 }, 20); expect(g.state.z).toBeLessThan(.5); expect(said(g)).toContain("Too high or too steep"); } });
  test("over the bank by its mild side; its steep one stops the carrier", () => { for (const m of BOTH) { const g = m.open(m.values, "bank"); g.run.to(50, -40, 0, 1.5); g.run.go(40); expect(g.state.z).toBeCloseTo(4, 1); } const g = hold(at(C, 66, -40, Math.PI), { ahead: .3 }, 15); expect(g.state.z).toBeLessThan(1); });
  test("it stops at the lorry, and can back off", () => { for (const m of BOTH) { const g = hold(at(m, 0, -10, 0), { ahead: .5 }, 15), side = 12 - 3.02 - (m.values.length as number) / 2; expect(g.state.x).toBeWithin(side - .2, side + .001); expect(said(g)).toContain("It touches: lorry."); hold(g, { ahead: -.5 }, 4); expect(g.state.x).toBeLessThan(side - 1); } });
});

describe("the record", () => {
  const drive = (g: Rig, by: number) => { g.run.steer!({ ahead: 1, turn: .2 }); for (let i = 0; i < Math.round(10 / by); i++) g.run.go(by); return { ...g.state, due: 0 }; };
  test("ten seconds at once, or in a thousand pieces: the same to the last number", () => { for (const m of BOTH) expect(drive(m.open(m.values, "bank"), .01)).toEqual(drive(m.open(m.values, "bank"), 10)); });
  test("it is plain, and a run goes on from a copy of it", () => { for (const m of BOTH) { const g = m.open(m.values, "bank"); hold(g, { ahead: 1 }, 5); const copy = m.open(m.values, "bank", PLACE, JSON.parse(JSON.stringify(g.state))); g.run.go(5); copy.run.go(5); expect(JSON.parse(JSON.stringify(copy.state))).toEqual(JSON.parse(JSON.stringify(g.state))); } });
  test("40 m below the sea and 900 above it drives the same", () => {
    for (const m of BOTH) { const [a, b] = [-40, 900].map((up) => { const g = m.open(m.values, "bank", { high: (x, y) => high(x, y) + up, solids: PLACE.solids.map((s) => ({ ...s, lo: s.lo + up, hi: s.hi + up })) }); drive(g, .1); return g.state; }); for (const k of ["x", "y", "yaw", "v", "used"] as const) expect(b![k] / a![k]).toBeCloseTo(1, 6); }
  });
  test("what many at once cost: printed, not judged", () => {
    for (const many of [30, 100]) {
      const all = Array.from({ length: many }, (_, i) => BOTH[i % 2]!).map((m) => m.open(m.values, "pad")), t = performance.now(); for (let s = 0; s < 60; s++) all.forEach((g, i) => { if (s % 10 === 0) g.run.to(20 * Math.cos(i + s), 20 * Math.sin(i + s), 0, 3); g.run.go(1); });
      console.log(`${many} ground vehicles: ten minutes take ${((performance.now() - t) / 100).toFixed(1)} s (a minute was run); ${KINDS.length} kinds of ground`);
    }
  });
});
