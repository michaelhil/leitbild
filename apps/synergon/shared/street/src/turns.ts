// Where a vehicle can go at the next junction, and which of those ways "left", "right" and "nothing chosen" mean for one that a person
// drives. A junction is every node a car crosses within 12 m of the last, or a roundabout's ring: its ways out are found once from each
// lane that leads into it, each with the whole way through. Any place, any roads: nothing here knows a town.
import { turn } from "./geo.ts";
import type { Lanes } from "./lanes.ts";
import { headIn, headOut, rankOf, type Roads } from "./roads.ts";

/** m: nodes closer than this are one junction. */
export const ONE_JUNCTION = 12;
/** radians: a way out is on a side if it turns more than this; within it of straight on, it goes straight on. */
const SIDE = Math.PI / 6;
/** radians: the way it would take by itself counts as a side only if it bends more than this (a guess, to be tried). */
const BENDS = Math.PI / 12;

/** A way out of a junction: the pieces from the lane it enters by (that lane left out) to the lane it leaves by, and what that road is.
 *  `angle`: how much the road out turns from the road in, left positive. `back`: onto the road it came in by, the other way. */
export interface Exit { pieces: number[]; lane: number; edge: number; angle: number; rank: number; minor: boolean; ends: boolean; back: boolean }
export interface Junctions { exits(lane: number): readonly Exit[] }

export function junctionsOf(R: Roads, L: Lanes): Junctions {
  const P = L.pieces, memo = new Map<number, Exit[]>();
  const inside = (edge: number) => { const e = R.edges[edge]!; return e.round || e.len < ONE_JUNCTION; };
  const exits = (lane: number): Exit[] => {
    const known = memo.get(lane); if (known) return known;
    const a = P[lane]!, entry = R.edges[a.edge]!, hin = headIn(entry), seen = new Set([lane]), out: Exit[] = [];
    const queue: number[][] = [[]];
    for (let q = 0; q < queue.length; q++) {
      const way = queue[q]!, at = way.length ? way.at(-1)! : lane;
      for (const t of P[at]!.next) {
        const b = P[t]!.next[0]!; if (seen.has(b)) continue; seen.add(b);
        const e = R.edges[P[b]!.edge]!, through = [...way, t, b];
        if (inside(e.id) && through.length < 24) { queue.push(through); continue; }
        out.push({ pieces: through, lane: b, edge: e.id, angle: turn(hin, headOut(e)), rank: rankOf(e), minor: e.minor, ends: e.ends, back: e.id === entry.rev });
      }
    }
    memo.set(lane, out); return out;
  };
  return { exits };
}

/** The way a person's vehicle takes when nothing is chosen: a road straight on (within 30°) that is not smaller than the one it is on,
 *  the straightest of them; else the biggest; of equals the one straight on, then the one furthest right. No service road, none that
 *  only ends and none back the way it came, unless there is nothing else. */
export function ownWay(exits: readonly Exit[], rank: number): Exit | undefined {
  let ok = exits.filter((x) => !x.back && !x.minor && !x.ends); if (!ok.length) ok = exits.filter((x) => !x.back); if (!ok.length) ok = [...exits];
  if (!ok.length) return undefined;
  // the straightest; of two as straight, the right one
  const straightest = (l: Exit[]) => l.reduce((a, b) => { const d = Math.abs(b.angle) - Math.abs(a.angle); return d < -1e-6 || (d <= 1e-6 && b.angle < a.angle) ? b : a; });
  const straight = ok.filter((x) => Math.abs(x.angle) <= SIDE && x.rank >= rank);
  if (straight.length) return straightest(straight);
  const top = Math.max(...ok.map((x) => x.rank)), big = ok.filter((x) => x.rank === top), on = big.filter((x) => Math.abs(x.angle) <= SIDE);
  if (on.length) return straightest(on);
  return big.reduce((a, b) => b.angle < a.angle ? b : a);
}

/** The way on one side (1 left, -1 right): of the roads that turn more than 30° to that side, the one nearest a right angle; else the
 *  nearest road on that side of the way it would take by itself (`own`); that way itself only if it bends more than 15° to that side.
 *  None (undefined): this junction has no road on that side, and the choice waits for the next. Service roads and the way back never count. */
export function sideWay(exits: readonly Exit[], side: 1 | -1, own: Exit | undefined): Exit | undefined {
  const ok = exits.filter((x) => !x.back && !x.minor), turned = ok.filter((x) => x.angle * side > SIDE);
  if (turned.length) return turned.reduce((a, b) => Math.abs(b.angle * side - Math.PI / 2) < Math.abs(a.angle * side - Math.PI / 2) ? b : a);
  if (!own) return undefined;
  const beside = ok.filter((x) => x !== own && (x.angle - own.angle) * side > 0);
  if (beside.length) return beside.reduce((a, b) => (b.angle - own.angle) * side < (a.angle - own.angle) * side ? b : a);
  return own.angle * side > BENDS ? own : undefined;
}
