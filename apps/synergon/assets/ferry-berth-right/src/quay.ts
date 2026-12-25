// The abutment, side quay and what stands on it, as on the berth with its quay on the left, mirrored.
import { components as drawn } from "../../ferry-berth/src/quay.ts";
import { sided } from "./lib/other-side.ts";

export const components = sided(drawn);
