// The ground of the station with holes where its large houses stand, its roads, and the smaller houses as blocks. Numbers: params/ground.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, type Paint } from "../../../generator/building.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

type Four = [number, number, number, number];
const lists = <T>(c: Ctx, name: string) => c.arr(name) as unknown as T[];
const over = (p: Four, z0: number, z1: number, m: string | null): Paint => [m, p[0], p[1], z0, p[2], p[3], z1];

export const components: GroupModule["components"] = {
  C_ground: (c) => {
    const land = c.arr("ground.land") as Four, sea = c.arr("ground.sea") as Four, [top, deep, water, soil] = c.arr("ground.level") as Four, half = c.p("road.wide") / 2, [w, s, e, n] = c.arr("ground.reactor") as Four;
    const holes: Four[] = [...c.arr("ground.units").map((x: number): Four => [x + w, s, x + e, n]), ...lists<Four>(c, "ground.halls"), c.arr("ground.control") as Four];
    const roads = [...lists<Vec3>(c, "road.along").map(([y, a, b]): Four => [a, y - half, b, y + half]), ...lists<Vec3>(c, "road.across").map(([x, a, b]): Four => [x - half, a, x + half, b])];
    return blocks([over(land, deep, top - soil, "rock"), over(land, top - soil, top, "grass"), over(sea, deep, water, "water"), ...lists<Four>(c, "ground.gravel").map((g) => over(g, top - soil, top, "gravel")),
      ...roads.map((r) => over(r, top - soil, top, "road")), ...holes.map((h) => over(h, deep, top, null))]);
  },
  C_links: (c) => {
    const [half, low, high, s, n, east] = c.arr("link.steam") as [number, number, number, number, number, number], [bh, bl, bt, from, to, y] = c.arr("link.bridge") as [number, number, number, number, number, number];
    return blocks([...c.arr("ground.units").map((x: number) => over([x + east - half, s, x + east + half, n], low, high, "face_metal")), ...[-1, 1].map((d) => over([Math.min(d * from, d * to), y - bh, Math.max(d * from, d * to), y + bh], bl, bt, "face_metal"))]);
  },
  C_transformers: (c) => {
    const [dx, south, wide, deep, high, t] = c.arr("transformer.cell") as [number, number, number, number, number, number], [l, w, h] = c.arr("transformer.body") as Vec3, top = c.arr("ground.level")[0]!;
    return blocks(c.arr("ground.units").flatMap((u: number): Paint[] => {
      const x = u + dx - wide / 2, m = x + wide / 2, y = south + deep / 2;
      return [over([x - t, south, x + wide + t, south + deep + t], top, high, "house_pale"), over([x, south, x + wide, south + deep], top, high, null), over([m - l / 2, y - w / 2, m + l / 2, y + w / 2], top, h, "transformer")];
    }));
  },
  C_houses: (c) => {
    const [wide, up] = c.arr("plain.rim") as Vec2, deep = c.arr("ground.level")[1]!;
    return blocks(lists<[number, number, number, number, number]>(c, "plain.houses").flatMap(([x0, y0, x1, y1, h]): Paint[] => [over([x0, y0, x1, y1], y0 < c.arr("ground.land")[1]! ? deep : -0.5, h, "house_pale"),
      over([x0 + wide, y0 + wide, x1 - wide, y1 - wide], h - up, h, null), over([x0 + wide, y0 + wide, x1 - wide, y1 - wide], h - up - 0.05, h - up, "roof_grey")]));
  },
  C_tanks: (c) => { const k = c.kit; return k.part("tank_pale", ...lists<Four>(c, "plain.tanks").map(([x, y, r, h]) => k.translate(k.revolve([[0, -0.5], [r, -0.5], [r, h * 0.92], [0, h]], { segments: 36 }), [x, y, 0]))); },
};
