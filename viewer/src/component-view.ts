// One component's 3-D model alone on a plain floor, for the component page (component-app.ts): turn, pick a part, fade or hide
// the rest, cut it open. It loads and places the model as the scene does (room-assets-renderer.ts) and uses the scene's light.
// It uses exactly one shadowed directional light: the scene's changed light code acts only with two (light-chunks.ts).
// Everything that can be seen or hidden is one small record, Look: the address of a view, a step of a job and a model taken apart
// are all a Look.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { JointValue } from "../../shared/pose.ts";
import type { RoomPerson, RoomRelease } from "../../shared/room.ts";
import { disposeRoomAsset, loadRoomAsset, PlacedAsset, type RoomAsset } from "./room-assets-renderer.ts";
import { LIGHTING } from "./room-lighting-params.ts";
import type { RoomAvatar } from "./room-person-renderer.ts";

export type Axis = "x" | "y" | "z";
/** node ids are the model's. rest: what is drawn of everything but the chosen part. cut: where the plane stands between the model's
 *  two ends along a model axis (0 to 1), and which side of it is taken away. */
export interface Look {
  part?: string; rest: "shown" | "faded" | "hidden"; hidden: readonly string[];
  cut?: { axis: Axis; at: number; away: 1 | -1 }; pose: Record<string, JointValue>;
}
export const PLAIN: Look = { rest: "shown", hidden: [], pose: {} };

const FOV = 30, TURN_MS = 480, START = new THREE.Vector3(.86, .3, 1);
const ACCENT = new THREE.Color(0x1d8f77), CHOSEN = 0x80;
/** What was cut, in one family of warm tones: the parts take them in turn, so that neighbours can be told apart. */
const CUT_FACES = [0xdcc3a0, 0xc9a27c, 0xe6d6bd, 0xb98f6a, 0xd2b08c].map((c) => new THREE.Color(c));
/** The bars over the picture take this much of its foot, in pixels. */
const FOOT = 70;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What is faded: only its outline shows, so that many layers over each other stay clear; never over the chosen part, which marks
 *  its own pixels in the stencil (CHOSEN; the count of the cut faces uses the other bits). */
const faded = (planes: THREE.Plane[]) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, clipping: true, clippingPlanes: planes, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilFuncMask: CHOSEN,
  uniforms: { ink: { value: new THREE.Color(0x46635b) } },
  vertexShader: `
#include <clipping_planes_pars_vertex>
    varying vec3 vN, vV;
    void main() {
#include <begin_vertex>
#include <project_vertex>
#include <clipping_planes_vertex>
      vN = normalMatrix * normal; vV = -mvPosition.xyz; }`,
  fragmentShader: `
#include <clipping_planes_pars_fragment>
    uniform vec3 ink; varying vec3 vN, vV;
    void main() {
#include <clipping_planes_fragment>
      float edge = 1. - abs(dot(normalize(vN), normalize(vV)));
      gl_FragColor = vec4(ink, .025 + .3 * edge * edge * edge); }`,
});

/** Whether every edge of a mesh joins two triangles: only a closed solid has a cut face that can be filled. */
const CLOSED = new WeakMap<THREE.BufferGeometry, boolean>();
export function closedSolid(g: THREE.BufferGeometry): boolean {
  const known = CLOSED.get(g); if (known !== undefined) return known;
  const p = g.attributes.position!, index = g.index, ids = new Map<string, number>(), at = new Int32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const k = Math.round(p.getX(i) * 1e5) + "," + Math.round(p.getY(i) * 1e5) + "," + Math.round(p.getZ(i) * 1e5);
    let n = ids.get(k); if (n === undefined) ids.set(k, n = ids.size); at[i] = n;
  }
  const open = new Map<number, number>(), n = ids.size;
  for (let i = 0; i < (index?.count ?? p.count); i += 3) {
    const t = [0, 1, 2].map((j) => at[index ? index.getX(i + j) : i + j]!);
    if (t[0] === t[1] || t[1] === t[2] || t[2] === t[0]) continue;
    for (let j = 0; j < 3; j++) { const a = t[j]!, b = t[(j + 1) % 3]!, k = Math.min(a, b) * n + Math.max(a, b); open.set(k, (open.get(k) ?? 0) + (a < b ? 1 : -1)); }
  }
  const closed = [...open.values()].every((x) => x === 0);
  CLOSED.set(g, closed); return closed;
}

