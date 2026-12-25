// The signal: a post behind the box, a head with a black board and two lamp housings, and the two red lamps.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { hex } from "../../../generator/skin.ts";
import { block, ring, rod, upright } from "./lib/shapes.ts";

/** Where the head is: the post's place along the box, the board's back and front, its lower and upper edge. */
const head = (c: Ctx) => { const [wide, high, thick] = c.arr("head.board") as [number, number, number], x = c.p("post.x"), back = c.p("head.off"), low = c.p("head.under") - c.p("arm.height"); return { x, wide, back, front: back + thick, low, high: low + high, middle: low + high / 2 }; };
/** A lamp: `side` is 1 for the one on the left of somebody who faces the head. */
const lamp = (side: number) => (c: Ctx) => { const k = c.kit, h = head(c), deep = (c.arr("head.housing") as number[])[1]!, y = h.front + deep; return k.part("lens_red", rod(k, c.p("head.lens") / 2, y, y + c.p("head.glass"), h.x + side * c.p("head.spacing") / 2, h.middle, c.p("round.big"))); };

export const components: GroupModule["components"] = {
  // A round tube on a foot plate with four nuts, closed at the top.
  C_signal_post(c) {
    const k = c.kit, r = c.p("post.d") / 2, x = c.p("post.x"), low = -c.p("arm.height"), [across, thick] = c.arr("post.foot") as [number, number], [flats, high, off] = c.arr("post.nuts") as [number, number, number], top = c.p("post.top"), big = c.p("round.big"), wall = c.p("post.wall");
    const nuts = [-1, 1].flatMap((a) => [-1, 1].map((b) => k.translate(hex(k, flats, high), [x + a * (across / 2 - off), b * (across / 2 - off), low + thick])));
    return [k.part("post_yellow", k.translate(k.tube(r, r - wall, top - wall - low - thick, { segments: big }), [x, 0, low + thick]), upright(k, r, x, 0, top - wall, top, big)), k.part("galvanized", block(k, [x - across / 2, x + across / 2, -across / 2, across / 2, low, low + thick])), k.part("fastener", nuts)];
  },
  // A black board with a white edge, two saddles that sit on the post, and a housing with a hood for each lamp.
  C_signal_head(c) {
    const k = c.kit, h = head(c), edge = c.p("head.edge"), [half, tall, from] = c.arr("head.saddle") as [number, number, number], [across, deep] = c.arr("head.housing") as [number, number], [wall, long] = c.arr("head.visor") as [number, number], big = c.p("round.big");
    const x0 = h.x - h.wide / 2, x1 = h.x + h.wide / 2, r = c.p("post.d") / 2, glass = c.p("head.glass");
    const white = [block(k, [x0, x1, h.back, h.front, h.low, h.low + edge]), block(k, [x0, x1, h.back, h.front, h.high - edge, h.high]), block(k, [x0, x0 + edge, h.back, h.front, h.low + edge, h.high - edge]), block(k, [x1 - edge, x1, h.back, h.front, h.low + edge, h.high - edge])];
    const saddles = [h.low + from, h.high - from - tall].map((z) => block(k, [h.x - half, h.x + half, r, h.back, z, z + tall]));
    const lamps: Mesh[] = [-1, 1].flatMap((s) => { const x = h.x + s * c.p("head.spacing") / 2, y = h.front + deep; return [rod(k, across / 2, h.front, y, x, h.middle, big), ring(k, across / 2 + wall, across / 2, y, y + glass + long, x, h.middle, big)]; });
    return [k.part("board_black", block(k, [x0 + edge, x1 - edge, h.back, h.front, h.low + edge, h.high - edge]), lamps), k.part("edge_white", white), k.part("galvanized", saddles)];
  },
  C_stop_lamp_left: lamp(1),
  C_stop_lamp_right: lamp(-1),
};
