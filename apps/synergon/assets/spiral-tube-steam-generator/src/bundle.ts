// The eighty spiral tubes and the two shells with holes that share the lead out over their height. Sizes: params/bundle.toml; how a tube is wound: lib/spiral.ts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, pierced, polar } from "../../../generator/skin.ts";
import { lattice, pipe } from "../../../generator/lattice.ts";
import { BIG, HAND, SMALL } from "./lib/shapes.ts";
import { winding } from "./lib/spiral.ts";
import { plate } from "./unit.ts";

const SIDES = 6;
const circle = (r: number, n: number): Vec2[] => Array.from({ length: n }, (_, i) => [r * Math.cos(i / n * TAU), r * Math.sin(i / n * TAU)]);

export const components: GroupModule["components"] = {
  /** The uppermost and the lowest spiral whole; of the others the outermost turn, the inner end, and a short piece of every turn where the page cuts the model. */
  C_tube_bundle(c) {
    const k = c.kit, w = winding(c), r = c.p("tubes.across") / 2, [front, back] = c.arr("tubes.stub") as Vec2, free = c.p("tubes.free"), [collector] = c.arr("collector.r") as Vec2, neck = c.p("tubes.neck"), [feed] = c.arr("feed.pipe") as Vec2, at = c.p("feed.pipe_at"), g = c.p("look.gap");
    const end = (i: number): Vec3[] => { const n = SMALL / 4; return [...Array.from({ length: n + 1 }, (_, q) => w.bent(i, w.full * q / n)), polar(collector + g, w.mouth(i), w.height(i))]; };
    const whole = (i: number) => { const one = HAND * 4 / 5, n = Math.round(w.turns * one); return pipe([...Array.from({ length: n }, (_, q) => w.on(i, q / one)), ...end(i)], r, 0, SIDES); };
    // where a tube leaves its feed pipe
    const start = (i: number) => { const a = w.start(i), z = w.height(i); return pipe([polar(at - feed + g * 2, a, z), polar(w.radius(0) + r / 2, a, z)], neck, 0, SIDES); };
    const short = pipe([[0, front, 0], [0, back, 0]], r, 0, SIDES);
    const middle = Array.from({ length: w.count - 2 }, (_, n) => n + 1);
    const stubs = middle.flatMap((i) => [0, Math.PI].flatMap((side) => { const first = w.meets(i, side); return Array.from({ length: Math.floor(w.turns - first) + 1 }, (_, n) => k.translate(short, [(side ? -1 : 1) * w.radius(first + n), 0, w.height(i)])); }));
    // the outermost turn in two or three pieces, open where the page cuts
    const outside = middle.flatMap((i) => {
      const off = Math.asin((free + r) / w.radius(1)) / TAU, crossings = [w.meets(i, 0), w.meets(i, Math.PI)].sort((a, b) => a - b), stops = [0, ...crossings.flatMap((q) => [q - off, q + off]), 1];
      return [0, 2, 4].flatMap((q) => { const a = Math.max(0, stops[q]!), b = Math.min(1, stops[q + 1]!); if (b - a < off) return []; const n = Math.max(2, Math.round((b - a) * HAND / 2)); return [pipe(Array.from({ length: n + 1 }, (_, m) => w.on(i, a + (b - a) * m / n)), r, 0, SIDES - 1)]; });
    });
    return k.part("tube_steel", whole(0), whole(w.count - 1), ...stubs, ...outside, ...middle.map((i) => pipe(end(i), r, 0, SIDES - 1)), ...Array.from({ length: w.count }, (_, i) => start(i)));
  },
  C_lead_guide(c) {
    const k = c.kit, [z0, z1] = c.arr("guide.z") as Vec2, [thick, wide] = c.arr("guide.plates") as Vec2, rows = c.p("guide.rows"), [many, few] = c.arr("guide.round") as Vec2, [ho, hi] = c.arr("guide.open") as Vec2, [so, si] = c.arr("guide.slot") as Vec2, pipes = c.arr("tubes.group_at") as number[], g = c.p("look.gap"), turn = (a: number) => (a % TAU + TAU) % TAU, apart = (a: number, b: number) => Math.abs(turn(a - b + Math.PI) - Math.PI);
    const sleeve = ([r0, r1]: Vec2, n: number, half: number, slots: number[], slot: number) => {
      const holes = Array.from({ length: n }, (_, i) => (i + 1 / 2) / n * TAU), all = [...holes.flatMap((a) => [a - half, a + half]), ...slots.flatMap((a) => [a - slot, a + slot]), ...Array.from({ length: BIG }, (_, i) => i / BIG * TAU)].map(turn).sort((a, b) => a - b), angles = all.filter((a, i) => i === 0 || a - all[i - 1]! > 1e-3);
      const high = (z1 - z0) / rows, levels = [z0 + g, ...Array.from({ length: rows }, (_, i) => [z0 + high * (i + 1 / 5), z0 + high * (i + 4 / 5)]).flat(), z1 - g], mid = (i: number) => (angles[i]! + (angles[i + 1] ?? angles[0]! + TAU)) / 2;
      return lattice(angles.length, levels.length - 1, (i, j, s) => polar(s ? r1 : r0, angles[i]!, levels[j]!), { wrap: true, open: (i, j) => slots.some((a) => apart(mid(i), a) < slot) || (j % 2 === 1 && holes.some((a) => apart(mid(i), a) < half)) });
    };
    const inner = c.arr("guide.inner") as Vec2, outer = c.arr("guide.outer") as Vec2;
    const top = plate(c, wide, false), over = k.translate(pierced(k, top.rim, [circle(inner[0], HAND), ...top.holes], thick), [0, 0, z1]);
    const floor = k.translate(k.cylinder(outer[1], thick, { segments: BIG }), [0, 0, z0 - thick]);
    return k.part("guide_steel", sleeve(outer, many, ho, pipes, so), sleeve(inner, few, hi, pipes.map((a) => a + c.p("guide.slot_at")), si), over, floor);
  },
};
