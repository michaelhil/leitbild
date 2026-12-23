// Opens a workplace from a scene (scene/1, packages/components): its parts say what stands where, its ground file how the ground lies, and each machine's own component
// what it can do. The loader fills the truck, which drives in the same ground.
import { given, machine, open, simulation as loading } from "../../simulations/wheel-loading/model.ts"; import type { Layout } from "../../simulations/wheel-loading/yard.ts";
import { join, simulation as hauling } from "../../simulations/truck-hauling/model.ts";
import type { Simulation, Values } from "../../shared/simulation.ts"; import type { At, Earth, Scene } from "@shared/components";
import { read, type GroundFile } from "./ground.ts"; import { Workplace } from "./workplace.ts";

const RAD = Math.PI / 180, GROUND = "loose-ground", LOADER = "wheel-loader", TRUCK = "tipper-truck";
/** What lands so near the heap has come to the heap, m. */ const FOOT = 2;
/** The name of a scene's ground file. */
export const groundOf = (scene: Scene) => { const p = Object.values(scene.parts).find((t) => t.is === GROUND)?.set?.heights; if (typeof p !== "string") throw new Error(`${scene.id}: no part says how its ground lies`); return p; };

/** `values`: a component's values for its simulation, by its name, as its card has them. */
export function openPlace(scene: Scene, file: GroundFile, values: (component: string) => Values): Workplace {
  const parts = Object.entries(scene.parts), of = (is: string) => { const all = parts.filter(([, t]) => t.is === is); if (all.length !== 1) throw new Error(`${scene.id}: one ${is} is needed, there are ${all.length}`); const [id, t] = all[0]!, { pos, turn = 0 } = t.at as At; return { id, asset: is, label: t.label ?? id, x: pos[0], y: pos[1], yaw: turn * RAD }; };
  const l = of(LOADER), t = of(TRUCK), body = values(TRUCK) as Readonly<Record<"long" | "wide" | "floor" | "side" | "ahead", number>>, hard = read(file.hard), loose = read(file.loose), [X, Y] = file.dig.corner, side = file.dig.side, lies = (x: number, y: number) => x >= X && y >= Y && x <= X + side && y <= Y + side ? loose(x, y) ?? 0 : 0;
  const floor = (x: number, y: number) => { const { corner: [a, b], long, heights } = file.hard; return hard(Math.max(a, Math.min(a + long - 1, x)), Math.max(b, Math.min(b + heights.length / long - 1, y)))!; };
  const layout: Layout = { corner: file.dig.corner, floor, loose: lies, heaped: (x, y) => [[0, 0], [FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]].some(([a, b]) => lies(x + a!, y + b!) > .05), lorry: { x: t.x, y: t.y, yaw: t.yaw }, starts: { here: { x: l.x, y: l.y, yaw: l.yaw, as: "low" } },
    things: file.walls.map((w, k) => ({ id: `wall ${k}`, is: "wall", at: { x: w.x, y: w.y, z: 0, yaw: w.turn * RAD, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, (w.from + w.to) / 2], size: [w.long, w.wide, w.to - w.from] }] })) };
  const { v, yard, state } = open({ ...values(LOADER), bodyLong: body.long, bodyWide: body.wide, bodyFloor: body.floor, bodySide: body.floor + body.side }, "here", undefined, () => layout), run = machine(given(v as unknown as Values), yard, state, () => {});
  // the truck's own origin lies behind the middle of its body
  const off = body.ahead - body.long / 2, truck = join(values(TRUCK), yard, { x: t.x - off * Math.cos(t.yaw), y: t.y - off * Math.sin(t.yaw), yaw: t.yaw }, () => run.boxes!());
  const tables = (s: Simulation) => ({ controls: s.controls!, settings: s.settings, readings: s.readings });
  return new Workplace(scene.place as Earth, [{ id: l.id, asset: l.asset, label: l.label, run, tables: tables(loading) }, { id: t.id, asset: t.asset, label: t.label, run: truck.run, tables: tables(hauling) }], [], () => yard.step());
}
