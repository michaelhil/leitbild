// The traffic about a visitor, as it is seen: cars that the street engine moves (Leitbild's package, packages/street in the house; ./drive.ts and ./streets.ts step it), drawn as
// copies of the three bodies that also stand parked (./cars.ts), one set of copies for each body, so that sixty cars cost the picture as much as three things.
// Each stands on its road at the height the road has there. Its wheels turn as far as it drives and its brake lamps light.
import * as THREE from "three"; import { SIGNALS, type At, type Row, type Stepper } from "@leitbild/street"; import { drivingLook, HUB } from "./cars.ts"; import { hash } from "./region.ts"; import { REGION } from "./rules.ts"; import { rgb } from "./town.ts"; import { pointAlong, wayKey } from "./ways.ts"; import type { Place } from "./along.ts"; import type { World } from "./world.ts";

/** m: how far round a visitor there is traffic; cars a km of lane on the smallest street; never more cars than this. */
export const ABOUT = 450, PER_KM = 2, MOST = 60;
/** The same for somebody in the air, who sees further. */ export const BELOW = 800, MOST_BELOW = 120;
/** m: half the way from axle to axle (./cars.ts). */ const AXLE = 1.35; /** m from the eye: a car that moves nearer than this has the sun's shadows drawn anew. */ const SHADOW = 150;
const BRAKE = 1 << SIGNALS.indexOf("brake"), TURN = 2 * Math.PI;
/** Where a car stood at a step of the engine; `low` and `up`: the height of the road under its middle, and how much that rises a metre ahead; none where no ground is known. */
interface Stand { east: number; north: number; yaw: number; low?: number; up: number; ms: number }
/** A car as it is drawn now: which body, its paint, how far its wheels have turned, rad, whether it brakes; its middle on the ground in the world, which way it points and how much it rises a metre ahead. */
export interface Drawn { body: number; paint: readonly number[]; turned: number; brakes: boolean; x: number; y: number; z: number; yaw: number; up: number }
/** The body and the paint a car has for as long as it drives, by its name: the same one on every page. */
export const looksOf = (id: string) => { let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 1_000_003; const body = hash(n, 1, 41); return { body: body < .25 ? 0 : body < .5 ? 1 : 2, paint: rgb(REGION.cars[Math.floor(hash(n, 2, 41) * REGION.cars.length)]!).map((v) => Math.sqrt(Math.max(0, v))) }; };
interface One { body: number; paint: readonly number[]; was: Stand; now: Stand; /** rad: how far its wheels have turned. */ turned: number; brakes: boolean }

/** Which way along a road's line (whole centimetres) a nose points that heads `yaw`, `along` metres from its first point: 1 as the line was drawn, -1 against it. */
export const noseAlong = (line: ArrayLike<number>, along: number, yaw: number) => { const k = pointAlong(line, along).k * 2; return (line[k + 2]! - line[k]!) * Math.cos(yaw) + (line[k + 3]! - line[k + 1]!) * Math.sin(yaw) < 0 ? -1 : 1; };
/** The height under a vehicle of the engine's, `ahead` and `left` metres from its middle: of the road it is on, there; off the roads, of the ground, with anything it stands on that is no higher than `feet`. */
export function under({ country: c }: World, S: Stepper | undefined, id: string, { east, north, yaw }: At, feet: number) {
  const w = S?.where(id), [way, from] = (w?.road.split(":").map(Number) ?? []) as [number, number], l = w && c.ways.get(wayKey({ id: way, from }))?.line, dir = w && l ? noseAlong(l, w.along, yaw) : 0, cos = Math.cos(yaw), sin = Math.sin(yaw);
  return (ahead: number, left: number) => { const e = east + cos * ahead - sin * left, n = north + sin * ahead + cos * left; return (w && l ? c.onRoad(way, from, w.along + dir * ahead, undefined, { e, n }) : undefined) ?? c.stand(...c.into(e, n), feet); };
}

