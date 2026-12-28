// The shapes of a session's components that the page's plain cars are not (not the bodies on a told line, ../bodies.ts, nor the units of ../others.ts): one whose "3d" visual names a body, and one that is no car by its size
// (a train, a ship, a machine). A body the page's library has is drawn as the library has it, on the ground or on the road its engine names. One the
// library has not, or that names none, is a box of its size in its colour: so the model's own view draws it too. Nothing is decided here: each stands
// where its engine said, between the two words the picture lies between.
import * as THREE from "three"; import type { Stepper } from "@leitbild/street"; import { under } from "../traffic.ts"; import { vehicle, type Vehicle } from "../vehicle.ts"; import type { World } from "../world.ts";
import type { Place } from "./place.ts"; import type { Shown } from "./visual.ts";

/** So many bodies of the library at once; one more is a box. Each is a whole model, not a copy as the plain cars are. */ export const MOST = 12;

interface Stand extends Place { low?: number; pitch: number; ms: number }
interface One { asset?: string; body?: Vehicle; box?: THREE.Mesh; size: readonly [number, number, number]; was: Stand; now: Stand; /** As it was last drawn: the height under it and how it climbs. */ drawn?: { low: number; pitch: number } }
const TURN = 2 * Math.PI;

export class Shapes {
  private readonly all = new Map<string, One>(); private readonly group = new THREE.Group(); private many = 0;
  /** The assets asked of the library, and whether it has each. */ private readonly has = new Map<string, boolean>();
  /** For whoever measures: how many are drawn as the library's body, and how many as a box. */
  get figures() { let bodies = 0, boxes = 0; for (const o of this.all.values()) if (o.body) bodies++; else if (o.box) boxes++; return { bodies, boxes }; }
  /** How one stands in the last picture: m above the sea under it, how it climbs, and how long and high it is. Nothing: not drawn, or no ground there yet. */
  stand(name: string) { const o = this.all.get(name); return o?.drawn && { ...o.drawn, length: o.body?.length ?? o.size[0], high: o.size[2] }; }
  /** A word of the session: where each stands after it. `lay`: the road a component is on, for its height, where the page may read it. One that is not
   *  told any more is gone. `usual`: the one that is drawn as the page's usual vehicle where it names no body: a plain car somebody rides along with. */
  hear(world: World, shown: readonly Shown[], lay: (s: Shown) => Stepper | undefined, usual?: string) {
    const named = new Set<string>(), c = world.country;
    for (const s of shown) {
      named.add(s.name); const had = this.all.get(s.name), reach = Math.min(s.size[0] / 4, 2), h = under(world, lay(s), s.name, s.place, (had?.now.low ?? c.height(...c.into(s.place.east, s.place.north)) ?? 0) + .5), back = h(-reach, 0), front = h(reach, 0);
      const now: Stand = { ...s.place, ms: s.speed, pitch: 0, ...(back === undefined || front === undefined ? {} : { low: (back + front) / 2, pitch: Math.atan2(front - back, 2 * reach) }) };
      if (had) { had.was = had.now; had.now = now; continue; }
      const one: One = { size: s.size, was: now, now, ...(s.body === undefined ? {} : { asset: s.body }) }; this.all.set(s.name, one); this.make(world, one, s, s.name === usual);
    }
    for (const [name, o] of this.all) if (!named.has(name)) { this.drop(o); this.all.delete(name); }
  }
  /** Its body of the library, as soon as that has come; until then, and where the library has none, its box. */
  private make(world: World, one: One, s: Shown, usual: boolean) {
    const box = () => { if (one.body || one.box) return; const [long, wide, high] = one.size, m = new THREE.Mesh(new THREE.BoxGeometry(long, high, wide).translate(0, high / 2, 0), new THREE.MeshStandardMaterial({ color: s.colour ?? "#5b6472", roughness: .7 })); m.castShadow = m.receiveShadow = true; one.box = m; this.group.add(m); };
    const asset = one.asset; if (asset === undefined ? !usual : this.has.get(asset) === false || this.many >= MOST) return box();
    this.many++; box();
    void (asset === undefined ? vehicle() : vehicle(asset, false)).then((v) => {
      if (asset !== undefined) this.has.set(asset, !!v); if (!v || this.all.get(s.name) !== one) { this.many--; v?.gone(); return; }
      if (one.box) { this.forget(one.box); delete one.box; } world.compile(v.root); one.body = v; this.group.add(v.root);
    }, () => { this.many--; });
  }
  private forget(box: THREE.Mesh) { box.removeFromParent(); box.geometry.dispose(); (box.material as THREE.Material).dispose(); }
  private drop(o: One) { if (o.body) { o.body.gone(); this.many--; } if (o.box) this.forget(o.box); }
  /** One picture of them, `part` of the way from the word before to the last. */
  show(world: World, part: number, dt: number) {
    if (this.all.size && !this.group.parent) world.scene.add(this.group);
    for (const o of this.all.values()) {
      const { was: a, now: b } = o; if (b.low === undefined) { delete o.drawn; if (o.body) o.body.root.visible = false; if (o.box) o.box.visible = false; continue; }
      let d = b.yaw - a.yaw; d -= Math.round(d / TURN) * TURN; const on = (x: number, y: number) => x + (y - x) * part, yaw = a.yaw + d * part, east = on(a.east, b.east), north = on(a.north, b.north), low = on(a.low ?? b.low, b.low), pitch = on(a.pitch, b.pitch), ms = on(a.ms, b.ms);
      o.drawn = { low, pitch };
      if (o.body) {
        // the library's body has its origin under the rear axle, and the place told is the middle of its length
        const v = o.body, [x, z] = world.country.into(east - Math.cos(yaw) * v.mid, north - Math.sin(yaw) * v.mid); v.root.visible = true; v.put([x, low - Math.tan(pitch) * v.mid, z], yaw, pitch, 0); v.move(dt, ms, 0, new Set(b.ms < a.ms - .02 ? ["brake"] : []));
      } else if (o.box) { const [x, z] = world.country.into(east, north); o.box.visible = true; o.box.position.set(x, low, z); o.box.rotation.set(0, yaw, pitch, "YZX"); }
      if (dt > 0 && Math.abs(ms) > 0) world.moved = true;
    }
  }
  clear() { for (const o of this.all.values()) this.drop(o); this.all.clear(); this.group.removeFromParent(); }
}
