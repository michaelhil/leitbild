// Handrails on every deck of src/access.ts, set a little inside its edge.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { tower } from "./access.ts";
import { beam, handrail, slab } from "./lib/steel.ts";

export const components: GroupModule["components"] = {
  C_handrails: (c) => {
    const { kit: k } = c, size = c.arr("handrail.size") as number[], [high, knee, t] = size as [number, number, number], i = c.p("handrail.inset"), out: Mesh[] = [], rail = (...line: Vec3[]) => { out.push(...handrail(k, line, size)); };
    // the girder's walkway: its outer edge, open where the bridge comes in
    const [gx0, gx1, gy0, gy1, , gz] = c.arr("walk.girder") as number[], [bx0, bx1, by0, by1] = c.arr("walk.bridge") as number[];
    const down = (c.arr("trolley.ladders") as number[][])[0]![0]!, gap = c.p("handrail.open");      // open too at the ladder to the trolley
    rail([gx0! + i, c.p("handrail.rear"), gz!], [gx0! + i, gy0! + i, gz!], [bx0! + i, gy0! + i, gz!], [bx0! + i, by0! + i, gz!]); rail([bx1! - i, by0! + i, gz!], [bx1! - i, by1! + i, gz!], [down - gap, gy0! + i, gz!]); rail([down + gap, gy0! + i, gz!], [gx1! - i, gy0! + i, gz!], [gx1! - i, gy1! - i, gz!]);
    // the walkway on the tie: both edges, the outer one open where the stair tower joins
    const [tx0, tx1, ty0, ty1, , tz] = c.arr("walk.tie") as number[];
    rail([tx0! + i, ty1! - i, tz!], [tx1! - i, ty1! - i, tz!]); rail([tx0! + i, ty0! + i, tz!], [bx0! - i, ty0! + i, tz!]); rail([bx1! + i, ty0! + i, tz!], [tx1! - i, ty0! + i, tz!]);
    // the stair tower: round each landing's outer end, and along both sides of each flight
    const { landings, flights, y, wide } = tower(c), joined = [tz!, gz!];
    for (const l of landings) {
      const end = l.water ? l.x[1] - i : l.x[0] + i, clear = i + (c.arr("stairs.stringer") as Vec2)[1] / 2, start = l.water ? l.x[0] + clear : l.x[1] - clear, open = joined.some((z) => Math.abs(z - l.z) < t);
      rail([start, y[0] + i, l.z], [end, y[0] + i, l.z], [end, y[1] - i, l.z], ...(open ? [] : [[start, y[1] - i, l.z] as Vec3]));
    }
    for (const f of flights) for (const s of [1, -1]) {
      const yy = f.y + (s * (wide - t)) / 2;
      for (const h of [high - t, knee]) out.push(beam(k, [f.from, yy, f.z0 + h], [f.to, yy, f.z1 + h], t, t));
      const x = (f.from + f.to) / 2, steep = Math.abs((f.z1 - f.z0) / (f.to - f.from)), z = (f.z0 + f.z1) / 2 + (steep * t) / 2 + ((c.arr("stairs.stringer") as Vec2)[1] / 2) * (Math.hypot(1, steep) - 1); out.push(slab(k, [x - t / 2, x + t / 2], [yy - t / 2, yy + t / 2], [z, (f.z0 + f.z1) / 2 + high]));
    }
    return k.part("rail_orange", ...out);
  },
  C_boom_handrails: (c) => {
    const [x0, x1, y0, y1, , z] = c.arr("walk.boom") as number[], i = c.p("handrail.inset");
    return c.kit.part("rail_orange", ...handrail(c.kit, [[x0! + i, y1! - i, z!], [x0! + i, y0! + i, z!], [x1! - i, y0! + i, z!], [x1! - i, y1! - i, z!]], c.arr("handrail.size") as number[]));
  },
};
