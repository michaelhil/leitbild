// The golf cart as it is driven: a row of the same way of driving that the patrol car has (../patrol-driving/model.ts), with an electric motor, springs, and ground that is not all the same.
// How it does what it does stands there; here is only what is its own: the facts it needs, the course, its words, its switches and what is read off it.
import { choice, driven, moves, n, needs, own, sees } from "../patrol-driving/model.ts";
import { BEGIN, high, kind, SOLIDS, WORLD } from "../practice-course.ts";

const { cylinders: _c, idle: _i, shifts: _s, paceBlue: _b, atOnce: _a, rolling: _r, ...same } = needs, each = { own: true, as: "list" } as const;
export const { simulation, open } = driven({
  label: "Drive",
  about: "Take the wheel of a golf cart: follow the path round the course, go over the grass to a flag, and see what a slope, wet grass and sand do.",
  note: "For a feel of how such a cart goes, stops and turns, and for the fun of it. The cart and the course are made up. Nobody learns from it alone to drive a real one.",
  misses: [
    "It cannot tip over. A real cart can, in a fast turn or across a slope: the driver here never turns so hard.",
    "Nothing is felt: no seat, no bumps, no pedal under the foot.",
    "The grass and the sand stay as they are: no tracks, and no turf that is torn up.",
    "The two bags stand still in their rack. The two people are only a weight, and are not drawn.",
    "The battery never runs down, and motor and brakes never get hot.",
    "When the tyres can give no more it always runs wide. A real cart can also swing its tail out.",
    "Wet grass is the same everywhere. The path and the sand are then as slippery as the grass.",
    "Nobody else is on the course: no players, no balls, no other carts.",
  ],
  needs: {
    ...same, mass: n("mass", "kg", 150, 1500), base: n("wheelbase", "m", 1, 3), track: n("track", "m", .5, 2), rearTrack: n("rear-track", "m", .5, 2), tyre: n("tyre-width", "m", .05, .5), roll: n("tyre-radius", "m", .1, .5), circle: n("turning-circle", "m", 3.5, 15), length: n("length", "m", 1.5, 5), overhang: n("front-overhang", "m", 0, 1.5), width: n("width", "m", .6, 2.2),
    power: n("power", "W", 500, 5e4), peak: n("power-peak", "W", 500, 1e5), top: n("top-speed", "m/s", 2, 20), back: n("reverse-speed", "m/s", .5, 10), pull: n("pull-most", "N", 200, 1e4, own), gear: n("motor-gear", "1", 1, 40, own),
    resists: n("ground-resistance", "1", 0, 1, each), grips: n("ground-grip", "1", .1, 2, each), loud: n("ground-sound", "1", 0, 1, each),
    leans: n("lean", "rad", 0, .1, own), dips: n("dip", "rad", 0, .1, own), swings: n("springs", "Hz", .3, 5, own), dies: n("damping", "1", .1, 1.5, own), sideMost: n("side-most", "m/s2", .5, 6, own), paceGreen: n("driver-speed-green", "m/s", .5, 10, own),
    tips: n("switch-tips", "rad", .05, 1.5, own), folds: n("screen-folds", "rad", .5, 3.2, own), foldTime: n("screen-time", "s", .1, 10, own),
  },
  where: { begin: BEGIN, solids: SOLIDS, world: WORLD, high, kind }, lamps: ["head", "brake"],
  starts: {
    dry: { label: "Dry grass", text: "The path goes once round the course. The first green, with its flag, lies ahead, a little to the left." },
    wet: { label: "Wet grass", wet: true, text: "It has rained. It stops later, and runs wide if you turn too fast." },
  },
  settings: [choice("windscreen", "Windscreen", ["up", "Up", ["KeyG", "Digit1", "button12"]], ["folded", "Folded", ["KeyG", "Digit1", "button12"]])],
  says: { windscreen: { up: "The windscreen is up.", folded: "The windscreen is folded down: you have the wind in your face." } },
  sees: [sees("speed", "Speed", "km/h", 0, 30, 0, { simple: true }), sees("stops", "Stops in, with a second to react", "m", 0, 25, 0, { short: "Stops in", simple: true }), sees("used", "Grip in use", "%", 0, 100, 0, { short: "Grip", part: "wheel" }), sees("battery", "Power from the battery; below nought it is charged", "kW", -5, 8, 1, { short: "Power", part: "battery" })],
  moves: [
    moves("lean", "Body leans, left side up", "deg", -5, 5, "J_lean"), moves("dip", "Body dips, nose down", "deg", -3.5, 3.5, "J_dip"), moves("direction", "Direction switch", "deg", -20, 20, "J_direction_switch"), moves("windscreen", "Upper half of the windscreen", "deg", 0, 178, "J_windscreen"),
    moves("hum", "Turns of the motor in a second", "Hz", 0, 80), moves("effort", "How hard the motor works, of what it can", "1", 0, 1), moves("rolls", "Speed over the ground, as loud as gravel would be at it", "km/h", 0, 30), moves("back", "Goes back, or is about to", "1", -1, 0),
  ],
  sounds: { hum: "hum", effort: "effort", rolls: "rolls", slips: "slip", knock: "touches", horn: "horn", back: "back" },
});
