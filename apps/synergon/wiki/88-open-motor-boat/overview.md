---
title: "Open motor boat: the small fast traffic of the fjord"
tldr: The Grovberg HOLM 6, a fictional open motor boat of 6.1 m with a steering console and one outboard engine of 115 hp, is a component with a model that steers, tilts its engine and shows its lamps; sizes, weights and speeds come from published documents of real boats and engines, the shape is our own, and it is sailed on the practice water by the vessel run.
status: stable
updated: 2026-12-24
order: 1
tags: [boat, vessel, component, maritime]
---

# Open motor boat: the small fast traffic of the fjord

## TL;DR

- **What:** the Grovberg HOLM 6: 6.1 m long, 2.25 m wide, 850 kg without its engine of 180 kg, seven people, 36 knots. A fictional boat
  that stands for the commonest kind on the Oslofjord. Make, model and shape are invented.
- **What it is for:** the small fast vessel in the first maritime scenarios (fog, the boat ahead, the lost link), and the first
  vessel a person will steer by hand in the 3D world. So its helm is the part that has to be right: wheel, lever, seat and eye.
- **What is real:** length, width, weights, people, power, speeds, the engine's angles and the lamps a boat under 12 m shows are
  from manuals, makers' data sheets, test bulletins and the collision regulations; the fact sheet names the source of each.
- **What is not:** every size of the shape. No lines plan of such a boat is published, so hull, console and engine are drawn by
  eye to the published main sizes and marked *assumed*.
- **How it moves:** by [the vessel run](../50-implementation/vessel-run.md), from its weight, power, speeds and turning circle, by the law
  every vessel shares. Trim, planing, wake and how it turns at speed are not in that law.

![The boat from its port bow](../img/open-motor-boat/whole.jpg)
*In the component page's plain light.*

## How it is built

| Part | What it is | How it is known |
|---|---|---|
| Hull | A V bottom with a hard chine, 19° deadrise at the transom, a transom that leans 12°, a bathing platform on each side of the engine | main sizes *documented*; the lines are *assumed* |
| Deck moulding | Sole 0.15 m over the water, a bench across the boat with a back cushion and a locker under its lid, a bow locker, the engine well | *assumed* |
| Console | On the middle line, wheel on its port half, engine lever between wheel and panel, a red stop switch, a foot bar, a windscreen a seated helmsman looks through and a standing one over | sides *documented* on two boats' drawings; sizes *assumed* |
| Outboard engine | Clamp bracket on the transom, swivel bracket that tilts on it, engine and drive that turn in it, propeller | angles, transom height, propeller and weight *documented*; shapes *assumed* |
| Lamps | One two-colour lantern on the middle line at the stem, with a dark plate behind it that hides it from astern; one white lamp seen from all round on a mast at the port quarter that can be pulled out | the rule is *documented*; the place is our choice within it |

Hull, deck moulding and rubbing strake are three closed bodies drawn on the same sections (`assets/open-motor-boat/src/lib/form.ts`),
so they touch along the sheer and can be cut open. The whole model is 14,758 triangles in 32 draws.

**It floats where it is drawn.** The origin lies on the waterline. A scratch program weighs the water the drawn hull pushes aside
(`work/open-motor-boat/float.ts`, not committed): with its keel 0.34 m deep the hull displaces 1,318 kg of sea water, and the
1,262 kg of the boat with two on board and a full tank float 7 mm higher. *Computed* from the drawing, not measured on a boat.

## What moves

| Joint | Signal | What it does |
|---|---|---|
| `J_steering_wheel` | `steer` | Five turns from side to side. The engine (`J_steer`) follows it, 35° to each side |
| `J_tilt` | `tilt` | The engine from trimmed right in (-4°) to tilted right up (70°); at 0° the propeller shaft is level |
| `J_control_lever` | `ahead` | Upright is neutral; ahead to 80° is full ahead, astern to -60° full astern. The gear is in at 35° |
| `J_propeller_main` | none | The propeller's shaft, for whoever spins it |

The task asked for `steer` on the engine with the wheel following. It is the other way round, because the page of Norway sets the
`steer` joint from what follows it (`worlds/norway/vehicle.ts`): with `steer` on the engine the wheel would turn and the engine stand still.

