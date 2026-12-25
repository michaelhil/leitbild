// What carries the belt: girders, low rails with their feet, trestles, the cover, and the pull cord along both sides.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../shared/math.ts";
import { bar, leaning, rod, row } from "./lib/pieces.ts";

export const components: GroupModule["components"] = {
  C_girder: (c: Ctx) => {
    const k = c.kit, long = c.p("frame.section"), [deep] = c.arr("frame.depth"), [chord, brace] = c.arr("frame.bars"), top = -chord / 2, low = -deep + chord / 2, m = long / 2;
    return row(c, [k.part("frame_steel", bar(k, [0, 0, top], [long, 0, top], chord), bar(k, [0, 0, low], [long, 0, low], chord), bar(k, [0, 0, low], [0, 0, top], brace, brace, [1, 0, 0]),
      bar(k, [0, 0, low], [m, 0, top], brace), bar(k, [m, 0, top], [long, 0, low], brace), bar(k, [m, 0, low], [m, 0, top], brace, brace, [1, 0, 0]))]);
  },
  C_cross_members: (c: Ctx) => {
    const k = c.kit, long = c.p("frame.section"), [deep] = c.arr("frame.depth"), [chord, brace] = c.arr("frame.bars"), low = -deep + chord / 2, y = c.p("frame.side");
    return row(c, [k.part("frame_steel", bar(k, [0, -y, low], [0, y, low], brace), bar(k, [0, -y, -chord / 2], [0, y, -chord / 2], brace), bar(k, [0, -y, low], [long, y, low], brace))]);
  },
  C_rails: (c: Ctx) => {
    const k = c.kit, [w, h, t] = c.arr("frame.rail"), o: [number, number][] = [[-w / 2, 0], [-w / 2, -h], [w / 2, -h], [w / 2, -h + t], [-w / 2 + t, -h + t], [-w / 2 + t, -t], [w / 2, -t], [w / 2, 0]];
    return row(c, [k.part("frame_steel", k.transform(k.extrude(o, c.p("frame.section")), [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]))]);
  },
  C_legs: (c: Ctx) => { const k = c.kit, [w, foot, t] = c.arr("frame.leg"); return row(c, [k.part("frame_steel", k.box(w, w, 1), k.box(foot, foot, t))]); },
  C_trestles: (c: Ctx) => {
    // one tall, as wide at the top as the frame; both legs of a side lean apart, and the sides lean apart too
    const k = c.kit, [xt, xb] = c.arr("trestle.along"), [yt, yb] = c.arr("trestle.across"), [leg, brace, pad, thick, level] = c.arr("trestle.bars"), at = (x: number, y: number, z: number): Vec3 => [x * (xb + (xt - xb) * z), y * (yb + (yt - yb) * z), z], X = [-1, 1], Y = [-1, 1];
    const levels = c.arr("trestle.levels") as number[], parts = [...X.flatMap((x) => Y.flatMap((y) => [leaning(k, at(x, y, 0), at(x, y, 1), leg), k.translate(k.box(pad, pad, thick), at(x, y, 0))]))];
    levels.forEach((z, i) => {
      for (const x of X) parts.push(bar(k, at(x, -1, z), at(x, 1, z), brace, level)); for (const y of Y) parts.push(bar(k, at(-1, y, z), at(1, y, z), brace, level));
      const next = levels[i + 1]; if (next === undefined) return;
      for (const x of X) parts.push(bar(k, at(x, -1, z), at(x, 1, next), brace, brace, [1, 0, 0]), bar(k, at(x, 1, z), at(x, -1, next), brace, brace, [1, 0, 0]));
    });
    return row(c, [k.part("frame_steel", parts)]);
  },
  C_cover: (c: Ctx) => {
    // a half round of corrugated sheet on hoops: the waves run round it
    const k = c.kit, long = c.p("frame.section"), [r, low, t, high] = c.arr("cover.sheet"), n = c.p("cover.faces"), waves = c.p("cover.waves"), ring = (x: number, rad: number): Vec3[] => Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [x, rad * Math.cos(a), low + rad * Math.sin(a)]; });
    const points: Vec3[] = [], faces: number[] = [], rows = waves * 2 + 1, w = n + 1, half = rows * w;
    for (const inner of [0, 1]) for (let i = 0; i < rows; i++) points.push(...ring((long * i) / (rows - 1), r - inner * t + (i % 2 ? high : 0)));
    const quad = (a: number, b: number, d: number, e: number) => faces.push(a, b, d, a, d, e);
    for (let i = 0; i < rows - 1; i++) { for (let j = 0; j < n; j++) { const a = i * w + j; quad(a, a + w, a + w + 1, a + 1); quad(half + a, half + a + 1, half + a + w + 1, half + a + w); } const a = i * w, b = a + n; quad(a, half + a, half + a + w, a + w); quad(b, b + w, half + b + w, half + b); }
    for (let j = 0; j < n; j++) { quad(j, j + 1, half + j + 1, half + j); const a = (rows - 1) * w + j; quad(a, half + a, half + a + 1, a + 1); }
    const post = c.arr("cover.post"), stand = [-1, 1].map((y) => bar(k, [long / 2, y * r, -post[1]], [long / 2, y * r, low], post[0]));
    return row(c, [k.part("cover_sheet", k.shade(points, faces, { orient: true })), k.part("frame_steel", stand)]);
  },
  C_pull_cord: (c: Ctx) => { const k = c.kit; return row(c, [k.part("cord_red", rod(k, [0, 0, 0], [1, 0, 0], c.p("cord.thick") / 2, c.p("cord.faces")))]); },
  C_cord_posts: (c: Ctx) => {
    const k = c.kit, [w, down, inward, eye] = c.arr("cord.post");
    return row(c, [k.part("frame_steel", bar(k, [0, 0, -down], [0, 0, -eye], w), bar(k, [0, 0, -down], [0, -inward, -down], w), bar(k, [0, 0, -eye], [0, 0, 0], w / 2))]);
  },
  C_cord_switches: (c: Ctx) => {
    const k = c.kit, [x, y, z, r, down, inward] = c.arr("cord.switch"), [w] = c.arr("cord.post");
    return row(c, [k.part("switch_yellow", k.translate(k.box(x, y, z), [0, 0, -z / 2])), k.part("switch_red", rod(k, [0, y / 2, 0], [0, y, 0], r, c.p("cord.faces") * 2)), k.part("frame_steel", bar(k, [0, -y / 2, -down], [0, -inward, -down], w), bar(k, [0, 0, -down], [0, 0, -z / 2], w))]);
  },
};
