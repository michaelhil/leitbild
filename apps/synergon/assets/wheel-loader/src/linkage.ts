// Boom, bell crank, links, bucket and their cylinders. Each is drawn round the pin it turns about; a cylinder along x from its foot pin.
import type { GroupModule } from "../../../generator/assemble.ts";
import { armPins, bellCrank, boom, crankPins, frontLink, guideLever, linkPin, longLink } from "./lib/linkage-arms.ts";
import { bucket, bucketPins, cuttingEdge } from "./lib/linkage-bucket.ts";
import { barrel, halfEye, liftRod, tiltRod } from "./lib/linkage-cylinders.ts";

const DARK = "arm_dark";
export const components: GroupModule["components"] = {
  C_boom: (c) => c.kit.part(DARK, ...boom(c)), C_bell_crank: (c) => c.kit.part(DARK, ...bellCrank(c)), C_long_link: (c) => c.kit.part(DARK, ...longLink(c)), C_front_link: (c) => c.kit.part(DARK, ...frontLink(c)), C_guide_lever: (c) => c.kit.part(DARK, ...guideLever(c)),
  C_bucket: bucket, C_cutting_edge: cuttingEdge,
  C_lift_cylinder_left: (c) => barrel(c, "lift", halfEye(c)), C_lift_cylinder_right: (c) => barrel(c, "lift", halfEye(c)), C_tilt_cylinder: (c) => barrel(c, "tilt", c.p("lanes.middle")),
  // the pins, each group in the part it turns with; the right ones are the left ones' mirror image
  C_bucket_pins_left: (c) => c.kit.part(DARK, ...bucketPins(c)), C_bucket_pins_right: (c) => c.kit.part(DARK, ...bucketPins(c).map((m) => c.kit.mirrorY(m))),
  C_arm_pins_left: (c) => c.kit.part(DARK, ...armPins(c)), C_arm_pins_right: (c) => c.kit.part(DARK, ...armPins(c).map((m) => c.kit.mirrorY(m))),
  C_bell_crank_pins: (c) => c.kit.part(DARK, ...crankPins(c)), C_long_link_pin: (c) => c.kit.part(DARK, linkPin(c, "link_joint", "crank_top")), C_guide_lever_pin: (c) => c.kit.part(DARK, linkPin(c, "guide_joint", "guide_on_boom")),
  C_lift_cylinder_left_rod: liftRod, C_lift_cylinder_right_rod: liftRod, C_tilt_cylinder_rod: tiltRod,
};
