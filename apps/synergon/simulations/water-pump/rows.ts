// The water pumps that are run, each a row: where its values stand, and what the water in front of it is called.
import { waterPump, type Pump } from "./model.ts";

export const cooling: Pump = {
  about: "Start it against a shut valve, throttle it, or let its tank run low, and watch what follows.",
  inertia: "rotor/inertia-wet", impeller: "rotor/impeller", lift: "own/circuit-lift", offered: "own/circuit-suction", low: "own/circuit-suction-low", needed: "required-suction-head", comes: "own/circuit-water", held: "water-content",
  words: { water: "Tank above the pump", full: "The tank is full again", low: "The tank is nearly empty", short: "Too little pressure in front of the pump: vapour and air form in the impeller, and it moves less water. Throttle it or stop it.", spare: "Suction head to spare" }, most: { flow: 1600, head: 140, power: 600 },
};
export const service: Pump = {
  about: "Start it, throttle it, or let the basin run low, and watch what follows.",
  inertia: "bowls/inertia", impeller: "bowls/impellers", lift: "own/basin-lift", offered: "own/basin-cover", low: "own/basin-cover-low", still: "own/basin-cover-still", needed: "own/basin-cover-needed", basin: true, comes: "own/basin-water", held: "own/basin-held",
  turns: ["top-shaft", "coupling-pump-half", "coupling-motor-half", "bowls/impellers", "bowls/pump-shaft", "motor/motor-rotor"],
  words: { water: "Water in the basin", full: "The basin is full again", low: "The basin is nearly empty", short: "Too little water over the inlet: it draws air down from the surface and moves less water. Stop it.", spare: "Water over the inlet to spare" }, most: { flow: 2000, head: 150, power: 700 },
};
export const coolingWater = waterPump(cooling), serviceWater = waterPump(service);
