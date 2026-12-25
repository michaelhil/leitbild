// The condenser of one unit of LFR-01 in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { crate } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => {
    const k = c.kit, [l, w, z0, z1] = c.arr("body.shell") as [number, number, number, number], [nl, nw, top] = c.arr("body.neck") as Vec3, [n, t, d] = c.arr("body.ribs") as Vec3, y = w / 2 - d;
    const ring = (a: number, b: number, z: number): Vec3[] => [[-a / 2, -b / 2, z], [a / 2, -b / 2, z], [a / 2, b / 2, z], [-a / 2, b / 2, z]];
    return k.part("casing_grey", k.loft([ring(l, 2 * y, z0), ring(l, 2 * y, z1), ring(nl, nw, z1 + (top - z1) / 2), ring(nl, nw, top)], { crease: 20 }), ...[-1, 1].flatMap((s) => Array.from({ length: n }, (_, i) => crate(k, [(i + 0.5 - n / 2) * l / n, s * (y + d / 2), z0], [t, d, z1 - z0]))));
  },
  C_boxes: (c) => { const k = c.kit, [l, , z0] = c.arr("body.shell") as Vec3, [d, w, h] = c.arr("body.box") as Vec3; return k.part("casing_blue", ...[-1, 1].map((s) => crate(k, [s * (l + d) / 2, 0, z0 + d / 5], [d, w, h], d / 5))); },
  C_legs: (c) => { const k = c.kit, z0 = c.arr("body.shell")[2]!, [t, x, y] = c.arr("body.leg") as Vec3; return k.part("dark", ...[-x, 0, x].flatMap((u) => [-y, y].map((q) => crate(k, [u, q, 0], [t, t, z0])))); },
};
