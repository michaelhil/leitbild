// What every group needs: from the lengths in params/, which count back from the tip of the nose, to the machine's own x; a part and its mirror image; how what was
// built upward is laid along the machine; and the joint's frame of a flap between two points of its hinge.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import type { Hinge } from "../../../../generator/wing.ts";

/** The machine's x of what lies so far behind the tip of the nose. */
export const x = (c: Ctx, back: number) => c.p("layout.nose") - back;
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
export const isLeft = (c: Ctx) => c.id.includes("left");
/** Drawn on the left: here, or on the other side. */
export const onSide = (c: Ctx, m: Mesh) => (isLeft(c) ? m : c.kit.mirrorY(m));
/** Built upward from nought: now it lies along the machine, from `from` back to wherever it ends, its first end ahead. */
export const laid = (c: Ctx, m: Mesh, from: number, y: number, z: number): Mesh => c.kit.translate(c.kit.rotate(m, [0, 1, 0], -Math.PI / 2), [x(c, from), y, z]);
/** The frame of a joint at `a` whose y runs to `b`. */
export const hinge = (a: Vec3, b: Vec3): Hinge => ({ pos: a, yaw: Math.atan2(a[0] - b[0], b[1] - a[1]), rise: Math.atan2(b[2] - a[2], Math.hypot(b[0] - a[0], b[1] - a[1])) });

/** Places in a picture told apart by the side a face lies on, so that left and right can have a half of it each; corners that two sides share become two. */
export function sided(m: Mesh, at: (p: Vec3, left: boolean) => Vec2): Mesh {
  const out = { positions: [] as number[], normals: [] as number[], uvs: [] as number[], indices: [] as number[] }, seen = new Map<string, number>(), three = (list: number[], v: number) => list.slice(3 * v, 3 * v + 3) as Vec3;
  for (let t = 0; t < m.indices.length; t += 3) {
    const face = m.indices.slice(t, t + 3), left = face.reduce((sum, v) => sum + m.positions[3 * v + 1]!, 0) > 0;
    for (const v of face) {
      const key = `${v} ${left}`; let to = seen.get(key);
      if (to === undefined) { seen.set(key, to = out.positions.length / 3); const p = three(m.positions, v); out.positions.push(...p); out.normals.push(...three(m.normals, v)); out.uvs.push(...at(p, left)); }
      out.indices.push(to);
    }
  }
  return out;
}
