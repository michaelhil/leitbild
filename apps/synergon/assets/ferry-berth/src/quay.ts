// What does not move: the abutment with its bearing seats, the side quay on its piles, the fender panels, bollards, ladders, the machine house and the light masts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { along, bar, block, moved, post, rail, six, sixes, spaced, wide, type Six } from "./lib/plain.ts";

/** Heights are told from the deck's level; the berth's origin lies at mean sea level. */
const raised = (c: Ctx, meshes: Mesh[]) => meshes.map((m) => c.kit.translate(m, [0, 0, c.p("levels.quay")]));
/** A height over the sea, told from the deck's level. */
const sea = (c: Ctx, z: number) => z - c.p("levels.quay");
/** Blocks stated for the left and the middle: those that do not cross the centreline have a mirror on the right. */
const mirrored = (c: Ctx, all: Six[]) => all.flatMap((b) => b[2] > 0 ? [block(c.kit, b), c.kit.mirrorY(block(c.kit, b))] : [block(c.kit, b)]);

export const components: GroupModule["components"] = {
  C_abutment(c) { const half = c.p("abutment.half"); return c.kit.part("concrete", ...raised(c, [wide(c.kit, c.arr("abutment.block") as Vec2[], -half, half)])); },
  C_bearing_seats(c) {
    const k = c.kit, [b0, b1, by, bz, br] = c.arr("abutment.buffer") as number[], half = c.p("abutment.cover_half");
    return [k.part("zinc_grey", ...raised(c, [wide(k, c.arr("abutment.cover") as Vec2[], -half, half), ...mirrored(c, sixes(c, "abutment.seats")), ...mirrored(c, sixes(c, "abutment.guides"))])),
      k.part("rubber_black", ...raised(c, [-1, 1].map((s) => rail(k, [s * by!, bz!], br!, b0!, b1!, c.p("quay.corners")))))];
  },
  C_side_quay(c) {
    const k = c.kit, edge = c.p("quay.edge"), back = c.p("quay.back"), [a, b] = c.arr("quay.span") as Vec2, [bayX, bayY, wallX, wallY] = c.arr("quay.bay") as number[], slab = c.p("quay.slab"), [thick, reach] = c.arr("quay.thick") as Vec2, [kw, kh, kin] = c.arr("quay.kerb") as Vec3, n = c.p("quay.corners");
    const deck = k.translate(k.extrude([[a, edge], [bayX!, edge], [bayX!, bayY!], [wallX!, bayY!], [wallX!, wallY!], [b, wallY!], [b, back], [a, back]], slab), [0, 0, -slab]);
    const [first, last] = c.arr("quay.piles") as Vec2, count = c.p("quay.pile_count"), aside = c.p("quay.raked_aside"), [r, toe] = c.arr("quay.pile") as Vec2, [front, rear] = c.arr("quay.pile_rows") as Vec2, lean = c.p("quay.rake"), low = sea(c, toe), deep = -thick - low;
    const piles = [...spaced(first, last, count).flatMap((x) => [front, rear].map((y): Vec2 => [x, y])), ...(c.arr("quay.bay_piles") as Vec2[])].map((at) => post(k, at, r, low, -slab, n));
    // a pair: one from the back line towards the ferry, one from the front line away from it, beside one another
    const raked = (c.arr("quay.raked") as number[]).flatMap((x) => [k.tubePath([[x - aside, rear, -thick], [x - aside, rear - lean * deep, low]], r, { segments: n }), k.tubePath([[x + aside, front, -thick], [x + aside, front + lean * deep, low]], r, { segments: n })]);
    const pads = (c.arr("quay.raked") as number[]).map((x) => block(k, [x - reach, x + reach, edge, back, -thick, -slab]));
    const outer = Math.min(...(c.arr("panel.at") as number[])), wide2 = c.p("panel.wide") / 2, [drop, stand] = c.arr("panel.lower") as Vec2, downstand = block(k, [outer - wide2, outer + wide2, edge, edge + stand, -slab - drop, -slab]);
    return [k.part("concrete", ...raised(c, [deck, ...pads, downstand])), k.part("zinc_grey", ...raised(c, [...piles, ...raked])), k.part("signal_yellow", ...raised(c, [block(k, [a, bayX!, edge + kin, edge + kin + kw, 0, kh]), block(k, [bayX!, wallX!, bayY! + kin, bayY! + kin + kw, 0, kh]), block(k, [a + kin, a + kin + kw, edge + kin + kw, back - kin - kw, 0, kh]), block(k, [a, b, back - kin - kw, back - kin, 0, kh])]))];
  },
  C_fender_panel(c) {
    const k = c.kit, face = c.p("quay.face"), edge = c.p("quay.edge"), all = c.arr("panel.at") as number[], [low, high] = c.arr("panel.levels") as Vec2, w = c.p("panel.wide") / 2, [t, gap] = c.arr("panel.plates") as Vec2, rows = c.p("panel.plate_rows"), [ex, eh] = c.arr("panel.elements") as Vec2, [under] = c.arr("panel.lower") as Vec2, [lr, lx, foot] = c.arr("panel.legs") as Vec3, n = c.p("panel.corners");
    const [cr, cx, crun, cin, cback, cdown] = c.arr("panel.chain") as number[], sr = c.p("panel.stay"), coupled = c.p("panel.coupled"), quay = c.p("levels.quay");
    const drawn = c.arr("panel.shield") as Vec2[], thick = Math.max(...drawn.map(([d]) => d)), outline = drawn.map(([d, h]): Vec2 => [face + t + d, low + h]), bevel = Math.max(...drawn.filter(([d]) => d === 0).map(([, h]) => Math.min(h, high - low - h))), tall = (high - low - bevel * 2 - (rows + 1) * gap) / rows, behind = face + t + thick;
    const drawnElement = c.arr("panel.element") as Vec2[], deepest = Math.max(...drawnElement.map(([d]) => d)), element = drawnElement.map(([d, h]): Vec2 => [behind + d * (edge - behind) / deepest, quay + h]);
    const steel: Mesh[] = [], black: Mesh[] = [];
    for (const x of all) {
      steel.push(along(k, outline, x - w, x + w), ...[-1, 1].map((s) => post(k, [x + s * lx, face + t + thick / 2], lr, foot, low, n)),
        ...[-1, 1].map((s) => k.tubePath([[x + s * cx!, behind - cback!, high - cdown!], [x + s * (cx! + crun!), edge + cin!, quay + cr!]], cr!, { segments: n })));
      if (x === Math.min(...all)) black.push(...[-1, 1].map((s) => along(k, moved(element, 0, -under), x + s * ex - eh, x + s * ex + eh)));
      black.push(...Array.from({ length: rows }, (_, i) => block(k, [x - w + gap, x + w - gap, face, face + t, low + bevel + gap + i * (tall + gap), low + bevel + (i + 1) * (tall + gap)])), ...[-1, 1].map((s) => along(k, element, x + s * ex - eh, x + s * ex + eh)));
    }
    const outer = [...all].sort((p, q) => p - q).slice(0, coupled);
    steel.push(rail(k, [face + t + thick / 2, high + sr], sr, outer[0]! - w, outer[outer.length - 1]! + w, n));
    return [k.part("zinc_grey", ...steel), k.part("rubber_black", ...black)];
  },
  C_bollard(c) { const k = c.kit, one = k.revolve(c.arr("bollard.shape") as Vec2[], { segments: c.p("quay.corners") }); return k.part("signal_yellow", ...raised(c, (c.arr("bollard.at") as number[]).map((x) => k.translate(one, [x, c.p("bollard.across"), 0])))); },
  C_rescue_ladder(c) {
    const k = c.kit, [half, rr, foot, top] = c.arr("ladder.rails") as number[], [step, rungR] = c.arr("ladder.rungs") as Vec2, y = c.p("quay.edge") - rr! * 2, n = c.p("panel.corners"), a = sea(c, foot!), b = sea(c, top!);
    return k.part("signal_yellow", ...raised(c, (c.arr("ladder.at") as number[]).flatMap((x) => [post(k, [x - half!, y], rr!, a, b, n), post(k, [x + half!, y], rr!, a, b, n), ...Array.from({ length: Math.floor(-a / step) }, (_, i) => rail(k, [y, a + (i + 0.5) * step], rungR, x - half!, x + half!, n))])));
  },
  C_machine_house(c) {
    const k = c.kit, [a, b] = c.arr("house.span") as Vec2, over = c.p("house.eaves");
    return [k.part("wall_grey", ...raised(c, [along(k, c.arr("house.body") as Vec2[], a, b)])), k.part("roof_dark", ...raised(c, [along(k, c.arr("house.roof") as Vec2[], a - over, b + over), block(k, six(c, "house.door"))]))];
  },
  // the arms reach towards the bridge and the quay's front
  C_light_mast(c) {
    const k = c.kit, [r0, r1, high] = c.arr("mast.pole") as Vec3, [fw, ft] = c.arr("mast.foot") as Vec2, [long, ar] = c.arr("mast.arm") as Vec2, n = c.p("quay.corners");
    return k.part("zinc_grey", ...raised(c, (c.arr("mast.at") as Vec2[]).flatMap(([x, y]) => [post(k, [x, y], r0, 0, high, n, r1), block(k, [x - fw / 2, x + fw / 2, y - fw / 2, y + fw / 2, 0, ft]), bar(k, [x, high - ar], ar, y - long, y, n)])));
  },
};
