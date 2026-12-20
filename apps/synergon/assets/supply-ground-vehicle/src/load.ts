// What it carries: a pallet with boxes, two water tanks, two pallets stacked higher. Each is drawn from the middle of its underside.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { pierced } from "../../../generator/skin.ts";
import { about, ahead } from "./lib/plain.ts";
import { cardboard } from "./lib/used.ts";

const STRAP = "strap_grey";
const three = (half: number) => [-half, 0, half];

/** Boards below, nine blocks, boards across them, boards on top. */
function pallet(c: Ctx): Mesh[] {
  const k = c.kit, [long, across, high] = c.arr("pallet.size") as Vec3, [t, w] = c.arr("pallet.board") as Vec2, n = c.p("pallet.boards"), edge = c.p("fine.edge"), block = high - 3 * t, xs = three((long - w) / 2), ys = three((across - w) / 2);
  return [...xs.map((x) => about(k, [x, 0, t / 2], [w, across, t], edge)), ...xs.flatMap((x) => ys.map((y) => about(k, [x, y, t + block / 2], [w, w, block]))), ...ys.map((y) => about(k, [0, y, high - t - t / 2], [long, w, t], edge)),
    ...Array.from({ length: n }, (_, i) => about(k, [(i / (n - 1) - 0.5) * (long - w), 0, high - t / 2], [w, across, t], edge))];
}
/** Two bands round what is `across` wide, from `low` up to `top`. */
function straps(c: Ctx, across: number, low: number, top: number, corner: number): Mesh[] {
  const k = c.kit, [at, w, t] = c.arr("load.strap") as Vec3, [steps] = c.arr("fine.corners") as Vec2, inner = k.roundedRectOutline(across, top - low, corner, steps), band = ahead(k, pierced(k, k.offsetOutline(inner, -t), [inner], w));
  return [-at, at].map((x) => k.translate(band, [x - w / 2, 0, (low + top) / 2]));
}
/** Two of them on the deck, one behind the other. */
const two = (c: Ctx, all: Mesh[]): Mesh[] => { const x = c.p("load.apart") / 2; return [-x, x].flatMap((d) => all.map((m) => c.kit.translate(m, [d, 0, 0]))); };

function stack(c: Ctx, layers: number, set: (all: Mesh[]) => Mesh[]): Part[] {
  const k = c.kit, [long, across, high] = c.arr("boxes.size") as Vec3, gap = c.p("boxes.gap"), [, , base] = c.arr("pallet.size") as Vec3, edge = c.p("fine.edge"), low = (c.arr("load.strap") as number[])[3]!;
  const boxes = Array.from({ length: layers }, (_, i) => [-1, 1].flatMap((x) => [-1, 1].map((y) => { const size: Vec3 = [long - gap, across - gap, high], middle: Vec3 = [(x * long) / 2, (y * across) / 2, base + (i + 1 / 2) * high]; return cardboard(about(k, middle, size, 3 * edge), middle, size, i % 2 ? x : -x); }))).flat();
  return [k.part("pallet_wood", ...set(pallet(c))), k.part("carton", ...set(boxes)), k.part(STRAP, ...set(straps(c, 2 * across, low, base + layers * high, edge)))];
}
const one = (c: Ctx): Part[] => stack(c, (c.arr("boxes.layers") as Vec2)[0], (all) => all);
const full = (c: Ctx): Part[] => stack(c, (c.arr("boxes.layers") as Vec2)[1], (all) => two(c, all));

function water(c: Ctx): Part[] {
  const k = c.kit, [long, across, high] = c.arr("tank.size") as Vec3, [corner, steps] = c.arr("tank.corner") as Vec2, [r, h] = c.arr("tank.lid") as Vec2, [, , round] = c.arr("fine.corners") as Vec3, edge = c.p("fine.edge");
  const lid = k.translate(k.cylinder(r, h + edge, { segments: round, bevel: 2 * edge }), [0, across / 4, high - edge]);
  return [k.part("tank_milky", ...two(c, [softBox(long, across, high, corner, steps)])), k.part(STRAP, ...two(c, [lid, ...straps(c, across, (c.arr("load.strap") as Vec3)[2], high, corner)]))];
}

export const components: GroupModule["components"] = { C_load_pallet: one, C_load_rough: water, C_load_full: full };
