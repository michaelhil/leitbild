// The layouts there are, each by the model it lays out (shared/copies.ts). The code is fetched only when somebody opens one.
import type { Layout } from "../copies.ts";

export const LAYOUTS: Readonly<Record<string, () => Promise<{ layout: Layout }>>> = {
  "belt-conveyor": () => import("./belt-conveyor.ts"),
};
