// One of the three condensers of LD-01 in outline: it stands on legs in the pit and reaches up to its low-pressure cylinder. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { crate } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => { const k = c.kit, [l, w, z0, z1] = c.arr("body.shell") as [number, number, number, number], [nl, nw, top] = c.arr("body.neck") as Vec3, [n, t, d] = c.arr("body.ribs") as Vec3, ring = (a: number, b: number, z: number): Vec3[] => [[-a / 2, -b / 2, z], [a / 2, -b / 2, z], [a / 2, b / 2, z], [-a / 2, b / 2, z]]; return k.part("casing_grey", k.loft([ring(l - 2 * d, w, z0), ring(l - 2 * d, w, z1), ring(nl, nw, z1 + (top - z1) / 2), ring(nl, nw, top)], { crease: 20 }), ...[-1, 1].flatMap((s) => Array.from({ length: n }, (_, i) => crate(k, [s * (l - d) / 2, (i + 0.5 - n / 2) * w / n, z0], [d, t, z1 - z0])))); },
  C_boxes: (c) => { const k = c.kit, [, w, z0] = c.arr("body.shell") as Vec3, [d, bw, h] = c.arr("body.box") as Vec3; return k.part("casing_blue", ...[-1, 1].flatMap((s) => [-1, 1].map((q) => crate(k, [q * bw / 4, s * (w + d) / 2, z0 + d / 2], [bw / 2 - d / 6, d, h], d / 5)))); },
  C_legs: (c) => { const k = c.kit, z0 = c.arr("body.shell")[2]!, [t, x, y] = c.arr("body.leg") as Vec3; return k.part("dark", ...[-x, x].flatMap((u) => [-y, 0, y].map((v) => crate(k, [u, v, 0], [t, t, z0])))); },
};
