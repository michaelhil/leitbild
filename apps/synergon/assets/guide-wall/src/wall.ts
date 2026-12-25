// One length of the guide wall: a concrete deck on piles, fender panels towards the ship, and what stands on the deck. The next length begins where this one ends.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar, block, panel, post, rail, spaced } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_piles(c) {
    const k = c.kit, [r, toe] = c.arr("piles.pile") as Vec2, under = (c.arr("deck.levels") as Vec2)[0], n = c.p("piles.corners"), [back, front] = c.arr("piles.rows") as Vec2, [x, aside, lean] = c.arr("piles.raked") as Vec3, head = (c.arr("deck.thicker") as Vec2)[1], reach = lean * (head - toe);
    const upright = (c.arr("piles.at") as number[]).flatMap((p) => [back, front].map((y) => post(k, [p, y], r, toe, under, n)));
    // a raking pair, passing one another: one leans towards the ship and is pulled when a ship pushes, one leans away and is pressed. The deck is thicker over them.
    const leaning = (at: number, foot: number, up: number) => k.loft([[foot, toe], [up, head]].map(([y, z]) => k.circleOutline(r, n).map(([p, q]): Vec3 => [at + p, y! + q, z!])));
    const raked = [leaning(x - aside, back + reach, back), leaning(x + aside, front - reach, front)];
    return k.part("pile_steel", ...upright, ...raked);
  },
  C_deck(c) {
    const k = c.kit, long = c.p("deck.long"), gap = c.p("deck.joint") / 2, [back, front] = c.arr("deck.across") as Vec2, [low, high] = c.arr("deck.levels") as Vec2, [kw, kh] = c.arr("deck.kerb") as Vec2, edge = c.p("deck.edge"), [aside, under] = c.arr("deck.thicker") as Vec2, mid = (c.arr("piles.raked") as Vec3)[0];
    return [k.part("concrete", block(k, [gap, long - gap, back, front, low, high], edge), block(k, [mid - aside, mid + aside, back, front, under, low])), k.part("signal_yellow", block(k, [gap, long - gap, front - kw, front, high, high + kh]), block(k, [gap, long - gap, back, back + kw, high, high + kh]))];
  },
  C_fender_panels(c) {
    const k = c.kit, front = (c.arr("deck.across") as Vec2)[1], steel: Mesh[] = [], black: Mesh[] = [];
    for (const x of c.arr("panel.at") as number[]) { const one = panel(c, x, c.p("panel.face"), front); steel.push(...one.steel); black.push(...one.black); }
    return [k.part("zinc_grey", ...steel), k.part("rubber_black", ...black)];
  },
  C_bollard(c) { const k = c.kit, [x, y] = c.arr("bollard.at") as Vec2; return k.part("signal_yellow", k.translate(k.revolve(c.arr("bollard.shape") as Vec2[], { segments: c.p("piles.corners") }), [x, y, (c.arr("deck.levels") as Vec2)[1]])); },
  C_railing(c) {
    const k = c.kit, deck = (c.arr("deck.levels") as Vec2)[1], [y, end] = c.arr("railing.at") as Vec2, [r, high, middle] = c.arr("railing.tube") as Vec3, n = c.p("railing.corners"), long = c.p("deck.long");
    return k.part("zinc_grey", ...spaced(end, long - end, c.p("railing.posts")).map((x) => post(k, [x, y], r, deck, deck + high - r, n)), ...[high - r, middle].map((z) => rail(k, [y, deck + z], r, end - r, long - end + r, n)));
  },
  C_rescue_ladder(c) {
    const k = c.kit, [x, half, r, out] = c.arr("ladder.at") as number[], [foot, top, step, rung] = c.arr("ladder.up") as number[], front = (c.arr("deck.across") as Vec2)[1], y = front + out!, n = c.p("railing.corners"), [low, deck] = c.arr("deck.levels") as Vec2;
    const holds = [low + r! * 4, deck - r! * 4].flatMap((z) => [-1, 1].map((s) => block(k, [x! + s * half! - r!, x! + s * half! + r!, front, y, z - r!, z + r!])));
    return k.part("signal_yellow", ...[-1, 1].map((s) => post(k, [x! + s * half!, y], r!, foot!, top!, n)), ...spaced(foot! + step! / 2, deck - step! / 2, Math.round((deck - foot!) / step!)).map((z) => rail(k, [y, z], rung!, x! - half!, x! + half!, n)), ...holds);
  },
};
