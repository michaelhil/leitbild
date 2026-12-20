// The lid's sheet: a roof with upright sides and a nose, its rim cut off, open below and at the tail. One closed solid, as the page's cut wants it.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { Skin } from "../../../../generator/skin.ts";
import { both } from "./plain.ts";

/** `half`: the left half of the outline it covers, from the tail to the nose; it stands out over that by `over`. `roof`: its height at each x; it bends only across corners of the outline. */
export interface Cap { half: Vec2[]; over: number; wall: number; edge: number; low: number; roof: (x: number) => number }
export function cap(k: Kit, { half, over, wall, edge, low, roof }: Cap): Mesh {
  const s = new Skin(), whole = both(half), n = whole.length, last = n - 1, tail = k.offsetOutline(whole, -over)[0]![0];
  /** Once round it from the left end of the tail to the right one, so far inside its outer side; both ends stay at the tail. */
  const line = (by: number, z: (x: number) => number) => s.loop(k.offsetOutline(whole, by - over).map(([x, y], i): Vec3 => { const at = i === 0 || i === last ? tail : x; return [at, y, z(at)]; }));
  const [foot, rim, top] = [line(0, () => low), line(0, (x) => roof(x) - edge), line(edge, roof)] as const, [hem, under] = [line(wall, () => low), line(wall, (x) => roof(x) - wall)] as const;
  for (const [a, b] of [[foot, rim], [rim, top], [hem, under], [foot, hem]] as const) s.strip(a, b, true);
  for (const r of [top, under]) for (let i = 0; i + 1 < n / 2; i++) s.quad(r[i]!, r[i + 1]!, r[last - i - 1]!, r[last - i]!);
  // the open end: both sides, the cut rims, the roof between them
  for (const i of [0, last]) { s.quad(foot[i]!, rim[i]!, under[i]!, hem[i]!); s.tri(rim[i]!, top[i]!, under[i]!); }
  s.quad(top[0]!, top[last]!, under[last]!, under[0]!);
  return s.solid(k, 30);
}
