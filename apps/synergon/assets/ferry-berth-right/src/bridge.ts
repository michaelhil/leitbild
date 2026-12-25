// The bridge, as on the berth with its quay on the left, mirrored.
import { components as drawn } from "../../ferry-berth/src/bridge.ts";
import { sided } from "./lib/other-side.ts";

export const components = sided(drawn);
