// The shell's pieces: a cap of sheet with upright sides, its rim cut off, open below. Closed solids, as the page's cut wants them.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { Skin } from "../../../../generator/skin.ts";

/** `roof`: its height at each x; it may lean but not bend. `hole`: an opening in it, round the machine's middle. `groove`: between two heights some corners of the outline lie deeper. */
export interface Hood { roof: (x: number) => number; hole?: Vec2[]; groove?: { from: number; to: number; deep: number; corners: number[] } }
export function hood(c: Ctx, outline: Vec2[], { roof, hole, groove: g }: Hood): Mesh {
  const k = c.kit, s = new Skin(), low = c.p("shell.low"), wall = c.p("shell.wall"), edge = c.p("shell.edge");
  const at = (line: Vec2[], z: (x: number) => number) => s.loop(line.map(([x, y]) => [x, y, z(x)])), rim = (x: number) => roof(x) - edge, under = (x: number) => roof(x) - wall;
  const inward = (by: number): Vec2[] => { const all = k.offsetOutline(outline, by); if (!g) return all; const more = k.offsetOutline(outline, by + g.deep); return all.map((p, i) => g.corners.includes(i) ? more[i]! : p); };
  const cut = k.offsetOutline(outline, edge), grooved = inward(0), inner = inward(wall);
  const out = [at(outline, () => low), ...(g ? [at(outline, () => g.from), at(grooved, () => g.from), at(grooved, () => g.to), at(outline, () => g.to)] : []), at(outline, rim), at(cut, roof)], into = [at(inner, () => low), at(inner, rim), at(cut, under)];
  for (const way of [out, into]) for (let i = 0; i + 1 < way.length; i++) s.strip(way[i]!, way[i + 1]!);
  s.strip(out[0]!, into[0]!);
  if (hole) { const high = at(hole, roof), deep = at(hole, under); s.zip(high, out.at(-1)!); s.zip(deep, into.at(-1)!); s.strip(high, deep); }
  else { const x = cut.map((p) => p[0]), mid = (Math.min(...x) + Math.max(...x)) / 2; s.fan(out.at(-1)!, [mid, 0, roof(mid)]); s.fan(into.at(-1)!, [mid, 0, under(mid)]); }
  return s.solid(k, 30);
}
