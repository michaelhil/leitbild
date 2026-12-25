// The house itself, storey by storey, each in two parts: what stays when it is cut open and what is taken off. Numbers: params/.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, halves, ribs, stairs, type Box, type Paint } from "../../../generator/building.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";

type Plan = [number, number, number, number];
const up = (p: Plan, z0: number, z1: number): Box => [p[0], p[1], z0, p[2], p[3], z1];
const grown = (p: Plan, d: number): Plan => [p[0] - d, p[1] - d, p[2] + d, p[3] + d];
const fours = (list: number[]) => Array.from({ length: list.length / 4 }, (_, i) => list.slice(4 * i, 4 * i + 4) as Plan);
const OPENED = Object.fromEntries(["concrete", "concrete_dark", "room_wall", "carpet", "floor_pale", "face_metal", "window_dark"].map((m) => [m, "opened"]));
const ROOMS = ["", "basement", "ground", "control", "offices"], THIN = 0.03;

/** What fills one storey from z0 to z1; n is its number, 0 the foundation, 5 the roof. */
function storey(c: Ctx, n: number, z0: number, z1: number): Paint[] {
  const out = c.arr("plan.outside") as Plan, inner = grown(out, -c.p("plan.wall")), floors = c.arr("level.floors"), f = floors[n - 1] ?? z0, base = c.p("face.base"), skin = c.p("face.skin");
  const room = c.arr("plan.room") as Plan, [side, back] = c.arr("plan.room_wall") as Vec2, round: Plan = [room[0] - side, room[1] - side, room[2] + side, room[3] + back], above = c.arr("level.ceiling")[1]!;
  const p: Paint[] = [], add = (m: string | null, b: Box) => { if (b[5] > b[2] + 1e-6) p.push([m, ...b]); };
  let top = 0; const layers = c.arr("ground.layers");
  ["gravel", "earth", "rock"].forEach((m, i) => { add(m, up(c.arr("ground.patch") as Plan, Math.max(z0, -layers[i]!), Math.min(z1, top))); top = -layers[i]!; });
  add("concrete", up(out, z0, z1));
  if (n === 0) return p;
  add("concrete_dark", up(out, Math.max(z0, -0.4), Math.min(z1, base))); add("face_metal", up(out, Math.max(z0, base), z1)); add("concrete", up(grown(out, -skin), Math.max(z0, -0.4), z1));
  // windows go through the whole wall: a band round the ground floor and the offices, at the control room's level only at the two ends
  const [low, high, end] = c.arr("face.band") as [number, number, number], glass = (b: Plan) => add("window_dark", up(b, f + low, f + high));
  if (n > 1) { glass([out[0], out[1] + end, inner[0], out[3] - 2 * end]); glass([inner[2], out[1] + end, out[2], out[3] - 2 * end]); }
  if (n === 2 || n === 4) { glass([out[0] + end, out[1], out[2] - end, inner[1]]); glass([-10, inner[3], 10, out[3]]); }
  if (n === 2) { const [a, b, h] = c.arr("face.entrance") as [number, number, number]; add("window_dark", [a, out[1], f, b, inner[1], f + h]); }
  add(null, up(inner, z0, z1));
  if (n > 1) { add("concrete", up(inner, z0, f)); add("floor_pale", up(inner, f - THIN, f)); }
  for (const w of fours(c.arr("rooms." + ROOMS[n]))) add("concrete", up(w, f, z1));
  if (n >= 3) {   // the control room, open into the floor above; its ceiling is a part of its own (inside.ts)
    if (n === 4) add("concrete", up(round, z0, above));
    else { add("concrete", up(round, f, z1)); add("carpet", up(room, f - THIN, f)); }
    add("room_wall", up(grown(room, 0.05), n === 3 ? f : z0, n === 3 ? z1 : above)); add(null, up(room, n === 3 ? f : z0, n === 3 ? z1 : above));
    for (const [x0, a, x1, b] of fours(c.arr("ways.glass"))) add(null, [x0, round[1], Math.max(a, z0), x1, room[1], Math.min(b, z1)]);
  }
  for (const s of [...fours(c.arr("plan.stairs")), c.arr("plan.lift") as Plan]) {
    const g = grown(s, c.p("plan.partition")), b = n === 1 ? f : z0;
    add("concrete", [Math.max(g[0], inner[0]), g[1], b, Math.min(g[2], inner[2]), inner[3], z1]); add(null, up(s, b, z1));
  }
  for (const w of [...fours(c.arr("ways.stairs")), ...fours(c.arr("ways." + ROOMS[n]))]) add(null, up(w, f, f + c.p("ways.high")));
  add("concrete_dark", up(c.arr("ways.lift") as Plan, f, f + c.p("ways.high")));   // the lift's doors are shut
  return p;
}

function built(c: Ctx, n: number): Part[] {
  const k = c.kit, floors = c.arr("level.floors"), slabs = c.arr("level.slabs"), [under, top, edge] = c.arr("level.roof") as [number, number, number], front = c.id.endsWith("_front"), at = c.p("plan.cut");
  const cut = halves(1, at, -1)[front ? "front" : "back"], out = c.arr("plan.outside") as Plan, low = c.p("face.base"), skin = c.p("face.skin");
  if (n === 5) return blocks([["face_metal", ...up(out, under, edge)], ["concrete", ...up(grown(out, -skin), under, edge)], [null, ...up(grown(out, -0.4), top, edge)], ["gravel", ...up(grown(out, -0.4), top - 0.05, top)]], { cut, inside: OPENED });
  const bottom = (i: number) => i === 0 ? floors[0]! - slabs[0]! : i === 1 ? floors[0]! : i <= 4 ? floors[i - 1]! - slabs[i - 1]! : under;
  const z0 = bottom(n), z1 = bottom(n + 1), parts = blocks(storey(c, n, z0, z1), { cut, inside: OPENED, tops: n ? [z1] : [] });
  if (n > 1) {   // fins before the windows
    const [every, width, far] = c.arr("face.fins") as [number, number, number], south = front ? out[1] : at, north = front ? at : out[3], a = Math.max(z0, low);
    const lines: [Vec2, Vec2][] = [[[out[0], north], [out[0], south]], [[out[2], south], [out[2], north]], front ? [[out[0], south], [out[2], south]] : [[out[2], north], [out[0], north]]];
    parts.push(k.part("steel", lines.flatMap(([p, q]) => ribs(p, q, a, z1, { every, width, out: far }))));
  }
  if (n && !front) for (const [i, shaft] of fours(c.arr("plan.stairs")).entries()) {   // each has its door at the end towards the middle of the house
    const [width, rise, tread, string] = c.arr("stair.make") as Plan, [height, post, every] = c.arr("stair.rail") as [number, number, number], [landing, thick] = c.arr("stair.landing") as Vec2;
    const { steps, bars, land } = stairs(shaft, floors[n - 1]!, floors[n], { width, rise, tread, string, landing, thick, height, post, every }, { door: i ? -1 : 1, landing: n > 1 });
    parts.push(k.part("steel", steps, bars), k.part("concrete", land));
  }
  return k.mergeParts(parts);
}

const storeys: GroupModule["components"] = {};
["C_foundation", "C_storey_1", "C_storey_2", "C_storey_3", "C_storey_4", "C_roof"].forEach((id, n) => { for (const s of ["", "_front"]) storeys[id + s] = (c) => built(c, n); });
export const components = storeys;
