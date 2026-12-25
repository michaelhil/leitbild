// The crushed stone of a place that is worked in (packages/place): the floor it lies as, laid over the country's own ground inside the place's outline, and what lies
// loose on a field of squares, drawn only where some lies, so that beside it the floor is seen, or the steel of a body. The chips are the loader's (packages/place/chips.ts).
import * as THREE from "three"; import { CHIPS_GLSL, gravel } from "../../packages/place/chips.ts"; import { within, type Ground, type Ring } from "../../packages/place/ground.ts"; import type { Lying } from "../../packages/place/link.ts";

/** How coarse each kind is, m a tile of chips covers, and what colours it. */ const FLOOR = [2.4, "vec3(1.06, 1.09, 1.2)"], HEAP = [3.2, "vec3(.92, .95, 1.04)"], ROAD = "vec3(.8, .8, .84)";
const f = (v: number) => v.toFixed(2);
export class Crushed {
  private readonly look = gravel(); /** Where the place lies in the scene: x, z, and its turn as cosine and sine. */ private readonly at = { value: new THREE.Vector4(0, 0, 1, 0) }; private readonly mask: THREE.DataTexture; private readonly box: THREE.Vector4; private readonly road: THREE.Vector2[];
  /** m either side of the outline that its map tells; m a point of it. */ private static readonly TELLS = 16; private static readonly CELL = 2;
  constructor(private readonly file: Pick<Ground, "road"> & { outline: Ring }) {
    const { outline: o } = file, C = Crushed.CELL, T = Crushed.TELLS, xs = o.map((p) => p[0]), ys = o.map((p) => p[1]), x0 = Math.min(...xs) - T, y0 = Math.min(...ys) - T, n = Math.ceil((Math.max(...xs) + T - x0) / C), m = Math.ceil((Math.max(...ys) + T - y0) / C), far = new Uint8Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) far[j * n + i] = Math.max(0, Math.min(255, 127.5 + within(o, x0 + (i + .5) * C, y0 + (j + .5) * C) / T * 127.5));
    this.mask = Object.assign(new THREE.DataTexture(far, n, m, THREE.RedFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true }); this.box = new THREE.Vector4(x0, y0, n * C, m * C); this.road = file.road.line.map(([x, y]) => new THREE.Vector2(x, y));
  }
  put(x: number, z: number, turn: number) { this.at.value.set(x, z, Math.cos(turn), Math.sin(turn)); }
  /** The country's ground (./look.ts earth) with the place's floor over it: packed stone, worn along the road; bare rock where it is steep. */
  floor = (m: THREE.MeshStandardMaterial) => {
    const make = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + "crushed";
    m.onBeforeCompile = (s, r) => { make.call(m, s, r); Object.assign(s.uniforms, { tColour: { value: this.look.colour }, tShape: { value: this.look.shape }, tEdge: { value: this.mask }, uPlace: this.at, uBox: { value: this.box }, uRoad: { value: this.road } });
      s.fragmentShader = s.fragmentShader.replace("void main() {", `${CHIPS_GLSL}\nuniform sampler2D tEdge; uniform vec4 uPlace, uBox; uniform vec2 uRoad[${this.road.length}];\nvoid main() {`).replace("#include <alphatest_fragment>", `{ vec2 to = vWorld.xz - uPlace.xy, p = vec2(to.x * uPlace.z - to.y * uPlace.w, to.x * uPlace.w + to.y * uPlace.z), at = (vec2(p.x, -p.y) - uBox.xy) / uBox.zw;
        float edge = at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1. ? -9. : (texture2D(tEdge, at).r * 2. - 1.) * ${f(Crushed.TELLS)}, on = smoothstep(-1.5, 1.5, edge + (chSoft(p * .5) - .5) * 4.) * (1. - smoothstep(.75, 1.15, steep));
        if (on > 0.) { float mid = 1e3; for (int i = 1; i < ${this.road.length}; i++) { vec2 a = uRoad[i - 1], b = uRoad[i] - a, q = vec2(p.x, -p.y) - a; mid = min(mid, length(q - b * clamp(dot(q, b) / dot(b, b), 0., 1.))); }
          float e = ${f(this.file.road.half)} - mid + (chSoft(p * .17) - .5) * 1.3 + (chSoft(p * .9) - .5) * .5, track = max(smoothstep(.7, .15, abs(e - 1.4)), smoothstep(.7, .15, abs(e - 3.3))) * (.55 + .45 * chSoft(p * .11 + 7.)), driven = smoothstep(0., 1.3, e), thrown = smoothstep(-.8, 0., e) * (1. - driven);
          vec3 up = vec3(lean.x * uPlace.z - lean.z * uPlace.w, lean.y, lean.x * uPlace.w + lean.z * uPlace.z), slope; float seen; vec3 laid = chips(vec3(p.x, vWorld.y, p.y), up, far, ${f(FLOOR[0] as number)}, .7 * thrown, 0., 0., slope, seen) * mix(${FLOOR[1]}, ${ROAD} * mix(1.15, .82, track), driven);
          // up close the packed fines have a grain of their own: the same stones, small
          float by = smoothstep(16., 4., far); if (by > 0.) { vec4 k = texture2D(tShape, mat2(.8, -.6, .6, .8) * p / ${f(FLOOR[0] as number * .29)}); laid *= mix(1., .7 + .5 * k.a, by); slope = normalize(slope + vec3(k.x * 2. - 1., 0., k.y * 2. - 1.) * .55 * by); }
          diffuseColor.rgb = mix(diffuseColor.rgb, laid, on); lean = normalize(mix(lean, vec3(slope.x * uPlace.z + slope.z * uPlace.w, slope.y, -slope.x * uPlace.w + slope.z * uPlace.z), on)); t.gb = mix(t.gb, vec2(.5), on); shade *= mix(1., seen, on); } }
        #include <alphatest_fragment>`); };
    return m;
  };
  /** What lies loose, in its own frame. */
  loose(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: .95 }); m.customProgramCacheKey = () => "crushed-loose";
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { tColour: { value: this.look.colour }, tShape: { value: this.look.shape } }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vUp;").replace("#include <project_vertex>", "#include <project_vertex>\nvAt = transformed; vUp = objectNormal;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform mat3 normalMatrix; varying vec3 vAt, vUp;\n${CHIPS_GLSL}`).replace("#include <map_fragment>", `vec3 slope; float seen; diffuseColor.rgb = chips(vAt, normalize(vUp), length(vViewPosition), ${f(HEAP[0] as number)}, 1., 0., 1., slope, seen) * ${HEAP[1]};`)
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(normalMatrix * slope); vec3 nonPerturbedNormal = normal;").replace("#include <normal_fragment_maps>", "").replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= seen; reflectedLight.indirectSpecular *= seen;"); };
    return m;
  }
}

