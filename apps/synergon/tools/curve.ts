// bun tools/curve.ts --asset <id> [--build <name>] [--radius 125] [--right] [--write <name>]
// A train in a curve. The cars of an asset that is a train are its nodes C_car_1, C_car_2 …, each lying on two bogies, whose places are its datums
// D_car_<n>_bogie_front and _rear; cars that share a bogie have that place in common, and between two that do not, the middle between their
// bogies stays in common, as their coupler holds them. This lays every such place on an arc of the given radius, turns each bogie (the joints
// J_bogie_<n>) to the track, and measures what then stands closer than on a straight track or runs into something: each car against the next with
// all that hangs on them, and every bogie against its own car. And it looks across every gap from both sides, whether a sleeve still closes it.
// --write puts the train in that curve into work/<name>/build, to be photographed: bun run render --asset <id> --build <name> --set view …
// What it does not see: a curve that begins or an S-curve, where two cars stand at another angle; springs; a slope.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { quatRotate, type Quat, type Vec3 } from "../shared/math.ts";
import { pair, part, readGlb } from "./clearance.ts";
import { ROOT } from "./timeline.ts";

type Tri = [Vec3, Vec3, Vec3];
interface Car { n: number; id: string; node: number; x: number; front: number; rear: number }
interface Pose { t: Vec3; yaw: number }
export interface Close { a: string; b: string; depth: number; gap: number; restDepth: number; restGap: number }
const turn = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)], NEAR = 0.12, WORSE = 0.003;

