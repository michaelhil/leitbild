// The blue lights: a bar across the roof in front and one behind, and small lamps in the grille, on the wings and on the rear corners.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { panel, softRect, type Surface } from "../../../../generator/panels.ts";
import type { BodySkin } from "./body-skin.ts";
import { block, both, of, range, tile, type Level } from "./trim-fit.ts";

export function blueLights(c: Ctx, skin: BodySkin, front: Level): Part[] {
  const k = c.kit, { n, a, l } = of(c, "blue"), blue: Mesh[] = [], dark: Mesh[] = [], b = n("edge"), r3 = n("round_steps");
  const [half, deep, high, round, tray] = a("bar") as [number, number, number, number, number], split = a("bar_split"), [fy, wide, long, spread] = a("bar_feet") as [number, number, number, number], inset = n("inset");
  const roof = (x: number, y: number) => { let u = skin.over(x), p = skin.wrap(u, y, 0); for (let i = 0; i < 3; i++) { u += x - p[0]; p = skin.wrap(u, y, 0); } return p[2]; };
  for (const [x, top] of l("bars_at") as [number, number][]) {
    // two feet on the roof with air between them, a dark tray, on it blue hoods with narrow gaps over a dark core, which closes the middle
    const low = top - high, rim = low + tray, hood = (y0: number, y1: number, out: number) => k.place(k.extrude(softRect(-deep / 2, y0, deep / 2, y1, [0, 0, out, out], r3), top - rim, { bevelTop: b, crease: n("hood_crease") }), [x, 0, rim]);
    dark.push(k.place(k.extrude(softRect(-deep / 2 + inset, -half + inset, deep / 2 - inset, half - inset, round - inset, r3), tray), [x, 0, low]), both(k, lattice(1, 1, (i, j, s) => { const g = s ? 1 : spread, p = x + ((j ? 1 : -1) * long * g) / 2, y = fy + ((i ? 1 : -1) * wide * g) / 2; return [p, y, s ? low + inset : roof(p, y) + n("lift")]; })));
    dark.push(block(k, [x - deep / 2 + inset, x + deep / 2 - inset], [-half + round, half - round], [rim - inset, top - inset]));
    range(split.length - 1).forEach((i) => blue.push(both(k, hood(split[i]! * half, split[i + 1]! * half - (i === split.length - 2 ? 0 : n("gap")), i === split.length - 2 ? round : 0))));
  }
  // a small lamp: dark housing, three blue lenses
  const [w, h, r, d0, d1, tiles] = a("small") as [number, number, number, number, number, number], small = (at: Surface, s: number, z: number, from: number) => {
    dark.push(both(k, panel(softRect(s - w / 2, z - h / 2, s + w / 2, z + h / 2, r, 2), at, from, from + d0, { bevel: inset / 2 })));
    const p = (w - r) / tiles, q = n("gap") / 2; range(tiles).forEach((i) => { const m = s - (w - r) / 2 + p * (i + 1 / 2); blue.push(both(k, tile(at, [m - p / 2 + q, m + p / 2 - q], [z - (h - r) / 2, z + (h - r) / 2], from + d0 / 2, from + d1, b / 2))); });
  };
  const [gs, gz, go] = a("in_grille") as [number, number, number], [wx, wz] = a("on_wing") as [number, number], [ry, rz] = a("on_rear") as [number, number];
  small(front.at, gs, gz, go); small(skin.side(1), wx, wz, n("lift"));
  small((p, q, d) => skin.back(ry + (q - rz), rz + (p - ry), d), ry, rz, n("lift"));
  return [k.part("trim_dark", ...dark), k.part("lamp_blue", ...blue)];
}
