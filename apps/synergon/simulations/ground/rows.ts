// The two ground vehicles, each a row of names: which joints, loads and facts are its own. What they can do stands in their sheets of facts, how they do it in model.ts.
import { ground } from "./model.ts";

/** What both do by themselves, word for word as their sheets have it; a test holds one against the other. */
const when = { link: "own-track", low: "warn", critical: "stop", position: "warn", fence: "stop" } as const;

export const carrier = ground({
  label: "Drive, carry and come back", about: "Take the levers: load it at the pad, drive it over bank and crossing, and bring it home before the battery is empty.",
  store: "Battery", when, camera: { pan: "J_camera_pan", tilt: "J_camera_tilt" }, sides: { left: "J_wheel_left", right: "J_wheel_right" }, arm: 1 / 3, eye: "camera-ahead-front", alone: "follow-speed", rough: "payload-rough",
  loads: [{ id: "pallet", label: "Pallet with boxes", fact: "load-pallet/mass" }, { id: "rough", label: "Water, all it takes on rough ground", fact: "payload-rough" }, { id: "full", label: "Boxes, all it takes", fact: "payload" }, { id: "heavy", label: "Too much", fact: "overload", own: true, heavy: true }],
});
export const scout = ground({
  label: "Drive, look and last", about: "Take the levers: drive it where people should not go, stop, raise the mast, and look. Driving empties it, not looking.",
  store: "Battery", when, camera: { pan: "J_head_pan", tilt: "J_head_tilt", zooms: true }, sides: { left: "J_track_left", right: "J_track_right" }, arm: 1 / 4, eye: "camera-ahead-mast", alone: "camera-speed", mast: { joint: "J_mast", tubes: 3 }, flippers: "J_flipper",
  loads: [{ id: "case", label: "Case on its rails", fact: "payload" }],
});
