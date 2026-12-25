// Bookcase, group "carcass": sides, top, bottom board, plinth, back, loose shelves on their pins, spare pin holes. Numbers: params/carcass.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { softBox } from "../../../generator/panels.ts";

export const components: GroupModule["components"] = {
  // Node origin: on the floor at the centre of the footprint; x toward the open front. The sides stand on the floor; top and bottom
  // board, the plinth and the back lie between them; each loose shelf lies on four pins, a little short of the front and of each side.
  C_carcass: (c) => {
    const k = c.kit, w = c.p("case.width"), d = c.p("case.depth"), h = c.p("case.height"), t = c.p("case.board"), bk = c.p("case.back"), pl = c.p("case.plinth"), sb = c.p("case.plinth_setback");
    const r = c.p("detail.edge_radius"), f = Math.round(c.p("detail.facets")), n = Math.round(c.p("shelves.count")), inner = w - 2 * t, front = d / 2, rear = -d / 2 + bk;
    // a board from x0 to x1 (front to back), sy wide about y, sz high from z
    const board = (x0: number, x1: number, sy: number, sz: number, y: number, z: number) => k.translate(softBox(x1 - x0, sy, sz, r, f), [(x0 + x1) / 2, y, z]);
    const boards = [1, -1].map((s) => board(-front, front, t, h, s * (w - t) / 2, 0));               // sides, down to the floor
    boards.push(board(-front, front, inner, t, 0, h - t));                                             // top
    boards.push(board(rear, front, inner, t, 0, pl));                                                  // bottom board
    boards.push(board(front - sb - t, front - sb, inner, pl, 0, 0));                                   // plinth, set back from the front
    const back = k.translate(k.box(bk, inner, h - t - pl, { bevel: bk / 4 }), [-front + bk / 2, 0, pl]);
    // loose shelves, spaced evenly between the bottom board and the top board, a pin under each corner, spare holes above and below it
    const [pr, pout, pin] = c.arr("shelves.pin") as number[], play = c.p("shelves.play"), sf = front - c.p("shelves.setback"), lo = pl + t, span = h - t - lo, pins = [], holes = [];
    const [hr, pitch] = c.arr("shelves.holes") as number[], spare = Math.round(c.p("shelves.holes_spare")), proud = c.p("shelves.hole_proud");
    // a pin, or the disc that stands for a spare hole: on the inner face of the side s, at x and z, standing out toward the middle
    const stud = (radius: number, out: number, x: number, s: number, z: number) => k.translate(k.rotate(k.cylinder(radius, out, { segments: 4 * f }), [1, 0, 0], s * Math.PI / 2), [x, s * inner / 2, z]);
    for (let i = 1; i <= n; i++) {
      const z = lo + (span * i) / (n + 1) - t / 2;
      boards.push(board(rear, sf, inner - 2 * play, t, 0, z));
      for (const x of [sf - pin, rear + pin]) for (const s of [1, -1]) {
        pins.push(stud(pr, pout, x, s, z - pr));
        for (let j = 1; j <= spare; j++) holes.push(stud(hr, proud, x, s, z - pr + j * pitch), stud(hr, proud, x, s, z - pr - j * pitch));
      }
    }
    return [k.part("board_white", ...boards), k.part("back_panel", back), k.part("pin_metal", ...pins), k.part("hole_dark", ...holes)];
  },
};
