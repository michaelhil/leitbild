// The wheelhouse inside: one console.
import type { GroupModule } from "../../../generator/assemble.ts";
import { blocks } from "./lib/plain.ts";

export const components: GroupModule["components"] = { C_bridge_console: (c) => c.kit.part("gear_dark", ...blocks(c, "bridge.console")) };
