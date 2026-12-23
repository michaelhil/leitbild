// Where a bridge stands on the ground between its ends: a pillar about every 24 m, but none on a track that runs under it, or a train would go through it.
import type { P } from "./data.ts"; import { segs } from "./street.ts";
/** m: a bridge shorter than this needs none; how far apart they stand at most; half a pillar's thickness along the bridge. */ const LONG = 32, APART = 24, THICK = .55;
/** m from the middle of a track that stay free, for what runs on it and somebody beside it. */ const FREE = 3;
/** Metres along `line`. `track`: how far a place is from the middle of the nearest track. A pillar goes to the nearest free place, at most half way to the next one; where there is none it is left out. */
export function pillars(line: P[], half: number, track: (p: P) => number): number[] {
  const run = [0]; for (const [a, e] of segs(line)) run.push(run.at(-1)! + Math.hypot(e[0] - a[0], e[1] - a[1])); const L = run.at(-1)!, n = L > LONG ? Math.floor(L / APART) : 0, gap = L / (n + 1);
  const free = (s: number) => { let i = 1; while (i < run.length - 1 && run[i]! < s) i++; const a = line[i - 1]!, e = line[i]!, l = run[i]! - run[i - 1]! || 1, u: P = [(e[0] - a[0]) / l, (e[1] - a[1]) / l], x = a[0] + u[0] * (s - run[i - 1]!), z = a[1] + u[1] * (s - run[i - 1]!); for (let w = -half; w <= half; w += Math.min(1, half)) if (track([x - u[1] * w, z + u[0] * w]) < FREE + THICK) return false; return true; };
  const out: number[] = []; for (let k = 1; k <= n; k++) { const s = gap * k; for (let d = 0; d < gap / 2; d += .5) { const q = free(s + d) ? s + d : free(s - d) ? s - d : undefined; if (q !== undefined) { out.push(q); break; } } } return out;
}
