// How the yard of a driven machine looks (component-drive.ts): gravel, packed ground and stockpiles, sky, hills with trees, a lorry. All of it is
// worked out here from a fixed seed: nothing is fetched, and the same yard comes out every time. All the shader text of the yard is in this file.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Sky } from "three/addons/objects/Sky.js";
import type { World } from "../../shared/simulation.ts";

/** The same numbers from nought to one for the same seed (mulberry32). */
export const chance = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Smooth noise from nought to one, and several sizes of it over each other. */
function noise(x: number, y: number) {
  const f = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v);
  return (f(i, j) * (1 - U) + f(i + 1, j) * U) * (1 - V) + (f(i, j + 1) * (1 - U) + f(i + 1, j + 1) * U) * V;
}
const rough = (x: number, y: number) => noise(x, y) * .52 + noise(x * 2.1 + 7, y * 2.1) * .27 + noise(x * 4.3, y * 4.3 + 3) * .14 + noise(x * 9.1, y * 9.1) * .07;

// ---- gravel: some ten thousand flat-faced chips thrown on a tile that repeats. One height map gives colour, slope and the dark between the chips.
const PIXELS = 1024, METRES = 2.4, CHIPS = 21000, SMALL = .006, LARGE = .05;
const CHIP_COLOURS = [[158, 149, 136], [141, 134, 124], [174, 165, 150], [119, 115, 110], [150, 137, 120], [132, 125, 117], [101, 98, 95], [165, 150, 138]];
function gravel(): { colour: THREE.DataTexture; shape: THREE.DataTexture } {
  const n = PIXELS, rnd = chance(11), high = new Float32Array(n * n), whose = new Float32Array(n * n), side = new Float64Array(32), most = LARGE / METRES * n;
  for (let k = 0; k < CHIPS; k++) {
    const r = (SMALL + (LARGE - SMALL) * rnd() ** 4) / METRES * n, cx = Math.floor(rnd() * n), cy = Math.floor(rnd() * n), turn = rnd() * 6.283, long = .75 + rnd() * .5, c = Math.cos(turn) / r, s = Math.sin(turn) / r, wide = Math.ceil(r * 1.35);
    const tx = (rnd() - .5) * 1.1, ty = (rnd() - .5) * 1.1, ux = (rnd() - .5) * 1.6, uy = (rnd() - .5) * 1.6, lift = rnd() * .45, me = rnd(), sides = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < sides; i++) { const t = (i + rnd() * .7) / sides * 6.283; side[i * 4] = Math.cos(t); side[i * 4 + 1] = Math.sin(t); side[i * 4 + 2] = .72 + rnd() * .28; side[i * 4 + 3] = .9 + rnd() * 1.8; }
    for (let y = -wide; y <= wide; y++) { const row = ((cy + y + n) % n) * n; for (let x = -wide; x <= wide; x++) {
      const X = (x * c + y * s) / long, Y = (y * c - x * s) * long; let z = Math.min(.55 + X * tx + Y * ty, .72 + X * ux + Y * uy);
      for (let i = 0; i < sides; i++) { const v = (side[i * 4 + 2]! - X * side[i * 4]! - Y * side[i * 4 + 1]!) * side[i * 4 + 3]!; if (v < z) { z = v; if (v <= 0) break; } }
      if (z <= 0) continue; z = r * (z + lift); const at = row + (cx + x + n) % n; if (z > high[at]!) { high[at] = z; whose[at] = me; }
    } }
  }
  // how high the ground is round each point, on average: what lies lower than that is dark
  const soften = (from: Float32Array, reach: number) => { const to = new Float32Array(n * n); for (let y = 0; y < n; y++) { let sum = 0; for (let x = -reach; x <= reach; x++) sum += from[y * n + (x + n) % n]!; for (let x = 0; x < n; x++) { to[x * n + y] = sum / (2 * reach + 1); sum += from[y * n + (x + reach + 1) % n]! - from[y * n + (x - reach + n) % n]!; } } return to; };
  const round = soften(soften(high, Math.round(most * .7)), Math.round(most * .7)), colour = new Uint8Array(n * n * 4), shape = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, e = high[y * n + (x + 1) % n]! - high[y * n + (x + n - 1) % n]!, f = high[(y + 1) % n * n + x]! - high[(y + n - 1) % n * n + x]!, l = Math.sqrt(e * e + f * f + 4), me = whose[i]!;
    const open = Math.max(.35, Math.min(1.12, 1 + (high[i]! - round[i]!) / most * 1.6)), own = CHIP_COLOURS[Math.floor(me * CHIP_COLOURS.length * .999)]!, tone = (.84 + .32 * ((me * 7919) % 1)) * open;
    for (let k = 0; k < 3; k++) colour[i * 4 + k] = Math.min(255, own[k]! * tone); colour[i * 4 + 3] = 255;
    shape[i * 4] = 127.5 - e / l * 127; shape[i * 4 + 1] = 127.5 - f / l * 127; shape[i * 4 + 2] = 127.5 + 2 / l * 127; shape[i * 4 + 3] = Math.min(255, open * 220);
  }
  const texture = (data: Uint8Array<ArrayBuffer>, space: THREE.ColorSpace) => Object.assign(new THREE.DataTexture(data, n, n, THREE.RGBAFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: space, needsUpdate: true });
  return { colour: texture(colour, THREE.SRGBColorSpace), shape: texture(shape, THREE.NoColorSpace) };
}

