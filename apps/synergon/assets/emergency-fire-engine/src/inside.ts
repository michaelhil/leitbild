// What in the cab is a part of its own: the steering wheel, which turns, and the picture of the screen. The rest is drawn with the cab (lib/cab-inside.ts).
import type { GroupModule } from "../../../generator/assemble.ts";
import { steering } from "./lib/cab-inside.ts";
import { six } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_steering_wheel: (c) => c.kit.part("trim_dark", ...steering(c)),
  S_main_screen(c) { const [, , , high, broad] = six(c, "screen.main"), rim = c.p("screen.frame"); return c.kit.part("screen_dark", c.kit.translate(c.kit.sheet(broad - 2 * rim, high - 2 * rim), [-c.p("screen.lift"), 0, 0])); },
};
