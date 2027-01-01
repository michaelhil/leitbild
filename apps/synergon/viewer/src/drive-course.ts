// Grass and what stands on it, for a yard whose field says what lies on each square (`Field.kinds`) or whose land is grass (`World.grass`): long and short grass, the green,
// path and sand; the land round it with loose groups of trees; tufts round the eye; tree, flag, post and a small house. As in drive-look.ts all of it is worked out from a
// fixed seed and nothing is fetched. The shader text of grass, path, sand and leaves is in this file, that of all other ground in drive-look.ts. Colours are linear.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { KINDS, type Field, type Place, type World } from "../../shared/simulation.ts"; import { chance } from "../../packages/place/chips.ts";

type Thing = World["things"][number]; type Boxes = Thing["boxes"]; type Spot = readonly [number, number, number];
/** What the grass is laid on and round: the largest field, where it stands, and what stands on it. */
export interface Lawn { field: Field; at: Place; things: World["things"] }
/** m that a tile of blades covers in long grass, in short grass and on the green; m up to which an edge between two kinds is told; m in which the land beyond the field comes down to its level. */
const TILES = [1.45, .8, .43] as const, EDGE = 1.6, EASE = 30;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tiled = (data: Uint8Array<ArrayBuffer>, w: number, h: number, format: THREE.PixelFormat = THREE.RGBAFormat): THREE.DataTexture => Object.assign(new THREE.DataTexture(data, w, h, format), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });

// ---- pictures
/** Blades thrown on a tile that repeats: how each leans across, how high it lies (a half on average), and a tone of its own. */
function blades(): THREE.DataTexture {
  const n = 1024, last = n - 1, rnd = chance(23), high = new Float32Array(n * n), data = new Uint8Array(n * n * 4).fill(128);
  for (let k = 0; k < 26000; k++) {
    let x = rnd() * n, y = rnd() * n, turn = rnd() * 6.283; const long = 30 + 80 * rnd() ** 1.5, bend = (rnd() - .5) * 1.6 / long, half = 1.1 + 1.5 * rnd(), lift = rnd(), own = 255 * rnd();
    for (let i = 0; i < long; i++, turn += bend) {
      const t = i / long, c = Math.cos(turn), s = Math.sin(turn), w = half * (1 - t ** 3), top = .12 + .55 * lift + .33 * Math.sin(Math.min(1, t * 1.25) * 1.57); x += c; y += s;
      for (let a = -Math.floor(w); a <= w; a++) {
        const at = (Math.floor(y + c * a) & last) * n + (Math.floor(x - s * a) & last), z = top - .07 * Math.abs(a) / half; if (z <= high[at]!) continue;
        const lean = a / (half + .4) * .8, back = .3 * (1 - t); high[at] = z; data[at * 4] = 128 + 127 * (-s * lean - c * back); data[at * 4 + 1] = 128 + 127 * (c * lean - s * back); data[at * 4 + 3] = own;
      }
    }
  }
  const mean = high.reduce((a, b) => a + b, 0) / high.length; for (let i = 0; i < high.length; i++) data[i * 4 + 2] = Math.min(255, 127.5 * (high[i]! / mean) ** 1.3); return tiled(data, n, n);
}
/** What a picture is on average, 0 to 1. */
const average = ({ image: { data } }: THREE.DataTexture) => { const sum = [0, 0, 0, 0], all = data as Uint8Array; for (let i = 0; i < all.length; i++) sum[i % 4]! += all[i]!; return new THREE.Vector4(...sum.map((v) => v / (all.length / 4) / 255) as [number, number, number, number]); };
/** Two fields of soft patches of many sizes that repeat, a half on average; and how the first of them slopes. */
function patches(): THREE.DataTexture {
  const n = 256, last = n - 1, data = new Uint8Array(n * n * 4), field = (seed: number) => {
    const rnd = chance(seed), all = new Float32Array(n * n);
    for (let f = 4, much = 1; f <= 64; f *= 2, much *= .58) { const grid = Float32Array.from({ length: f * f }, rnd); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), s = smooth(0, 1, u - i), t = smooth(0, 1, v - j), at = (a: number, b: number) => grid[b % f * f + a % f]!;
      all[y * n + x]! += much * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
    } }
    const mean = all.reduce((a, b) => a + b, 0) / all.length, spread = Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / all.length); return all.map((v) => Math.min(1, Math.max(0, .5 + (v - mean) / spread * .2)));
  }, one = field(31), two = field(37);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, e = one[y * n + (x + 1 & last)]! - one[y * n + (x - 1 & last)]!, f = one[(y + 1 & last) * n + x]! - one[(y - 1 & last) * n + x]!;
    data.set([one[i]! * 255, two[i]! * 255, 128 - Math.max(-127, Math.min(127, e * 700)), 128 - Math.max(-127, Math.min(127, f * 700))], i * 4);
  }
  return tiled(data, n, n);
}
/** How far inside (above a half) or outside each square lies of what is not long grass, of the green, the path and the sand: from that an edge is drawn sharp and
 *  without the steps of the squares. */
