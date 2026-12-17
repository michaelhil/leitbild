// The builder, beside the page: fetches a square's facts and heights, makes the square, and draws whatever piece of it is asked for.
// It holds everything the pieces are drawn from; the page gets plain arrays and gives nothing back.
import { DataUtils } from "three"; import { parker, type CarShape } from "./cars.ts"; import { FRAME, setFrame, setGround, type Bed, type P } from "./data.ts"; import { nothing } from "./facts.ts"; import { make, type Survey } from "./make.ts"; import { overNet, Packs } from "./packs.ts"; import { prepare, square, type Level, type Plan, type Square } from "./squares.ts"; import type { Water } from "./water.ts"; import { wayOf, type Way } from "./ways.ts";
import { Heights, tilesAt } from "../../packages/ground/heights.ts";
/** Where the country's files lie, the finest level of heights there is, and the cars' shapes. */
export interface Start { facts: string; heights: string; level: number; cars: [CarShape, CarShape] }
export type Ask = { start: Start } | { open: [number, number] } | { piece: [i: number, j: number, a: number, b: number, level: Level] } | { close: [number, number] };
/** A bridge's deck: its line, how far along it each point lies, half its width, and its height at both ends. */
export interface Over { line: P[]; run: number[]; half: number; kind: string; y0: number; y1: number }
/** A square as the page needs it: the ground, what the ground looks like, plants, water, and the streets to begin on. */
export interface Opened { i: number; j: number; bed: Bed; plants: Float32Array; seeds: Int32Array; trees: number; relief: Uint8Array; /** Metres to the nearest road, hard drive, gravel and wall, every `step` metres from x, z. */ wide: { data: Uint16Array; n: number; step: number; x: number; z: number }; water: Water; streets: { line: P[]; kind: string }[]; /** Bridges and piers, to stand and drive on. */ decks: Over[]; /** Its roads, for the driving engine. */ ways: Way[]; count: Record<string, number>; ms: { fetched: number; made: number; planned: number } }
export type Told = { opened: Opened } | { piece: Square; i: number; j: number } | { failed: string };
const open = new Map<string, { plan: Plan; bed: Bed }>(), tell = (m: Told) => (postMessage as (m: unknown, t: Transferable[]) => void)(m, buffers(m)); let packs: Packs, survey: Survey, cars: Start["cars"];
const buffers = (o: unknown, out = new Set<Transferable>()): Transferable[] => { if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer); else if (o && typeof o === "object") for (const v of Object.values(o)) buffers(v, out); return [...out]; };   // a buffer two shapes share goes once
async function build(i: number, j: number) {
  const t0 = performance.now(), facts = await packs.get(i, j) ?? nothing(i, j); let waited = performance.now() - t0; const { place, bed: steps } = await make(facts, async (area) => { const t = performance.now(), h = await survey(area); waited += performance.now() - t; return h; });
  const t1 = performance.now(), bed = { steps, base: place.base }; setGround(bed); setFrame(place.frame); const plan = prepare(place); open.set(i + "/" + j, { plan, bed });
  const w = plan.wide, data = new Uint16Array(w.data.length); for (let k = 0; k < data.length; k++) data[k] = DataUtils.toHalfFloat(Math.max(-9, Math.min(9, w.data[k]!)));
  tell({ opened: { i, j, bed: { steps: steps.slice(), base: place.base }, plants: plan.plants, seeds: plan.seeds, trees: plan.trees, relief: plan.relief, wide: { data, n: w.n, step: w.step, x: w.x, z: w.z }, water: plan.water, streets: plan.laid.map((r) => ({ line: r.line, kind: r.kind })), decks: plan.bridges.map(({ line, run, half, kind, y0, y1 }) => ({ line, run, half, kind, y0, y1 })), ways: facts.roads.map((r) => wayOf(r, i, j)), count: place.count, ms: { fetched: waited, made: t1 - t0 - waited, planned: performance.now() - t1 } } });
}
onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    if ("start" in data) { const { facts, heights, level } = data.start, h = new Heights(tilesAt(heights)); cars = data.start.cars; packs = new Packs(overNet(facts)); survey = (area) => h.over(area, level); }
    else if ("open" in data) await build(...data.open);
    else if ("close" in data) open.delete(data.close.join("/"));
    else { const [i, j, a, b, level] = data.piece, q = open.get(i + "/" + j); if (!q) return; setGround(q.bed); setFrame(q.plan.frame); tell({ piece: square(q.plan, a, b, level, parker(cars, FRAME)), i, j }); }
  } catch (e) { tell({ failed: String((e as Error).stack ?? e) }); }
};
