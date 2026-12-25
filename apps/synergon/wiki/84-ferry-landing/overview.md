---
title: "Ferry landing: the land side, and the barrier at the bridge"
tldr: The land side of a fictional Norwegian car-ferry landing as place data the street engine reads (ten waiting lanes, two lanes off the ferry, a ticket point, the connector to the main road, a footway), and the Grovberg BOM 6, a component, the barrier with a stop signal that closes the ferry quay bridge. Sizes from the road authority's handbooks; no cars board yet.
status: living
updated: 2026-12-24
order: 1
tags: [maritime, ferry, component, roads, place]
---

# Ferry landing: the land side, and the barrier at the bridge

## TL;DR

- **What:** two things for the ferry case. The **place**: everything on land behind a ferry quay bridge, as data
  (`simulations/ferry-landing.ts`). The **component**: the Grovberg BOM 6, one barrier unit with its stop signal; two of them close
  the bridge. Make and model are invented.
- **What is real:** the room to wait, the lane widths, the heights under the roof, the barrier's motor, its limit switches and what
  it is locked against come from the road authority's handbooks. Each figure names its source, in the data and on the component's
  fact sheet.
- **What is not:** no real landing is copied. Where the handbooks give no figure, ours is marked *decided* or *assumed*. The barrier's
  stop signal is our addition: no ferry handbook asks for one.
- **What it does not do yet:** no car queues, boards or leaves, and no scene holds ferry, berth and land together. Those are the next
  pieces of work; what they need from this one is under "For whoever builds on it".

![The landing in plan](../img/ferry-landing/plan.svg)
*Drawn from the data by `simulations/ferry-landing-plan.ts`. Every road is drawn as the one line the street engine reads, at its
painted width; the paving between lines that meet in a point is not drawn.*

## The place

The frame is the berth's: metres, the origin on the bridge's centreline at its seaward nose, X towards land, Y to the left seen from
the sea, Z up. The land's road surface begins at X = 19.5 m and lies at +2.20 m, level throughout.

Cars keep to the right. They leave the ferry on the −Y half of the bridge and board on the +Y half. The bridge's walkway is its +Y
edge, so the footway and the shelter lie on +Y, outside the waiting lanes.

| From the bridge landwards | X, m | What |
|---|---|---|
| Barrier line | 23 | two barrier units, shafts at Y = ±6.2, tips 0.4 m apart |
| Marked crossing | 24.5 to 27 | over the quay road, 10.6 m, from the footway to the pick-up bay's path |
| Stop line | 28 | across the boarding half |
| Quay road | 19.5 to 45 | 10.6 m wide, both ways |
| Pick-up bay | 50 to 90 | 3 m, beside the lanes off the ferry, as near the quay as it fits |
| Waiting lanes | 85 to 260 | ten lanes of 175 m: two for lorries of 3.25 m, eight for cars of 3.0 m; number 1 is the outermost |
| Lanes off the ferry | 45 to 300 | two of 3.5 m, one-way, become one at 300 |
| Ticket point | 320 to 336 | three passages under a roof with 4.7 m clear: one of 4.7 m, two of 2.6 m, islands of 2.5 m with a booth each |
| Main road | 400 to 600 | the road from the ferry runs straight on and keeps priority |
| Side road | 470 | meets the main road at a T and gives way |

**Room to wait.** The landing is sized for a ferry of 200 car units. The handbook asks for room on land for one and a half
ferry loads at 5.8 m a unit: 1,740 lane-metres. The ten lanes hold 1,750.

**On foot.** A footway of 3 m runs from the bridge's walkway round the outside of the waiting lanes to the side road and crosses no road.
Its first 5.5 m are 1.4 m wide, the
walkway's width, and pass the barrier line inside the arm's reach, so the lowered arm is in front of people on foot as well.
The arm is a sign to them and no fence. A shelter of 6 × 2.6 m stands about 10 m from the bridge.
The handbook wants the pick-up bay beside the lanes off the ferry, which is the other side. Whoever is picked up there takes the one
marked crossing. Cars that wait to board stand behind it at the stop line. No lamp holds the cars that leave the ferry: they stop for
somebody who crosses, and the queue then stands on the bridge. A real landing would let people cross once the ferry is empty, or move the
bridge's walkway to the other side.

**Light.** Sixteen-metre masts stand every 40 m along both sides of the waiting lanes, ten-metre masts at the quay, the
ticket point and along the roads. None stands in a lane, on the footway or in the bay; the test holds that.

**In the street engine's form.** Every lane, passage and road is a line with a kind, as `packages/street` takes it. The engine
makes one network of them with nothing dropped, and its router finds a way from the main road and from the side road through
each of the ten lanes on to the bridge, and from the bridge by either lane off to both roads. `simulations/ferry-landing.test.ts`
holds all of that, with the smallest bend on a lorry's way (15 m, a lorry turns in 12.5 m).

**Left out, on purpose.** The whole place is dead level; a real one falls about 2 % to its drains. No turning place, no stop for
buses from land and no lane for disabled drivers are drawn, no guard along the shore beside the fences, no kerb or guard post before the
barrier's boxes, no railing between walkway and roadway behind the bridge, no control cabinet and no cabinet for the ferry's shore power.
Whether the barrier's foundations meet the slab that lies in the ground behind the berth's abutment has not been looked at. The ticket point reads number plates in passing, so nothing is
claimed about cars an hour. Signs and road marking stop at the stop line, the lane numbers and the give-way sign.

