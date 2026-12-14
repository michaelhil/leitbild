// The simulations there are, each by the component it runs. The code is fetched only when somebody opens one.
import type { Simulation } from "../shared/simulation.ts";

export const SIMULATIONS: Readonly<Record<string, { name: string; load(): Promise<{ simulation: Simulation }> }>> = {
  "reactor-coolant-pump": { name: "coolant-pump", load: () => import("./coolant-pump/model.ts") },
  "vital-battery": { name: "blackout", load: () => import("./blackout/model.ts") },
};
