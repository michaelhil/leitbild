---
title: "Wheel loader: measurements and accuracy"
tldr: Outside sizes, weights, speeds and forces are published and met, most within 10 mm. Forms are read off a scale drawing and photographs. The pins of the arms are worked out so that the published table comes out. Gearbox, pumps, most of the engine and everything no picture shows are our own design, and each such number says so.
status: living
updated: 2026-12-24
order: 3
tags: [wheel-loader, measurement, accuracy, sources]
---

# Wheel loader: measurements and accuracy

## TL;DR

- **Solid:** everything the maker publishes: sizes, angles, speeds, oil flows, cylinders, tipping loads. The model meets them within 10 mm and 0.2°, with one exception.
- **The exception:** with the bucket fully tipped the edge digs 1.33 m deep where 1.40 m is published.
- **Worked out:** the pins of arms, crank, links and cylinders. They were *fitted* to the published table, so that the table comes out proves nothing about the pins.
- **Our own:** gearbox, pumps, most of the engine, undersides, and all that no picture shows. The [list](#what-is-our-own-design) is below.
- **Never measured:** no one has held a tape against a real machine, and nobody from the trade has looked.

## How each number is known

Every number of the model stands in `assets/wheel-loader/params/*.toml` with its class, its range where one can be given, and its evidence. Counted in the build of 2026-12-24:

| Class | Records | Means here |
|---|---|---|
| document | 186 | stated in the data sheet, or read off its scale drawing |
| photo | 4 | measured in one of the maker's photographs, with the scale it was measured by stated |
| assumed | 485 | ours: a size set by eye from the maker's photographs, a form no source shows, a thickness, a radius, how finely something round is drawn, which way a part comes off |

Until 2026-12-24 the table had 84 records under photo and 405 under assumed. Eighty of the 84 named no calculation: each is a size set by eye from a photograph. They are now classed as assumed. No value and no range changed.
The four that stay are the two steps of the right ladder, the orange loop over them and its feet: measured in a photograph taken square from the right, scaled by the two pins beside it.

The facts about the machine (weights, speeds, pressures, what to check before driving) stand apart, in the shared library, with 25 numbered sources. The component page shows
them at each value. The numbers in brackets here are those of that list:

- [1] the maker's data sheet of this machine, 2026 edition, 16 pages. Sizes and the scale drawing: page 8. Engine and speeds: page 6. Oil and cylinders: page 7. Weights and buckets: page 10.
- [2] the data sheet of the generation before it, 2018: the cross-check.
- [4], [5] two dealers' sheets of the tyre. [6], [7] weight tables of two loaders of another maker, from which the weights of parts are scaled.
- [9] the [army manual of a loader of 24 t](https://constructionloader.tpub.com/TM-5-3805-291-10/TM-5-3805-291-1000071.html), in the public domain; [20] the manual of a smaller, older loader of the same maker. The manual of this machine is not public.
- [18] [ISO 15817:2012](https://cdn.standards.iteh.ai/samples/46237/c73245c6e77147ffa61744404e14e70b/ISO-15817-2012.pdf), remote control, free pages;
  [22] [a thesis on loading without a driver](https://www.diva-portal.org/smash/get/diva2:1261019/FULLTEXT01.pdf); [23] [a study of 18 operators](https://www.diva-portal.org/smash/get/diva2:658140/FULLTEXT01.pdf).

A second reader held 134 of the 153 facts that name a source against it; the other 19 rest on sources the first reading had settled. All sizes, forces, speeds and oil amounts agree. What was wrong and is put right:

- **Load in the bucket, at most: 9.0 t, not 10.4.** We had taken half the tipping load, the rule of the trade. The maker's own chart of buckets ([1] p. 11) ends lower for this one. Ordinary gravel stays inside it (8.7 t), a full bucket of wet gravel does not.
- A speed limit for the steering lever came from the manual of an older, smaller loader. For this machine the maker names none; the number is gone.
- The fuel of an hour is an average over months that the maker guarantees, not the most it can burn.
- Lengths "with teeth" were those of a bigger bucket; the order before leaving the machine put the brake before the bucket; a battery switch was asked for that the manual wants only for a machine that stands for a month.

Not read by anybody: the manual of the generation before, open on a website for manuals, 318 pages as pictures, in Spanish. Idle and highest engine speed and the tyre pressure, which are empty in our list, may stand in it.

## Ours beside the published numbers

Measured in the built file of the frozen plain model. The pins were fitted to most of these.

| | Published | Ours |
|---|---|---|
| Bucket's pin at the top | 4.64 m | 4.640 m |
| Height and reach when it tips 45° | 3.22 m, 1.34 m | 3.220 m, 1.339 m |
| Rolled back on the ground, carried, at the top | 43°, 47°, 56° | 43.0°, 46.9°, 56.0° |
| Tipped at the top | 48° | 48.0° |
| Turning radius, outside and inside of the tyres | 7.10, 3.96 m | 7.104, 3.954 m |
| Length, bucket on the ground | 9.18 m | 9.184 m |
| Digging depth, bucket level | 0.125 m | 0.125 m |
| **Digging depth, bucket fully tipped** | **1.40 m** | **1.334 m** |
| Highest place of the raised bucket | 6.37 m | 6.376 m, while it tilts; 6.08 m with the bucket level. That the published height means this is our reading |

**How the machine behaves** was held against 20 lines of the yardstick; all are inside their limits (`bun simulations/wheel-loading/table.ts` prints them, each marked *fitted* or *held back*).
Held back, so a real test: tyre tracks, the good bucket, spinning wheels and their two cures, what spills, braking, the short round.
Fitted: time to raise the arms, speeds in the gears, the tipping loads straight and at full bend. The published tipping load at 35° was not used and comes out right, 21.15 t.
The yardstick had 24 driving tests (D1 to D24). The table prints D1 to D21 without D13; what became of D22 to D24 is not recorded.
One line, a bent machine at the heap (D13), was not made, and the line for a bucket rolled back at once (D10) always arrives at walking pace, so it does not see that a fast one fills ([known weaknesses](driving-and-lessons.md#within-what-limits-it-is-honest)).

## What is read off drawing and photographs

Outlines of frames, arms, crank, links, cab, hood and mudguards; places of lamps, rails, ladders, hinges and holes; the wheel's bowl and bolts; the tread; the tail in its four layers;
the inside of the cab as far as the photographs from the open door show it. By our own ranges good to about 20 mm where the drawing shows it and 30 mm from photographs, at worst some 40 and 70 mm.
Nearly all sizes from photographs are set by eye, so their ranges are our judgment and not the spread of a measurement.

Small things that are not right, seen only from near:

- a kink at the nose of the front mudguard; each lamp is one housing where the original has two; the amber lamps in the tail's sill are dark
- the orange loop at the head of the ladder ends in the air, some 2 cm above its plate
- from the seat's side the steering column is a smooth tube where the original has a bellows, and the wheel's hub hides the lower half of the small screen
- the mirrors show sky and ground only as a blur, and not what is behind; the small screen is dark, the large one lit only while one drives: the load, and going backwards the rear camera. What it shows is our own layout

## What is our own design

No open source shows these. They are drawn so that they are believable, fit and weigh about right, and their evidence says "Own".

| Where | What |
|---|---|
| Arms | all pins as a set (fitted); the brackets that carry the crank on the cross tube, and those of the guide lever; how arms and crank go on where the drawing hides them; thickness of most plates |
| Bucket | everything under the hinges and the whole underside; the inside as scraped steel; plate thickness |
| Joint in the middle | which half the bearing drum belongs to, gussets, inner end of the upper pin; hoses, each drawn in two halves that meet on the joint's axis, where one real hose bends |
| Steering cylinders | their form and place. The drawing hints at a place higher and farther out; ours was kept because the pins were frozen |
| Drive | the gearbox with converter and its gears; where the three pumps sit; the shafts and their joints; the noses, bearings and hollow of the axles |
| Engine | drums, filters and colours from photographs; the rest of the block, and how it sits |
| Rear | inside of the counterweight; cross plates and axle bearings of the rear frame; tank tops; where the fuel is filled in |
| Cab | pedals, foot of the seat, rear wall, rear window; order and number of the switches |
| Weights | of every part but tyres and engine: estimates that add up to the published total |

**Held against the drawing:** each part was weighed as drawn, its volume times its density, and every one lies inside the range of its estimate. Together they come to 29,850 kg; with oil,
fuel, operator and what is not drawn, 31,550 kg. Some densities were chosen so that a part drawn as a closed shell weighs what it should, so this shows that the numbers agree with each other and not that they are right.

The counterweight shows how soft the weights are. We state 3.6 t, give or take 0.7, because the published weight and tipping loads ask for it; solid steel of the published outline would weigh 11.8 t.
From it follow the loads on the axles with an empty bucket: 14.75 t in front and 16.8 t at the rear, each give or take 1 t.

## Different from the original on purpose

| What | Why |
|---|---|
| Upright screen stands between the driver and the right post; the photographs have it beyond the post | there it hides the bucket's right end in the sharpest right bend; now it covers only the post. By the modeller's lines of sight the bucket stays in view in every bend; in the last reviewer's picture of the sharpest right bend a dark edge still covers its right corner |
| Lower edge of the windscreen kept 0.13 m below the drawing's | the view down to the front frame |
| A plain plate in the tail and a plain hub on the steering wheel, for a badge of our own | the original's signs are the maker's |
| No lettering, labels, name plates or slanted bar; colours a little duller | the same |
| One lever for lift and tilt, and a small steering lever | both are sold for the machine as extras; they are what a rig's two sticks can be. The usual machine has two levers and a wheel |
| Tyres drawn round, with the lowest 70 mm in the ground | a loaded tyre is flat below; a drawn one turns |
| Fire extinguisher, round air cleaner, radar, quick coupler left out | extras |
| The drawn bucket holds about 5 % less than published (4.9 m³ to the rim, published 5.2 m³) | not on purpose: the result of the form read off the drawing. Left, and said here |

The simulation still digs with the outline of the plain model's bucket, 5.5 m³ heaped. It differs from the finished one by up to 10 cm at the floor. Both the floor and the underside have to be told apart before the finished outline can replace it.

## Open questions

1. Digging depth, 66 mm short. An edge 70 mm farther out would mend it and spoil the height when tipping by about 50 mm.
2. The steering cylinders' place, see above.
3. Push at the wheels, grip and digging force: one measured value of any would replace a guess.
4. Does the parking brake take the drive off the wheels? Assumed.
5. Can a driver fill the bucket by holding pedal, lift and roll-back all at once? In ours that is quicker than the good way. One of our sources describes almost that. An operator should say.
6. Where the driver's eye is: 3.25 m up, 0.15 m either way, by our own estimate. What the bucket hides depends on it.
