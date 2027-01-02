// One component's 3-D model alone on a plain floor, for the component page (component-app.ts): turn, pick a part, fade or hide
// the rest, cut it open. It loads and places the model as the scene does (room-assets-renderer.ts) and uses the scene's light.
// It uses exactly one shadowed directional light: the scene's changed light code acts only with two (light-chunks.ts).
// Everything that can be seen or hidden is one small record, Look: the address of a view, a step of a job and a model taken apart
// are all a Look.
import type { EyeMoves } from "@leitbild/view"; import { mouseOn } from "./mouse.ts";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { ManifestWay, ManifestWork } from "../../shared/manifest.ts";
import { place } from "../../shared/reach.ts";
import type { JointValue } from "../../shared/pose.ts";
import { cutColour, shades, type Face } from "./component-cut.ts";
import { upright } from "./component-upright.ts";
import type { SettingRows } from "./setting-rows.ts";
import type { RoomPerson, RoomRelease } from "../../shared/room.ts";
import { disposeRoomAsset, loadRoomAsset, PlacedAsset, type RoomAsset } from "./room-assets-renderer.ts"; import { type BoxModel, Cargo, fullDeck, partOf as boxPart, PLAIN as PLAIN_BOXES } from "../../packages/place/cargo.ts";
import { LIGHTING } from "./room-lighting-params.ts";
import type { RoomAvatar } from "./room-person-renderer.ts";
import type { HeadsetHost, HeadsetMode, HeadsetStart } from "./headset.ts";

/** A layer no camera looks at: what is on it is not drawn, and can still be picked. */ const UNSEEN = 5;
/** The component in a headset (headset.ts). The wearer starts on the floor on the side the model is seen from, as far
 *  from its middle as its half size and `clear` metres more, and at least its half size times `fit` (so that all of it
 *  comes into sight); in virtual reality the floor reaches `reach` metres and turns from its own colour into the plain sky's
 *  between the two distances of `fade`. A component whose top is lower than `top` metres stands on a plinth that brings its top
 *  there (seen as on a worktop, not at the wearer's feet), `margin` metres wider than it all round, unless somebody is shown with
 *  it: people stand on the floor. Viewing choices. */
const HEADSET_VIEW = { clear: .8, fit: 1.6, floor: 0xdfe2d9, sky: 0xeef0ea, reach: 60, fade: [15, 58] as [number, number], top: .9, margin: .05, plinth: 0xcdd1c7 };
/** A level floor that turns into the sky far away. Coloured so itself: fog would have the shader of every material built again. */
function openFloor() {
  const { floor, sky, reach, fade } = HEADSET_VIEW, g = new THREE.RingGeometry(0, reach, 96, 30).rotateX(-Math.PI / 2), at = g.attributes.position!, near = new THREE.Color(floor), far = new THREE.Color(sky);
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => near.clone().lerp(far, THREE.MathUtils.smoothstep(Math.hypot(at.getX(i), at.getZ(i)), ...fade)).toArray()).flat(), 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
}
export type Axis = "x" | "y" | "z";
export type Out = Readonly<Record<string, number>>;
/** node ids are the model's. rest: what is drawn of everything but the chosen part. cut: where the plane stands between the model's
 *  two ends along a model axis (0 to 1), and which side of it is taken away. out: how far parts are on their way out, 0 to 1;
 *  a model is cut or taken apart, not both: in a cut only what a step of a job moves is out; whole: parts the cut goes round, as a drawing leaves a shaft. lit: the parts it is about, faint: drawn as an
 *  outline only, marks: those past a limit, 1 to watch and 2 to act on. covers: a lid where each of these
 *  parts was, water: those of them that are water, wide: how wide it is where the opening is narrower than the part. tubes: a see-through tube over a part, or round one that is out. */
export interface Look {
  part?: string; rest: "shown" | "faded" | "hidden"; hidden: readonly string[];
  cut?: { axis: Axis; at: number; away: 1 | -1 }; out?: Out; lit?: readonly string[]; faint?: readonly string[]; whole?: readonly string[]; marks?: Readonly<Record<string, 1 | 2>>; covers?: readonly string[]; water?: readonly string[]; wide?: Readonly<Record<string, number>>; tubes?: readonly { node: string; high: number }[]; pose: Record<string, JointValue>;
}
/** Somebody at work at an opening of the model or in the open, in the model's own frame: at which place (shared/reach.ts), how high the feet are and how far
 *  the opening's lower edge is above them, whose body, and the points they look for, seen or not. */
export interface AtWork { work: ManifestWork; k: number; feet: number; edge: number; sex: "female" | "male"; shape: Record<string, number>; points: { at: [number, number, number]; seen: boolean }[] }
/** The toes of a standing figure are this far in front of where it stands (metres). */
const TOES = .19, SEEN = 0x1f8a5e;
export const PLAIN: Look = { rest: "shown", hidden: [], pose: {} };

/** The model's x, y, z are the picture's x, -z, y. */
const PICTURE = { x: "x", y: "z", z: "y" } as const;
const FOV = 30, TURN_MS = 480, REST_MS = 200, START: Side = [.86, .3, 1], { clamp, degToRad, radToDeg } = THREE.MathUtils, HALF = Math.tan(degToRad(FOV / 2));
/** Where the camera stands, seen from the model: east, up, south in the picture. */
export type Side = [number, number, number];
/** The side that the first two numbers of eye() mean: degrees round the model from its x towards its y, and degrees up. */
/** The side that the parts come out on, where the usual one hardly shows it. */
export function outSide(ways: readonly ManifestWay[], usual: Side): Side {
  let x = 0, z = 0; for (const { moves } of ways) { const a = moves.reduce((s, m) => s + m[0], 0), b = moves.reduce((s, m) => s - m[1], 0), long = Math.hypot(a, b); if (long > .05) { x += a / long; z += b / long; } }
  const all = Math.hypot(x, z), [east, , south] = usual; return all < ways.length * .4 || (x * east + z * south) / all / Math.hypot(east, south) > .25 ? usual : [x / all, .53, z / all];
}
export const sideAt = (azimuth: number, elevation: number): Side => { const a = degToRad(azimuth), e = degToRad(clamp(elevation, -89.99, 89.99)); return [Math.cos(e) * Math.cos(a), Math.sin(e), -Math.cos(e) * Math.sin(a)]; };
/** Of average height, m. */
const TALL = 1.63;
/** Where a standing person is: somebody of so much height, wherever the arms are. */
const standing = (x: number, y: number, z: number, height: number) => new THREE.Box3(new THREE.Vector3(x - .32, y, z - .32), new THREE.Vector3(x + .32, y + height + .06, z + .32));
/** Water from its coldest to its hottest (Simulation.warmth). */
const COLD = new THREE.Color(0x2f78c4), MILD = new THREE.Color(0xd9c9b4), HOT = new THREE.Color(0xc8402c), warm = (k: number) => k < .5 ? COLD.clone().lerp(MILD, k * 2) : MILD.clone().lerp(HOT, k * 2 - 1);
const ACCENT = new THREE.Color(0x1d8f77), MARKS = { 1: new THREE.Color(0xe2a21c), 2: new THREE.Color(0xcf3b22) } as const, LID = 0xe0912f, CHOSEN = 0x80;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What is faded: only its outline shows, and of many layers over each other the nearest alone (its depth is laid down first, FADED), so that a
 *  model of any density stays clear; never over the chosen part, which marks its own pixels in the stencil (CHOSEN; the count of the cut faces
 *  uses the other bits). */
