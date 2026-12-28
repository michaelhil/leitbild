// The picture of a told line (./course.ts): ballast, sleepers and rails, bridge decks, boards where a road crosses, and the wire over it on its masts. All from the line itself, in
// pieces of a hundred metres that are made as somebody comes near and stay; the ground under them is the builders' (./make.ts).
import * as THREE from "three"; import { RAIL, type Course, type Laid, type Stretch } from "./course.ts"; import { settings } from "./settings.ts"; import type { World } from "./world.ts";

/** m: a piece's length; nearer than this its sleepers and its wire are drawn. */ const PIECE = 100, NEAR = 260, WIRED = 600;
/** m: between wire masts, from the track's middle to one, from the rail to the wire that is run under and to the one that carries it. */ const MASTS = 60, ASIDE = 3.1, CARRIER = 6.9; export const WIRE = 5.6;
type C3 = [number, number, number]; type V = readonly [number, number, number];
const STEEL: C3 = [.33, .29, .26], SHINE: C3 = [.62, .62, .62], WOOD: C3 = [.36, .34, .32], CONCRETE: C3 = [.52, .51, .48], ZINC: C3 = [.47, .49, .5], BOARD: C3 = [.2, .19, .18], ASPHALT: C3 = [.17, .17, .175], KERB: C3 = [.5, .49, .47], WHITE: C3 = [.8, .8, .78];
/** m that a floor's sides go down, and across from its edge: the kerb, and the line that people stand behind. */ const DOWN = 1.4, KERBED = .5, LINE: readonly [number, number] = [.9, 1];
/** m before a lamp mast within which the wire's masts keep to the other side of the track, so that whoever comes sees its lamps from afar. */ const CLEAR = 800;
/** m: where that other side is taken by a track, they stand on the lamps' side but this far out, clear of the look at them; and none stands so just before the lamps. */ const OUT = 5.2, JUST = 45;
/** m from the middle of a track to a wire mast, to the right with rising metres: away from the lamps the next to come there reads, and never on another track; 0: there is no room. */
export function wireAside(course: Course, track: string, m: number): number {
  let next = CLEAR, lamps: 1 | -1 | 0 = 0; for (const s of course.word.masts) if (s.track === track) { const ahead = (s.m - m) * s.faces; if (ahead > -10 && ahead < next) { next = ahead; lamps = s.faces; } }
  const s = course.spot(track, m); for (const o of lamps ? [-lamps * ASIDE, ...(next < JUST ? [] : [lamps * OUT])] : [ASIDE, -ASIDE]) if (!course.near(s.e + s.dn * o, s.n - s.de * o, 2.4)) return o; return 0;
}
/** Flat faces, each with its colour, put together into one shape. */
export class Faces {
  private readonly pos: number[] = []; private readonly col: number[] = []; private readonly uv: number[] = [];
  /** Four corners, against the clock as seen from outside. */
  quad(a: V, b: V, c: V, d: V, k: C3, uv: readonly [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]]) { for (const [p, q] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]] as [V, number][]) { this.pos.push(...p); this.col.push(...k); this.uv.push(...uv[q]!); } }
  /** A block between two corners, in a frame that `at` puts into place. */
  block([x0, y0, z0]: V, [x1, y1, z1]: V, k: C3, at: (p: V) => V = (p) => p) { const p = (x: number, y: number, z: number) => at([x, y, z]), a = p(x0, y0, z0), b = p(x1, y0, z0), c = p(x1, y0, z1), d = p(x0, y0, z1), e = p(x0, y1, z0), f = p(x1, y1, z0), g = p(x1, y1, z1), h = p(x0, y1, z1); this.quad(h, g, f, e, k); this.quad(a, b, c, d, k); this.quad(d, c, g, h, k); this.quad(b, a, e, f, k); this.quad(a, d, h, e, k); this.quad(c, b, f, g, k); }
  get empty() { return !this.pos.length; }
  shape() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); return g; }
}
/** Broken stone, two metres across: grey and brown stones of a few centimetres with dark between them, the same on every page. */
function stones() {
  const N = 256, d = new Uint8Array(N * N * 4); let a = 7; const r = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return (a >>> 8) / 16777216; }; for (let k = 0; k < N * N; k++) d.set([46, 43, 40, 255], k * 4);
  for (let q = 0; q < 5200; q++) { const x = r() * N, y = r() * N, w = 1.5 + r() * 2.4, h = 1.3 + r() * 2, t = r() * Math.PI, g = 78 + r() * 74, warm = r() * 16, c = Math.cos(t), s = Math.sin(t); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const u = (i * c + j * s) / w, v = (j * c - i * s) / h; if (u * u + v * v > 1) continue; const l = g * (1 - .25 * (u + v) * .7); d.set([l + warm, l + warm * .5, l, 255], ((Math.floor(y + j) + N) % N * N + (Math.floor(x + i) + N) % N) * 4); } }
  return Object.assign(new THREE.DataTexture(d, N, N), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
}
/** A floor beside the track: its top, its sides, and along the edge that people board from a kerb and a white line. Places from (e, n), the heights as they are. */
export function floorFaces({ ring, edge }: Laid, e: number, n: number): Faces {
  const f = new Faces(), at = ([x, y]: readonly number[], h: number): C3 => [x! - e, h, -(y! - n)], count = ring.length;
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []) as [number, number, number][]) f.quad(at(ring[a]!, ring[a]![2]), at(ring[b]!, ring[b]![2]), at(ring[c]!, ring[c]![2]), at(ring[c]!, ring[c]![2]), ASPHALT);
  /** The way inwards at a place, from the pieces of the edge that meet there. */
  const inward = (k: number): [number, number] => { let x = 0, y = 0; for (const q of [(k + count - 1) % count, k]) { const a = ring[q]!, b = ring[(q + 1) % count]!; if (!edge[q] || !edge[(q + 1) % count]) continue; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); x -= (b[1] - a[1]) / l; y += (b[0] - a[0]) / l; } const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let k = 0; k < count; k++) { const q = (k + 1) % count, a = ring[k]!, b = ring[q]!; f.quad(at(a, a[2] - DOWN), at(b, b[2] - DOWN), at(b, b[2]), at(a, a[2]), KERB); if (!edge[k] || !edge[q]) continue;
    const u = inward(k), v = inward(q), strip = (from: number, to: number, up: number, c: C3) => { const p = (r: readonly number[], w: readonly number[], d: number) => at([r[0]! + w[0]! * d, r[1]! + w[1]! * d], r[2]! + up); f.quad(p(a, u, from), p(b, v, from), p(b, v, to), p(a, u, to), c); }; strip(0, KERBED, .012, KERB); strip(...LINE, .012, WHITE); }
  return f;
}
interface Piece { track: string; from: number; to: number; e: number; n: number; group?: THREE.Group; near?: THREE.Object3D; wired?: THREE.Object3D }

