// The current collectors, drawn as they lie: the lower arm from its foot back to the knee, the upper one from the knee ahead to the head.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { block, pair, type Six, type Vec2, type Vec3 } from "./lib/plain.ts";

const arms = (c: Ctx) => { const [l, u] = c.arr("collector.arms") as Vec2, [a, b] = c.arr("collector.lies") as Vec2; return { knee: [-l * Math.cos(a), 0, l * Math.sin(a)] as Vec3, head: [u * Math.cos(b), 0, u * Math.sin(b)] as Vec3, l, u }; };
const bar = (c: Ctx, a: Vec3, b: Vec3, r: number) => c.kit.tubePath([a, b], r, { segments: c.p("collector.corners") });
const lower = (c: Ctx) => { const { knee, l } = arms(c), [r, , cross] = c.arr("collector.thick") as Vec3, [y] = c.arr("collector.aside") as Vec2, part = 1 - c.p("collector.short") / l; return c.kit.part("under_dark", bar(c, [0, 0, 0], [knee[0] * part, 0, knee[2] * part], r), bar(c, [0, -y, 0], [0, y, 0], cross)); };
const upper = (c: Ctx) => { const { head } = arms(c), [, r, cross] = c.arr("collector.thick") as Vec3, [y, wide] = c.arr("collector.aside") as Vec2; return c.kit.part("under_dark", ...pair(c.kit, bar(c, [0, y, 0], [head[0], wide, head[2]], r)), bar(c, [0, -y, 0], [0, y, 0], cross), bar(c, [head[0], -wide, head[2]], [head[0], wide, head[2]], r)); };
const strips = (c: Ctx) => c.kit.part("under_dark", ...pair(c.kit, ...(c.arr("collector.strips") as unknown as Six[]).map((b) => block(c.kit, b))));
export const components: GroupModule["components"] = Object.fromEntries([2, 4].flatMap((n) => ([["lower", lower], ["upper", upper], ["head", strips]] as const).map(([what, make]) => [`C_car_${n}_current_collector_${what}`, make])));
