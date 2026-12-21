// The plants' copies (plants.ts Growth): the wood draws from the leaves' own matrices, and the world hears when the plants drawn were chosen anew.
import { expect, test } from "bun:test"; import * as THREE from "three"; import { foliage, Growth, type Plants } from "./plants.ts"; import { pack } from "./squares.ts"; import { shapeOf } from "./view.ts";
/** `n` broad trees 9 m high in a row straight ahead of the eye, `gap` metres apart, in a square whose middle lies at the scene's middle. */
const row = (n: number, gap: number): Plants => { const plants = new Float32Array(n * 7); for (let i = 0; i < n; i++) plants.set([2, 0, 10 + i * gap, 0, 9, 5, .5], i * 7); return { plants, seeds: Int32Array.from({ length: n }, (_, i) => i + 1), trees: n }; };
const growth = () => new Growth(new THREE.Scene(), foliage(new THREE.Texture()), new THREE.MeshStandardMaterial(), (b) => shapeOf(pack(b)!));
const eye = (x: number) => { const c = new THREE.PerspectiveCamera(60, 1.6, .2, 12000); c.position.set(x, 2, 0); c.lookAt(x, 2, 100); c.updateMatrixWorld(); return c; };
const meshes = (g: Growth) => (g as unknown as { meshes: { leaves: THREE.InstancedMesh; wood?: THREE.InstancedMesh }[] }).meshes;

test("the wood of a plant stands where its leaves stand, from the same matrices, white, also after its room has grown", () => {
  const g = growth(); g.add("0/0", row(600, 1.5), 0, 0); g.update(eye(0), 78);
  const drawn = meshes(g).filter((m) => m.wood && m.leaves.count > 0); expect(drawn.length).toBeGreaterThan(0); expect(drawn.some((m) => m.leaves.instanceMatrix.count > 64)).toBe(true);   // more than the first room
  for (const { leaves, wood } of meshes(g)) if (wood) { expect(wood.instanceMatrix).toBe(leaves.instanceMatrix); expect(wood.count).toBe(leaves.count); expect(wood.visible).toBe(leaves.count > 0); expect(wood.instanceColor!.count).toBeGreaterThanOrEqual(leaves.count); expect([...(wood.instanceColor!.array as Float32Array).subarray(0, leaves.count * 3)].every((v) => v === 1)).toBe(true); }
});

test("the plants say they were chosen anew only when they were", () => {
  const g = growth(); g.add("0/0", row(40, 3), 0, 0);
  g.update(eye(0), 78); expect(g.changed).toBe(true); g.changed = false;
  g.update(eye(0), 78); expect(g.changed).toBe(false);   // the eye stands: the same list
  g.update(eye(2), 78); expect(g.changed).toBe(true);
});
