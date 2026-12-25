// The two masts. The lamps they carry are parts of their own (lamps.ts).
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Ctx } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { at, blocks, posts, yards } from "./lib/plain.ts";

/** A dome on a foot: [from the transom, to port, where it stands, radius, height of its foot]. */
const domes = (c: Ctx) => (c.arr("mast.domes") as number[][]).map(([s, y, z, r, foot]) => { const n = c.p("mast.round") / 2; return c.kit.translate(c.kit.revolve([[0, 0], [r! * 0.5, 0], [r! * 0.5, foot!], ...Array.from({ length: n - 1 }, (_, i) => { const a = Math.PI * ((i + 1) / n - 0.5); return [r! * Math.cos(a), foot! + r! + r! * Math.sin(a)] as Vec2; }), [0, foot! + r! + r!]], { segments: c.p("mast.round") }), at(c, s!, y!, z!)); });

export const components: GroupModule["components"] = {
  C_mast_main: (c) => c.kit.part("paint_white", ...posts(c, "mast.main", c.p("mast.round")), ...yards(c, "mast.main_yards", c.p("mast.round")), ...blocks(c, "mast.platforms"), ...blocks(c, "mast.scanners"), ...domes(c)),
  C_mast_fore: (c) => c.kit.part("paint_white", ...posts(c, "mast.fore", c.p("mast.round")), ...yards(c, "mast.fore_yards", c.p("mast.round"))),
};
