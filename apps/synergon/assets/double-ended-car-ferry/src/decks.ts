// The car deck: its paint, which ends where the drop flaps stand; lane lines, stop lines, a hazard edge at each end and walk strips, all thin
// plates lying on the paint; the frames inside the white sides, which leave the charging hatches their way; and the stair casing on the
// funnel side, with rounded ends and two doors set into the wall that faces the cars.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import { half, section, type Vec2 } from "./lib/form.ts";
import { block, bothWays, formOf, sides, turned, type Six, type Vec3 } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_car_deck: (c) => {
    const k = c.kit, f = formOf(c), deck = c.p("deck.high"), top = deck + c.p("paint.high"), deep = c.p("frame.deep"), end = c.p("deck.long") / 2 - (c.arr("flap.size") as number[])[0]!;
    const inner = (x: number) => half(f, section(f, x), deck) - c.p("shell.thick"), endwise = (m: Mesh) => [m, k.mirrorY(turned(k, m))];
    // the paint: as wide as the frames leave it, so that a gutter of bare plate runs along each side
    const xs = bothWays(c.arr("form.columns") as number[]).map((x) => Math.max(-end, Math.min(end, x))), wide = xs.map((x) => inner(x) - deep);
    const paint = lattice(xs.length - 1, 2, (i, j, s): Vec3 => [xs[i]!, (1 - j) * wide[i]!, s ? deck : top]);

    // lines between the lanes: broken, but for the solid one; an edge line outside the first lane and, beyond the casing, outside the last
    const [thin, solid, thick, dash, gap] = c.arr("lane.line") as [number, number, number, number, number], lw = c.p("lane.wide");
    const mids = c.arr("lane.middles") as number[], reach = c.arr("lane.half") as number[];
    const [cx0, cx1, cy0, cy1, cz0, cz1] = c.arr("casing.box") as unknown as Six, round = c.p("casing.round"), [to, beside, margin] = c.arr("walk.strip") as Vec3;
    const plate = (x0: number, x1: number, y0: number, y1: number) => block(k, [x0, x1, y0, y1, top, top + thick]);
    const line = (x0: number, x1: number, y: number, w: number) => plate(x0, x1, y - w / 2, y + w / 2);
    const white: Mesh[] = [line(-to, to, mids[0]! + (lw - thin) / 2, thin), ...endwise(line(cx1, reach.at(-1)!, mids.at(-1)! - (lw - thin) / 2, thin))];
    mids.slice(1).forEach((m, i) => {
      const y = (mids[i]! + m) / 2, far = Math.min(reach[i]!, reach[i + 1]!), each = dash + gap, n = Math.floor((2 * far + gap) / each), from = (gap - n * each) / 2;
      if (i + 1 === c.p("lane.solid")) white.push(line(-far, far, y, solid));
      else for (let q = 0; q < n; q++) white.push(line(from + q * each, from + q * each + dash, y, thin));
    });
    const [stop, bar] = c.arr("lane.stop") as Vec2, through = mids.filter((_, i) => reach[i]! > stop);
    white.push(...endwise(plate(stop - bar / 2, stop + bar / 2, Math.min(...through) - lw / 2, Math.max(...through) + lw / 2)));
    const [clear, band, across] = c.arr("hazard.edge") as Vec3, yellow = endwise(plate(end - clear - band, end - clear, -across, across));
    const blue = [...endwise(plate(cx1 - round, to, cy0 + margin, cy1 - margin)), plate(cx0, cx1, cy1, cy1 + beside)];

    // the frames: ribs from the deck to the roof's underside where the side is high, and one girder along each side under the hatches
    const [pitch, last, rib] = c.arr("frame.ribs") as Vec3, [free0, free1] = c.arr("frame.free") as Vec2, [low, high, out] = c.arr("frame.stringer") as Vec3;
    const under = (c.arr("roof.high") as number[])[0]!, steel: Mesh[] = [];
    for (let i = -Math.floor(last / pitch); i * pitch <= last; i++) {
      const x = i * pitch, w = inner(x);
      if (x + rib / 2 < free0 || x - rib / 2 > free1) steel.push(...sides(k, block(k, [x - rib / 2, x + rib / 2, w - deep, w, deck, under])));
    }
    steel.push(...sides(k, block(k, [-last, last, inner(0) - out, inner(0), low, low + high])));

    // the stair casing: its lower part has the doors' recesses in its outline, and a leaf stands in each
    const [dw, dh, dd, leaf] = c.arr("casing.door") as [number, number, number, number], doors = [...(c.arr("casing.doors") as number[])].sort((a, b) => b - a);
    const mx = (cx0 + cx1) / 2, my = (cy0 + cy1) / 2, hy = (cy1 - cy0) / 2;
    const o = k.roundedRectOutline(cx1 - cx0, cy1 - cy0, round, c.p("casing.corners"));
    const lower = [...o.slice(o.length / 2), ...o.slice(0, o.length / 2), ...doors.flatMap((x): Vec2[] => [[x + dw, hy], [x + dw, hy - dd], [x - dw, hy - dd], [x - dw, hy]])];
    steel.push(k.translate(k.extrude(lower, dh), [mx, my, cz0]), k.translate(k.extrude(o, cz1 - cz0 - dh), [mx, my, cz0 + dh]));
    blue.push(...doors.map((x) => block(k, [mx + x - dw, mx + x + dw, cy1 - dd, cy1 - dd + leaf, cz0, cz0 + dh])));
    return [k.part("deck_red", paint), k.part("mark_white", ...white), k.part("mark_yellow", ...yellow), k.part("walk_blue", ...blue), k.part("hull_white", ...steel)];
  },
};
