// The house itself, storey by storey, each in two halves: what stays when it is cut open and what is taken off. Numbers: params/.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, halves, ribs, roundIn, stairs, type Box, type Paint } from "../../../generator/building.ts";
import type { Part } from "../../../generator/kit.ts";
import { arcBlock } from "../../../generator/lattice.ts";
import type { Vec2 } from "../../../generator/math.ts";

type Plan = [number, number, number, number];
const up = (p: Plan, z0: number, z1: number): Box => [p[0], p[1], z0, p[2], p[3], z1];
const grown = (p: Plan, d: number): Plan => [p[0] - d, p[1] - d, p[2] + d, p[3] + d];
/** Where a half ends: a hair short of the cut, so that no face lies in the plane at which the page of a component cuts. */
export const split = (c: Ctx, front: boolean) => c.p("plan.cut") + (front ? 1 : -1) * c.p("plan.joint");
const INSIDE = { concrete: "opened", concrete_dark: "opened", floor_pale: "opened" };

/** What fills one storey from z0 to z1; n is its number, 0 the foundation, 7 the roof. */
function storey(c: Ctx, n: number, z0: number, z1: number): Paint[] {
  const out = c.arr("plan.outside") as Plan, t = c.p("plan.wall"), [ix0, ix1] = c.arr("plan.inner_wall") as number[], part = c.p("plan.partition"), floors = c.arr("level.floors") as number[], [dark, metal] = c.arr("level.front") as number[];
  const skin = c.p("face.skin"), patch = c.arr("ground.patch") as Plan, layers = c.arr("ground.layers") as number[], room = grown(out, -t), f = floors[n - 1] ?? z0;
  const steam = c.arr("plan.steam_room") as Plan, sw = c.p("plan.steam_wall"), north = c.arr("plan.stair_north") as Plan, south = c.arr("plan.stair_south") as Plan, lift = c.arr("plan.lift") as Plan, dv = c.arr("plan.divide") as number[];
  const half = c.p("cell.outside"), open = c.p("cell.room"), door = c.arr("cell.door") as number[], lorry = c.arr("door.lorry") as number[], person = c.arr("door.person") as number[], lid = c.arr("cell.way") as number[], leaf = c.p("door.leaf");
  const p: Paint[] = [], add = (m: string | null, b: Box) => { if (b[5] > b[2] + 1e-6) p.push([m, ...b]); };
  // the ground round it, in layers, as far as it reaches into this storey
  let top = 0; ["gravel", "earth", "rock"].forEach((m, i) => { add(m, up(patch, Math.max(z0, -layers[i]!), Math.min(z1, top))); top = -layers[i]!; });
  if (n === 0) { add("concrete", up(out, z0, z1)); return p; }
  // walls: rough and dark to the first line, a set-back band for the inlets, metal above
  add("concrete", up(out, z0, z1));
  add("concrete_dark", up(out, Math.max(z0, -0.4), Math.min(z1, dark))); add("concrete", up(grown(out, -0.3), Math.max(z0, -0.4), Math.min(z1, dark)));
  const [, , back] = c.arr("face.slats") as number[];
  if (z1 > dark && z0 < metal) { add(null, up(grown(out, 1), Math.max(z0, dark), Math.min(z1, metal))); add("concrete_dark", up(grown(out, -back!), Math.max(z0, dark), Math.min(z1, metal))); add("concrete", up(grown(out, -0.3), Math.max(z0, dark), Math.min(z1, metal))); }
  if (z1 > metal) { add("face_metal", up(out, Math.max(z0, metal), z1)); add("concrete", up(grown(out, -skin), Math.max(z0, metal), z1)); }
  add(null, up(room, z0, z1));
  add("concrete", [ix0!, room[1], z0, ix1!, room[3], z1]);
  // the floor of this storey, with what goes through it
  if (n > 1) add("concrete", [n > 4 ? ix1! : room[0], n > 4 ? steam[3] : room[1], z0, room[2], room[3], f]);
  const pale = 0.03; if (n > 1) add("floor_pale", [n > 4 ? ix1! : room[0], n > 4 ? steam[3] : room[1], f - pale, room[2], room[3], f]); if (n > 1) add("concrete", [ix0!, room[1], z0, ix1!, room[3], z1]);
  // round the vessel: a block of concrete up to the hall's floor, a room over the lid, open to the hall
  if (n < 4) { add("concrete", [-half, -half, z0, half, half, z1]); add(null, [-open, -open, z0, open, open, z1]); } else if (n === 4) add(null, [-open, -open, z0, open, open, f]);
  if (n === 2) for (const w of ways(c)) add(null, [w.at[0], w.at[1], w.low, w.at[2], w.at[3], w.high]);
  if (n === 3) add(null, [open, door[0]!, door[2]!, half, door[1]!, door[3]!]), add(null, [open, lid[0]!, f, half, lid[1]!, f + person[1]!]);
  // the steam room, open from the ground to the roof; walls round it, the stairs and the lift, on every storey
  if (n >= 4) add("concrete", [ix1!, steam[3], f, room[2], steam[3] + sw, z1]);
  if (n === 5) add("concrete", [ix1!, dv[0]!, f, room[2], dv[1]!, z1]);
  for (const s of [north, south, lift]) { const g = grown(s, part), b = Math.max(z0, n === 1 ? f : z0); add("concrete", [Math.max(g[0], ix0!), Math.max(g[1], room[1]), b, Math.min(g[2], room[2]), Math.min(g[3], room[3]), z1]); add(null, up(s, b, z1)); }
  // ways through
  const way = (x: number, y: number, dx: number, dy: number) => add(null, [x, y, f, x + dx, y + dy, f + person[1]!]), wide = person[0]!;
  way(north[0] + 0.15, north[1] - part, wide, part); way(south[2] - wide - 0.3, south[3], wide, Math.max(part, sw));
  way(lift[0] + 0.2, lift[1] - part, wide, part); add("concrete_dark", [lift[0] + 0.2, lift[1] - leaf, f, lift[0] + 0.2 + wide, lift[1], f + person[1]!]);   // the lift's doors are shut
  if (n >= 3 && n <= 4) way(ix0!, n === 3 ? lid[0]! : -2.6, ix1! - ix0!, wide);
  if (n === 4) { add(null, [lorry[0]!, room[3], f, lorry[1]!, out[3], lorry[2]!]); way(north[0] + 0.15, room[3], wide, t); way(-0.5, out[1], wide, t); add("door_blue", [-0.5, out[1] + 0.1, f, -0.5 + wide, out[1] + 0.1 + leaf, f + person[1]!]);
    way(room[2], south[3] - wide - 0.15, t, wide); add("door_blue", [out[2] - 0.1 - leaf, south[3] - wide - 0.15, f, out[2] - 0.1, south[3] - 0.15, f + person[1]!]); }
  return p;
}

