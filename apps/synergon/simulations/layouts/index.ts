// The models whose size is set: each by its name, with its settings and the function that lays it out (shared/copies.ts). They stand here because general code
// names no component, and not in the model's file because then every model would count as made anew (tools/live-models.ts).
import type { Layout } from "../../shared/copies.ts";
import type { Setting } from "../../shared/room.ts";

/** `settings`: the joints of the model that are settings. `outline`: the box round the machine on the floor for these settings, from its floor anchor. `load`: the code comes only when somebody opens one. */
export const LAYOUTS: Readonly<Record<string, { settings: Readonly<Record<string, Setting>>; outline: (at: Readonly<Record<string, number>>) => { min: [number, number]; max: [number, number] }; load: () => Promise<{ layout: Layout }> }>> = {
  "belt-conveyor": {
    settings: {
      J_length: { step: 1 }, J_slope: { step: 1 }, J_belt_width: { choices: [["500 mm", .5], ["650 mm", .65], ["800 mm", .8], ["1,000 mm", 1], ["1,200 mm", 1.2]] }, J_foot_height: { step: .1 },
      J_cover: { choices: [["Open", 0], ["Covered", 1]] }, J_stone_load: { choices: [["None", 0], ["Loaded", 1]] }, J_load_from: { step: 1 }, J_load_to: { step: 1 },
    },
    // the guard behind the tail drum, the hood before the head drum, and across the trestles' feet or the drive
    outline: ({ J_length: L = 0, J_slope: a = 0, J_belt_width: B = 0 }) => { const half = Math.max(1.2 * B, .36 + .64 * B); return { min: [-.45, -half], max: [L * Math.cos(a) + .78 + .8 * B * Math.sin(a), half] }; },
    load: () => import("./belt-conveyor.ts"),
  },
};
