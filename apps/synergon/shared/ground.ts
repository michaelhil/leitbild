// Loose ground that can be dug, pushed, carried and tipped: how high it lies on squares of equal size. Heights are whole numbers, so what leaves
// one square arrives in another exactly, and the same digging gives the same ground on every computer. It knows no machine and no page.
import type { Field, Place } from "./simulation.ts";

/** Squares along one tile: only tiles where something moves are worked on. At most this many tiles in one pass: the rest wait for the next. */
const TILE = 16, MOST = 100, RAD = Math.PI / 180;
/** Height of one unit, m; the passes of one slide. They go with a square of 0.1 m and 60 slides a second: a face of 3 m then falls in 1.7 s, as in a laboratory. */
const UNIT = 1e-5, PASSES = 2;
/** Passes a square stays loose after it was last moved, and units too few to bother about. */
const LOOSE = 12, LITTLE = 20;

/** A point of the yard in the metres of a field or a thing that stands at a place, from its corner. */
export const inside = (at: Place, x: number, y: number): [number, number] => { const c = Math.cos(at.yaw), s = Math.sin(at.yaw), a = x - at.x, b = y - at.y; return [a * c + b * s, b * c - a * s]; };

/** All that decides how a field goes on: taken out, copied and put back, it goes on exactly the same. */
export interface GroundState { heights: Int32Array; moving: Uint8Array; awake: Uint8Array; next: Uint8Array; turn: boolean; from: number; changed: number }
export class Ground implements Field {
  readonly step = UNIT; readonly state: GroundState; get heights() { return this.state.heights; } get changed() { return this.state.changed; }
  /** Cubic metres in one unit on one square. */
  readonly volume: number;
  /** How high the hard floor lies under each square, in units: below it nothing can be taken. */ readonly floor: Int32Array;
  private readonly tiles: number; private readonly rests: readonly [number, number]; private readonly holds: readonly [number, number];
  /** `repose`: the slope at which it comes to rest, degrees; what rests already holds `more` before it lets go. `floor`: metres at a point, from the field's corner; 0 where none is given. */
  constructor(readonly long: number, readonly wide: number, readonly cell: number, repose: number, more: number, state?: GroundState, floor?: (x: number, y: number) => number) {
    this.volume = cell * cell * UNIT; this.tiles = Math.ceil(long / TILE); const all = long * wide, tiles = this.tiles * Math.ceil(wide / TILE);
    this.floor = new Int32Array(all); if (floor) for (let i = 0; i < all; i++) this.floor[i] = Math.round(floor((i % long + .5) * cell, (Math.floor(i / long) + .5) * cell) / UNIT);
    this.state = state ?? { heights: this.floor.slice(), moving: new Uint8Array(all), awake: new Uint8Array(tiles), next: new Uint8Array(tiles), turn: false, from: 0, changed: 0 };
    const step = (deg: number, way: number) => Math.round(Math.tan(deg * RAD) * cell * way / UNIT); this.rests = [step(repose, 1), step(repose, Math.SQRT2)]; this.holds = [step(repose + more, 1), step(repose + more, Math.SQRT2)];
  }
  /** Lays it out before anything moves. `high`: metres on the floor at a point, from the field's corner. */
  lay(high: (x: number, y: number) => number) { for (let i = 0; i < this.heights.length; i++) this.heights[i] = this.floor[i]! + Math.round(Math.max(0, high((i % this.long + .5) * this.cell, (Math.floor(i / this.long) + .5) * this.cell)) / UNIT); this.state.changed++; return this; }
  /** The square at a point, or -1 beside the field; how high it lies on the floor there, m (0 beside it); all there is, in units. */
  at(x: number, y: number) { const a = Math.floor(x / this.cell), b = Math.floor(y / this.cell); return a < 0 || b < 0 || a >= this.long || b >= this.wide ? -1 : b * this.long + a; }
  high(x: number, y: number) { const i = this.at(x, y); return i < 0 ? 0 : (this.heights[i]! - this.floor[i]!) * UNIT; }
  total() { let s = 0; for (let i = 0; i < this.heights.length; i++) s += this.heights[i]! - this.floor[i]!; return s; }
  private wake(i: number) {
    const x = i % this.long, y = Math.floor(i / this.long), w = this.tiles, next = this.state.next, last = next.length / w - 1;
    for (let b = Math.max(0, (y - 1) >> 4); b <= Math.min(last, (y + 1) >> 4); b++) for (let a = Math.max(0, (x - 1) >> 4); a <= Math.min(w - 1, (x + 1) >> 4); a++) next[b * w + a] = 1;
  }
  add(i: number, units: number) { if (units <= 0) return; this.heights[i]! += units; this.touched(i); }
  private touched(i: number) { this.state.moving[i] = LOOSE; this.state.changed++; this.wake(i); }
  /** Takes a square down to a height in metres, or to the floor, at most so many units; what was taken. */
  take(i: number, to: number, most = Infinity) { const v = Math.min(this.heights[i]! - Math.max(this.floor[i]!, Math.round(to / UNIT)), most); if (v <= 0) return 0; this.heights[i]! -= v; this.touched(i); return v; }
  /** The squares whose middles lie between two lines across, both `width` wide: their middles are `a` and `b`. Told of each: how far it is from `a` (0) to
   *  `b` (1), and how far to the left of the middle, m. */
  strip(a: readonly [number, number], b: readonly [number, number], width: number, visit: (i: number, along: number, across: number) => void) {
    const c = this.cell, dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy) || 1e-9, ux = dx / long, uy = dy / long, ex = Math.abs(uy) * width / 2, ey = Math.abs(ux) * width / 2, floor = (v: number, most: number) => Math.max(0, Math.min(most, Math.floor(v / c)));
    for (let y = floor(Math.min(a[1], b[1]) - ey, this.wide - 1); y <= floor(Math.max(a[1], b[1]) + ey, this.wide - 1); y++) for (let x = floor(Math.min(a[0], b[0]) - ex, this.long - 1); x <= floor(Math.max(a[0], b[0]) + ex, this.long - 1); x++) {
      const px = (x + .5) * c - a[0], py = (y + .5) * c - a[1], along = px * ux + py * uy, across = py * ux - px * uy; if (along >= 0 && along <= long && Math.abs(across) <= width / 2) visit(y * this.long + x, along / long, across);
    }
  }
  /** Pours so many units evenly over a strip; what finds no square there is given back. */
  pour(a: readonly [number, number], b: readonly [number, number], width: number, units: number) {
    const on: number[] = []; this.strip(a, b, width, (i) => on.push(i)); if (!on.length) return units;
    const each = Math.floor(units / on.length); let left = units - each * on.length; for (const i of on) this.add(i, each + (left-- > 0 ? 1 : 0)); return 0;
  }
  /** On by a sixtieth of a second. */
  slide() { for (let k = 0; k < PASSES; k++) this.pass(); }
  get still() { return !this.state.next.some((x) => x); }
  /** A slope that is too steep gives half of what is too much to its lower side. Each pass goes the other way round, so that no side is favoured. */
  private pass() {
    const { long: w, wide: d, state: s } = this, { heights: h, moving } = s, tiles = s.next.length, first = s.from, now = s.next, next = s.next = s.awake, turn = s.turn = !s.turn; let left = MOST, any = false;
    s.awake = now; next.fill(0); s.from = 0;
    for (let k = 0; k < tiles; k++) {
      const q = ((turn ? k : tiles - 1 - k) + first) % tiles; if (!now[q]) continue; if (left-- <= 0) { if (!s.from) s.from = turn ? q : (q + 1) % tiles; next[q] = 1; continue; }
      const ty = Math.floor(q / this.tiles), x0 = (q - ty * this.tiles) * TILE, y0 = ty * TILE, x1 = Math.min(w, x0 + TILE), y1 = Math.min(d, y0 + TILE); let loose = false;
      for (let b = y0; b < y1; b++) { const y = turn ? b : y0 + y1 - 1 - b; for (let a = x0; a < x1; a++) {
        const x = turn ? a : x0 + x1 - 1 - a, i = y * w + x; let busy = false;
        for (let n = 0; n < 4; n++) {   // the next one along x, along y, and the two across: so every pair is seen once
          if ((n === 0 || n === 2) && x + 1 >= w || n > 0 && y + 1 >= d || n === 3 && x === 0) continue;
          const j = n === 0 ? i + 1 : n === 1 ? i + w : n === 2 ? i + w + 1 : i + w - 1, slant = n > 1 ? 1 : 0, e = h[i]! - h[j]!, up = e > 0 ? i : j, down = e > 0 ? j : i, steep = Math.abs(e);
          if (steep <= (moving[up] ? this.rests : this.holds)[slant]!) continue; const m = Math.min(h[up]! - this.floor[up]!, (steep - this.rests[slant]!) >> 1); if (m <= LITTLE) continue;
          h[up]! -= m; h[down]! += m; moving[up] = moving[down] = LOOSE; busy = true; this.wake(j);
        }
        if (busy) { loose = any = true; this.wake(i); } else if (moving[i]) { moving[i]!--; loose = true; }
      } }
      if (loose) next[q] = 1;
    }
    if (any) s.changed++;
  }
}

