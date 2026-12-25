---
title: "The vessel run: one law for every vessel, and a practice water"
tldr: Every component that states the role vessel is sailed by one run on one practice water, by its two handles or by orders of course and speed. How it moves is one law in the shared package packages/sea, read from the vessel's own facts; no vessel is known by name. The water is laid out for each vessel by its own turning and stopping. Held against one published sea trial; what misses is said on the page.
status: draft
updated: 2026-12-24
tags: [vessels, simulation, controls, limits, sea]
---

# The vessel run: one law for every vessel, and a practice water

## TL;DR

- **One law moves every vessel.** It lives in `packages/sea` of the house, so that Leitbild's World and the Norway page can sail the same vessels the same way. It reads five facts every vessel states and up to seven more; no vessel's name is in it.
- **One run, one water.** A vessel is a row that says which facts it states. The practice water has four marks and a quay; its distances are in legs, and a leg is as long as that vessel needs to turn and to stop.
- **Two ways to sail, one table of keys.** By hand: helm and thrust handle. By orders: course in steps of 5 degrees, speed in steps of a knot, and a steersman who carries them out after a stated delay.
- **Held against one published sea trial** of a 149 m container ship. Its stopping distance and tactical diameter are fitted; the time to stop, the advance, the speed kept in a turn and two zig-zags were held back and compared. The misses are stated below and on the run's page.
- **Four vessels are in the table:** the [open motor boat](../88-open-motor-boat/overview.md), the [sailing yacht](../86-sailing-yacht/overview.md), the [car ferry](../84-car-ferry/overview.md) and the [container feeder](../84-container-feeder-ship/overview.md). The run is also tested with a stand-in that is nothing but five facts, and with four other sets of facts as unlike as vessels are; and every vessel of the table sails the exercise by the facts of its own sheet.

## Where it is

| File | What it holds |
|---|---|
| `packages/sea/src/vessel/law.ts` | the law, stepped every tenth of a second; orders with their delay; the steersman |
| `packages/sea/src/vessel/figures.ts` | from a vessel's facts to the law's nine figures, with the rule for each fact nobody states; the stopping and turning trials |
| `packages/sea/src/vessel/hull.ts` | a hull's outline from length and width, the gap between two outlines, the closest approach of two vessels |
| `packages/sea/src/vessel/frame.ts` | longitude and latitude, local metres, true headings |
| `packages/sea/src/vessel/sail.ts` | the speed a sailing vessel tends to in a stated wind |
| `simulations/vessel-run/model.ts` | the run: handles, orders, the quay, what it tells |
| `simulations/vessel-run/component.toml` | the run's own numbers: the delay of an order, its steps, how fast a hand moves the handle |
| `simulations/vessel-run/pilot.ts` | a hand for tests that sails the exercise by orders alone |
| `simulations/practice-water.ts` | the water, as data: marks, quay, wind, where runs begin |

The package's own account, with every call, is `packages/sea/README.md`.

## What a vessel states

Five facts are needed: `length`, `width`, `displacement`, `top-speed` and `power` (the power that brings it to that top speed). Seven more are read where the vessel's row says it states them. For each of those a vessel does not state, the law takes a stated rule, and the run's first notes say in a sentence what was taken.

| Fact | Without it |
|---|---|
| `service-speed` | its top speed: the practice water and the scripted hand use it |
| `stopping-distance`, with `stopping-speed` | full astern pulls as hard as full ahead |
| `reversal-time` | from full ahead to full astern takes the time it sails two of its lengths at top speed |
| `helm-time` | from hard over to hard over takes the same |
| `tactical-diameter`, or `turning-circle` | its turning circle is three and a half lengths across |

A vessel that sails states five facts more: the wind its speeds are given for, how close to the wind it sails, and its speeds close-hauled, with the wind abeam and with the wind astern. Under sail its speed comes from the practice water's stated wind, simply: the sails pull as a screw would. There is no heel and no leeway.

## The practice water