export class ComponentView {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, .01, 100);
  private readonly controls: OrbitControls;
  private readonly key = new THREE.DirectionalLight(0xffffff, LIGHTING.daylight.key);
  private readonly floor = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.ShadowMaterial({ opacity: .2 }));
  private readonly plane = new THREE.Plane();
  private readonly planes: THREE.Plane[] = [];
  private readonly fade = faded(this.planes);
  private readonly caps = new THREE.Group();
  private readonly people = new THREE.Group();
  private readonly environment: THREE.WebGLRenderTarget;
  private asset?: RoomAsset; placed?: PlacedAsset;
  private readonly own = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private readonly box = new THREE.Box3();
  private look: Look = PLAIN; private over?: string;
  private frame = 0; private move?: { from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3]; start: number };
  private readonly watch: ResizeObserver;
  /** Which node a pick on a mesh means (component-app.ts knows the parts). */
  partOf: (node: string) => string | undefined = (n) => n;

  constructor(private readonly host: HTMLElement, private readonly on: { pick(node?: string): void; hover(node: string | undefined, x: number, y: number): void }) {
    const r = this.renderer, c = r.domElement;
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = LIGHTING.daylight.exposure;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.localClippingEnabled = true; r.setClearColor(0, 0);
    c.setAttribute("aria-label", "3-D model. Drag to turn, scroll to zoom, click a part."); c.tabIndex = 0;
    host.append(c);
    const pmrem = new THREE.PMREMGenerator(r), studio = new RoomEnvironment();
    this.environment = pmrem.fromScene(studio, .04); studio.dispose(); pmrem.dispose();
    this.scene.environment = this.environment.texture; this.scene.environmentIntensity = LIGHTING.daylight.environment;
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.radius = LIGHTING.key.radius;
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true;
    this.scene.add(new THREE.HemisphereLight(0xebf1f3, 0x9da697, LIGHTING.daylight.sky), this.key, this.key.target, this.floor, this.caps, this.people);
    this.controls = new OrbitControls(this.camera, c);
    Object.assign(this.controls, { enableDamping: !still(), dampingFactor: .12, zoomToCursor: true, maxPolarAngle: Math.PI * .93 });
    this.controls.addEventListener("change", () => this.draw()); this.controls.addEventListener("start", () => { this.move = undefined; });
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize();
    this.pointer(c);
  }

  private pointer(c: HTMLCanvasElement) {
    let down: [number, number] | undefined, next: PointerEvent | undefined;
    c.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; this.hover(); });
    c.addEventListener("pointerup", (e) => {
      if (down && e.button === 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) this.on.pick(this.hit(e)); down = undefined;
    });
    c.addEventListener("pointermove", (e) => {
      if (down || e.pointerType === "touch") return;
      if (!next) requestAnimationFrame(() => { const at = next!; next = undefined; if (!down) this.hover(this.hit(at), at); });
      next = e;
    });
    c.addEventListener("pointerleave", () => this.hover());
    c.addEventListener("keydown", (e) => {
      const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!turn) return;
      e.preventDefault(); const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
      s.theta += turn[0]! * .12; s.phi = Math.min(this.controls.maxPolarAngle, Math.max(.05, s.phi + turn[1]! * .12));
      this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(s)); this.controls.update(); this.draw();
    });
  }
  private hover(node?: string, at?: PointerEvent) {
    if (node !== this.over) { this.over = node; this.paint(); }
    this.renderer.domElement.style.cursor = node ? "pointer" : ""; this.on.hover(node, at?.clientX ?? 0, at?.clientY ?? 0);
  }
  /** The part under the pointer: through what is hidden, faded or cut away. Where the plane cuts a solid open, the first face behind
   *  it is that solid's inside, so the cut face picks its own part. */
  private hit(e: PointerEvent): string | undefined {
    const r = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera);
    const solid = (this.placed?.parts ?? []).filter((m) => m.visible && m.material !== this.fade);
    const sides = solid.map((m) => [m.material].flat().map((x) => x.side));
    if (this.look.cut) for (const m of solid) for (const x of [m.material].flat()) x.side = THREE.DoubleSide;
    const first = ray.intersectObjects(solid, false).find((h) => !this.look.cut || this.plane.distanceToPoint(h.point) >= 0);
    solid.forEach((m, i) => [m.material].flat().forEach((x, j) => { x.side = sides[i]![j]!; }));
    return first && this.partOf(String(first.object.userData.roomMember));
  }

  /** `root`: only this node of the model and what is under it. */
  async show(release: RoomRelease, current: () => boolean, root?: string): Promise<boolean> {
    const asset = await loadRoomAsset(release);
    if (!current()) { disposeRoomAsset(asset); return false; }
    this.clear(); this.asset = asset;
    const p = this.placed = new PlacedAsset(asset, release, "component");
    // the area lights of lit screens are for a room; here they would only cost
    for (const l of p.screenLights) l.removeFromParent();
    this.scene.add(p.holder); p.holder.updateMatrixWorld(true);
    const kept = new Set<THREE.Object3D>(); if (root) p.objects.get(root)?.traverse((o) => { kept.add(o); });
    for (const m of p.parts) { if (root && !kept.has(m)) { m.visible = false; continue; } this.own.set(m, m.material); for (const x of [m.material].flat()) { x.clippingPlanes = this.planes; x.clipShadows = true; } }
    this.box.makeEmpty(); for (const m of this.own.keys()) this.box.expandByObject(m);
    const s = this.box.getBoundingSphere(new THREE.Sphere()), k = this.key, cam = k.shadow.camera;
    this.camera.near = s.radius / 60; this.camera.far = s.radius * 40; this.camera.updateProjectionMatrix();
    this.controls.minDistance = s.radius / 12; this.controls.maxDistance = s.radius * 12;
    k.target.position.copy(s.center); k.position.copy(s.center).add(new THREE.Vector3(-.55, 1.5, .9).normalize().multiplyScalar(s.radius * 3));
    Object.assign(cam, { left: -s.radius * 1.5, right: s.radius * 1.5, top: s.radius * 1.5, bottom: -s.radius * 1.5, near: s.radius, far: s.radius * 6 }); cam.updateProjectionMatrix();
    k.shadow.normalBias = s.radius * .004; k.shadow.bias = -.0004;
    this.floor.position.set(s.center.x, this.box.min.y - s.radius * .0005, s.center.z); this.floor.scale.setScalar(s.radius * 6);
    this.fit(undefined, true);
    return true;
  }
  private clear() {
    if (this.placed) this.scene.remove(this.placed.holder);
    this.uncap(); this.own.clear(); this.placed = undefined; this.over = undefined; this.look = PLAIN; this.asked = false; { const o = this.someone?.object(); if (o) o.visible = false; }
    if (this.asset) disposeRoomAsset(this.asset); this.asset = undefined; this.draw();
  }
  hide() { this.clear(); }

  /** The meshes of a node and of everything under it. */
  private under(node: string): Set<THREE.Mesh> {
    const out = new Set<THREE.Mesh>(); this.placed?.objects.get(node)?.traverse((o) => { if (o instanceof THREE.Mesh && this.own.has(o)) out.add(o); }); return out;
  }
  /** Where a node is, as it is drawn now; the whole model without one. */
  private bounds(node?: string) {
    const b = new THREE.Box3(); for (const m of node ? this.under(node) : this.own.keys()) b.expandByObject(m); return b.isEmpty() ? this.box.clone() : b;
  }
  /** Turns the camera to the whole model (and the person beside it), or to one part with some of what is round it, keeping the side
   *  it is seen from: as near as every corner of its box stays in the picture. */
  fit(node?: string, start = false) {
    const b = this.bounds(node), whole = this.box.getBoundingSphere(new THREE.Sphere()).radius, mid = new THREE.Vector3(), c = this.renderer.domElement;
    if (node) b.expandByScalar(Math.max(b.getBoundingSphere(new THREE.Sphere()).radius * .3, whole * .04)); else if (this.someone?.object()?.visible) b.union(this.someone.box()!);
    b.getCenter(mid);
    const away = (start ? START.clone() : this.camera.position.clone().sub(this.controls.target)).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(away).normalize(), up = away.clone().cross(right), half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const high = half * (1 - (FOOT + 40) / Math.max(240, c.clientHeight)), wide = half * this.camera.aspect * .9; let far = 0;
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(mid), near = p.dot(away);
      far = Math.max(far, near + Math.abs(p.dot(right)) / wide, near + Math.abs(p.dot(up)) / high);
    }
    const to = mid.clone().add(away.multiplyScalar(far));
    if (start || still()) { this.controls.target.copy(mid); this.camera.position.copy(to); this.controls.update(); this.draw(); return; }
    this.move = { from: [this.controls.target.clone(), this.camera.position.clone()], to: [mid, to], start: performance.now() }; this.draw();
  }

  /** Somebody of average height beside the model, for its size: at its front left corner as the first view shows it. */
  private someone?: RoomAvatar; private asked = false;
  async person(on: boolean, from?: RoomRelease): Promise<boolean> {
    this.asked = on;
    if (!on) { const o = this.someone?.object(); if (o) o.visible = false; this.draw(); return true; }
    if (!from || !this.placed) return false;
    const { RoomAvatar } = await import("./room-person-renderer.ts"), model = this.placed, current = () => this.asked && this.placed === model;
    if (!current()) return false;
    const who: RoomPerson = { id: "scale", label: "Person", stand: { x: this.box.min.x - .4, y: -this.box.max.z, heading: -30, release: from.id },
      state: { style: "dressed", sex: "female", tone: "medium", glasses: false, headset: false, preset: null, body: {}, posture: "standing" } };
    const a = this.someone ??= new RoomAvatar(this.renderer, async () => {});
    await a.stand(this.people, from, who, {}, current);
    if (!current()) return false;
    const cam = this.key.shadow.camera; a.setKey(this.key.color, this.key.intensity, false, { half: (cam.right - cam.left) / 2, range: cam.far - cam.near });
    this.people.position.y = this.floor.position.y; this.people.updateMatrixWorld(true); this.draw();
    await a.completeTextures().catch(() => {}); this.draw(); return true;
  }
  /** The vertical plane most square to where the camera stands, its near half taken away. */
  facing(axis?: Axis): { axis: Axis; away: 1 | -1 } {
    const d = this.camera.position.clone().sub(this.controls.target), model = { x: d.x, y: -d.z, z: d.y };
    const a = axis ?? (Math.abs(model.x) > Math.abs(model.y) ? "x" : "y"); return { axis: a, away: model[a] >= 0 ? 1 : -1 };
  }

  set(look: Look) {
    if (!this.placed) return;
    if (JSON.stringify(look.pose) !== JSON.stringify(this.look.pose)) this.placed.apply({ x: 0, y: 0, yaw: 0, pose: look.pose } as Parameters<PlacedAsset["apply"]>[0], false);
    this.look = look; this.placed.holder.updateMatrixWorld(true);
    this.planes.length = 0;
    if (look.cut) {
      // the model's x, y, z are the picture's x, -z, y; what lies on the plane's positive side stays
      const { axis, at, away } = look.cut, n = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] }[axis] as [number, number, number], normal = new THREE.Vector3(...n);
      const [lo, hi] = [this.box.min, this.box.max].map((v) => v.dot(normal)).sort((a, b) => a - b) as [number, number];
      this.plane.set(normal.multiplyScalar(-away), away * (lo + (hi - lo) * at)); this.planes.push(this.plane);
    }
    this.paint();
  }

  /** Every mesh in its place in the look: its own material, the fade, or not drawn; the chosen part and the one pointed at lit. */
  private paint() {
    const { part, rest, hidden } = this.look, chosen = part ? this.under(part) : undefined, over = this.over ? this.under(this.over) : undefined, gone = new Set(hidden.flatMap((n) => [...this.under(n)]));
    for (const [m, own] of this.own) {
      const other = !!chosen && !chosen.has(m);
      m.visible = !gone.has(m) && !(other && rest === "hidden"); m.material = other && rest === "faded" ? this.fade : own; m.castShadow = m.material !== this.fade;
      for (const x of [own].flat()) Object.assign(x, chosen?.has(m) ? { stencilWrite: true, stencilRef: CHOSEN, stencilWriteMask: CHOSEN, stencilZPass: THREE.ReplaceStencilOp } : { stencilWrite: false });
      const lit = chosen?.has(m) && rest === "shown" ? .34 : over?.has(m) ? .16 : 0;
      for (const x of [own].flat()) if (x instanceof THREE.MeshStandardMaterial && !x.emissiveMap) {
        x.userData.glowed ??= x.emissive.clone(); x.emissive.copy(x.userData.glowed as THREE.Color).lerp(ACCENT, lit);
      }
    }
    this.cap(); this.draw();
  }

  /** The cut faces: for each closed solid the plane goes through, its back faces count up and its front faces down in the stencil,
   *  which leaves a count where the plane is inside it; there a flat face is drawn and the count cleared for the next solid. */
  private uncap() { for (const o of [...this.caps.children]) { this.caps.remove(o); if (o.userData.face) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } } }
  private cap() {
    this.uncap(); if (!this.look.cut) return;
    let order = 10; const members = [...new Set([...this.own.keys()].map((m) => m.userData.roomMember))], turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.plane.normal.clone().negate());
    for (const [m, own] of this.own) {
      if (!m.visible || m.material === this.fade || Array.isArray(own)) continue;
      m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
      const s = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
      if (Math.abs(this.plane.distanceToPoint(s.center)) > s.radius) continue;
      const closed = closedSolid(m.geometry); own.side = closed ? THREE.FrontSide : THREE.DoubleSide; if (!closed) continue;
      for (const pass of this.count) {
        const x = new THREE.Mesh(m.geometry, pass); x.matrixAutoUpdate = false; x.matrix.copy(m.matrixWorld); x.renderOrder = order; this.caps.add(x);
      }
      const face = new THREE.Mesh(new THREE.PlaneGeometry(s.radius * 2, s.radius * 2), new THREE.MeshStandardMaterial({
        color: CUT_FACES[members.indexOf(m.userData.roomMember) % CUT_FACES.length], roughness: .85, metalness: 0, emissive: (own as THREE.MeshStandardMaterial).emissive, side: THREE.DoubleSide, stencilWrite: true, stencilRef: CHOSEN, stencilFuncMask: CHOSEN - 1,
        stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ReplaceStencilOp }));
      this.plane.projectPoint(s.center, face.position); face.quaternion.copy(turn); face.renderOrder = order + 1; face.receiveShadow = true; face.userData.face = true;
      this.caps.add(face); order += 2;
    }
  }
  private readonly count = [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]].map(([side, op]) => new THREE.MeshBasicMaterial({
    side: side as THREE.Side, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: this.planes, stencilWrite: true, stencilWriteMask: CHOSEN - 1, stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: op as THREE.StencilOp, stencilZFail: op as THREE.StencilOp, stencilZPass: op as THREE.StencilOp }));

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.camera.aspect = w / h; this.camera.setViewOffset(w, h, 0, FOOT / 2, w, h); this.renderer.setSize(w, h); this.draw();
  }
  draw() { this.frame ||= requestAnimationFrame((now) => {
    this.frame = 0;
    if (this.move) {
      const { from, to, start } = this.move, t = Math.min(1, Math.max(0, (now - start) / TURN_MS)), k = 1 - (1 - t) ** 3;
      this.controls.target.lerpVectors(from[0], to[0], k); this.camera.position.lerpVectors(from[1], to[1], k); if (t === 1) this.move = undefined;
    }
    if (this.controls.update() || this.move) this.draw();
    this.renderer.render(this.scene, this.camera); this.host.dataset.drawn = String(Number(this.host.dataset.drawn ?? 0) + 1);
  }); }
  dispose() { cancelAnimationFrame(this.frame); this.watch.disconnect(); this.controls.dispose(); this.clear(); this.environment.dispose(); this.renderer.dispose(); }
}
