// People on foot about a visitor: who walks where is the street engine's (Leitbild's package, packages/street people.ts); here they are told of the
// cars and the cars of them, and drawn. Two figures, a woman and a man, each once on the graphics card with every moment of a double step, drawn for
// everybody at once, lighter further off (people/PROVENANCE.json says where they come from). Their feet go by the metres they walk, so none slides;
// somebody who stands has both feet under them: the middle of two opposite moments.
import * as THREE from "three"; import { people, type Box, type People, type Row, type Walking } from "@leitbild/street"; import { footOf } from "@leitbild/street/map"; import figures from "./people/people.json"; import { SIDE } from "./facts.ts"; import type { Place } from "./along.ts"; import type { Streets } from "./streets.ts"; import { now, span } from "./trace.ts"; import type { Spot } from "./visit.ts"; import type { World } from "./world.ts";

/** m about the visitor within which people walk; so many on a kilometre of footway; never more than this. */
export const FOLK = { radius: 200, perKm: 5, most: 40 };
/** m from the eye: nearer than this the full figure, further than the other none. */ const CLOSE = 24, GONE = 260; /** m from the eye: one who walks nearer than this has the sun's shadows drawn anew. */ const SHADOW = 40;
/** Lines handed to the engine in a step at most: a town square has thousands. */ const LINES = 150;
/** Where the figures' files lie. */
export interface FolkFiles { bin: string; f: string; m: string }
type Figure = (typeof figures.figures)[number]; interface Part { at: number; n: number }
const SHIRTS = ["#5a6672", "#5f6858", "#6b4541", "#bdb9ae", "#34373c", "#7d7464", "#737d85", "#a3a19b", "#424a58", "#8f8062", "#7a2f2a", "#2f4f6b", "#c9b98a", "#3f5a45"], LEGS = ["#2d2f35", "#434a57", "#4a4844", "#7f7a6d", "#26282c", "#585d66"], HAIRS = ["#3a281c", "#6b4d30", "#1d1714", "#8f7650", "#54504c"], SKINS = [[1, 1, 1], [1, 1, 1], [1, .97, .94], [.80, .70, .62], [.46, .36, .30]] as const;
const color = (list: readonly string[], k: number) => new THREE.Color(list[Math.floor(k) % list.length]!);
/** Which figure somebody is, how tall, and the colours of skin, shirt, trousers, cap (worn as hair is coloured) and hair: the same on every page. */
export function looksOf(k: number) { const s = SKINS[Math.floor(k / 7) % SKINS.length]!, hair = color(HAIRS, k / 23); return { who: k % 2 ? "f" : "m", size: .95 + (Math.floor(k / 11) % 100) / 1000, tints: [new THREE.Color().setRGB(...(s as unknown as [number, number, number])), color(SHIRTS, k / 13), color(LEGS, k / 17), hair, hair] }; }