**Within reach.** A person who sits against the backrest has the upright lever 0.57 to 0.59 m from the right shoulder; the arm of a tall man is
0.70 m, that of a small woman 0.56. For full ahead he leans 5 cm forward and she 16. The wheel's lower rim is 0.11 m over the seat's cushion, and a
person who stands has 0.32 m between seat and wheel. *Computed* from the drawing and the platform's two standard bodies; nobody has sat in it.

Each joint was moved through its whole range, and all of them to their limits together (16 poses), the engine tilted right up with full
steer among them: no part comes nearer to another than it lies at rest.

![The helm](../img/open-motor-boat/helm.jpg)
*From the helmsman's seat. The eye is 1.60 m over the water seated and 1.78 m standing; both are our own sums from sole, seat and a person of middle size.*

## What a vessel run can read

| Fact | Value | How it is known |
|---|---|---|
| Weight without engine, fuel and people | 850 kg | *decided*: three boats of this size state 740 to 950 kg |
| Weight of the engine | 180 kg | *documented* |
| With two on board and a full tank | 1,262 kg | own sum |
| Greatest load | 650 kg, seven people | between two boats' plates |
| Power | 84.6 kW (115 hp) at 5,800 rpm | *documented* |
| Top speed | 36 knots | *documented* for a boat of this size and power |
| Cruising speed | 22 knots at 4,000 rpm, 15 l/h | *documented*, one test; one boat's own sheet says up to twice the fuel |
| Leaves displacement going | above 7 knots | *decided* from two tests and the hull's length |
| Planes | from about 14 knots (one test says 9) | *decided*: two tests disagree |
| On the plane after | 3.5 s; 26 knots after 6.4 s | *documented*, one test |
| Turning circle at slow speed | 12 m, about two boat lengths | one test's sentence |
| Turning circle and stopping distance at speed | not stated | nothing published was found |
| Room to swerve at full speed | 48.6 m | the standard's formula for such a boat's test |
| Draught, engine down / tilted up | 0.73 m / 0.34 m | *computed* from the drawing |
| Height over the water | 2.0 m with the light mast, 1.70 m without | own drawing |

Speeds are in km/h in the fact sheet, with knots in each label: the library has no knot unit.

## Taken apart

The light mast is pulled out of its socket; the bench's lid lifts off; the battery comes up out of the locker under it; the outboard
comes off the transom as one piece of 180 kg on a hoist; its propeller comes off its shaft. The fuel tank is fixed under the sole
and the cowl is drawn closed: there is no engine under it.

![Taken apart](../img/open-motor-boat/apart.jpg)
*The component page's "Take apart".*

## From far away

The light version keeps hull, console, seats, engine and lamps and leaves out rails, cleats, wheel, lever, ladder, tank and battery.
The page of Norway shows a vehicle's light version from 40 m.
It is 6,762 triangles in 25 draws, and its hull lies within 18 mm of the drawn lines.

## How it was checked

- A fresh agent reviewed the one-page design with three questions (would a boat owner or a rescue boat's crew accept it; does it fit the
  house's method; could it be simpler). 25 findings; each was checked before it counted. The gravest: two separate sidelights with a
  white lamp off the middle line break rule 23 of the collision regulations; a "turning circle at speed" that was a slow-speed figure;
  `steer` on the wrong joint.
- A second fresh agent read every source again against the fact sheet: 13 corrections, among them dead people counted as craft and a
  cruising range that was not on the page it was said to be on.
- A third fresh agent reviewed the finished model: 15 findings. The gravest: the propeller's blades were left-handed and would have pushed the
  boat astern; a seated helmsman could not reach the engine lever; the lever answered to a word the vessel run does not send; the wheel's rim
  met the knees. All 15 are worked in, and what moved was measured again.

## Open

- Nobody who owns or drives such a boat has looked at it.
- The hull's lines are by eye. How it trims, planes and turns at speed is known from no source yet, and the vessel run says so.
- The dashboard has one dark panel for chart plotter and instruments, without a picture on it, and the red stop switch; the switch's cord is not drawn.
- The sidelights are hidden from about 30° abaft the beam; the rule says 22.5°.
- The bathing ladder is telescopic, drawn stowed and pushed together, and does not swing out.
- The page of Norway does not spin a propeller of a vessel that is driven; no world reads the role `vessel` yet.
