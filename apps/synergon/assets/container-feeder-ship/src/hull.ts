// The hull: what is above the water with its decks, and what is under it with bulb, skeg and stern tube.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { dry, lines, sectionAt, wet } from "./lib/lines.ts";
import { ahead, at, laid, pair, wide } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_hull(c) {
    const k = c.kit, l = lines(c), [from, to, n, long, high, z] = c.arr("side.openings") as number[], [t, below] = c.arr("side.wing_thick") as number[];
    const [ds, broad, tall, dz] = c.arr("side.door") as number[];
    const openings = [...Array.from({ length: n! }, (_, i) => laid(c, l, k.box(long!, high!, c.p("side.plate")), from! + (to! - from!) * i / (n! - 1), z!)), laid(c, l, k.box(broad!, tall!, c.p("side.plate")), ds!, dz!)];
    const wing = k.loft((c.arr("side.wing") as number[][]).map(([s, up]) => { const q = sectionAt(l, s!), x = s! - l.mid; return [[x, q.edge - t!, q.deck - below!], [x, q.edge, q.deck - below!], [x, q.edge, q.deck + up!], [x, q.edge - t!, q.deck + up!]] as Vec3[]; }));
    return [k.part("hull_blue", dry(k, l, c.arr("hull.steps")[1]), ...pair(k, wing)), k.part("gear_dark", ...pair(k, ...openings))];
  },
  C_hull_under(c) {
    const k = c.kit, [from, to, z, r] = c.arr("skeg.boss") as number[], round = c.p("bulb.round");
    const bulb = k.translate(k.scale(ahead(k, k.revolve(c.arr("bulb.profile") as Vec2[], { segments: round })), [1, c.p("bulb.wide"), c.p("bulb.high")]), at(c, c.p("bulb.from"), 0, c.p("bulb.axis")));
    const boss = k.translate(ahead(k, k.cylinder(r!, to! - from!, { segments: round })), at(c, from!, 0, z!));
    return k.part("hull_red", wet(k, lines(c), c.arr("hull.steps")[0]), bulb, wide(c, c.arr("skeg.outline") as Vec2[], -c.p("skeg.half"), c.p("skeg.half")), boss);
  },
};
