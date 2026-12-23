// People on foot: they walk, cross where a footway crosses, let cars pass that cannot stop, and are never driven into; the cars get by as well.
import { expect, test } from "bun:test";
import { addRoads, network, people, street, type FootLine, type Row, type Stretch, type Walking, type XY } from "../src/index.ts";

const name = (p: XY) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
const foot = (id: number, kind: FootLine["kind"], ...line: XY[]): FootLine => ({ id: [id, 0], a: name(line[0]!), b: name(line.at(-1)!), line, kind, wide: kind === "path" ? 2 : 6, drawn: kind === "road" ? 0 : 1 });
/** A street 300 m long, east to west, with a footway on both sides and a crossing in its middle; the whole lies in the square 0/0. */
const Y = 500, cross: XY = [500, Y], lines: FootLine[] = [
  foot(1, "road", [350, Y], cross), foot(2, "road", cross, [650, Y]), foot(3, "path", [440, Y + 6], [500, Y + 6]), foot(4, "path", [500, Y + 6], [560, Y + 6]), foot(5, "path", [440, Y - 6], [500, Y - 6]), foot(6, "path", [500, Y - 6], [560, Y - 6]),
  foot(7, "path", [500, Y + 6], cross), foot(8, "path", cross, [500, Y - 6])];
const stretch = (id: number, a: XY, b: XY): Stretch => ({ id: [id], a: name(a), b: name(b), line: [a, b], kind: "tertiary", oneway: 0, round: false, level: 0 });

/** Ten minutes of both together: everybody after every step is shown to `look`. */
function run(most: number, perKm: number, cars: number, look: (walking: Walking[], rows: readonly Row[], step: number) => void, steps = 6000) {
  const R = network(); addRoads(R, { nodes: [name([350, Y]), name(cross), name([650, Y])], roads: [stretch(1, [350, Y], cross), stretch(2, cross, [650, Y])] });
  const S = street.begin({ roads: R, seed: "people", cars, things: [] }), E = people({ seed: "people", most, perKm }); E.fill("0/0", lines); E.wake({ east: 500, north: Y, radius: 100 });
  let rows: readonly Row[] = []; for (let k = 0; k < steps; k++) { const w = E.step(rows.map(([, at, [speed = 0]]) => ({ at, speed }))); rows = S.step([], E.boxes()).rows; look(w, rows, k); } return E;
}