function laid({ long, wide, cell, kinds }: Field): THREE.DataTexture {
  const data = new Uint8Array(long * wide * 4), of = (name: typeof KINDS[number]) => KINDS.indexOf(name), reach = Math.ceil(EDGE / cell) + 1;
  [(k: number) => k !== of("rough"), (k: number) => k === of("green"), (k: number) => k === of("path"), (k: number) => k === of("sand")].forEach((is, channel) => {
    const mask = Uint8Array.from(kinds!, (k) => Number(is(k))); let far = new Float32Array(long * wide).fill(EDGE / cell + .5);
    // the nearest square on the other side of an edge always touches it: so only those are gone through
    for (let y = 0; y < wide; y++) for (let x = 0; x < long; x++) {
      const i = y * long + x, me = mask[i]; if (!(x && mask[i - 1] !== me || x < long - 1 && mask[i + 1] !== me || y && mask[i - long] !== me || y < wide - 1 && mask[i + long] !== me)) continue;
      for (let b = Math.max(0, y - reach); b <= Math.min(wide - 1, y + reach); b++) for (let a = Math.max(0, x - reach); a <= Math.min(long - 1, x + reach); a++) { const j = b * long + a; if (mask[j] !== me) far[j] = Math.min(far[j]!, Math.hypot(a - x, b - y)); }
    }
    // evened out over a metre: an edge that runs askew goes up by a square now and then, and that would be seen as waves
    far = far.map((v, i) => (v - .5) * (mask[i] ? 1 : -1));
    for (let n = 0; n < 12; n++) { const step = n % 2 ? long : 1; far = far.map((v, i) => { const k = step === 1 ? i % long : Math.floor(i / long), end = step === 1 ? long - 1 : wide - 1; return v / 2 + (k ? far[i - step]! : v) / 4 + (k < end ? far[i + step]! : v) / 4; }); }
    far.forEach((v, i) => { data[i * 4 + channel] = Math.round(255 * Math.min(1, Math.max(0, .5 + v * cell / (2 * EDGE)))); });
  });
  return Object.assign(new THREE.DataTexture(data, long, wide), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
}

// ---- shader text. A point `q` is metres from the field's corner, along and to the left; an eye, a slope and `into` are in the field's own frame, with y up
const LIES = `uniform sampler2D tPatch; uniform vec2 size;
  float outside(vec2 q) { vec2 a = abs(q - size * .5) - size * .5; return length(max(a, 0.)) + min(max(a.x, a.y), 0.); }
  // metres inside what is mown, the green, the path, the sand: on the field, and on the land beyond, which is mown in large patches
  vec4 beyond(vec2 q) { float n = texture(tPatch, q / 230.).g * .65 + texture(tPatch, q / 71. + .3).r * .35; return vec4(clamp(min((n - .55) * 60., (outside(q) - 9.) * .3), -${EDGE}, ${EDGE}), vec3(-${EDGE})); }
  vec3 longGrass(vec4 wide, vec4 mid, vec4 tuft) {
    vec3 c = mix(vec3(.056, .089, .023), vec3(.112, .143, .042), smoothstep(.25, .75, wide.r * .55 + mid.r * .45)); c = mix(c, vec3(.205, .185, .085), .36 * smoothstep(.52, .82, mid.g * .65 + tuft.g * .35)); return c * (.73 + .54 * tuft.r); }
  vec2 other(vec2 p) { return vec2(.8 * p.x - .6 * p.y, .6 * p.x + .8 * p.y); }`;
const FIELD = `uniform sampler2D tKinds; vec4 lying(vec2 q) { return (textureLod(tKinds, q / size, 0.) - .5) * ${2 * EDGE}; }`;
/** What keeps light off: far trees and houses, whose shadows are drawn beforehand, as far as the sun's own shadow does not reach; and the sky's light under them. */
const SHADES = `uniform sampler2D tShade; uniform vec3 shadeAt; vec2 dark(vec2 q) { return texture(tShade, (q - shadeAt.xy) / shadeAt.z + .5).rg; }`;
const SHADED = `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vec2 inMap = abs(vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - .5); shade.r *= smoothstep(.43, .5, max(inMap.x, inMap.y));
  #endif
  reflectedLight.directDiffuse *= 1. - shade.r; reflectedLight.directSpecular *= 1. - shade.r;`;
/** How a tile of blades or of stones is read. `PLAIN` (drive-look.ts, `Ground.plainly`): where one of two would do both are read only in a narrow strip between them, and none where the tile
 *  is so far away that only its mean is left. */
const READS = `uniform vec4 turfMean;
  #ifdef PLAIN
    #define EITHER .46, .54
    vec4 turf(vec2 p, vec2 x, vec2 y) { if (max(dot(x, x), dot(y, y)) > .06) return turfMean; return textureGrad(tTurf, p, x, y); }
    float sizes(float part) { return smoothstep(.54, .62, part); }
  #else
    #define EITHER .35, .65
    vec4 turf(vec2 p, vec2 x, vec2 y) { return textureGrad(tTurf, p, x, y); }
    float sizes(float part) { return .35; }
  #endif`;
const grassy = (field: boolean) => `${LIES} ${SHADES} uniform sampler2D tTurf, tColour, tShape; uniform mat4 into; ${READS}
  ${field ? FIELD : "vec4 lying(vec2 q) { return beyond(q); }"}
  // light and dark by turns, each w wide; f: metres of it that one point of the picture covers
  float stripe(float u, float w, float f) { return clamp(sin(3.14159 * u / w) * min(7., w / max(f, 1e-4)), -1., 1.) * (1. - smoothstep(.25, .8, f / w)); }
  vec3 course(vec3 at, vec3 up, out vec3 slope, out float open) {
    vec2 q = vec2(at.x, -at.z), r = other(q), gx = dFdx(q), gy = dFdy(q), rx = other(gx), ry = other(gy), f = abs(gx) + abs(gy); vec3 eye = normalize((into * vec4(cameraPosition, 1.)).xyz - at); vec2 look = -normalize(vec2(eye.x, -eye.z) + 1e-5);
    vec4 wide = texture(tPatch, q / 73.), mid = texture(tPatch, r / 17.), tuft = texture(tPatch, q / 4.3), fine = texture(tPatch, r / .9), d = lying(q), e = fwidth(d) * .7;
    float mown = smoothstep(-.09 - e.x, .09 + e.x, d.x + (fine.g - .5) * .3), n0 = tuft.g - .5; vec3 c = vec3(0.); vec2 n = vec2(0.); open = 1.;
    if (mown < 1.) {
      float two = smoothstep(EITHER, fine.r); vec4 a = vec4(0.); if (two < 1.) a = turf(q / ${TILES[0]}, gx / ${TILES[0]}, gy / ${TILES[0]}); if (two > 0.) a = mix(a, turf(r / 2.1 + .37, rx / 2.1, ry / 2.1), two);
      c = longGrass(wide, mid, tuft) * (.4 + 1.2 * a.z) * mix(vec3(.92, 1., .9), vec3(1.16, 1.06, .86), a.w); n = (a.xy * 2. - 1.) * .9 + (tuft.ba * 2. - 1.) * .45; open = .6 + .55 * a.z;
    }
    if (mown > 0.) {
      // short grass leans the way it was mown: what leans away from the eye is lighter
      float green = ${field ? "smoothstep(-.03 - e.y, .03 + e.y, d.y + n0 * .06)" : "0."}, collar = ${field ? "(1. - green) * smoothstep(-.98 - e.y, -.9 + e.y, d.y)" : "0."}, s = stripe(q.y + sin(q.x * .043) * .8 + (mid.g - .5) * .25, 2.5, f.y) * (1. - collar);
      vec4 a = turf(r / ${TILES[1]}, rx / ${TILES[1]}, ry / ${TILES[1]}); vec3 g = mix(vec3(.071, .112, .027), vec3(.102, .139, .037), smoothstep(.2, .8, wide.r * .5 + mid.r * .5)); g = mix(g, vec3(.165, .156, .068), .32 * smoothstep(.55, .85, mid.g * .7 + fine.g * .3));
      g *= (1. + s * (.055 + .10 * look.x)) * mix(1., .8, collar) * (.93 + .14 * tuft.r); vec2 m = (a.xy * 2. - 1.) * .5 + vec2(s * .07, 0.);
      ${field ? `if (green > 0.) { vec4 b = turf(q / ${TILES[2]}, gx / ${TILES[2]}, gy / ${TILES[2]}); float s1 = stripe(q.x, .56, f.x), s2 = stripe(q.y, .56, f.y);
        g = mix(g, mix(vec3(.083, .137, .036), vec3(.098, .152, .042), mid.r) * (1. + s1 * (.024 + .04 * look.y) + s2 * (.024 + .04 * look.x)), green); a = mix(a, vec4(.5 + (b.xy - .5) * .6, .5 + (b.z - .5) * .62, b.w), green); m = mix(m, (b.xy * 2. - 1.) * .22, green); }` : ""}
      g *= (.45 + 1.1 * a.z) * mix(vec3(.95, 1., .94), vec3(1.12, 1.04, .9), a.w); c = mix(c, g, mown); n = mix(n, m, mown); open = mix(open, .8 + .3 * a.z, mown);
    }
    // seen low the tips are seen, and light comes through them
    float low = pow(1. - clamp(eye.y, 0., 1.), 4.); c *= mix(vec3(1.), vec3(1.34, 1.28, 1.12), low);
    ${field ? `float path = smoothstep(-.05 - e.z, .05 + e.z, d.z + (fine.g - .5) * .09 + n0 * .08), sand = smoothstep(-.015 - e.w, .015 + e.w, d.w + (fine.g - .5) * .05 + n0 * .1);
    if (path > 0.) {
      // stones of two sizes over each other, or by patches one or the other
      float two = sizes(tuft.g); vec4 k = vec4(0.); vec3 stone = vec3(0.); if (two < 1.) { k = textureGrad(tShape, q / .95, gx / .95, gy / .95); stone = textureGrad(tColour, q / .95, gx / .95, gy / .95).rgb; }
      if (two > 0.) { k = mix(k, textureGrad(tShape, r / 1.6, rx / 1.6, ry / 1.6), two); stone = mix(stone, textureGrad(tColour, r / 1.6, rx / 1.6, ry / 1.6).rgb, two); }
      float fill = smoothstep(k.a - .2, k.a + .22, .56 + .5 * mid.r + .3 * n0) * .85; stone = mix(stone * vec3(1.50, 1.33, 1.05), mix(vec3(.385, .328, .238), vec3(.47, .41, .305), wide.r) * (.88 + .24 * fine.r), fill) * mix(.72, 1., smoothstep(-.02, .32, d.z + n0 * .2));
      c = mix(c, stone, path); n = mix(n, (k.xy * 2. - 1.) * mix(.8, .16, fill), path); open = mix(open, mix(k.a * 1.1, 1., fill), path);
    }
    if (d.w > -.4) {
      // the turf rolls over an edge of earth; below it lies the sand, raked in long bows
      vec2 in1 = vec2(lying(q + vec2(.3, 0.)).w - lying(q - vec2(.3, 0.)).w, lying(q + vec2(0., .3)).w - lying(q - vec2(0., .3)).w); in1 /= max(length(in1), .05);
      vec2 way = vec2(.94, .34); float u = dot(q, way) + sin(dot(q, vec2(.21, -.34))) * .9 + sin(dot(q, vec2(-.13, .52)) + 1.) * .35, per = dot(f, abs(way)) * 1.3 / .075, ph = 6.28318 * u / .075, rake = (1. - smoothstep(.12, .55, per)) * smoothstep(.12, .4, d.w);
      vec3 s = mix(vec3(.545, .42, .25), vec3(.64, .51, .325), mid.r * .6 + wide.r * .4) * (.96 + .05 * fine.r + .05 * tuft.g) * (1. + .05 * sin(ph) * rake), earth = vec3(.17, .13, .08); float wall = 1. - smoothstep(.0, .11, d.w + n0 * .06);
      s = mix(s, earth, wall * .8) * mix(.74, 1., smoothstep(.06, .42, d.w)); float lip = smoothstep(-.3, 0., d.w) * (1. - sand); c *= 1. - .22 * smoothstep(-.10, 0., d.w); n += in1 * lip * .55;
      c = mix(c, s, sand); n = mix(n, way * cos(ph) * .24 * rake + (fine.ba * 2. - 1.) * .12 + in1 * (1. - smoothstep(.02, .3, d.w)) * .65, sand); open = mix(open, mix(.55, 1., smoothstep(0., .4, d.w)), sand);
    }` : ""}
    slope = normalize(up + vec3(n.x, 0., -n.y)); return c;
  }`;

/** From where the machine is looked at from outside, and where it stands and how far round it: none (0) from its own seats. */
export interface Sight { eye: { value: THREE.Vector3 }; at: { value: THREE.Vector4 } }
/** What the ground of the yard shares with its grass (drive-look.ts): stones for the path, the middle and size of what keeps the sky off, and the shader text of both. */
export interface Shares { stones: { colour: THREE.Texture; shape: THREE.Texture }; over: { at: THREE.Vector4[]; size: THREE.Vector4[] }; clear: Sight; under: string; high: string }
type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];
export interface Course {
  /** Its tiles, which are read slantwise all over the ground: how finely is the ground's to say. */ readonly tiles: readonly THREE.Texture[];
  /** The look of a field with kinds, once its heights have been put into the shader; without one, of the land beyond. */ paint(s: Shader, field?: Field): void;
  /** The land round a field as far as `far` from its middle, its trees and its tufts, in the frame of the picture. `sun`: the way to it; `skin`: a new material of the land beyond. */
  round(lawn: Lawn, heights: { value: THREE.Texture | null }, far: number, sun: THREE.Vector3, skin: () => THREE.Material): { all: THREE.Group; flat: THREE.Mesh; look(eye: THREE.Vector3): void; /** Without the tufts of the outer ring, or with them. */ plainly(on: boolean): void; dispose(): void };
  dispose(): void;
}
export function course({ stones, over, clear, under, high }: Shares): Course {
  const turf = blades(), patch = patches(), none = new THREE.DataTexture(new Uint8Array(4), 1, 1), kinds = new Map<Uint8Array, THREE.DataTexture>(); none.needsUpdate = true;
  const known = { tTurf: { value: turf }, turfMean: { value: average(turf) }, tPatch: { value: patch }, tShade: { value: none as THREE.Texture }, shadeAt: { value: new THREE.Vector3(0, 0, 1) }, into: { value: new THREE.Matrix4() }, size: { value: new THREE.Vector2(1, 1) } };
  const kindsOf = (f: Field) => { let t = kinds.get(f.kinds!); if (!t) kinds.set(f.kinds!, t = laid(f)); return t; }, sky = { overAt: { value: over.at }, overSize: { value: over.size } };
  return {
    tiles: [turf, patch],
    paint(s, field) {
      Object.assign(s.uniforms, known, sky, { tColour: { value: stones.colour }, tShape: { value: stones.shape } }, field ? { tKinds: { value: kindsOf(field) } } : {});
      if (!field) s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vUp, vWorld; uniform mat4 into;").replace("#include <project_vertex>", "#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vAt = (into * vec4(vWorld, 1.)).xyz; vUp = objectNormal;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform mat3 normalMatrix; varying vec3 vAt, vUp, vWorld; uniform vec4 overAt[4], overSize[4]; ${under} ${grassy(!!field)}`)
        .replace("#include <map_fragment>", "vec3 slope; float open; diffuseColor.rgb = course(vAt, normalize(vUp), slope, open);")
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(normalMatrix * slope); vec3 nonPerturbedNormal = normal;").replace("#include <normal_fragment_maps>", "")
        .replace("#include <aomap_fragment>", `vec2 shade = dark(vec2(vAt.x, -vAt.z)); ${SHADED} float skyward = open * under() * (1. - shade.g); reflectedLight.indirectDiffuse *= skyward; reflectedLight.indirectSpecular *= skyward;`);
    },
    round({ field, at, things }, heights, far, sun, skin) {
      const { long, wide, cell, step } = field, X = long * cell, Y = wide * cell, all = new THREE.Group(); known.size.value.set(X, Y);
      all.position.set(at.x, at.z, -at.y); all.rotation.y = at.yaw; all.updateMatrixWorld(true); known.into.value.copy(all.matrixWorld).invert();
      // beyond the field the land goes on from the height of its edge, and comes down to its level
      const rim = (x: number, y: number) => { const i = Math.min(long - 1, Math.max(0, Math.floor(x / cell))), j = Math.min(wide - 1, Math.max(0, Math.floor(y / cell))), off = Math.hypot(Math.max(0, -x, x - X), Math.max(0, -y, y - Y)); return field.heights[j * long + i]! * step * (1 - smooth(0, EASE, off)); };
      const flat = new THREE.Mesh(land(X, Y, cell, far, rim), skin()); flat.receiveShadow = true; all.add(flat);
      const groves = grove(X, Y, far, rim), sunward = sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -at.yaw), side = Math.max(X, Y) * 3;
      const shades = shaded([...things.map((t) => ({ ...t, at: { ...t.at, ...local(at, t.at) } })), ...groves.trees], side, [X / 2, Y / 2], [sunward.x, -sunward.z, sunward.y]); known.tShade.value = shades; known.shadeAt.value.set(X / 2, Y / 2, side); all.add(...groves.meshes);
      const tufts = field.kinds && heights.value && !small() ? tufted({ ...known, ...sky, tKinds: { value: kindsOf(field) }, tHigh: heights, cell: { value: cell }, clearEye: clear.eye, clearAt: clear.at }, high) : undefined; if (tufts) all.add(tufts.mesh);
      return { all, flat, look(eye) { tufts?.look(eye.clone().applyMatrix4(known.into.value)); }, plainly(on) { tufts?.plainly(on); }, dispose() { flat.geometry.dispose(); (flat.material as THREE.Material).dispose(); shades.dispose(); known.tShade.value = none; tufts?.dispose(); for (const m of groves.meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } } };
    },
    dispose() { for (const t of [turf, patch, none, ...kinds.values()]) t.dispose(); },
  };
}
/** A place of the yard in the frame of a field. */
const local = (at: Place, p: Place) => { const c = Math.cos(at.yaw), s = Math.sin(at.yaw), x = p.x - at.x, y = p.y - at.y; return { x: x * c + y * s, y: y * c - x * s, z: p.z - at.z, yaw: p.yaw - at.yaw }; };
/** A telephone or a tablet: no tufts there. */
const small = () => matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 560;

