---
title: "Wheel loader: a machine that can be driven"
tldr: A wheel loader of 31.6 tonnes, the Grovberg HAL-220, modelled after a real machine from published documents and photographs. It can be looked at, cut open, taken apart, moved and driven, it digs in a heap and loads a lorry, and it has lessons. The make is fictional, the sizes are not.
status: draft
updated: 2026-12-15
order: 1
tags: [wheel-loader, component, simulation, driving, training]
---

# Wheel loader: a machine that can be driven

## TL;DR

- **What:** an articulated wheel loader of the 32-tonne class with a bucket of 5.2 m³, faithful to one real machine in form, sizes and behaviour.
  Make and model, Grovberg HAL-220, are fictional. The model carries no name, sign or lettering of the real maker.
- **New for this project:** it is the first component that a person drives. It bends in the middle, digs, tips and can fall over, in the browser, with nothing installed.
- **From:** the maker's data sheet with its scale drawing, the maker's photographs, and manuals and studies of loaders. Nobody measured a real one.
- **Where it stands:** on 2026-12-15, the day it was begun, the five groups were drawn in detail and being joined. Scripts have driven every lesson; the owner tried an early, plain version.
- **Not for:** a licence, a maintenance job or a site decision. Nobody from the trade has tried it yet.

TO FILL: the state after the join (triangles, draws, size of the file, the full check) and the release (date, commit, or "not released").

PICTURE: the finished machine from the front left, bucket flat on the ground, with a person beside it for scale.

PICTURE: the machine in the yard, tipping a bucket on the lorry, seen from outside.

## What one can do with it

| | What | Where |
|---|---|---|
| Look | 42 parts, each with its job, weight and source; the model from any side | `/components/#wheel-loader` |
| Cut | the machine cut open along any axis | *Cut open*, or `?cut=-y` |
| Take apart | 30 of the 42 parts are meant to come out, in an order that makes sense | *Take apart*, or `?apart=all` |
| Move | arms, bucket, bend, rear axle, door, frame lock bar: dragged in the picture or set by a value, also with the left panel closed | *Move*, or `?move=yes` |
| Drive | a yard with a heap of gravel and a lorry; cab, outside and rear view; keys, mouse or game controller | `?tab=run` |
| Learn | six lessons, from "drive and stop" to "load the lorry" | `?tab=jobs` |
| Brief | one page for somebody who knows the work, about two minutes to read | `?job=6-load-the-lorry&briefing=yes` |
| Try it as a guest | one guided round with four arrows and four digits | `?job=0-one-round` |

How these addresses work: [the component page](../50-implementation/component-page.md#links). Levers, keys and lessons: [Driving and lessons](driving-and-lessons.md).

TO FILL: whether every one of these addresses opens on the released page, and whether taking apart works for all 30 parts (the ways out were not written when this page was).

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
  at the plain model found it "not yet" ready for a study and asked for six changes ([Review](review-and-lessons.md#the-verdicts)). They were made the same day; nobody has judged them yet.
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