Four marks stand at the corners of a square, one leg apart, and are rounded to starboard. A quay lies up and to port of the last mark; the vessel lies alongside it port side to. A leg is the largest of ten of the vessel's lengths, four times the room its steersman takes to bring it round at service speed, and one and a half times its stopping distance from that speed. So a 15 m boat has legs of some 220 m and a 149 m ship legs of some 2.3 km; marks and quay are sized with the vessel so that they are seen from a leg away. The run goes at the speed of life, as every machine a person drives: the whole round takes the 15 m boat some 6 minutes and a ferry or ship of 140 m some 50. The start "Off the quay" is the short exercise.

Alongside means: slower than 0.1 m/s, within 10 degrees of the quay's line, and the hull no further off the quay's face than its own width. A hull that would go into the quay stops dead where it is, a grave note says at how many knots it touched, and it can only come away. The law has no sideways motion and no lines ashore, so nobody is brought the last metres in: lying close and still is what can be asked.

## How hands reach it

| Lever | Keys | Controller | What it does |
|---|---|---|---|
| Helm | A, D | left stick | comes back when let go; a hand on it takes the course from the steersman |
| Thrust handle | W, S | triggers | stays where it is put; a hand on it takes the speed from the steersman |
| Ordered course | left and right arrow | | one step of 5 degrees for a tap; held, step after step |
| Ordered speed | up and down arrow | | one step of a knot, down to astern |
| Stop | 1, Space | button | orders speed nought |
| Steady | 2, E | button | orders the heading it has |
| Sails | 3, X | button | only on a vessel that sails |

The arrows are the simple way, as on every machine of the house: a guest sails by orders alone. An order takes effect after its delay (one second here; a scene with a bridge team sets its own), and the steersman uses at most half the helm. A tap on an arrow is one step, because a key needs a third of a second to bring a lever to its end, and only a lever at its end walks on.

Readings are in knots and degrees: speed, heading, ordered course and speed, rate of turn, helm, the engine's thrust, distance and bearing of the next mark, and how far the hull is off the quay.

## What it was held against

One published sea trial of a 149 m container ship of 8,400 kW (an accident investigation board's reports; the links are in `packages/sea/test/vessel/trial.test.ts`). The stopping distance and the tactical diameter are fitted; the rest was held back.

| Trial | Measured | The law |
|---|---|---|
| Crash stop from 15.7 knots | 938 m in 234 s | the distance by fitting; 201 to 248 s |
| Advance in a hard turn | 558 m | 7 % short |
| Speed kept in a steady turn | about 0.47 of the approach speed (a published rule of thumb) | 0.48 to 0.54 |
| 10 degrees of new heading with 10 degrees of rudder | after 30 s | a quarter late |
| First overshoot, 10/10 and 20/20 zig-zag | 6.4 and 15.5 degrees | about two thirds of each |
| Coasting to a stop with the screw stopped | 1,171 m | four times too far |

The ranges come from sailing the trial with both published displacements and both published reversal times. A vessel that states no stopping or turning figure rests on the rules above alone, and nothing from the world stands behind those for a ferry or a yacht. For a boat there is one figure: the open motor boat's sheet has a like boat at 30 mph (26 knots) after 6.4 s, give or take 1.5. The law does not read it; with full thrust at once it takes 7.9 s, and on the run 8.8 s, since the hand needs 2 s to push the handle over. So it gathers way too slowly.

## What it leaves out

The run's page lists it under "what to bear in mind"; the list is the law's own (`MISSES`). In short: no wind or current as forces, no sideways motion, no thrusters, no shallow water, no bank or quay effects, no rolling or pitching, a screw that pulls as hard at every speed, and a vessel that coasts too far.

## What is still to come

- **The ferry's two thrusters do not turn yet.** The ship moves as one with a single helm and thrust; its own signals (`steer-1`, `steer-2`, `thrust-1`, `thrust-2`) have no reader. The yacht's sails likewise stand as delivered while it sails: no signal of theirs is driven.
- **A yacht's speed "astern"** is its table's 135 degrees, the only one published; dead before the wind it is really slower.
- **Any other vessel** needs one row in `simulations/index.ts` that names this run, says which of the seven open facts it states, whether it sails, and which parts turn with its screw. The smallest vessel's row stands first, and that is the open motor boat's: the drive check drives the first component of a run in a browser in real time, and a ship does not move a metre in eight seconds.
- **Leitbild's World and the Norway page** use the same calls of `packages/sea`; what each still needs is at the end of the package's README.
