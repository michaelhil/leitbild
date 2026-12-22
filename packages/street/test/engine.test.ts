// The street as an engine of a scene: every word answered, and a drive that can be kept and begun again at any moment.
import { expect, test } from "bun:test";
import { roadsOf, street, traffic, onPiece, draw, seedOf, type Begin, type Input, type RoadLine, type Sign, type Stepper, type Traffic, type XY } from "../src/index.ts";

const place = async (name: string) => { const d = await Bun.file(new URL(`../fixtures/${name}-roads.json`, import.meta.url)).json() as { roads: RoadLine[]; signs: Sign[] }; return roadsOf(d.roads, d.signs); };
const line = () => roadsOf([{ line: [[-300, 0], [-100, 0]], kind: "residential" }, { line: [[-100, 0], [100, 0]], kind: "residential" }, { line: [[100, 0], [300, 0]], kind: "residential" }]);
const at = (east: number, north: number, yaw = 0) => ({ east, north, yaw }), AMBULANCE = { length: 6, top: 38 };
const begin = (more: Partial<Begin> = {}): Stepper => street.begin({ roads: line(), seed: "x", cars: 0, things: [{ id: "u", at: at(-250, -1.7), ...AMBULANCE }], ...more });
const go = (S: Stepper, secs: number, first: Input[] = []) => { const outs = [S.step(first, [])]; for (let i = 1; i < secs * 10; i++) outs.push(S.step([], [])); return outs; };

test("kept every 10 s and begun again, a busy drive goes on to the last digit (Halden, 60 cars, ten minutes: blue lights, a hold, a closure with no way round, a turn, levers)", async () => {
  const R = await place("halden"), T0 = traffic({ roads: R, seed: "k", cars: 60 }), P = T0.lanes.pieces, lanes = P.filter((p) => p.kind === "lane" && !R.edges[p.edge]!.minor && p.len > 30);
  const point = (k: number): XY => { const p = lanes[Math.floor(draw(seedOf("where"), k) * lanes.length)]!, q = onPiece(p, p.len / 2); return [q.x, q.y]; };
  const dead = R.edges.find((e) => !e.minor && e.len > 60 && e.rev !== undefined && R.nodes[e.to]!.out.length === 1 && R.nodes[e.to]!.in.length === 1)!, end = onPiece(P[T0.lanes.laneOf[dead.id]!]!, dead.len - 20);
  const said: Record<number, (T: Traffic) => unknown> = {
    0: (T) => { for (const [i, id] of ["blue", "held", "shut", "turns", "hands", "stands"].entries()) T.unit(id, point(i), { len: 6 }); T.send("blue", point(10), { blue: true }); T.send("held", point(11)); T.send("shut", [end.x, end.y]); T.send("turns", point(12)); T.send("hands", point(13)); },
    300: (T) => T.hold("held", 200), 650: (T) => T.close(dead.piece), 1200: (T) => T.levers("hands", { steer: 0.2, go: 0.6 }), 1230: (T) => T.levers("hands"), 1900: (T) => T.hold("turns"), 2150: (T) => T.turnRound("turns"), 2200: (T) => T.go("turns"),
    2600: (T) => T.go("held"), 3000: (T) => T.send("blue", point(20), { blue: true }), 3500: (T) => T.levers("hands", { steer: -0.5, go: 0.4 }), 4100: (T) => T.open(dead.piece), 4500: (T) => T.remove("stands"), 4600: (T) => T.unit("late", point(21)), 5000: (T) => T.send("held", point(22)),
  };
  const straight = traffic({ roads: R, seed: "k", cars: 60 }); let again = traffic({ roads: R, seed: "k", cars: 60 }), differ = 0; const seen = new Set<string>();
  for (let i = 0; i < 6000; i++) {
    said[i]?.(straight); said[i]?.(again); straight.step(); again.step();
    for (const c of straight.cars) { if (c.turning) seen.add("turning"); if (c.free) seen.add("by hand"); if (c.blocked) seen.add("blocked"); if (c.stuck) seen.add("stuck"); if (c.enter !== undefined) seen.add("given"); if (c.hold && c.v === 0) seen.add("held"); if (c.held.some((h) => h.start < c.s - c.half)) seen.add("tail in"); }
    if (i % 100 === 37) { const k = again.kept(); if (k !== straight.kept()) differ++; again = traffic({ roads: R, seed: "k", cars: 0, kept: k }); if (again.kept() !== k) differ++; }
  }
  // (standing blocked and turning round are kept in the next test: here every unit now finds a way round)
  expect(differ).toBe(0); expect([...seen].sort()).toEqual(["by hand", "given", "held", "stuck", "tail in"]);
  expect(() => traffic({ roads: line(), seed: "k", cars: 0, kept: straight.kept() })).toThrow("other roads");
}, 120_000);

test("kept and begun again while it stands blocked with no way round and while it turns round, to the last digit (one road)", () => {
  const R = line(), middle = R.edges.find((e) => Math.abs(e.line[0]![0]) < 101 && Math.abs(e.line.at(-1)![0]) < 101)!.piece;
  const said: Record<number, (T: Traffic) => unknown> = { 0: (T) => { T.unit("u", [-250, -1.7], { len: 6 }); T.send("u", [250, 0]); }, 50: (T) => T.close(middle), 400: (T) => T.turnRound("u"), 700: (T) => T.open(middle) };
  const straight = traffic({ roads: R, seed: "b", cars: 4 }); let again = traffic({ roads: R, seed: "b", cars: 4 }), differ = 0; const seen = new Set<string>();
  for (let i = 0; i < 1500; i++) {
    said[i]?.(straight); said[i]?.(again); straight.step(); again.step();
    const u = straight.car("u")!; if (u.blocked) seen.add("blocked"); if (u.turning) seen.add("turning"); if (u.arrived !== undefined) seen.add("arrived");
    if (i % 7 === 3) { const k = again.kept(); if (k !== straight.kept()) differ++; again = traffic({ roads: R, seed: "b", cars: 0, kept: k }); if (again.kept() !== k) differ++; }
  }
  expect(differ).toBe(0); expect([...seen].sort()).toEqual(["arrived", "blocked", "turning"]);
});

