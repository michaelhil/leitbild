// A builder, one of a few beside the page: fetches a square's facts and heights, makes the square, and draws whatever piece of it is asked for.
// It holds everything the pieces are drawn from; the page gets plain arrays and gives nothing back.
import { DataUtils } from "three"; import { setFrame, setGround, type Bed, type P } from "./data.ts"; import { nothing } from "./facts.ts"; import { make, type Survey } from "./make.ts"; import { overNet, Packs } from "./packs.ts"; import { mine, prepare, square, type Level, type Plan, type Square } from "./squares.ts"; import type { Water } from "./water.ts"; import { kerbsOf, wayKey, wayOf, type Way } from "./ways.ts"; import { adopt, settings, type Values } from "./settings.ts";
import { onVain } from "../../packages/ground/ask.ts"; import { Heights, tilesAt } from "../../packages/ground/heights.ts";
/** Where the country's files lie, and the finest level of heights there is. */
export interface Start { facts: string; heights: string; level: number }
/** `settings`: the page's (./settings.ts), taken before anything is fetched. */
export type Ask = { start: Start; settings?: Partial<Values> } | { open: [number, number] } | { piece: [i: number, j: number, a: number, b: number, level: Level] } | { close: [number, number] };
/** A bridge's deck: its line, how far along it each point lies, half its width, and its height at both ends. */
export interface Over { line: P[]; run: number[]; half: number; kind: string; y0: number; y1: number }
/** A square as the page needs it: the ground, what the ground looks like, plants, water, and the streets to begin on. */
export interface Opened { i: number; j: number; bed: Bed; plants: Float32Array; seeds: Int32Array; trees: number; relief: Uint8Array; /** Metres to the nearest road, hard drive, gravel and wall, every `step` metres from x, z. */ wide: { data: Uint16Array; n: number; step: number; x: number; z: number }; water: Water; streets: { line: P[]; kind: string }[]; /** Bridges and piers, to stand and drive on. */ decks: Over[]; /** Its roads, for the driving engine. */ ways: Way[]; count: Record<string, number>; ms: { fetched: number; made: number; planned: number } }
/** `left`: a square nobody wants any more, not made; `vain`: a file that stays without an answer, and why, or that all have come. */
export type Told = { opened: Opened } | { left: [number, number] } | { piece: Square; i: number; j: number } | { vain: string | undefined } | { failed: string };
const open = new Map<string, { plan: Plan; bed: Bed }>(), tell = (m: Told) => (postMessage as (m: unknown, t: Transferable[]) => void)(m, buffers(m)); let packs: Packs, survey: Survey; /** The squares that are wanted; whoever closes one and opens it again wants another. */ const wanted = new Map<string, object>();
const buffers = (o: unknown, out = new Set<Transferable>()): Transferable[] => { if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer); else if (o && typeof o === "object") for (const v of Object.values(o)) buffers(v, out); return [...out]; };   // a buffer two shapes share goes once
const LEFT = new Error("nobody wants this square any more");
async function build(i: number, j: number) {
  const key = i + "/" + j, me = {}; wanted.set(key, me); const still = () => { if (wanted.get(key) !== me) throw LEFT; };
  const t0 = performance.now(), facts = await packs.get(i, j) ?? nothing(i, j); still(); let waited = performance.now() - t0; const { place, bed: steps, onto } = await make(facts, async (area) => { const t = performance.now(), h = await survey(area); waited += performance.now() - t; still(); return h; }); still();
  const t1 = performance.now(), bed = { steps, base: place.base }; setGround(bed); setFrame(place.frame); const plan = prepare(place); open.set(i + "/" + j, { plan, bed });
  const w = plan.wide, data = new Uint16Array(w.data.length); for (let k = 0; k < data.length; k++) data[k] = DataUtils.toHalfFloat(Math.max(-9, Math.min(9, w.data[k]!)));
  tell({ opened: { i, j, bed: { steps: steps.slice(), base: place.base }, ...mine(plan), relief: plan.relief, wide: { data, n: w.n, step: w.step, x: w.x, z: w.z }, water: plan.water, streets: plan.laid.map((r) => ({ line: r.line, kind: r.kind })), decks: plan.bridges.map(({ line, run, half, kind, y0, y1 }) => ({ line, run, half, kind, y0, y1 })), ways: kerbsOf(facts.roads.map((r) => { const w = wayOf(r, i, j), k = onto.get(wayKey(r)); return k ? { ...w, decks: k } : w; })), count: place.count, ms: { fetched: waited, made: t1 - t0 - waited, planned: performance.now() - t1 } } });
}
onVain((vain) => tell({ vain }));
onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    if ("start" in data) { if (data.settings) adopt(data.settings); const { facts, heights, level } = data.start, h = new Heights(tilesAt(heights), settings.heightTiles); packs = new Packs(overNet(facts)); survey = (area) => h.over(area, level); }
    else if ("open" in data) await build(...data.open).catch((e) => { if (e !== LEFT) throw e; tell({ left: data.open }); });
    else if ("close" in data) { const key = data.close.join("/"); open.delete(key); wanted.delete(key); }
    else { const [i, j, a, b, level] = data.piece, q = open.get(i + "/" + j); if (!q) return; setGround(q.bed); setFrame(q.plan.frame); tell({ piece: square(q.plan, a, b, level), i, j }); }
  } catch (e) { tell({ failed: String((e as Error).stack ?? e) }); }
};
