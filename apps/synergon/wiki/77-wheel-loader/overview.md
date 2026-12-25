---
title: "Wheel loader: a machine that can be driven"
tldr: A wheel loader of 31.6 tonnes, the Grovberg HAL-220, modelled after a real machine from published documents and photographs. It can be looked at, cut open, taken apart, moved and driven, it digs in a heap and loads a lorry, and it has lessons. The make is fictional, the sizes are not.
status: living
updated: 2026-12-24
order: 1
tags: [wheel-loader, component, simulation, driving, training]
---

# Wheel loader: a machine that can be driven

## TL;DR

- **What:** an articulated wheel loader of the 32-tonne class with a bucket of 5.2 m³, faithful to one real machine in form, sizes and behaviour.
  Make and model, Grovberg HAL-220, are fictional. The model carries no name, sign or lettering of the real maker.
- **New for this project:** it is the first component that a person drives. It bends in the middle, digs, tips and can fall over, in the browser, with nothing installed.
- **From:** the maker's data sheet with its scale drawing, the maker's photographs, and manuals and studies of loaders. Nobody measured a real one.
- **Where it stands:** on 2026-12-15, the day it was begun, the model was finished, judged for the last time and repaired. Scripts have driven every lesson; the owner tried an early, plain version. Since 2026-12-23 it also digs crushed stone in the Halden quarry of the Norway page, on real ground, and fills the [tipper truck](../73-tipper-truck/overview.md) there, which a second person can drive. Tests hold that; no person has tried it.
- **Not for:** a licence, a maintenance job or a site decision. Nobody from the trade has tried it yet.

The model has 136,480 triangles in 91 draw calls, and its file is 3.56 MB (build `d2878ec5e034`).
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)). An asset may have 80. The owner raised the limit to 87 for this one on 2026-12-15, so that its pins are parts of their own and bucket and arms come off. Since 2026-12-24 its spec states 91: four more, so that its lamps are parts of their own and each lights by itself. Those four wait for the owner's word. When it was checked and released stands in the [log](../log.md).

![The finished loader from the front left, yellow with a dark bucket and orange rails](../img/wheel-loader/finished.jpg)
*The finished machine, bucket on the ground. Make and badge are our own.*

![The end of the guest's round: the bucket is tipped and the gravel lies on the lorry](../img/wheel-loader/guest-done.jpg)
*The end of the guest's round: 6.9 t on the lorry. The view has risen so that the load is seen.*

## What one can do with it

| | What | Where |
|---|---|---|
| Look | 42 parts, each with what it does and where that is known from, 41 of them with a weight; the model from any side | `/components/#wheel-loader` |
| Cut | the machine cut open along any axis | *Cut open*, or `?cut=-y` |
| Take apart | 22 of the 42 parts come off, and the pins that hold them, in 29 steps in which nothing is in the way | *Take apart*, or `?apart=all` |
| Move | arms, bucket, bend, rear axle, door, frame lock bar: dragged in the picture or set by a value, also with the left panel closed | *Move*, or `?move=yes` |
| Drive | a yard with a heap of gravel and a lorry; cab, outside and rear view; keys, mouse or game controller | `?tab=run` |
| Learn | six lessons, from "drive and stop" to "load the lorry" | `?tab=jobs` |
| Brief | one page for somebody who knows the work, about two minutes to read | `?job=6-load-the-lorry&briefing=yes` |
| Try it as a guest | one guided round with four arrows and four digits | `?job=0-one-round` |
| Work in a quarry, with the truck and a second person | the Halden quarry of the Norway page: real ground, crushed stone, the tipper truck beside it; an invitation brings another person in | `/worlds/norway/?place=halden-quarry&as=loader`; [the Halden quarry in the Norway page](../50-implementation/deployment.md#the-halden-quarry-in-the-norway-page) |

How these addresses work: [the component page](../50-implementation/component-page.md#links). Levers, keys and lessons: [Driving and lessons](driving-and-lessons.md).

A check opens every one of these addresses, and 42 in all, without a fault.

**Lamps.** Since 2026-12-24 five lamps are parts of their own and can be switched: the headlamps, the left and the right indicator, the tail lamps and the brake lamps. The tail lamps light with the headlamps. Each tail lamp is three red bars drawn alike; that the middle one is the brake lamp is our choice.
The beacon and the lamps under the roof's corners stay dark: there is no signal word for an amber beacon or a work lamp. In the loader's own yard no lamp lights yet, because its run (`simulations/wheel-loading/model.ts`) switches none; `bun run render --lit <parts>` shows them lit.

![The loader taken apart: bucket, arms, crank, links and cylinders in front, hood, cab and engine lifted, counterweight, cooler, wheels and tanks moved away](../img/wheel-loader/apart.jpg)
*Everything off that comes off: Take apart, pulled to its end.*

The pins come out first, then what they held. The arms come off before the lift cylinders, which stay on the front frame until the end. Steering cylinders, axles, shafts and gearbox stay where they are;
in a real machine they come out too, with a crane and the frame on stands.

## The machine in numbers

| | | Known from |
|---|---|---|
| Weight ready to work | 31,550 kg | data sheet |
| Length, bucket on the ground; width over the bucket; height of the cab | 9.18 × 3.40 × 3.71 m | data sheet |
| Wheelbase, bend to each side | 3.70 m, 37° | data sheet |
| Bucket | 5.2 m³, about 8.7 t of dry gravel | data sheet; the load is worked out |
| Height under the edge when it tips | 3.22 m | data sheet |
| Engine, top speed | 279 kW, 36.5 km/h | data sheet |
| Tips forward at | 23.8 t straight, 20.9 t fully bent | data sheet |
| Where the pins of the arms sit | a full set | **worked out by us** |
| Work to cut gravel loose | 35 J a kilogram | worked out from a study that measured it |
| Push at the wheels | 296 kN at most | **our estimate** |

The rest, with what is ours and what is not: [Measurements and accuracy](measurements-and-accuracy.md).

## What it is for

- **Understanding the machine:** what each part does, how the arms keep the bucket level, why it bends instead of steering its wheels.
- **First practice:** which way the levers go, the order of the work, the usual mistakes.
- **Research on remote operation:** views, levers, an added delay of up to 0.5 s that holds back levers, pedals and switches alike. The ergonomist who looked
  at the plain model found it "not yet" ready for a study and asked for six changes ([Review](review-and-lessons.md#the-verdicts)). They were made the same day; the ergonomist has not judged them again.
- **Placing it in a room or a yard plan:** outside sizes are within millimetres of the published ones.

**Not for:** judging whether somebody can drive a real loader, work on slopes, stability of a real load, maintenance, or the exact inside of gearbox, pumps and engine.

## Not built

- **The rig does not drive it yet.** The table of levers names the rig's sticks and pedals, but nothing reads them, and the loader's view is not shown on a rig's screen.
- **No remote-operation lesson and no walk-round lesson.** Both were planned ([Driving and lessons](driving-and-lessons.md#what-was-planned-and-is-not-there)).
- **Nothing in Fieldwork or Leitbild uses it.** Its facts stand in the shared library, so either can.

## Pages in this section

1. [How it was done](how-it-was-done.md): the steps, in an order someone else could repeat, with times and wrong turns.
2. [Measurements and accuracy](measurements-and-accuracy.md): what is published, read off a drawing, worked out or our own.
3. [Driving and lessons](driving-and-lessons.md): levers, keys, controller, digging, what a trained driver would miss.
4. [Review and lessons](review-and-lessons.md): the verdicts word for word, what was done about each, what we learned.