export class Trackway {
  private readonly pieces: Piece[] = []; private readonly bed = new THREE.MeshStandardMaterial({ map: stones(), vertexColors: true, roughness: 1 }); private readonly hard = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .25 }); private readonly line = new THREE.LineBasicMaterial({ color: 0x23262a, transparent: true, opacity: .7 });
  constructor(private readonly course: Course) { this.take({ tracks: [...course.tracks.keys()], floors: course.floors }); }
  /** More of the line is there (course.take): its pieces and floors are made when they come in reach. */
  take({ tracks, floors }: Pick<Stretch, "tracks" | "floors">) { const { course } = this; for (const laid of floors) { const [w, s, e, n] = laid.box; this.floors.push({ laid, e: (w + e) / 2, n: (s + n) / 2, half: Math.hypot(e - w, n - s) / 2 }); } for (const id of tracks) { const t = course.tracks.get(id)!, n = Math.max(1, Math.round(t.long / PIECE)); for (let k = 0; k < n; k++) { const from = t.long * k / n, to = t.long * (k + 1) / n, s = course.spot(t.id, (from + to) / 2); this.pieces.push({ track: t.id, from, to, e: s.e, n: s.n }); } } }
  /** A part of the line went (course.drop): what was made of it is taken out of the picture and let go. */
  drop({ tracks, floors }: Pick<Stretch, "tracks" | "floors">) {
    const is = new Set(tracks), gone = new Set(floors.map(({ id }) => id)), free = (o: THREE.Object3D) => { o.removeFromParent(); o.traverse((x) => (x as Partial<THREE.Mesh>).geometry?.dispose()); };
    for (let k = this.pieces.length - 1; k >= 0; k--) if (is.has(this.pieces[k]!.track)) { const [p] = this.pieces.splice(k, 1); if (p!.group) free(p!.group); }
    for (let k = this.floors.length - 1; k >= 0; k--) if (gone.has(this.floors[k]!.laid.id)) { const [f] = this.floors.splice(k, 1); if (f!.mesh) free(f!.mesh); }
  }
  private readonly stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }); private readonly floors: { laid: Laid; e: number; n: number; half: number; mesh?: THREE.Mesh }[] = [];
  /** One picture: what is in reach and has ground stands where it lies; at most two pieces are made at a time. */
  step(world: World, most = 2) {
    const c = world.country, eye = world.camera.position; let made = 0;
    for (const p of this.pieces) { const [x, z] = c.into(p.e, p.n), far = Math.hypot(x - eye.x, z - eye.z), seen = far < settings.reach + PIECE && c.height(x, z) !== undefined; if (!p.group) { if (!seen || made >= most) continue; made++; this.make(p, (e, n) => c.height(...c.into(e, n))); world.compile(p.group!); world.scene.add(p.group!); } const g = p.group!; g.visible = seen; g.position.set(x, 0, z); p.near!.visible = far < NEAR; p.wired!.visible = far < WIRED; }
    for (const f of this.floors) { const [x, z] = c.into(f.e, f.n), seen = Math.hypot(x - eye.x, z - eye.z) < settings.reach + f.half && c.height(x, z) !== undefined; if (!f.mesh) { if (!seen || made >= most) continue; made++; f.mesh = new THREE.Mesh(floorFaces(f.laid, f.e, f.n).shape(), this.stone); f.mesh.receiveShadow = f.mesh.castShadow = true; world.compile(f.mesh); world.scene.add(f.mesh); } f.mesh.visible = seen; f.mesh.position.set(x, 0, z); }
  }
  private make(p: Piece, ground: (e: number, n: number) => number | undefined) {
    const { course } = this, bed = new Faces(), hard = new Faces(), ties = new Faces(), wires: number[] = [], steps = Math.max(1, Math.round((p.to - p.from) / 5)), at = (m: number, aside: number, up: number): C3 => { const s = course.spot(p.track, m); return [s.e + s.dn * aside - p.e, s.h + up, -(s.n - s.de * aside - p.n)]; }, m = (k: number) => p.from + (p.to - p.from) * k / steps;
    /** Swept along the line between two places: the profile's points across and up, right to left seen from above. */
    const sweep = (f: Faces, a: number, b: number, profile: readonly [number, number][], k: C3 | C3[], size = 0) => { let run = 0; for (let q = 1; q < profile.length; q++) { const [x0, y0] = profile[q - 1]!, [x1, y1] = profile[q]!, w = Math.hypot(x1 - x0, y1 - y0); f.quad(at(a, x0, y0), at(b, x0, y0), at(b, x1, y1), at(a, x1, y1), Array.isArray(k[0]) ? (k as C3[])[q - 1]! : k as C3, size ? [[a / size, run / size], [b / size, run / size], [b / size, (run + w) / size], [a / size, (run + w) / size]] : undefined); run += w; } };
    for (let k = 0; k < steps; k++) { const a = m(k), b = m(k + 1), by = course.carried(p.track, (a + b) / 2)?.[3], w = by === "bridge" ? 2.3 : 2.9, low = by === "bridge" ? -.1 : -.55;
      sweep(bed, a, b, [[w, low], [1.45, -.03], [-1.45, -.03], [-w, low]], [.95, .93, .9], 2);
      for (const c of [.7535, -.7535]) sweep(hard, a, b, [[c + .07, .02], [c + .036, .04], [c + .036, RAIL], [c - .036, RAIL], [c - .036, .04], [c - .07, .02]], [STEEL, STEEL, SHINE, STEEL, STEEL]);
      if (by === "bridge") { sweep(hard, a, b, [[2.3, -.1], [2.3, .25], [2.6, .25], [2.6, -.9], [-2.6, -.9], [-2.6, .25], [-2.3, .25], [-2.3, -.1]], CONCRETE); for (const s of [2.5, -2.5]) for (const h of [.7, 1.15]) { const [q, r] = [at(a, s, h), at(b, s, h)]; hard.quad([q[0], q[1] - .03, q[2]], [r[0], r[1] - .03, r[2]], [r[0], r[1] + .03, r[2]], [q[0], q[1] + .03, q[2]], ZINC); hard.quad([q[0], q[1] + .03, q[2]], [r[0], r[1] + .03, r[2]], [r[0], r[1] - .03, r[2]], [q[0], q[1] - .03, q[2]], ZINC); } } }
    /** Blocks that stand on the line, their first axis along it. */ const on = (mm: number) => { const s = course.spot(p.track, mm); return ([x, y, z]: V): C3 => [s.e + s.de * x + s.dn * z - p.e, s.h + y + s.climb * x, -(s.n + s.dn * x - s.de * z - p.n)]; };
    for (let q = Math.ceil(p.from / .6) * .6; q < p.to; q += .6) ties.block([-.12, -.1, -1.25], [.12, 0, 1.25], WOOD, on(q));
    for (const s of course.word.spans) if (s[0] === p.track && s[3] === "bridge" && s[2] - s[1] > 32) { const n = Math.floor((s[2] - s[1]) / 24); for (let q = 1; q <= n; q++) { const mm = s[1] + (s[2] - s[1]) * q / (n + 1); if (mm < p.from || mm >= p.to) continue; const o = course.spot(p.track, mm), g = ground(o.e, o.n); if (g !== undefined && o.h - g > 2.5) hard.block([-.7, g - o.h - 1.5, -1.9], [.7, -.9, 1.9], CONCRETE, on(mm)); } }
    for (const g of course.word.gates) if (g.track === p.track && g.m >= p.from && g.m < p.to) for (const [a, b] of [[-.66, .66], [.86, 1.9], [-1.9, -.86]] as const) hard.block([-4, -.1, a], [4, RAIL - .01, b], BOARD, on(g.m));
    // the wire: a mast every so far with an arm to it, the wire that is run under a little to one side and then the other, the one that carries it hanging between two masts
    const every = (k: number) => k * MASTS, hang = (mm: number): [C3, C3] => { const u = mm / MASTS, f = u - Math.floor(u), zig = .2 * (Math.floor(u) % 2 ? 1 - 2 * f : 2 * f - 1), long = course.tracks.get(p.track)!.long, held = Math.min(mm, long); return [at(held, zig, RAIL + WIRE), at(held, zig * .3, RAIL + CARRIER - 3.2 * f * (1 - f))]; };
    for (let q = p.from; q < p.to - .01; q += 10) { const e = Math.min(p.to, q + 10); if (course.carried(p.track, (q + e) / 2)?.[3] === "tunnel") continue; const [a, b] = hang(q), [c, d] = hang(e); wires.push(...a, ...c, ...b, ...d, ...c, ...d); }
    for (let k = Math.ceil(p.from / MASTS); every(k) < p.to; k++) { const mm = every(k), a = wireAside(course, p.track, mm); if (!a || course.carried(p.track, mm)?.[3] === "tunnel" || course.word.gates.some((g) => g.track === p.track && Math.abs(g.m - mm) < 8)) continue; const to = on(mm), bar = (y: number, z0: number, z1: number) => hard.block([-.03, y - .03, Math.min(z0, z1)], [.03, y + .03, Math.max(z0, z1)], ZINC, to); hard.block([-.12, -1.2, a - .12], [.12, RAIL + 7.5, a + .12], ZINC, to); bar(RAIL + CARRIER, a, 0); bar(RAIL + WIRE + .35, a, 0); }
    const g = p.group = new THREE.Group(), add = (f: Faces, m: THREE.Material, casts = false) => { const o = new THREE.Mesh(f.shape(), m); o.receiveShadow = true; o.castShadow = casts; return o; }, lines = new THREE.BufferGeometry(); lines.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3)); g.add(add(bed, this.bed), add(hard, this.hard, true), p.near = add(ties, this.hard), p.wired = new THREE.LineSegments(lines, this.line));
  }
}
