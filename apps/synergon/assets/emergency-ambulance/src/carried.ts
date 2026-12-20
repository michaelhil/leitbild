// What the crew carries out of the vehicle, the fire extinguisher and the waste boxes. Each thing is drawn in its own frame: the middle of
// its underside where params/layout.toml puts it, the axes the vehicle's.
import type { GroupModule } from "../../../generator/assemble.ts";
import { backpack, medicineBag, splintBag, vacuumMattress } from "./lib/carried-bags.ts";
import { fireExtinguisher, wasteAndSharps } from "./lib/carried-boxes.ts";
import { carryingChair, scoopStretcher } from "./lib/carried-frames.ts";

export const components: GroupModule["components"] = {
  C_emergency_backpack: backpack, C_medicine_bag: medicineBag, C_carrying_chair: carryingChair, C_scoop_stretcher: scoopStretcher,
  C_vacuum_mattress: vacuumMattress, C_splint_bag: splintBag, C_fire_extinguisher: fireExtinguisher, C_waste_and_sharps: wasteAndSharps,
};