/** The figures as copies, as many as people are drawn. */
class Figures {
  private readonly sets: { f: Figure; level: number; mesh: THREE.InstancedMesh; own: THREE.InstancedBufferAttribute[] }[] = []; readonly group = new THREE.Group(); private readonly m = new THREE.Matrix4();
  constructor(bin: ArrayBuffer, skins: Record<string, THREE.Texture>, private readonly most: number) { for (const f of figures.figures) this.make(f, bin, skins[f.who]!); }
  private make(f: Figure, bin: ArrayBuffer, skin: THREE.Texture) {
    const floats = (q: Part) => new Float32Array(bin, q.at, q.n / 4), pos = new Int16Array(bin, f.pos.at, f.pos.n / 2), moments = (d: Int16Array | Int8Array, type: THREE.TextureDataType, inner: "RGBA16I" | "RGBA8I") => ({ value: Object.assign(new THREE.DataTexture(d as Int16Array<ArrayBuffer>, f.n, f.moments, THREE.RGBAIntegerFormat, type), { internalFormat: inner, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, needsUpdate: true }) });
    const tP = moments(pos, THREE.ShortType, "RGBA16I"), tN = moments(new Int8Array(bin, f.nor.at, f.nor.n), THREE.ByteType, "RGBA8I"), tS = { value: skin }, col = floats(f.col), part = floats(f.part), shade = new Float32Array(f.n * 4), first = new Float32Array(f.n * 3);
    for (let i = 0; i < f.n; i++) { shade.set([col[i * 3]!, col[i * 3 + 1]!, col[i * 3 + 2]!, part[i]!], i * 4); first.set([pos[i * 4]! / f.scale, pos[i * 4 + 1]! / f.scale, pos[i * 4 + 2]! / f.scale], i * 3); }
    const half = f.moments / 2, head = `uniform highp isampler2D tP, tN; attribute vec2 moment;
vec3 at(highp isampler2D t, int k) { return vec3(texelFetch(t, ivec2(gl_VertexID, k % ${f.moments}), 0).xyz); }
vec3 stepped(highp isampler2D t) { int a = int(moment.x); vec3 p = mix(at(t, a), at(t, a + 1), fract(moment.x)); return moment.y > 0. ? mix(p, .5 * (at(t, 0) + at(t, ${half})), moment.y) : p; }\n`, body = `vec3 transformed = stepped(tP) / ${f.scale.toFixed(1)};`;
    const look = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide }); look.customProgramCacheKey = () => "folk";
    look.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tP, tN, tS });
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${head}attribute vec4 shade; attribute vec3 skin, shirt, legs, cap, hair; varying vec3 vTint; varying vec2 vSkin; varying float vBare;`).replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(stepped(tN));").replace("#include <begin_vertex>", `${body} int part = int(shade.w + .5); vBare = part == 0 ? 1. : 0.; vSkin = uv; vTint = part == 0 ? skin : shade.rgb * (part == 1 ? shirt : part == 2 ? legs : part == 3 ? cap : part == 5 ? hair : vec3(1.));`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tS; varying vec3 vTint; varying vec2 vSkin; varying float vBare;").replace("#include <color_fragment>", "diffuseColor.rgb = vTint * (vBare > .5 ? texture2D(tS, vSkin).rgb : vec3(1.));").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vBare > .5 ? .55 : roughness;");
    };
    const dark = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dark.customProgramCacheKey = () => "folk"; dark.onBeforeCompile = (s) => { Object.assign(s.uniforms, { tP, tN }); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${head}`).replace("#include <begin_vertex>", body); };
    f.idx.forEach((q, level) => {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(first, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(f.n * 4), 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(floats(f.uv), 2)); g.setAttribute("shade", new THREE.BufferAttribute(shade, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, q.at, q.n / 4), 1));
      const own = ["moment", "skin", "shirt", "legs", "cap", "hair"].map((n, i) => { const size = i ? 3 : 2, a = new THREE.InstancedBufferAttribute(new Float32Array(this.most * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }), mesh = new THREE.InstancedMesh(g, look, this.most);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false, customDepthMaterial: dark, count: 0 }); mesh.userData.kind = "people"; this.group.add(mesh); this.sets.push({ f, level, mesh, own });
    });
  }
  /** One picture of them. `gone`: metres walked; `still`: 1 for somebody who stands. */
  draw(world: World, all: Iterable<{ looks: ReturnType<typeof looksOf>; x: number; y: number; z: number; yaw: number; gone: number; still: number }>) {
    const eye = world.camera.position; for (const s of this.sets) s.mesh.count = 0;
    for (const { looks, x, y, z, yaw, gone, still } of all) {
      const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); if (d > GONE) continue; const level = d < CLOSE ? 0 : 1, s = this.sets.find((q) => q.f.who === looks.who && q.level === level)!, i = s.mesh.count; if (i >= this.most) continue; s.mesh.count++;
      const k = looks.size, dx = Math.cos(yaw) * k, dz = -Math.sin(yaw) * k, u = gone / (s.f.stride * k); s.mesh.setMatrixAt(i, this.m.set(dz, 0, dx, x, 0, k, 0, y, -dx, 0, dz, z, 0, 0, 0, 1));
      s.own[0]!.setXY(i, (u - Math.floor(u)) * s.f.moments, still); looks.tints.forEach((c, n) => s.own[n + 1]!.setXYZ(i, c.r, c.g, c.b)); if (d < SHADOW && still < 1) world.moved = true;
    }
    for (const { mesh, own } of this.sets) { mesh.visible = mesh.count > 0; if (!mesh.visible) continue; mesh.instanceMatrix.needsUpdate = true; for (const a of own) a.needsUpdate = true; }
    if (!this.group.parent) world.scene.add(this.group);
  }
}
export type { Figures };
export async function load({ bin, f, m }: FolkFiles, most: number) {
  const get = async (u: string) => { const a = await fetch(u); if (!a.ok) throw new Error(`${u}: ${a.status}`); return a.blob(); };
  const skin = async (u: string) => Object.assign(new THREE.Texture(await createImageBitmap(await get(u))), { colorSpace: THREE.SRGBColorSpace, flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, needsUpdate: true });
  const [b, sf, sm] = await Promise.all([get(bin).then((x) => new Response(x.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), skin(f), skin(m)]); return new Figures(b, { f: sf, m: sm }, most);
}

interface Stand { east: number; north: number; yaw: number; y?: number; gone: number; v: number }
/** The people about one visitor, however they get about: whoever walks on from their car meets the same ones. */
export class Folk {
  private readonly engine: People = people({ seed: "visit", most: FOLK.most, perKm: FOLK.perKm }); private readonly given = new Map<string, number>(); private readonly all = new Map<string, { looks: ReturnType<typeof looksOf>; was: Stand; now: Stand }>(); private figures?: Figures; private asked = false; private cars: readonly Row[] = []; private mine?: { id: string; half: number };
  constructor(private readonly streets: Streets, private readonly files: FolkFiles) {}
  get many() { return this.all.size; }
  /** Where each was last drawn (./along.ts). */ readonly places = new Map<string, Place>();
  /** Nobody is about any more: the visitor went elsewhere. */
  clear() { this.all.clear(); this.places.clear(); this.cars = []; this.figures?.group.removeFromParent(); }
  /** Before a step of the cars: the people walk one, with the visitor `at` a place, `others` the visitor and their car where people walk round them. What
   *  the cars must be told of comes back. */
  step(world: World, at: Spot, others: readonly Box[] = []): Box[] {
    const T = now(), E = this.engine; this.feed(at); E.wake({ east: at.east, north: at.north, radius: FOLK.radius });
    this.hear(world, E.step(this.cars.map(([id, place, [speed = 0]]) => ({ at: place, speed, ...(id === this.mine?.id ? { half: this.mine.half } : {}) })), others)); span("folk", T); return E.boxes();
  }
  /** After it: where the cars are now, the visitor's own (`mine`, and half its length, m) among them. */
  told(rows: readonly Row[], mine?: { id: string; half: number }) { this.cars = rows; this.mine = mine; }
  /** The lines of the squares about, a few at a time, the square the visitor is in first. */
  private feed(at: Spot) {
    const r = FOLK.radius + 100, seen = new Set<string>(); for (const [de, dn] of [[0, 0], [-r, -r], [-r, r], [r, -r], [r, r]] as const) {
      const key = Math.floor((at.east + de) / SIDE) + "/" + Math.floor((at.north + dn) / SIDE), ways = this.streets.ways.get(key), from = this.given.get(key) ?? 0; if (seen.has(key)) continue; seen.add(key); if (!ways || from > ways.length) continue;
      const to = from + LINES; this.engine.fill(key, footOf(ways.slice(from, to)), to >= ways.length); this.given.set(key, to >= ways.length ? Infinity : to); return;
    }
  }
  private hear(world: World, rows: readonly Walking[]) {
    const named = new Set<string>(), c = world.country;
    for (const { id, at, speed, gone, looks } of rows) {
      named.add(id); const had = this.all.get(id), [x, z] = c.into(at.east, at.north), y = c.stand(x, z, (had?.now.y ?? c.height(x, z) ?? 0) + .3), now: Stand = { ...at, gone, v: speed, ...(y === undefined ? {} : { y }) };
      if (had) { had.was = had.now; had.now = now; } else this.all.set(id, { looks: looksOf(looks), was: now, now });
    }
    for (const id of this.all.keys()) if (!named.has(id)) this.all.delete(id);
    if (this.all.size && !this.asked) { this.asked = true; load(this.files, FOLK.most).then((f) => { world.compile(f.group); this.figures = f; }, (e) => console.warn("the people could not be loaded: " + e.message)); }
  }
  /** One picture: everybody where they are `part` of the way from the step before the last to the last. */
  show(world: World, part: number) {
    if (!this.figures) return; this.places.clear(); const out: Parameters<Figures["draw"]>[1] extends Iterable<infer T> ? T[] : never = [];
    for (const [id, { looks, was: a, now: b }] of this.all) {
      if (b.y === undefined) continue; const mix = (p: number, q: number) => p + (q - p) * part, turn = b.yaw - a.yaw, d = turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI, east = mix(a.east, b.east), north = mix(a.north, b.north), y = mix(a.y ?? b.y, b.y), yaw = a.yaw + d * part, [x, z] = world.country.into(east, north); this.places.set(id, { east, north, y, yaw, up: 0 });
      out.push({ looks, x, z, y, yaw, gone: mix(a.gone, b.gone), still: Math.max(0, 1 - mix(a.v, b.v) / .6) });
    }
    this.figures.draw(world, out);
  }
}
