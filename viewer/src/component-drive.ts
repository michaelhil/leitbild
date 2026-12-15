// A machine that a person drives, in its yard: the ground it digs, what lies in a bucket or on a lorry, what falls, the things around, and three
// places to look from. It takes a run that has a place and a world (shared/simulation.ts), the model and a renderer; it knows no page and no
// component by name. What the yard looks like is in drive-look.ts.
import * as THREE from "three";
import type { Field, Place, Run, Simulation } from "../../shared/simulation.ts";
import { moveParts } from "./component-view.ts";
import { chance, Ground, REACH, sunward, surroundings, thing } from "./drive-look.ts";
import { Dash } from "./drive-screen.ts";
import type { PlacedAsset } from "./room-assets-renderer.ts";

/** Where it is seen from. The model says where a seated person's eye and a rear camera are (datums, x the way they look). */
export const EYES = [["cab", "Cab"], ["outside", "Outside"], ["rear", "Rear"]] as const;
export type Eye = typeof EYES[number][0];
const EYE = "D_eye_seated", REAR = "D_camera_rear";
/** The picture: degrees across, and its height at least and at most; the rear one always has the same height, so that it holds the skyline and the machine's own tail. */
const PICTURE = { cab: [75, 52, 66], outside: [50, 34, 66], rear: [0, 92, 92] } as const;
/** How far above the level a driver sees at most (then the roof begins) and below it at least (there a tool on the ground has its edge); the share of the way to the tool that the head turns by itself. */
const ROOF = 24, EDGE = 36, SHARE = .5;
/** How far a look key turns the head, degrees, and how quickly it gets there and back (a share of what is left, a second). */
const ASIDE = 75, UP = 22, QUICK = 7;
/** How quickly a look to the side takes the outside camera round the machine, degrees a second. */
const ROUND = 60;
/** Where the outside camera starts: degrees round to the left from straight ahead, so behind it and to its right; what stands to its left is in the picture too. */
const BEHIND = 212, ABOVE = 13;
const { degToRad } = THREE.MathUtils, TILE = 64;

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

