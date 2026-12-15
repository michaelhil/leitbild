// Boom, bell crank, links, bucket and their cylinders. Each is drawn round the pin it turns about; a cylinder along x from its foot pin.
import type { GroupModule } from "../../../generator/assemble.ts";
import { bellCrank, boom, frontLink, guideLever, longLink } from "./lib/linkage-arms.ts";
import { bucket, cuttingEdge } from "./lib/linkage-bucket.ts";
import { barrel, halfEye, liftRod, tiltRod } from "./lib/linkage-cylinders.ts";

const DARK = "arm_dark";
export const components: GroupModule["components"] = {
  C_boom: (c) => c.kit.part(DARK, ...boom(c)), C_bell_crank: (c) => c.kit.part(DARK, ...bellCrank(c)), C_long_link: (c) => c.kit.part(DARK, ...longLink(c)), C_front_link: (c) => c.kit.part(DARK, ...frontLink(c)), C_guide_lever: (c) => c.kit.part(DARK, ...guideLever(c)),
  C_bucket: bucket, C_cutting_edge: cuttingEdge,
  C_lift_cylinder_left: (c) => barrel(c, "lift", halfEye(c)), C_lift_cylinder_right: (c) => barrel(c, "lift", halfEye(c)), C_tilt_cylinder: (c) => barrel(c, "tilt", c.p("lanes.middle")),
  C_lift_cylinder_left_rod: liftRod, C_lift_cylinder_right_rod: liftRod, C_tilt_cylinder_rod: tiltRod,
};
