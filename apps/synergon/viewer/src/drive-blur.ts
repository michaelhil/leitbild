// What turns too fast for the eye is drawn as the eye has it: the see-through disc it sweeps. It is worked out from the model's own triangles, and nobody has to say which part
// of a machine is a blade: what is met all the way round the axis (a hub, the bell of a motor, a tyre) stays as it is, and what is not is spread over its ring.
import * as THREE from "three";

/** Turns a second from which on nobody sees a blade. What stays is turned no faster than that, or its bolts would flicker. */
export const BLURS = 4;
/** The rings a disc is made of; the directions round the axis in which something has to be met for a ring to stay; into how many each side of a triangle is cut to look where it lies; the sides of the disc. */
const RINGS = 24, WAYS = 16, CUTS = 3, SIDES = 64;
/** How much more is seen of a blade than is there, and the most: it covers a twentieth of its ring, and that would be lost against the sky. */
const SEEN = 2.5, MOST = .75;

export interface Blur { show(fast: boolean): void; dispose(): void }
/** A part that turns about the line through `from` that runs `along`, both in the picture, as it stands now. Nothing, where it has no blades. */
export function blur(part: THREE.Object3D, from: THREE.Vector3, along: THREE.Vector3): Blur | undefined {
  part.updateWorldMatrix(true, true); const back = part.matrixWorld.clone().invert(), at = from.clone().applyMatrix4(back), axis = along.clone().transformDirection(back), u = (Math.abs(axis.x) < .7 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).cross(axis).normalize(), v = axis.clone().cross(u), meshes: THREE.Mesh[] = []; part.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
  // every triangle: what it covers of the disc, and where its pieces lie
  const found: { mesh: THREE.Mesh; ids: number[]; covers: number; far: number; pieces: { far: number; way: number; high: number }[] }[] = []; let most = 0;
  const seen = (p: THREE.Vector3) => { const x = p.dot(u), y = p.dot(v); return { far: Math.hypot(x, y), way: Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1 * WAYS) % WAYS, high: p.dot(axis) }; };
  for (const mesh of meshes) {
    const to = back.clone().multiply(mesh.matrixWorld), { index, attributes: { position } } = mesh.geometry as THREE.BufferGeometry;
    for (let i = 0, n = index?.count ?? position!.count; i < n; i += 3) {
      const ids = [i, i + 1, i + 2].map((k) => index ? index.getX(k) : k), [a, b, c] = ids.map((k) => new THREE.Vector3().fromBufferAttribute(position!, k).applyMatrix4(to).sub(at)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3], e = b.clone().sub(a), f = c.clone().sub(a), pieces = [];
      for (let j = 0; j < CUTS; j++) for (let k = 0; j + k < CUTS; k++) for (const third of j + k < CUTS - 1 ? [1, 2] : [1]) pieces.push(seen(a.clone().addScaledVector(e, (j + third / 3) / CUTS).addScaledVector(f, (k + third / 3) / CUTS)));
      found.push({ mesh, ids, covers: Math.abs(e.clone().cross(f).dot(axis)) / 2, far: seen(a.clone().addScaledVector(e, 1 / 3).addScaledVector(f, 1 / 3)).far, pieces }); most = Math.max(most, ...[a, b, c].map((p) => seen(p).far));
    }
  }
  const ring = (far: number) => Math.min(RINGS - 1, Math.floor(far / most * RINGS)), met = Array.from({ length: RINGS }, () => new Set<number>()); for (const t of found) for (const p of t.pieces) met[ring(p.far)]!.add(p.way);
  const swept = (i: number) => !!met[i]?.size && met[i].size < WAYS, gone = new Set(found.filter((t) => swept(ring(t.far)))); if (!gone.size) return undefined;
  // each ring: how much of it is covered (a blade has two faces), and in what colour
  const rings = Array.from({ length: RINGS }, () => ({ covers: 0, red: 0, green: 0, blue: 0 })); let high = 0, all = 0;
  for (const t of gone) { const { color } = [t.mesh.material].flat()[0] as THREE.MeshStandardMaterial, one = t.covers / t.pieces.length / 2; for (const p of t.pieces) { const r = rings[ring(p.far)]!; r.covers += one; r.red += one * color.r; r.green += one * color.g; r.blue += one * color.b; high += one * p.high; all += one; } }
  const looks = rings.map((r, i) => { const n = r.covers || 1; return [r.red / n, r.green / n, r.blue / n, Math.min(MOST, SEEN * r.covers / (Math.PI * (2 * i + 1) * (most / RINGS) ** 2))]; });
  const points: number[] = [], normals: number[] = [], tones: number[] = [], faces: number[] = [], middle = at.clone().addScaledVector(axis, all ? high / all : 0);
  for (let i = 0; i < RINGS; i++) if (swept(i)) {
    const first = points.length / 3; for (const k of [i, i + 1]) { const beside = [k - 1, k].filter(swept), tone = [0, 1, 2, 3].map((q) => beside.reduce((s, j) => s + looks[j]![q]!, 0) / beside.length); for (let s = 0; s <= SIDES; s++) { const a = s / SIDES * 2 * Math.PI, r = k / RINGS * most; points.push(...middle.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).toArray()); normals.push(...axis.toArray()); tones.push(...tone); } }
    for (let s = 0; s < SIDES; s++) { const a = first + s, c = a + SIDES + 1; faces.push(a, c, c + 1, a, c + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)).setAttribute("color", new THREE.Float32BufferAttribute(tones, 4)).setIndex(faces);
  const disc = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: .7 })); disc.visible = false; part.add(disc);
  // the same meshes without their blades, over the same points
  const split = [...new Set([...gone].map((t) => t.mesh))].map((mesh) => { const whole = mesh.geometry as THREE.BufferGeometry, rest = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(whole.attributes)) rest.setAttribute(name, a); rest.setIndex(found.filter((t) => t.mesh === mesh && !gone.has(t)).flatMap((t) => t.ids)); return { mesh, whole, rest }; });
  const show = (fast: boolean) => { if (disc.visible === fast) return; disc.visible = fast; for (const { mesh, whole, rest } of split) mesh.geometry = fast ? rest : whole; };
  return { show, dispose() { show(false); disc.removeFromParent(); g.dispose(); disc.material.dispose(); for (const { rest } of split) rest.dispose(); } };
}
