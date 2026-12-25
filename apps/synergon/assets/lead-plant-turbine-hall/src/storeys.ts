// The hall itself, storey by storey, each in two parts: what stays when it is cut open and what is taken off. Numbers: params/.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, halves, ribs, stairs, type Box, type Paint } from "../../../generator/building.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

type Four = [number, number, number, number];
const up = (p: Four, z0: number, z1: number): Box => [p[0], p[1], z0, p[2], p[3], z1];
const grown = (p: Four, d: number): Four => [p[0] - d, p[1] - d, p[2] + d, p[3] + d];
const OPENED = Object.fromEntries(["concrete", "concrete_dark", "floor_pale", "face_metal", "window_dark", "louvre"].map((m) => [m, "opened"])), THIN = 0.03;

/** What fills one storey from z0 to z1; n is its number, 0 the foundation. */
function storey(c: Ctx, n: number, z0: number, z1: number): Paint[] {
  const out = c.arr("plan.outside") as Four, inner = grown(out, -c.p("plan.wall")), units = c.arr("plan.units"), side = c.p("plan.side"), floors = c.arr("level.floors"), slabs = c.arr("level.slabs"), ground = floors[1]!, deck = floors[2]!;
  const p: Paint[] = [];
  const add = (m: string | null, b: Box) => { const low = Math.max(b[2], z0), high = Math.min(b[5], z1); if (high > low + 1e-6) p.push([m, b[0], b[1], low, b[3], b[4], high]); };   // only what lies in this storey
  let top = 0; const layers = c.arr("ground.layers");
  ["gravel", "earth", "rock"].forEach((m, i) => { add(m, up(c.arr("ground.patch") as Four, -layers[i]!, top)); top = -layers[i]!; });
  const [half, south, north] = c.arr("plan.pit") as Vec3, pits = units.map((x: number): Four => [x - half, south, x + half, north]), under = floors[0]! - slabs[0]!;
  for (const q of pits) add("concrete", up(grown(q, 0.4), under, ground));
  add("concrete", up(out, ground - slabs[1]!, ground));
  // the walls, with their foot, windows and lorry doors, and the hall between them
  const base = c.p("face.base"), [low, high, end] = c.arr("face.band") as Vec3, [at, wide, tall] = c.arr("face.doors") as Vec3, [under_roof] = c.arr("level.roof");
  add("face_metal", up(out, ground, under_roof!)); add("concrete_dark", up(out, ground, base));
  add("window_dark", [out[0] + end, out[1], low, out[2] - end, out[3], high]); add("window_dark", [out[0], out[1] + end, low, out[2], out[3] - end, high]);
  for (const x of [-at, at]) add("louvre", [x - wide, out[1], ground, x + wide, inner[1], tall]);
  add(null, up(inner, ground, under_roof!)); add("floor_pale", up(inner, ground - THIN, ground));
  // the turbine floor with its openings, and the floor of the feed tanks in the side bay
  add("concrete", up(inner, deck - slabs[2]!, deck)); add("floor_pale", up(inner, deck - THIN, deck));
  const [middle, w, ws, wn] = c.arr("plan.well") as Four; for (const x of [-middle, middle]) add(null, [x - w, ws, deck - slabs[2]!, x + w, wn, deck]);
  const bay: Four = [inner[0], side, inner[2], inner[3]]; add("concrete", up(bay, floors[3]! - slabs[3]!, floors[3]!)); add("floor_pale", up(bay, floors[3]! - THIN, floors[3]!));
  const all = c.arr("plan.stairs"); for (let i = 0; i < all.length; i += 4) for (const f of [2, 3]) add(null, up(all.slice(i, i + 4) as Four, floors[f]! - slabs[f]!, floors[f]!));
  // a table of concrete under every turbine set, with the way down to its condenser
  const [th, ts, tn, thick] = c.arr("table.top") as Four, [hh, hs, hn] = c.arr("table.hole") as Vec3, [leg, ...legs] = c.arr("table.legs") as number[];
  for (const [i, x] of units.entries()) {
    add(null, up(pits[i]!, floors[0]!, ground));
    add("concrete", [x - th, ts, deck - thick, x + th, tn, deck]); add(null, [x - hh, hs, deck - thick, x + hh, hn, deck]);
    for (const y of legs) for (const s of [-1, 1]) { const m = x + s * (th - leg! / 2); add("concrete", [m - leg! / 2, y - leg! / 2, floors[0]!, m + leg! / 2, y + leg! / 2, deck - thick]); }
  }
  // columns, roof beams and the crane's girders
  const [every, cl, cw] = c.arr("frame.every") as Vec3, [bw, bd] = c.arr("frame.beam") as Vec2, [r0, r1, rz, rw, rd] = c.arr("frame.rails") as [number, number, number, number, number];
  for (let x = out[0] + every; x < out[2] - 1; x += every) {
    for (const y of [inner[1] + cw / 2, side, inner[3] - cw / 2]) if (!(y < 0 && pits.some((q: Four) => x > q[0] && x < q[2] && y > q[1]))) add("steel", [x - cl / 2, y - cw / 2, ground, x + cl / 2, y + cw / 2, under_roof!]);
    add("steel", [x - bw / 2, inner[1], under_roof! - bd, x + bw / 2, inner[3], under_roof!]);
  }
  for (const y of [r0, r1]) add("steel", [inner[0], y - rw / 2, rz - rd, inner[2], y + rw / 2, rz]);
  return p;
}