/** The land from the field's edge outwards; inside the edge it goes under, so that no gap is seen. */
function land(X: number, Y: number, cell: number, far: number, rim: (x: number, y: number) => number) {
  const n = 256, rows = [-1.5, -cell, 0, 3, 7, 12, 18, 24, EASE, 60, 110, 200, far].filter((r) => r <= far), at: number[] = [], up: number[] = [], faces: number[] = [], hx = X / 2 - cell / 2, hy = Y / 2 - cell / 2;
  rows.forEach((off, j) => { for (let i = 0; i <= n; i++) {
    const a = i / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), edge = Math.min(hx / Math.max(1e-6, Math.abs(c)), hy / Math.max(1e-6, Math.abs(s))), r = j === rows.length - 1 ? far : Math.min(far, edge + off), x = X / 2 + c * r, y = Y / 2 + s * r;
    at.push(x, off < 0 ? rim(x, y) - (j ? .05 : .6) : rim(x, y) - .012, -y); up.push(0, 1, 0); if (j && i) { const p = (j - 1) * (n + 1) + i - 1, q = j * (n + 1) + i - 1; faces.push(p, q, q + 1, p, q + 1, p + 1); }
  } });
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)).setIndex(faces);
}

/** Shadows of what stands about, drawn once on a map of `side` metres: how much of the sun is kept off, and of the sky. A tree is the balls of its crown, all else its boxes. */
function shaded(things: readonly Thing[], side: number, [mx, my]: readonly [number, number], [sx, sy, sz]: Spot): THREE.DataTexture {
  const n = 1024, one = side / n, sun = new Float32Array(n * n).fill(1), sky = new Float32Array(n * n).fill(1), data = new Uint8Array(n * n * 2);
  /** Every point of the map round a middle, with its place; `of` gives the share of light that comes through. */
  const over = (map: Float32Array, x: number, y: number, reach: number, of: (x: number, y: number) => number) => { const a = (x - mx) / one + n / 2, b = (y - my) / one + n / 2, r = reach / one + 1; for (let j = Math.max(1, Math.floor(b - r)); j <= Math.min(n - 2, b + r); j++) for (let i = Math.max(1, Math.floor(a - r)); i <= Math.min(n - 2, a + r); i++) map[j * n + i]! *= of((i + .5 - n / 2) * one + mx, (j + .5 - n / 2) * one + my); };
  const quarters = [-.25, .25].flatMap((a) => [-.25, .25].map((b) => [a * one, b * one] as const));
  for (const t of things) {
    const { x, y, yaw } = t.at, c = Math.cos(yaw), s = Math.sin(yaw);
    if (t.is === "tree") {
      const { crown, turn, tall } = planted(t.at), C = Math.cos(turn), S = Math.sin(turn);
      for (const [a, b, h, r0] of crown) { const r = r0 * tall, z = h * tall, px = x + (a * C - b * S) * tall, py = y + (a * S + b * C) * tall; over(sun, px - sx * z / sz, py - sy * z / sz, r / sz, (u, v) => 1 - quarters.filter(([i, j]) => { const dx = px - u - i, dy = py - v - j, k = dx * sx + dy * sy + z * sz; return dx * dx + dy * dy + z * z - k * k < r * r; }).length * .15); }
      over(sky, x, y, 4 * tall, (u, v) => 1 - .5 * (1 - smooth(.6, 3.9 * tall, Math.hypot(u - x, v - y)))); continue;
    }
    for (const { at: [a, b, h], size: [l, w, t2] } of t.boxes) {
      if (Math.min(l, w) < .3 || t2 < .3) continue; const px = x + a * c - b * s, py = y + a * s + b * c, z = h + t.at.z, reach = Math.hypot(l, w) / 2, to = (u: number, v: number) => [(u - px) * c + (v - py) * s, (v - py) * c - (u - px) * s] as const, X = sx * c + sy * s, Y = sy * c - sx * s;
      over(sun, px - sx * z / sz, py - sy * z / sz, reach + t2 / 2 / sz, (u, v) => 1 - quarters.filter(([i, j]) => { const [p, q] = to(u + i, v + j); let from = Math.max(0, (z - t2 / 2) / sz), till = (z + t2 / 2) / sz; for (const [o, d, half] of [[p, X, l / 2], [q, Y, w / 2]] as const) { const e = (-half - o) / (d || 1e-9), g = (half - o) / (d || 1e-9); from = Math.max(from, Math.min(e, g)); till = Math.min(till, Math.max(e, g)); } return from < till; }).length * .24);
      if (z - t2 / 2 < .5) over(sky, px, py, reach + 2, (u, v) => { const [p, q] = to(u, v); return 1 - .5 * Math.exp(-Math.hypot(Math.max(0, Math.abs(p) - l / 2), Math.max(0, Math.abs(q) - w / 2)) / .7); });
    }
  }
  for (let i = 0; i < n * n; i++) { data[i * 2] = 255 * Math.min(.9, 1 - sun[i]!); data[i * 2 + 1] = 255 * (1 - sky[i]!); }
  const map = tiled(data, n, n, THREE.RGFormat); map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; return map;
}

