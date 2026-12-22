// A machine that a person drives, in its yard: the ground it digs, what lies in a bucket or on a lorry, what falls, the things around, and the
// places to look from: one outside, and those of the model. It takes a run that has a place and a world (shared/simulation.ts), the model and a renderer; it knows no page and no
// component by name. What the yard looks like is in drive-look.ts.
import * as THREE from "three";
import { OUTSIDE, viewsOf, type View } from "../../shared/manifest.ts";
import { inside } from "../../shared/ground.ts";
import type { Field, Place, Run, Simulation, World } from "../../shared/simulation.ts";
import { moveParts, turned } from "./component-view.ts";
import { BLURS, blur, type Blur } from "./drive-blur.ts";
import { Dash } from "./drive-screen.ts";
import { chance, DARK, Ground, surroundings, thing, type Around } from "./drive-look.ts";
import type { PlacedAsset } from "./room-assets-renderer.ts";
import { LAMP_ON, shines } from "../../shared/lamps.ts";

const { degToRad, radToDeg } = THREE.MathUtils, TILE = 64;
/** The picture from outside: how wide, and its height at least and at most. Every view of the model says its own; one that gives no height is never higher than this. */
const OUTER: Pick<View, "across" | "high"> = { across: degToRad(50), high: [degToRad(34), degToRad(66)] }, HIGHEST = degToRad(100);
/** How far above the level a driver sees at most (then the roof begins) and below it at least (there a tool on the ground has its edge); the share of the way to the tool that the head turns by itself. */
const ROOF = 24, EDGE = 36, SHARE = .5;
/** How far a look key turns the head, degrees, and how quickly it gets there and back (a share of what is left, a second). */
const ASIDE = 75, UP = 22, QUICK = 7;
/** The lengths of a machine that the yard's own distances fit, metres; one that is smaller or larger is looked at from as much nearer or farther. */
const FITS = [9, 12] as const;
/** The outside camera's distance: at first, at least and at most, metres, for a machine of such a length. What is small is not looked at from nearer than `NEAR` at first, and can be looked at from as far as `FAR`:
 *  it needs its surroundings more than its size in the picture. */
const AWAY = 19, CLOSEST = 7, FARTHEST = 60, NEAR = 2.5, FAR = 25;
/** The yard is what it is as long as the machine is no higher than this above the ground, metres; from there on sky, haze and shadow go with the height. */
const LOW = 2;
/** Things that keep the sky's light off the ground: half their length and width as shares of the whole, and how much and how softly (drive-look.ts, `Over`). */
/** What is narrower than this both ways keeps nothing out of sight, m. */ const BULKY = .5;
const SHADES: Readonly<Record<string, readonly [number, number, number, number]>> = { lorry: [.46, .44, DARK, 1], room: [.5, .5, .97, .15] };
/** Under a roof: how much of the sky's light is gone, how quickly the eye gets used to it (a share of what is left, a second), and how far from a wall the outside camera stays, m; the lamp that a machine has for it:
 *  candela, how far it shines, m, and half its cone, rad. */
const GLOOM = .94, USED = 4, OFF = .15, LAMP = [14, 25, .55] as const;
/** How model and run name the loads that are put on and taken off: where one hangs or stands on the machine; a load's own node (tagged `tag`), whose origin meets that place; the same load as a thing of the world,
 *  while nobody carries it; the setting that says which one is carried. A model without such nodes has none of this. */
const LOADS = { at: "D_load", tag: "load", node: "C_load_", thing: "load-", setting: "load" } as const;
/** How quickly a look to the side takes the outside camera round the machine, degrees a second. */
const ROUND = 60;
/** Where the outside camera starts: degrees round to the left from straight ahead, so behind it and to its right; what stands to its left is in the picture too. */
const BEHIND = 212, ABOVE = 13;

/** The picture's x, y, z are the yard's x, z, -y. */
function stand(o: THREE.Object3D, p: Place) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.roll, p.pitch, p.yaw, "ZYX")); o.position.set(p.x, p.z, -p.y); o.quaternion.set(q.x, q.z, -q.y, q.w);
}