export function train(dir: string, asset: string) {
  const glb = readGlb(join(dir, `${asset}.glb`)), nodes = glb.json.nodes as { name: string; mesh?: number; children?: number[]; translation?: Vec3; rotation?: Quat }[], index = new Map(nodes.map((n, i) => [n.name, i]));
  const cars: Car[] = nodes.flatMap((node, i) => {
    const n = /^C_car_(\d+)$/.exec(node.name)?.[1]; if (!n) return [];
    const at = (end: string) => { const d = index.get(`D_car_${n}_bogie_${end}`); if (d === undefined) throw new Error(`${node.name} has no D_car_${n}_bogie_${end}`); return nodes[d]!.translation?.[0] ?? 0; };
    return [{ n: +n, id: node.name, node: i, x: node.translation?.[0] ?? 0, front: at("front"), rear: at("rear") }];
  }).sort((a, b) => a.n - b.n);
  if (!cars.length) throw new Error(`${asset} has no cars (C_car_1 …)`);
  /** Every part under a node, its triangles in that node's frame; a bogie's own turn is put in by `yaw`. */
  const parts = (car: Car, yaw: Map<string, number>) => {
    const out: { id: string; bogie?: string; tris: Tri[] }[] = [];
    const walk = (i: number, put: (p: Vec3) => Vec3, bogie?: string) => {
      const n = nodes[i]!, joint = /^J_bogie_\d+$/.test(n.name) ? n.name : undefined, t = n.translation ?? [0, 0, 0], q = n.rotation ?? [0, 0, 0, 1], more = turn(joint ? yaw.get(joint) ?? 0 : 0);
      const own = i === car.node ? put : (p: Vec3): Vec3 => { const r = quatRotate(q, quatRotate(more, p)); return put([r[0] + t[0], r[1] + t[1], r[2] + t[2]]); };
      if (n.mesh !== undefined) {
        const tris: Tri[] = [];
        for (const prim of glb.json.meshes[n.mesh].primitives) { const pos = glb.accessor(prim.attributes.POSITION), idx = glb.accessor(prim.indices), v = (k: number) => own([pos[3 * k]!, pos[3 * k + 1]!, pos[3 * k + 2]!]); for (let k = 0; k < idx.length; k += 3) tris.push([v(idx[k]!), v(idx[k + 1]!), v(idx[k + 2]!)]); }
        out.push({ id: n.name, ...(bogie ?? joint ? { bogie: (bogie ?? joint)! } : {}), tris });
      }
      for (const c of n.children ?? []) walk(c, own, bogie ?? joint);
    };
    walk(car.node, (p) => p); return out;
  };
  const bogies = (car: Car) => { const out: { id: string; x: number }[] = []; for (const c of nodes[car.node]!.children ?? []) if (/^J_bogie_\d+$/.test(nodes[c]!.name)) out.push({ id: nodes[c]!.name, x: nodes[c]!.translation?.[0] ?? 0 }); return out; };
  return { glb, nodes, cars, parts, bogies };
}
/** Where the cars stand and how far each bogie turns, on an arc of this radius (to the left; 0 is straight). */
export function lay(cars: Car[], bogies: (c: Car) => { id: string; x: number }[], radius: number): { cars: Map<string, Pose>; yaw: Map<string, number> } {
  const on = (u: number): Vec3 => (radius ? [radius * Math.sin(u / radius), radius * (1 - Math.cos(u / radius)), 0] : [u, 0, 0]), poses = new Map<string, Pose>(), yaw = new Map<string, number>();
  const chord = (c: Car, front: number) => { const a = c.front - c.rear, back = front - (radius ? 2 * radius * Math.asin(a / 2 / radius) : a), p = on(back), q = on(front), dir = Math.atan2(q[1] - p[1], q[0] - p[0]); return { back, dir, t: [p[0] - c.rear * Math.cos(dir), p[1] - c.rear * Math.sin(dir), 0] as Vec3 }; };
  const spot = (h: { dir: number; t: Vec3 }, x: number): Vec3 => [h.t[0] + x * Math.cos(h.dir), h.t[1] + x * Math.sin(h.dir), 0];
  let front = cars[0]!.x + cars[0]!.front;
  cars.forEach((c, i) => {
    const before = cars[i - 1];
    if (before) {
      const gap = before.x + before.rear - (c.x + c.front), last = poses.get(before.id)!, lastBack = front;
      if (gap > WORSE) {   // no bogie in common: the middle between the two is, at the end of either car
        const want = spot({ dir: last.yaw, t: last.t }, before.rear - gap / 2); let lo = lastBack - 2 * gap, hi = lastBack;
        for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2, h = chord(c, m), p = spot(h, c.front + gap / 2); if ((p[0] - want[0]) * Math.cos(last.yaw) + (p[1] - want[1]) * Math.sin(last.yaw) > 0) hi = m; else lo = m; }
        front = (lo + hi) / 2;
      }
    }
    const h = chord(c, front); poses.set(c.id, { t: h.t, yaw: h.dir });
    for (const b of bogies(c)) { const u = Math.abs(b.x - c.front) < Math.abs(b.x - c.rear) ? front : h.back; yaw.set(b.id, (radius ? u / radius : 0) - h.dir); }
    front = h.back;
  });
  return { cars: poses, yaw };
}
const placed = (tris: Tri[], { t, yaw }: Pose) => { const c = Math.cos(yaw), s = Math.sin(yaw); return tris.map((x) => x.map((p): Vec3 => [t[0] + c * p[0] - s * p[1], t[1] + s * p[0] + c * p[1], p[2] + t[2]]) as Tri); };
/** Whether the straight line from p to q meets one of these. */
export function met(tris: readonly Tri[], p: Vec3, q: Vec3): boolean {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = sub(q, p);
  return tris.some(([a, b, c]) => { const e = sub(b, a), f = sub(c, a), h = cross(d, f), det = dot(e, h); if (Math.abs(det) < 1e-12) return false; const w = sub(p, a), u = dot(w, h) / det; if (u < 0 || u > 1) return false; const r = cross(w, e), v = dot(d, r) / det; if (v < 0 || u + v > 1) return false; const s = dot(f, r) / det; return s >= 0 && s <= 1; });
}
/** What stands closer than NEAR in the curve and closer than on a straight track, and how many lines across the gaps nothing stops. */
export function curve(dir: string, asset: string, radius: number) {
  const t = train(dir, asset);
  const at = (r: number) => { const l = lay(t.cars, t.bogies, r); return { ...l, parts: t.cars.map((c) => t.parts(c, l.yaw).map((p) => ({ ...p, part: part(p.id, placed(p.tris, l.cars.get(c.id)!)) }))) }; }, bent = at(radius), straight = at(0);
  const close: Close[] = [];
  const look = (i: number, a: number, j: number, b: number) => { const now = pair(bent.parts[i]![a]!.part, bent.parts[j]![b]!.part, NEAR); if (!now.depth && now.gap >= NEAR) return; const was = pair(straight.parts[i]![a]!.part, straight.parts[j]![b]!.part, NEAR); if (now.depth > was.depth + WORSE || now.gap < was.gap - WORSE) close.push({ a: now.a, b: now.b, depth: now.depth, gap: now.gap, restDepth: was.depth, restGap: was.gap }); };
  bent.parts.forEach((own, i) => {
    own.forEach((p, a) => { if (p.bogie) own.forEach((q, b) => { if (!q.bogie) look(i, a, i, b); }); });
    bent.parts[i + 1]?.forEach((_, b) => own.forEach((_p, a) => look(i, a, i + 1, b)));
  });
  // across each gap: lines from both sides to the middle, at the height of the passage
  const open = t.cars.slice(1).map((c, i) => {
    const before = t.cars[i]!, tris = [...bent.parts[i]!, ...bent.parts[i + 1]!].flatMap((p) => p.part.tris), box = (k: number) => { const body = bent.parts[k]!.find((p) => p.id.endsWith("_body"))!, b = straight.parts[k]!.find((p) => p.id === body.id)!.part; return b; };
    const a = box(i).min[0], b = box(i + 1).max[0], pose = bent.cars.get(before.id)!, mid = before.x + before.rear - (before.x + before.rear - (c.x + c.front)) / 2 - before.x, next = bent.cars.get(c.id)!, dir = (pose.yaw + next.yaw) / 2, o: Vec3 = [pose.t[0] + mid * Math.cos(pose.yaw), pose.t[1] + mid * Math.sin(pose.yaw), 0], wide = Math.max(0.3, Math.abs(b - a) / 2), near = tris.filter((x) => x.some((p) => Math.hypot(p[0] - o[0], p[1] - o[1]) < 4));
    let lines = 0, free = 0; for (const side of [1, -1]) for (let x = -wide; x <= wide + 1e-9; x += 0.02) for (const z of [1.3, 1.7, 2.1, 2.5, 2.9, 3.1]) { const put = (y: number): Vec3 => [o[0] + x * Math.cos(dir) - y * Math.sin(dir), o[1] + x * Math.sin(dir) + y * Math.cos(dir), z]; lines++; if (!met(near, put(side * 2.5), put(side * 0.3))) free++; }
    return { gap: `${before.id} to ${c.id}`, turned: next.yaw - pose.yaw, lines, free };
  });
  return { close: close.sort((a, b) => b.depth - a.depth || a.gap - b.gap), open, laid: bent, train: t };
}
/** The same build with its cars where the curve puts them. The bogies' turns are given back as a pose for the viewer. */
export function write(dir: string, asset: string, radius: number, to: string): string {
  const { laid, train: t } = curve0(dir, asset, radius), file = readFileSync(join(dir, `${asset}.glb`)), long = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + long).toString("utf8"));
  for (const c of t.cars) { const p = laid.cars.get(c.id)!; json.nodes[c.node].translation = p.t; json.nodes[c.node].rotation = turn(p.yaw); }
  let text = JSON.stringify(json); while (Buffer.byteLength(text) % 4) text += " ";
  const body = Buffer.from(text), rest = file.subarray(20 + long), head = Buffer.from(file.subarray(0, 20)); head.writeUInt32LE(body.length, 12); head.writeUInt32LE(20 + body.length + rest.length, 8);
  const out = Buffer.concat([head, body, rest]), manifest = JSON.parse(readFileSync(join(dir, `${asset}.manifest.json`), "utf8")), was = createHash("sha256").update(file).digest("hex"), now = createHash("sha256").update(out).digest("hex");
  mkdirSync(to, { recursive: true }); writeFileSync(join(to, `${asset}.glb`), out); writeFileSync(join(to, `${asset}.manifest.json`), JSON.stringify(manifest).replaceAll(was, now)); if (manifest.light) copyFileSync(join(dir, manifest.light.file), join(to, manifest.light.file));
  return [...laid.yaw].map(([id, a]) => `${id}:${(a * 180 / Math.PI).toFixed(3)}`).join(",");
}
const curve0 = (dir: string, asset: string, radius: number) => { const t = train(dir, asset); return { train: t, laid: lay(t.cars, t.bogies, radius) }; };

