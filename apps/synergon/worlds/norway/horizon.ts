// Draws the far land (./far.ts): under the pieces of the squares until they stand, and round them out to the horizon. Real depth like everything else.
import * as THREE from "three"; import type { Far } from "./far.ts"; import { SIDE } from "./squares.ts";
/** Pieces a side of the picture that says which of them stand; it goes on and on in both directions, and counts only near the eye. */
const N = 64, WIDE = N * SIDE, COUNTS = WIDE / 2 - 2 * SIDE;
/** The layer in which the far land lies alone with the sky and the light, for the first look (./world.ts `glimpse`). */ export const ALONE = 1;
/** How much a metre lies lower a metre away, half: the earth's round, less what the air bends the light. */
const BENDS = (1 - .13) / (2 * 6371000);
/** How much of what is far off the air takes a metre, beyond the world's own haze: without it the land's last ring would show as an edge. */
const AIR = 4.6e-5;
/** Whether a piece stands at a place, in a shader. */
const STANDS = (at: string) => `texelFetch(stands, ivec2(mod(floor((${at}.xz + base) / ${SIDE.toFixed(1)}), ${N}.)), 0).r > .5`;
/** m: so far it goes on under the edge of a piece that stands, which may lie higher: no gap shows between them. */ const UNDER = 16;
export class Horizon {
  private readonly stands = new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat); private readonly base = { value: new THREE.Vector2() }; /** 1: it lies whole, under what stands as well. */ readonly whole = { value: 0 }; private mesh?: THREE.Mesh; private around = 1; /** Its middle on the national grid. */ at?: [number, number];
  /** `into`: from the national grid into the scene, as the country has it now. */
  constructor(private readonly scene: THREE.Scene, private readonly into: (e: number, n: number) => [number, number], readonly look = Horizon.material()) {
    Object.assign(this.stands, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, needsUpdate: true }); look.userData.own = { stands: { value: this.stands }, base: this.base, whole: this.whole }; this.lay();   // pieces stand before the land comes, and their marks need their place at once
  }
  private static material() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, m.userData.own); const put = (at: "vertexShader" | "fragmentShader", from: string, to: string) => { if (!s[at].includes(from)) throw new Error("the far land's look: three.js has changed"); s[at] = s[at].replace(from, to); };
      put("vertexShader", "#include <common>", "#include <common>\nvarying vec3 vFar;"); put("vertexShader", "#include <begin_vertex>", `#include <begin_vertex>\n{ vFar = (modelMatrix * vec4(transformed, 1.)).xyz; vec2 off = vFar.xz - cameraPosition.xz; transformed.y -= dot(off, off) * ${BENDS.toExponential(4)}; }`);
      put("fragmentShader", "#include <common>", "#include <common>\nvarying vec3 vFar; uniform sampler2D stands; uniform vec2 base; uniform float whole;"); put("fragmentShader", "#include <color_fragment>", `if (whole < .5 && max(abs(vFar.x - cameraPosition.x), abs(vFar.z - cameraPosition.z)) < ${COUNTS.toFixed(1)} && ${[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => STANDS(`(vFar + vec3(${x! * UNDER}., 0., ${z! * UNDER}.))`)).join(" && ")}) discard;\ndiffuseColor = vec4(diffuse * vColor.rgb * vColor.rgb, 1.);`);
      put("fragmentShader", "#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(1., .3, smoothstep(.7, 1., vColor.a));");   // water as the squares have it (./world.ts `waves`)
      put("fragmentShader", "#include <fog_fragment>", `#include <fog_fragment>\ngl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, exp(-vFogDepth * ${AIR.toExponential(3)}));`); };
    return m;
  }
  /** A piece of a square stands now, or is gone: its middle in the scene. */
  piece(x: number, z: number, stands: boolean) { const at = (v: number) => (Math.floor(v / SIDE) % N + N) % N; (this.stands.image.data as Uint8Array)[at(z + this.base.value.y) * N + at(x + this.base.value.x)] = stands ? 255 : 0; this.stands.needsUpdate = true; }
  take({ at, round, pos, nor, col, idx }: Far) {
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)).setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nor, 4), 3, 0, true)).setAttribute("color", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(col, 4), 4, 0, true)).setIndex(new THREE.BufferAttribute(idx, 1));
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); } const m = this.mesh = new THREE.Mesh(g, this.look); m.frustumCulled = false; m.renderOrder = 8; m.userData.kind = "far"; this.at = at; this.around = round; m.layers.enable(ALONE); this.lay(); this.scene.add(m);   // after everything near it, which hides most of it, and before the sky
  }
  /** Whether it lies round a place whose distance from its middle is less than `most` metres. */
  round(e: number, n: number, most: number) { return !!this.at && Math.hypot(e - this.at[0], n - this.at[1]) < most; }
  /** Metres above the sea at a place on it, as its nearest point has them. */
  up(e: number, n: number) { const R = this.around, p = this.mesh!.geometry.getAttribute("position").array, x = e - this.at![0], z = this.at![1] - n, r = Math.hypot(x, z), k = (Math.round(Math.atan2(x, -z) / 2 / Math.PI * R) + R) % R; let a = 0; while ((a + 2) * R * 3 < p.length && -p[(a + 1) * R * 3 + 2]! < r) a++; return p[(a * R + k) * 3 + 1]!; }
  /** Where the far land's surface lies at a place, m above the sea at its middle, before the earth's round takes it down; nothing where it does not lie. Its cells are the triangles of ./far.ts. */
  private at3(e: number, n: number): number | undefined {
    const R = this.around, p = this.mesh!.geometry.getAttribute("position").array, x = e - this.at![0], z = this.at![1] - n, r = Math.hypot(x, z), turn = (Math.atan2(x, -z) / 2 / Math.PI * R + R) % R, k = Math.floor(turn) % R, l = (k + 1) % R; let a = 0; while ((a + 1) * R * 3 < p.length && -p[a * R * 3 + 2]! < r) a++; if (!a || -p[a * R * 3 + 2]! < r) return undefined;
    const on = (i: number, j: number, m: number) => { const [ax, ay, az, bx, by, bz, cx, cy, cz] = [i, j, m].flatMap((q) => [p[q * 3]!, p[q * 3 + 1]!, p[q * 3 + 2]!]) as [number, number, number, number, number, number, number, number, number], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; return { y: u * ay + v * by + (1 - u - v) * cy, least: Math.min(u, v, 1 - u - v) }; };
    const i = (a - 1) * R, o = a * R, one = on(i + k, o + l, o + k), two = on(i + k, i + l, o + l); return (one.least > two.least ? one : two).y;
  }
  /** How high the foot of something that stands on the far land is, seen from an eye in the scene: a little under the lowest place under it, `half` m about its middle, so that no edge of it hangs in the air; less how far the earth's round takes the land down there. */
  under(e: number, n: number, half: number, eye: { x: number; z: number }): number | undefined {
    if (!this.mesh) return undefined; let low = Infinity; for (let k = 0; k < 9; k++) { const w = k * Math.PI / 4, h = this.at3(e + (k < 8 ? Math.cos(w) * half : 0), n + (k < 8 ? Math.sin(w) * half : 0)); if (h === undefined) return undefined; low = Math.min(low, h); }
    const [x, z] = this.into(e, n); return low - .3 - ((x - eye.x) ** 2 + (z - eye.z) ** 2) * BENDS;
  }
  /** The water of the squares is drawn only where the ground under it stands: till then the far land's own lies there. */
  only(wet: THREE.Material) { const was = wet.onBeforeCompile.bind(wet); wet.onBeforeCompile = (s, r) => { was(s, r); Object.assign(s.uniforms, this.look.userData.own); s.fragmentShader = s.fragmentShader.replace("varying vec3 vW;", "varying vec3 vW; uniform sampler2D stands; uniform vec2 base;").replace("{ float wind", `if (!(${STANDS("vW")})) discard;\n{ float wind`); }; }
  /** Something with its look, for the graphics card to make its program from. */
  sample() { const g = new THREE.BufferGeometry(); for (const [k, n] of [["position", 3], ["normal", 3], ["color", 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), n)); return new THREE.Mesh(g, this.look); }
  /** Where the country lies in the scene now. */
  lay() { const [x, z] = this.into(0, 0), wrap = (v: number) => (v % WIDE + WIDE) % WIDE; this.base.value.set(wrap(-x), wrap(-z)); if (this.mesh) { const [X, Z] = this.into(...this.at!); this.mesh.position.set(X, 0, Z); } }
}