/** Squares along a tile; under so much no stone is drawn, m. */ const TILE = 32, THIN = .015;
export class Stone {
  /** Its own frame: x and z as the field's x and -y, heights upwards. */ readonly root = new THREE.Group(); private readonly tiles = new Map<number, THREE.Mesh>(); private readonly across: number;
  /** `edge`: the outermost points lie on the field's edge, where steel holds the stone. */
  constructor(private readonly of: Lying, private readonly edge: boolean, private readonly stuff: THREE.Material) { const { long, wide } = of.head; this.across = Math.ceil(long / TILE); for (let k = 0; k < this.across * Math.ceil(wide / TILE); k++) this.make(k); of.fresh.clear(); }
  /** Whether anything had changed. */
  show(): boolean {
    const { head: { long, wide }, fresh } = this.of; if (!fresh.size) return false; const anew = new Set<number>(), rows = Math.ceil(wide / TILE);
    // a square on a tile's edge is the next one's too, and shapes the light of the one beyond
    for (const i of fresh) { const x = i % long, y = (i - x) / long; for (const a of [x - 2, x + 1]) for (const b of [y - 2, y + 1]) { const p = Math.floor(a / TILE), q = Math.floor(b / TILE); if (p >= 0 && q >= 0 && p < this.across && q < rows) anew.add(q * this.across + p); } } fresh.clear(); for (const k of anew) this.make(k); return true;
  }
  private make(k: number) {
    const { head: { long, wide, cell, step }, heights, floor } = this.of, X = k % this.across * TILE, Y = Math.floor(k / this.across) * TILE, n = Math.min(TILE + 1, long - X), m = Math.min(TILE + 1, wide - Y), lies = (x: number, y: number) => { const i = y * long + x; return (heights[i]! - floor[i]!) * step > THIN; }, high = (x: number, y: number) => heights[Math.max(0, Math.min(wide - 1, y)) * long + Math.max(0, Math.min(long - 1, x))]! * step;
    const faces: number[] = []; for (let y = 0; y < m - 1; y++) for (let x = 0; x < n - 1; x++) if (lies(X + x, Y + y) || lies(X + x + 1, Y + y) || lies(X + x, Y + y + 1) || lies(X + x + 1, Y + y + 1)) { const a = y * n + x, b = a + 1, c = a + n, d = c + 1; faces.push(a, b, d, a, d, c); }
    const had = this.tiles.get(k); if (!faces.length) { if (had) { had.removeFromParent(); had.geometry.dispose(); this.tiles.delete(k); } return; }
    const at = new Float32Array(n * m * 3), up = new Float32Array(n * m * 3), place = (v: number, of: number) => this.edge && v === 0 ? 0 : this.edge && v === of - 1 ? of * cell : (v + .5) * cell;
    for (let y = 0, i = 0; y < m; y++) for (let x = 0; x < n; x++, i += 3) { const p = X + x, q = Y + y, a = high(p - 1, q) - high(p + 1, q), b = high(p, q + 1) - high(p, q - 1), l = Math.hypot(a, b, 2 * cell); at.set([place(p, long), high(p, q), -place(q, wide)], i); up.set([a / l, 2 * cell / l, b / l], i); }
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3)).setAttribute("normal", new THREE.BufferAttribute(up, 3)).setIndex(faces); if (had) { had.geometry.dispose(); had.geometry = g; return; }
    const mesh = new THREE.Mesh(g, this.stuff); mesh.castShadow = mesh.receiveShadow = true; this.tiles.set(k, mesh); this.root.add(mesh);
  }
  gone() { this.root.removeFromParent(); for (const { geometry } of this.tiles.values()) geometry.dispose(); }
}
