---
title: "Emergency ambulance: ready to be driven and ridden in"
tldr: The shared emergency ambulance now steers, has an eye point at each front seat, lamps that light group by group, doors stored shut and a light version for traffic; the fifth independent review accepted it. A record of 17 and 18 December 2026; since 22 December the Norway page drives it, its blue lamps flash and its light version is shown from 40 m on.
status: stable
updated: 2026-12-24
order: 1
tags: [ambulance, component, driving, vehicle, controls]
---

# Emergency ambulance: ready to be driven and ridden in

## TL;DR

- **What:** the emergency ambulance shared by Synergon and Leitbild (a high-roof panel van) was made ready for driving and
  riding along, on the owner's yes of 2026-12-17.
- **New:** four wheels on joints of their own, the front pair steered; a steering wheel on a joint that turns 16 times as far
  as the wheels; an eye point at each front seat with a view from it; lamps in fourteen groups, each with its colour when lit;
  a third brake lamp; doors stored shut; a light version for traffic seen from a distance.
- **Unchanged:** thirty of its parts, the whole saloon among them, are byte for byte what they were, and from the same fifteen
  cameras the model looks as before, outside and inside (*tested*: under 0.4 % of the pixels differ in any view, all of them at
  the wheels and the lamps' edges), except where the coordinator (the lead agent, [glossary](../00-overview/glossary.md)) decided otherwise: the blue lenses are darker, as they no longer
  glow when off, and there is a third brake lamp.
- **Facts:** steering angle, steering ratio and the driver's eye were written into the shared library in Leitbild first and
  copied from there (as it was done then; since 2026-12-21 both apps read the one shared package).
- **Not done then:** how a blue lamp flashes. The light version has about three times the 6,000 triangles first aimed
  at, which the coordinator accepted for an ambulance.
- **Since then** (22 and 23 December 2026): the Norway page drives the ambulance unless another vehicle is asked for, its
  blue lamps flash, and its light version is served and shown from 40 m on ([below](#since-then)).

![The ambulance with the steering wheel at its left limit](../img/ambulance/full-lock-left.jpg)
*The steering wheel at its left limit: both front wheels turned, the inner one more. The lamps are unlit.*

## What it can do now

| Part | Joint | Range | How it is known |
|---|---|---|---|
| Each of the four wheels | spins | turned by the run that drives it, not by hand (as the wheel loader's) | *judgment* |
| Front wheels | steer | 38.4 degrees each way for a wheel in the middle of the axle; the inner wheel 44, the outer 34 | *assumed*: what a turning circle of 13.4 m from kerb to kerb needs with this wheelbase and track |
| Steering wheel | turns and takes the front wheels along | 614.4 degrees each way, 3.4 turns from end to end | *assumed*: a ratio of 16, vans have about 14 to 18 |
| Rear doors, side door | open and shut | rear doors to 90 degrees, then to 180; the side door all the way back | as before this change |

The doors are stored shut in the model file, so that a scene that does not move them has them shut, and a vehicle that is
driven drives with them shut. The component's own page, its gallery picture and the check that the equipment can be taken
out show them open, as before, through a new field of a joint, `shown`: where the page first shows it, when that is not where it
is stored (asset contract). Decided by the coordinator on 2026-12-18.

The two front wheels turn by different angles, so that all four roll round one point without rubbing (*tested* in the build's
own checks).

The steered wheels were measured against everything near them at 64 positions of the steering wheel from end to end, on the
triangles themselves, so that thin and open sheets count too (*tested*): nothing passes through anything; the least gap is
22.6 mm, to the underbody at full lock, and 70 mm to the body. The steering wheel keeps at least 3 mm from the column cover all
the way round. Below a height of 0.645 m the inner wall of each front wheelhouse stands 0.10 m further in, out of the turned tyre's
way, and stays closed, so that nobody looks through it under the engine.

## Sitting in it

The driver's and the front passenger's eye points sit 1.92 m above the ground and 1.12 m behind the front axle (*assumed*, from
the seat and cab sizes, for a man of middle size: 0.80 m above the loaded seat; a small woman's eye is about 0.10 m lower, a tall
man's 0.06 m higher). Each is 0.225 m in front of the headrest (*measured* in the model): about 0.185 m from the middle between the
eyes to the back of the head, and some 0.04 m to spare. The first placing, 0.08 m further back, would have put the head into the
headrest; the independent review found it. Each has a view from the seat, 85 degrees wide: the road, the dashboard and the whole mirror on that side
are in the picture.

From the driver's eye (*tested* with sight lines through the model):

- the road ahead is seen from about 4.2 m in front of the bumper; the top of the steering wheel hides what is nearer;
- the left mirror stands about 38 degrees to the left and 20 degrees down, the right one 64 degrees to the right and 12 degrees
  down;
- looking 5 degrees down, the windscreen pillar on the driver's side and its lining hide the view from 17 to 37 degrees to the
  left; the side window is seen from 37 to 40 degrees, and the mirror's head covers 40 to 48 degrees. At eye height the sight lines
  graze the side window's upper edge: the eye of a man of middle size is level with it.

![The view from the driver's seat](../img/ambulance/seat-driver.jpg)
*The view from the driver's eye point, level, part of the 85 degrees. The model has no road or world around it; a scene adds that.*

## The lamps

Fourteen groups, each a part of its own, so that a scene can light any of them: blue lamps at the front, in the grille, on the
wings and at the rear, each left and right; brake lamps; tail lamps; indicators left and right; reversing lamps; headlamps.
Unlit, they look as before, but for the blue lenses, which are darker: a lamp that is off does not glow (the coordinator,
2026-12-18), and before this change the blue lenses glowed all the time, so that switched on by day they could not be told from off. Each group carries the colour it glows in when it is on and the word of the signal that switches it on (`lit` and `lamp` in
the asset contract): blue (blue), red for the brake lamps (brake), amber for the indicators, which sit under clear glass (left,
right), white for head and reversing lamps (head, reverse). The tail lamps, the lower red pieces, light with the headlamps
(head), in a darker red, as they are dimmer than the brake lamps. A third brake lamp lies across the middle of the roof's edge
above the rear doors, where vans of this kind carry it, and lights with the other two: a third brake lamp is required on cars,
and an ambulance is a special-purpose car (*assumed*; its place and size are our own). The eight blue lamps answer to one signal. The street
engine names its lamp signals by these
words. Whoever lights a group lights that
part alone, never a lens material that other lamps share. In each tail lamp the clear chamber between the red ones has a
wide inner piece, which faces the back, and a narrow outer one on the side. Indicator and reversing lamp must both be seen from
straight behind, so the inner piece holds both, the indicator above and the reversing lamp below, as two lenses that meet flush and
look as one when off; the indicator also has the outer piece, which shows it to the side (*judgment*; the photographs do not show
which lamp is where, both lenses being clear). The independent review found that an earlier arrangement left one of them facing
sideways only. The coordinator brought this forward on 2026-12-18 so that the model was
complete when the step that drives it picked it up. How a blue lamp flashes was settled in that step ([since then](#since-then)). A lit
brake lamp reads a little coral rather than deep red in the viewer's daylight (known, left as it is).

![The front lamps on, by night](../img/ambulance/night-front.jpg)
*By night, headlamps, indicators and the six front blue lamps on, the rest off. Only the model's own lamps glow; they light
nothing around them.*

![The rear lamps on, by night](../img/ambulance/night-back.jpg)
*From behind by night: tail lamps (lower, darker red), brake lamps (upper) and the third brake lamp above the doors, and the
two rear blue lamps. The background stays the daylight grey of the viewer.*

## The light version for traffic

For the other vehicles in a driving simulation, seen from a distance, the build makes a light version beside the full model,
from the same generators: never a second model. It keeps the body, doors, everything fitted outside, the blue lamps and every
lamp group, the running gear and the four wheels, so that its lamps light by group. It leaves everything inside out, and its
cab windows are dark so that nobody looks into an empty cab. Every joint stays, the steering wheel's too without its part, so that
the same steering signal turns its front wheels as in the full model. A file of its own,
`params/light.toml`, gives only coarser numbers for how finely things are drawn; a size or a place cannot be given there.

It has 18,972 triangles in 45 draw calls, 0.62 MB (*measured*), against 138,278 in 103 for the full model.
About 6,000 were the first
aim. Lower would need the trim on the van's nose laid on in another way (it must follow the bend of the nose to 3 mm, or the
yellow body shows through it, and the nose alone is 3,346 triangles), and the doors merged into the body, so that they could no
longer open. The coordinator accepted it on 2026-12-18: few ambulances are in a scene at once, and their doors must open in
traffic. About 6,000 stays the aim for the vehicles that fill background traffic.

![The full model, the light version and where they differ, from 40 m](../img/ambulance/light-side-40m.jpg)
*From 40 m, eye 1.7 m high: full model, light version, and in red where their pixels differ. Only the cab windows can be told
apart (*tested* by eye on pairs from the front quarter, side and rear quarter at 10, 20, 40 and 80 m; at 20 m the shut lines,
handles and pressed fields it leaves out are seen).*

On 2026-12-18 no page used the light version yet, and the coordinator set that it should be shown from about 40 m or
further, where the two were measured to look the same. Since 2026-12-22 a release of the library carries the light
version as a second file, and the Norway page shows it from 40 m on (`worlds/norway/lighter.ts`).

## Sizes and limits

The model has 138,278 triangles in 103 draw calls, and its file is 3.88 MB (*measured*, build `f7529e3923f3`).
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)). An asset may have 80;
the coordinator allowed up to 105 for this one (2026-12-17) and the spec sets 103, because wheels, steering wheel and each
lamp group must be parts of their own; the tail lamps took the 103rd (2026-12-18).

What used to be one part is now several, and parts of their own must not run into one another (*tested*: the ambulance's check
finds none). So the cover of the steering column begins 3 mm behind the steering wheel's hub, each lens sits a millimetre off its
housing, the tail lamps' lenses end at the ribs between them, and the dark core of the roof bars is drawn only where it shows.
None of this can be seen from a normal distance. The front drive shafts are drawn 25 mm short of the hub; their outer joint,
which would turn with the wheel, is not drawn.

## Review

Five rounds by a fresh independent reviewer, each given only the pictures, measurements and description file, never the builder's
reasons. Round 5 (build f7529e3923f3) accepted it with minor fixes: 51 of its 53 parts as they are, 2 with minor fixes, none
rejected. On the way the reviews found a reversing lamp that faced sideways only, lit colours that washed out by day, and blue lamps
that could not be told on from off; each was fixed. What they still ask for is about looks, and goes on the list below for later:
the owner's rule of 2026-12-18 is to stop polishing the look once it is good enough.

## Since then

This page is the record of 17 and 18 December 2026. What has happened to the ambulance since:

- **It is driven.** The Norway page (`/worlds/norway/`) drives the ambulance unless another road vehicle of the library
  is asked for (`worlds/norway/vehicle.ts`).
- **The blue lamps flash:** the two halves of a pair in turn, twice a second, and steadily for a visitor who has asked
  the computer for less movement (`shared/lamps.ts`). Which half a lamp is follows from its part's name, which ends in
  `_left` or `_right`.
- **The light version is served** with every release that has one, and shown from 40 m on (2026-12-22).
- **In the library** the ambulance also has a job, changing the oxygen cylinder, and can be cut open and taken apart
  (`/components/#emergency-ambulance`, [the component page](../50-implementation/component-page.md)).

## Open

- The steering wheel's lean (40 degrees from level) and size (0.37 m across) are assumed, as before this change, and accepted
  by the coordinator; so are the steering angle and ratio. Worth checking against a real van before the ergonomics study.
- Known and left for later (looks):
  - the lit brake lamps read salmon beside the deep-red tail lamps below them;
  - a lit blue lamp leans a little to violet, and by day from a three-quarter view it is a step in shade more than a light;
  - the night pictures keep the daylight grey behind the vehicle;
  - the ledge of the front wheelhouse reads boxy close up;
  - pale streaks cross the light version's shadow at 10 m.
- The front seats have no frames for the hip and heel points: the model has the two eye points only.
- Nobody who drives an ambulance has sat in it yet.

Related: [the asset contract](../40-method/asset-contract.md), [the wheel loader, the first machine that is
driven](../77-wheel-loader/overview.md).
