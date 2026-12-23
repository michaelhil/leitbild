// Crushed stone, as every place shows it that has some: the chips themselves, thrown from a fixed seed (nothing is fetched), the shader text that lays them on any
// ground, and stones on their way down. The loader's own page (viewer/src/drive-look.ts) and the quarry in the landscape (worlds/norway/stone.ts) both draw with it.
import * as THREE from "three"; import type { World } from "../../shared/simulation.ts";

/** The same numbers from nought to one for the same seed (mulberry32). */
export const chance = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// ---- gravel: some ten thousand flat-faced chips thrown on a tile that repeats. One height map gives colour, slope and the dark between the chips.
/** m that a tile covers, so that its chips have their size. */ export const METRES = 2.4; const PIXELS = 1024, CHIPS = 21000, SMALL = .006, LARGE = .05;
const CHIP_COLOURS = [[158, 149, 136], [141, 134, 124], [174, 165, 150], [119, 115, 110], [150, 137, 120], [132, 125, 117], [101, 98, 95], [165, 150, 138]];
export function gravel(): { colour: THREE.DataTexture; shape: THREE.DataTexture } {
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
/** Shader text: that gravel at a point. `at`, `up`: the point and the ground's up there, m, in a frame that does not move against the ground; `away`: m to the eye; `tile`: m that one
 *  tile covers, so how coarse it is; `loose`: 1 loose stone, 0 a floor that wheels have packed, where fines fill the gaps and only the tops stand out; `fresh`: just dug or pressed.
 *  `even`: a heap of one product, without the blotches of a floor. It needs tColour and tShape (gravel()). */
export const CHIPS_GLSL = `uniform sampler2D tColour, tShape;
  float chDice(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
  float chSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(chDice(i), chDice(i + vec2(1, 0)), f.x), mix(chDice(i + vec2(0, 1)), chDice(i + 1.), f.x), f.y); }
  float chNear(vec2 p) { return chSoft(p * 3.1 + 5.) * .6 + chSoft(p * 9.7) * .4; }
  vec3 chips(vec3 at, vec3 up, float away, float tile, float loose, float fresh, float even, out vec3 slope, out float open) {
    vec3 share = pow(abs(up), vec3(6.)), c = vec3(0.), n = vec3(0.); share /= share.x + share.y + share.z; open = 0.;
    float far = smoothstep(10., 60., away), mixed = .16 + .5 * far;
    for (int a = 0; a < 3; a++) { if (share[a] < .03) continue; vec2 uv = (a == 0 ? at.zy : a == 1 ? at.xz : at.xy) / tile, big = mat2(.8, -.6, .6, .8) * uv * .23 + 3.7;
      vec4 s = mix(texture2D(tShape, uv), texture2D(tShape, big), mixed); vec3 t = s.xyz * 2. - 1.; c += share[a] * mix(texture2D(tColour, uv).rgb, texture2D(tColour, big).rgb, mixed); open += share[a] * s.a * 1.16;
      n += share[a] * (a == 0 ? vec3(0., t.y, t.x) : a == 1 ? vec3(t.x, 0., t.y) : vec3(t.x, t.y, 0.)); }
    float wide = chSoft(at.xz * .09) * .55 + chSoft(at.xz * .31 + 9.) * .3 + chSoft(at.xz * 1.3) * .15, near = chNear(at.xz);
    float fill = mix(.22 + 1.05 * smoothstep(.25, .72, wide) + .2 * near, .10 + .30 * near * wide, loose) * (1. - .45 * fresh);
    float fines = smoothstep(open - .16, open + .16, fill); vec3 dust = mix(vec3(.270, .245, .208), vec3(.355, .330, .290), wide) * (.86 + .28 * near);
    c = mix(c, dust, fines * .86); c *= mix(mix(vec3(.86, .815, .75), vec3(1.17, 1.10, 1.0), wide), vec3(1.), .65 * even); c *= 1. - .34 * fresh * (.65 + .35 * near);
    slope = normalize(up + n * mix(1.15, .22, fines) * mix(1., .75, far)); open = mix(clamp(open, 0., 1.), 1., fines * .8); return c * mix(.74, 1., open);
  }`;

/** Stones on their way down, each as heavy as it looks, from a point of the line the load leaves down to where it lands. A load slides in jerks; what
 *  has left is therefore let go over a moment (`EVEN`, seconds) and reads as one stream. */
export class Falling {
  private static readonly MOST = 5000; private static readonly EACH = 1; private static readonly EVEN = .12;
  readonly mesh: THREE.InstancedMesh; private readonly at = new Float32Array(Falling.MOST * 9); private next = 0; private due = 0; private held = 0; private from?: World["falling"][number]; private readonly rnd = chance(3); private live = false;
  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) * .7, p.getZ(i) * .85); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: .95 }), Falling.MOST); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; const c = new THREE.Color();
    for (let i = 0; i < Falling.MOST; i++) { const k = .09 + .13 * this.rnd(); this.mesh.setColorAt(i, c.setRGB(k * 1.06, k * .98, k * .86)); }
  }
  follow(all: World["falling"], seconds: number) {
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
