// The squares around a visitor. Every square that comes within reach of where they are, or of where they will be in a few seconds, is asked
// for, those in the picture first, the nearest first; a square that both have left behind is let go. Each builder makes one square at a time,
// and only when none of its pieces nearer than that square is still missing or too coarse: what stands by the visitor never waits for what lies far off.
// Only the square they stand in waits for nothing. Before the
// first picture only some of them do (settings.firstBuilders); where there are four or more, the computer has cores to spare (./world.ts `roomFor`) and
// all do. The scene's middle is the middle of one square: numbers stay small,
// and when somebody has gone far it is laid under them anew.
import * as THREE from "three"; import type { Ask, Opened, Told } from "./builder.ts"; import { heightOn } from "./data.ts"; import { RELIEF, SIDE } from "./facts.ts"; import { DECK_END, deckAt } from "./street.ts"; import { REGION as R } from "./rules.ts"; import { crown, halfOf } from "./tunnel.ts"; import type { Horizon } from "./horizon.ts"; import type { Growth } from "./plants.ts"; import { settings } from "./settings.ts"; import { turnOf, UNSEEN, type Ground, type Pieces } from "./view.ts"; import { heightOn as wayHeight, joined, wayKey, type Under, type Way } from "./ways.ts";
// Squares nearer than settings.reach are wanted, and let go beyond settings.slack more; settings.ahead: seconds ahead a visitor's way is looked at (./settings.ts).
/** Metres from the scene's middle at which it is laid elsewhere: a shader's numbers are still good to a centimetre there. */
const FAR = 32000;
/** Metres: how much higher than somebody's feet what they step on may lie. */
const STEP = 1;
/** What a builder is at while it makes the far land; m from its middle where it is made anew. */ const LAND = "land", ANEW = 3000; /** ms until one that could not be made is asked for again. */ const LATER = 60_000;
interface Tile { /** Puts its plants into the scene, once the ground under them stands. */ grow?: () => void; i: number; j: number; /** Its builder. */ by: number; ground?: Ground; told?: Opened; end: (() => void)[]; asked: number; came?: number }
export class Country {
  private tiles = new Map<string, Tile>(); private times: Opened["ms"][] = []; failed?: string; /** Whether the builders keep what they make: "on", "off", "full" or "refused: …" (./store.ts). */ kept?: string; /** The square each builder is at. */ private readonly making: (string | undefined)[]; /** Which builders ask for a file without an answer, and which file. */ private readonly vain = new Map<number, string>(); private eye = new THREE.Vector3();
  /** Every road a square has brought, by way id and `from`; none is let go. */
  readonly ways = new Map<string, Way>();
  /** Told of every road a square brings as it comes, known before or not, in the order of the facts (id, then `from`). */
  onSquare?: (i: number, j: number, ways: readonly Way[]) => void;
  /** The tunnels that are drawn, each with its box in whole centimetres and its tube's half width and height in metres (./tunnel.ts). */
  private tubes: { w: Way; box: [number, number, number, number]; half: number; top: number }[] = [];
  /** Whether a point of the scene lies inside a drawn tunnel's tube: between its walls and its ends, from half a metre under its floor to half a metre over its vault. */
  inTube(p: { x: number; y: number; z: number }) { return this.inRoom(p) !== undefined; }
  /** Whether something at a point of the scene, inside a tube by its place, lies over it: two metres over the floor or more, as a car on a street does that a shallow tunnel runs under. From inside it is not to be seen. */
  overTube(p: { x: number; y: number; z: number }) { return (this.inRoom(p) ?? 0) > 2; }
  /** Metres over the floor of the tube a point lies in; of two, the one whose floor is nearer: what drives in a tunnel is in that one. */
  private inRoom(p: { x: number; y: number; z: number }): number | undefined {
    let over: number | undefined;
    const [e, n] = this.out(p.x, p.z), E = e * 100, N = n * 100;
    for (const { w, box, half, top } of this.tubes) { if (E < box[0] || E > box[1] || N < box[2] || N > box[3]) continue; const l = w.line; let run = 0;
      for (let k = 2; k < l.length; k += 2) { const ax = l[k - 2]!, ay = l[k - 1]!, dx = l[k]! - ax, dy = l[k + 1]! - ay, len = Math.hypot(dx, dy), u = len ? ((E - ax) * dx + (N - ay) * dy) / (len * len) : -1;
        if (u >= 0 && u <= 1 && Math.abs((E - ax) * dy - (N - ay) * dx) / len <= half * 100) { const f = wayHeight(w, (run + u * len) / 100, undefined, this.under); if (f !== undefined && p.y > f - .5 && p.y < f + top + .5) over = Math.min(over ?? Infinity, p.y - f); } run += len; } }
    return over;
  }
  /** `middle`: the square whose middle is the scene's. */
  constructor(private readonly scene: THREE.Scene, private readonly ask: (m: Ask, by: number) => void, private readonly pieces: Pieces, private readonly growth: Growth, private readonly wet: THREE.Material, private middle: [number, number], crew: number, /** For a test: every square lies this part of one aside. */ private readonly aside = 0) { this.making = Array.from({ length: crew }, () => undefined); }
  /** From the national grid into the scene, and back. */
  into(e: number, n: number): [x: number, z: number] { return [e - (this.middle[0] + .5) * SIDE, (this.middle[1] + .5) * SIDE - n]; }
  out(x: number, z: number): [e: number, n: number] { return [x + (this.middle[0] + .5) * SIDE, (this.middle[1] + .5) * SIDE - z]; }
  private of(x: number, z: number) { const [e, n] = this.out(x, z); return this.tiles.get(this.index(e) + "/" + this.index(n)); }
  private index(v: number) { return Math.floor(v / SIDE - this.aside) + this.aside; }
  /** Metres above the sea, or undefined where no square stands yet. */
  height(x: number, z: number) { const t = this.of(x, z); return t?.told && heightOn(t.told.bed, x - t.ground!.mid.x, z - t.ground!.mid.y); }
  /** Where somebody whose feet are at `feet` stands at a place: on the ground, or on a bridge no more than a step above them. */
  stand(x: number, z: number, feet: number) { const low = this.height(x, z); if (low === undefined) return undefined; let y = low; for (const { h } of this.decks(x, z)) if (h > y && h < feet + STEP) y = h; return y; }
  /** The decks over a place: each one's height there and how far its middle line is. */
  private *decks(x: number, z: number) {
    const t = this.of(x, z); if (!t?.told) return; const px = x - t.ground!.mid.x, pz = z - t.ground!.mid.y;
    for (const d of t.told.decks) for (let k = 1; k < d.line.length; k++) { const a = d.line[k - 1]!, b = d.line[k]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), u = ((px - a[0]) * dx + (pz - a[1]) * dz) / (l || 1), off = Math.abs((px - a[0]) * dz - (pz - a[1]) * dx) / (l || 1); if (u < -DECK_END || u > l + DECK_END || off > d.half) continue; yield { h: deckAt(d, d.run[k - 1]! + u, d.run.at(-1)!), off }; }
  }
  /** Read on the national grid, for a road's height. */
  private readonly under: Under = { ground: (e, n) => this.height(...this.into(e, n)), deck: (e, n) => { let best: { h: number; off: number } | undefined; for (const d of this.decks(...this.into(e, n))) if (!best || d.off < best.off) best = d; return best?.h; }, kerb: R.kerb.high };
  /** Metres above the sea of whoever is on a road, `along` metres of the national grid from its first point; `now`: their height a moment ago; `place`: where beside the road's line a wheel stands. Undefined where its square is not read yet. */
  onRoad(id: number, from: number, along: number, now?: number, place?: { e: number; n: number }) { const w = this.ways.get(wayKey({ id, from })); return w && wayHeight(w, along, now, this.under, place); }
  /** Off the road: the ground, or a deck no more than a step above `now`, at a place on the national grid. */
  ground(e: number, n: number, now: number) { return this.stand(...this.into(e, n), now); }
  /** The surface of the water at a place, metres above the sea, or undefined on dry land. */
  surface(x: number, z: number) {
    const t = this.of(x, z); if (!t?.told) return undefined; const { pos, idx } = t.told.water, px = x - t.ground!.mid.x, pz = z - t.ground!.mid.y;
    for (let k = 0; k < idx.length; k += 3) { const a = idx[k]! * 3, b = idx[k + 1]! * 3, c = idx[k + 2]! * 3, side = (p: number, q: number) => (pos[q]! - pos[p]!) * (pz - pos[p + 2]!) - (pos[q + 2]! - pos[p + 2]!) * (px - pos[p]!), s = side(a, b), u = side(b, c), v = side(c, a); if (s >= 0 && u >= 0 && v >= 0 || s <= 0 && u <= 0 && v <= 0) return pos[a + 1]!; } return undefined;
  }
  /** Metres to the nearest road (less than nothing: on it) and to the nearest wall. */
  near(x: number, z: number): { road: number; wall: number } | undefined { const t = this.of(x, z); if (!t?.told) return; const w = t.told.wide, i = Math.max(0, Math.min(w.n - 1, Math.round((x - t.ground!.mid.x - w.x) / w.step))), j = Math.max(0, Math.min(w.n - 1, Math.round((z - t.ground!.mid.y - w.z) / w.step))), k = (j * w.n + i) * 4; return { road: THREE.DataUtils.fromHalfFloat(w.data[k]!), wall: THREE.DataUtils.fromHalfFloat(w.data[k + 3]!) }; }
  /** The streets of the squares that stand, in the scene. */
  *streets() { for (const t of this.tiles.values()) if (t.told) for (const s of t.told.streets) yield { kind: s.kind, line: s.line.map(([x, z]): [number, number] => [x + t.ground!.mid.x, z + t.ground!.mid.y]) }; }
  /** A word from a builder. */
  hear(m: Told, by: number) { if ("failed" in m) this.failed = m.failed; else if ("kept" in m) { if (!this.kept || m.kept !== "on") this.kept = m.kept; } else if ("vain" in m) { if (m.vain) this.vain.set(by, m.vain); else this.vain.delete(by); } else if ("land" in m) { this.making[by] = undefined; if (typeof m.land === "string") { console.warn("far land: " + m.land); this.later = performance.now() + LATER; } else this.horizon?.take(m.land); } else if ("piece" in m) this.pieces.take(m.piece, m.i, m.j, by); else { this.making[by] = undefined; if ("opened" in m) this.take(m.opened, by); } }
  /** A file of the map that stays without an answer, if there is one. */
  get waits(): string | undefined { return this.vain.values().next().value; }
  private take(o: Opened, by: number) {
    const key = o.i + "/" + o.j, t = this.tiles.get(key); if (t?.by !== by || t.told) return; const { wide } = o, mid = new THREE.Vector2(...this.into((o.i + .5) * SIDE, (o.j + .5) * SIDE)), size = wide.n * wide.step, map = (d: Uint16Array | Uint8Array, n: number, type: THREE.TextureDataType, mip: boolean) => { const x = Object.assign(new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat, type), { minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: mip, anisotropy: mip ? 4 : 1, needsUpdate: true }); t.end.push(() => x.dispose()); return x; };
    for (const w of o.ways) { const had = w.decks && this.ways.get(wayKey(w)); if (had) had.decks = joined(had.decks, w.decks); }   // a road that came with its other square first
    const fresh = o.ways.filter((w) => !this.ways.has(wayKey(w))); for (const w of fresh) { this.ways.set(wayKey(w), w); if (w.tunnel && !w.closed) { const half = halfOf(w.kind), m = half * 100 + 100; let box: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity]; for (let k = 0; k < w.line.length; k += 2) box = [Math.min(box[0], w.line[k]! - m), Math.max(box[1], w.line[k]! + m), Math.min(box[2], w.line[k + 1]! - m), Math.max(box[3], w.line[k + 1]! + m)]; this.tubes.push({ w, box, half, top: crown(half) }); } } this.onSquare?.(o.i, o.j, o.ways);
    t.told = o; t.came = performance.now(); this.times.push(o.ms); t.ground = { i: o.i, j: o.j, by, mid, at: new THREE.Vector3(0, 0, size), wide: map(wide.data, wide.n, THREE.HalfFloatType, false), relief: map(o.relief, RELIEF, THREE.UnsignedByteType, true) }; this.lay(t); this.pieces.add(t.ground); t.grow = () => this.growth.add(key, o, mid.x, mid.y);
    if (o.water.idx.length) { const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(o.water.pos, 3)).setIndex(new THREE.BufferAttribute(o.water.idx, 1)); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.wet); m.position.set(mid.x, 0, mid.y); m.name = key; this.scene.add(m); t.end.push(() => { this.scene.remove(m); g.dispose(); }); }
  }
  /** Its ground maps where its middle lies. */
  private lay(t: Tile) { const g = t.ground!, w = t.told!.wide; g.mid.set(...this.into((t.i + .5) * SIDE, (t.j + .5) * SIDE)); g.at.x = g.mid.x + w.x - w.step / 2; g.at.y = g.mid.y + w.z - w.step / 2; }
  private drop(key: string, t: Tile) { this.tiles.delete(key); this.ask({ close: [t.i, t.j] }, t.by); if (!t.told) return; this.pieces.remove(t.i, t.j); if (!t.grow) this.growth.remove(key); for (const f of t.end) f(); }
  /** Metres from a place to a square, nought inside it. */
  private static off(i: number, j: number, e: number, n: number) { return Math.hypot(Math.max(i * SIDE - e, 0, e - (i + 1) * SIDE), Math.max(j * SIDE - n, 0, n - (j + 1) * SIDE)); }
  /** Once a picture: which squares are wanted now. `speed`: metres a second, in the scene; `frame`: what the eye sees, left out where nobody looks yet. Returns how far the scene has been laid elsewhere, if it has. */
  update(eye: THREE.Vector3, speed: THREE.Vector3, frame?: THREE.Frustum): [x: number, z: number] | undefined {
    this.eye.copy(eye);
    const [e, n] = this.out(eye.x, eye.z), to = [e + speed.x * settings.ahead, n - speed.z * settings.ahead] as const, off = (i: number, j: number) => Math.min(Country.off(i, j, e, n), Country.off(i, j, ...to));
    for (const [k, t] of this.tiles) if (off(t.i, t.j) > settings.reach + settings.slack) this.drop(k, t); else if (t.grow && this.pieces.under(t.i, t.j, eye)) { const f = t.grow; t.grow = undefined; f(); }
    const crew = (!frame || this.pieces.unseen) && this.making.length < 4 ? settings.firstBuilders : Infinity, free = this.making.flatMap((v, by) => v === undefined && by < crew ? [by] : []), want: { i: number; j: number; turn: number }[] = []; { const lo = [Math.min(e, to[0]), Math.min(n, to[1])] as const, hi = [Math.max(e, to[0]), Math.max(n, to[1])] as const; for (let j = this.index(lo[1] - settings.reach); j <= this.index(hi[1] + settings.reach); j++) for (let i = this.index(lo[0] - settings.reach); i <= this.index(hi[0] + settings.reach); i++) { const t = this.tiles.get(i + "/" + j); if (t?.told) continue; const d = off(i, j), [x, z] = this.into(i * SIDE, (j + 1) * SIDE); if (d < settings.reach) want.push({ i, j, turn: i === this.index(e) && j === this.index(n) ? -1 : turnOf(d, frame, x, z, SIDE, eye.y) }); } }
    this.whole = !want.length; this.gap = Math.min(Infinity, ...want.filter((w) => w.turn < UNSEEN).map((w) => w.turn)); this.land(e, n, free); const held = (by: number) => { let n = 0; for (const t of this.tiles.values()) if (t.by === by) n++; return n; };
    const open = free.length ? want.filter((w) => !this.tiles.has(w.i + "/" + w.j)).sort((a, b) => a.turn - b.turn) : [], next = open.length ? this.making.map((_, by) => free.includes(by) ? this.pieces.next(by, eye) : 0) : [];
    for (const w of open) { const by = free.filter((b) => next[b]! > w.turn).sort((a, b) => held(a) - held(b))[0]; if (by === undefined) break; free.splice(free.indexOf(by), 1); const key = w.i + "/" + w.j; this.tiles.set(key, { i: w.i, j: w.j, by, end: [], asked: performance.now() }); this.making[by] = key; this.ask({ open: [w.i, w.j] }, by); }
    if (Math.max(Math.abs(eye.x), Math.abs(eye.z)) < FAR) return; const a = this.middle; this.middle = [Math.floor(e / SIDE), Math.floor(n / SIDE)]; const by: [number, number] = [(a[0] - this.middle[0]) * SIDE, (this.middle[1] - a[1]) * SIDE];
    for (const [k, t] of this.tiles) if (t.told) { this.lay(t); if (!t.grow) this.growth.lay(k, t.ground!.mid.x, t.ground!.mid.y); } this.scene.traverse((o) => { if (this.tiles.has(o.name)) { o.position.x += by[0]; o.position.z += by[1]; } }); this.pieces.moved(); this.horizon?.lay(); return by;
  }
  /** The land out to the horizon (./horizon.ts), if it is drawn. */ horizon?: Horizon;
  /** Has the far land made round a place where none lies yet: by a builder that is at nothing, and one that is alone brings the square somebody stands in first. */
  private later = 0; private land(e: number, n: number, free: number[]) {
    if (performance.now() < this.later || !this.horizon || this.horizon.round(e, n, ANEW) || this.making.includes(LAND)) return; const by = this.making.findIndex((m, k) => m === undefined && !free.includes(k)), it = by >= 0 ? by : free.length > 1 || this.tiles.get(this.index(e) + "/" + this.index(n))?.told ? free.pop() : undefined; if (it === undefined) return;
    this.making[it] = LAND; this.ask({ land: [e, n], out: settings.horizon, few: this.making.length < 3 }, it);
  }
  private whole = false; /** Metres to the nearest square in view that is wanted and does not stand yet (none: Infinity). */ private gap = 0;
  /** Everything in the picture, as far as squares are asked for, stands at the detail its distance calls for. */
  get framed() { return this.within(settings.reach); }
  /** Everything in the picture nearer than `reach` stands at the detail its distance calls for. */
  within(reach: number) { return this.gap >= reach && this.pieces.framed(this.eye, reach); }
  /** Everything in the picture nearer than `reach` stands, coarse or fine (the hands are given after a go: ./visit.ts). */
  stands(reach: number) { return this.gap >= reach && this.pieces.stand(this.eye, reach); }
  /** Every square within reach stands, every piece of it at its level. */
  get settled() { return this.whole && this.pieces.settled && !this.making.includes(LAND) && ![...this.tiles.values()].some((t) => t.grow); }
  /** How many builders are at a square or a piece now. */
  get working() { return this.making.filter((m, by) => m !== undefined || this.pieces.working[by]).length; }
  /** For a look at how it goes: squares held, those still coming, and what they took. */
  get state() { const all = [...this.tiles.values()], of = (k: keyof Opened["ms"]) => { const a = this.times.map((t) => t[k]).sort((x, y) => x - y); return { middle: Math.round(a[a.length >> 1] ?? 0), most: Math.round(a.at(-1) ?? 0) }; }; return { squares: all.filter((t) => t.told).map((t) => `${t.i}/${t.j}`), coming: all.filter((t) => !t.told).map((t) => `${t.i}/${t.j}`), built: this.times.length, fetched: of("fetched"), made: of("made"), planned: of("planned") }; }
}
