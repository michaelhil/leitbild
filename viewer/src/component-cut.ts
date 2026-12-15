// What a cut through a model shows: the colour of each cut face.
import * as THREE from "three";

/** A cut face is flat and unlit, its material's own colour mixed with one warm section tone (SECTION, the same share for all), so that what
 *  is cut is plain at a glance and which material it is too: copper stays copper, steel a warm light grey. Paint stays paint, since a model
 *  does not say what is under it. None for a clear material: one looks through it. */
const SECTION = new THREE.Color(0xdcc3a0).convertLinearToSRGB(), SHARE = .5;
export function cutColour(m: THREE.Material): THREE.Color | undefined {
  if (m.transparent || !(m as THREE.MeshBasicMaterial).color) return undefined;
  const own = m as THREE.MeshStandardMaterial;
  return ((own.userData.plain ?? own.color) as THREE.Color).clone().multiplyScalar(own.map ? Number(own.userData.texture_gain ?? 1) : 1).convertLinearToSRGB().lerp(SECTION, SHARE).convertSRGBToLinear();
}

/** The shades one colour may take, the colour itself first: so much towards black (0) or white (1). */
const SHADES = [[0, 0], [0, .18], [1, .32], [0, .34], [1, .55]] as const;
/** Two faces further apart than this, in sRGB, are told apart at a glance. */
const APART = .12;
const srgb = (c: THREE.Color) => c.clone().convertLinearToSRGB(), far = (a: THREE.Color, b: THREE.Color) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

export interface Face { /** pieces with one key are one part in one material, drawn in pieces so that it can bend or be pressed: they get one shade */ key: string; /** of the piece, in metres: the larger one keeps its colour */ size: number; colour: THREE.Color; /** where the plane meets its surface: pieces of two points in space */ rim: Float32Array }
/** Parts that touch in the cut get different shades of their own colours, as a section drawing hatches neighbours differently: the largest
 *  keeps its colour, each smaller one takes the first shade that stands off from all its neighbours', or the one that does so best. */
export function shades(pieces: readonly Face[]): Map<string, THREE.Color> {
  const keys = [...new Set(pieces.map((x) => x.key))], faces = keys.map((key) => { const own = pieces.filter((x) => x.key === key); return { key, colour: own[0]!.colour, size: Math.max(...own.map((x) => x.size)) }; });
  const all = new THREE.Box3(), p = new THREE.Vector3(), q = new THREE.Vector3(), held = new Map<number, Set<number>>(), near = faces.map(() => new Set<number>());
  for (const { rim } of pieces) for (let i = 0; i < rim.length; i += 3) all.expandByPoint(p.fromArray(rim, i));
  // closer than a 300th of the cut is touching: no eye sees a gap there. The cut lies in a grid of that cell; a cell's number is x + ROW (y + ROW z)
  const ROW = 310, cell = Math.max(1e-6, all.getSize(q).length() / 300), o = all.min;
  for (const { rim, key } of pieces) { const f = keys.indexOf(key); let last = -1; for (let i = 0; i < rim.length; i += 6) {
    p.fromArray(rim, i).sub(o).divideScalar(cell); q.fromArray(rim, i + 3).sub(o).divideScalar(cell); const n = Math.ceil(p.distanceTo(q)) || 1;
    for (let k = 0; k <= n; k++) {
      const s = k / n, at = [p.x + (q.x - p.x) * s, p.y + (q.y - p.y) * s, p.z + (q.z - p.z) * s].reduceRight((sum, x) => sum * ROW + Math.floor(x) + 1, 0);
      if (at !== last) (held.get(at) ?? held.set(at, new Set()).get(at)!).add(f); last = at;
    }
  } }
  const ROUND = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => x + ROW * (y + ROW * z))));
  for (const [at, here] of held) for (const step of ROUND) for (const other of held.get(at + step) ?? []) for (const f of here) if (f !== other) near[f]!.add(other);
  const out: (THREE.Color | undefined)[] = faces.map(() => undefined);
  for (const f of faces.map((_, i) => i).sort((a, b) => faces[b]!.size - faces[a]!.size || a - b)) {
    const own = srgb(faces[f]!.colour), round = [...near[f]!].flatMap((i) => out[i] ?? []), clear = (c: THREE.Color) => Math.min(Infinity, ...round.map((o) => far(c, o)));
    const tries = SHADES.map(([to, k]) => own.clone().lerp(new THREE.Color(to, to, to), k)); out[f] = tries.find((c) => clear(c) >= APART) ?? tries.reduce((a, b) => clear(b) > clear(a) ? b : a);
  }
  return new Map(faces.map((face, i) => [face.key, out[i]!.clone().convertSRGBToLinear()]));
}