if (import.meta.main) {
  const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; }, asset = opt("--asset"); if (!asset) { console.error("error: give --asset <id>"); process.exit(1); }
  const dir = opt("--build") ? join(ROOT, "work", opt("--build")!, "build") : join(ROOT, "assets", asset, "build"), radius = Number(opt("--radius") ?? 125) * (args.includes("--right") ? -1 : 1), deg = (a: number) => (a * 180 / Math.PI).toFixed(2), mm = (v: number) => `${Math.round(v * 1000)} mm`;
  const { close, open, laid } = curve(dir, asset, radius);
  console.log(`${asset} in a curve of ${Math.abs(radius)} m to the ${radius > 0 ? "left" : "right"}`);
  console.log("bogies turn under their cars: " + [...laid.yaw].map(([id, a]) => `${id} ${deg(a)}°`).join(", "));
  for (const o of open) console.log(`${o.gap}: turned ${deg(o.turned)}° against each other; ${o.free} of ${o.lines} lines across the gap are not stopped`);
  for (const c of close) console.log(`${c.depth > 0 ? "CLASH" : "close"} ${c.a} and ${c.b}: ${c.depth > 0 ? `${mm(c.depth)} into each other` : mm(c.gap)} (straight: ${c.restDepth > 0 ? `${mm(c.restDepth)} into each other` : c.restGap >= NEAR ? "farther than 120 mm" : mm(c.restGap)})`);
  if (!close.length) console.log("nothing stands closer than on a straight track, within 120 mm");
  if (opt("--write")) console.log("written; pose for the viewer: --pose " + write(dir, asset, radius, join(ROOT, "work", opt("--write")!, "build")));
  if (close.some((c) => c.depth > 0) || open.some((o) => o.free)) process.exit(1);
}
