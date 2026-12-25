// The window, as a thing one sees: a ball between two walls. Below it a piece of the hottest steel, whose pale skin goes bare when there is too little oxygen; above it the narrow way into
// the fuel, which slag closes when there is too much. Behind the cut, and no part of the station. Sizes: params/window.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar, lathe, slab, SMALL, upright, wide, word } from "./lib/shapes.ts";

/** A plate for a word with its middle at x; `left` of a place when it has to end there. */
const plateFor = (c: Ctx, text: string, at: number, z: number, left = false): [Mesh, Mesh[]] => { const [, y0, y1, more, h] = c.arr("window.words") as number[], size = c.p("letters.names"), w = wide(c, text, size) / 2 + more!, x = left ? at - w : at; return [slab(c.kit, [x - w, y0!, z - h!], [x + w, y1!, z + h!]), word(c, text, x, y0!, z, size)]; };
/** The five pieces of the skin share a net of tiles, mixed so that each piece lies all over the steel. */
const tiles = (c: Ctx, piece: number): Vec2[] => {
  const [nx, nz] = c.arr("skin.net") as Vec2, [dx, dz] = c.arr("skin.tile") as Vec2, [, , , z0, z1] = c.arr("steel.block") as number[], out: Vec2[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if ((2 * i + 3 * j + (i * j) % 3) % 5 === piece) out.push([(i - (nx - 1) / 2) * dx, (z0! + z1!) / 2 + (j - (nz - 1) / 2) * dz]);
  return out;
};
const skin = (piece: number) => (c: Ctx) => { const [dx, dz, y0, y1] = c.arr("skin.tile") as number[], g = c.p("look.edge"); return c.kit.part("steel_skin", ...tiles(c, piece).map(([x, z]) => slab(c.kit, [x - dx! / 2 + g / 2, y0!, z - dz! / 2 + g / 2], [x + dx! / 2 - g / 2, y1!, z + dz! / 2 - g / 2], g))); };
function slag(c: Ctx, side: -1 | 1) {
  const k = c.kit, [a, b, y0, y1, z0, z1] = c.arr("slag.piece") as number[], r = c.p("slag.lump"), one = k.sphere(r, { segments: SMALL / 2 }), n = Math.floor((z1! - z0! - 2 * r) / (2 * r));
  return k.part("lead_oxide", slab(k, [Math.min(side * a!, side * b!), y0!, z0!], [Math.max(side * a!, side * b!), y1!, z1!]), ...Array.from({ length: n + 1 }, (_, i) => k.translate(one, [side * (a! + (i * i) % 3 * r / 4), y0! + r + (i % 3) * r, z0! + r + i * 2 * r])));
}

export const components: GroupModule["components"] = {
  C_window(c) {
    const k = c.kit, [low, lowAlarm, highAlarm, falls, top] = c.arr("window.edges") as number[], [x, y0, y1] = c.arr("window.sheet") as Vec3, [r, y] = c.arr("window.rail") as Vec2, [t, front] = c.arr("window.mark") as Vec2, [wx] = c.arr("window.words") as number[], goal = c.p("window.foot") + c.p("window.goal"), g = c.p("look.gap");
    const zone = (a: number, b: number) => slab(k, [-x, y0, a + g], [x, y1, b - g]), names = ([["LOW ALARM", lowAlarm!], ["13 GRAMS", goal], ["HIGH ALARM", highAlarm!], ["SLAG", falls!]] as const).map(([s, z]) => plateFor(c, s, wx!, z, true));
    return [k.part("zone_low", zone(low!, lowAlarm!)), k.part("zone_good", zone(lowAlarm!, highAlarm!)), k.part("zone_high", zone(highAlarm!, falls!)), k.part("lead_oxide", zone(falls!, top!)), k.part("wire_grey", bar(k, r, low!, top!, [0, y])),
      k.part("name_plate", ...names.map(([p]) => p)), k.part("ink", ...names.flatMap(([, w]) => w), ...[lowAlarm!, goal, highAlarm!, falls!].map((z) => slab(k, [-x, front, z - t / 2], [x, y0 - g, z + t / 2])))];
  },
  C_ball(c) { const k = c.kit, [r, y] = c.arr("window.rail") as Vec2, ro = c.p("window.ball"), g = c.p("look.gap"), n = SMALL, inner = r + g, turn = Math.acos(inner / ro), line = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = -turn + 2 * turn * i / n; return [ro * Math.cos(a), ro * Math.sin(a)]; }); return k.part("ball_blue", k.translate(lathe(k, line, 2 * n), [0, y, c.p("window.foot")])); },
  C_pointer(c) { const [a, b, h, y0, y1] = c.arr("window.pointer") as number[], z = c.p("window.foot"); return c.kit.part("pointer_yellow", upright(c.kit, [[a!, z], [b!, z - h!], [b!, z + h!]], y0!, y1!)); },
  C_hot_steel(c) {
    const k = c.kit, [x, y0, y1, z0, z1] = c.arr("steel.block") as number[], [r, y] = c.arr("steel.pit") as Vec2, dent = (dx: number, dz: number, q: number): Mesh => upright(k, Array.from({ length: SMALL / 2 }, (_, i): Vec2 => [dx + q * Math.cos(i / 4 * Math.PI), dz + q * Math.sin(i / 4 * Math.PI)]), y, y0! - c.p("look.gap"));
    const all = [0, 1, 2, 3, 4].flatMap((p) => tiles(c, p)), pits = all.flatMap(([a, b], i) => [dent(a - r, b + r / 2, r), dent(a + 3 * r / 2, b - r - (i % 3) * r / 4, r * 2 / 3), dent(a + r + (i % 2) * r / 2, b + 3 * r / 2, r / 2)]);
    const [p, w] = plateFor(c, "HOT STEEL", 0, c.p("steel.words"));
    return [k.part("hot_steel", slab(k, [-x!, y0!, z0!], [x!, y1!, z1!], c.p("look.edge"))), k.part("pit_dark", ...pits), k.part("name_plate", p), k.part("ink", ...w)];
  },
  ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`C_skin_${i + 1}`, skin(i)])),
  C_inlet(c) {
    const k = c.kit, [x, free, y0, y1, z0, z1] = c.arr("inlet.block") as number[], [b0, b1] = c.arr("inlet.back") as Vec2, e = c.p("look.edge"), g = c.p("look.gap"), side = c.p("inlet.cheek"), [p, w] = plateFor(c, "FUEL INLET", 0, c.p("inlet.words"));
    return [k.part("flange_steel", ...[-1, 1].map((s) => slab(k, [Math.min(s * x!, s * free!), y0!, z0!], [Math.max(s * x!, s * free!), y1!, z1!], e)), ...[-1, 1].map((s) => slab(k, [s > 0 ? x! - side : -x!, y1! + g, z0!], [s > 0 ? x! : side - x!, b0 - g, z1!]))), k.part("lead_cold", slab(k, [-x!, b0, z0!], [x!, b1, z1!])), k.part("name_plate", p), k.part("ink", ...w)];
  },
  C_slag_left: (c) => slag(c, -1), C_slag_right: (c) => slag(c, 1),
};