/** What keeps the sky's light off the ground: a machine or a lorry over it, at most four, as they stand: middle, heading; half length and width, the share of the light
 *  that is kept off, and how far that fades at the edge (1: about a metre). `DARK`: that share under what stands on the ground. */
export interface Over { at: THREE.Vector4[]; size: THREE.Vector4[] }
export const DARK = .72;
/** All loose and hard ground, looked at in its own frame: gravel projected from three sides at two sizes, so that nothing stretches on a slope
 *  and no repeat is seen; fines fill the gaps where it is driven flat; what was just dug or pressed is darker. */
export class Ground {
  private readonly look = gravel(); readonly over: Over = { at: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 0)), size: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, DARK, 1)) };
  /** From where it is looked at, and what must be seen from there: the middle on the ground, and how far round it. No gravel stands in that line. */ readonly clear = { eye: { value: new THREE.Vector3() }, at: { value: new THREE.Vector4() } };
  private readonly made: THREE.Material[] = [];
  /** `heights`: a field's heights and how fresh they are, a square of `cell` metres for each; `heap`: nothing is drawn where nothing lies. */
  material(field?: { heights: THREE.Texture; cell: number; heap: boolean }): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0 }); this.made.push(m);
    m.customProgramCacheKey = () => "yard" + (field ? field.heap ? "-heap" : "-field" : "");
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tColour: { value: this.look.colour }, tShape: { value: this.look.shape }, tHigh: { value: field?.heights ?? null }, cell: { value: field?.cell ?? 1 }, overAt: { value: this.over.at }, overSize: { value: this.over.size }, clearEye: this.clear.eye, clearAt: this.clear.at });
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vAt, vUp, vWorld; varying vec2 vLies;${field ? high(field.heap) : ""}`)
        .replace("#include <beginnormal_vertex>", field ? "ivec2 here = ivec2(position.xz); vec3 objectNormal = normalize(vec3(lies(vec3(here.x - 1, 0., here.y)).y - lies(vec3(here.x + 1, 0., here.y)).y, 2. * cell, lies(vec3(here.x, 0., here.y + 1)).y - lies(vec3(here.x, 0., here.y - 1)).y));" : "#include <beginnormal_vertex>")
        .replace("#include <begin_vertex>", field ? "vec3 transformed = lies(position);" : "#include <begin_vertex>")
        .replace("#include <project_vertex>", `#include <project_vertex>\nvAt = transformed; vUp = objectNormal; vWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vLies = ${field ? "high(here)" : "vec2(position.y, 0.)"};`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${GROUND}`)
        .replace("#include <map_fragment>", `${field?.heap ? "if (vLies.x < .025) discard;" : ""} vec3 slope; float open; diffuseColor.rgb = ground(slope, open, length(vViewPosition), ${field?.heap ? "1." : "0."});`)
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(normalMatrix * slope); vec3 nonPerturbedNormal = normal;").replace("#include <normal_fragment_maps>", "")
        .replace("#include <aomap_fragment>", `float sky = open * ${field?.heap ? "1." : "under()"}; reflectedLight.indirectDiffuse *= sky; reflectedLight.indirectSpecular *= sky;`);
    };
    return m;
  }
  /** The same heights for the shadow. */
  depth(heights: THREE.Texture, cell: number, heap: boolean): THREE.Material {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.made.push(m); m.customProgramCacheKey = () => "yard-depth" + (heap ? "-heap" : "");
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { tHigh: { value: heights }, cell: { value: cell }, clearEye: this.clear.eye, clearAt: this.clear.at }); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${high(heap)}`).replace("#include <begin_vertex>", "vec3 transformed = lies(position);"); };
    return m;
  }
  dispose() { for (const m of this.made) m.dispose(); this.look.colour.dispose(); this.look.shape.dispose(); }
}
// a vertex of a field is its place in squares: along x, and back along y
const high = (heap: boolean) => `uniform sampler2D tHigh; uniform float cell; uniform vec3 clearEye; uniform vec4 clearAt;
  vec2 high(ivec2 p) { ivec2 last = textureSize(tHigh, 0) - 1; return texelFetch(tHigh, clamp(p, ivec2(0), last), 0).rg; }
  // how high it may stand where it would hide the machine: up to the line from the eye to the ground before it, and more and more to the sides and behind
  float most(vec2 p) { vec2 d = clearEye.xz - clearAt.xz; float l = length(d); d /= max(l, .01); p -= clearAt.xz; float along = dot(p, d), aside = abs(p.x * d.y - p.y * d.x), r = clearAt.w;
    return clearAt.y + .3 + max(0., along - r) * (clearEye.y - clearAt.y) / max(l - r, 1.) + 30. * (smoothstep(r, r + 5., aside) + smoothstep(0., -r, along)); }
  vec3 lies(vec3 p) { vec3 q = vec3((p.x + .5) * cell, high(ivec2(p.xz)).x, -(p.z + .5) * cell); ${heap ? "" : "if (clearAt.w > 0.) q.y = min(q.y, most((modelMatrix * vec4(q, 1.)).xz) - modelMatrix[3].y);"} return q; }`;
const GROUND = `uniform mat3 normalMatrix; varying vec3 vAt, vUp, vWorld; varying vec2 vLies; uniform sampler2D tColour, tShape; uniform vec4 overAt[4], overSize[4];
  float dice(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + 1.), f.x), f.y); }
  float under() { float light = 1.; for (int i = 0; i < 4; i++) { if (overSize[i].x <= 0.) continue; vec2 p = vWorld.xz - overAt[i].xy, q = abs(vec2(p.x * overAt[i].z - p.y * overAt[i].w, p.x * overAt[i].w + p.y * overAt[i].z)) - overSize[i].xy; light *= 1. - overSize[i].z * smoothstep(1.1 * overSize[i].w, -1.3 * overSize[i].w, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); } return light; }
  vec3 ground(out vec3 slope, out float open, float away, float heap) {
    vec3 up = normalize(vUp), share = pow(abs(up), vec3(6.)), c = vec3(0.), n = vec3(0.); share /= share.x + share.y + share.z; open = 0.;
    float far = smoothstep(10., 60., away), mixed = .16 + .5 * far;
    for (int a = 0; a < 3; a++) { if (share[a] < .03) continue; vec2 uv = (a == 0 ? vAt.zy : a == 1 ? vAt.xz : vAt.xy) / ${METRES.toFixed(2)}, big = mat2(.8, -.6, .6, .8) * uv * .23 + 3.7;
      vec4 s = mix(texture2D(tShape, uv), texture2D(tShape, big), mixed); vec3 t = s.xyz * 2. - 1.; c += share[a] * mix(texture2D(tColour, uv).rgb, texture2D(tColour, big).rgb, mixed); open += share[a] * s.a * 1.16;
      n += share[a] * (a == 0 ? vec3(0., t.y, t.x) : a == 1 ? vec3(t.x, 0., t.y) : vec3(t.x, t.y, 0.)); }
    float wide = soft(vAt.xz * .09) * .55 + soft(vAt.xz * .31 + 9.) * .3 + soft(vAt.xz * 1.3) * .15, near = soft(vAt.xz * 3.1 + 5.) * .6 + soft(vAt.xz * 9.7) * .4;
    // how deep it lies says whether it is loose stone or a floor that wheels have packed: there fines fill the gaps and only the tops stand out
    float loose = max(heap, smoothstep(.015, .16, vLies.x + (near - .5) * .05)), fill = mix(.22 + 1.05 * smoothstep(.25, .72, wide) + .2 * near, .10 + .30 * near * wide, loose) * (1. - .45 * vLies.y);
    float fines = smoothstep(open - .16, open + .16, fill); vec3 dust = mix(vec3(.270, .245, .208), vec3(.355, .330, .290), wide) * (.86 + .28 * near);
    c = mix(c, dust, fines * .86); c *= mix(vec3(.86, .815, .75), vec3(1.17, 1.10, 1.0), wide); c *= 1. - .34 * vLies.y * (.65 + .35 * near);
    slope = normalize(up + n * mix(1.15, .22, fines) * mix(1., .75, far)); open = mix(clamp(open, 0., 1.), 1., fines * .8); return c * mix(.74, 1., open);
  }`;

// ---- what is far away
const SUN = new THREE.Vector3(-.42, .56, .71).normalize(), HAZE = 0xc3cbd0, THICK = .0021;
/** The light from the sky: what shines from all round, and from above. */
const ROUND = .4, ABOVE = .5;
/** Half of what the shadow reaches round the machine, metres; how far it is from the near to the far end of the sun's rays that are looked at; the points along each side of its map. */
const REACH = 21, DEEP = 160, SHARP = 2048;
export interface Around {
  /** How far above the ground the machine is, as far as that matters (0: near it), and where it is looked at from. The sky comes along, so that nobody flies out of it; the
   *  haze is thinner and the land goes on further the higher one is, as it is seen from a real height. Gives how far has to be drawn. */ rise(up: number, eye: THREE.Vector3): number;
  /** The sun's shadow is drawn round this point, and as far down as the ground. */ shine(at: THREE.Vector3, up: number): void;
  /** The sky shines by so much less, 0 to 1: the eye is under a roof. What the sun lights is the shadows' business. */ dim(by: number): void;
  dispose(): void;
}
/** Sky, sun and its light, hills with trees round a yard of `wide` metres. `scale`: how much smaller or larger than usual the machine is; a small one has fine parts, and
 *  throws its shadow on a finer map. */
export function surroundings(scene: THREE.Scene, renderer: THREE.WebGLRenderer, ground: Ground, wide: number, middle: THREE.Vector3, scale = 1): Around {
  const sky = new Sky(), u = (sky.material as THREE.ShaderMaterial).uniforms; sky.scale.setScalar(1600); sky.frustumCulled = false;
  for (const [k, v] of Object.entries({ turbidity: 5, rayleigh: .62, mieCoefficient: .004, mieDirectionalG: .76, cloudCoverage: .52, cloudDensity: .42, cloudElevation: .55, showSunDisc: 0 })) u[k]!.value = v; u.sunPosition!.value.copy(SUN);
  const studio = new THREE.Scene(), floor = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: 0x6f6a62 })), light = new THREE.PMREMGenerator(renderer); studio.add(sky, floor);
  const round = light.fromScene(studio, 0, .1, 3000); light.dispose(); floor.geometry.dispose(); floor.material.dispose(); scene.environment = round.texture; scene.environmentIntensity = ROUND; scene.add(sky); const fog = scene.fog = new THREE.FogExp2(HAZE, THICK);
  const sun = new THREE.DirectionalLight(0xfff0da, 4.6), box = sun.shadow.camera; sun.castShadow = true; sun.shadow.mapSize.setScalar(scale === 1 ? SHARP : 2 * SHARP); box.near = 1; sun.shadow.radius = 2.2;
  const above = new THREE.HemisphereLight(0xd5dbe0, 0x8b8072, ABOVE); scene.add(sun, sun.target, above);
  // hills: rings further and further out; the yard is cut out of a wood
  const rnd = chance(5), rings = [.5, .9, 1.5, 2.2, 3.1, 4.2, 5.6, 7.6, 10.4, 14].map((k) => k * wide), n = 144, at: number[] = [], tone: number[] = [], faces: number[] = [];
  const rise = (x: number, z: number) => { const r = Math.hypot(x, z) / wide; return Math.max(0, Math.min(1, (r - 2.1) / 9)) ** .8 * (16 + 62 * rough(x * .0021 + 3, z * .0021 + 8)) + (r > 1.9 ? Math.min(1, r - 1.9) * 2.4 * rough(x * .02, z * .02) : 0); };
  rings.forEach((r, j) => { for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI, x = Math.cos(a) * r, z = Math.sin(a) * r, g = Math.min(1, Math.max(0, (r / wide - 1.9) * 2)); at.push(x, rise(x, z), z); const k = .8 + .4 * rough(x * .03, z * .03); tone.push(...[[.24, .085], [.222, .10], [.19, .05]].map(([a, b]) => (a! + (b! - a!) * g) * k)); if (j && i) { const p = (j - 1) * (n + 1) + i - 1, q = j * (n + 1) + i - 1; faces.push(p, q + 1, q, p, p + 1, q + 1); } } });
  const hills = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("color", new THREE.Float32BufferAttribute(tone, 3)).setIndex(faces); hills.computeVertexNormals();
  const land = new THREE.Mesh(hills, new THREE.MeshLambertMaterial({ vertexColors: true })); land.position.y = -.12; scene.add(land);
  // a spruce: tiers of drooping branches, each a star with its own twist, narrower and shorter towards the top
  const tier = (k: number, n = 6) => { const low = .1 + .76 * k / n, g = new THREE.ConeGeometry(.2 * (1 - k / n) ** .85 + .022, .9 / n + .13, 11, 1, true), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const out = i % 2 ? .62 : 1.12; p.setXYZ(i, p.getX(i) * out, p.getY(i) - (i % 2 ? 0 : .03), p.getZ(i) * out); } return g.rotateY(k * 1.9).translate(0, low + .1, 0); };
  const tree = mergeGeometries(Array.from({ length: 6 }, (_, k) => tier(k)))!, places: THREE.Matrix4[] = [], o = new THREE.Object3D(); tree.computeVertexNormals();
  for (let k = 0; k < 16000 && places.length < 5200; k++) { const a = rnd() * 6.283, r = wide * (2.35 + 8 * rnd() ** 2.1), x = Math.cos(a) * r, z = Math.sin(a) * r; if (rough(x * .012 + 4, z * .012) < .4) continue; const tall = 5 + 9 * rnd() ** .8; o.position.set(x, rise(x, z) - .5, z); o.rotation.y = rnd() * 6; o.scale.set(tall * (.75 + .5 * rnd()), tall, tall * (.75 + .5 * rnd())); o.updateMatrix(); places.push(o.matrix.clone()); }
  const wood = new THREE.InstancedMesh(tree, new THREE.MeshLambertMaterial({ color: 0xffffff }), places.length), c = new THREE.Color(); places.forEach((m, i) => { wood.setMatrixAt(i, m); wood.setColorAt(i, c.setHSL(.22 + .1 * rnd(), .13 + .08 * rnd(), .07 + .06 * rnd())); }); wood.frustumCulled = false; scene.add(wood);
  // the hard ground goes on beyond the loose, and other heaps stand on it
  const flat = new THREE.Mesh(new THREE.RingGeometry(wide * .3, wide * 2.1, 96, 24).rotateX(-Math.PI / 2), ground.material()); flat.position.y = -.015; flat.receiveShadow = true; scene.add(flat);
  const heaps = ([[-.95, -1.15, 8.5], [.35, -1.5, 11], [1.35, -.75, 7], [1.5, .5, 9]] as const).map(([x, z, r]) => {
    const g = new THREE.CylinderGeometry(.02, 1, 1, 72, 26, true).translate(0, .5, 0), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), l = Math.hypot(a, b), k = 1 + (rough(a / l * 1.6 + x * 9, b / l * 1.6) - .5) * .5, d = Math.min(1.1, l * 1.02); p.setXYZ(i, a * r * k, Math.max(0, (1 - d - .06 * Math.exp(-l * 14)) * r * .7 + (rough(a * 5 + x, b * 5) - .5) * .5 * Math.min(1, (1 - l) * 5)), b * r * k); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, ground.material()); m.position.set(x * wide, 0, z * wide); m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  });
  // what is seen of the land from high up: it goes on behind the hills until the haze has it
  const beyond = new THREE.Mesh(new THREE.RingGeometry(wide * 13.9, wide * 500, 96, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(.085, .1, .05) })); beyond.position.y = 8; beyond.visible = false; scene.add(beyond);
  for (const m of [land, wood, flat, beyond, ...heaps]) m.position.add(middle);
  let reach = 0, far = 0; const fit = (r: number, f: number) => {
    if (r === reach && f === far) return; reach = r; far = f; Object.assign(box, { left: -r, right: r, top: r, bottom: -r, far: f }); box.updateProjectionMatrix();
    // what a shadow stands off from what throws it, in metres, goes with the size of a point of the map
    const point = r / REACH * SHARP / sun.shadow.mapSize.x; sun.shadow.bias = -.0005 * point * ((DEEP - 1) / (f - 1)); sun.shadow.normalBias = .035 * point;
  }; const usual = REACH * Math.max(1, scale); fit(usual, DEEP * usual / REACH);
  return {
    rise(up, eye) {
      sky.position.copy(eye); fog.density = THICK / (1 + up / 60); beyond.visible = up > 0;
      // three grounds lie a few centimetres apart: from far up the chip cannot tell that, and is told which is the lowest
      for (const [m, k] of [[flat, 1], [land, 2]] as const) Object.assign(m.material, { polygonOffset: up > 0, polygonOffsetFactor: k, polygonOffsetUnits: 8 * k }); return 3000 + 20 * up;
    },
    shine(at, up) {
      // the machine and its shadow on the ground lie on one ray. The higher it is the wider the square, in steps, so that what lies under it has its shadow too
      const r = usual * 1.25 ** Math.ceil(Math.log(1 + .85 * up / usual) / Math.log(1.25)), k = r / REACH, grid = r * 2 / sun.shadow.mapSize.x * 8, storey = r / 10; fit(r, DEEP * k + 2 * up);
      // it goes along in whole points of the map, so that its edges do not swim
      sun.target.position.set(Math.round(at.x / grid) * grid, Math.round(at.y / storey) * storey, Math.round(at.z / grid) * grid); sun.position.copy(sun.target.position).addScaledVector(SUN, 70 * k); sun.target.updateMatrixWorld();
    },
    dim(by) { scene.environmentIntensity = ROUND * (1 - by); above.intensity = ABOVE * (1 - by); },
    dispose() { round.dispose(); sun.shadow.map?.dispose(); sky.geometry.dispose(); (sky.material as THREE.Material).dispose(); for (const m of [land, wood, flat, beyond, ...heaps]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } wood.dispose(); },
  };
}

// ---- what stands in the yard, by what it is: anything unknown is its boxes, in concrete
type Boxes = World["things"][number]["boxes"];
const matt = (color: number, roughness = .7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
/** What is drawn plainly, as its boxes: colour, roughness, metal. */
const PLAIN: Readonly<Record<string, readonly [number, number, number]>> = {
  room: [0x85827b, .95, 0], pad: [0xb4b6b1, .9, 0], mast: [0x9aa0a2, .55, .6], wire: [0x2c3033, .6, .4], insulator: [0x5d3527, .25, 0], crate: [0x8f7048, .85, 0], load: [0xd3d5d2, .6, 0], mark: [0xe9eae6, .7, 0],
  road: [0x45474a, .92, 0], line: [0xe4e5e0, .8, 0], house: [0xb7a68c, .9, 0], hydrant: [0xb3261c, .5, .1],
};
/** One box of concrete, or, where it is large, as many as it takes: blocks in bond, each a little off its neighbours in tone and place. */
function blocks({ at, size }: Boxes[number]): THREE.Object3D {
  const [l, w, h] = size, high = .8, rows = Math.max(1, Math.round(h / high)), across = w > l, run = Math.max(l, w), per = Math.max(1, Math.round(run / 1.6)), one = run / per; if (h < 2 * high || run < 4) { const b = new THREE.Mesh(new RoundedBoxGeometry(l, w, h, 2, .05), matt(0x8d8a83, .95)); b.position.set(...at); return b; }
  const g = new RoundedBoxGeometry(...(across ? [l, one - .012, h / rows - .012] : [one - .012, w, h / rows - .012]) as [number, number, number], 2, .035), all = new THREE.InstancedMesh(g, matt(0xffffff, .94), rows * (per + 1)), o = new THREE.Object3D(), c = new THREE.Color(), rnd = chance(11); let n = 0;
  for (let r = 0; r < rows; r++) for (let i = 0; i < per + r % 2; i++) { const half = r % 2 && (i === 0 || i === per), p = r % 2 ? (i === 0 ? one / 4 : i === per ? run - one / 4 : i * one) : (i + .5) * one, off = (rnd() - .5) * .035; o.position.set(at[0] + (across ? off : p - l / 2), at[1] + (across ? p - w / 2 : off), at[2] - h / 2 + (r + .5) * h / rows); o.scale.set(!across && half ? .5 : 1, across && half ? .5 : 1, 1); o.updateMatrix(); all.setMatrixAt(n, o.matrix); const k = .23 + .08 * rnd() - .05 * (1 - r / rows); all.setColorAt(n++, c.setRGB(k * 1.03, k, k * .94)); }
  all.count = n; return all;
}
/** Metres, x forward, z up, as the boxes are; put into the picture by whoever places it. */
export function thing(is: string, boxes: Boxes): THREE.Group {
  const all = new THREE.Group(), add = (size: readonly [number, number, number], at: readonly [number, number, number], m: THREE.Material, round = .03, turn = 0) => { const b = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(round, ...size.map((s) => s * .45))), m); b.position.set(...at); b.rotation.y = turn; b.castShadow = b.receiveShadow = true; all.add(b); return b; };
  if (PLAIN[is]) {
    const m = matt(...PLAIN[is]), dark = matt(0x26292b), put = (g: THREE.BufferGeometry, [x, y, z]: readonly [number, number, number], of: THREE.Material) => { const b = new THREE.Mesh(g, of); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; all.add(b); };
    for (const { at, size } of boxes) {
      const [l, w, t] = size, [x, y, z] = at;
      // sheds on a rod
      if (is === "insulator" && l > w) { const n = Math.round(l / .1), r = w / 2, g = new THREE.LatheGeometry([[0, 0], ...Array.from({ length: n }, (_, i) => [[.4, i], [1, i + .3], [.9, i + .4], [.4, i + .5]]).flat(), [.4, n], [0, n]].map(([a, b]) => new THREE.Vector2(a! * r, b! / n * l - l / 2)), 20).rotateZ(-Math.PI / 2); put(g, at, m); continue; }
      // without round edges: at each of them a room would let the light in
      if (is === "room") { put(new THREE.BoxGeometry(...size), at, m); continue; }
      add(size, at, m);
      // a ring of paint to land in; two dark quarters, as a camera finds them best; a strap; battens along the twelve edges
      if (is === "pad") { const paint = matt(0xf2f3ef, .8); Object.assign(paint, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); put(new THREE.RingGeometry(w * .33, w * .37, 64), [x, y, z + t / 2 + .002], paint); }
      if (is === "mark") for (const s of [1, -1]) add([l * 1.3, w * .46, t * .46], [x, y + s * w * .23, z + s * t * .23], dark);
      if (is === "load") add([Math.min(.12, l * .2), w * 1.015, t * 1.015], at, dark, .005);
      if (is === "crate") put(mergeGeometries([0, 1, 2].flatMap((k) => [1, -1].flatMap((p) => [1, -1].map((q) => { const s = size.map((d, i) => i === k ? d * 1.02 : .09) as [number, number, number], o = size.map((d, i) => i === k ? 0 : (i === (k + 1) % 3 ? p : q) * (d / 2 - .035)) as [number, number, number]; return new THREE.BoxGeometry(...s).translate(...o); }))))!, at, matt(0xa98a5e, .85));
    }
    return all;
  }
  if (is !== "lorry" || boxes.length < 3) { for (const b of boxes) { const o = blocks(b); o.castShadow = o.receiveShadow = true; all.add(o); } return all; }
  // a lorry is its frame, the sides of its body, and last its cab
  const cab = boxes.at(-1)!, sides = boxes.slice(1, -1), ends = (k: number) => [Math.min(...sides.map((b) => b.at[k]! - b.size[k]! / 2)), Math.max(...sides.map((b) => b.at[k]! + b.size[k]! / 2))] as const, span = [0, 1, 2].map(ends), body = { at: span.map(([a, b]) => (a + b) / 2) as [number, number, number], size: span.map(([a, b]) => b - a) as [number, number, number] };
  const steel = matt(0x4c5358, .62, .35), dark = matt(0x23272a, .8, .2), paint = matt(0xb9bdb9, .42, .1), glass = matt(0x3b4a52, .12, .3), rubber = matt(0x1b1b1c, .93), rim = matt(0x8f9496, .5, .5), amber = matt(0xb8641a, .4), red = matt(0x7a1d18, .4);
  const [L, W, H] = body.size, [bx, , bz] = body.at, low = bz - H / 2, [cl, cw, ch] = cab.size, [cx, , cz] = cab.at, front = cx + cl / 2, rear = bx - L / 2, WHEEL = .52, wall = .05;
  // the tub: floor, sides with a lean and ribs, a front wall with its lip over the cab, a tailgate
  add([L, W - .1, .08], [bx, 0, low + .04], steel); for (const s of [1, -1]) { add([L, wall, H], [bx, s * (W / 2 - wall / 2), bz], steel); add([L + .04, .11, .1], [bx, s * (W / 2 - .03), bz + H / 2 - .02], steel); for (let i = 0, n = Math.round(L / .72); i <= n; i++) add([.09, .07, H - .06], [bx - L / 2 + .06 + (L - .12) * i / n, s * (W / 2 + .025), bz - .02], steel, .015); }
  add([wall, W, H + .16], [bx + L / 2, 0, bz + .08], steel); add([wall + .02, W, H - .08], [rear, 0, bz - .02], steel); for (const s of [-.6, 0, .6]) add([.07, .08, H - .14], [rear - .05, s * W / 2, bz - .02], steel, .015);
  // frame, axles, wheels: two steered in front, two driven behind
  const frame = low - .24; for (const s of [1, -1]) add([front - rear - .5, .09, .28], [(front + rear) / 2 + .1, s * .42, frame], dark); add([.5, W * .86, .24], [rear + .05, 0, frame - .1], dark); add([1.1, .5, .55], [bx + L * .12, W / 2 - .32, frame - .12], dark, .08); add([.95, .5, .6], [bx + L * .12, -W / 2 + .32, frame - .12], rim, .2);
  const tyre = new THREE.LatheGeometry([[.30, -.15], [.44, -.155], [WHEEL - .03, -.145], [WHEEL, -.10], [WHEEL, .10], [WHEEL - .03, .145], [.44, .155], [.30, .15]].map(([r, h]) => new THREE.Vector2(r, h)), 40), disc = new THREE.LatheGeometry([[0, .07], [.10, .07], [.12, .02], [.24, .0], [.28, .10], [.31, .13]].map(([r, h]) => new THREE.Vector2(r, h)), 32); rim.side = THREE.DoubleSide;
  const roll = (x: number, y: number) => { for (const [g, m] of [[tyre, rubber], [disc, rim]] as const) { const w = new THREE.Mesh(g, m); w.position.set(x, y, WHEEL); w.rotation.x = y < 0 ? Math.PI : 0; w.castShadow = w.receiveShadow = true; all.add(w); } };
  for (const x of [front - 1.35, rear + .95, rear + 2.32]) for (const s of [1, -1]) { roll(x, s * (W / 2 - .17)); if (x < bx) roll(x, s * (W / 2 - .5)); add([1.16, .36, .05], [x, s * (W / 2 - .2), 2 * WHEEL + .09], dark, .02); }
  // the cab: a lower half with grille and lamps, a leaning upper half with the screen and side windows
  const sill = cz - ch * .02; add([cl, cw, ch * .52], [cx, 0, cz - ch * .24], paint, .09); add([cl * .9, cw * .97, ch * .52], [cx - cl * .05, 0, cz + ch * .24], paint, .16); add([.05, cw * .86, ch * .36], [front - cl * .075, 0, sill + ch * .24], glass, .04); add([.12, cw * .9, .1], [front - .02, 0, cz + ch * .47], dark, .04);
  for (const s of [1, -1]) { add([cl * .5, .04, ch * .3], [cx + cl * .08, s * cw * .484, sill + ch * .23], glass, .05); add([.06, .34, .16], [front, s * cw * .36, cz - ch * .36], matt(0xd9d8cf, .2, .1), .04); add([.1, .2, .46], [front - .05, s * (cw / 2 + .2), sill + ch * .26], dark, .05); add([.06, .12, .12], [rear - .16, s * W * .36, frame - .06], red); add([.05, .1, .06], [cx, s * cw * .5, cz - ch * .3], amber); add([.5, .12, .06], [cx + .1, s * cw * .48, cz - ch * .52], dark); }
  add([.06, cw * .62, ch * .26], [front, 0, cz - ch * .2], dark, .03); add([.22, cw * .98, .3], [front - .02, 0, cz - ch * .53], dark, .07);
  return all;
}
