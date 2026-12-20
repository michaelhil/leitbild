// The room inside the van that lining, partition and furniture share: where its wall, its ceiling and its rear end are. All follow the
// body's skin (lib/body-skin.ts). Right and left are the same; y here is a distance from the middle.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { bodySkin } from "./body-skin.ts";

export interface Room {
  front: number; floor: number;
  /** The rear end: it leans forward with the rear doors higher up. */
  rear: (z: number) => number;
  /** Inner face of the wall, and of the ceiling. */
  wall: (x: number, z: number) => number; ceiling: (x: number, y: number) => number;
  /** The inner face at a place along, from the heights z up the wall, round the cove and to the middle: the same number of points everywhere. */
  section: (x: number, z: number[]) => Vec3[];
  /** The housing of a rear wheel with room to spare: half its length, its inner side, its top. */
  housing: [number, number, number];
}

export function room(c: Pick<Ctx, "p" | "arr">): Room {
  const skin = bodySkin(c), [back, front, belt, floor, top] = c.arr("layout.compartment") as [number, number, number, number, number], inside = c.p("layout.lining"), t = c.p("lining.thickness"), spare = c.p("lining.clear"), sheet = c.p("body.sheet"), frame = c.p("lining.rear_gap");
  const [cy, cz] = c.arr("lining.cove") as Vec2, steps = c.p("lining.cove_steps"), across = c.p("lining.ceiling_steps"), [hx, hy, hz] = c.arr("layout.wheel_housing") as Vec3, gap = c.p("lining.housing_gap");
  const rear = (z: number) => Math.max(back, skin.tail(z) + frame), wall = (x: number, z: number) => Math.min(belt, skin.half(x, z) - inside), ceiling = (x: number, y: number) => Math.min(top, skin.wrap(skin.over(x), y, -sheet)[2] - spare - t);
  // the rear end's lean fades out towards the wheel housing
  const along = (x: number, z: number) => x + Math.max(0, (x + hx + gap) / (back + hx + gap)) * (rear(z) - back);
  return {
    front, floor, rear, wall, ceiling, housing: [hx + gap, hy - gap, hz + gap],
    section: (x, zs) => {
      const z0 = top - cz, up = along(x, z0), over = along(x, top), flat = wall(up, z0) - cy, high = ceiling(over, flat);
      const round = Array.from({ length: steps + 1 }, (_, i): Vec3 => { const a = (Math.PI / 2) * (i / steps), z = z0 + (high - z0) * Math.sin(a); return [along(x, z), flat + cy * Math.cos(a), z]; });
      return [...zs.map((z): Vec3 => [along(x, z), wall(along(x, z), z), z]), ...round, ...Array.from({ length: across }, (_, i): Vec3 => { const y = flat * (1 - (i + 1) / across); return [over, y, ceiling(over, y)]; })];
    },
  };
}