const faded = (planes: THREE.Plane[]) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, clipping: true, clippingPlanes: planes, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilFuncMask: CHOSEN,
  blending: THREE.NormalBlending, premultipliedAlpha: true, uniforms: { ink: { value: new THREE.Color(0x46635b) } },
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
      gl_FragColor = vec4(ink, 1.) * (.04 + .55 * edge * edge * edge); }`,
});

/** When what is faded is drawn: after all else, over what stands behind it and never in front of the chosen part. First how far away all
 *  of it is (a twin of each mesh, `twins`), then, one later, its look, so that its nearest surface alone shows. */
const FADED = 2e4;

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

/** What turns when a part does: itself, or where it hangs on no joint and parts right under it do (one kind of propeller, at four places), each of those. */
export function turned(p: PlacedAsset, part: string): readonly string[] {
  const { joints, components } = p.asset.manifest, hangs = (n: string) => joints.some((j) => j.child === n && j.type === "revolute"), each = hangs(part) ? [] : components.filter((c) => c.parent === part && hangs(c.id)); return each.length ? each.map((c) => c.id) : [part];
}

/** Puts joints of a model where they stand now (metres or radians, no further than they go), every other as it was built, and turns parts each by
 *  its angle from how it was built (`angles`, by node): about the axis of the joint that a part hangs on, or else about the upright one of the model (which may lean) through where it stands. */
export function moveParts(p: PlacedAsset, joints: Readonly<Record<string, number>>, angles: Readonly<Record<string, number>>) {
  const all = p.asset.manifest.joints, hung = new Map(Object.keys(angles).map((n) => [n, all.findLast((j) => j.child === n && j.type === "revolute")])), pose: Record<string, JointValue> = {};
  for (const j of all) if (joints[j.id] !== undefined) pose[j.id] = clamp(joints[j.id]!, j.lower, j.upper);
  for (const [n, j] of hung) if (j) pose[j.id] = (j.neutral as number) + angles[n]!;
  p.apply({ x: 0, y: 0, yaw: 0, pose } as Parameters<PlacedAsset["apply"]>[0], false);
  for (const [n, j] of hung) { const o = p.objects.get(n); if (!o || j) continue; const still = (o.userData.still ??= o.quaternion.clone()) as THREE.Quaternion, up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.holder.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()); o.quaternion.setFromAxisAngle(up, angles[n]!).multiply(still); }
  p.holder.updateMatrixWorld(true);
}

/** What a hand has taken hold of in the picture (component-move.ts): it follows the hand, from where it was pressed (dx, dy) and on the canvas (x, y). */
export interface Grab { move(dx: number, dy: number, x: number, y: number): void; end(keep: boolean): void }

export class ComponentView {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, .01, 100);
  private readonly controls: OrbitControls;
  private readonly key = new THREE.DirectionalLight(0xffffff, LIGHTING.daylight.key);
  private readonly floor = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.ShadowMaterial({ opacity: .2 }));
  /** Where the floor is: under the model, or at its own floor (D_floor, the holder's origin) where it reaches below that, as a pump into its pit. */
  private ground = 0;
  private readonly plane = new THREE.Plane();
  private readonly planes: THREE.Plane[] = [];
  private readonly fade = faded(this.planes); private readonly depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, clippingPlanes: this.planes });
  private readonly twins = new Map<THREE.Mesh, THREE.Mesh>();
  private readonly caps = new THREE.Group();
  /** Somebody has been shown: the programs a person is drawn with are there. */
  private met = false;
  private readonly people = new THREE.Group(); private readonly lids = new THREE.Group();
  private readonly environment: THREE.WebGLRenderTarget;
  /** Holds the model; turned only where a part of it that leans is shown as a component of its own. */
  private readonly footing = new THREE.Group();
  /** The model with all that is shown with it (cut faces, lids, a person, a platform), and nothing else: where a headset's
   *  wearer has put it is given to this group while a headset frame is drawn, and only then (headsetFrame). */
  private readonly carried = new THREE.Group();
  /** The key light with what it is aimed at: it goes with the model a headset's wearer has moved, so that the model keeps its shadows. */
  private readonly lamp = new THREE.Group();
  private asset?: RoomAsset; placed?: PlacedAsset;
  /** The real boxes of a ship that carries some, and the plain ones of its own model, which stand in for them wherever parts are cut, faded, hidden or taken away, and are picked in their place. */
  private cargo?: Cargo; private plainBoxes: THREE.Mesh[] = [];
  private readonly own = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private readonly built = new Map<THREE.Mesh, THREE.Box3>();        // where each stood before anything moved
  private readonly stood = new Map<THREE.Mesh, THREE.Matrix4>();
  private shaded?: { at: string; colours: Map<THREE.Mesh, THREE.Color> };   // the cut faces' colours, for one place of the plane
  private readonly box = new THREE.Box3(); private room?: THREE.Box3;        // as it was built; and with the room its joints can need, if it has any
  /** Where a joint stands that a picture does not name: where the page shows it (`shown`), when that is not where it is stored. */
  private shown: Record<string, JointValue> = {};
  private look: Look = PLAIN; private over?: string;
  /** A model with settings of its own: what sets its parts anew. */
  private rows?: SettingRows;
  /** How the model is taken apart, and where each of its moving parts is drawn at rest. */
  private ways: readonly ManifestWay[] = []; private readonly rest = new Map<string, { o: THREE.Object3D; at: THREE.Vector3; turn: THREE.Quaternion }>();
  private run?: { start: number; ms: number; each: (t: number) => void };
  /** The camera and the point it looks at are always where they are going to; `move`: the picture is still on its way there, from what
   *  was seen. `seen`: what was drawn last, nothing yet of a new model: then there is no way to show. */
  private frame = 0; private move?: { from: [THREE.Vector3, THREE.Vector3]; start: number }; private seen?: [THREE.Vector3, THREE.Vector3];
  /** What the page framed last, from which side: framed again when the picture's size changes. Or, once a person has turned it, where they left it. */
  private framed?: { nodes: readonly string[]; away: THREE.Vector3; outs?: readonly (Out | undefined)[]; poses?: readonly Look["pose"][] }; private kept?: readonly number[];
  private held = false; private turning = false; private timer = 0;
  private readonly watch: ResizeObserver;
  /** Which node a pick on a mesh means (component-app.ts knows the parts). */
  partOf: (node: string) => string | undefined = (n) => n;

  constructor(private readonly host: HTMLElement, private readonly on: { pick(node?: string): void; hover(node: string | undefined, x: number, y: number): void; /** a person has moved the camera, and it is at rest */ turned(): void }) {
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
    this.carried.add(this.caps, this.people, this.lids, this.sight);
    this.lamp.add(this.key, this.key.target);
    this.scene.add(new THREE.HemisphereLight(0xebf1f3, 0x9da697, LIGHTING.daylight.sky), this.lamp, this.floor, this.carried);
    this.controls = new OrbitControls(this.camera, c);
    Object.assign(this.controls, { enableDamping: !still(), dampingFactor: .12, zoomToCursor: true, maxPolarAngle: Math.PI * .93 }); mouseOn(this.controls);
    this.controls.addEventListener("change", () => { if (this.held || this.turning) this.byHand(); this.draw(); });
    this.controls.addEventListener("start", () => { this.held = true; }); this.controls.addEventListener("end", () => { this.held = false; if (this.turning) this.byHand(); });
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize();
    this.pointer(c);
  }

  /** What a press on the model takes hold of, while the page lets its chosen part be dragged; anything else turns the view. */
  grab?: (hit: THREE.Intersection<THREE.Mesh>, camera: THREE.Camera, wide: number, high: number) => Grab | undefined;
  private drag?: { id: number; from: PointerEvent; last: PointerEvent; moved: boolean; by: Grab };
  private drop(keep: boolean) { const d = this.drag; this.drag = undefined; this.controls.enabled = true; this.renderer.domElement.style.cursor = ""; if (d?.moved) d.by.end(keep); }

  private pointer(c: HTMLCanvasElement) {
    let down: [number, number] | undefined, next: PointerEvent | undefined, back = () => {};
    // before anything turns the view (capture). A second finger ends the drag: told of the first one too, the view zooms with both
    c.addEventListener("pointerdown", (e) => {
      if (this.drag) { const first = this.drag.last; this.drop(true); c.dispatchEvent(new PointerEvent("pointerdown", first)); return; }
      const hit = this.grab && e.isTrusted && e.isPrimary && e.button === 0 && !(e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) ? this.struck(e) : undefined, by = hit && this.grab!(hit, this.camera, c.clientWidth, c.clientHeight); if (!by) return;
      this.drag = { id: e.pointerId, from: e, last: e, moved: false, by }; this.controls.enabled = false; c.setPointerCapture(e.pointerId);
    }, true);
    c.addEventListener("pointermove", (e) => {
      const d = this.drag; if (d?.id !== e.pointerId) return; d!.last = e; const dx = e.clientX - d!.from.clientX, dy = e.clientY - d!.from.clientY; if (!d!.moved && Math.hypot(dx, dy) < 4) return;
      const r = c.getBoundingClientRect(); d!.moved = true; down = undefined; c.style.cursor = "grabbing"; d!.by.move(dx, dy, e.clientX - r.left, e.clientY - r.top);
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) c.addEventListener(end, (e) => { if (this.drag?.id === e.pointerId) this.drop(end === "pointerup"); }, true);
    window.addEventListener("keydown", (e) => { if (e.key === "Escape" && this.drag?.moved) { e.stopImmediatePropagation(); this.drop(false); } }, true);
    c.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; this.hover(); const { framed, kept, turning } = this, at = this.goal(); back = () => { if (!turning && this.turning) { this.settled(); this.stand(...at); Object.assign(this, { framed, kept }); } }; });
    c.addEventListener("pointerup", (e) => {
      // a hand that shakes while it clicks has turned nothing
      if (down && e.button === 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const node = this.hit(e); back(); this.on.pick(node); } down = undefined;
    });
    c.addEventListener("pointermove", (e) => {
      if (down || this.drag || e.pointerType === "touch") return;
      if (!next) requestAnimationFrame(() => { const at = next!; next = undefined; if (!down && !this.drag) this.hover(this.hit(at), at); });
      next = e;
    });
    c.addEventListener("pointerleave", () => this.hover());
  }
  /** How fast keys and a controller move the view, per second: turning and tilting in radians, moving in heights of what is in sight, zooming as the power of e. */
  static EYE = { turn: 1.7, tilt: 1.1, move: .6, near: 1.1, faster: 2.5 };
  /** One picture of a hand on the keys or on a controller: as in a room, the point looked at goes along, aside, up and down, and the eye goes round it. The model stays in reach. */
  steer(at: EyeMoves, seconds: number) {
    if (!this.placed || this.drag || !this.controls.enabled) return;
    const E = ComponentView.EYE, c = this.controls, cam = this.camera, fast = seconds * (at.faster ? E.faster : 1), eye = new THREE.Spherical().setFromVector3(cam.position.clone().sub(c.target));
    // to look to the left the eye goes round to the right, as when the model is dragged to the left; to look up it goes down
    eye.theta += at.turn * E.turn * seconds; eye.phi = clamp(eye.phi + at.tilt * E.tilt * seconds, .05, c.maxPolarAngle); eye.radius = clamp(eye.radius * Math.exp(-at.near * E.near * fast), c.minDistance, c.maxDistance);
    const step = 2 * HALF * eye.radius * E.move * fast, sin = Math.sin(eye.theta), cos = Math.cos(eye.theta), ahead = at.ahead * step, left = at.aside * step, room = this.radius;
    c.target.add(new THREE.Vector3(-sin * ahead - cos * left, at.up * step, -cos * ahead + sin * left)); c.target.clamp(this.box.min.clone().subScalar(room), this.box.max.clone().addScalar(room));
    cam.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(eye)); this.turning = true; c.update(); this.byHand(); this.draw();
  }
  private hover(node?: string, at?: PointerEvent) {
    if (node !== this.over) { this.over = node; this.paint(); }
    this.renderer.domElement.style.cursor = !node ? "" : this.grab && node === this.look.part ? "grab" : "pointer"; this.on.hover(node, at?.clientX ?? 0, at?.clientY ?? 0);
  }
  /** The part under the pointer: through what is hidden, faded or cut away. Where the plane cuts a solid open, the first face behind
   *  it is that solid's inside, so the cut face picks its own part. */
  private hit(e: PointerEvent): string | undefined { const first = this.struck(e); return first && this.partOf(String(first.object.userData.roomMember)); }
  private struck(e: PointerEvent): THREE.Intersection<THREE.Mesh> | undefined {
    const r = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.layers.enable(UNSEEN); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera);
    const solid = (this.placed?.parts ?? []).filter((m) => m.visible && m.material !== this.fade);
    const sides = solid.map((m) => [m.material].flat().map((x) => x.side));
    if (this.look.cut) for (const m of solid) for (const x of [m.material].flat()) x.side = THREE.DoubleSide;
    const first = ray.intersectObjects<THREE.Mesh>(solid, false).find((h) => !this.look.cut || h.object.userData.whole || this.plane.distanceToPoint(h.point) >= 0);
    solid.forEach((m, i) => [m.material].flat().forEach((x, j) => { x.side = sides[i]![j]!; }));
    return first;
  }

  /** `root`: only this node of the model and what is under it, stood upright if it leans there, so that a cut runs along its own axis. `side`: where it is seen from first. */
  async show(release: RoomRelease, current: () => boolean, root?: string, side: Side = START, ways: readonly ManifestWay[] = [], box?: Promise<BoxModel | undefined>): Promise<boolean> {
    this.halt(); const [asset, boxes] = await Promise.all([loadRoomAsset(release), box]);
    if (!current()) { disposeRoomAsset(asset); return false; }
    this.clear(); this.asset = asset;
    const p = this.placed = new PlacedAsset(asset, release, "component");
    if (boxes && !root) { this.cargo = new Cargo(boxes); this.cargo.carry(fullDeck(asset.manifest.parameters)); this.plainBoxes = p.parts.filter((m) => PLAIN_BOXES.test(m.userData.roomMember)); p.model.add(this.cargo.root); }
    // the area lights of lit screens are for a room; here they would only cost
    for (const l of p.screenLights) l.removeFromParent();
    this.footing.add(p.holder); this.carried.add(this.footing); p.holder.updateMatrixWorld(true);
    // the ways are told in the model's own directions: each is kept turned as the model is built, before it is stood upright
    this.ways = ways;
    for (const w of ways) { const o = p.objects.get(w.node); if (o?.parent) this.rest.set(w.node, { o, at: o.position.clone(), turn: o.parent.getWorldQuaternion(new THREE.Quaternion()).invert() }); }
    const own = root && p.objects.get(root); if (own) { this.footing.quaternion.copy(upright(own.getWorldQuaternion(new THREE.Quaternion()))); this.footing.updateMatrixWorld(true); }
    const kept = new Set<THREE.Object3D>(); if (root) p.objects.get(root)?.traverse((o) => { kept.add(o); });
    for (const m of p.parts) { if (root && !kept.has(m)) { m.visible = false; continue; } this.own.set(m, m.material); for (const x of [m.material].flat()) { x.clippingPlanes = this.planes; x.clipShadows = true; } }
    if (!root) this.rows = p.rows;
    this.measure(this.own.keys());
    // each joint from end to end (and on its way as often as it turns by an eighth, once round at most) with the others as drawn, then all at either end together, then as drawn again
    const free = root ? [] : release.joints.filter((j) => !j.locked && typeof j.neutral === "number"), joints = free.filter((j) => !j.setting); this.room = joints.length ? this.box.clone() : undefined;
    this.shown = Object.fromEntries(free.flatMap((j) => j.shown !== undefined ? [[j.id, j.shown]] : [])); if (this.rows) this.posed({});
    const poses = joints.flatMap((j) => { const way = j.type === "revolute" ? Math.min(j.upper - j.lower, 2 * Math.PI) : j.upper - j.lower, n = j.type === "revolute" ? Math.ceil(way / (Math.PI / 4)) : 1; return Array.from({ length: n + 1 }, (_, i) => ({ [j.id]: j.lower + way * i / n })); });
    if (this.room) for (const pose of [...poses, ...(["lower", "upper"] as const).map((end) => Object.fromEntries(joints.map((j) => [j.id, j[end]]))), this.shown]) { p.apply({ x: 0, y: 0, yaw: 0, pose } as Parameters<PlacedAsset["apply"]>[0], false); p.holder.updateMatrixWorld(true); for (const m of this.own.keys()) this.room.expandByObject(m); }
    this.sized(root);
    this.first = side; this.fit(undefined, side);
    return true;
  }
  /** Where these meshes stand, and with them the model's own box. */
  private measure(meshes: Iterable<THREE.Mesh>) {
    for (const m of meshes) { this.built.set(m, new THREE.Box3().expandByObject(m)); this.stood.set(m, m.matrixWorld.clone()); }
    this.box.makeEmpty(); for (const b of this.built.values()) this.box.union(b);
  }
  /** Camera, light, shadow and floor for a model of this size. */
  private sized(root?: string) {
    const s = this.box.getBoundingSphere(new THREE.Sphere()), k = this.key, cam = k.shadow.camera;
    this.camera.near = s.radius / 60; this.camera.far = Math.max(1, s.radius) * 40; this.camera.updateProjectionMatrix();
    this.radius = s.radius; this.limits();
    k.target.position.copy(s.center); k.position.copy(s.center).add(new THREE.Vector3(-.55, 1.5, .9).normalize().multiplyScalar(s.radius * 3));
    Object.assign(cam, { left: -s.radius * 1.5, right: s.radius * 1.5, top: s.radius * 1.5, bottom: -s.radius * 1.5, near: s.radius, far: s.radius * 6 }); cam.updateProjectionMatrix();
    k.shadow.normalBias = s.radius * .004; k.shadow.bias = -.0004;
    this.ground = (root ? this.box.min.y : Math.max(this.box.min.y, 0)) - s.radius * .0005;
    this.floor.position.set(s.center.x, this.ground, s.center.z); this.floor.scale.setScalar(s.radius * 6);
  }
  /** The model's settings: its parts are set anew, and it has another size. Whether any was. */
  private laid(at: Record<string, JointValue>): boolean {
    const changed = this.rows?.set(at as Record<string, number>); if (!changed?.length) return false;
    for (const m of changed) { CLOSED.set(m.geometry, true); const twin = this.twins.get(m); if (twin) twin.geometry = m.geometry; }
    this.measure(changed); this.shaded = undefined; this.sized(); this.keepBeside(); return true;
  }
  private clear() {
    this.cargo?.dispose(); delete this.cargo; this.plainBoxes = [];
    this.rows?.dispose(); this.rows = undefined;
    this.placed?.holder.removeFromParent(); this.footing.quaternion.identity();
    this.uncap(); this.own.clear(); this.warmth.clear(); this.twins.clear(); this.built.clear(); this.stood.clear(); this.shaded = undefined; this.rest.clear(); this.ways = []; this.run = this.move = this.seen = this.framed = this.kept = this.space = undefined; this.settled(); this.placed = undefined; this.over = undefined; this.look = PLAIN; this.cover(); this.atWork(); this.asked = false; { const o = this.someone?.object(); if (o) o.visible = false; }
    if (this.asset) disposeRoomAsset(this.asset); this.asset = undefined; this.draw();
  }
  hide() { this.clear(); }

  /** The meshes of a node and of everything under it; of "node:material", only those made of it. */
  private under(node: string): Set<THREE.Mesh> {
    const out = new Set<THREE.Mesh>(), [name, made] = node.split(":"); this.placed?.objects.get(name!)?.traverse((o) => { if (o instanceof THREE.Mesh && this.own.has(o) && (!made || [this.own.get(o)!].flat().some((m) => m.name === made))) out.add(o); }); return out;
  }
  /** What is left out of the picture: the hidden parts with all they hold, but for one that holds what is lit; and what is not there in this pose (a part's `seen`). */
  private gone() {
    const lit = (this.look.lit ?? []).flatMap((n) => [...this.under(n)]); return new Set([...this.look.hidden.map((n) => this.under(n)).filter((held) => !lit.some((m) => held.has(m))).flatMap((held) => [...held]), ...[...this.own.keys()].filter((m) => !this.placed!.there(m))]);
  }
  /** Where a tube round a part stands: on the ground its head rests on while the part is in its place, else round it, as much above as below. */
  private tube(node: string, high: number): THREE.Box3 {
    const b = this.bounds(node), c = b.getCenter(new THREE.Vector3()), r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * .55, foot = this.look.out?.[node] ? c.y - high / 2 : b.max.y - .05;
    return new THREE.Box3(new THREE.Vector3(c.x - r, foot, c.z - r), new THREE.Vector3(c.x + r, foot + high, c.z + r));
  }
  /** Where a node is, as it is drawn now; the whole model without one. */
  private bounds(node?: string) {
    const b = new THREE.Box3(); for (const m of node ? this.under(node) : this.own.keys()) b.expandByObject(m); return b.isEmpty() ? this.box.clone() : b;
  }
  /** Turns the camera to the whole model (and the person beside it), to somebody at work in the open and the points they look for, or to one part with some of what is round it, as near as every
   *  corner of its box stays in the picture: from the side it is seen from now, or from `from`. `outs`: with the parts this far out, in
   *  each of them; `poses`: with the joints at each of these, so that what moves stays framed whenever the picture is framed again. At once,
   *  when nothing has been drawn yet. */
  fit(node?: string | readonly string[], from?: Side, outs?: readonly (Out | undefined)[], poses?: readonly Look["pose"][]) {
    if (!this.placed) return;
    this.framed = { nodes: [node ?? []].flat(), away: new THREE.Vector3(...(from?.every(Number.isFinite) ? from : this.side())).normalize(), outs, poses }; this.kept = undefined; this.settled();
    this.move = still() || !this.seen ? undefined : { from: this.seen, start: performance.now() }; this.aim(); this.draw();
  }
  /** Of these sides the one from which most of the points are seen past the model through a gap of some width (as well a little to
   *  either side), the first of equals. */
  clearest(sides: readonly Side[], points: readonly (readonly [number, number, number])[]): Side { const free = this.free(sides, points); return sides[free.indexOf(Math.max(...free))]!; }
  /** How a hand that is to move a part sees it best: turned to where it is not hidden (nothing where it is not now), and whether it is large
   *  and clear enough there to stand among the rest. */
  handy(node: string): { turn?: string; among: boolean } {
    const b = this.bounds(node), mid = b.getCenter(new THREE.Vector3()).sub(this.placed!.modelFrame.position), size = b.getSize(new THREE.Vector3()), from = new THREE.Vector3(...this.side()), up = new THREE.Vector3(0, 1, 0);
    const points = [[0, 0, 0], [1, 1, 1], [-1, -1, 1], [1, -1, -1], [-1, 1, -1]].map(([x, y, z]) => { const p = new THREE.Vector3(x, y, z).multiplyScalar(.35).multiply(size).add(mid); return [p.x, -p.z, p.y] as const; });
    const sides = [0, 1, -1, 2, -2, 3, -3, 4].map((n) => from.clone().applyAxisAngle(up, n * Math.PI / 4).toArray() as Side), free = this.free(sides, points, this.under(node)), most = Math.max(...free), [x, y, z] = sides[free.indexOf(most)]!;
    return { ...(free[0]! < most ? { turn: [Math.atan2(-z, x), Math.asin(clamp(y, -1, 1))].map((a) => radToDeg(a).toFixed(1)).join(",") } : {}), among: most > 2 && size.length() > this.box.getSize(new THREE.Vector3()).length() / 5 };
  }
  private free(sides: readonly Side[], points: readonly (readonly [number, number, number])[], but?: ReadonlySet<THREE.Mesh>): number[] {
    const ray = new THREE.Raycaster(), solid = (this.placed?.parts ?? []).filter((m) => m.visible && !but?.has(m)), up = new THREE.Vector3(0, 1, 0);
    return sides.map((s) => points.filter(([x, y, z]) => [-.14, 0, .14].every((turn) => {
      const way = new THREE.Vector3(...s).normalize().applyAxisAngle(up, turn), from = new THREE.Vector3(x, z, -y).add(this.placed!.modelFrame.position).addScaledVector(way, .05);
      ray.set(from, way); return !ray.intersectObjects(solid, false).length;
    })).length);
  }
  /** Puts the camera where what is framed fills the picture as it is now. */
  private aim() {
    const { nodes, away, outs = [this.look.out], poses = [undefined] } = this.framed!, open = !nodes.length && this.sight.children.length && this.space, boxes = open ? [open] : poses.flatMap((pose) => { if (pose) this.posed(pose); return outs.flatMap((out) => { this.part(out); return nodes.length ? [...nodes.map((n) => this.bounds(n)), ...(this.look.tubes ?? []).map((t) => this.tube(t.node, t.high))] : this.room && !this.ways.length ? [this.room] : [...(this.room ? [this.room] : []), ...[...this.own.keys()].map((m) => new THREE.Box3().expandByObject(m))]; }); }); this.part(this.look.out); if (poses[0]) this.posed(this.look.pose);
    const b = boxes.reduce((all, x) => all.union(x), new THREE.Box3()), mid = new THREE.Vector3(), cut = this.look.cut;
    if (cut) {      // what is cut away needs no room
      const [lo, hi] = this.ends(cut.axis), at = lo + (hi - lo) * cut.at, up = cut.axis === "y" ? -at : at, k = PICTURE[cut.axis], here = clamp(up, b.min[k], b.max[k]);
      if ((cut.axis === "y" ? -cut.away : cut.away) > 0) b.max[k] = here; else b.min[k] = here;
    }
    // several parts, or one in several places: each by itself, for most of the box round them all is empty
    const round = nodes.length > 1 || outs.length > 1 ? .12 : .3, room = Math.max(b.getBoundingSphere(new THREE.Sphere()).radius * round, this.radius * .04);
    if (nodes.length) for (const x of [b, ...boxes]) x.expandByScalar(room);
    if (this.space && !open && (!nodes.length || this.sight.children.length)) { b.union(this.space); boxes.push(this.space); }
    b.getCenter(mid);
    const right = new THREE.Vector3(0, 1, 0).cross(away).normalize(), up = away.clone().cross(right), [across, free] = this.span(), wide = across * .9, high = free - 40 * HALF / this.tall(), corners: THREE.Vector3[] = [];
    for (const x of !cut && !open && (nodes.length || this.ways.length) ? boxes : [b])
      for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? x.max.x : x.min.x, i & 2 ? x.max.y : x.min.y, i & 4 ? x.max.z : x.min.z));
    /** How far back the camera must be for every corner, and the two sides that decide it, along one direction of the picture. */
    const reach = (way: THREE.Vector3, room: number, at: THREE.Vector3) => { const of = (k: 1 | -1) => Math.max(...corners.map((q) => { const p = q.clone().sub(at); return p.dot(away) + k * p.dot(way) / room; })); return [of(1), of(-1)] as const; };
    // the middle is where both sides ask for the same distance
    for (let i = 0; i < 4; i++) for (const [way, room] of [[right, wide], [up, high]] as const) { const [a, z] = reach(way, room, mid); mid.addScaledVector(way, (a - z) / 2 * room); }
    this.stand(mid, mid.clone().addScaledVector(away, Math.max(...reach(right, wide, mid), ...reach(up, high, mid))));
  }

  /** Where the camera stands, whatever shape the picture has: degrees round the model and up (sideAt), the point looked at as shares of
   *  the model's own box along its x, y and z, and how much is in sight round that point, as a share of the model's radius. */
  eye(): number[] {
    if (!this.placed) return []; const { x, y, z } = this.controls.target, [east, up, south] = this.side();
    return [radToDeg(Math.atan2(-south, east)), radToDeg(Math.asin(clamp(up, -1, 1))), ...(["x", "y", "z"] as const).map((a) => { const [lo, hi] = this.ends(a); return ({ x, y: -z, z: y }[a] - lo) / (hi - lo || 1); }), this.camera.position.distanceTo(this.controls.target) * Math.min(...this.span()) / this.radius];
  }
  /** Stands there, at once or (`glide`) from where it is seen now, and stays there when the picture's size changes. */
  from(eye: readonly number[], glide = false) {
    if (!this.placed || eye.length !== 6 || !eye.every(Number.isFinite) || eye[5]! <= 0) return;
    this.framed = undefined; this.move = glide && this.seen && !still() ? { from: this.seen, start: performance.now() } : undefined; this.kept = [...eye]; this.settled(); this.put(eye); this.draw();
  }
  private put([azimuth, elevation, x, y, z, wide]: readonly number[]) {
    const [a, b, c] = (["x", "y", "z"] as const).map((k, i) => { const [lo, hi] = this.ends(k); return lo + [x!, y!, z!][i]! * (hi - lo || 1); }), at = new THREE.Vector3(a, c, -b!);
    this.stand(at, at.clone().addScaledVector(new THREE.Vector3(...sideAt(azimuth!, elevation!)), wide! * this.radius / Math.min(...this.span())));
  }
  /** Half of what is in sight at one metre, across, and up over the bar at the picture's foot; the picture's height. */
  private span(): [number, number] { const h = this.tall(); return [HALF * this.camera.aspect, HALF * (1 - Math.min(this.foot, h / 2) / h)]; }
  private tall() { return Math.max(240, this.renderer.domElement.clientHeight); }
  private radius = 1;
  /** As near and as far as a person can go: as much in sight, whatever shape the picture has; a small thing from far enough to see somebody beside it. */
  private limits() { const d = this.radius * HALF / Math.min(...this.span()); this.controls.minDistance = d / 12; this.controls.maxDistance = Math.max(d, d / this.radius) * 12; }
  private goal(): [THREE.Vector3, THREE.Vector3] { return [this.controls.target.clone(), this.camera.position.clone()]; }
  /** The camera to a place, without what is left of a hand's swing. */
  private stand(target: THREE.Vector3, position: THREE.Vector3) {
    const c = this.controls, { held, turning } = this; this.held = this.turning = false; c.enableDamping = false; c.update(); c.target.copy(target); this.camera.position.copy(position); c.update(); c.enableDamping = !still(); Object.assign(this, { held, turning });
  }
  /** A person moves the camera: what was framed is no more, and the page hears of it once, when the hand has let go and nothing swings. */
  private byHand() {
    this.framed = this.kept = undefined; this.turning = true; clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { if (this.held) return; this.settled(); this.stand(...this.goal()); this.kept = this.eye(); this.on.turned(); }, REST_MS);
  }
  private settled() { clearTimeout(this.timer); this.turning = false; }

  /** Every part as far on its way out as `out` says, each with what it hangs on. */
  private part(out: Out = {}) {
    const gone = new Map<string, THREE.Vector3>();
    for (const w of this.ways) {
      const t = out[w.node] ?? 0, d = new THREE.Vector3(), long = w.moves.map((m) => Math.hypot(...m)); let left = t * t * (3 - 2 * t) * long.reduce((a, b) => a + b, 0);
      w.moves.forEach(([x, y, z], k) => { const part = Math.min(1, left / long[k]!); left = Math.max(0, left - long[k]!); d.add(new THREE.Vector3(x, z, -y).multiplyScalar(part)); });
      gone.set(w.node, d);
    }
    const whole = (w: ManifestWay): THREE.Vector3 => { const d = gone.get(w.node)!.clone(), by = this.ways.find((x) => x.node === w.with); return by ? d.add(whole(by)) : d; };
    for (const w of this.ways) { const r = this.rest.get(w.node); r?.o.position.copy(r.at).add(whole(w).applyQuaternion(r.turn)); }
    this.placed?.holder.updateMatrixWorld(true);
  }
  /** What a run moves (moveParts). */
  pose(joints: Readonly<Record<string, number>>, angles: Readonly<Record<string, number>>) { const p = this.placed, anew = this.laid({ ...this.shown, ...joints }), was = p?.shift; if (p) moveParts(p, joints, Object.fromEntries(Object.entries(angles).flatMap(([n, a]) => turned(p, n).map((x) => [x, a])))); if (p?.shift !== was) this.paint(); else { if (anew) this.cap(); this.draw(); } }
  /** A change before the eyes: `each` hears how much of it is done, 0 to 1, and shows it. At once for who wants no movement. */
  play(ms: number, each: (t: number) => void) {
    if (still() || ms <= 0 || !this.placed) { this.run = undefined; each(1); return; }
    this.run = { start: performance.now(), ms, each }; each(0); this.draw();
  }
  /** What moves stops where it is; the camera is where it was going to. */
  halt() { this.run = this.move = undefined; this.draw(); }

  private first: Side = START;
  /** Somebody of average height beside the model, for its size: just beyond its left end as the first view shows it, so that nobody
   *  stands in front of what there is to see. */
  private someone?: RoomAvatar; private space?: THREE.Box3; private asked = false; private asks = 0; private readonly sight = new THREE.Group();
  async person(on: boolean, from?: RoomRelease, work?: AtWork): Promise<boolean> {
    this.asked = on; this.space = undefined; this.atWork(work); const ask = ++this.asks;
    if (!on) { const o = this.someone?.object(); if (o) o.visible = false; this.draw(); return true; }
    if (!from || !this.placed) return false;
    const [east, , south] = this.first, beside = this.beside(); this.came = work ? undefined : beside;
    const { x, y, turn } = work ? place(work.work, work.k) : { x: 0, y: 0, turn: 0 };
    const look = work && [0, 1, 2].map((k) => work.points.reduce((a, p) => a + p.at[k]!, 0) / work.points.length - (k === 2 ? work.feet : 0)) as [number, number, number] | undefined;
    const who: RoomPerson = work ? { id: "work", label: "Person", stand: { x: x + TOES * Math.cos(turn), y: y + TOES * Math.sin(turn), heading: THREE.MathUtils.radToDeg(turn) + 180, release: from.id }, state: { sex: work.sex, tone: "medium", glasses: false, headset: false, preset: null, body: work.shape, posture: "standing" } } : { id: "scale", label: "Person", stand: { x: beside.x, y: -beside.z, heading: THREE.MathUtils.radToDeg(Math.atan2(-south, east)) + 19, release: from.id },
      state: { sex: "female", tone: "medium", glasses: false, headset: false, preset: null, body: {}, posture: "standing" } };
    // the place is taken before anybody stands there, so that nothing moves when they come
    this.space = work ? standing(this.sight.position.x + who.stand!.x, this.sight.position.y + work.feet, this.sight.position.z - who.stand!.y, (work.shape.stature ?? 1700) / 1000) : standing(beside.x, this.floor.position.y, beside.z, TALL);
    if (work?.work.stand) { for (const { at } of work.points) this.space.expandByPoint(new THREE.Vector3(at[0], at[2], -at[1]).add(this.sight.position)); this.space.expandByScalar(.15); }
    const { RoomAvatar } = await import("./room-person-renderer.ts"), model = this.placed, current = () => this.asked && this.placed === model && this.asks === ask;
    if (!current()) return false;
    const a = this.someone ??= new RoomAvatar(this.renderer, async () => {}); this.people.visible = this.met;
    await a.stand(this.people, from, who, look ? { look } : {}, current);
    if (!current()) return false;
    // the first person's programs are built beside the page: made by the drawing that needs them, they held it for 17 s on Windows (2026-12-22)
    if (!this.met) { await this.renderer.compileAsync(this.people, this.camera, this.scene).catch(() => {}); if (!current()) return false; this.met = this.people.visible = true; }
    if (work && a.eyes) this.sightlines(work, [a.eyes[0], a.eyes[1], a.eyes[2] + work.feet]);
    const cam = this.key.shadow.camera; a.setKey(this.key.color, this.key.intensity, false, { half: (cam.right - cam.left) / 2, range: cam.far - cam.near });
    if (work) this.people.position.copy(this.sight.position).y += work.feet; else this.keepBeside(); this.people.updateMatrixWorld(true); this.draw();
    await a.completeTextures().catch(() => {}); this.draw(); return true;
  }
  /** Where somebody stands beside the model, and where that was when they were asked for. */
  private beside() { const [east, , south] = this.first, left = new THREE.Vector3(-south, 0, east).normalize(), { min, max } = this.box; return { x: (left.x < 0 ? min : max).x + left.x * .5, z: (left.z < 0 ? min : max).z + left.z * .5 }; }
  private came?: { x: number; z: number };
  /** Whoever stands beside the model goes with its end when a setting gives it another size. */
  private keepBeside() { const { came } = this; if (!came || !this.space) return; const { x, z } = this.beside(), y = this.floor.position.y; this.space = standing(x, y, z, TALL); this.people.position.set(x - came.x, y, z - came.z); }
  /** The platform or floor somebody works from, the opening they work through, if any, with how far it is above the platform, and the points they look for:
   *  a green dot in sight, a red ring hidden, drawn over everything, for most are inside. */
  private atWork(w?: AtWork) {
    this.sight.traverse((o) => { if (o instanceof THREE.Sprite) o.material.map?.dispose(); else if (!(o instanceof THREE.Mesh)) return; if (o instanceof THREE.Mesh) o.geometry.dispose(); (o.material as THREE.Material).dispose(); }); this.sight.clear();
    const ground = this.ground; if (!this.box.isEmpty()) this.floor.position.y = ground;
    if (!w || !this.placed) return; this.sight.position.copy(this.placed.modelFrame.position);
    const o = w.work.opening, p = place(w.work, w.k), turn = p.turn, c = Math.cos(turn), s = Math.sin(turn), foot = this.sight.position.y + w.feet;
    // `out` from the front of the body, `v` beside the middle of it
    const at = (out: number, v: number, z: number) => new THREE.Vector3(p.x + out * c - v * s, z, -(p.y + out * s + v * c));
    // a floor under the model is the picture's own; on anything higher somebody stands as on a platform
    if (!o && foot < ground + .01) this.floor.position.y = Math.min(ground, foot);
    else { const q = Math.PI / 2, square = o ? turn : Math.round(turn / q) * q, high = Math.max(.04, w.feet - (ground - this.sight.position.y)), deck = new THREE.Mesh(new THREE.BoxGeometry(.7, high, 1.1), new THREE.MeshStandardMaterial({ color: 0x9aa39f, roughness: .8 })); deck.position.set(p.x + .37 * Math.cos(square), w.feet - high / 2, -(p.y + .37 * Math.sin(square))); deck.rotation.y = square; deck.receiveShadow = deck.castShadow = true; this.sight.add(deck); }
    if (o) this.edge(o, at, w); for (const q of w.points) this.dot(new THREE.Vector3(q.at[0], q.at[2], -q.at[1]), q.seen);
    const here = this.someone?.object(); if (here?.visible) this.people.position.y = foot; this.draw();
  }
  /** The edge of an opening, and how high its lower one is above the feet. */
  private edge(o: NonNullable<ManifestWork["opening"]>, at: (out: number, v: number, z: number) => THREE.Vector3, w: AtWork) {
    const ink = 0x20332c, round = (v: number, z: number) => { const a = v / o.outer; return at(o.outer * (Math.cos(a) - 1) + .012, o.outer * Math.sin(a), z); };
    const rod = (a: THREE.Vector3, b: THREE.Vector3, r = .006) => { const d = b.clone().sub(a), x = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), new THREE.MeshBasicMaterial({ color: ink })); x.position.copy(a).addScaledVector(d, .5); x.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); this.sight.add(x); };
    const half = o.width / 2, steps = 12, across = Array.from({ length: steps + 1 }, (_, i) => -half + i / steps * o.width);
    for (const z of [o.low, o.high]) for (let i = 0; i < steps; i++) rod(round(across[i]!, z), round(across[i + 1]!, z)); for (const v of [-half, half]) rod(round(v, o.low), round(v, o.high));
    // how far the lower edge is above the platform, beside the person
    const beside = -half - .02, far = .06, foot = at(far, beside, w.feet), top = at(far, beside, o.low); rod(foot, top, .005); for (const [z, r] of [[w.feet, -.02], [o.low, -.16]] as const) rod(at(r, beside, z), at(far + .05, beside, z), .004);
    this.sign(w.edge.toFixed(2) + " m", foot.clone().lerp(top, .5));
  }
  /** The lines from the eyes to the points in sight. */
  private sightlines(w: AtWork, eyes: readonly [number, number, number]) {
    const from = new THREE.Vector3(eyes[0], eyes[2], -eyes[1]);
    for (const p of w.points) if (p.seen) { const to = new THREE.Vector3(p.at[0], p.at[2], -p.at[1]), d = to.clone().sub(from), x = new THREE.Mesh(new THREE.CylinderGeometry(.0025, .0025, d.length(), 6), new THREE.MeshBasicMaterial({ color: SEEN, transparent: true, opacity: .7, depthTest: false })); x.position.copy(from).addScaledVector(d, .5); x.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); x.renderOrder = 10; this.sight.add(x); }
  }
  private drawn(wide: number, high: number, paint: (g: CanvasRenderingContext2D) => void, at: THREE.Vector3, size: number, order: number) {
    const c = document.createElement("canvas"); c.width = wide; c.height = high; paint(c.getContext("2d")!); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })); s.scale.set(size * wide / high, size, 1); s.position.copy(at); s.renderOrder = order; this.sight.add(s);
  }
  private dot(at: THREE.Vector3, seen: boolean) {
    this.drawn(64, 64, (g) => { g.beginPath(); g.arc(32, 32, seen ? 26 : 22, 0, 7); g.lineWidth = seen ? 6 : 18; g.strokeStyle = "#fff"; g.stroke(); if (seen) { g.fillStyle = "#" + SEEN.toString(16).padStart(6, "0"); g.fill(); } else { g.lineWidth = 10; g.strokeStyle = "#c0341d"; g.stroke(); } }, at, .062, 11);
  }
  private sign(text: string, at: THREE.Vector3) {
    this.drawn(220, 80, (g) => { g.fillStyle = "#fbfcf8"; g.beginPath(); g.roundRect(4, 4, 212, 72, 18); g.fill(); g.lineWidth = 3; g.strokeStyle = "#20332c"; g.stroke(); g.fillStyle = "#20332c"; g.font = "600 46px Inter, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 110, 42); }, at, .13, 12);
  }
  /** A cut across an axis (the vertical one most square to where the camera stands, or to `from`, without one), its near half taken away:
   *  through the model's own middle line, where that goes through it or through the part `node`, else half way; measured as it was built, whatever is out or adjusted at this moment. */
  cutAt(axis?: Axis, node?: string, from?: Side): NonNullable<Look["cut"]> {
    const [east, up, south] = from ?? this.side(), model = { x: east, y: -south, z: up }, a = axis ?? (Math.abs(model.x) > Math.abs(model.y) ? "x" : "y"), away = model[a] >= 0 ? 1 : -1;
    if (!this.placed) return { axis: a, away, at: .5 };
    const b = new THREE.Box3(); if (node) for (const m of this.under(node)) b.union(this.built.get(m)!);
    const [lo, hi] = this.ends(a), [first, last] = this.ends(a, b.isEmpty() ? this.box : b), zero = -first / (last - first), at = a !== "z" && zero > .2 && zero < .8 ? 0 : (first + last) / 2; return { axis: a, away, at: (at - lo) / (hi - lo) };
  }
  /** Its joints somewhere else at once; nothing is drawn. */
  posed(pose: Look["pose"]) { this.placed!.apply({ x: 0, y: 0, yaw: 0, pose: { ...this.shown, ...pose } } as Parameters<PlacedAsset["apply"]>[0], false); this.placed!.holder.updateMatrixWorld(true); this.laid({ ...this.shown, ...pose }); }
  /** The camera square to a cut; a level one from steeply above (or below), on the side of `from` or of where it stands now. */
  face(cut: NonNullable<Look["cut"]>, node?: string, from?: Side, poses?: readonly Look["pose"][], outs?: readonly Out[]) {
    const [east, , south] = from ?? this.side(), flat = .45 / (Math.hypot(east, south) || 1), k = cut.away;
    this.fit(node, cut.axis === "x" ? [k, .06, 0] : cut.axis === "y" ? [0, .06, -k] : [east * flat, k, south * flat], outs, poses);
  }
  /** The two ends of a box, the model's without one, along one of the model's axes. */
  private ends(a: Axis, { min, max } = this.box): [number, number] { return a === "x" ? [min.x, max.x] : a === "y" ? [-max.z, -min.z] : [min.y, max.y]; }

  set(look: Look) {
    if (!this.placed) return;
    const recut = JSON.stringify(look.cut) !== JSON.stringify(this.look.cut); if (JSON.stringify(look.pose) !== JSON.stringify(this.look.pose)) this.posed(look.pose);
    const moved = look.out !== this.look.out, lids = JSON.stringify([look.covers, look.wide, look.tubes]) !== JSON.stringify([this.look.covers, this.look.wide, this.look.tubes]);
    if (moved) this.part(look.out);
    this.look = look; if (lids) this.cover(); this.placed.holder.updateMatrixWorld(true);
    this.planes.length = 0;
    if (look.cut) {
      // the model's x, y, z are the picture's x, -z, y; what lies on the plane's positive side stays
      const { axis, at, away } = look.cut, n = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] }[axis] as [number, number, number], normal = new THREE.Vector3(...n);
      const [lo, hi] = this.ends(axis);
      this.plane.set(normal.multiplyScalar(-away), away * (lo + (hi - lo) * at)); this.planes.push(this.plane);
    }
    if (this.framed && recut) this.aim();      // what is framed stays framed; for what is adjusted there is room already
    this.paint();
  }

  /** Every mesh in its place in the look: its own material, the fade, or not drawn; the chosen part and the one pointed at lit. */
  private paint() {
    const { part, rest, lit: about = [], faint = [], whole = [], marks = {} } = this.look, all = (ids: readonly string[]) => new Set(ids.flatMap((n) => [...this.under(n)])), subject = all(about), outline = all(faint), round = all(whole), marked = new Map(Object.entries(marks).flatMap(([n, grave]) => [...this.under(n)].map((m) => [m, MARKS[grave]] as const)));
    const chosen = part ? this.under(part) : undefined, over = this.over ? this.under(this.over) : undefined, gone = this.gone();
    for (const [m, own] of this.own) {
      const other = !!chosen && !chosen.has(m);
      m.visible = !gone.has(m) && !(other && rest === "hidden"); m.material = (other && rest === "faded") || (outline.has(m) && !subject.has(m)) ? this.fade : own; this.inTurn(m); m.castShadow = m.material !== this.fade && ![own].flat().some((x) => x.transparent);
      for (const x of [own].flat()) Object.assign(x, chosen?.has(m) || subject.has(m) ? { stencilWrite: true, stencilRef: CHOSEN, stencilWriteMask: CHOSEN, stencilZPass: THREE.ReplaceStencilOp } : { stencilWrite: false });
      const lit = (chosen?.has(m) && rest === "shown") || subject.has(m) || marked.has(m) ? .8 : over?.has(m) ? .35 : 0, hue = subject.has(m) ? ACCENT : marked.get(m) ?? ACCENT;
      // what moves stays whole, unless it lies wholly in what the cut takes away: then it goes too, and does not stand in front of the cut
      const kept = round.has(m) && this.reached(this.built.get(m));
      m.userData.lit = lit; m.userData.hue = hue; m.userData.whole = kept;
      for (const x of [own].flat()) { x.clippingPlanes = kept ? null : this.planes; x.side = (x.userData.side ??= x.side) as THREE.Side; }      // a cut may turn it (cap)
      for (const x of [own].flat()) if (x instanceof THREE.MeshStandardMaterial) {
        x.userData.plain ??= x.color.clone(); x.color.copy(this.warmth.get(m) ?? x.userData.plain as THREE.Color).lerp(hue, lit);
      }
    }
    this.boxes();
    // so does a lid: over an opening that the cut takes away it would hang in the air, inside what the cut opens
    for (const o of this.lids.children as THREE.Mesh[]) { o.geometry.computeBoundingBox(); o.visible = this.reached(o.geometry.boundingBox!.clone().translate(o.position)); }
    this.cap(); this.draw();
  }
  /** The real boxes are drawn while nothing is done to their parts but lighting them up; else the plain ones are. */
  private boxes() {
    const { cargo, plainBoxes: all } = this; if (!cargo) return; const own = !this.planes.length && !this.look.out?.C_boxes_lower && !this.look.out?.C_boxes_upper && all.every((m) => m.visible && m.material === this.own.get(m));
    cargo.root.visible = own; for (const m of all) m.layers.set(own ? UNSEEN : 0); if (own) { const lit = new Map(all.map((m) => [m.userData.roomMember as string, m.userData.lit as number])), of = boxPart(this.asset!.manifest.parameters); cargo.light((b) => lit.get(of(b)) ?? 0, ACCENT); }
  }
  /** Whether any of a box is on the side of the cut that stays; without a cut, always. */
  private reached(b?: THREE.Box3) { return !b || this.planes.every((p) => { const n = p.normal; return p.distanceToPoint(new THREE.Vector3(n.x > 0 ? b.max.x : b.min.x, n.y > 0 ? b.max.y : b.min.y, n.z > 0 ? b.max.z : b.min.z)) > 0; }); }

  private warmth = new Map<THREE.Mesh, THREE.Color>();
  /** Draws places of the model as warm as they are, 0 to 1, and what is not named as it was made. Only colours change, a cut face's too, so it can follow a run. */
  warmed(places: Readonly<Record<string, number>>) {
    const was = this.warmth; this.warmth = new Map(Object.entries(places).flatMap(([n, k]) => { const c = warm(clamp(k, 0, 1)); return [...this.under(n)].map((m) => [m, c] as const); }));
    for (const m of new Set([...was.keys(), ...this.warmth.keys()])) {
      const c = this.warmth.get(m), hue = m.userData.hue as THREE.Color, lit = m.userData.lit as number, face = m.userData.face as { colour: THREE.Color; made: THREE.Color } | undefined;
      for (const x of [this.own.get(m) ?? []].flat()) if (x instanceof THREE.MeshStandardMaterial && x.userData.plain) x.color.copy(c ?? x.userData.plain as THREE.Color).lerp(hue, lit);
      face?.colour.copy(c ?? face.made).lerp(hue, lit);
    }
    this.draw();
  }

  /** What is faded is drawn after all else, its depth first (FADED). */
  private inTurn(m: THREE.Mesh) {
    const fades = m.material === this.fade; let twin = this.twins.get(m);
    if (fades && !twin) { this.twins.set(m, twin = new THREE.Mesh(m.geometry, this.depth)); twin.renderOrder = FADED; m.add(twin); }
    if (twin) twin.visible = fades; m.renderOrder = fades ? FADED + 1 : 0;
  }

  /** A lid over the opening a part has left: a disc as wide as the part, or as its opening where that is told, or, for a long part, a board as long and wide. It lies on the
   *  three highest places under its edge, or, where there are none, at the part's foot. */
  private cover() {
    for (const o of [...this.lids.children] as THREE.Mesh[]) { this.lids.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    for (const { node, high } of this.look.tubes ?? []) {
      const b = this.tube(node, high), size = b.getSize(new THREE.Vector3()), o = new THREE.Mesh(new THREE.CylinderGeometry(size.x / 2, size.x / 2, size.y, 64, 1, true), new THREE.MeshStandardMaterial({ color: LID, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, roughness: .7 }));
      b.getCenter(o.position); o.renderOrder = FADED; this.lids.add(o);
    }
    if (!this.look.covers?.length) return;
    this.part({}); const at = this.look.covers.map((n) => { const b = this.bounds(n), wide = this.look.wide?.[n]; if (wide) { const c = b.getCenter(new THREE.Vector3()); [b.min.x, b.max.x, b.min.z, b.max.z] = [c.x - wide / 2, c.x + wide / 2, c.z - wide / 2, c.z + wide / 2]; } return [b, !!this.look.water?.includes(n)] as const; }); this.part(this.look.out);
    const gone = this.gone(), solid = [...this.own.keys()].filter((m) => !gone.has(m)), ray = new THREE.Raycaster(); this.placed!.holder.updateMatrixWorld(true);
    for (const [b, water] of at) {
      const size = b.getSize(new THREE.Vector3()), long = Math.max(size.x, size.z) > 1.5 * Math.min(size.x, size.z), r = (long ? Math.min(size.x, size.z) : Math.max(size.x, size.z)) / 2;
      const lid = new THREE.Mesh(long ? new THREE.BoxGeometry(size.x, r * .06, size.z) : new THREE.CylinderGeometry(r, r, r * .06, 48), new THREE.MeshStandardMaterial({ ...(water ? { color: COLD, transparent: true, opacity: .45, depthWrite: false } : { color: LID }), roughness: .7, stencilWrite: true, stencilRef: CHOSEN, stencilWriteMask: CHOSEN, stencilZPass: THREE.ReplaceStencilOp }));
      b.getCenter(lid.position); ray.far = size.y;
      const edge = Array.from({ length: 32 }, (_, i) => { const a = i * Math.PI / 16, [c, s] = [Math.cos(a), Math.sin(a)], k = .96 * (long ? 1 / Math.max(Math.abs(c), Math.abs(s)) : r * 2 / Math.max(size.x, size.z)); return new THREE.Vector3(lid.position.x + c * k * size.x / 2, b.max.y, lid.position.z + s * k * size.z / 2); });
      const rests = edge.flatMap((p) => { ray.set(p, new THREE.Vector3(0, -1, 0)); return ray.intersectObjects(solid, false)[0]?.point.y ?? []; }).sort((x, y) => x - y);
      lid.position.y = (rests.at(-3) ?? b.min.y) + r * .03; lid.castShadow = !water; lid.receiveShadow = true; this.lids.add(lid);
    }
  }

  private uncap() { for (const o of [...this.caps.children] as (THREE.Mesh | THREE.LineSegments)[]) { this.caps.remove(o); o.geometry.dispose(); if (!this.count.includes(o.material as THREE.MeshBasicMaterial)) (o.material as THREE.Material).dispose(); } }
  /** The cut faces: the line where the plane meets a closed solid's surface is worked out; triangles from one point of the plane to
   *  each piece of it, counted up or down in the stencil by the way they turn, leave a count exactly inside the solid. There a flat
   *  face is drawn and the count cleared for the next solid; the line itself is drawn over it, dark, so that neighbours of one material can be told apart. */
  private cap() {
    this.uncap(); if (!this.look.cut) return;
    const colours = this.shades(); let order = 10; const n = this.plane.normal, turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().negate());
    for (const [m, own] of this.own) {
      delete m.userData.face; const cut = !Array.isArray(own) && (colours.get(m)?.clone() ?? cutColour(own));
      // a clear solid gets no cut face: its far side is drawn, so that what it holds stays seen where the plane opens it
      if (!Array.isArray(own) && own.transparent && m.visible) own.side = THREE.DoubleSide;
      if (!m.visible || m.material === this.fade || m.userData.whole || !cut) continue;
      m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
      const s = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
      if (Math.abs(this.plane.distanceToPoint(s.center)) > s.radius) continue;
      const closed = closedSolid(m.geometry); own.side = closed ? THREE.FrontSide : THREE.DoubleSide; if (!closed) continue;
      const rim = this.rim(m), from = this.plane.projectPoint(s.center, new THREE.Vector3()); if (!rim.length) continue;
      const fan = new Float32Array(rim.length / 2 * 3), lines = new Float32Array(rim.length), lift = n.clone().multiplyScalar(-s.radius * .001);
      for (let i = 0; i < rim.length / 6; i++) { fan.set([from.x, from.y, from.z], i * 9); fan.set(rim.subarray(i * 6, i * 6 + 6), i * 9 + 3); }
      for (let i = 0; i < rim.length; i++) lines[i] = rim[i]! + lift.getComponent(i % 3);
      for (const pass of this.count) { const x = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(fan, 3)), pass); x.renderOrder = order; x.frustumCulled = false; this.caps.add(x); }
      const face = new THREE.Mesh(new THREE.PlaneGeometry(s.radius * 2.1, s.radius * 2.1), new THREE.MeshBasicMaterial({
        color: (this.warmth.get(m)?.clone() ?? cut.clone()).lerp(m.userData.hue as THREE.Color, m.userData.lit as number), toneMapped: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: CHOSEN, stencilFuncMask: CHOSEN - 1,
        stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ReplaceStencilOp }));
      m.userData.face = { colour: face.material.color, made: cut }; face.position.copy(from); face.quaternion.copy(turn); face.renderOrder = order + 1;
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: 0x2a2d30, transparent: true, opacity: .85, toneMapped: false }));
      line.renderOrder = 1e4; this.caps.add(face, line); order += 2;
    }
  }
  /** The colour of each solid this plane cuts: always those of the model as it was built, so that no face changes colour while a part moves
   *  and an address gives the same picture whichever way it was reached. */
  private shades(): Map<THREE.Mesh, THREE.Color> {
    const at = [...this.plane.normal.toArray(), this.plane.constant].map((x) => x.toFixed(5)).join(); if (this.shaded?.at === at) return this.shaded.colours;
    const faces: Face[] = [], keys = new Map<THREE.Mesh, string>();
    for (const [m, own] of this.own) {
      const colour = !Array.isArray(own) && cutColour(own), box = this.built.get(m)!, stood = this.stood.get(m)!; if (!colour || !this.plane.intersectsBox(box) || !closedSolid(m.geometry)) continue;
      const rim = this.rim(m, stood); const key = this.oneThing(m); if (rim.length) { keys.set(m, key); faces.push({ key, size: box.getSize(new THREE.Vector3()).length(), colour, rim }); }
    }
    const colours = shades(faces); this.shaded = { at, colours: new Map([...keys].map(([m, key]) => [m, colours.get(key)!])) }; return this.shaded.colours;
  }
  /** What a cut shows as one thing: a solid of one material, with the rest of its group where all of that group is of this material: a spring drawn in
   *  pieces, so that it can be pressed. Never the whole model: that its parts are all of one steel does not make them one. */
  private oneThing(m: THREE.Mesh): string {
    const name = (x: THREE.Mesh) => [this.own.get(x)].flat().map((s) => s?.name).join(), alike = (o: THREE.Object3D) => { let same = true; o.traverse((x) => { if (x instanceof THREE.Mesh && this.own.has(x) && name(x) !== name(m)) same = false; }); return same; };
    let o: THREE.Object3D = m; while (o.parent?.parent?.userData.kind === "component" && alike(o.parent)) o = o.parent; return `${o.uuid} ${name(m)}`;
  }
  /** Where the plane meets a solid's surface, in pieces of two points, each turning the way its triangle does. */
  private rim(m: THREE.Mesh, placed = m.matrixWorld): Float32Array {
    const g = m.geometry, p = g.attributes.position!, index = g.index, e = placed.elements, { normal: n, constant } = this.plane, d = new Float64Array(p.count), w = new Float64Array(p.count * 3), out: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, b = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, c = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      w[i * 3] = a; w[i * 3 + 1] = b; w[i * 3 + 2] = c; d[i] = a * n.x + b * n.y + c * n.z + constant;
    }
    // a point on an edge is worked out from its upper end to its lower one, so that both triangles of the edge give the same
    const on = (u: number, v: number) => { const k = d[u]! / (d[u]! - d[v]!); for (let c = 0; c < 3; c++) out.push(w[u * 3 + c]! + (w[v * 3 + c]! - w[u * 3 + c]!) * k); };
    for (let i = 0, count = index?.count ?? p.count; i < count; i += 3) {
      const t = [0, 1, 2].map((j) => index ? index.getX(i + j) : i + j), up = t.map((v) => d[v]! >= 0);
      const down = [0, 1, 2].find((j) => up[j] && !up[(j + 1) % 3]), rise = [0, 1, 2].find((j) => !up[j] && up[(j + 1) % 3]); if (down === undefined || rise === undefined) continue;
      on(t[down]!, t[(down + 1) % 3]!); on(t[(rise + 1) % 3]!, t[rise]!);
    }
    return new Float32Array(out);
  }
  private readonly count = [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]].map(([side, op]) => new THREE.MeshBasicMaterial({
    side: side as THREE.Side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilWriteMask: CHOSEN - 1, stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: op as THREE.StencilOp, stencilZFail: op as THREE.StencilOp, stencilZPass: op as THREE.StencilOp }));

  /** How much of the picture's foot the bar over it takes, in pixels. */
  private foot = 0;
  above(foot: number) {
    // back from a driving page the picture has its place again before the observer says so: framed for the place it has now, not for none
    const was = this.renderer.getSize(new THREE.Vector2()), w = this.host.clientWidth, fits = !w || was.x === w && was.y === this.host.clientHeight;
    if (Math.abs(foot - this.foot) > 1 || !fits) { this.foot = foot; this.resize(); }
  }
  /** The side the model is seen from now, or will be when the camera has come to rest. */
  side(): Side { const d = this.camera.position.clone().sub(this.controls.target); return d.lengthSq() ? d.normalize().toArray() : this.first; }
  /** The canvas is empty once its size has changed: drawn again here, in the same task, so that nobody sees that. */
  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, eye = this.kept ?? this.eye(), size = this.renderer.getSize(new THREE.Vector2()), same = size.x === w && size.y === h;
    this.camera.aspect = w / h; if (!same) this.renderer.setSize(w, h); this.camera.setViewOffset(w, h, 0, this.foot / 2, w, h);
    if (this.placed) { this.limits(); if (this.framed) this.aim(); else this.put(eye); } if (same || !this.placed) this.draw(); else this.render();
  }
  private render(now = performance.now()) {
    const [target, position] = this.goal(), c = this.camera, way = c.quaternion.clone(), t = this.move ? clamp((now - this.move.start) / TURN_MS, 0, 1) : 1, k = 1 - (1 - t) ** 3; if (t === 1) this.move = undefined;
    const at: [THREE.Vector3, THREE.Vector3] = this.move ? [this.move.from[0].clone().lerp(target, k), this.move.from[1].clone().lerp(position, k)] : [target, position];
    if (this.move) { c.position.copy(at[1]); c.lookAt(at[0]); } this.cargo?.look(c.position); this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, c); c.position.copy(position); c.quaternion.copy(way); if (this.placed) this.seen = at;
    this.host.dataset.drawn = String(Number(this.host.dataset.drawn ?? 0) + 1);
  }
  draw() { this.frame ||= requestAnimationFrame((now) => {
    this.frame = 0;
    if (this.run) {
      const { start, ms, each } = this.run, t = Math.min(1, Math.max(0, (now - start) / ms)); if (t === 1) this.run = undefined;
      each(t);
    }
    const swings = this.controls.update(); this.render(now); if (swings || this.move || this.run) this.draw();
  }); }
  dispose() { cancelAnimationFrame(this.frame); this.watch.disconnect(); this.controls.dispose(); this.clear(); this.environment.dispose(); this.renderer.dispose(); }

  // ---- the headset ---------------------------------------------------------------------------------------------------
  /** The model as a headset shows it (headset.ts): as it is shown now. */
  headsetHost(): HeadsetHost {
    return { renderer: this.renderer, scene: this.scene, start: () => this.headsetStart(), shown: (m) => this.headsetShown(m),
      frame: (camera, held) => this.headsetFrame(camera, held), holdable: () => this.bounds().getCenter(new THREE.Vector3()) };
  }
  private headsetStart(): HeadsetStart {
    const { clear, fit } = HEADSET_VIEW, box = this.bounds();
    const middle = box.getCenter(new THREE.Vector3()), half = box.getSize(new THREE.Vector3()).length() / 2;
    const [east, , south] = this.side(), away = new THREE.Vector3(east, 0, south);
    if (away.lengthSq() < 1e-6) away.set(0, 0, 1);
    away.normalize();
    const at = middle.clone().addScaledVector(away, Math.max(half + clear, half * fit)).setY(this.floor.position.y);
    return { at, look: away.negate(), seated: false, rest: new THREE.Matrix4().makeTranslation(0, this.lift(), 0) };
  }
  /** How far the model stands raised on its plinth in a headset (HEADSET_VIEW), 0 for none. */
  private lift() { return this.asked || this.sight.children.length ? 0 : Math.max(0, HEADSET_VIEW.top - (this.bounds().max.y - this.floor.position.y)); }
  private plinth?: THREE.Mesh;
  /** In virtual reality a floor all round (openFloor); in mixed reality the wearer's own room. The model's shadow is the
   *  page's (`floor`), on either. */
  private vrFloor?: THREE.Mesh;
  private headsetShown(mode: HeadsetMode | null) {
    const r = this.renderer, vr = mode === "vr";
    if (vr) { this.vrFloor ??= openFloor(); this.vrFloor.position.copy(this.floor.position).y -= .002; this.scene.add(this.vrFloor); r.setClearColor(HEADSET_VIEW.sky, 1); }
    else { this.vrFloor?.removeFromParent(); r.setClearColor(0, 0); }
    if (this.plinth) { this.plinth.removeFromParent(); this.plinth.geometry.dispose(); (this.plinth.material as THREE.Material).dispose(); this.plinth = undefined; }
    const high = mode ? this.lift() : 0, { margin, plinth: colour } = HEADSET_VIEW, box = this.bounds(), size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3());
    if (high > 0) {
      const p = this.plinth = new THREE.Mesh(new THREE.BoxGeometry(size.x + 2 * margin, high, size.z + 2 * margin), new THREE.MeshStandardMaterial({ color: colour, roughness: .85 }));
      p.position.set(middle.x, this.floor.position.y + high / 2, middle.z); p.castShadow = p.receiveShadow = true; this.scene.add(p);
    }
    // the page has its shadows drawn every time; in a headset only when something moved (needsUpdate), as it draws all the time
    r.shadowMap.autoUpdate = !mode; r.shadowMap.needsUpdate = true;
    if (!mode) this.resize();
  }
  private readonly heldAt = new THREE.Matrix4();
  /** One headset frame: the model where the wearer has put it (`held`), with its cut, then back where the page has it. */
  private headsetFrame(camera: THREE.PerspectiveCamera, held: THREE.Matrix4) {
    const c = this.carried, plane = this.plane.clone(), aim = this.key.target.position;
    if (!held.equals(this.heldAt)) { this.heldAt.copy(held); this.renderer.shadowMap.needsUpdate = true; }
    held.decompose(c.position, c.quaternion, c.scale);
    this.lamp.position.copy(aim).applyMatrix4(held).sub(aim);
    if (this.planes.length) this.plane.applyMatrix4(held);
    this.cargo?.look(new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld));
    try { this.renderer.render(this.scene, camera); }
    finally { c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1); c.updateMatrixWorld(true); this.lamp.position.set(0, 0, 0); this.plane.copy(plane); }
  }
}