/** The copies of the bodies, as many as cars are drawn. */
export class Copies {
  private readonly sets: THREE.InstancedMesh[] = []; private readonly group = new THREE.Group(); private readonly m = new THREE.Matrix4();
  constructor(private readonly most = MOST) {}
  gone() { this.group.removeFromParent(); }
  private make(world: World) {
    const { bodies, look } = world.pieces.cars(), m = drivingLook(look);
    for (const body of bodies) { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(body.attributes)) g.setAttribute(k, a); g.setIndex(body.index); g.userData.front = body.userData.front; g.setAttribute("drive", new THREE.InstancedBufferAttribute(new Float32Array(this.most * 2), 2).setUsage(THREE.DynamicDrawUsage));
      const t = new THREE.InstancedMesh(g, m, this.most); t.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 3), 3).setUsage(THREE.DynamicDrawUsage); Object.assign(t, { count: 0, castShadow: true, receiveShadow: true, frustumCulled: false }); t.userData.kind = "traffic"; this.sets.push(t); this.group.add(t); }
    world.compile(this.group);
  }
  /** One picture of them, never more than `most`; `moves`: whether one that moves near the eye was among them, for the sun's shadows. */
  draw(world: World, cars: Iterable<Drawn & { moves: boolean }>) {
    const eye = world.camera.position, count = [0, 0, 0], below = world.country.inTube(eye); let all = 0;
    for (const { body, paint, turned, brakes, x, y, z, yaw, up, moves } of cars) {
      if (below && world.country.overTube({ x, y, z })) continue;   // on the street over the tunnel one looks from: its underside would come through the vault
      if (!this.sets.length) this.make(world); if (all++ >= this.most) break; const t = this.sets[body]!, k = count[body]!++;
      // the body's own z runs along the car, its nose at the end `bodies` says
      const f = t.geometry.userData.front as number, S = -Math.cos(yaw) * f, C = -Math.sin(yaw) * f; t.setMatrixAt(k, this.m.set(C, 0, -S, x, 0, 1, up * f, y, S, 0, C, z, 0, 0, 0, 1)); t.instanceColor!.setXYZ(k, ...paint as [number, number, number]); (t.geometry.getAttribute("drive") as THREE.InstancedBufferAttribute).setXY(k, turned * f, brakes ? 1 : 0);
      if (moves && Math.hypot(x - eye.x, z - eye.z) < SHADOW) world.moved = true;
    }
    if (!this.sets.length) return; if (!this.group.parent) world.scene.add(this.group);
    this.sets.forEach((t, i) => { t.count = count[i]!; t.instanceMatrix.needsUpdate = t.instanceColor!.needsUpdate = (t.geometry.getAttribute("drive") as THREE.InstancedBufferAttribute).needsUpdate = true; });
  }
}

/** The cars the engine of this page moves. */
export class Cars {
  private readonly all = new Map<string, One>(); private readonly copies: Copies; constructor(most?: number) { this.copies = new Copies(most); }
  get many() { return this.all.size; }
  /** Where each was last drawn, for whoever points at one or goes along with it (./along.ts). */ readonly places = new Map<string, Place>();
  /** A step of the engine: where every car but `me` stands after it. One that is not named any more is gone. */
  hear(world: World, S: Stepper, rows: readonly Row[], me: string) {
    const named = new Set<string>();
    for (const [id, at, [ms = 0, , , lamps = 0]] of rows) {
      if (id === me) continue; named.add(id); const had = this.all.get(id), c = world.country, h = under(world, S, id, at, (had?.now.low ?? c.height(...c.into(at.east, at.north)) ?? 0) + .5), back = h(-AXLE, 0), front = h(AXLE, 0);
      const now: Stand = { ...at, ms, up: 0, ...(back === undefined || front === undefined ? {} : { low: (back + front) / 2, up: (front - back) / (2 * AXLE) }) };
      if (had) { had.was = had.now; had.now = now; had.brakes = (lamps & BRAKE) > 0; continue; }
      this.all.set(id, { ...looksOf(id), was: now, now, turned: 0, brakes: false });
    }
    for (const id of this.all.keys()) if (!named.has(id)) this.all.delete(id);
  }
  /** Nobody drives about here any more. */
  clear() { this.all.clear(); this.places.clear(); this.copies.gone(); }
  /** One picture, `dt` s after the last: every car where it is `part` of the way from the step before the last to the last. */
  show(world: World, part: number, dt: number) {
    const out: (Drawn & { moves: boolean })[] = []; this.places.clear();
    for (const [id, o] of this.all) {
      const { was: a, now: b } = o; o.turned = (o.turned + (a.ms + (b.ms - a.ms) * part) * dt / HUB) % TURN; if (b.low === undefined) continue;
      let d = b.yaw - a.yaw; d -= Math.round(d / TURN) * TURN; const east = a.east + (b.east - a.east) * part, north = a.north + (b.north - a.north) * part, [x, z] = world.country.into(east, north), low = a.low ?? b.low, y = low + (b.low - low) * part, yaw = a.yaw + d * part, up = a.up + (b.up - a.up) * part; this.places.set(id, { east, north, y, yaw, up });
      out.push({ body: o.body, paint: o.paint, turned: o.turned, brakes: o.brakes, x, z, y, yaw, up, moves: dt > 0 && b.ms > 0 });
    }
    this.copies.draw(world, out);
  }
}