/** One field of loose ground, as a net with a point for every square; the chip reads the heights, so that only they are sent when they change.
 *  It is cut in tiles; one on which nothing lies is two triangles, until something does. */
class Loose {
  /** Stands where the field lies; in it the net, its heights upwards. */
  readonly holder = new THREE.Group(); readonly net = new THREE.Group(); private readonly data: Float32Array<ArrayBuffer>; private readonly high: THREE.DataTexture; private readonly was: Int32Array; private seen = -1; private flat: { mesh: THREE.BufferGeometry; net: THREE.BufferAttribute; x: number; y: number; w: number; d: number }[] = [];
  constructor(private readonly field: Field, ground: Ground, private readonly heap: boolean) {
    const { long, wide, cell } = field; this.data = new Float32Array(long * wide * 2); this.was = field.heights.slice(); this.high = new THREE.DataTexture(this.data, long, wide, THREE.RGFormat, THREE.FloatType);
    const look = ground.material({ heights: this.high, cell, heap }), shade = ground.depth(this.high, cell, heap); if (heap) look.side = THREE.DoubleSide;
    for (let y = 0; y < wide - 1; y += TILE) for (let x = 0; x < long - 1; x += TILE) {
      const w = Math.min(TILE, long - 1 - x), d = Math.min(TILE, wide - 1 - y), at = new Float32Array((w + 1) * (d + 1) * 3), faces: number[] = [];
      for (let b = 0, k = 0; b <= d; b++) for (let a = 0; a <= w; a++, k += 3) { at[k] = x + a; at[k + 2] = y + b; if (a < w && b < d) { const i = b * (w + 1) + a; faces.push(i, i + 1, i + w + 1, i + 1, i + w + 2, i + w + 1); } }
      const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3)).setIndex(faces); g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x + w / 2 + .5) * cell, 1.5, -(y + d / 2 + .5) * cell), Math.hypot(w, d) / 2 * cell + 4);
      const m = new THREE.Mesh(g, look); m.customDepthMaterial = shade; m.castShadow = m.receiveShadow = true; this.net.add(m);
      if (!heap && !this.lies(x, y, w, d)) { this.flat.push({ mesh: g, net: g.index!, x, y, w, d }); const e = d * (w + 1); g.setIndex([0, w, e, w, e + w, e]); }
    }
    this.holder.add(this.net); this.follow();
  }
  /** Whether anything lies on these squares or next to them: a slope beside a tile would show in its light. */
  private lies(x: number, y: number, w: number, d: number) { const { long, wide, heights } = this.field; for (let b = Math.max(0, y - 1); b <= Math.min(wide - 1, y + d + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(long - 1, x + w + 1); a++) if (heights[b * long + a]) return true; return false; }
  /** What has sunk or risen since the last picture is fresh, and stays so; a load that is carried is neither. */
  follow() {
    const { heights, step, changed, long } = this.field; let left = long, right = 0, first = -1, last = 0; if (changed === this.seen) return; this.seen = changed; const { data, was } = this;
    for (let i = 0, n = heights.length; i < n; i++) { const h = heights[i]!, d = h - was[i]!; data[i * 2] = h * step; if (d) { if (!this.heap) data[i * 2 + 1] = Math.min(1, data[i * 2 + 1]! + Math.abs(d) * step * 9); was[i] = h; const x = i % long; if (x < left) left = x; if (x > right) right = x; if (first < 0) first = i; last = i; } }
    if (first >= 0) this.flat = this.flat.filter((t) => { if (right < t.x - 1 || left > t.x + t.w + 1 || last < (t.y - 1) * long || first > (t.y + t.d + 2) * long || !this.lies(t.x, t.y, t.w, t.d)) return true; t.mesh.setIndex(t.net); return false; });
    this.high.needsUpdate = true;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.net.children as THREE.Mesh[]) m.geometry.dispose(); this.high.dispose(); }
}

/** Stones on their way down, each as heavy as it looks, from a point of the line the load leaves down to where it lands. A load slides in jerks; what
 *  has left is therefore let go over a moment (`EVEN`, seconds) and reads as one stream. */
