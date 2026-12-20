// Medical devices and oxygen. What each looks like: src/lib/devices-*.ts; sizes: params/devices.toml; where each is: params/layout.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { monitor, suction } from "./lib/devices-bedside.ts";
import { compressor } from "./lib/devices-compressor.ts";
import { oxygenCylinder, oxygenPanel, oxygenRegulator, oxygenSupply, portableOxygen } from "./lib/devices-oxygen.ts";

export const components: GroupModule["components"] = {
  C_patient_monitor: monitor, C_suction_unit: suction, C_chest_compressor: compressor, C_oxygen_supply: oxygenSupply, C_oxygen_cylinder: oxygenCylinder,
  C_oxygen_regulator: oxygenRegulator, C_oxygen_panel: oxygenPanel, C_portable_oxygen: portableOxygen,
};
