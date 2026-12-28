// The shapes of a session's components that the page's plain cars are not (not the bodies on a told line, ../bodies.ts, nor the units of ../others.ts): one whose "3d" visual names a body, and one that is no car by its size
// (a train, a ship, a machine). A body the page's library has is drawn as the library has it, on the ground or on the road its engine names. One the
// library has not, or that names none, is a box of its size in its colour: so the model's own view draws it too. Nothing is decided here: each stands
// where its engine said, between the two words the picture lies between.
import * as THREE from "three"; import type { Stepper } from "@leitbild/street"; import { under } from "../traffic.ts"; import { vehicle, type Vehicle } from "../vehicle.ts"; import type { World } from "../world.ts";
import { Carried, type Values } from "./carried.ts"; import { onStone } from "./ground.ts"; import type { Place } from "./place.ts"; import { differs, isBody, jointed, posed, shining, type Joints, type Says, type Shown, lyingIn, WATER } from "./visual.ts";

/** So many bodies of the library at once; one more is a box. Each is a whole model, not a copy as the plain cars are. */ export const MOST = 12;

/** `low`: m above the sea at the point `ahead` metres ahead of its place: at its place where its engine told how it is tilted, and under the
 *  middle of its size where the page laid it on its own ground. */
interface Stand extends Place { low?: number; ahead: number; pitch: number; roll: number; ms: number; says: Says; /** The lamps its engine says are lit, where it tells them. */ lamps?: readonly string[] }
interface One { asset?: string; body?: Vehicle; box?: THREE.Mesh; size: readonly [number, number, number]; /** m ahead of its place: the middle of its size. */ middle: number; was: Stand; now: Stand; /** Which of its joints goes by which name, once its card has come. */ joints?: Joints; /** The stone it holds and lets fall, where its card says a bucket or a tipping body. */ carried?: Carried; /** As it was last drawn: the height under it and how it climbs. */ drawn?: { low: number; pitch: number }; /** What the last word said of it: one that had no ground under it then is laid again when the ground has come. */ told?: Shown }
const TURN = 2 * Math.PI;
interface Card { joints: Joints; values?: Values }
const cards = new Map<string, Promise<Card>>();
/** What the card of a body of the library says of its simulation: which joint goes by which reading, and the values it runs with; no joints where the card says none or does not come. */
export const cardOf = (asset: string): Promise<Card> => { let c = cards.get(asset); if (!c) cards.set(asset, c = fetch(`/components/${encodeURIComponent(asset)}.json`).then((r) => r.json() as Promise<{ simulation?: { joints?: Joints; values?: Values } }>).then((card) => ({ joints: card.simulation?.joints ?? {}, ...(card.simulation?.values ? { values: card.simulation.values } : {}) }), () => ({ joints: {} }))); return c; };
/** m above the ground under a machine: a point that lies within another one's length and width has that one's floor under it, not the ground. */ const DECK = 1.4;