/** The load of a box that tips, seen from the side and as wide as the box: its outline from the lip round to the top of its back, in metres. */
export class Heap {
  private readonly most: number[] = []; private shown = "";
  /** The load as a field in the box, for the picture: where its corner is in the box's own metres. */
  private readonly field: { at: Place; field: Field & { changed: number } };
  constructor(private readonly outline: readonly (readonly [number, number])[], readonly width: number, private readonly repose: number) {
    const x = outline.map((q) => q[0]), cell = .1, from = Math.min(...x), long = Math.ceil((Math.max(...x) - from) / cell), wide = Math.round(width / cell);
    this.field = { at: { x: from, y: -wide * cell / 2, z: Math.min(...outline.map((q) => q[1])) - .02, yaw: 0, pitch: 0, roll: 0 }, field: { long, wide, cell, step: UNIT, heights: new Int32Array(long * wide), changed: 0 } };
    for (let deg = -90; deg <= 90; deg++) this.most.push(Math.max(this.most.at(-1) ?? 0, this.area(this.cut(deg * RAD, 0)) * width));   // over its back nothing is lost: a guard stands there
  }
  /** The load lying as steep as it can at a tilt (rolled back is more), `less` metres lower than that: the part of the section it fills. */
  private cut(tilt: number, less: number): [number, number][] {
    const c = Math.cos(tilt), s = Math.sin(tilt), slope = Math.tan(this.repose * RAD), all = this.outline.map(([x, z]): [number, number] => [x * c - z * s, x * s + z * c]), lip = all[0]!, back = all.at(-1)!;
    if (lip[0] <= back[0]) return []; let p: [number, number][] = [...all, [back[0], back[1] + 9], [lip[0], lip[1] + 9]];
    for (const over of [([x, z]: [number, number]) => z - lip[1] + less - (lip[0] - x) * slope, ([x, z]: [number, number]) => z - back[1] + less - (x - back[0]) * slope]) {
      const kept: [number, number][] = []; for (const [i, a] of p.entries()) { const b = p[(i + 1) % p.length]!, f = over(a), g = over(b); if (f <= 0) kept.push(a); if (f < 0 && g > 0 || f > 0 && g < 0) kept.push([a[0] + (b[0] - a[0]) * f / (f - g), a[1] + (b[1] - a[1]) * f / (f - g)]); } p = kept;
    }
    return p;
  }
  private area(p: readonly [number, number][]) { let a = 0; for (const [i, q] of p.entries()) { const r = p[(i + 1) % p.length]!; a += q[0] * r[1] - r[0] * q[1]; } return Math.abs(a) / 2; }
  /** Cubic metres it holds at most at this tilt, radians. */
  holds(tilt: number) { const d = Math.max(0, Math.min(179.999, tilt / RAD + 90)), i = Math.floor(d); return this.most[i]! + (this.most[i + 1]! - this.most[i]!) * (d - i); }
  /** How so many cubic metres lie in it at a tilt, as a field. */
  lie(tilt: number, volume: number) {
    const key = `${Math.round(tilt * 200)} ${Math.round(volume * 200)}`, { at, field: f } = this.field; if (key === this.shown) return this.field; this.shown = key; f.changed++;
    let lo = 0, hi = 4; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (this.area(this.cut(tilt, m)) * this.width > volume) lo = m; else hi = m; }
    const c = Math.cos(tilt), s = Math.sin(tilt), g = Math.tan(this.repose * RAD), turned = ([x, z]: readonly [number, number]) => [x * c - z * s, x * s + z * c] as const, lip = this.outline[0]!, back = this.outline.at(-1)!, [lx, lz] = turned(lip), [bx, bz] = turned(back);
    /** A back that leans forward stands over what lies there. */ const last = this.outline.reduce((a, q, i) => q[0] <= this.outline[a]![0] ? i : a, 0), roof = (X: number) => { for (let i = last; i < this.outline.length - 1; i++) { const [x0, z0] = this.outline[i]!, [x1, z1] = this.outline[i + 1]!; if (X >= x0 && X < x1) return z0 + (z1 - z0) * (X - x0) / (x1 - x0); } return 9; };
    for (let x = 0; x < f.long; x++) { const X = at.x + (x + .5) * f.cell, side = lip[1] + (back[1] - lip[1]) * (lip[0] - X) / (lip[0] - back[0]), top = volume < .01 ? at.z : Math.min((lz - hi + (lx - X * c) * g - X * s) / Math.max(.05, c - s * g), (bz - hi + (X * c - bx) * g - X * s) / Math.max(.05, c + s * g), roof(X));
      for (let y = 0; y < f.wide; y++) f.heights[y * f.long + x] = Math.round(Math.max(0, Math.min(top, side + (Math.min(y, f.wide - 1 - y) + .5) * f.cell * g) - at.z) / UNIT); }
    return this.field;
  }
}
