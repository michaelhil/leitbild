// A model whose settings change how many pieces it has: a conveyor's length, slope and width. Each of its parts is a row of equal copies of one piece,
// and one plain function (simulations/layouts/) says for any setting where each copy stands. The build sets the copies of the stored setting into the model file, so
// that the file holds a whole machine; whoever shows another setting takes the piece out of the file again (`pieceOf`) and sets it anew (`standing`).
import { type Mat4 } from "./math.ts";

/** Where the copies of each part stand, in the model's frame: turned, moved and stretched along their own axes, never mirrored or slanted. A part
 *  that has none at a setting has an empty list; it is stored at a setting at which it has one. */
export type Copies = Readonly<Record<string, readonly Mat4[]>>;
/** `at`: the model's settings by joint, and what only the caller knows of; `size`: a parameter of the model, in metres and radians; `ground`: how high
 *  the ground lies under a place along x, where it is not level. */
export type Layout = (at: Readonly<Record<string, number>>, size: (key: string) => any, ground?: (x: number) => number) => Copies;
export interface Shape { positions: ArrayLike<number>; normals: ArrayLike<number>; indices: ArrayLike<number> }
export interface Standing { positions: number[]; normals: number[]; indices: number[] }

/** Points and faces of a shape, set once for each place. */
export function standing(piece: Shape, places: readonly Mat4[]): Standing {
  const out: Standing = { positions: [], normals: [], indices: [] }, { positions: P, normals: N, indices: I } = piece;
  for (const m of places) {
    const base = out.positions.length / 3, [x0, x1, x2, , y0, y1, y2, , z0, z1, z2] = m as unknown as number[] as [number, number, number, number, number, number, number, number, number, number, number];
    // what stands square on a face turns by these and not by the matrix, wherever that stretches
    const q = [y1 * z2 - y2 * z1, y2 * z0 - y0 * z2, y0 * z1 - y1 * z0, z1 * x2 - z2 * x1, z2 * x0 - z0 * x2, z0 * x1 - z1 * x0, x1 * y2 - x2 * y1, x2 * y0 - x0 * y2, x0 * y1 - x1 * y0];
    for (let i = 0; i < P.length; i += 3) {
      const [x, y, z, a, b, c] = [P[i]!, P[i + 1]!, P[i + 2]!, N[i]!, N[i + 1]!, N[i + 2]!], n = [0, 3, 6].map((r) => q[r]! * a + q[r + 1]! * b + q[r + 2]! * c), long = Math.hypot(...n) || 1;
      for (const r of [0, 4, 8]) out.positions.push(m[r]! * x + m[r + 1]! * y + m[r + 2]! * z + m[r + 3]!);
      out.normals.push(n[0]! / long, n[1]! / long, n[2]! / long);
    }
    for (let i = 0; i < I.length; i++) out.indices.push(I[i]! + base);
  }
  return out;
}
/** Back from where a copy stands to the piece's own frame. */
export function undone(m: Mat4): Mat4 {
  const k = [0, 1, 2].map((c) => m[c]! ** 2 + m[c + 4]! ** 2 + m[c + 8]! ** 2), row = (c: number) => [m[c]! / k[c]!, m[c + 4]! / k[c]!, m[c + 8]! / k[c]!];
  return [...[0, 1, 2].flatMap((c) => { const r = row(c); return [...r, -(r[0]! * m[3]! + r[1]! * m[7]! + r[2]! * m[11]!)]; }), 0, 0, 0, 1];
}
/** The one piece out of a stored row: the first of its copies, back in its own frame. */
export function pieceOf(row: Shape, places: readonly Mat4[]): Standing {
  const n = places.length, points = row.positions.length / 3 / n, faces = row.indices.length / n;
  if (!n || !Number.isInteger(points) || !Number.isInteger(faces)) throw new Error(`a row of ${row.positions.length / 3} points is not ${n} equal copies`);
  const first = (a: ArrayLike<number>, m: number) => Array.from({ length: m }, (_, i) => a[i]!);
  return standing({ positions: first(row.positions, points * 3), normals: first(row.normals, points * 3), indices: first(row.indices, faces) }, [undone(places[0]!)]);
}