test("people cross at the crossing, no car touches one, and the cars get by", () => {
  const side = new Map<string, number>(), passed = new Map<string, number>(); let over = 0, cars = 0, nearest = 99, off = 0;
  run(12, 60, 5, (walking, rows) => {
    for (const w of walking) {
      const dy = w.at.north - Y; if (Math.abs(dy) < 3 && Math.abs(w.at.east - 500) > 2) off++;
      if (Math.abs(dy) > 4) { const s = Math.sign(dy), was = side.get(w.id); if (was && was !== s) over++; side.set(w.id, s); }
      for (const [, at] of rows) { const u = w.at.east - at.east, v = w.at.north - at.north, along = Math.abs(u * Math.cos(at.yaw) + v * Math.sin(at.yaw)), beside = Math.abs(v * Math.cos(at.yaw) - u * Math.sin(at.yaw)); nearest = Math.min(nearest, Math.max(along - 2.25, beside - 0.9)); }
    }
    for (const [id, at] of rows) { const s = Math.sign(at.east - 500), was = passed.get(id); if (was && was !== s) cars++; passed.set(id, s); }
  });
  console.log(`ten minutes: ${over} times over the road, ${cars} cars past, nobody nearer to a car than ${nearest.toFixed(2)} m`);
  expect(off).toBe(0); expect(over).toBeGreaterThan(20); expect(cars).toBeGreaterThan(60); expect(nearest).toBeGreaterThan(0.2);
});
test("nobody stands for long, and nobody walks through another", () => {
  const still = new Map<string, number>(); let longest = 0, through = 0;
  run(12, 60, 5, (walking) => {
    for (const w of walking) { const s = w.speed < 0.1 ? (still.get(w.id) ?? 0) + 0.1 : 0; still.set(w.id, s); longest = Math.max(longest, s); }
    for (const a of walking) for (const b of walking) if (a.id < b.id && Math.hypot(a.at.east - b.at.east, a.at.north - b.at.north) < 0.25) through++;
  });
  console.log(`the longest stand ${longest.toFixed(1)} s, ${through} steps with two closer than 25 cm`); expect(longest).toBeLessThan(45); expect(through).toBeLessThan(120);
});
test("about a place where somebody begins to look there are people at once, and none comes or goes in sight of another who looks", () => {
  // two footways of 400 m, 700 m apart; the second is looked at later
  const E = people({ seed: "two", most: 60, perKm: 40 }); E.fill("0/0", [foot(1, "path", [100, 100], [100, 500]), foot(2, "path", [800, 100], [800, 500])]); const one = { east: 100, north: 300, radius: 150 }, two = { east: 800, north: 300, radius: 150 }, near = (g: typeof one, w: Walking[], r = 200) => w.filter((p) => Math.hypot(p.at.east - g.east, p.at.north - g.north) < r).map((p) => p.id);
  E.wake(one); let w: Walking[] = []; for (let k = 0; k < 100; k++) w = E.step([]); expect(near(one, w).length).toBeGreaterThan(6); expect(near(two, w)).toEqual([]);
  let was = new Set(near(one, w, 80)); E.wake([one, two]); for (let k = 0; k < 30; k++) w = E.step([]); expect(near(two, w).length).toBeGreaterThan(6);
  for (let k = 0; k < 600; k++) { w = E.step([]); const now = near(one, w, 80); if (k % 2 === 0) for (const id of now) if (!was.has(id)) { const p = w.find((q) => q.id === id)!; expect(Math.hypot(p.at.east - one.east, p.at.north - one.north)).toBeGreaterThan(75); } was = new Set(now); }
  E.wake([two]); for (let k = 0; k < 20; k++) w = E.step([]); expect(near(one, w)).toEqual([]); expect(near(two, w).length).toBeGreaterThan(6); E.wake([]); for (let k = 0; k < 20; k++) w = E.step([]); expect(w).toEqual([]);
});
test("nobody steps before a vehicle that stops for nobody, also when it comes round a corner", () => {
  // an ambulance drives east through the crossing at 15 m/s every 27 s; it is told with its way, bent 80 m before the crossing
  const E = people({ seed: "blue", most: 24, perKm: 120 }); E.fill("0/0", lines); E.wake({ east: 500, north: Y, radius: 100 }); const way: XY[] = [[420, Y - 100], [420, Y], [650, Y]], at = (s: number) => s < 100 ? { east: 420, north: Y - 100 + s, yaw: Math.PI / 2 } : { east: 320 + s, north: Y, yaw: 0 }, on = new Set<string>(); let early = 0, over = 0;
  for (let k = 0; k < 9000; k++) {
    const s = k * 1.5 % 400, there = s < 330, here = at(s), rest: XY[] = [[here.east, here.north], ...way.slice(s < 100 ? 1 : 2)], left = (180 - s) / 15;
    for (const p of E.step(there ? [{ at: here, speed: 15, half: 3, way: rest }] : [])) { if (Math.abs(p.at.north - Y) > 3) on.delete(p.id); else if (!on.has(p.id)) { on.add(p.id); over++; if (left > 0 && left < 6) early++; } }
  }
  console.log(`${over} times over the road, ${early} of them close before it`); expect(early).toBe(0); expect(over).toBeGreaterThan(20);
});
test("the same seed gives the same people", () => { const all = [0, 1].map(() => { let last = ""; run(12, 60, 5, (w, _, k) => { if (k === 1499) last = JSON.stringify(w); }, 1500); return last; }); expect(all[0]!.length).toBeGreaterThan(100); expect(all[0]).toBe(all[1]!); });
test("along a street without a footway people keep to its edge, and go round its end", () => {
  const E = people({ seed: "edge", most: 8, perKm: 80 }); E.fill("0/0", [foot(1, "street", [450, Y], [500, Y]), foot(2, "street", [500, Y], [560, Y]), foot(3, "street", [500, Y], [500, 560])]); E.wake({ east: 500, north: Y, radius: 100 });
  let on = 0, all = 0; const turned = new Set<string>(); for (let k = 0; k < 6000; k++) for (const w of E.step([])) { all++; const d = Math.min(w.at.east < 560 && w.at.east > 450 ? Math.abs(w.at.north - Y) : 9, w.at.north > Y ? Math.abs(w.at.east - 500) : 9); if (d < 2.9) on++; if (w.at.north > 520) turned.add(w.id); }
  console.log(`${(100 * on / all).toFixed(1)} % of the time on the road itself, ${turned.size} went into the side street`); expect(on / all).toBeLessThan(0.15); expect(turned.size).toBeGreaterThan(0);
});
test("a street with a footway beside it is left to the footway, and people stop where the map has not come", () => {
  const E = people({ seed: "x", most: 8, perKm: 80 }); E.fill("0/0", [foot(1, "street", [900, Y], [1080, Y]), foot(2, "path", [900, Y + 5], [1080, Y + 5])]); E.wake({ east: 960, north: Y, radius: 100 });
  let far = 0; for (let k = 0; k < 6000; k++) for (const w of E.step([])) { expect(Math.abs(w.at.north - Y - 5)).toBeLessThan(1.5); far = Math.max(far, w.at.east); } expect(E.many).toBeGreaterThan(0); expect(far).toBeLessThanOrEqual(1080);
});
test("a car steered by hand stops before somebody on foot, beside the road too; one on its lane drives past them", () => {
  const drive = (steer: number, foot: "road" | "beside" | "next" | undefined, on: XY) => {
    const R = network(); addRoads(R, { nodes: [name([0, 0]), name([400, 0])], roads: [stretch(1, [0, 0], [400, 0])] });
    const S = street.begin({ roads: R, seed: "hand", cars: 0, things: [{ id: "me", at: { east: 100, north: -1.5, yaw: 0 }, length: 5, width: 2 }] }); let at = { east: 0, north: 0, yaw: 0 };
    for (let k = 0; k < 300; k++) at = S.step([{ thing: "me", levers: { steer: k < 6 ? steer : 0, go: 1 } }], foot ? [{ at: { east: on[0], north: on[1], yaw: 0 }, long: 0.6, width: 0.6, speed: 0, foot }] : []).rows[0]![1]; return at;
  };
  // by hand, with nobody there: a point it comes past; then somebody on foot stands there
  const free = drive(-0.5, undefined, [0, 0]), way = Math.atan2(free.north + 1.5, free.east - 100), there: XY = [100 + 40 * Math.cos(way), -1.5 + 40 * Math.sin(way)]; expect(Math.hypot(free.east - 100, free.north + 1.5)).toBeGreaterThan(60);
  for (const foot of ["road", "beside"] as const) { const at = drive(-0.5, foot, there), d = Math.hypot(at.east - there[0], at.north - there[1]); expect(d).toBeGreaterThan(2.7); expect(d).toBeLessThan(5); }
  expect(drive(-0.5, "next", there)).toEqual(free); expect(drive(0, "beside", [140, -3.4]).east).toBeGreaterThan(200);
});
test("a car across the footway is walked round, not through", () => {
  const E = people({ seed: "round", most: 8, perKm: 80 }), car = { at: { east: 500, north: Y, yaw: Math.PI / 2 }, long: 4.6, width: 1.9, speed: 0 }; E.fill("0/0", [foot(1, "path", [420, Y], [580, Y])]); E.wake({ east: 500, north: Y, radius: 100 });
  const side = new Map<string, number>(); let past = 0, inside = 0; for (let k = 0; k < 6000; k++) for (const w of E.step([], [car])) { const u = w.at.east - 500, s = Math.sign(u); if (k > 100 && Math.abs(u) < 0.95 && Math.abs(w.at.north - Y) < 2.3) inside++; if (Math.abs(u) > 2) { if (side.get(w.id) === -s) past++; side.set(w.id, s); } }
  console.log(`${past} times past the car, ${inside} steps inside it`); expect(past).toBeGreaterThan(10); expect(inside).toBe(0);
});
test("nobody walks where they would come through a wall, whichever square knows of it", () => {
  const E = people({ seed: "wall", most: 10, perKm: 80 }), open = [foot(1, "path", [420, Y], [500, Y]), foot(2, "path", [500, Y], [580, Y])]; E.fill("0/0", [...open, foot(3, "path", [500, Y], [500, 580])]); E.fill("0/1", [{ ...foot(3, "path", [500, Y], [500, 580]), walled: 3 }]); E.wake({ east: 500, north: Y, radius: 100 });
  let along = 0; for (let k = 0; k < 6000; k++) for (const w of E.step([])) { along++; expect(w.at.north).toBeLessThan(Y + 2); } expect(along).toBeGreaterThan(6000);
});
test("a footway drawn across a road without a node of both is a crossing all the same; one under a bridge is not", () => {
  const go = (off: boolean) => {
    const a: XY = [350, Y], b: XY = [650, Y], R = network(); addRoads(R, { nodes: [name(a), name(b)], roads: [stretch(1, a, b)] }); const S = street.begin({ roads: R, seed: "over", cars: 6, things: [] }), E = people({ seed: "over", most: 12, perKm: 200 });
    E.fill("0/0", [{ ...foot(1, "road", a, b), ...(off ? { off: true as const } : {}) }, foot(2, "path", [500, Y - 30], [500, Y + 30]), foot(3, "path", [530, Y - 30], [530, Y]), foot(4, "path", [530, Y], [530, Y + 30])]); E.wake({ east: 500, north: Y, radius: 100 });
    let rows: readonly Row[] = [], on = 0, told = 0, near = 99; for (let k = 0; k < 6000; k++) { const w = E.step(rows.map(([, at, [speed = 0]]) => ({ at, speed }))), boxes = E.boxes(); rows = S.step([], boxes).rows;
      told += boxes.filter((x) => x.foot === "road").length; for (const p of w) { if (Math.abs(p.at.north - Y) < 2.5) on++; for (const [, c] of rows) near = Math.min(near, Math.hypot(Math.max(0, Math.abs(p.at.east - c.east) - 2.25), Math.max(0, Math.abs(p.at.north - c.north) - .95))); } } return { on, told, near };
  };
  const flat = go(false); expect(flat.on).toBeGreaterThan(200); expect(flat.told).toBeGreaterThanOrEqual(flat.on); expect(flat.near).toBeGreaterThan(.5); expect(go(true).told).toBe(0);
});
test("a footway the map draws on the asphalt along a road is walked beside the road", () => {
  const E = people({ seed: "edge", most: 10, perKm: 80 }); E.fill("0/0", [foot(1, "road", [350, Y], [650, Y]), foot(2, "path", [400, Y + 2], [600, Y + 2.4])]); E.wake({ east: 500, north: Y, radius: 100 });
  let near = 99, all = 0; for (let k = 0; k < 3000; k++) for (const p of E.step([])) { all++; near = Math.min(near, p.at.north - Y); } expect(all).toBeGreaterThan(3000); expect(near).toBeGreaterThan(3.1);
  const T = people({ seed: "edge", most: 10, perKm: 80 }); T.fill("0/0", [foot(1, "road", [350, Y], [650, Y]), { ...foot(2, "path", [400, Y + 2], [600, Y + 2.4]), walled: 8 }]); T.wake({ east: 500, north: Y, radius: 100 }); expect(T.step([])).toEqual([]);
});
