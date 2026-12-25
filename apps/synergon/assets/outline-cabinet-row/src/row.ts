// A row of electrical cabinets in outline. Numbers: params/row.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
export const components: GroupModule["components"] = {
  C_cabinets: (c) => {
    const k = c.kit, [d, w, h] = c.arr("row.size") as number[], n = c.p("row.count"), g = c.p("row.gap"), y = (i: number) => (i - (n - 1) / 2) * w!, each = <T>(f: (y: number) => T) => Array.from({ length: n }, (_, i) => f(y(i)));
    return [k.part("cabinet_grey", each((v) => [k.translate(k.box(d!, w! - 0.004, h! - 0.1), [0, v, 0.1]), k.translate(k.box(0.02, w! - 2 * g, h! - 0.1 - 2 * g, { bevel: 0.005 }), [d! / 2 + 0.01, v, 0.1 + g])]).flat()),
      k.part("cabinet_dark", k.translate(k.box(d! - 0.08, n * w!, 0.1), [0, 0, 0]), each((v) => [k.translate(k.box(0.012, w! * 0.5, 0.28), [d! / 2 + 0.024, v, 0.3]), k.translate(k.box(0.012, w! * 0.4, 0.2), [d! / 2 + 0.024, v, 1.65]), k.translate(k.box(0.03, 0.02, 0.16), [d! / 2 + 0.03, v + w! * 0.38, 1.05])]).flat())];
  },
};
