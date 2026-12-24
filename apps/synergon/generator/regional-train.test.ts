// The regional train (assets/electric-regional-train): what its drawing must keep, and what no general check looks at.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { COMMON, read, resolve } from "@shared/components";
import { assemble, loadSpec, paletteOf } from "./assemble.ts";
import type { OutNode } from "./glb.ts";
import { loadParams } from "./params.ts";
import { pair, part } from "../tools/clearance.ts";
import { met } from "../tools/curve.ts";
import type { Vec3 } from "./math.ts";

const dir = join(import.meta.dir, "..", "assets", "electric-regional-train"), spec = loadSpec(join(dir, "spec")), params = loadParams(join(dir, "params"), spec.groups), lib = read([COMMON]);
const list = (key: string) => params.arr(key) as number[][], fact = (name: string) => [resolve(lib, "electric-regional-train", name).value].flat().map((v) => parseFloat(String(v)));

test("the places that the drawing repeats are the component's", () => {
  expect(params.arr("bogie.places")).toEqual(fact("bogie-places")); expect(params.arr("door.places")).toEqual(fact("door-places"));
  expect((params.arr("bogie.driven") as number[]).reduce((a, b) => a + b, 0)).toBe(fact("driven-bogies")[0]!);
});
test("240 seats, none too close to the next, with an aisle between", () => {
  const rows = list("seat.rows"), folding = list("seat.folding"), both = (side: number) => (side ? 1 : 2);
  const cars = [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r[0] === n).reduce((s, r) => s + 2 * r[4]! * both(r[1]!), 0) + folding.filter((r) => r[0] === n).reduce((s, r) => s + r[3]! * both(r[1]!), 0));
  expect(cars).toEqual(fact("seats-by-car")); expect(cars.reduce((a, b) => a + b, 0)).toBe(fact("seats")[0]!);
  expect(folding.reduce((s, r) => s + r[3]! * both(r[1]!), 0)).toBe(fact("folding-seats")[0]!);
  // on each side of each car, from the front: how far one row is from the next, both ways of facing
  for (let car = 1; car <= 5; car++) for (const side of [1, -1]) {
    const all = rows.filter((r) => r[0] === car && (r[1] === 0 || r[1] === side)).flatMap((r) => Array.from({ length: r[4]! }, (_, i) => ({ at: r[2]! + i * r[3]!, way: r[5]! }))).sort((a, b) => a.at - b.at);
    all.slice(1).forEach((b, i) => { const a = all[i]!, room = b.at - a.at; if (a.way === b.way) expect(room).toBeGreaterThanOrEqual(0.75); else if (a.way < b.way) expect(room).toBeGreaterThanOrEqual(1.7); });
  }
  expect(2 * Math.min(...list("seat.across").flat())).toBeGreaterThanOrEqual(0.55);
});
/** The triangles that hide something, of all parts of a node and what hangs on it, in the model's frame. */
async function solid(groups: string[]) {
  const { root } = await assemble(spec, params, { srcDir: join(dir, "src"), only: groups, palette: paletteOf(spec) }), out: [Vec3, Vec3, Vec3][] = [], eyes = new Map<string, Vec3>();
  const walk = (n: OutNode, up: (p: Vec3) => Vec3) => {
    const [x, y, z, w] = n.rotation, put = (p: Vec3): Vec3 => { const c: Vec3 = [y * p[2] - z * p[1] + w * p[0], z * p[0] - x * p[2] + w * p[1], x * p[1] - y * p[0] + w * p[2]]; return up([p[0] + 2 * (y * c[2] - z * c[1]) + n.translation[0], p[1] + 2 * (z * c[0] - x * c[2]) + n.translation[1], p[2] + 2 * (x * c[1] - y * c[0]) + n.translation[2]]); };
    if (n.name.startsWith("D_eye")) eyes.set(n.name, put([0, 0, 0]));
    for (const p of n.parts ?? []) if (!/glass/.test(p.material)) for (let i = 0; i < p.mesh.indices.length; i += 3) out.push([0, 1, 2].map((k) => put(p.mesh.positions.slice(3 * p.mesh.indices[i + k]!, 3 * p.mesh.indices[i + k]! + 3) as Vec3)) as [Vec3, Vec3, Vec3]);
    for (const c of n.children) walk(c, put);
  };
  for (const c of root.children) walk(c, (p) => p); return { tris: out, eyes };
}
test("the driver sees the track over glass edge and desk from about 8 m ahead of the nose, at both ends", async () => {
  const { tris, eyes } = await solid(["cars", "cab", "lamps"]), tip = params.num("train.length") / 2 - Math.min(...list("nose.line").map((p) => p[1]!)), named = fact("first-sight")[0]!, most = 15;
  for (const [id, way] of [["D_eye_front", 1], ["D_eye_rear", -1]] as const) {
    const eye = eyes.get(id)!; expect(eye[2]).toBeCloseTo(fact("eye-height")[0]!, 6);
    const near = tris.filter((t) => t.some((p) => way * p[0] > way * eye[0] - 1)), seen = (ahead: number, y: number) => !met(near, eye, [way * (tip + ahead), y, 0]);
    // the middle of the track and both rails: hidden close to the nose, then in sight and never again hidden
    for (const y of [0, fact("gauge")[0]! / 2, -fact("gauge")[0]! / 2]) {
      let first = 0; while (first < 40 && !seen(first, y)) first += 0.1;
      if (y === 0) console.log(`${id}: the track is seen from ${first.toFixed(1)} m ahead of the nose`);
      expect(first).toBeLessThanOrEqual(most); expect(Math.abs(first - named)).toBeLessThan(1.5); for (let d = first + 0.1; d < 200; d *= 1.2) expect(seen(d, y)).toBe(true);
    }
    // a signal 6.3 m high, 10 m ahead of the nose, over the track and on either side of it
    for (const y of [-3, 0, 3]) expect(met(near, eye, [way * (tip + 10), y, 6.3])).toBe(false);
  }
});
test("the main handle and the needle of each cab have a signal each, the same at both ends, and stay out of what the driver looks at", () => {
  const signals = Object.entries(spec.joints).flatMap(([id, j]) => (j.signal ? [`${j.signal} ${id}`] : [])).sort(); expect(signals).toEqual(["handle J_cab_front_handle", "handle J_cab_rear_handle", "speed J_cab_front_speed", "speed J_cab_rear_speed"]);
  // where the hand holds the handle, at its highest, is under the line from the eye over the window's lower edge
  const eye = [params.num("eye.back"), params.num("eye.high")] as const, low = params.arr("nose.glass")[0] as number, edge = list("nose.line").find((p) => p[0] === low)![1]!, over = (s: number) => eye[1] - (eye[0] - s) * (eye[1] - low) / (eye[0] - edge);
  const [at, , high] = params.arr("handle.at") as number[], [long] = params.arr("handle.stem") as number[], [thick] = params.arr("handle.grip") as number[], most = params.num("handle.throw");
  for (const a of [-most, 0, most]) expect(high! + long! * Math.cos(a) + thick!).toBeLessThan(over(at! - long! * Math.sin(a)));
  // the dial goes beyond the train's highest speed, and every number on it has a whole step
  // (a program reads the last one from the joint's own words)
  const last = params.num("dial.most"), [short, middle, named] = params.arr("dial.step") as number[]; for (const end of ["front", "rear"]) expect(spec.joints[`J_cab_${end}_speed`]!.says).toEqual(["0 km/h", `${last} km/h`]);
  expect(last).toBeGreaterThan(fact("top-speed")[0]!); expect([last % short!, middle! % short!, named! % middle!]).toEqual([0, 0, 0]);
});
/** The closed solids that a mesh is made of, those that touch in a corner as one. */
function solids(tris: [Vec3, Vec3, Vec3][]): [Vec3, Vec3, Vec3][][] {
  const up = new Map<string, string>(), key = (p: Vec3) => p.map((v) => Math.round(v * 1e5)).join(), top = (k: string): string => { let q = k; while (up.get(q) !== q) q = up.get(q)!; up.set(k, q); return q; }, out = new Map<string, [Vec3, Vec3, Vec3][]>();
  for (const x of tris) { const k = x.map(key); for (const q of k) if (!up.has(q)) up.set(q, q); for (const q of k) up.set(top(q), top(k[0]!)); }
  for (const x of tris) { const k = top(key(x[0])); (out.get(k) ?? out.set(k, []).get(k)!).push(x); } return [...out.values()];
}
/** The parts of each car in the car's own frame, its bogies with the angle each has at the moment. */
async function cars(groups: string[]) {
  const { root } = await assemble(spec, params, { srcDir: join(dir, "src"), only: groups, palette: paletteOf(spec) }), at = params.arr("bogie.places") as number[], out: { x: number; bogies: { at: number; part: string }[]; parts: { id: string; bogie?: string; tris: [Vec3, Vec3, Vec3][] }[] }[] = [];
  const spin = ([x, y, z, w]: readonly number[], p: Vec3): Vec3 => { const c: Vec3 = [y! * p[2] - z! * p[1] + w! * p[0], z! * p[0] - x! * p[2] + w! * p[1], x! * p[1] - y! * p[0] + w! * p[2]]; return [p[0] + 2 * (y! * c[2] - z! * c[1]), p[1] + 2 * (z! * c[0] - x! * c[2]), p[2] + 2 * (x! * c[1] - y! * c[0])]; };
  for (let n = 1; n <= 5; n++) {
    const own = { x: 0, bogies: [] as { at: number; part: string }[], parts: [] as { id: string; bogie?: string; tris: [Vec3, Vec3, Vec3][] }[] };
    const walk = (o: OutNode, put: (p: Vec3) => Vec3, bogie?: string) => {
      const b = bogie ?? /^C_bogie_\d+$/.exec(o.name)?.[0], mine = (p: Vec3): Vec3 => { const r = spin(o.rotation, p); return put([r[0] + o.translation[0], r[1] + o.translation[1], r[2] + o.translation[2]]); };
      const tris = (o.parts ?? []).flatMap((q) => Array.from({ length: q.mesh.indices.length / 3 }, (_, i) => [0, 1, 2].map((k) => { const v = q.mesh.indices[3 * i + k]!; return mine(q.mesh.positions.slice(3 * v, 3 * v + 3) as Vec3); }) as [Vec3, Vec3, Vec3]));
      for (const s of solids(tris)) own.parts.push({ id: o.name, ...(b ? { bogie: b } : {}), tris: s }); for (const c of o.children) walk(c, mine, b);
    };
    const find = (o: OutNode): OutNode | undefined => (o.name === `C_car_${n}` ? o : o.children.map(find).find(Boolean)), node = find(root)!; own.x = node.translation[0]; for (const c of node.children) walk(c, (p) => p);
    own.bogies = [...new Set(own.parts.flatMap((q) => (q.bogie ? [q.bogie] : [])))].map((id) => ({ part: id, at: params.num("train.length") / 2 - at[+id.slice("C_bogie_".length) - 1]! - own.x })); out.push(own);
  }
  return out;
}
for (const [name, key] of [["in the tightest curve", "tightest-curve"], ["in an S-curve, left and at once right,", "s-curve"]] as const) test(`${name} no car runs into the next, its sleeves close the gap and no bogie turns farther than it can`, async () => {
  const R = fact(key)[0]!, both = key === "s-curve", all = await cars(["cars", "bogies"]), places = params.arr("bogie.places") as number[], gaps = params.arr("train.gaps") as number[], long = params.arr("train.cars") as number[], half = params.num("train.length") / 2, on = [[0, 1], [1, 2], [3, 4], [4, 5], [5, 6]] as const, most = params.num("bogie.turn");
  const bend = (u: number) => (both && u > 0 ? -1 : 1), way = (u: number) => bend(u) * u / R, track = (u: number): Vec3 => [R * Math.sin(u / R), bend(u) * R * (1 - Math.cos(u / R)), 0], apart = (a: number, b: number) => Math.hypot(track(a)[0] - track(b)[0], track(a)[1] - track(b)[1]);
  const least = [Infinity, Infinity, Infinity, Infinity]; let turned = 0, aside = 0;
  // for each gap an S-curve changes in its middle and at the bogies on either side of it
  const ends = long.map((l, i) => long.slice(0, i).reduce((a, b) => a + b, 0) + gaps.slice(0, i).reduce((a, b) => a + b, 0) + l);
  for (let i = 0; i < 4; i++) for (const change of both ? [...new Set([places[on[i]![1]]!, ends[i]! + gaps[i]! / 2, places[on[i + 1]![0]]!])] : [0]) {
    // the bogies on the track, from the front: `back` finds the place on it that is so far behind another in a straight line
    const back = (from: number, want: number) => { let lo = from - 1.1 * want, hi = from; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (apart(m, from) > want) lo = m; else hi = m; } return (lo + hi) / 2; };
    const u: number[] = [change - places[0]!], poses: { yaw: number; t: readonly [number, number] }[] = [];
    on.forEach(([f, b], n) => {
      const lie = (at: number) => { const rear = back(at, places[b]! - places[f]!), p = track(at), q = track(rear), yaw = Math.atan2(p[1] - q[1], p[0] - q[0]), front = half - places[f]! - all[n]!.x; return { rear, yaw, t: [p[0] - front * Math.cos(yaw), p[1] - front * Math.sin(yaw)] as const }; };
      const last = poses[n - 1];
      // two cars that share no bogie: the coupler keeps the middle between their ends in common, along the one in front
      if (u[f] === undefined) { const d = half - ends[n - 1]! - gaps[n - 1]! / 2, along = (o: { yaw: number; t: readonly [number, number] }, x: number) => (o.t[0] + x * Math.cos(o.yaw)) * Math.cos(last!.yaw) + (o.t[1] + x * Math.sin(o.yaw)) * Math.sin(last!.yaw), want = along(last!, d - all[n - 1]!.x); let lo = u[f - 1]! - 2 * (places[f]! - places[f - 1]!), hi = u[f - 1]!; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (along(lie(m), d - all[n]!.x) > want) hi = m; else lo = m; } u[f] = (lo + hi) / 2; }
      const o = lie(u[f]!); u[b] = o.rear; poses.push({ yaw: o.yaw, t: o.t });
    });
    const put = (i: number, [x, y, z]: Vec3): Vec3 => { const { yaw, t } = poses[i]!, c = Math.cos(yaw), s = Math.sin(yaw); return [t[0] + c * x - s * y, t[1] + s * x + c * y, z]; };
    const near = (n: number, x: number) => [...Map.groupBy(all[n]!.parts.flatMap((q) => {
      const b = all[n]!.bogies.find((o) => o.part === q.bogie), angle = b ? way(u[places.findIndex((p) => Math.abs(half - p - all[n]!.x - b.at) < 0.01)]!) - poses[n]!.yaw : 0; turned = Math.max(turned, Math.abs(angle));
      const c = Math.cos(angle), s = Math.sin(angle), own = (p: Vec3): Vec3 => (b ? [b.at + c * (p[0] - b.at) - s * p[1], s * (p[0] - b.at) + c * p[1], p[2]] : p), tris = (q.tris.some((t) => t.some((p) => Math.abs(p[0] - x) < 0.6)) ? q.tris : []).map((t) => t.map((p) => put(n, own(p))) as [Vec3, Vec3, Vec3]);
      return tris.length ? [{ id: q.id, tris }] : [];
    }), (q) => q.id)].map(([id, l]) => ({ id, tris: l.flatMap((q) => q.tris) }));
    const end = half - ends[i]! - all[i]!.x, front = half - ends[i]! - gaps[i]! - all[i + 1]!.x, a = near(i, end), b = near(i + 1, front);
    for (const p of a) for (const q of b) { const r = pair(part(p.id, p.tris), part(q.id, q.tris), 0.12); least[i] = Math.min(least[i]!, r.depth ? -r.depth : r.gap); }
    // lines from both sides into the gap: nothing outside is seen past the sleeves
    const o = put(i, [end - gaps[i]! / 2, 0, 0]), n = put(i + 1, [front + gaps[i]! / 2, 0, 0]), dir = (poses[i]!.yaw + poses[i + 1]!.yaw) / 2, m = [(o[0] + n[0]) / 2, (o[1] + n[1]) / 2] as const, tris = [...a, ...b].flatMap((p) => p.tris); aside = Math.max(aside, Math.hypot(o[0] - n[0], o[1] - n[1]));
    for (const side of [1, -1]) for (let x = -gaps[i]! / 2; x <= gaps[i]! / 2; x += 0.05) for (const z of [1.3, 1.9, 2.5, 3.1]) { const spot = (y: number): Vec3 => [m[0] + x * Math.cos(dir) - y * Math.sin(dir), m[1] + x * Math.sin(dir) + y * Math.cos(dir), z]; expect(met(tris, spot(side * 2.5), spot(0))).toBe(true); }
  }
  console.log(`${name} of ${R} m: least room at the four gaps ${least.map((v) => `${Math.round(v * 1000)} mm`).join(", ")} (120 is farther), a bogie turns ${(turned * 180 / Math.PI).toFixed(1)} degrees, two ends stand ${Math.round(aside * 1000)} mm beside each other`);
  for (const v of least) expect(v).toBeGreaterThan(0.01); expect(turned).toBeLessThan(most);
}, 60_000);
