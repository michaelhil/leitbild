// What in the cab turns by itself: the steering wheel. The rest is drawn with the cab.
import type { GroupModule } from "../../../generator/assemble.ts";
import { steeringWheel } from "../../../generator/lorry-cab.ts";

export const components: GroupModule["components"] = { C_steering_wheel: (c) => c.kit.part("cab_dark", ...steeringWheel(c)) };