## The barrier: Grovberg BOM 6

![The barrier unit](../img/ferry-landing/barrier.jpg)
*One unit in the component viewer's plain light: the box with the drive, the arm of 6 m, and the stop signal on its post.*

One unit is a steel box with the drive inside, one lifting arm and a red stop signal on a post beside it. Two units, facing each
other, close a bridge of 12 m between its railings.

| | |
|---|---|
| Arm | 6.0 m from the shaft to the tip, 5.5 m of it the arm itself; a tube of aluminium, 18 kg, with red reflecting fields of 500 mm; its middle 0.95 m above the road |
| Swing | 90 degrees in 10 s; the tip moves at 0.94 m/s on average |
| Drive | a motor of 0.25 kW through gears of 933 to 1; about 560 N·m at the shaft |
| Balance | six steel plates of 21 kg on a lever, 0.90 of the arm's turning force: the arm is meant to stay the heavier and rest on its leg. A real arm would be weighed first |
| Signal | two red lamps of 200 mm that flash in turn, 110 flashes a minute in all, from 8 s before the arm starts down until it is up again; dark while the road is open, and switched off for the night once the arm is down |
| Weight | 544 kg |

**Why two arms.** The handbook advises a pair on a bridge wider than 6 m: the tip of one long arm is fast enough to hurt people
on foot, and the longest arms work badly in strong wind.

**What it is locked against.** The crew runs it, held to run, from the ferry's radio or at the control cabinet. The arm rises
only while the bridge lies in its floating position on the ferry. The bridge is lifted only when the arm's lower limit switch is
made. The emergency system is the exception: there the bridge works without the barrier.

![The drive, cut open, with the arm up](../img/ferry-landing/drive.jpg)
*Cut open, arm up: the motor turns a worm gear inside its housing, its pinion rolls the gear segment, and the segment turns the shaft with the arm on one side and the plates on the other. The small block on the post is the end stop. Below left the junction box with the supply out of the ground.*

**What can hurt somebody.** The fork passes the box at the height of a hand. No sensor stops the arm on a person; only the crew letting go
does. With the arm broken off, the plates are a raised load of 126 kg held by the gears alone: fence it off, keep away, and do not
open the door, run it or crank it; people who know the machine first hold the fork from outside. By crank nothing checks the bridge: raise the
arm only when the ferry lies there with the bridge resting on it, or with somebody posted at the opening. The gap between fence and fork can
crush a hand. The model has no lockable switch and no pin to block the lever; a real one needs both.

**What moves in the model.** The arm with the lever, the plates and the gear segment (`J_boom`); the leg at the tip, which hangs
plumb (`J_leg`, follows the arm); the door (`J_door`); the signal head, which turns on its post so that one unit serves either
side of the bridge (`J_head`). The model comes apart in the order one would take it apart: door, crank, plates, limit switches,
arm, cover, gear motor, signal head. The motor and its pinion do not turn, and the teeth are drawn half a millimetre apart: in mesh
they would run through one another as the arm rises.

**What is ours.** The handbooks give the motor, the stand, the counterweight, the limit switches, the box and the arm's fields.
The fork, the gear segment and pinion, the lever with its plates and the crank are drawn the way makers' barriers of this size
are built. The arm's height and time are borrowed from the rule for barriers on fast roads, which does not cover a ferry quay.
No limit for the arm's push and none for the wind is published, and we invented none. Two rough sums of our own stand in their place:
about 100 N at the tip, and a wind of about 18 m/s across the bridge that the drive can no longer move the upright arm against.

## For whoever builds on it

- **Cars that board** need what the place does not have: a way to hold a queue at the stop line while the arms are down, a
  choice of lane on arrival, and somebody who flashes the two lamps in turn (the lamp word is `stop`; the house's lamp helper
  alternates only blue lamps). The engine reads the quay road as one lane each way and takes widths from a road's kind, not from
  the painted width.
- **The scene of ferry, berth and land** places the two units from `UNITS` (position, turn, head angle). A unit's origin is on
  its shaft, 0.95 m above the road. The fences reach from the bridge's railings to the boxes and on across the side quay's landward end, with a gate for the crew.
- **The level.** The handbook gives +2.20 m in the datum NN1954; the berth calls its zero mean sea level. The two are taken as
  one here, and the difference is small beside the tide.

## Sources

- Road authority's handbook on the land areas of ferry landings (V430), 2014:
  <https://kudos.dfo.no/dokument/d84e6a92-e445-462c-9ca6-34f5ac6bfa48>
- Road authority's handbook on ferry quays, design (V431), 2023: <https://viewers.vegnorm.vegvesen.no/product/859980/nb>
- Road authority's handbook on ferry quays, electro-hydraulic control systems (V432), 2017:
  <https://kudos.dfo.no/dokument/13d98358-c8bb-43e2-bd11-bec37472029e>
- Road authority's standard for traffic signal installations (N303), 2026:
  <https://kudos.dfo.no/dokument/a1b3f4ff-3b93-4bb2-bc57-71551ea73c3a>
- Road authority's standard for safe roadsides and road safety equipment (N101), 2025:
  <https://viewers.vegnorm.vegvesen.no/product/860031/nb>

The component's fact sheet lists all eleven of its sources with the page of each figure.
