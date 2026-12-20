// The blue lights: a bar across the roof in front and one behind, and small lamps in the grille, on the wings and on the rear corners. What lights up is
// told apart by group, each drawn on the left; the trays and housings are one piece.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { panel, softRect, type Surface } from "../../../../generator/panels.ts";
import type { BodySkin } from "./body-skin.ts";
import { both, of, range, tile, type Level } from "./trim-fit.ts";

export type Group = "front" | "grille" | "wing" | "rear";
export function blueLights(c: Ctx, skin: BodySkin, front: Level): { housings: Part[]; lit: Record<Group, Mesh[]> } {
  const k = c.kit, { n, a, l } = of(c, "blue"), lit: Record<Group, Mesh[]> = { front: [], grille: [], wing: [], rear: [] }, dark: Mesh[] = [], b = n("edge"), r3 = n("round_steps");
  const [half, deep, high, round, tray] = a("bar") as [number, number, number, number, number], split = a("bar_split"), [fy, wide, long, spread] = a("bar_feet") as [number, number, number, number], inset = n("inset");
  const roof = (x: number, y: number) => { let u = skin.over(x), p = skin.wrap(u, y, 0); for (let i = 0; i < 3; i++) { u += x - p[0]; p = skin.wrap(u, y, 0); } return p[2]; };
  for (const [at, [x, top]] of (l("bars_at") as [number, number][]).entries()) {
    // two feet on the roof with air between them, a dark tray, on it blue hoods with narrow gaps over a dark core, which closes the middle
    const low = top - high, rim = low + tray, hood = (y0: number, y1: number, out: number) => k.place(k.extrude(softRect(-deep / 2, y0, deep / 2, y1, [0, 0, out, out], r3), top - rim, { bevelTop: b, crease: n("hood_crease") }), [x, 0, rim]);
    dark.push(k.place(k.extrude(softRect(-deep / 2 + inset, -half + inset, deep / 2 - inset, half - inset, round - inset, r3), tray), [x, 0, low]), both(k, lattice(1, 1, (i, j, s) => { const g = s ? 1 : spread, p = x + ((j ? 1 : -1) * long * g) / 2, y = fy + ((i ? 1 : -1) * wide * g) / 2; return [p, y, s ? low + inset : roof(p, y) + n("lift")]; })));
    // the dark core shows in the middle and in the gaps between the hoods; it is drawn only there, so that the hoods, which light, stay apart from it,
    // and at its top it widens into the hoods' broken edges as far as they leave room
    const core = (y0: number, y1: number) => k.loft(([[rim - inset, 0], [top - b, 0], [top - inset, b - inset]] as Vec2[]).map(([z, o]): Vec3[] => [[x - deep / 2 + inset, y0 - o, z], [x + deep / 2 - inset, y0 - o, z], [x + deep / 2 - inset, y1 + o, z], [x - deep / 2 + inset, y1 + o, z]]));
    dark.push(core(-split[0]! * half, split[0]! * half), both(k, ...range(split.length - 2).map((i) => core(split[i + 1]! * half - n("gap"), split[i + 1]! * half))));
    range(split.length - 1).forEach((i) => lit[at ? "rear" : "front"].push(hood(split[i]! * half, split[i + 1]! * half - (i === split.length - 2 ? 0 : n("gap")), i === split.length - 2 ? round : 0)));
  }
  // a small lamp: dark housing, three blue lenses on it
  const [w, h, r, d0, d1, tiles] = a("small") as [number, number, number, number, number, number], small = (group: Group, at: Surface, s: number, z: number, from: number) => {
    dark.push(both(k, panel(softRect(s - w / 2, z - h / 2, s + w / 2, z + h / 2, r, 2), at, from, from + d0, { bevel: inset / 2 })));
    const p = (w - r) / tiles, q = n("gap") / 2; range(tiles).forEach((i) => { const m = s - (w - r) / 2 + p * (i + 1 / 2); lit[group].push(tile(at, [m - p / 2 + q, m + p / 2 - q], [z - (h - r) / 2, z + (h - r) / 2], from + d0 + c.p("trim.seat"), from + d1, b / 2)); });
  };
  const [gs, gz, go] = a("in_grille") as [number, number, number], [wx, wz] = a("on_wing") as [number, number], [ry, rz] = a("on_rear") as [number, number];
  small("grille", front.at, gs, gz, go); small("wing", skin.side(1), wx, wz, n("lift"));
  small("rear", (p, q, d) => skin.back(ry + (q - rz), rz + (p - ry), d), ry, rz, n("lift"));
  return { housings: [k.part("trim_dark", ...dark)], lit };
}
