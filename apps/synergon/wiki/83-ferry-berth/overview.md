---
title: "Ferry berth: a bridge that follows the tide and the ferry"
tldr: The Grovberg KAI 18, a fictional Norwegian ferry berth for a large double-ended car ferry, is a component whose 18 m quay bridge turns on its bearings and hangs in two hydraulic cylinders; the bridge's sizes and weights are the road authority's published standard, the quay follows its handbooks, and what neither gives is chosen and says so.
status: draft
updated: 2026-12-24
order: 1
tags: [ferry, berth, harbour, component, maritime]
---

# Ferry berth: a bridge that follows the tide and the ferry

## TL;DR

- **What:** the Grovberg KAI 18: a ferry quay bridge 18.85 m long and 12 m wide with its two lifting towers, the abutment it
  turns on, and a side quay of 110 m with 13 fender panels. Make and model are invented.
- **What is real:** the bridge is the road authority's standard bridge of that size, from its published drawings: five
  girders, plate deck, front beam with the nose that lies on the ferry, lifting beam, railings, weights. The towers, the
  quay and the fender panels follow the authority's handbooks for ferry berths.
- **What moves:** one joint. The bridge turns on its bearings from 4.98° down to 7° up, which puts the deck at its nose
  between 0.63 and 4.40 m over mean sea level. The cylinders, the apron at the land end and the rubber cones follow. A scene
  sets the slope; it has no signal word of its own.
- **What it is for:** a place for a ferry to lie, with the measures a ferry's end and a road on land must meet. It is not
  a design for any real berth.

![The berth from land](../img/ferry-berth/whole.jpg)
*The whole berth, seen from land: the bridge and its towers in front, the side quay with the fender panels behind.*

## How the bridge is carried

| Part | What it does | How it is known |
|---|---|---|
| Five main girders | Span 18.09 m from the bearings on the abutment to the nose. Under each land end a round bar rocks on a steel plate; that line, 0.93 m under the deck, is the hinge | *documented*: the standard's drawings |
| Front beam and nose | A tube of 508 mm that lies on a shelf in the ferry's end, with a slot behind it for the ferry's locking hook | *documented* |
| Lifting beam | Crosses under the girders 12.1 m from the bearings; its ends stand up beside the bridge and hold the cylinders' lower pins | *documented* |
| Two towers and cylinders | A cylinder hangs from each tower's head, rod down. With no ferry in, the bridge hangs in them; on the ferry the oil runs free and the bridge floats | towers *shown for orientation* in the standard's model; stroke (how far a rod travels) 3.3 m *chosen* from the handbook's usual ones |
| Safety beam | Joins the towers near the water and catches the bridge a few centimetres under its lowest working position, should a hose burst | its level is *worked out* for this place |
| Rubber cones | One behind each girder, bolted to the bridge and bearing on the abutment's wall: they take the blow of a berthing ferry | *documented* |
| Apron | A hinged plate of 1 m at the land end. Its tail lies on a steel plate on the abutment that slopes towards the bridge, so it stays down on the road as the bridge moves | *documented* |

![The bridge cut along its middle](../img/ferry-berth/cut.jpg)
*Cut open along the middle. Left: the bridge with the lifting beam under it and the safety beam below. Right, its land end: the
round bar on its steel plate, the rubber cone between bridge and abutment, and the apron on its sloping plate.*

## How far it goes, and why

The road authority's rules allow a slope of 7° on a ferry quay bridge, and a ferry's car deck may be 1.7 to 2.8 m over the
water at its end. The handbook puts the lowest position a metre over the lowest tide. At this place the tide is small, 0.66 m
between the lowest and the highest, but weather moves the sea far more: 1.38 m up and 0.97 m down once in twenty years.

| | Slope | Deck at the nose, over mean sea level |
|---|---|---|
| Lowest working position | 4.98° down | 0.63 m |
| Level | 0° | 2.20 m |
| Upper stop | 7° up | 4.40 m |

