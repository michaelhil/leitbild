// The word on the car in plain letters of our own, each a few strokes in a box of one by one.
import type { Vec2 } from "../../../../generator/math.ts";
import { dense } from "../../../../generator/panels.ts";

const O: Vec2[] = [[0.5, 0], [0.25, 0], [0, 0.22], [0, 0.78], [0.25, 1], [0.75, 1], [1, 0.78], [1, 0.22], [0.75, 0]], I: Vec2[][] = [[[0.5, 0], [0.5, 1]]];
/** Strokes of each letter and how wide it is, as a share of the widest. */
const WORD: [Vec2[][], number][] = [[[[[0, 0], [0, 1], [0.72, 1], [1, 0.86], [1, 0.60], [0.72, 0.46], [0, 0.46]]], 1], [[O], 1], [[[[0, 1], [0, 0], [1, 0]]], 0.85], [I, 0.12], [[[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]], 0.95], [I, 0.12]];
/** The strokes' middle lines, the word centred on a point; `high` and `long` are its outer size. */
export function letters([a, b]: Vec2, high: number, long: number, stroke: number, step: number): { line: Vec2[]; closed: boolean }[] {
  const w = high * stroke, gap = w * 2.1, wide = (long - w - gap * (WORD.length - 1)) / WORD.reduce((s, [, q]) => s + q, 0), out: { line: Vec2[]; closed: boolean }[] = []; let x = a - (long - w) / 2;
  for (const [strokes, share] of WORD) { for (const line of strokes) { const end = line.length === 2, closed = line === O; out.push({ closed, line: dense(line.map(([p, q], i): Vec2 => { const flat = end && line[0]![1] === line[1]![1]; return [x + p * share * wide + (flat ? (i ? w / 2 : -w / 2) : 0), b + (q - 0.5) * (high - w) + (end && !flat ? (q ? w / 2 : -w / 2) : 0)]; }), step, !closed) }); } x += share * wide + gap; }
  return out;
}