test("a scene steps it: what was born, every word answered, facts once, rows for everybody", () => {
  const S = begin({ cars: 3 }), [o] = go(S, 0.1, [{ key: "1", thing: "u", word: "send", with: { to: [250, 0], blue: true } }, { key: "2", thing: "u", word: "fly" }, { key: "3", thing: "nobody", word: "go" }, { key: "4", thing: "u", word: "send" }, { key: "5", word: "close", with: { at: [0, 400] } }, { key: "6" }]);
  expect(o!.born).toHaveLength(3); expect(o!.rows).toHaveLength(4); expect(o!.facts.map((f) => f.what)).toEqual(["route"]);
  expect(o!.answers.map((a) => a.refused ?? "taken")).toEqual(["taken", 'there is no word "fly"', "there is no vehicle nobody", "where to? `to` is a point", "no road within 15 m", "nothing was said"]);
  const rest = go(S, 60); expect(rest.flatMap((x) => x.born)).toEqual([]); expect(rest.flatMap((x) => x.facts).map((f) => f.what)).toEqual(["arrived"]);
  const u = rest[50]!.rows.find((r) => r[0] === "u")!; expect(u[2]).toHaveLength(street.plays["road-vehicle"].readings.length); expect(u[2][1]).toBe(1);
  expect(S.edited({ id: "u", removed: true })).toBeUndefined(); expect(S.step([], []).rows.map((r) => r[0])).not.toContain("u"); expect(S.edited({ id: "u", removed: true })).toContain("no vehicle");
  expect(S.edited({ id: "v", at: at(100, 1.7, Math.PI), ...AMBULANCE })).toBeUndefined(); const v = S.step([], []).rows.find((r) => r[0] === "v")!; expect(Math.cos(v[1].yaw)).toBeLessThan(-0.9);
});

test("blue lights go on and off while it drives by itself, and it drives faster with them", () => {
  const S = begin(), says = (word: string, w: object = {}) => S.step([{ thing: "u", word, with: { ...w } }], []), row = () => go(S, 12).at(-1)!.rows[0]![2]; says("speed", { kmh: "road" }); const calm = row(); expect(calm[1]).toBe(0);
  expect(says("blue", { on: true }).answers[0]!.refused).toBeUndefined(); const fast = row(); expect(fast[1]).toBe(1); expect(fast[0]!).toBeGreaterThan(calm[0]!); says("blue", { on: false }); expect(row()[1]).toBe(0); expect(says("blue").answers[0]!.refused).toContain("on or off");
});

test("a road closed and opened by a point on it; a stop and a go; a turn round", () => {
  const S = begin(), says = (word: string, w: object = {}) => S.step([{ thing: "u", word, with: { ...w } }], []);
  says("send", { to: [250, 0] }); const shut = says("close", { at: [0, 3], why: "a tree on the road" }); expect(shut.answers[0]!.refused).toBeUndefined();
  const before = go(S, 40); expect(before.at(-1)!.rows[0]![1].east).toBeLessThan(-100); expect([...shut.facts, ...before.flatMap((o) => o.facts)].some((f) => f.because?.includes("a tree on the road"))).toBe(true);
  says("open", { at: [0, 3] }); go(S, 10); says("stop"); const stands = go(S, 10).at(-1)!.rows[0]!; expect(stands[2][0]).toBe(0);
  // turned round, the way to the place sent to goes on to the road's end and back
  expect(says("turn-round").answers[0]!.refused).toBeUndefined(); says("go"); expect(go(S, 180).flatMap((o) => o.facts).some((f) => f.what === "arrived")).toBe(true);
});

test("kept as bytes and begun again through the surface; the cars are not born twice", () => {
  const S = begin({ cars: 5 }); go(S, 30, [{ thing: "u", word: "send", with: { to: [250, 0] } }]); const kept = S.kept(), A = begin({ kept }), a = go(A, 30), b = go(S, 30);
  expect(a[0]!.born).toEqual([]); expect(a.at(-1)!.rows).toEqual(b.at(-1)!.rows); expect(new TextDecoder().decode(A.kept())).toBe(new TextDecoder().decode(S.kept()));
});

test("something else on the road is kept clear of; once it has gone they drive on; at the road's edge it is passed", () => {
  const drive = (north: number, secs: number) => { const S = begin(); S.step([{ thing: "u", word: "send", with: { to: [250, 0] } }], []); let last = -250, near = 99; for (let i = 0; i < secs * 10; i++) { const p = S.step([], [{ at: at(0, north), long: 8, speed: 0 }]).rows[0]![1]; last = p.east; if (Math.abs(last) < 7) near = Math.min(near, Math.abs(p.north - north)); } return { S, last, near }; };
  const blocked = drive(-1.5, 60); expect(blocked.last).toBeLessThan(-6); expect(blocked.last).toBeGreaterThan(-20);
  expect(go(blocked.S, 60).at(-1)!.rows[0]![1].east).toBeGreaterThan(200);
  const past = drive(-3.2, 90); expect(past.last).toBeGreaterThan(200); expect(past.near).toBeGreaterThan(2);
});