Between the stops a rod travels 2.52 m of its 3.3 m. The build solves the linkage and stops if a pin would be more than a
millimetre from its eye. As the bridge goes up, its nose also moves towards land, by 0.25 m at the upper stop, because the
bearings lie under the deck: a ferry in the berth has to follow the nose, not a fixed point.

![The bridge at its two stops](../img/ferry-berth/stops.jpg)
*Down, and up: the cylinders' rods go in and out, and the apron stays on the abutment.*

No tool sweeps this model for collisions: the rubber cones are drawn sinking into their seats as they are squeezed, which
a sweep of rigid parts reads as a crash. Where each moving part is at the two stops was worked out in numbers instead, twice
and independently. The tightest places: 22 mm between the girders and the safety beam at the lowest position, 15 mm
between the lifting beam's slide shoe and a tower's guide plate (the standard's own gap), 65 mm of rod left at the upper stop.

## The side quay

A slab of concrete 6 m wide on two lines of steel pipe piles, with pairs of raking piles (piles driven at a slant) that take a ferry's push. Along its
front stand 13 fender panels: steel shields faced with sliding plates, each on legs to the bottom, with rubber elements
between shield and quay and chains to hold it. They are closer together at the inner and outer ends, where a ferry strikes
most; the outermost has four rubber elements, the others two. The handbook's guide levels for this part of the country are for the tide alone; here the panels reach from 0.5 m under
to 4.5 m over mean sea level, so that the ledges of a ferry with a car deck of 2.65 m bear on them at the water levels of
twenty years. Three bollards, three ladders, a machine house for the hydraulic unit, three light masts and a red light at
the outer end are the handbook's too.

![The fender panels from the sea](../img/ferry-berth/panels.jpg)
*From where a ferry comes in.*

## With the quay on the right

The standard and the handbook allow either side, and berths are built both ways. `ferry-berth` has its side quay and walkway on
the left, seen towards land; `ferry-berth-right` (the KAI 18 R) has them on the right. It is a component of its own, drawn by the
same code and mirrored in the plane of the bridge's centreline. The origin, the parts' names, the joints, the lamps and their words are
the same; the datums on the quay lie on the other side. Its fact sheet states only what differs. A test
(`generator/ferry-berth.test.ts`) holds the two together.

Two places differ on purpose. A double-ended ferry does not turn on its crossing, so at the far end its charging socket lies
further out: `D_charger` stands at 75 m from the bridge's front instead of 65, and `D_mooring_2` at 65 instead of 75.

![The berth with its quay on the right](../img/ferry-berth/right-whole.jpg)
*The same berth the other way round, seen from land.*

## Lamps

Four lamps in a row on the machine house tell the ferry's crew how the bridge is: white, the emergency current from the
ferry is right; yellow, a command arrives; green, the bridge floats on the ferry. The handbook asks for four colours and
names three; the fourth is drawn red, for a fault, and is *assumed*. Each lamp is switched by its own word (`ferry-power`,
`radio`, `floating`, `fault`), the floodlights by `flood`, the red end light by `marker`.

## Not in it

- **Mooring units and a charging tower.** The crossing this berth is laid out after has both. Only their places are in the model
  (`D_mooring_1`, `D_mooring_2`, `D_charger`); they are components to make next.
- **The traffic barrier, its house and everything on land**: they are the land's.
- **Taking it apart.** Cylinders, cones and fender panels are changed on site, and the fact sheet says how, but the page does
  not show it.
- **Twist.** A real bridge twists up to 5° when the ferry heels; one joint cannot show that.
- **Lifebuoys** on the quay, hoses, cables and the hydraulic unit inside its house.
- **The ferry's flap** belongs to the ferry. The bridge ends in a rigid nose.
- The two roll gates that belong to a bridge are drawn parked along its railings; where they stand in use is not in the
  standard.

## Open

- The loads on the fact sheet are those of the rules' class up to 4,000 t; the ferry this berth is sized for is heavier,
  and a real berth for it would be reckoned on its own.
- On a model of 130 m the component page cannot show a lamp or a pin close up.
- A quay builder and a ferry mate have not looked at it.
