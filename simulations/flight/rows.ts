// The six aircraft, each a row of names: which joints, rotors, loads and facts are its own, and where a run begins. What they can do stands in their sheets of facts, how they fly in model.ts.
import type { Flyer } from "./model.ts";

const CAMERA = { pan: "J_camera_pan", tilt: "J_camera_tilt", zooms: true } as const, FOUR = ["front_left", "front_right", "rear_left", "rear_right"], rotors = (...more: string[]) => FOUR.flatMap((f) => (more.length ? more : [""]).map((m) => `C_rotor_${f}${m}`));
const ALL = ["The wind is the same everywhere: none behind the ridge or in a lee, and no air pushed up by the ground.", "Batteries give all they have until they are empty; cold and age are left out."];
const pad = (text = "It stands on the pad. Take off, or pull it up."): Flyer["starts"][number] => ({ id: "pad", label: "On the pad", text, at: [0, 0, 0], stands: true });

export const lifter: Flyer = {
  label: "Fly, carry and come back", about: "Take the levers: put a load on at the pad, take off, fly it out and bring it home while the battery still allows it.", store: "Battery",
  when: { link: "home", low: "home", critical: "land", position: "warn", fence: "stop" }, hands: "place", full: "top-speed", back: "return-height", fence: "fence-near", rotors: rotors("_upper", "_lower"), camera: { tilt: "J_camera_tilt" },
  loads: [{ id: "box", label: "Box with tools", fact: "load-box", own: true, size: "box-size" }, { id: "sack", label: "Sack with rope and blankets", fact: "load-sack", own: true, size: "sack-size" }, { id: "canister", label: "Supply canister", fact: "load-canister", own: true, size: "canister-size" }, { id: "tank", label: "Spray tank, full", fact: "payload", size: "tank-size" }, { id: "heavy", label: "Too much", fact: "load-heavy", own: true, heavy: true }],
  misses: [...ALL, "A load is fixed below it and does not swing; a full tank does not slosh."],
  starts: [pad(), { id: "air", label: "In the air", text: "It holds its place, 20 m up.", at: [-15, 0, 20] }, { id: "loaded", label: "With a full tank", text: "It stands on the pad with a full tank: 95 kg.", at: [0, 0, 0], stands: true, load: "tank" }, { id: "late", label: "Far out, battery low", text: "It is 420 m from home and the battery is nearly low.", at: [400, 130, 40], yaw: 2.4, left: 32 }],
};
export const quadcopter: Flyer = {
  label: "Fly, look and come back", about: "Take the levers: fly along ridge, masts and wires, look at them through the zoom, and come home with a picture of what you found.", store: "Battery",
  when: { link: "home", low: "home", critical: "land", position: "warn", fence: "stop" }, hands: "place", full: "top-speed", back: "return-height", fence: "fence-near", rotors: rotors(), camera: CAMERA, fitted: ["camera-head/mass"],
  loads: [{ id: "parcel", label: "Parcel", fact: "load-parcel", own: true }, { id: "heavy", label: "Too much", fact: "load-box", own: true, heavy: true }], misses: [...ALL, "It does not keep away from obstacles by itself, as many real ones do."],
  starts: [pad(), { id: "air", label: "In the air", text: "It holds its place, 15 m up, before the masts.", at: [45, 0, 15] }, { id: "late", label: "Far out, battery low", text: "It is 430 m from home and the battery is nearly low.", at: [-300, 310, 50], yaw: -.8, left: 17 }],
};
export const caged: Flyer = {
  label: "Fly inside and find the mark", about: "Take the levers: in through the hole in the wall, past the pillars, look at the mark on the far wall, and out again the way you came.", store: "Battery",
  when: { link: "own-track", low: "warn", critical: "warn", position: "warn", fence: "none" }, hands: "place", full: "cruise-speed", rotors: rotors(), camera: { tilt: "J_camera_tilt" }, fitted: ["scanner/mass"], loads: [],
  misses: [...ALL, "Its cage does not bend, and it does not roll along walls; a touch only pushes it back.", "The air that it stirs up in a small room is left out."],
  starts: [{ id: "hole", label: "Before the hole", text: "It holds its place before the hole in the wall.", at: [-47, -35, 1.2], yaw: Math.PI }, { id: "room", label: "In the dark room", text: "It holds its place in the dark room. The way out is behind it.", at: [-55, -35, 1.3], yaw: Math.PI, came: [[-47, -35, 1.2], [-50, -35, 1.2], [-53, -35, 1.2]] }, pad()],
};
export const viewed: Flyer = {
  label: "Fly it by its lean", about: "Take the levers: it goes where it leans, and coasts when you let go. Round the masts and back, first without and then with a parcel.", store: "Battery",
  when: { link: "fall", low: "warn", critical: "fall", position: "none", fence: "none" }, hands: "lean", full: "top-speed", rotors: rotors(), camera: {}, loads: [{ id: "parcel", label: "Parcel, all it takes", fact: "payload", size: "parcel-size" }, { id: "heavy", label: "Too much", fact: "load-box", own: true, heavy: true }],
  misses: [...ALL, "It holds its height by itself; many real ones do not, and can also roll over.", "The picture never breaks up before the link is lost."],
  starts: [pad(), { id: "air", label: "In the air", text: "It is in the air, 10 m up. It goes where it leans.", at: [-40, 0, 10] }, { id: "loaded", label: "With a parcel", text: "It is in the air with its parcel: more than twice the weight.", at: [-40, 0, 10], load: "parcel" }],
};
export const vtol: Flyer = {
  label: "Rotors up, wing away", about: "Take off on its rotors, go over to the wing, circle a place for as long as you like, and bring it back down on its rotors.", store: "Petrol",
  when: { link: "home", low: "home", critical: "land", position: "warn", fence: "circle" }, circles: true, hands: "wing", back: "transition-height", fence: "fence-far", rotors: rotors(), propeller: { parts: ["C_propeller"], full: "propeller-small" }, camera: CAMERA, fitted: ["payload"], loads: [],
  misses: [...ALL, "Petrol burns by the power at its propeller; warming up and a worn engine are left out.", "Its lift battery is not charged again in flight."],
  starts: [{ id: "air", label: "On its wing", text: "It flies on its wing, 150 m up.", at: [-600, 0, 150] }, pad("It stands on the pad. Take off on its rotors, then go over to the wing."), { id: "late", label: "Far out, petrol low", text: "It is 6 km from home and petrol is nearly low.", at: [5000, 3300, 300], yaw: 2.6, left: 15.3 }],
};
export const endurance: Flyer = {
  label: "Watch from high up for a day", about: "Take it over in the air: fly it to a place, let it circle, look down through the zoom, and mind the petrol and the way home.", store: "Petrol",
  when: { link: "home", low: "warn", critical: "glide", position: "warn", fence: "circle" }, circles: true, hands: "wing", turbo: true, fence: "fence-far", propeller: { parts: ["C_propeller"], full: "propeller-large" }, camera: CAMERA, fitted: ["payload"], loads: [],
  misses: ["The wind is the same at all heights; high up it would really be stronger.", "It starts and lands on a runway, which is not here: taking it over in the air is where it begins.", "Ice on its wing is left out."],
  starts: [{ id: "air", label: "In the air", text: "It flies 1,000 m up.", at: [-3000, 0, 1000] }, { id: "high", label: "At its working height", text: "It flies 5,000 m up.", at: [-3000, 0, 5000] }, { id: "late", label: "Far out, petrol low", text: "It is 9 km from home and petrol is nearly low.", at: [8000, 4000, 2000], yaw: 2.7, left: 15.5 }],
};
/** Each by the id of the machine it is for. */
export const ROWS: Readonly<Record<string, Flyer>> = { "heavy-lift-multirotor": lifter, "inspection-quadcopter": quadcopter, "caged-inspection-drone": caged, "first-person-view-drone": viewed, "vtol-surveillance-aircraft": vtol, "long-endurance-aircraft": endurance };
