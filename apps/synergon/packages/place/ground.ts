// The ground of a place that somebody works in: a hard floor, loose material on a part of it, and walls. A file of heights beside the scene (worlds/norway/places)
// says them; the page lays the hard floor into the country, and whoever runs the machines digs in the loose. Both read it here.
export interface Sheet { corner: readonly [number, number]; long: number; heights: readonly number[] }
export interface GroundFile { about: string; credit: string; /** Where the loose ground is kept, m; nothing loose lies beyond. */ dig: { corner: readonly [number, number]; side: number };
  /** What nothing goes through: upright boxes, m and degrees. */ walls: readonly { x: number; y: number; turn: number; long: number; wide: number; from: number; to: number }[]; hard: Sheet; loose: Sheet }

/** A sheet's height at a point, m, straight between its points; nothing beyond its edge. */
export const read = ({ corner: [X, Y], long, heights }: Sheet) => { const rows = heights.length / long; return (x: number, y: number): number | undefined => {
  const a = x - X, b = y - Y; if (!(a >= 0 && b >= 0 && a <= long - 1 && b <= rows - 1)) return undefined; const i = Math.min(long - 2, Math.floor(a)), j = Math.min(rows - 2, Math.floor(b)), u = a - i, v = b - j, k = j * long + i;
  return ((heights[k]! * (1 - u) + heights[k + 1]! * u) * (1 - v) + (heights[k + long]! * (1 - u) + heights[k + long + 1]! * u) * v) / 100; }; };
/** How far a point lies inside a sheet's edge, m; less than nothing: outside. */
export const inside = ({ corner: [X, Y], long, heights }: Sheet, x: number, y: number) => Math.min(x - X, y - Y, X + long - 1 - x, Y + heights.length / long - 1 - y);
