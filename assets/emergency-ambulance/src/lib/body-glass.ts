// Windscreen and cab windows: dark glass in a black rim, laid on the skin. The sheet is open under the windscreen only; the cab windows are
// drawn on its inside too.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { dense, drawnIn, frame, softRect, type Surface } from "../../../../generator/panels.ts";
import { rounded, type Corner } from "../../../../generator/skin.ts";
import { pane } from "./body-laid.ts";
import type { BodySkin } from "./body-skin.ts";

type Has = Pick<Ctx, "p" | "arr">;
/** Where along the profile the skin's middle passes a height, between two of its corners. */
export function level(skin: BodySkin, z: number, from: number, to: number): number { let a = skin.mark(from), b = skin.mark(to); for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (skin.point(m).p[1] > z) a = m; else b = m; } return a; }
/** The windscreen's upper and lower edge as metres along the profile. */
export const screen = (c: Has, skin: BodySkin): Vec2 => { const [z, foot] = c.arr("body.windscreen") as Vec2; return [level(skin, z, 2, 4), skin.mark(4) - foot]; };

export function glass(c: Has, skin: BodySkin): { dark: Mesh[]; rim: Mesh[] } {
  const e = c.p("body.profile_ease"), [under, rim, out] = c.arr("body.glass_depth") as [number, number, number], [across, along, few, apart, close] = c.arr("body.glass_grid") as [number, number, number, number, number], wide = c.p("body.screen_rim"), inside = c.p("body.sheet"), [more, turn, long, deep] = c.arr("body.glass_inside") as [number, number, number, number], front: Surface = (q, u, d) => skin.wrap(u, q, d);
  // [along the profile, half width] above and below, with round corners: seen from the front
  const shield = (u0: number, h0: number, u1: number, h1: number, r: number) => rounded([[-h0, u0, r], [h0, u0, r], [h1, u1, r], [-h1, u1, r]], true, 0), [, , h0, h1, r] = c.arr("body.windscreen") as [number, number, number, number, number], [top, foot] = screen(c, skin), sheet = shield(top, h0, foot, h1, r);
  const [c0, c1, w0, w1, cr] = c.arr("body.cowl") as [number, number, number, number, number], band = dense(drawnIn(sheet, wide / 3), along), cowl = pane(shield(foot + c0, w0, skin.mark(4) + c1, w1, cr), front, under, out, across, close, e);
  const sides = ([1, -1] as const).map((sign) => ({ dark: (c.arr("body.cab_glass") as unknown as Corner[][]).flatMap((o) => [pane(rounded(o, true, 0), skin.side(sign), under, out, few, apart, e), pane(drawnIn(rounded(o, true, 0, turn), -more), skin.side(sign), -inside, -inside - deep, 2, long, e)]), rim: pane(rounded(c.arr("body.cab_rim") as unknown as Corner[], true, 0), skin.side(sign), under, rim, few, apart, e) }));
  return { dark: [pane(sheet, front, under, out, across, along, e), ...sides.flatMap((s) => s.dark)], rim: [frame(drawnIn(band, -wide), band, front, under, rim), cowl, ...sides.map((s) => s.rim)] };
}