export class Yard {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(50, 1, .1, 3000); eye: Eye = "outside";
  /** Where the head is turned to by hand, -1 to 1 to the left and up; it comes back by itself. And the outside camera: degrees round (from the way the machine heads) and up, metres away. */
  readonly look = { aside: 0, up: 0 }; /** The part it works with, by its name in the model. */ holds = ""; readonly round = { turn: BEHIND, up: ABOVE, away: 19 };
  /** Whether what it works with is above the cab's picture, its middle and so most of it. */
  away = false;
  private readonly head = { aside: 0, up: 0 }; private readonly ground = new Ground(); private readonly machine = new THREE.Group(); private readonly falling = new Falling();
  private fields: Loose[] = []; private things: { o: THREE.Object3D; box: THREE.Box3; /** Something is put into it: it has to stay in sight. */ takes: boolean }[] = []; private tool?: THREE.Object3D; private corners: THREE.Vector3[] = []; private heading = 0; private around?: ReturnType<typeof surroundings>; private readonly size = new THREE.Vector3(); private readonly middle = new THREE.Vector3(); private run!: Run;
  /** The machine's own screen. */ readonly dash?: Dash; private readonly behind = new THREE.PerspectiveCamera(PICTURE.rear[1], 1, .08, 3000);
  constructor(private readonly renderer: THREE.WebGLRenderer, readonly model: PlacedAsset, run: Run, dash?: Simulation["dash"]) {
    const screen = dash && model.objects.get(dash.on); if (screen) { this.dash = new Dash(screen); this.behind.aspect = this.dash.shape; this.behind.updateProjectionMatrix(); }
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .8; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    // the model is placed by a point of its floor; here its own origin stands where the run says
    const [x, y, z] = model.release.anchor, own = new THREE.Group(); own.position.set(x, z, -y); own.add(model.holder); this.machine.add(own); this.scene.add(this.machine, this.falling.mesh); for (const l of model.screenLights) l.removeFromParent();
    this.machine.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(model.holder); box.getSize(this.size); box.getCenter(this.middle); this.begin(run);
  }
  /** Another run in the same yard. */
  begin(run: Run) {
    this.run = run; for (const f of this.fields) f.dispose(); for (const t of this.things) this.clear(t.o); const world = run.world!(), { over } = this.ground; for (const s of over.size) s.set(0, 0);
    const area = ({ field: f }: typeof world.fields[number]) => f.long * f.wide * f.cell * f.cell, most = Math.max(...world.fields.map(area));
    this.fields = world.fields.map((f) => {
      const loose = new Loose(f.field, this.ground, area(f) < most), { holder, net } = loose, node = f.on ? this.model.objects.get(f.on) : undefined;
      // a node of the model has its z up, the picture its y
      if (node) { if (!this.tool) { this.tool = node; this.holds = f.on!; this.corners = corners(node); } holder.position.set(f.at.x, f.at.y, f.at.z); holder.quaternion.setFromEuler(new THREE.Euler(f.at.roll, f.at.pitch, f.at.yaw, "ZYX")); net.rotation.x = Math.PI / 2; node.add(holder); } else { stand(holder, f.at); this.scene.add(holder); holder.updateMatrixWorld(); }
      if (area(f) === most && !this.around) { const { long, wide, cell } = f.field; this.around = surroundings(this.scene, this.renderer, this.ground, Math.max(long, wide) * cell, holder.localToWorld(new THREE.Vector3(long * cell / 2, 0, -wide * cell / 2))); }
      return loose;
    });
    this.things = world.things.map((t, i) => { const o = new THREE.Group(), made = thing(t.is, t.boxes); made.rotation.x = -Math.PI / 2; o.add(made); stand(o, t.at); this.scene.add(o); const b = new THREE.Box3().setFromObject(made), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()).applyEuler(new THREE.Euler(0, t.at.yaw, 0)); if (t.is === "lorry") over.at[i + 1]?.set(o.position.x + c.x, o.position.z + c.z, Math.cos(t.at.yaw), Math.sin(t.at.yaw)); if (t.is === "lorry") over.size[i + 1]?.set(s.x * .46, s.z * .44); return { o, box: b, takes: t.is === "lorry" }; });
    Object.assign(this.round, { turn: BEHIND, up: ABOVE }); this.heading = run.place!().yaw;
  }
  private clear(o: THREE.Object3D) { o.removeFromParent(); o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); for (const x of [m.material].flat()) x.dispose(); } }); }
  /** The machine and its yard as the run is now. `seconds` of the run since the last time; `joints` and `turning` as a component's view poses a model. */
  follow(joints: Readonly<Record<string, number>>, turning: readonly string[], angle: number, seconds: number) {
    const at = this.run.place!(), { over } = this.ground; moveParts(this.model, joints, turning, angle); stand(this.machine, at); this.machine.updateMatrixWorld(true);
    for (const f of this.fields) f.follow(); this.falling.follow(this.run.world!().falling, seconds);
    const c = this.middle.clone().applyEuler(new THREE.Euler(0, at.yaw, 0)); over.at[0]!.set(at.x + c.x, -at.y + c.z, Math.cos(at.yaw), Math.sin(at.yaw)); over.size[0]!.set(this.size.x * .42, this.size.z * .36);
  }
  /** The way it heads: one that bends, midway between its own way and its tool's. Bent on the spot both halves turn, each against the other, and this stays. */
  private get way() {
    const v = this.tool && new THREE.Vector3(0, 1, 0).applyQuaternion(this.tool.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(this.machine.quaternion.clone().invert());      // the tool's left, whatever its tilt
    return this.run.place!().yaw + (v ? Math.atan2(-v.x, -v.z) / 2 : 0);
  }
  /** How far the outside camera still has to turn. */
  private get left() { const d = this.way - this.heading; return Math.atan2(Math.sin(d), Math.cos(d)); }
  /** Puts the camera where it belongs and draws, into the renderer's own picture or into a texture. `real`: seconds since the last picture. */
  draw(wide: number, high: number, real: number, into: THREE.WebGLRenderTarget | null = null) {
    const { camera: c, head, look, machine, renderer, around } = this, on = this.model.objects.get(this.eye === "rear" ? REAR : EYE), k = 1 - Math.exp(-real * QUICK), m = machine.position;
    for (const way of ["aside", "up"] as const) { head[way] += (look[way] - head[way]) * k; if (Math.abs(look[way] - head[way]) < .002) head[way] = look[way]; }
    const left = this.left; this.heading += Math.abs(left) < .002 ? left : left * k;
    const [across, least, most] = PICTURE[this.eye]; c.aspect = wide / high; c.fov = Math.max(least, Math.min(most, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(degToRad(across) / 2) / c.aspect)))); c.near = this.eye === "outside" ? .3 : .08; c.updateProjectionMatrix();
    if (this.eye === "outside") {
      this.round.turn += look.aside * ROUND * real; const a = this.heading + degToRad(this.round.turn), e = degToRad(this.round.up), d = this.round.away, at = new THREE.Vector3(m.x, m.y + this.size.y * .4, m.z);
      c.position.set(at.x + Math.cos(a) * Math.cos(e) * d, Math.max(m.y + .4, at.y + Math.sin(e) * d), at.z - Math.sin(a) * Math.cos(e) * d); c.up.set(0, 1, 0); c.lookAt(at); this.ground.clear.eye.value.copy(c.position); this.ground.clear.at.value.set(m.x, m.y, m.z, this.size.x / 2);
    } else {
      // an eye looks along its x with its z up; without one, from the top of the model along the model
      if (on) { on.getWorldPosition(c.position); on.getWorldQuaternion(c.quaternion); } else { c.position.copy(m).add(new THREE.Vector3(0, this.size.y * (this.eye === "rear" ? .6 : .9), 0)); c.quaternion.copy(machine.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); if (this.eye === "rear") c.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI)); }
      let turn = 0, down = 0;
      if (this.eye === "cab") {      // the head turns to the tool by itself, and goes up with it until the roof begins
        const back = c.quaternion.clone().invert(), see = (p: THREE.Vector3) => p.sub(c.position).applyQuaternion(back), to = this.tool && see(this.tool.getWorldPosition(new THREE.Vector3())); if (to) turn = Math.atan2(to.y, to.x) * SHARE;
        const top = Math.max(-90, ...this.corners.map((p) => { const v = see(p.clone().applyMatrix4(this.tool!.matrixWorld)); return THREE.MathUtils.radToDeg(Math.atan2(v.z, v.x * Math.cos(turn) + v.y * Math.sin(turn))); })), roof = c.fov / 2 - ROOF; down = Math.max(roof, Math.min(c.fov / 2 - top, Math.max(roof, EDGE - c.fov / 2)));
      }
      turn += degToRad(head.aside * ASIDE); down = degToRad(down - head.up * UP);
      c.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, down, turn, "ZYX"))).multiply(AHEAD);
    }
    // as a room's walls go when one looks in from outside: whatever stands between the eye and the machine is not drawn, a lorry is seen through, and gravel sinks out of the line (drive-look.ts)
    const out = this.eye === "outside", see = new THREE.Ray(), hit = new THREE.Vector3(), low = m.y + this.size.y * .2, whole = [m, ...(this.tool ? [this.tool.getWorldPosition(new THREE.Vector3())] : [])].map((p) => new THREE.Vector3(p.x, low, p.z)); if (!out) this.ground.clear.at.value.w = 0;
    for (const { o, box, takes } of this.things) {
      const a = o.worldToLocal(c.position.clone()), hides = out && whole.some((p) => { const b = o.worldToLocal(p.clone()); see.set(a, b.clone().sub(a).normalize()); return !!see.intersectBox(box, hit) && hit.distanceTo(a) < b.distanceTo(a); }); if (!takes) o.visible = !hides; else if (!!o.userData.through !== hides) { o.userData.through = hides; o.traverse((x) => { if (x instanceof THREE.Mesh) Object.assign(x.material, { transparent: hides, opacity: hides ? .3 : 1, depthWrite: !hides, needsUpdate: true }); }); }
    }
    c.updateMatrixWorld(); const middle = this.eye === "cab" && this.tool ? this.corners[0]!.clone().lerp(this.corners[7]!, .5).applyMatrix4(this.tool.matrixWorld).applyMatrix4(c.matrixWorldInverse) : undefined; this.away = !!middle && middle.z < 0 && middle.applyMatrix4(c.projectionMatrix).y > 1;
    if (around) {      // the shadow's square goes along with the machine, in whole points of its map, so that its edges do not swim
      const { sun } = around, way = sunward(new THREE.Vector3()), grid = REACH * 2 / sun.shadow.mapSize.x * 8, f = new THREE.Vector3(1, 0, 0).applyQuaternion(machine.quaternion); sun.target.position.set(Math.round((m.x + f.x * 5) / grid) * grid, 0, Math.round((m.z + f.z * 5) / grid) * grid); sun.position.copy(sun.target.position).addScaledVector(way, 70); sun.target.updateMatrixWorld();
    }
    const rear = this.eye === "cab" && this.dash && this.model.objects.get(REAR); if (rear) { rear.getWorldPosition(this.behind.position); rear.getWorldQuaternion(this.behind.quaternion).multiply(AHEAD); this.dash!.lookBack(renderer, this.scene, this.behind, c); }
    renderer.setRenderTarget(into); renderer.render(this.scene, c); renderer.setRenderTarget(null);
  }
  /** Whether the head or the outside camera is still on its way. */
  get turning() { return this.head.aside !== this.look.aside || this.head.up !== this.look.up || this.eye === "outside" && (!!this.look.aside || Math.abs(this.left) > 1e-6); }
  dispose() { for (const f of this.fields) f.dispose(); for (const t of this.things) this.clear(t.o); this.falling.dispose(); this.around?.dispose(); this.ground.dispose(); this.dash?.dispose(); this.model.dispose(); }
}
/** The corners of the box round a part, in its own axes. */
function corners(o: THREE.Object3D) {
  o.updateWorldMatrix(true, true); const box = new THREE.Box3(), back = o.matrixWorld.clone().invert(); o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(back.clone().multiply(m.matrixWorld))); } });
  return [box.min, box.max].flatMap((a) => [box.min, box.max].flatMap((b) => [box.min, box.max].map((c) => new THREE.Vector3(a.x, b.y, c.z))));
}
/** From a camera that looks along -z with its y up to an eye that looks along x with its z up. */
const AHEAD = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
