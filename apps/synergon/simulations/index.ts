// The simulations there are, each by the component it runs. The code is fetched only when somebody opens one.
import type { Simulation } from "../shared/simulation.ts";

export const SIMULATIONS: Readonly<Record<string, { name: string; load(): Promise<{ simulation: Simulation }> }>> = {
  "motor-operated-gate-valve": { name: "valve-stroke", load: () => import("./valve-stroke/model.ts") },
  "pressurizer-relief-valve": { name: "stuck-relief", load: () => import("./stuck-relief/model.ts") },
  "reactor-coolant-pump": { name: "coolant-pump", load: () => import("./coolant-pump/model.ts") },
  "cooling-water-pump": { name: "water-pump", load: async () => ({ simulation: (await import("./water-pump/rows.ts")).coolingWater }) },
  "service-water-pump": { name: "water-pump", load: async () => ({ simulation: (await import("./water-pump/rows.ts")).serviceWater }) },
  "recirculating-steam-generator": { name: "swell-and-shrink", load: () => import("./swell-and-shrink/model.ts") },
  "main-steam-isolation-valve": { name: "half-shut", load: () => import("./half-shut/model.ts") },
  "vital-battery": { name: "blackout", load: () => import("./blackout/model.ts") },
  "coolant-pressurizer": { name: "holding-pressure", load: () => import("./holding-pressure/model.ts") },
  "wheel-loader": { name: "wheel-loading", load: () => import("./wheel-loading/model.ts") },
  "tipper-truck": { name: "truck-hauling", load: () => import("./truck-hauling/model.ts") },
  "police-patrol-car": { name: "patrol-driving", load: () => import("./patrol-driving/model.ts") },
  "emergency-fire-engine": { name: "fire-engine", load: () => import("./fire-engine/model.ts") },
  "reactor-pressure-vessel": { name: "heat-after-shutdown", load: () => import("./heat-after-shutdown/model.ts") },
  "control-rod-drive": { name: "counter-and-rod", load: () => import("./counter-and-rod/model.ts") },
  "turbine-driven-feedwater-pump": { name: "cold-steam-line", load: () => import("./cold-steam-line/model.ts") },
  "heavy-lift-multirotor": { name: "flight", load: async () => ({ simulation: (await import("./flight/model.ts")).flight((await import("./flight/rows.ts")).lifter) }) },
  "inspection-quadcopter": { name: "flight", load: async () => ({ simulation: (await import("./flight/model.ts")).flight((await import("./flight/rows.ts")).quadcopter) }) },
  "supply-ground-vehicle": { name: "ground", load: async () => ({ simulation: (await import("./ground/rows.ts")).carrier.simulation }) },
  "vtol-surveillance-aircraft": { name: "flight", load: async () => ({ simulation: (await import("./flight/model.ts")).flight((await import("./flight/rows.ts")).vtol) }) },
  "caged-inspection-drone": { name: "flight", load: async () => ({ simulation: (await import("./flight/model.ts")).flight((await import("./flight/rows.ts")).caged) }) },
  "first-person-view-drone": { name: "flight", load: async () => ({ simulation: (await import("./flight/model.ts")).flight((await import("./flight/rows.ts")).viewed) }) },
  "scout-ground-vehicle": { name: "ground", load: async () => ({ simulation: (await import("./ground/rows.ts")).scout.simulation }) },
  "long-endurance-aircraft": { name: "flight", load: async () => ({ simulation: (await import("./flight/model.ts")).flight((await import("./flight/rows.ts")).endurance) }) },
};