export class Shapes {
  private readonly all = new Map<string, One>(); private readonly group = new THREE.Group(); private many = 0; /** s of pictures: the indicators blink by it. */ private t = 0;
  /** The assets asked of the library, and whether it has each. */ private readonly has = new Map<string, boolean>();
  /** For whoever measures: how many are drawn as the library's body, and how many as a box. */
  get figures() { let bodies = 0, boxes = 0; for (const o of this.all.values()) if (o.body) bodies++; else if (o.box) boxes++; return { bodies, boxes }; }
  /** How one stands in the last picture: m above the sea under it, how it climbs, and how long and high it is. Nothing: not drawn, or no ground there yet. */
  stand(name: string) { const o = this.all.get(name); return o?.drawn && { ...o.drawn, length: o.body?.length ?? o.size[0], high: o.size[2] }; }
  /** A word of the session: where each stands after it. `lay`: the road a component is on, for its height, where the page may read it. One that is not
   *  told any more is gone. `usual`: the one that is drawn as the page's usual vehicle where it names no body: a plain car somebody rides along with.
   *  One that names no body and is no car by its size stays a box of that size, also when somebody rides along with it. */
  hear(world: World, shown: readonly Shown[], lay: (s: Shown) => Stepper | undefined, usual?: string) {
    const named = new Set<string>(); this.lay = lay;
    for (const s of shown) {
      named.add(s.name); const had = this.all.get(s.name), now = this.stood(world, s, had);
      if (had) { had.was = had.now; had.now = now; had.middle = s.middle; had.told = s; continue; }
      const one: One = { size: s.size, middle: s.middle, was: now, now, told: s, ...(s.body === undefined ? {} : { asset: s.body }) }; this.all.set(s.name, one); this.make(world, one, s, s.name === usual && !isBody(s));
    }
    for (const [name, o] of this.all) if (!named.has(name)) { this.drop(o); this.all.delete(name); }
  }
  private lay: (s: Shown) => Stepper | undefined = () => undefined;
  /** How one stands after a word, on the ground as it is built now. No `low`: no ground is there yet. A session whose time stands says its one word
   *  before the ground far from the eye is built, so `show` asks this again for whatever has no ground under it yet. */
  private stood(world: World, s: Shown, had: One | undefined): Stand {
      // one that lies in the water: at the water, level, and on no ground (the ground under it is the bed of the sea, and far out there is none built)
      if (s.draught !== undefined) return { ...s.place, ms: s.speed, ahead: s.middle, pitch: 0, roll: 0, says: s.says, ...(s.lamps ? { lamps: s.lamps } : {}), low: WATER };
      const c = world.country, reach = Math.min(s.size[0] / 4, 2), h = under(world, this.lay(s), s.name, s.place, (had?.now.low === undefined ? c.height(...c.into(s.place.east, s.place.north)) ?? 0 : had.now.low - (s.tilt ? 0 : s.up)) + .5), here = s.tilt ? onStone(world, s.place, h(0, 0)) : undefined, back = h(s.middle - reach, 0), front = h(s.middle + reach, 0);
      // tilted as its engine told, so far above the ground at its place, with the loose stone that lies there; or laid on the ground under the middle of its size,
      // and so far above it as its place says (`up`: one that flies)
      const lamps = s.lamps ? { lamps: s.lamps } : {}, now: Stand = s.tilt ? { ...s.place, ms: s.speed, ahead: 0, pitch: s.tilt.pitch, roll: s.tilt.roll, says: s.says, ...lamps, ...(here === undefined ? {} : { low: here + s.up }) }
        : { ...s.place, ms: s.speed, ahead: s.middle, pitch: 0, roll: 0, says: s.says, ...lamps, ...(back === undefined || front === undefined ? {} : { low: (back + front) / 2 + s.up, pitch: s.up > 0 ? 0 : Math.atan2(front - back, 2 * reach) }) };
      return now;
  }
  /** Its body of the library, as soon as that has come; until then, and where the library has none, its box. */
  private make(world: World, one: One, s: Shown, usual: boolean) {
    const box = () => { if (one.body || one.box) return; const [long, wide, high] = one.size, m = new THREE.Mesh(new THREE.BoxGeometry(long, high, wide).translate(0, high / 2, 0), new THREE.MeshStandardMaterial({ color: s.colour ?? "#5b6472", roughness: .7 })); m.castShadow = m.receiveShadow = true; one.box = m; this.group.add(m); };
    const asset = one.asset; if (asset === undefined ? !usual : this.has.get(asset) === false || this.many >= MOST) return box();
    this.many++; box();
    void (asset === undefined ? vehicle() : vehicle(asset, false)).then((v) => {
      if (asset !== undefined) this.has.set(asset, !!v); if (!v || this.all.get(s.name) !== one) { this.many--; v?.gone(); return; }
      if (one.box) { this.forget(one.box); delete one.box; } world.compile(v.root); one.body = v; this.group.add(v.root);
      if (asset !== undefined) void cardOf(asset).then(({ joints, values }) => { if (this.all.get(s.name) !== one) return; one.joints = joints; const c = Carried.of(v, values, this.group); if (c) { one.carried = c; world.compile(v.root); } });
    }, () => { this.many--; });
  }
  private forget(box: THREE.Mesh) { box.removeFromParent(); box.geometry.dispose(); (box.material as THREE.Material).dispose(); }
  private drop(o: One) { o.carried?.gone(); delete o.carried; if (o.body) { o.body.gone(); this.many--; } if (o.box) this.forget(o.box); }
  /** One picture of them, `part` of the way from the word before to the last. */
  show(world: World, part: number, dt: number) {
    if (this.all.size && !this.group.parent) world.scene.add(this.group); this.t += dt;
    for (const o of this.all.values()) {
      if (o.now.low === undefined && o.told) { const again = this.stood(world, o.told, o); if (again.low !== undefined) { if (o.was.low === undefined || o.was === o.now) o.was = again; o.now = again; world.moved = true; } }
      const { was: a, now: b } = o; if (b.low === undefined) { delete o.drawn; if (o.body) o.body.root.visible = false; if (o.box) o.box.visible = false; continue; }
      let d = b.yaw - a.yaw; d -= Math.round(d / TURN) * TURN; const on = (x: number, y: number) => x + (y - x) * part, yaw = a.yaw + d * part, east = on(a.east, b.east), north = on(a.north, b.north), low = on(a.low ?? b.low, b.low), pitch = on(a.pitch, b.pitch), roll = on(a.roll, b.roll), ms = on(a.ms, b.ms);
      o.drawn = { low, pitch };
      // m ahead of its place: the origin of the library's body, which lies behind the middle of its length, or the middle of its box
      const ahead = o.middle - (o.body?.mid ?? 0), [x, z] = world.country.into(east + Math.cos(yaw) * ahead, north + Math.sin(yaw) * ahead), y = low + Math.tan(pitch) * (ahead - b.ahead);
      if (o.body) {
        const v = o.body; v.root.visible = true; v.put([x, y, z], yaw, pitch, roll);
        // its lamps as its engine says them, and where it tells none the brakes of one that slows; its joints as its engine says them, else its wheels as its speed turns them
        const lit = b.lamps ? shining(b.lamps, this.t) : new Set(b.ms < a.ms - .02 ? ["brake"] : []);
        if (jointed(o.joints, b.says)) { v.pose(posed(o.joints, a.says, b.says, part)); v.light(lit, dt); } else v.move(dt, ms, 0, lit);
        // the stone in it, as full as its engine says, and what falls from it: down to another one's floor where it stands under the edge, else to the ground and the loose stone on it
        if (o.carried?.show(on(a.says.full ?? b.says.full ?? 0, b.says.full ?? 0), b.says.falls ?? 0, dt, (px, pz) => this.under(world, o, px, pz))) world.moved = true;
      } else if (o.box) { o.box.visible = true; o.box.position.set(x, o.told ? lyingIn(o.told, false) ?? y : y, z); o.box.rotation.set(roll, yaw, pitch, "YZX"); }
      if (dt > 0 && (Math.abs(ms) > 0 || !!o.joints && differs(o.joints, a.says, b.says))) world.moved = true;
    }
  }
  /** How high it is under a point of the scene, m above the sea, for what falls from `from`, or from one that is not drawn here. */
  under(world: World, from: One | undefined, x: number, z: number): number | undefined {
    for (const o of this.all.values()) {
      if (o === from || !o.drawn) continue; const [mx, mz] = world.country.into(o.now.east + Math.cos(o.now.yaw) * o.middle, o.now.north + Math.sin(o.now.yaw) * o.middle), far = Math.hypot(x - mx, z - mz);
      if (far < o.size[1] / 2 || far < o.size[0] / 2 && Math.abs((x - mx) * Math.sin(o.now.yaw) + (z - mz) * Math.cos(o.now.yaw)) < o.size[1] / 2) return o.drawn.low + DECK;
    }
    return world.lies?.(x, z) ?? world.country.height(x, z);
  }
  clear() { for (const o of this.all.values()) this.drop(o); this.all.clear(); this.group.removeFromParent(); }
}
