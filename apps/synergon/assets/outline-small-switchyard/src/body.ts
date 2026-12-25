// The switchyard of LFR-01 for 132 kV in outline. Numbers: params/body.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { railing } from "../../../generator/building.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

type Four = [number, number, number, number];
const box = (c: Ctx, sx: number, sy: number, z0: number, z1: number, x: number, y: number) => c.kit.translate(c.kit.box(sx, sy, z1 - z0), [x, y, z0]);
/** An insulator on its stand up to the height z. */
function support(c: Ctx, x: number, y: number, z: number): [stand: Mesh, insulator: Mesh] {
  const k = c.kit, [side, high] = c.arr("body.stand") as Vec2, [r, sides] = c.arr("body.post") as Vec2;
  return [box(c, side, side, 0, high, x, y), k.translate(k.cylinder(r, z - high, { segments: sides }), [x, y, high])];
}
const wire = (c: Ctx, ...points: Vec3[]) => c.kit.tubePath(points, c.arr("body.live")[1]!, { segments: 5 });
/** The apparatus of each place at `xs`, on the side s of the busbars, joined to the busbar on that side; `boxed`: the material of the drives under the breakers. */
function place(c: Ctx, xs: readonly number[], s: 1 | -1, boxed = "box_grey"): Part[] {
  const k = c.kit, [z, r] = c.arr("body.live") as Vec2, bus = c.arr("body.bus"), zb = c.arr("body.bus_along")[2]!, ys = c.arr("body.apparatus") as Four, [bx, by, bz, chamber] = c.arr("body.breaker") as Four, metal: Mesh[] = [], brown: Mesh[] = [], bright: Mesh[] = [], boxes: Mesh[] = [];
  for (const x of xs) for (const [i, dx] of (c.arr("body.phases") as number[]).entries()) {
    const at = x + dx, tube = s < 0 ? bus[i]! : bus[bus.length - 1 - i]!;
    for (const y of ys) { const [a, b] = support(c, at, s * y, z); metal.push(a); brown.push(b); }
    bright.push(k.translate(k.rotate(k.cylinder(chamber, 1.6, { segments: 10 }), [1, 0, 0], Math.PI / 2), [at, s * ys[1] + 0.8, z]), wire(c, [at, tube, zb], [at, s * (ys[0] - 1), z], [at, s * ys[3], z]));
    boxes.push(box(c, bx, by, 0.8, 0.8 + bz, at, s * ys[1] - s * by));
  }
  return [k.part("galvanized", metal), k.part("porcelain", brown), k.part("aluminium_bright", bright), k.part(boxed, boxes)];
}
export const components: GroupModule["components"] = {
  C_busbars: (c) => {
    const k = c.kit, [a, b, z, r, every] = c.arr("body.bus_along") as [number, number, number, number, number], ys = c.arr("body.bus") as number[], n = Math.floor((b - a) / every), first = (a + b - (n - 1) * every) / 2;
    const all = ys.flatMap((y) => Array.from({ length: n }, (_, i) => support(c, first + i * every, y, z)));
    return [k.part("aluminium_bright", ys.map((y) => k.translate(k.rotate(k.cylinder(r, b - a, { segments: 8 }), [0, 1, 0], Math.PI / 2), [a, y, z]))), k.part("galvanized", all.map((s) => s[0])), k.part("porcelain", all.map((s) => s[1]))];
  },
  C_bays: (c) => place(c, c.arr("body.bays"), -1),
  C_lines: (c) => {
    const k = c.kit, xs = c.arr("body.lines") as number[], z = c.arr("body.live")[0]!, last = c.arr("body.apparatus")[3]!, [py, half, ph, t] = c.arr("body.portal") as Four, [ty, high, foot, arm, low, step] = c.arr("body.tower") as [number, number, number, number, number, number], steel: Mesh[] = [], wires: Mesh[] = [];
    for (const x of xs) {
      steel.push(...[-half, half].map((d) => box(c, t, t, 0, ph, x + d, py)), box(c, 2 * half + t, t, ph - t, ph, x, py), k.translate(k.cylinder(foot, high, { radiusTop: foot / 3, segments: 10 }), [x, ty, 0]));
      for (const [i, dx] of (c.arr("body.phases") as number[]).entries()) {
        const up = low + i * step, side = i === 1 ? -1 : 1, end: Vec3 = [x + side * arm, ty, up - 0.2], from: Vec3 = [x + dx, py, ph - t];   // the middle wire hangs on the other side
        steel.push(box(c, arm, 0.2, up, up + 0.25, x + (side * arm) / 2, ty)); wires.push(wire(c, [x + dx, last, z], from, [(from[0] + end[0]) / 2, (py + ty) / 2, (from[2] + end[2]) / 2 - 0.8], end));
      }
    }
    return k.mergeParts([...place(c, xs, 1, "galvanized"), k.part("galvanized", steel), k.part("aluminium_bright", wires)]);
  },
  C_house: (c) => { const [x0, y0, x1, y1, h] = c.arr("body.house") as [number, number, number, number, number]; return c.kit.part("house_pale", box(c, x1 - x0, y1 - y0, 0, h, (x0 + x1) / 2, (y0 + y1) / 2)); },
  C_fence: (c) => { const [x, y, height, every] = c.arr("body.fence") as Four; return c.kit.part("galvanized", railing([[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x, -y, 0]], { height, post: 0.05, every })); },
};
