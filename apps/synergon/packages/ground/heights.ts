// The ground's height anywhere, out of a pyramid of height tiles. Points are national metres (./frame.ts); the tiles lie in Web
// Mercator, each level twice as fine as the one before. Bilinear between the middles of the tiles' points, across tile edges.
// The same tiles give the same bits in every browser and on the server.
import { ask } from "./ask.ts"; import { HALF, patches } from "./frame.ts";
import { ACROSS, heightsOf } from "./webp.ts";

/** A tile's file, or nothing where the pyramid has none. Anything else that goes wrong is thrown, never taken for a hole. */
export type Tiles = (z: number, x: number, y: number) => Promise<Uint8Array | undefined>;
/** A piece of the national grid: west, south, east and north edge, metres. */
export type Area = readonly [west: number, south: number, east: number, north: number];
/** Metres above the sea at a point of the area it was made for, given in national metres. */
export type Height = (east: number, north: number) => number;

/** Tiles of a server that keeps them as `z/x/y.webp`. */
export const tilesAt = (base: string): Tiles => async (z, x, y) => {
  const { status, bytes } = await ask(`${base}/${z}/${x}/${y}.webp`); if (status === 404 || status === 204) return undefined;
  if (status !== 200) throw new Error(`${base}/${z}/${x}/${y}.webp: answer ${status}`); return bytes;
};

const MOST_AT_ONCE = 6, EDGE_STEPS = 16, SPARE = 2;

/** A pyramid's heights. `keep`: tiles remembered between areas, 1 MB each; the longest unused go first. */
export class Heights {
  private readonly held = new Map<string, Promise<Float32Array>>(); private readonly toMercator = patches();
  private readonly waiting: (() => void)[] = []; private busy = 0;
  constructor(private readonly tiles: Tiles, private readonly keep = 32) {}

  /** Fetches what level `z` has for an area, and reads it from then on. The reader holds its own tiles until it is let go. */
  async over([west, south, east, north]: Area, z: number): Promise<Height> {
    const k = ACROSS * 2 ** z / (2 * HALF), of = this.toMercator; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const reach = (e: number, n: number) => { const m = of(e, n), x = (m[0]! + HALF) * k, y = (HALF - m[1]!) * k; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (let i = 0; i <= EDGE_STEPS; i++) { const e = west + (east - west) * i / EDGE_STEPS, n = south + (north - south) * i / EDGE_STEPS; reach(e, south); reach(e, north); reach(west, n); reach(east, n); }
    const tile = (v: number) => Math.floor(v / ACROSS), X = tile(x0 - SPARE), Y = tile(y0 - SPARE), across = tile(x1 + SPARE) - X + 1, down = tile(y1 + SPARE) - Y + 1;
    const all = await Promise.all(Array.from({ length: across * down }, (_, i) => this.tile(z, X + i % across, Y + Math.floor(i / across))));
    const point = (px: number, py: number) => {
      const a = Math.floor(px / ACROSS), b = Math.floor(py / ACROSS); if (a < 0 || b < 0 || a >= across || b >= down) throw new Error("a height outside the area it was fetched for");
      return all[b * across + a]![(py - b * ACROSS) * ACROSS + px - a * ACROSS]!;
    };
    return (e, n) => {   // points are counted from the whole world's corner, so the same place has the same bits whatever the area
      const m = of(e, n), fx = (m[0]! + HALF) * k - .5, fy = (HALF - m[1]!) * k - .5, gx = Math.floor(fx), gy = Math.floor(fy), px = gx - X * ACROSS, py = gy - Y * ACROSS;
      return between(point(px, py), point(px + 1, py), point(px, py + 1), point(px + 1, py + 1), fx - gx, fy - gy);
    };
  }

  private tile(z: number, x: number, y: number): Promise<Float32Array> {
    const k = `${z}/${x}/${y}`; let p = this.held.get(k);
    if (p) this.held.delete(k); else { p = this.make(z, x, y); p.catch(() => { if (this.held.get(k) === p) this.held.delete(k); }); }   // what failed is asked for again
    this.held.set(k, p); if (this.held.size > this.keep) this.held.delete(this.held.keys().next().value!);
    return p;
  }
  /** A tile from its file; where the pyramid has none, from the next coarser level, so the ground never has a hole. */
  private async make(z: number, x: number, y: number): Promise<Float32Array> {
    const file = await this.fetched(z, x, y); if (file) return heightsOf(file);
    if (z === 0) throw new Error("the height pyramid has no top tile");
    // The quarter of the coarser tile that lies here, and the three tiles beside that quarter: a point near the edge reads across.
    const right = x % 2, low = y % 2, X = (x - right) / 2 - 1 + right, Y = (y - low) / 2 - 1 + low;
    const four = await Promise.all([[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => this.tile(z - 1, X + a!, Y + b!)));
    const read = (i: number, j: number) => { const a = i >= ACROSS ? 1 : 0, b = j >= ACROSS ? 1 : 0; return four[b * 2 + a]![(j - b * ACROSS) * ACROSS + i - a * ACROSS]!; };
    const h = new Float32Array(ACROSS * ACROSS), from = (second: number) => second ? ACROSS / 2 : ACROSS;   // where this quarter starts in the four
    for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) {
      const u = from(right) + (i + .5) / 2 - .5, v = from(low) + (j + .5) / 2 - .5, p = Math.floor(u), q = Math.floor(v);
      h[j * ACROSS + i] = between(read(p, q), read(p + 1, q), read(p, q + 1), read(p + 1, q + 1), u - p, v - q);
    }
    return h;
  }
  private async fetched(z: number, x: number, y: number) {
    if (this.busy >= MOST_AT_ONCE) await new Promise<void>((go) => this.waiting.push(go)); else this.busy++;
    try { return await this.tiles(z, x, y); } finally { const next = this.waiting.shift(); if (next) next(); else this.busy--; }
  }
}
const between = (a: number, b: number, c: number, d: number, s: number, t: number) => (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
