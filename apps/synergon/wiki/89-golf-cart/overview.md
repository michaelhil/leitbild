---
title: "Golf cart: two seats, two bags and a small course to drive"
tldr: The Grovberg TUE-24, an electric golf cart for two with a roof, a folding windscreen and two golf bags. It is driven by the laws of the patrol car with its own numbers, on a small practice course with a path, two greens, long grass and a sand hollow. Fictional in name, with the sizes of real carts.
status: living
updated: 2026-12-31
order: 1
tags: [golf-cart, component, simulation, driving]
---

# Golf cart: two seats, two bags and a small course to drive

## TL;DR

- **What:** an electric cart for two, 2.36 m long, 1.20 m wide and 1.79 m high, 340 kg, 24 km/h. Make and model, Grovberg TUE-24, are fictional: it stands for its kind and copies no maker's cart.
- **What for:** something small and calm to drive and to look at from close up. Two people sit side by side; each seat is a view.
- **Where:** `/components/#golf-cart?tab=run` drives it on a practice course of its own.
- **Not there:** it is not on the Norway page and has no lighter version for a distance.

![The golf cart from the front left](../img/golf-cart/front.jpg)
*Green with an ivory roof and flash, tan seats, one navy and one red bag.*

![The course seen from the driver's seat](../img/golf-cart/seat.jpg)
*From the driver's seat: the eye is 1.44 m above the ground.*

## Driving it

W A S D or the arrows, Space to brake, C changes the view; on a phone, the stick on the screen. A careful driver then sits at the wheel, at 20 km/h and slower in a bend. The small arrow at the right of the bar opens all levers; with those, or a controller, one drives it oneself: F, N and R choose the direction, P the parking brake.

What there is to notice:

- **It pulls at once** and slows down by itself when the pedal is let go, as electric carts do. In reverse it beeps and goes no faster than 10 km/h.
- **It turns on a circle of 5.6 m**, half that of a car.
- **The ground matters.** The path rolls easily, long grass holds it back, and in the sand hollow it crawls.
- **The body leans** a little in a turn and dips when it brakes.

If the picture is slow, the page draws it coarser by itself and says so ([how finely the driving page draws](../50-implementation/driving-picture.md)).

## What it does, and how far it can be believed

| | The cart here | Expected | Known from |
|---|---|---|---|
| Top speed | 24 km/h | 24 km/h | data sheet |
| Turning circle | 5.6 m | 5.6 m | data sheet |
| 24 km/h to standstill, dry path | 5.1 m | 5.5 m, give or take 1 m | our sum from grip and the time the brakes take |
| The same, wet path | 7.1 m | longer than dry | |
| Once round the path by the careful driver | 74 s | | |
| Fastest in the sand | 10.5 km/h | well below the speed on the path | |
| Lean in the tightest turn, dip when braking | 3.4°, 2.4° | a few degrees | our own estimate |

- **Our own choice:** the speeds of the careful driver, and that the hands never turn harder than 3.4 m/s² to the side.
- **Our own estimates:** grip and rolling resistance of path, grass and sand, how far the body leans, and how fast motor and brakes answer.
- **Left out:** it cannot tip over, which a real cart can in a fast turn or across a slope: here the hands never turn so hard. Nobody is drawn in it, the battery never runs down, the grass keeps no tracks, and nobody else is on the course.

## Its sizes

No single cart was copied. Its sizes lie between those of two much-used makes, whose data sheets stand as sources in its facts:

| | The cart here | The data sheets |
|---|---|---|
| Length | 2.36 m | 2.32 to 2.38 m |
| Width | 1.20 m | 1.20 to 1.24 m |
| Height with its roof | 1.79 m | 1.78 to 1.80 m |
| Between the axles | 1.65 m | 1.64 to 1.66 m |
| Weight, nobody on board | 340 kg | 302 to 330 kg with a lithium battery, 450 kg with lead |
| Top speed | 24 km/h | 19 to 30 km/h |
| Turning circle | 5.6 m | 5.6 m |

Its shape, colours and the round mark on its nose, a tuft of grass, are our own. It bears no word and no logo.

## What can be moved

The upper half of the windscreen folds down over the lower one. The seat cushion tips forward and shows the battery. Steering wheel, front wheels, pedals and direction switch move, by hand on its page and by themselves when it is driven.

## How it is built

Paths are from Synergon's folder, `apps/synergon`.

| | Where |
|---|---|
| Its facts and their sources | `assets/golf-cart/component.toml`: only Synergon has it, so they are not in the shared package |
| Its shapes | `assets/golf-cart/`; nose and tail are two skins told by stations along their outline (`src/lib/shell.ts`) |
| How it drives, and its checks | `simulations/cart-driving/`, a row for the laws of `simulations/patrol-driving/` |
| The course | `simulations/practice-course.ts`: heights and what grows there, as data |
| How grass, path and sand look | `viewer/src/drive-course.ts`; what they weigh and how loud they are under a wheel, `simulations/cart-driving/component.toml` |

Size of the model: 125,006 triangles in 67 draw calls, 3.10 MB. Budget: 150,000 and 72.
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)).