class Falling {
  private static readonly MOST = 5000; private static readonly EACH = 1; private static readonly EVEN = .12;
  readonly mesh: THREE.InstancedMesh; private readonly at = new Float32Array(Falling.MOST * 9); private next = 0; private due = 0; private held = 0; private from?: NonNullable<ReturnType<NonNullable<Run["world"]>>>["falling"][number]; private readonly rnd = chance(3); private live = false;
  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) * .7, p.getZ(i) * .85); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: .95 }), Falling.MOST); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; const c = new THREE.Color();
    for (let i = 0; i < Falling.MOST; i++) { const k = .09 + .13 * this.rnd(); this.mesh.setColorAt(i, c.setRGB(k * 1.06, k * .98, k * .86)); }
  }
  follow(all: NonNullable<ReturnType<NonNullable<Run["world"]>>>["falling"], seconds: number) {
    const { at, rnd } = this, o = new THREE.Object3D(); if (!all.length && !this.live) return;
    for (const x of all) { this.held += x.rate * seconds / Falling.EACH; this.from = x; }
    const go = this.held * Math.min(1, seconds / Falling.EVEN), f = this.from; this.held -= go; this.due += go;
    if (f) for (; this.due >= 1; this.due--) {
      const i = this.next++ % Falling.MOST * 9, k = rnd(), size = .03 + .07 * rnd() ** 2; at.set([f.from[0] + (f.to[0] - f.from[0]) * k + (rnd() - .5) * .25, f.from[1] + (f.to[1] - f.from[1]) * k + (rnd() - .5) * .25, f.from[2] + (f.to[2] - f.from[2]) * k + (rnd() - .5) * .2, (rnd() - .5) * .3, (rnd() - .5) * .3, -1.2 * rnd(), size, f.floor, rnd() * 6], i);
    }
    let n = 0; for (let i = 0; i < at.length; i += 9) if (at[i + 6]) {
      at[i + 5]! -= 9.81 * seconds; for (let k = 0; k < 3; k++) at[i + k]! += at[i + 3 + k]! * seconds; if (at[i + 2]! < at[i + 7]!) { at[i + 6] = 0; continue; }
      o.position.set(at[i]!, at[i + 2]!, -at[i + 1]!); const spin = at[i + 8]! + at[i + 2]! * 3; o.rotation.set(spin, spin * .7, 0); o.scale.setScalar(at[i + 6]!); o.updateMatrix(); this.mesh.setMatrixAt(n++, o.matrix);
    }
    this.mesh.count = n; this.live = n > 0 || this.held > 1; this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

/** A thing as it stands in the picture, with its size and its middle in its own axes. */
interface Standing { o: THREE.Object3D; size: THREE.Vector3; middle: THREE.Vector3; box: THREE.Box3; /** It can keep the machine out of sight: wires and poles cannot. */ bulky: boolean; /** Something is put into it: it has to stay in sight. */ takes: boolean }
const within = ({ o, size, middle }: Standing, p: THREE.Vector3) => { const q = o.worldToLocal(p.clone()).sub(middle); return Math.abs(q.x) < size.x / 2 && Math.abs(q.y) < size.y / 2 && Math.abs(q.z) < size.z / 2; };

export class Yard {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(50, 1, .1, 3000); /** Where it can be seen from, and where it is. */ readonly views: readonly View[]; eye = OUTSIDE;
  /** Where the head is turned to by hand, -1 to 1 to the left and up; it comes back by itself. And the outside camera: degrees round (from the way the machine heads) and up, metres away. */
  readonly look = { aside: 0, up: 0 }; /** The part it works with, by its name in the model. */ holds = ""; readonly round = { turn: BEHIND, up: ABOVE, away: AWAY };
  /** Whether what it works with is above the picture that a head sees, its middle and so most of it. */
  away = false;
  private readonly head = { aside: 0, up: 0 }; private readonly ground = new Ground(); private readonly machine = new THREE.Group(); private readonly falling = new Falling();
  private fields: Loose[] = []; private readonly things = new Map<string, Standing>(); /** Those one can be in; whether the eye is, how much it has got used to that, and the lamp. */ private rooms: Standing[] = []; private inside = 0; private dark = 0; private lamp?: THREE.SpotLight; /** The loads of the model by their nodes' names, each with the middle of its underside in its own axes. */ private readonly loads = new Map<string, { o: THREE.Object3D; under: THREE.Vector3 }>(); private tool?: THREE.Object3D; private corners: THREE.Vector3[] = []; private heading = 0; private around?: Around; private readonly size = new THREE.Vector3(); private readonly middle = new THREE.Vector3(); private run!: Run;
  /** The machine's longest side, m, and how much smaller or larger that is than usual. */ private readonly long: number; private readonly scale: number; /** The ground itself, the largest field; how high the machine is above it, m. */ private earth!: World["fields"][number]; private air = 0;
  /** What turns on and on, in groups that turn alike: how far round each is, and the discs of those that have blades. */ private readonly turns: { nodes: readonly string[]; angle: number; blurs: Blur[] }[]; private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** The machine's own screen, and the camera whose picture it shows going backwards: the one whose view is a mirror's. */ readonly dash?: Dash; private readonly behind = new THREE.PerspectiveCamera(60, 1, .08, 3000);
  /** The parts that light up, each mesh as it is and as it shines. */ private readonly lamps: { mesh: THREE.Mesh; id: string; lamp: string; off: THREE.Material; on: THREE.Material }[] = []; private burns = 0;
  constructor(private readonly renderer: THREE.WebGLRenderer, readonly model: PlacedAsset, run: Run, turning: readonly (readonly string[])[] = [], dash?: Simulation["dash"]) {
    this.views = viewsOf(model.asset.manifest.datums); const screen = dash && model.objects.get(dash.on); if (screen) { this.dash = new Dash(screen); this.behind.aspect = this.dash.shape; this.behind.fov = radToDeg(this.views.find((v) => v.mirror)?.high?.[0] ?? 1); this.behind.updateProjectionMatrix(); }
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .8; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    // the model is placed by a point of its floor; here its own origin stands where the run says
    const [x, y, z] = model.release.anchor, own = new THREE.Group(); own.position.set(x, z, -y); own.add(model.holder); this.machine.add(own); this.scene.add(this.machine, this.falling.mesh); for (const l of model.screenLights) l.removeFromParent();
    this.machine.updateMatrixWorld(true); for (const c of model.asset.manifest.components) { const o = c.tags.includes(LOADS.tag) && c.id.startsWith(LOADS.node) && model.objects.get(c.id); if (o) { const all = corners(o), [a, b] = [all[0]!, all[7]!]; this.loads.set(c.id, { o, under: new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, a.z) }); } }
    // on the card they stand around; here each is nowhere until the run says where, and none is part of the machine's size. Nor is what else the card shows around it: that stays behind
    for (const { o } of this.loads.values()) o.removeFromParent(); const { components, surfaces } = model.asset.manifest; for (const c of [...components, ...surfaces]) if (c.tags.includes("surroundings") && !this.loads.has(c.id)) model.objects.get(c.id)?.removeFromParent(); const box = new THREE.Box3().setFromObject(model.holder); box.getSize(this.size); box.getCenter(this.middle);
    if (run.lamps) for (const { id, lamp, lit } of components) if (lamp && lit) model.objects.get(id)?.traverse((mesh) => { if (!(mesh instanceof THREE.Mesh)) return; const off = mesh.material as THREE.MeshStandardMaterial, on = off.clone(); on.color.setRGB(0, 0, 0); on.emissive = new THREE.Color(lit); on.emissiveIntensity = LAMP_ON; this.lamps.push({ mesh, id, lamp, off, on }); });
    const { joints } = model.asset.manifest; this.turns = turning.map((parts) => parts.flatMap((n) => turned(model, n))).map((nodes) => ({ nodes, angle: 0, blurs: nodes.flatMap((n) => {
      const part = model.objects.get(n), j = joints.findLast((j) => j.child === n && j.type === "revolute"), on = j && model.objects.get(j.id); if (!part) return [];
      return blur(part, (on ?? part).getWorldPosition(new THREE.Vector3()), on ? new THREE.Vector3().fromArray(j!.axis!).transformDirection(on.matrixWorld) : new THREE.Vector3(0, 1, 0)) ?? [];
    }) }));
    const [least, most] = FITS; this.long = Math.max(...this.size.toArray()); this.scale = this.long < least ? this.long / least : Math.max(1, this.long / most); this.round.away = Math.max(NEAR, AWAY * this.scale); this.begin(run);
  }
  /** How near and how far the outside camera can be, m; and how low: what flies can be looked up at. */
  get range(): readonly [number, number] { return [CLOSEST * this.scale, Math.max(FAR, FARTHEST * this.scale)]; }
  get lowest() { return this.air > LOW ? -85 : 2; }
  /** How high the ground lies under a point of the picture: straight between the middles of its squares, as it is drawn. */
  private below(x: number, z: number) {
    const { field: { long, wide, cell, step, heights }, at } = this.earth, [a, b] = inside(at, x, -z), u = a / cell - .5, v = b / cell - .5, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * long + i; if (i < 0 || j < 0 || i >= long - 1 || j >= wide - 1) return at.z;
    return at.z + step * ((heights[k]! * (1 - s) + heights[k + 1]! * s) * (1 - t) + (heights[k + long]! * (1 - s) + heights[k + long + 1]! * s) * t);
  }
  /** Another run in the same yard. */
  begin(run: Run) {
    this.run = run; for (const f of this.fields) f.dispose(); this.put([]); const world = run.world!();
    const area = ({ field: f }: typeof world.fields[number]) => f.long * f.wide * f.cell * f.cell, most = Math.max(...world.fields.map(area)); this.earth = world.fields.find((f) => area(f) === most)!;
    this.fields = world.fields.map((f) => {
      const loose = new Loose(f.field, this.ground, area(f) < most), { holder, net } = loose, node = f.on ? this.model.objects.get(f.on) : undefined;
      // a node of the model has its z up, the picture its y
      if (node) { if (!this.tool) { this.tool = node; this.holds = f.on!; this.corners = corners(node); } holder.position.set(f.at.x, f.at.y, f.at.z); holder.quaternion.setFromEuler(new THREE.Euler(f.at.roll, f.at.pitch, f.at.yaw, "ZYX")); net.rotation.x = Math.PI / 2; node.add(holder); } else { stand(holder, f.at); this.scene.add(holder); holder.updateMatrixWorld(); }
      if (area(f) === most && !this.around) { const { long, wide, cell } = f.field; this.around = surroundings(this.scene, this.renderer, this.ground, Math.max(long, wide) * cell, holder.localToWorld(new THREE.Vector3(long * cell / 2, 0, -wide * cell / 2)), this.scale); }
      return loose;
    });
    this.put(world.things); Object.assign(this.round, { turn: BEHIND, up: ABOVE }); this.heading = run.place!().yaw;
    // where there is a dark room the machine has a lamp, beside the first of its own eyes
    const eye = this.rooms.length && !this.lamp ? this.model.objects.get(this.views.find((v) => v.node)?.node ?? "") : undefined; if (eye) { const [, far, half] = LAMP, l = this.lamp = new THREE.SpotLight(0xfff1dc, 0, far, half, .6, 2); l.target.position.set(1, 0, 0); eye.add(l, l.target); }
  }
  /** Every thing where it stands now: what is new is made, what is no longer there is taken away. A thing has the shape it was first told with for as long as it keeps its
   *  name. The first three that can keep the sky's light off the ground do so (the machine itself is the first of the four). */
  private put(all: World["things"]) {
    const { over } = this.ground, gone = new Set(this.things.keys()); let n = 0; this.rooms = []; for (const t of all) {
      gone.delete(t.id); let x = this.things.get(t.id);
      if (!x) { const o = new THREE.Group(), own = this.loads.get(t.id.replace(LOADS.thing, LOADS.node)), made = own ? new THREE.Group().add(own.o) : thing(t.is, t.boxes); if (own) { own.o.position.copy(own.under).negate(); own.o.quaternion.identity(); } made.rotation.x = -Math.PI / 2; o.add(made); const b = new THREE.Box3().setFromObject(made); x = { o, size: b.getSize(new THREE.Vector3()), middle: b.getCenter(new THREE.Vector3()), box: b, bulky: t.boxes.some(({ size }) => [...size].sort((p, q) => q - p)[1]! >= BULKY), takes: t.is === "lorry" }; this.things.set(t.id, x); this.scene.add(o); }
      stand(x.o, t.at); if (t.is === "room") this.rooms.push(x); const shade = SHADES[t.is]; if (!shade || n + 1 >= over.size.length) continue;
      const c = x.middle.clone().applyEuler(new THREE.Euler(0, t.at.yaw, 0)), [along, across, much, soft] = shade; over.at[++n]!.set(x.o.position.x + c.x, x.o.position.z + c.z, Math.cos(t.at.yaw), Math.sin(t.at.yaw)); over.size[n]!.set(x.size.x * along, x.size.z * across, much, soft);
    }
    // a load of the model is taken out before its stand is thrown away, and hangs on the machine if the run says so
    const hold = this.model.objects.get(LOADS.at), carried = LOADS.node + this.run.settings[LOADS.setting]; for (const [id, { o }] of this.loads) { if (gone.has(id.replace(LOADS.node, LOADS.thing)) || o.parent === hold && id !== carried) o.removeFromParent(); if (id === carried && hold && !o.parent) { hold.add(o); o.position.set(0, 0, 0); o.quaternion.identity(); } }
    for (const id of gone) { this.clear(this.things.get(id)!.o); this.things.delete(id); } for (const s of over.size.slice(n + 1)) s.set(0, 0, 0, 1);
  }
  private clear(o: THREE.Object3D) { o.removeFromParent(); o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); for (const x of [m.material].flat()) x.dispose(); } }); }
  /** The machine and its yard as the run is now. `seconds` of the run since the last time; `joints` as a component's view poses a model; `rates`: how many times a second each group turns. */
  follow(joints: Readonly<Record<string, number>>, rates: readonly number[], seconds: number) {
    const angles: Record<string, number> = {}; for (const [i, t] of this.turns.entries()) { const rate = rates[i] ?? 0; if (!this.calm) t.angle = (t.angle + Math.min(rate, BLURS) * 2 * Math.PI * seconds) % (2 * Math.PI); for (const b of t.blurs) b.show(rate > BLURS); for (const n of t.nodes) angles[n] = t.angle; }
    const at = this.run.place!(), world = this.run.world!(), { over } = this.ground; moveParts(this.model, joints, angles); stand(this.machine, at); this.machine.updateMatrixWorld(true);
    if (this.lamps.length) { const lit = this.run.lamps!(); this.burns += seconds; for (const l of this.lamps) l.mesh.material = lit.includes(l.lamp) && shines(l.id, l.lamp, this.burns, this.calm) ? l.on : l.off; }
    for (const f of this.fields) f.follow(); this.put(world.things); this.falling.follow(world.falling, seconds);
    const c = this.middle.clone().applyEuler(new THREE.Euler(0, at.yaw, 0)); over.at[0]!.set(at.x + c.x, -at.y + c.z, Math.cos(at.yaw), Math.sin(at.yaw));
    // the higher it is, the less sky it keeps off the ground and the softer the edge of that; half a metre is how much the ground under a machine on wheels can be uneven
    this.air = at.z - this.below(at.x, -at.y); const up = Math.max(0, this.air - .5); over.size[0]!.set(this.size.x * .42, this.size.z * .36, DARK * Math.exp(-2 * up / this.long), Math.max(.15, Math.min(1, this.scale)) + .3 * up);
  }
  /** The way it heads: one that bends, midway between its own way and its tool's. Bent on the spot both halves turn, each against the other, and this stays. */
  private get way() {
    const v = this.tool && new THREE.Vector3(0, 1, 0).applyQuaternion(this.tool.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(this.machine.quaternion.clone().invert());      // the tool's left, whatever its tilt
    return this.run.place!().yaw + (v ? Math.atan2(-v.x, -v.z) / 2 : 0);
  }
  get view() { return this.views.find((v) => v.id === this.eye)!; }
  /** How far the outside camera still has to turn. */
  private get left() { const d = this.way - this.heading; return Math.atan2(Math.sin(d), Math.cos(d)); }
  /** Puts the camera where it belongs and draws, into the renderer's own picture or into a texture. `real`: seconds since the last picture. */
  draw(wide: number, high: number, real: number, into: THREE.WebGLRenderTarget | null = null) {
    const { camera: c, head, look, machine, renderer, around, view } = this, on = view.node ? this.model.objects.get(view.node) : undefined, k = 1 - Math.exp(-real * QUICK), m = machine.position, own = new THREE.Vector3(m.x, m.y + this.size.y / 2, m.z), room = this.rooms.find((x) => within(x, own));
    for (const way of ["aside", "up"] as const) { head[way] += (look[way] - head[way]) * k; if (Math.abs(look[way] - head[way]) < .002) head[way] = look[way]; }
    const left = this.left; this.heading += Math.abs(left) < .002 ? left : left * k;
    const { across, high: [least, most] = [0, HIGHEST] } = on ? view : OUTER, nearer = view.zoom ? Math.max(1, ...[this.run.read()[view.zoom] ?? 1].flat()) : 1; c.aspect = wide / high;
    c.fov = radToDeg(2 * Math.atan(Math.tan(Math.max(least, Math.min(most, across ? 2 * Math.atan(Math.tan(across / 2) / c.aspect) : least)) / 2) / nearer)); let near = .08;
    if (!on) {
      this.round.turn += look.aside * ROUND * real; const a = this.heading + degToRad(this.round.turn), e = degToRad(this.round.up), d = this.round.away, at = new THREE.Vector3(m.x, m.y + this.size.y * .4, m.z);
      // never under the ground: a small machine is seen from so near that the slope behind it can be in the way; what stands before a large one, a heap, it looks through. What is nearer than the machine can be is not drawn
      c.position.set(at.x + Math.cos(a) * Math.cos(e) * d, at.y + Math.sin(e) * d, at.z - Math.sin(a) * Math.cos(e) * d); const ground = this.below(c.position.x, c.position.z), floor = this.scale < 1 ? ground : Math.min(m.y, ground); c.position.y = Math.max(floor + Math.max(.12, .4 * Math.min(1, this.scale)), c.position.y);
      // in a room one looks at it from in there, as far back as the first wall
      if (room) { room.o.updateMatrixWorld(true); const way = c.position.clone().sub(at), far = way.length(), wall = new THREE.Raycaster(at, way.normalize(), 0, far).intersectObject(room.o, true)[0]; if (wall) c.position.copy(at).addScaledVector(way, Math.max(OFF, wall.distance - OFF)); }
      near = Math.max(.02, Math.min(.3, .75 * (c.position.y - floor), .3 * (c.position.distanceTo(at) - this.long / 2), room ? OFF / 3 : 1)); c.up.set(0, 1, 0); c.lookAt(at); this.ground.clear.eye.value.copy(c.position); this.ground.clear.at.value.set(m.x, m.y, m.z, this.size.x / 2);
    } else {
      // an eye looks along its x with its z up
      on.getWorldPosition(c.position); on.getWorldQuaternion(c.quaternion);
      let turn = 0, down = 0;
      if (view.head) {      // the head turns to the tool by itself, and goes up with it until the roof begins
        const back = c.quaternion.clone().invert(), see = (p: THREE.Vector3) => p.sub(c.position).applyQuaternion(back), to = this.tool && see(this.tool.getWorldPosition(new THREE.Vector3())); if (to) turn = Math.atan2(to.y, to.x) * SHARE;
        const top = Math.max(-90, ...this.corners.map((p) => { const v = see(p.clone().applyMatrix4(this.tool!.matrixWorld)); return radToDeg(Math.atan2(v.z, v.x * Math.cos(turn) + v.y * Math.sin(turn))); })), roof = c.fov / 2 - ROOF; down = Math.max(roof, Math.min(c.fov / 2 - top, Math.max(roof, EDGE - c.fov / 2)));
      }
      if (view.head || view.look) { turn += degToRad(head.aside * ASIDE); down -= head.up * UP; } down = degToRad(down);
      c.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, down, turn, "ZYX"))).multiply(AHEAD);
    }
    // as a room's walls go when one looks in from outside: whatever stands between the eye and the machine is not drawn, a lorry is seen through, and gravel sinks out of the line (drive-look.ts)
    const see = new THREE.Ray(), hit = new THREE.Vector3(), low = m.y + this.size.y * .2, whole = [m, ...(this.tool ? [this.tool.getWorldPosition(new THREE.Vector3())] : [])].map((p) => new THREE.Vector3(p.x, low, p.z)); if (on) this.ground.clear.at.value.w = 0;
    for (const { o, box, bulky, takes } of this.things.values()) {
      const a = o.worldToLocal(c.position.clone()), hides = !on && bulky && whole.some((p) => { const b = o.worldToLocal(p.clone()); see.set(a, b.clone().sub(a).normalize()); return !!see.intersectBox(box, hit) && hit.distanceTo(a) < b.distanceTo(a); }); if (!takes) o.visible = !hides; else if (!!o.userData.through !== hides) { o.userData.through = hides; o.traverse((x) => { if (x instanceof THREE.Mesh) Object.assign(x.material, { transparent: hides, opacity: hides ? .3 : 1, depthWrite: !hides, needsUpdate: true }); }); }
    }
    if (this.rooms.length) {
      this.inside = Number(this.rooms.some((x) => within(x, c.position))); this.dark += (this.inside - this.dark) * (1 - Math.exp(-real * USED)); if (Math.abs(this.inside - this.dark) < .005) this.dark = this.inside;
      around?.dim(this.dark * GLOOM); if (this.lamp) this.lamp.intensity = room ? LAMP[0] : 0;
    }
    const up = Math.max(0, this.air - LOW), f = new THREE.Vector3(1, 0, 0).applyQuaternion(machine.quaternion); c.near = near; c.far = around?.rise(up, c.position) ?? c.far; around?.shine(new THREE.Vector3(m.x + f.x * 5, m.y, m.z + f.z * 5), up); c.updateProjectionMatrix();
    c.updateMatrixWorld(); const middle = on && view.head && this.tool ? this.corners[0]!.clone().lerp(this.corners[7]!, .5).applyMatrix4(this.tool.matrixWorld).applyMatrix4(c.matrixWorldInverse) : undefined; this.away = !!middle && middle.z < 0 && middle.applyMatrix4(c.projectionMatrix).y > 1;
    const rear = on && !view.mirror && this.dash && this.model.objects.get(this.views.find((v) => v.mirror)?.node ?? ""); if (rear) { rear.getWorldPosition(this.behind.position); rear.getWorldQuaternion(this.behind.quaternion).multiply(AHEAD); this.dash!.lookBack(renderer, this.scene, this.behind, c); }
    renderer.setRenderTarget(into); renderer.render(this.scene, c); renderer.setRenderTarget(null);
  }
  /** Whether the head or the outside camera is still on its way, or the eye not yet used to the dark. */
  get turning() { return this.dark !== this.inside || this.head.aside !== this.look.aside || this.head.up !== this.look.up || this.eye === OUTSIDE && (!!this.look.aside || Math.abs(this.left) > 1e-6); }
  dispose() { this.lamp?.target.removeFromParent(); this.lamp?.removeFromParent(); this.lamp?.dispose(); for (const t of this.turns) for (const b of t.blurs) b.dispose(); for (const f of this.fields) f.dispose(); this.put([]); this.falling.dispose(); this.around?.dispose(); this.ground.dispose(); this.dash?.dispose(); this.model.dispose(); }
}
/** The corners of the box round a part, in its own axes. */
function corners(o: THREE.Object3D) {
  o.updateWorldMatrix(true, true); const box = new THREE.Box3(), back = o.matrixWorld.clone().invert(); o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(back.clone().multiply(m.matrixWorld))); } });
  return [box.min, box.max].flatMap((a) => [box.min, box.max].flatMap((b) => [box.min, box.max].map((c) => new THREE.Vector3(a.x, b.y, c.z))));
}
/** From a camera that looks along -z with its y up to an eye that looks along x with its z up. */
const AHEAD = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