function built(c: Ctx, n: number): Part[] {
  const k = c.kit, floors = c.arr("level.floors"), slabs = c.arr("level.slabs"), [under, top, edge] = c.arr("level.roof") as Vec3, front = c.id.endsWith("_front"), at = c.p("plan.cut");
  const cut = halves(1, at, -1)[front ? "front" : "back"], out = c.arr("plan.outside") as Four, lip = grown(out, -0.4);
  if (n === 5) return blocks([["face_metal", ...up(out, under, edge)], ["concrete", ...up(lip, under, edge)], [null, ...up(lip, top, edge)], ["gravel", ...up(lip, top - 0.05, top)]], { cut, inside: OPENED });
  const bottom = (i: number) => i === 0 ? floors[0]! - slabs[0]! : i === 1 ? floors[0]! : i <= 4 ? floors[i - 1]! - slabs[i - 1]! : under;
  const z0 = bottom(n), z1 = bottom(n + 1), parts = blocks(storey(c, n, z0, z1), { cut, inside: OPENED, tops: n ? [z1] : [] });
  if (n > 1) {   // fins outside, along the whole height
    const [every, width, far] = c.arr("face.fins") as Vec3, south = front ? out[1] : at, north = front ? at : out[3], a = Math.max(z0, c.p("face.base")), [door, half] = c.arr("face.doors") as Vec3, lines: [Vec2, Vec2][] = [], step = (x: number) => out[0] + Math.round((x - out[0]) / every) * every;   // beside a door too the fins stand under those above
    if (front) for (const [x0, x1] of (n === 2 ? [[out[0], step(-door - half)], [step(-door + half), step(door - half)], [step(door + half), out[2]]] : [[out[0], out[2]]]) as Vec2[]) lines.push([[x0, out[1]], [x1, out[1]]]);
    else lines.push([[out[2], north], [out[0], north]], [[out[0], north], [out[0], south]], [[out[2], south], [out[2], north]]);
    parts.push(k.part("steel", lines.filter(([q, r]) => Math.hypot(r[0] - q[0], r[1] - q[1]) > every).flatMap(([q, r]) => ribs(q, r, a, z1, { every, width, out: far }))));
  }
  const shafts = c.arr("plan.stairs");
  if (n > 1 && !front) for (let i = 0; i < shafts.length; i += 4) {
    const [w, rise, tread, string] = c.arr("stair.make") as Four, [height, post, every] = c.arr("stair.rail") as Vec3, [landing, thick] = c.arr("stair.landing") as Vec2;
    const { steps, bars, land } = stairs(shafts.slice(i, i + 4) as Four, floors[n - 1]!, floors[n], { width: w, rise, tread, string, landing, thick, height, post, every }, { landing: n > 2 });
    parts.push(k.part("steel", steps, bars), k.part("concrete", land));
  }
  return k.mergeParts(parts);
}

const storeys: GroupModule["components"] = {};
["C_foundation", "C_storey_1", "C_storey_2", "C_storey_3", "C_storey_4", "C_roof"].forEach((id, n) => { for (const s of ["", "_front"]) storeys[id + s] = (c) => built(c, n); });
export const components = storeys;
