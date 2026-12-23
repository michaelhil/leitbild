// Loose stone as it lies on a field of squares (packages/place): drawn only where some lies, so that beside it the country's own ground is seen, or the steel of a
// body. In tiles: one is worked out anew when a square of it has changed.
import * as THREE from "three"; import type { Lying } from "../../packages/place/link.ts";

/** Squares along a tile; under so much no stone is drawn, m. */ const TILE = 32, THIN = .015;
/** Crushed rock: its colour, and how far a square's own shade goes from it. */ const COLOUR = 0x8a857c, SHADE = [.78, .34] as const;
const grain = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export class Stone {
  /** Its own frame: x and z as the field's x and -y, heights upwards. */ readonly root = new THREE.Group(); private readonly tiles = new Map<number, THREE.Mesh>(); private readonly across: number;
  private readonly stuff = new THREE.MeshStandardMaterial({ color: COLOUR, vertexColors: true, roughness: 1 });
  /** `edge`: the outermost points lie on the field's edge, where steel holds the stone. */
  constructor(private readonly of: Lying, private readonly edge: boolean) { const { long, wide } = of.head; this.across = Math.ceil(long / TILE); for (let k = 0; k < this.across * Math.ceil(wide / TILE); k++) this.make(k); of.fresh.length = 0; }
  /** Whether anything had changed. */
  show(): boolean {
    const { head: { long, wide }, fresh } = this.of; if (!fresh.length) return false; const anew = new Set<number>(), rows = Math.ceil(wide / TILE);
    // a square on a tile's edge is the next one's too, and shapes the light of the one beyond
    for (const i of fresh) { const x = i % long, y = (i - x) / long; for (const a of [x - 2, x + 1]) for (const b of [y - 2, y + 1]) { const p = Math.floor(a / TILE), q = Math.floor(b / TILE); if (p >= 0 && q >= 0 && p < this.across && q < rows) anew.add(q * this.across + p); } } fresh.length = 0; for (const k of anew) this.make(k); return true;
  }
  private make(k: number) {
    const { head: { long, wide, cell, step }, heights, floor } = this.of, X = k % this.across * TILE, Y = Math.floor(k / this.across) * TILE, n = Math.min(TILE + 1, long - X), m = Math.min(TILE + 1, wide - Y), lies = (x: number, y: number) => { const i = y * long + x; return (heights[i]! - floor[i]!) * step > THIN; }, high = (x: number, y: number) => heights[Math.max(0, Math.min(wide - 1, y)) * long + Math.max(0, Math.min(long - 1, x))]! * step;
    const faces: number[] = []; for (let y = 0; y < m - 1; y++) for (let x = 0; x < n - 1; x++) if (lies(X + x, Y + y) || lies(X + x + 1, Y + y) || lies(X + x, Y + y + 1) || lies(X + x + 1, Y + y + 1)) { const a = y * n + x, b = a + 1, c = a + n, d = c + 1; faces.push(a, b, d, a, d, c); }
    const had = this.tiles.get(k); if (!faces.length) { if (had) { had.removeFromParent(); had.geometry.dispose(); this.tiles.delete(k); } return; }
    const at = new Float32Array(n * m * 3), up = new Float32Array(n * m * 3), tint = new Float32Array(n * m * 3), place = (v: number, of: number) => this.edge && v === 0 ? 0 : this.edge && v === of - 1 ? of * cell : (v + .5) * cell;
    for (let y = 0, i = 0; y < m; y++) for (let x = 0; x < n; x++, i += 3) { const p = X + x, q = Y + y, a = high(p - 1, q) - high(p + 1, q), b = high(p, q + 1) - high(p, q - 1), l = Math.hypot(a, b, 2 * cell), c = SHADE[0] + SHADE[1] * (grain(p, q) * .6 + grain(p >> 2, q >> 2) * .4); at.set([place(p, long), high(p, q), -place(q, wide)], i); up.set([a / l, 2 * cell / l, b / l], i); tint.set([c, c * .985, c * .95], i); }
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3)).setAttribute("normal", new THREE.BufferAttribute(up, 3)).setAttribute("color", new THREE.BufferAttribute(tint, 3)).setIndex(faces); if (had) { had.geometry.dispose(); had.geometry = g; return; }
    const mesh = new THREE.Mesh(g, this.stuff); mesh.castShadow = mesh.receiveShadow = true; this.tiles.set(k, mesh); this.root.add(mesh);
  }
  gone() { this.root.removeFromParent(); for (const { geometry } of this.tiles.values()) geometry.dispose(); this.stuff.dispose(); }
}