// ---- tufts of long grass round the eye: three rings, the near one dense and fine. Each stands at a fixed place and is taken along by whole widths of its ring
const RINGS = [[8, 2400, 1], [17, 2600, 1.4], [33, 2800, 2]] as const, BLADES = 6;
function tufted(uniforms: Record<string, THREE.IUniform>, high: string) {
  const rnd = chance(61), root: number[] = [], lean: number[] = [], side: number[] = [], faces: number[] = [], near = { value: new THREE.Vector3() }, time = { value: 0 }, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (let k = 0; k < BLADES; k++) {
    const a = k / BLADES * 6.283 + rnd(), out = .02 + .08 * rnd(), x = Math.cos(a) * out, y = Math.sin(a) * out, l = .4 + .7 * rnd(), way = a + (rnd() - .5) * 1.4, tall = .65 + .35 * rnd(), turn = rnd() * 6.283, w = .0026 + .0018 * rnd(), p = root.length / 3;
    for (const [t, wide] of [[0, 1], [.55, .8], [1, 0]] as const) for (const s of wide ? [1, -1] : [0]) { root.push(x, t * tall, y); lean.push(Math.cos(way) * l, 0, Math.sin(way) * l); side.push(Math.cos(turn) * w * wide * s, Math.sin(turn) * w * wide * s); }
    faces.push(p, p + 1, p + 2, p + 1, p + 3, p + 2, p + 2, p + 3, p + 4);
  }
  const many = RINGS.reduce((n, [, k]) => n + k, 0), spot = new Float32Array(many * 4), ring = new Float32Array(many * 2); let i = 0;
  for (const [span, count, wide] of RINGS) for (let k = 0; k < count; k++, i++) { spot.set([rnd(), rnd(), rnd() * 6.283, rnd()], i * 4); ring.set([span, wide], i * 2); }
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = many; g.setAttribute("position", new THREE.Float32BufferAttribute(root, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(lean, 3)).setAttribute("side", new THREE.Float32BufferAttribute(side, 2)).setAttribute("spot", new THREE.InstancedBufferAttribute(spot, 4)).setAttribute("ring", new THREE.InstancedBufferAttribute(ring, 2)).setIndex(faces);
  const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, side: THREE.DoubleSide }); m.customProgramCacheKey = () => "yard-tufts";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { near, time });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${high} ${LIES} ${FIELD} ${SHADES} attribute vec4 spot; attribute vec2 side, ring; uniform vec3 near; uniform float time; uniform vec4 overAt[4], overSize[4]; varying vec3 vBlade; varying vec2 vDark;
      float ground(vec2 q) { vec2 u = clamp(q / cell - .5, vec2(0.), vec2(textureSize(tHigh, 0) - 1)), f = fract(u), i = floor(u); return mix(mix(lies(vec3(i.x, 0., i.y)).y, lies(vec3(i.x + 1., 0., i.y)).y, f.x), mix(lies(vec3(i.x, 0., i.y + 1.)).y, lies(vec3(i.x + 1., 0., i.y + 1.)).y, f.x), f.y) * (1. - smoothstep(0., ${EASE}., outside(q))); }`)
      .replace("#include <beginnormal_vertex>", `vec2 eye = vec2(near.x, -near.z), own = spot.xy * ring.x, q = own + ring.x * floor((eye - own) / ring.x + .5); vec4 wide = texture(tPatch, q / 73.), mid = texture(tPatch, other(q) / 17.), tuft = texture(tPatch, q / 4.3), d = outside(q) < 0. ? lying(q) : beyond(q);
        vec3 root = vec3(q.x, ground(q), -q.y); vec2 by = (modelMatrix * vec4(root, 1.)).xz - overAt[0].xy, o = abs(vec2(by.x * overAt[0].z - by.y * overAt[0].w, by.x * overAt[0].w + by.y * overAt[0].z)) - overSize[0].xy;
        // shorter towards what is mown and at the edge of its ring; pressed down under the machine
        float tall = .155 * (.45 + .9 * tuft.r) * (.65 + .7 * spot.w) * (1. - smoothstep(.36, .49, length(q - eye) / ring.x)) * (1. - smoothstep(-.7, -.06, d.x)) * mix(.2, 1., smoothstep(-.05, .3, max(o.x, o.y)));
        mat2 turn = mat2(cos(spot.z), sin(spot.z), -sin(spot.z), cos(spot.z)); vec2 lean = turn * normal.xz + vec2(sin(time * 1.9 + q.x * .7 + spot.w * 3.), sin(time * 1.4 + q.y * .8)) * .06; vec3 objectNormal = normalize(vec3(lean.x * .12, 1., lean.y * .12));
        vBlade = longGrass(wide, mid, tuft) * mix(.72, 1.65, position.y) * mix(vec3(.9, 1., .85), vec3(1.2, 1.1, .88), fract(spot.w * 7.3)) * mix(vec3(1.), vec3(1.34, 1.28, 1.12), pow(1. - clamp((near.y - root.y) / max(distance(near, root), .1), 0., 1.), 4.)); vDark = dark(q);`)
      .replace("#include <begin_vertex>", "vec3 transformed = root + vec3(0., position.y * tall, 0.); transformed.xz += turn * (position.xz * (.6 + .4 * ring.y) + side * ring.y * step(.004, tall)) + lean * position.y * position.y * tall;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vBlade; varying vec2 vDark;").replace("#include <map_fragment>", "diffuseColor.rgb = vBlade;").replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <aomap_fragment>", `vec2 shade = vDark; ${SHADED} reflectedLight.indirectDiffuse *= 1. - shade.g; reflectedLight.indirectSpecular *= .4 * (1. - shade.g);`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true;
  return { mesh, plainly(on: boolean) { g.instanceCount = on ? many - RINGS.at(-1)![1] : many; }, look(eye: THREE.Vector3) { near.value.copy(eye); if (!calm) time.value = performance.now() / 1000 % 3600; }, dispose() { g.dispose(); m.dispose(); } };
}

// ---- trees. A trunk with limbs, a crown of a few uneven clumps, and on each of them sprays of leaves cut out of one small picture. One geometry, one draw call
/** Points of the picture: on the left a spray of leaves, on the right leaves so dense that nothing is seen between them, and under those bark. */
const SPRAY = 256; let leaves: THREE.DataTexture | undefined;
function foliage(): THREE.DataTexture {
  if (leaves) return leaves; const n = SPRAY, rnd = chance(71), data = new Uint8Array(2 * n * n * 4); for (let i = 0; i < data.length; i += 4) data.set([190, 190, 190, 0], i);
  const leaf = (x: number, y: number, turn: number, long: number, tone: number, wrap: boolean) => {
    const c = Math.cos(turn), s = Math.sin(turn), r = Math.ceil(long); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const u = (a * c + b * s) / long, v = (b * c - a * s) / (long * .52); if (Math.abs(u) >= 1 || Math.abs(v) > (1 - u * u) * (1 - .25 * u)) continue; let X = Math.floor(x + a), Y = Math.floor(y + b);
      if (wrap) { X = n + (X % n + n) % n; Y = 64 + ((Y - 64) % (n - 64) + n - 64) % (n - 64); } else if (X < 1 || Y < 1 || X > n - 2 || Y > n - 2) continue;
      const k = Math.min(255, tone * (1 + .16 * v - .1 * Number(Math.abs(v) < .1))); data.set([k, k, k, 255], (Y * 2 * n + X) * 4);
    } };
  for (let k = 0; k < 260; k++) { const a = rnd() * 6.283, r = 114 * rnd() ** .62; leaf(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r, a + (rnd() - .5) * 2, 7 + 4 * rnd(), 120 + 120 * k / 260 + 15 * rnd(), false); }
  for (let y = 0; y < n; y++) for (let x = n; x < 2 * n; x++) { const k = y < 64 ? 150 + 60 * Math.sin(x * .55 + Math.sin(y * .1) * 2) * Math.sin(x * .19) + 30 * rnd() : 70; data.set([k, k, k, 255], (y * 2 * n + x) * 4); }
  for (let k = 0; k < 1500; k++) leaf(n + rnd() * n, 64 + rnd() * (n - 64), rnd() * 6.283, 7 + 4 * rnd(), 90 + 140 * k / 1500 + 15 * rnd(), true);
  leaves = tiled(data, 2 * n, n); leaves.wrapS = leaves.wrapT = THREE.ClampToEdgeWrapping; return leaves;
}
/** One sort of tree, in metres with z up, about 8 m high: its shape, and the balls its crown is made of. `fine`: for one that is driven past, some 1400 triangles; else a third of that. */
interface Sort { shape: THREE.BufferGeometry; crown: readonly (readonly [number, number, number, number])[] }
const SORTS = 5, sorts = new Map<string, Sort>();
function sort(k: number, fine: boolean): Sort {
  const name = `${k} ${fine}`, had = sorts.get(name); if (had) return had;
  const rnd = chance(200 + k), wide = 2.6 + .7 * rnd(), crown: [number, number, number, number][] = [[0, 0, 4.7, 1.9]], spin = rnd() * 6;
  for (let i = 0; i < 9; i++) { const up = (i + .5) / 9, z = 3.0 + 3.5 * up + (rnd() - .5) * .7, out = wide * Math.sqrt(Math.max(.1, 1 - ((z - 4.4) / 3.1) ** 2)) * (.58 + .3 * rnd()), a = spin + i * 2.4 + (rnd() - .5) * .7; crown.push([Math.cos(a) * out, Math.sin(a) * out, z, .95 + .65 * rnd()]); }
  crown.push([(rnd() - .5) * .9, (rnd() - .5) * .9, 6.75 + .3 * rnd(), 1.0 + .2 * rnd()]);
  const at: number[] = [], up: number[] = [], uv: number[] = [], tone: number[] = [], v = new THREE.Vector3(), m = new THREE.Vector3(0, 0, 4.4);
  const point = (p: THREE.Vector3, n: THREE.Vector3, a: number, b: number, c: Spot) => { at.push(p.x, p.y, p.z); up.push(n.x, n.y, n.z); uv.push(a, b); tone.push(...c); };
  // light comes from above and outside: leaves low down and near the middle are dark, and those at the top a little yellower
  const lit = (p: THREE.Vector3, k: number): Spot => { const o = Math.min(1, Math.hypot(p.x, p.y) / 3.2), h = Math.min(1, Math.max(0, (p.z - 2.4) / 5.4)), l = k * (.40 + .42 * h + .36 * o * o), y = .9 + .25 * h; return [.098 * l * y, .142 * l, .036 * l]; };
  const outward = (p: THREE.Vector3, [x, y, z]: readonly number[]) => p.clone().sub(m).multiplyScalar(.35).add(v.set(p.x - x!, p.y - y!, p.z - z!).normalize()).add(v.set(0, 0, .45)).normalize(), hidden = (p: THREE.Vector3, but: number, share: number) => crown.some(([x, y, z, r], j) => j !== but && Math.hypot(p.x - x, p.y - y, p.z - z) < r * share);
  const ball = new THREE.IcosahedronGeometry(1, fine ? 1 : 0).attributes.position!;
  crown.forEach((b, i) => {
    const [x, y, z, r] = b, corner = (j: number) => { v.fromBufferAttribute(ball, j); const k = r * .8 * (1 + .2 * Math.sin(v.x * 5 + i) * Math.sin(v.y * 4 + i * 2) + .12 * Math.sin(v.z * 7 + i)); return new THREE.Vector3(x + v.x * k, y + v.y * k, z + v.z * k * .86); };
    for (let j = 0; j < ball.count; j += 3) { const all = [corner(j), corner(j + 1), corner(j + 2)]; if (all.every((p) => hidden(p, i, .7))) continue; const a = .52 + .3 * rnd(), c = .28 + .5 * rnd(), e = .16; all.forEach((p, q) => point(p, outward(p, b), a + (q === 1 ? e : 0), c + (q === 2 ? 1.6 * e * .7 : 0), lit(p, .8))); }
    for (let j = 0, many = Math.round((fine ? 15 : 7) * r * r); j < many; j++) {
      const h = 1 - 2 * (j + .5) / many, a = j * 2.4 + i, o = Math.sqrt(1 - h * h), n = new THREE.Vector3(Math.cos(a) * o + (rnd() - .5) * .3, Math.sin(a) * o + (rnd() - .5) * .3, h + (rnd() - .5) * .3).normalize(), p = new THREE.Vector3(x, y, z).addScaledVector(n, r * (.78 + .2 * rnd())); if (h < -.75 || hidden(p, i, .8)) { continue; }
      const face = n.clone().add(new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .3).multiplyScalar(1.3)).normalize(), e = new THREE.Vector3(0, 0, 1).cross(face).normalize().applyAxisAngle(face, rnd() * 6.283), f = face.clone().cross(e), s = (fine ? .62 : .9) * (.8 + .45 * rnd()), k = .85 + .4 * rnd();
      for (const [a, b2] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) { const q = p.clone().addScaledVector(e, a * s).addScaledVector(f, b2 * s); point(q, outward(p.clone().lerp(q, .5), b), .25 + a * .248, .5 + b2 * .496, lit(q, k)); }
    }
  });
  // a trunk that widens at its foot, and limbs into the clumps: from one point to another, so thick here and there
  const limb = (p: THREE.Vector3, q: THREE.Vector3, r: number, s: number, sides: number) => {
    const d = q.clone().sub(p).normalize(), e = new THREE.Vector3(0, 1, 0).cross(d).normalize(), f = d.clone().cross(e), ring = (c: THREE.Vector3, w: number, i: number) => { const a = i / sides * 6.283, n = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)); return [c.clone().addScaledVector(n, w), n] as const; };
    for (let i = 0; i < sides; i++) for (const [c, w, j, t] of [[p, r, i, 0], [p, r, i + 1, 0], [q, s, i + 1, 1], [p, r, i, 0], [q, s, i + 1, 1], [q, s, i, 1]] as const) { const [a, n] = ring(c, w, j), k = .55 + .45 * (1 - Math.min(1, Math.max(0, (a.z - .6) / 2.6))); point(a, n, .52 + .46 * j / sides, .02 + .2 * t, [.14 * k, .112 * k, .08 * k]); }
  }, bow = new THREE.Vector3((rnd() - .5) * .25, (rnd() - .5) * .25, 2.2), foot = new THREE.Vector3(0, 0, .35); limb(new THREE.Vector3(0, 0, -.25), foot, .27, .18, 9); limb(foot, bow, .18, .145, 9);
  for (const [x, y, z] of crown.slice(0, fine ? 7 : 2)) limb(bow.clone().add(new THREE.Vector3(0, 0, -.12)), new THREE.Vector3(x * .8, y * .8, z - .3), .1, .035, 5);
  const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)).setAttribute("color", new THREE.Float32BufferAttribute(tone, 3)); shape.computeBoundingSphere();
  const made = { shape, crown }; sorts.set(name, made); return made;
}
/** Which tree stands at a place: its sort, how it is turned, how much larger than usual, and its tint. The same place always has the same tree. */
function planted({ x, y }: Pick<Place, "x" | "y">) { const rnd = chance(Math.round(x * 97) * 7919 + Math.round(y * 89)); rnd(); const k = Math.floor(rnd() * SORTS); return { k, crown: sort(k, true).crown, turn: rnd() * 6.283, tall: .92 + .22 * rnd(), tint: [.88 + .3 * rnd(), .9 + .16 * rnd(), .8 + .3 * rnd()] as const }; }
/** The look of leaves and bark. Light falls on a leaf from either side; what is close before the eye, or between it and the machine (`sight`), is thinned out: no crown fills the picture or hides what is driven. */
function leafy(sight?: Sight): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: foliage(), vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .85, metalness: 0 }); m.customProgramCacheKey = () => "yard-tree" + (sight ? "-seen-through" : "");
  m.onBeforeCompile = (s) => { if (sight) { Object.assign(s.uniforms, { clearEye: sight.eye, clearAt: sight.at }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vStands;").replace("#include <project_vertex>", "#include <project_vertex>\nvStands = (modelMatrix * vec4(transformed, 1.)).xyz;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vStands; uniform vec3 clearEye; uniform vec4 clearAt;"); }
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;").replace("#include <map_fragment>", "#include <map_fragment>\n" + `float left = smoothstep(1.4, 3.4, length(vViewPosition)); ${sight ? "if (clearAt.w > 0.) { vec3 way = clearAt.xyz + vec3(0., .7 * clearAt.w, 0.) - clearEye, p = vStands - clearEye; float far = length(way), along = dot(p, way) / far; left = min(left, max(smoothstep(clearAt.w * 1.1, clearAt.w * 1.9, length(p - way * along / far)), step(far, along))); }" : ""}
      if (left < fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;`)
    .replace("#include <aomap_fragment>", `
  #if NUM_DIR_LIGHTS > 0
    // what the sun does not light from the front it shines through
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.15, .7) * directionalLights[0].color * (.075 - .06 * clamp(dot(normal, directionalLights[0].direction), 0., 1.));
  #endif
  reflectedLight.indirectSpecular *= .35;`); }; return m;
}
/** Loose groups of trees between the field and the wood, and more of them towards it; each sort is one draw call. */
function grove(X: number, Y: number, far: number, rim: (x: number, y: number) => number) {
  const rnd = chance(83), trees: Thing[] = [], groups = 30; for (let g = 0; g < groups * 2; g++) {
    const near = g < groups, a = (g % groups + .8 * rnd()) / groups * 6.283, edge = Math.min(X / 2 / Math.max(1e-6, Math.abs(Math.cos(a))), Y / 2 / Math.max(1e-6, Math.abs(Math.sin(a)))), r = near ? edge + 16 + 75 * rnd() ** 1.4 : edge + 100 + (far * .98 - edge - 100) * rnd() ** .7, spread = 4 + 9 * rnd();
    for (let k = 0, many = 2 + Math.floor(7 * rnd() ** 1.5); k < many; k++) { const b = rnd() * 6.283, s = spread * Math.sqrt(rnd()) * 1.4, x = X / 2 + Math.cos(a) * r + Math.cos(b) * s, y = Y / 2 + Math.sin(a) * r + Math.sin(b) * s; if (Math.max(-x, x - X, -y, y - Y) < 9 || trees.some((t) => Math.hypot(t.at.x - x, t.at.y - y) < 4.2)) continue; trees.push({ id: "", is: "tree", at: { x, y, z: rim(x, y), yaw: 0, pitch: 0, roll: 0 }, boxes: [] }); }
  }
  const o = new THREE.Object3D(), c = new THREE.Color(), stand = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), of = trees.map((t) => ({ ...t.at, ...planted(t.at) }));
  const meshes = Array.from({ length: SORTS }, (_, k) => { const mine = of.filter((t) => t.k === k), m = new THREE.InstancedMesh(sort(k, false).shape, leafy(), mine.length); mine.forEach((t, i) => { o.position.set(t.x, t.z - .05, -t.y); o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.turn).multiply(stand); o.scale.setScalar(t.tall); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setRGB(...t.tint)); }); m.castShadow = true; return m; }).filter((m) => m.count);
  return { trees, meshes };
}

// ---- single things, in metres, x forward and z up, as their boxes are (drive-look.ts, `thing`)
const matt = (color: number, roughness = .7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const cast = (g: THREE.BufferGeometry, m: THREE.Material, [x, y, z]: Spot = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const turned = (line: readonly (readonly [number, number])[], sides: number) => new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(r, h)), sides).rotateX(Math.PI / 2);
/** Lies on the ground without fighting with it. */
const painted = (m: THREE.MeshStandardMaterial) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
export const ONCOURSE: Readonly<Record<string, (boxes: Boxes, at: Place, sight?: Sight) => THREE.Object3D[]>> = {
  tree([box], at, sight) {
    const { k, turn, tall, tint } = planted(at), m = leafy(sight); m.color.setRGB(...tint); const o = cast(sort(k, true).shape, m, box && [box.at[0], box.at[1], 0]); o.rotation.z = turn - at.yaw; o.scale.setScalar(tall); o.receiveShadow = false; return [o];
  },
  /** A pin with a small flag that hangs in a light wind, in a hole with a pale rim. */
  flag() {
    const tall = 2.1, l = .46, h = .34, cloth = new THREE.PlaneGeometry(l, h, 14, 5), p = cloth.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getX(i) / l + .5), v = p.getY(i) / h; p.setXYZ(i, .012 + l * (t * .86 - .1 * t * t), (Math.sin(t * 7.5 + v) * .045 + Math.sin(t * 3) * .03) * t ** .7, tall - .03 - h / 2 + v * h - .13 * t ** 1.6); } cloth.computeVertexNormals();
    const red = matt(0xb5271d, .75); red.side = THREE.DoubleSide; const rim = new THREE.Mesh(new THREE.RingGeometry(.054, .064, 32), painted(matt(0xe6e4da, .7))), hole = new THREE.Mesh(new THREE.CircleGeometry(.055, 32), painted(matt(0x060706, 1))); rim.position.z = .006; hole.position.z = .005;
    return [cast(turned([[0, -.1], [.0095, -.1], [.0095, tall - .02], [.013, tall - .01], [.013, tall + .008], [0, tall + .016]], 10), matt(0xf1f0ea, .45)), cast(cloth, red), rim, hole];
  },
  post(boxes) {
    return (boxes.length ? boxes : [{ at: [0, 0, .225] as const, size: [.1, .1, .45] as const }]).flatMap(({ at: [x, y, z], size: [l, w, h] }) => { const r = Math.min(l, w) / 2, cap = Math.min(.07, h / 4), foot: Spot = [x, y, z - h / 2]; return [cast(turned([[r * .96, -.1], [r * .96, h - cap]], 16), matt(0x73553a, .85), foot), cast(turned([[r * 1.04, h - cap], [r * 1.04, h - .02], [r * .9, h - .005], [0, h]], 16), matt(0xeceae2, .55), foot)]; });
  },
};
/** A house of several boxes: a small club house. Tall boxes are its rooms, of upright boards with windows and a door; a flat one high up is a roof, a flat one on the ground a terrace, a thin one a post. A
 *  room that no roof covers has a gable of its own in the upper part of its box. */
export function clubhouse(boxes: Boxes): THREE.Object3D[] {
  const wall = matt(0xe3dfd2, .8), board = matt(0xd3cebf, .85), dark = matt(0x34393a, .8), wood = matt(0x8a6a49, .8), white = matt(0xefede6, .6), glass = matt(0x27343a, .12, .2), out: THREE.Object3D[] = [], box = (size: Spot, at: Spot, m: THREE.Material, round = .012) => out.push(cast(new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(round, ...size.map((s) => s * .45))), m, at));
  const kind = ({ at: [, , z], size: [l, w, h] }: Boxes[number]) => Math.max(l, w) < .4 ? "post" : h < .6 && z > 1.6 ? "roof" : h < .6 && z - h / 2 < .3 ? "terrace" : "room", roofs = boxes.filter((b) => kind(b) === "roof");
  for (const b of boxes) {
    const { at: [x, y, z], size: [l, w, whole] } = b, is = kind(b), low = z - whole / 2, open = is === "room" && !roofs.some(({ at: r, size: q }) => Math.abs(r[0] - x) < (q[0] + l) / 4 && Math.abs(r[1] - y) < (q[1] + w) / 4), h = open ? whole - Math.min(Math.min(l, w) * .31, whole * .32) : whole, mid = low + h / 2; if (is !== "room") { box(b.size, b.at, { post: white, roof: dark, terrace: wood }[is], .03); if (is === "terrace") for (let i = 1, n = Math.round(w / .15); i < n; i++) box([l * .998, .008, .004], [x, y - w / 2 + i * w / n, low + whole + .001], dark, .001); continue; }
    box([l, w, h], [x, y, mid], wall); box([l + .06, w + .06, .22], [x, y, low + .11], dark);
    for (const s of [1, -1]) { for (let i = 0, n = Math.round(l / .3); i <= n; i++) box([.05, .03, h - .22], [x - l / 2 + i * l / n, y + s * (w / 2 + .012), mid + .1], board); for (let i = 0, n = Math.round(w / .3); i <= n; i++) box([.03, .05, h - .22], [x + s * (l / 2 + .012), y - w / 2 + i * w / n, mid + .1], board); }
    const pane = (px: number, py: number, wide: number, tall: number, mid: number, along: boolean, s: number) => { const at = (o: number): Spot => along ? [px, py + s * o, mid] : [px + s * o, py, mid], size = (a: number, t: number, d: number): Spot => along ? [a, d, t] : [d, a, t]; box(size(wide + .16, tall + .16, .08), at(.02), white); box(size(wide, tall, .08), at(.03), glass, .004); box(size(.04, tall, .09), at(.035), white, .004); };
    const door = Math.min(2.05, h * .92), sill = low + Math.min(1.5, h * .55); for (const s of [1, -1]) { for (let i = 0, n = Math.max(1, Math.round(l / 2.6)); i < n; i++) { const px = x - l / 2 + (i + .5) * l / n; if (s < 0 && i === Math.floor(n / 2)) { box([1.12, .08, door + .1], [px, y + s * (w / 2 + .02), low + door / 2 + .05], white); box([.96, .09, door], [px, y + s * (w / 2 + .03), low + door / 2], wood); } else pane(px, y + s * w / 2, Math.min(1.3, l / n * .55), Math.min(1.1, h * .38), sill, true, s); } if (w > 2.2) pane(x + s * l / 2, y, Math.min(1.2, w * .35), Math.min(1.1, h * .38), sill, false, s); }
    if (!open) continue;
    // a gable along the longer side: two slopes with eaves, and the walls under them
    const along = l >= w, run = (along ? l : w) + .7, half = (along ? w : l) / 2, rise = whole - h, lean = Math.atan2(rise, half), slope = half / Math.cos(lean) + .4, roof = new THREE.Group(), end = new THREE.Shape([[-half, 0], [half, 0], [0, rise]].map(([a, b]) => new THREE.Vector2(a, b)));
    for (const s of [1, -1]) { const m = cast(new RoundedBoxGeometry(run, slope, .09, 2, .02), dark, [0, s * slope / 2 * Math.cos(lean), rise - slope / 2 * Math.sin(lean) + .06]); m.rotation.x = -s * lean; roof.add(m); }
    roof.add(cast(new THREE.ExtrudeGeometry(end, { depth: run - .7, bevelEnabled: false }).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(-(run - .7) / 2, 0, 0), wall)); roof.position.set(x, y, low + h); if (!along) roof.rotation.z = Math.PI / 2; out.push(roof);
  }
  // boards, frames and panes are many small boxes of a few materials: one draw call for each
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), rest: THREE.Object3D[] = []; for (const o of out) { if (!(o instanceof THREE.Mesh)) { rest.push(o); continue; } o.updateMatrix(); const g = o.geometry.applyMatrix4(o.matrix) as THREE.BufferGeometry; by.set(o.material, [...by.get(o.material) ?? [], g]); }
  return [...[...by].map(([m, all]) => cast(mergeGeometries(all)!, m)), ...rest];
}
