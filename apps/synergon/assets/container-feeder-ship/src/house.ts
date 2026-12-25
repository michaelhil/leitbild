// The tower with its windows, the wheelhouse with its wings, the funnel.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { at, block, blocks, pair, posts, sixes, wide, type Six } from "./lib/plain.ts";

/** A ring of four walls round a plan, between two heights. */
const walls = (c: Ctx, [a, b, p, q]: number[], low: number, high: number, t: number): Mesh[] =>
  ([[a!, b!, q! - t, q!, low, high], [a!, b!, p!, p! + t, low, high], [a!, a! + t, p! + t, q! - t, low, high], [b! - t, b!, p! + t, q! - t, low, high]] as Six[]).map((s) => block(c, s));

export const components: GroupModule["components"] = {
  C_house(c) {
    const k = c.kit, [tower] = sixes(c, "house.blocks"), [a, b, p, q, low] = tower!, [out, high] = c.arr("house.ledge") as number[], [wide, tall, sill, proud] = c.arr("house.window") as number[];
    const tiers = c.arr("house.tiers") as number[], decks = [low, ...tiers];
    const ledges = tiers.map((z) => block(c, [a - out!, b + out!, p - out!, q + out!, z - high!, z]));
    const front = decks.flatMap((z) => (c.arr("house.front") as number[]).map((y) => block(c, [b, b + proud!, y - wide! / 2, y + wide! / 2, z + sill!, z + sill! + tall!])));
    const side = decks.flatMap((z) => (c.arr("house.side") as number[]).flatMap((s) => pair(k, block(c, [s - wide! / 2, s + wide! / 2, q, q + proud!, z + sill!, z + sill! + tall!]))));
    return [k.part("paint_white", ...blocks(c, "house.blocks"), ...ledges), k.part("glass_dark", ...front, ...side)];
  },
  C_wheelhouse(c) {
    const k = c.kit, room = c.arr("wheel.room") as number[], [a, b, p, q] = room, [floor, sill, head, ceiling, roof] = c.arr("wheel.levels") as number[], t = c.p("wheel.wall"), w = c.p("wheel.post"), e = c.p("wheel.eaves"), lean = (head! - sill!) * Math.tan(c.p("wheel.rake")), [lip, drop, over] = c.arr("wheel.fascia") as number[];
    const [deck, wing] = sixes(c, "wheel.floor"), [wa, wb, wp, wq] = wing!, rail = floor! + c.p("wheel.bulwark");
    const bulwark = pair(k, block(c, [wb - t, wb, wp, wq, floor!, rail]), block(c, [wa, wb - t, wq - t, wq, floor!, rail]), block(c, [wa, wa + t, wp, wq - t, floor!, rail]));
    // the front leans outward from the sill up, so that the sky does not mirror in it
    const leaning = (from: number, to: number, y0: number, y1: number) => wide(c, [[from, sill!], [to, sill!], [to + lean, head!], [from + lean, head!]], y0, y1);
    const frontPosts = (c.arr("wheel.posts_front") as number[]).map((y) => leaning(b! - t, b!, y - w / 2, y + w / 2));
    const sidePosts = (c.arr("wheel.posts_side") as number[]).flatMap((s) => pair(k, block(c, [s - w / 2, s + w / 2, q! - t, q!, sill!, head!])));
    const corners = pair(k, leaning(b! - t, b!, q! - t, q!));
    const back = block(c, [a!, a! + t, p!, q!, sill!, head!]);
    const [aft, fore, thick] = c.arr("wheel.braces") as number[], plate = k.rotate(k.extrude(c.arr("wheel.brace") as Vec2[], thick!), [1, 1, 1], 2 * Math.PI / 3), braces = pair(k, ...[aft!, fore!].map((s) => k.translate(plate, at(c, s, 0, 0))));
    const lining = t * 0.5 * 0.5;
    const glass = [leaning(b! - t * 0.5, b! - t * 0.5 + lining, p! + t, q! - t), ...pair(k, wide(c, [[a! + t, sill!], [b! - t, sill!], [b! - t + lean, head!], [a! + t, head!]], q! - t * 0.5, q! - t * 0.5 + lining))];
    const top: Six = [a! - e, b! + lean + e, p! - e, q! + e, ceiling!, roof!];
    return [
      k.part("paint_white", block(c, deck!), ...pair(k, block(c, wing!)), ...bulwark, ...walls(c, room, floor!, sill!, t), ...walls(c, [a!, b! + lean, p!, q!], head!, ceiling!, t), block(c, top), ...frontPosts, ...sidePosts, ...corners, back, ...braces),
      k.part("hull_blue", ...walls(c, [top[0] - over!, top[1] + over!, top[2] - over!, top[3] + over!], ceiling! - drop!, roof! + lip!, over!)),
      k.part("glass_clear", ...glass),
      // floor, after wall and ceiling inside are dark: from outside the windows read as a dark band, and nothing white mirrors in them from inside
      k.part("gear_dark", block(c, [a! + t, b! - t, p! + t, q! - t, floor!, floor! + lining]), block(c, [a! + t, a! + t + lining, p! + t, q! - t, floor!, ceiling!]), block(c, [a! + t, b! + lean - t, p! + t, q! - t, ceiling! - lining, ceiling!])),
    ];
  },
  C_funnel: (c) => [c.kit.part("make_yellow", ...blocks(c, "funnel.blocks", c.p("funnel.bevel"))), c.kit.part("gear_dark", ...blocks(c, "funnel.top", c.p("funnel.bevel")), ...blocks(c, "funnel.band", c.p("funnel.bevel")), ...posts(c, "funnel.pipes", c.p("funnel.round")))],
};