/** The openings through the concrete round the pit, from its middle out past the side they lead to: four for the cold air, one for the warm. */
function ways(c: Ctx): { at: [number, number, number, number]; low: number; high: number }[] {
  const [, inner, , east] = c.arr("duct.inlet") as [number, number, number, number], [low, high, wide] = c.arr("duct.into_pit") as [number, number, number], [south, north, under, over] = c.arr("duct.warm") as [number, number, number, number], far = c.p("cell.outside"), w = wide / 2;
  return [...[-1, 1].flatMap((s) => [{ at: [-far, s * inner - w, 0, s * inner + w] as [number, number, number, number], low, high }, { at: [east - w, Math.min(0, s * far), east + w, Math.max(0, s * far)] as [number, number, number, number], low, high }]),
    { at: [-far, south, 0, north], low: under, high: over }];
}

function built(c: Ctx, n: number): Part[] {
  const k = c.kit, floors = c.arr("level.floors") as number[], slabs = c.arr("level.slabs") as number[], [beams, under, top, edge] = c.arr("level.roof") as number[], front = c.id.endsWith("_front");
  const cut = halves(1, split(c, front), 1)[front ? "front" : "back"], out = c.arr("plan.outside") as Plan, metal = (c.arr("level.front") as number[])[1]!, skin = c.p("face.skin");
  const bottom = (i: number) => i === 0 ? floors[0]! - slabs[0]! : i === 1 ? floors[0]! : i <= 6 ? floors[i - 1]! - slabs[i - 1]! : under!;
  const z0 = bottom(n), z1 = bottom(n + 1), parts: Part[] = [], side = (y: number) => front ? y > c.p("plan.cut") : y < c.p("plan.cut");
  if (n === 7) {
    const t = c.p("plan.wall"), steam = c.arr("plan.steam_room") as Plan, [w, h] = c.arr("face.panels") as number[], [every, width, plate] = c.arr("beam.roof") as number[], inner = grown(out, -t), unit = c.arr("face.roof_unit") as number[];
    parts.push(...blocks([["face_metal", ...up(out, under!, edge!)], ["concrete", ...up(grown(out, -skin), under!, edge!)], [null, ...up(grown(out, -0.4), top!, edge!)], ["gravel", ...up(grown(out, -0.4), top! - 0.05, top!)]], { cut, inside: INSIDE }));
    const ix0 = (c.arr("plan.inner_wall") as number[])[0]!, steel = [];
    for (let y = inner[1] + every! / 2; y < inner[3]; y += every!) if (side(y)) for (const [ww, z, zz] of [[width!, beams!, beams! + plate!], [plate!, beams! + plate!, under! - plate!], [width!, under! - plate!, under!]] as const)
      steel.push(k.translate(k.box(ix0 - inner[0], ww, zz - z), [(ix0 + inner[0]) / 2, y, z]));
    parts.push(k.part("steel", steel));
    if (!front) parts.push(k.part("louvre", [0, 1, 2].flatMap((i) => [0, 1].map((j) => k.translate(k.box(w!, w!, h!, { bevel: 0.03 }), [steam[0] + 1.4 + i * 2.2, steam[1] + 2 + j * 2.6, top!])))),
      k.part("duct_metal", [-9.5, -4.5].map((y) => k.translate(k.box(unit[0]!, unit[1]!, unit[2]!, { bevel: 0.05 }), [-3.5, y, top!]))));
    return k.mergeParts(parts);
  }
  parts.push(...blocks(storey(c, n, z0, z1), { cut, inside: INSIDE, tops: n > 0 ? [z1] : [] }));
  // the stairs: the north one in the half that is taken off, the south one in the other
  if (n >= 1) {
    const [width, rise, tread, string, landing, thick] = c.arr("stair.make") as [number, number, number, number, number, number], [height, post, every] = c.arr("stair.rail") as [number, number, number];
    const { steps, bars, land } = stairs(c.arr(front ? "plan.stair_north" : "plan.stair_south") as Plan, floors[n - 1]!, floors[n], { width, rise, tread, string, landing, thick, height, post, every }, { along: front ? 0 : 1, door: front ? -1 : 1, landing: n > 1 });
    parts.push(k.part("concrete", steps, bars, land));
  }
  // the round pit in its square block, and the seat of the ring from which the vessels hang
  if (n >= 1 && n <= 3) {
    const open = c.p("cell.room"), [seat, low, high] = c.arr("cell.seat") as number[], pit = c.p("cell.pit");
    const all = ways(c), levels = [floors[0]!, ...all.flatMap((w) => [w.low, w.high]), low!].filter((z, i, l) => l.indexOf(z) === i).sort((a, b) => a - b);
    const layers = [...levels.slice(1).map((b, i): [number, number, number] => [pit, levels[i]!, b]), [seat!, low!, high!] as [number, number, number]];
    for (const [r, from, to] of layers) { const a = Math.max(z0, from), b = Math.min(z1, to); if (b <= a + 1e-6) continue;
      const { wall, opened } = roundIn(0, cut.at, open, r, a, b, { cut, through: all.filter((w) => w.low < b - 1e-6 && w.high > a + 1e-6).map((w) => w.at) });
      parts.push(k.part("concrete", wall), k.part("opened", opened));
    }
    // the steel ring on that seat: with the vessels in it, it closes the pit, which is open to the air outside, towards the hall
    if (low! >= z0 && high! <= z1) parts.push(k.part("steel", k.translate(arcBlock(c.p("cell.ring"), seat! - 0.002, low! + 0.002, high!, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI, 32), [0, cut.at, 0])));
  }
  // the ribs of the metal face and the slats of the inlets, on the walls of this half
  const [every, wide, stand] = c.arr("face.ribs") as number[], [dark] = c.arr("level.front") as number[], [gap, high, back] = c.arr("face.slats") as number[], cutAt = split(c, front);
  const south = front ? cutAt : out[1], north = front ? out[3] : cutAt, end = front ? out[3] : out[1], a = Math.max(z0, metal);
  const lines: [Vec2, Vec2][] = [[[out[0], north], [out[0], south]], [[out[2], south], [out[2], north]], front ? [[out[2], end], [out[0], end]] : [[out[0], end], [out[2], end]]];
  if (n > 4 && z1 > a) parts.push(k.part("face_metal", lines.flatMap(([p, q]) => ribs(p, q, a, z1, { every: every!, width: wide!, out: stand! }))));
  if (z1 > dark! && z0 < metal) {
    const slats = [];
    for (let z = Math.max(z0, dark!) + gap! / 2; z + high! < Math.min(z1, metal); z += gap!)
      slats.push(k.translate(k.box(back!, north - south, high!), [out[0] + back! / 2, (south + north) / 2, z]), k.translate(k.box(back!, north - south, high!), [out[2] - back! / 2, (south + north) / 2, z]), k.translate(k.box(out[2] - out[0], back!, high!), [(out[0] + out[2]) / 2, end + (front ? -1 : 1) * back! / 2, z]));
    parts.push(k.part("louvre", slats));
  }
  return k.mergeParts(parts);
}

const storeys: GroupModule["components"] = {};
["C_foundation", "C_storey_1", "C_storey_2", "C_storey_3", "C_storey_4", "C_storey_5", "C_storey_6", "C_roof"].forEach((id, n) => { for (const s of ["", "_front"]) storeys[id + s] = (c) => built(c, n); });
export const components = storeys;
