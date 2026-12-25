// Boxes on board: the places a ship has for them, and which box stands where. Each box has a weight of its own, empty and with what is in it, by a seed, so that the
// same ship is loaded alike every time. They are stowed as a planner does it: the heavy ones below, in the holds and in the lowest tiers on deck, the empty ones on top,
// and in each tier so that the sides and the ends balance; no stack heavier than its place carries.
// Places are metres ahead of the middle of the ship's length, to port of its centreline and above its keel: the middle of a box's underside.

/** Bays of places for one size of box, each entry of a list one bay: the middle of the bay ahead of amidships, m; what its lowest boxes stand on above the keel, m; rows
 *  across, tiers up, and how many tiers fewer the outer rows have. */
export interface Bays { readonly ahead: readonly number[]; readonly up: readonly number[]; readonly rows: readonly number[]; readonly tiers: readonly number[]; readonly fewer?: readonly number[] }
/** The size of box they are for, m; `gap`: between two rows. */
export interface BoxSize { readonly length: number; readonly width: number; readonly height: number; readonly gap: number }
export interface Spot { readonly bay: number; readonly row: number; readonly tier: number; readonly ahead: number; readonly port: number; readonly up: number; readonly deck: boolean }
/** One box: what it weighs empty and what is in it, kg, and which of the colours it has, by its number in their list. */
export interface Stowed extends Spot { readonly tare: number; readonly cargo: number; readonly colour: number }

/** Every place of these bays, tier by tier from below. */
export const spots = (b: Bays, size: BoxSize, deck: boolean): Spot[] => {
  const out: Spot[] = [], most = Math.max(0, ...b.tiers);
  for (let tier = 0; tier < most; tier++) for (let bay = 0; bay < b.ahead.length; bay++) {
    const rows = b.rows[bay]!; for (let row = 0; row < rows; row++) if (tier < b.tiers[bay]! - (row === 0 || row === rows - 1 ? b.fewer?.[bay] ?? 0 : 0))
      out.push({ bay, row, tier, deck, ahead: b.ahead[bay]!, port: (row - (rows - 1) / 2) * (size.width + size.gap), up: b.up[bay]! + tier * size.height });
  }
  return out;
};

/** Which of five colours stands at a place: a pattern gone through by bay, row and tier. The ship's model draws its plain boxes by the same numbers. */
export const PATTERN = [0, 1, 2, 0, 3, 1, 4, 0, 2, 1, 3] as const, TURN = [7, 2, 1] as const;
export const colourOf = (s: Pick<Spot, "bay" | "row" | "tier">) => PATTERN[(s.bay * TURN[0] + s.row * TURN[1] + s.tier * TURN[2]) % PATTERN.length]!;

/** How boxes come out by weight. EMPTY: the share that travels empty. LIGHT: the least that is in a laden one, kg; the most is the box's own limit, or HEAVY, what a road
 *  allows. Two draws are averaged, so that most lie midway: a laden forty-foot box then weighs some 21 t with itself, by the rule of thumb of 10 t for each twenty feet.
 *  DIFFERS: how far one box's empty weight is off its type's, as a share. No port publishes how its boxes weigh one by one; all four are assumed. */
export const EMPTY = .15, LIGHT = 8000, HEAVY = 27_000, DIFFERS = .04;
/** 0 up to 1, the same for the same seed, box and question. */
const luck = (seed: number, k: number, q: number) => { let h = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b) ^ Math.imul(q + 1, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return ((h ^ h >>> 15) >>> 0) / 2 ** 32; };
/** So many boxes, each with its weights, kg. */
export const weighed = (count: number, seed: number, box: { tare: number; limit: number }): { tare: number; cargo: number }[] => Array.from({ length: count }, (_, k) => {
  const most = Math.min(box.limit, HEAVY); return { tare: Math.round(box.tare * (1 + DIFFERS * (2 * luck(seed, k, 0) - 1))), cargo: luck(seed, k, 1) < EMPTY ? 0 : Math.round(LIGHT + (most - LIGHT) * (luck(seed, k, 2) + luck(seed, k, 3)) / 2) };
});

/** A plan: a box for every place. `stack`: the most a stack on deck may weigh, kg; `middle`: where the middle of all their weight should lie, m ahead and to port. What does
 *  not find a place that carries it stays ashore. */
export function stow(places: readonly Spot[], boxes: readonly { tare: number; cargo: number }[], stack: number, middle: { ahead: number; port: number }): Stowed[] {
  const free = new Map<string, Spot[]>(), out: Stowed[] = [], stacks = new Map<string, number>(); let along = 0, across = 0;
  for (const s of places) { const k = `${s.deck ? 1 : 0}/${String(s.tier).padStart(3, "0")}`; (free.get(k) ?? free.set(k, []).get(k)!).push(s); }
  const layers = [...free].sort(([a], [b]) => a < b ? -1 : 1).map(([, l]) => l), of = (s: Spot) => `${s.deck}/${s.bay}/${s.row}`, stands = new Set<string>();
  const long = Math.max(1, ...places.map((s) => Math.abs(s.ahead - middle.ahead))), wide = Math.max(1, ...places.map((s) => Math.abs(s.port - middle.port)));
  for (const b of [...boxes].sort((p, q) => q.tare + q.cargo - p.tare - p.cargo)) {
    const m = b.tare + b.cargo; let best: Spot | undefined, least = Infinity, from: Spot[] | undefined;
    // the lowest layer that still has a place for it; there the place that brings the middle of the weight nearest to where it should lie
    for (const layer of layers) {
      for (const s of layer) { if (s.deck && (stacks.get(of(s)) ?? 0) + m > stack || s.tier && !stands.has(`${of(s)}/${s.tier - 1}`)) continue;
        const off = Math.abs(along + m * (s.ahead - middle.ahead)) / long + Math.abs(across + m * (s.port - middle.port)) / wide; if (off < least) { least = off; best = s; from = layer; } }
      if (best) break;
    }
    if (!best) continue; from!.splice(from!.indexOf(best), 1); stands.add(`${of(best)}/${best.tier}`); along += m * (best.ahead - middle.ahead); across += m * (best.port - middle.port); stacks.set(of(best), (stacks.get(of(best)) ?? 0) + m);
    out.push({ ...best, ...b, colour: colourOf(best) });
  }
  return out;
}
