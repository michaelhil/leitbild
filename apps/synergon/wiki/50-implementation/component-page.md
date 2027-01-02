---
title: The component page
tldr: The page /components/ is a gallery with a picture of every component that has a 3-D model of its own, and shows each on its own - its facts with how each is known, its parts, its connections and its 3-D model, which can be turned, cut open and taken apart - plays the jobs done on it step by step, with a briefing view, says who can see and reach the work, and runs its simulation. Its address says all that is shown, so any view can be sent as a link.
status: living
updated: 2027-01-01
tags: [components, viewer, links, jobs, briefing, reach, simulation, headset]
---

# The component page

## TL;DR

- `/components/` is a gallery: a picture of every component that has a 3-D model of its own ([below](#the-gallery)); `/components/#<component>/<part>` opens one, or one of its parts. To make one or
  change one, use the Skill `making-components` ([skills](../80-reference/skills-and-agents.md)).
- **One address, one picture.** Whatever is shown is in the address, for every component: copy it from the address bar or with the link icon
  beside the title, and who opens it sees the same ([below](#links)).
- The panel is as wide as its edge is dragged; dragged narrow, it folds away, and a tab brings it back.
- Nothing on the page knows a component by name. Each is one card (`shared/component-card.ts`), written at build from the shared
  library and the model's description file by `generator/component-cards.ts`.
- The gallery stands under headings: the workplace, and for each shared component the one it names itself: `[carried.synergon] group = "…"` in its `component.toml` in the shared package (`../../packages/components/src/common/<id>/`), "Power plant" where it says nothing.
  Its card says `shared`, and the tests for shared components go by that, not by the heading. Where the library says that a component runs in an app's demo, the page links to it.
- **Cut open** and **Take apart** work on any model that has closed solids and a `[ways]` table ([the asset contract](../40-method/asset-contract.md), section 5).
  A cut face is flat and unlit: its part's material colour mixed half and half with one warm section tone, so that what is cut shows at a
  glance and which material too (copper stays copper, steel turns a warm light grey, paint stays paint: the model does not say what is
  under it); a clear material is not filled, and its far side is drawn, so that what it holds (acid in a jar) stays seen. Two parts
  that touch in the cut get different shades of their own colours, as a section drawing hatches neighbours differently: the larger keeps its
  colour, the smaller takes the first of four lighter or darker ones that stands off (`viewer/src/component-cut.ts`). So a shade tells parts
  apart, not materials. A group that is all of one material is one thing and gets one shade: a spring drawn in pieces, so that it can be pressed. The shades come from the model as built and the place of the plane alone: nothing changes colour while a part moves, and an
  address always gives the same picture. A chosen part is tinted as it is outside. Taken apart, the part that is coming out, or
  came out last, is tinted; once all are out none is, and each shows its own material.
  Taken apart, the model is seen from the side its parts come out on, where the usual side hardly shows them, and nobody stands beside it; on a part
  the button is there only where that part comes out. A part, or the first step of a job about it, is seen from the side its spec names (`from`), if it names one.
- **Jobs** are files of steps, `jobs/<component>/<job>.toml`. They are held against the component's facts and against its model, played
  in the picture, and shown as a briefing.
- **See and reach** says, for work done through an opening, how far below it a platform has to be for a small woman and a tall man to see
  it, and whether they can reach it by hand. For work in the open, where the floor is given, it says the same of the place they stand.
- **Move**, where a model has joints, lets a person open, turn or lift what moves by hand; the chosen part can be dragged as well.
- **Keys and a controller** move the view as in a room: W A S D along and aside, I and K up and down, the arrows round the model, X and Z nearer and farther, Shift faster, Home all of it; on a
  controller the sticks, the triggers and the D-pad. The cog at the end of the bar opens **Set up controls**, where each can be changed ([keys and a game controller](room-layout.md#game-controller)).
  The same panel has a page **Mouse**: what the left button does, which way up and down and the wheel go, and how fast.
- **A machine that is driven** has a cog and a fold button on the upper edge of its overlay. The cog (or `?`) opens **Set up controls** with its own levers and switches; the simple way and the real levers
  have keys of their own, and the one that stands open is the one that is set up. What somebody changed is written on the overlay and beside the switches in the panel at once, and is kept for every machine of
  that component. Folded, the overlay keeps its readings and what it says; the keys go on. Go on or wait, the next view, a look to the side and the sound keep their keys.
- **In a headset** (a standalone headset's own browser, or any browser that offers WebXR, the browsers' way to a headset) the bar has **Virtual reality** and **Mixed reality**: the wearer
  stands beside the component, walks round it, and takes hold of it with a grip button to move and turn it ([below](#in-a-headset)).
- **Run** starts the component's simulation, where there is one: a few things to set, curves of what follows, and a list of what
  happened, when and why. The list stays, so nobody has to catch a warning before it goes; what is past a limit is coloured on the model.

## The gallery

It takes the whole page; a component that is chosen takes its place, and Back, or **All components**, ends where the gallery stood. The largest
group comes first, and groups of a single component share a row. The search goes over names and headings.

- **A part of a machine is not in it**, also when it has a description of its own (the coolant pump's motor, the battery's cell): the machine is, with
  the part inside it. Its own address still opens, and the search finds it, marked "Part of: …". `index.json` says so with `in`.
- **A component without a model is not in it**: at present the types of Leitbild's plant simulation ([below](#the-types-of-the-plant-simulation)), and
  the things of the shared library that have no shape of their own (plants, grids, another scene, a web page, a person, a workstation, a cable way). Their own
  addresses still open, and `/components/index.json` still lists them, with `model: false`.
- **The pictures** are made by `bun tools/component-pictures.ts`: each component alone, whole, from the side its page shows first, as large as every other's.
  They are committed, `viewer/components/<component>.<shape>.webp`, about 17 kB each, with `<component>.shape.json` beside it, which says in numbers what the
  picture shows. The name carries the first signs of that file's digest, so a changed model needs a new picture, and a browser never shows the old one. A test
  fails while one is missing or shows an earlier model, on every computer alike ([how it tells](../40-method/checks.md#whether-a-gallery-picture-is-of-this-model)).

## Links

`/components/#<component>/<part>?<name>=<value>&…`. Only what is not as usual is named, so most links are short.

| To open | After `/components/#reactor-coolant-pump` |
|---|---|
| A tab | `?tab=parts`, `?tab=connections`, `?tab=jobs`, `?tab=run` |
| A part | `/motor/rotor`; with `?rest=shown` among the rest, `?rest=hidden` alone; `?hidden=motor` without some |
| A fact, open | `?fact=<name>`, also of a part; several with commas |
| Cut open | `?cut=-y`: the side taken away and the axis; `?cut=-y,0.3` also where |
| Taken apart | `?apart=all`, or `?apart=<the last part that is out>` |
| A job, a step, its briefing | `?job=replace-shaft-seal`, `&step=cartridge-out`, `&briefing=yes` |
| See and reach | `?reach=first-seal-bolts`, `&below=1.10` (metres), `&who=tall-man` |
| The simulation | `?tab=run`, `&start=standing`, `&set.supply=none` |
| Furniture, adjusted | `?set.<joint>=<value>` |
| Its joints by hand | `?move=yes` |
| With or without a person beside it | `?person=yes`, `?person=no`; without either, a model higher, longer or wider than 2.5 m has one, and so has a piece of equipment smaller than 1.4 m every way (a valve, a drone), whose size nobody knows by sight; furniture and what is laid in a room has none |
| From a certain side | `view=…`, written once somebody has turned the model by hand |

Rules:

- A link opens a state, not a movement: nothing moves on arrival. Only the simulation starts by itself, as it does when
  its tab is pressed; with something set otherwise than usual it waits at 0:00 for **Start**, so that nobody misses what follows.
- A step in the page (a tab, a part, a step of a job) can be taken back with the browser's Back. Tools and sliders change the address in place.
- A part that is gone gives way to the one it was in, a job to the list of jobs, a component to the gallery, and the page
  says what is no longer here ("The job in this link is no longer here.").
- A link shows the component as it is today, not as it was when the link was sent. A report has to print the value and the date beside it.
- Not in a link: uncovered answers of a briefing (they would be given away), the clock of a run, the search, how wide the panel is.

Nothing lists the names. Who shows something new reads `at.<name>` and says `set({ <name>: … })`; names that a component gives itself
(a joint, a setting of its simulation) stand after `set.`, so that they cannot meet the page's own.

## What is where

| File | What it does |
|---|---|
| `generator/component-cards.ts` | The cards: facts, parts, ports, ways out, jobs, work to see and reach, links to demos |
| `tools/component-pictures.ts` | The gallery's pictures, photographed on the page itself |
| `viewer/src/component-address.ts` | Reads and writes the address |
| `viewer/src/component-app.ts` | The page: `go` reads what the address says and tells it in the panel, `picture` shows it; gallery, card, tools under the picture |
| `viewer/src/component-view.ts` | The picture: one record, `Look`, says all that is seen (chosen part, what is faded or hidden, the cut, how far each part is out; of what is faded only the nearest surface is drawn, so that a dense model stays clear), and the camera: what it is framed on, or where a hand has put it |
| `tools/component-links-check.ts` | Opens every kind of view of every component by its address, and compares it with the same view reached by clicking |
| `viewer/src/component-facts.ts` | How values and units are written |
| `viewer/src/component-job.ts` | The steps and the briefing, and the `Look` of a step |
| `viewer/src/component-lesson.ts`, `viewer/src/component-drive.ts` | A job that is driven: the line over the 3-D view, when a step is done, the marks at the end; and the driving itself |
| `viewer/src/component-move.ts` | **Move**: the joints of a model by hand, a row for each |
| `viewer/src/component-reach.ts` | See and reach: the answer, the slider, the bars, what the picture shows |
| `shared/reach.ts` | Its geometry: two people at an opening, or in the open |
| `generator/sight.ts` | What is in sight through each opening, or from a place in the open, at every eye height, where there is room to stand, and how big the part is that is reached over, worked out at build |
| `viewer/src/component-run.ts` | The simulation's settings, curves and clock |
| `shared/simulation.ts` | What the page knows of a simulation: what it needs, what is set, what is read |
| `generator/simulations.ts` | Takes the values a simulation needs from the card, in its units, and finds the joints its readings move; a missing or impossible one stops the build |
| `simulations/<name>/` | One simulation: `model.ts`, its own facts (`component.toml`), its tests; `simulations/index.ts` says which component each runs |
| `shared/job.ts` | What a job is, where it stands after a step, and the check against the facts |
| `generator/jobs.ts` | Reads the job files, strictly |
| `tools/ways.ts`, `tools/jobs.ts` | Whether the parts can move as stated without meeting anything |

## What a card says of a value

- **Sources.** A component may state `sources`, a list with one entry for each: "[1] title, link, read or extract". The page shows them as
  links. The evidence of a value that is from a document begins with the number of its source, and the number on the page leads to it.
  A test refuses such a value without a number, and a number without an entry, in every shared component that states sources.
- **Mass.** The mass of a part is that of one piece; `count` says how many there are, and the page adds what all weigh together. What the
  model is drawn with is held against it: its volume times the part's `density`, or 7,850 kg/m³ where none is stated.
- **Connections.** Every connection of a shared component that has a model of its own has a place in it, `D_<its name>`, and what can be
  taken out of one has a mass. Tests hold both.
- **In Leitbild's plant.** Where a plant of Leitbild has this machine, the page has a section for that plant, with the plant's name in its heading
  if it is not the reference plant. The section names which machines they are, shows the numbers that
  differ side by side with the reason, and names those that agree. The component says it itself (`[carried.leitbild]`, and `[carried.leitbild.<plant>]` for a further plant; `../../packages/components/GUIDE.md`); tests in
  Leitbild's World hold each pair to the plant and refuse a difference of more than 3 % without a reason.
- **Units** are written with their signs (the table `SIGNS` in `packages/bar/words.ts`, which `viewer/src/component-facts.ts` reads); a test refuses one the library has and the page cannot write.
  Since 2026-12-24 six more are written as people write them: years, m/s², m/s³, J/(kg·K), kN/(km/h)² and l/100 km. A unit typed into running text ("150 W per m2" in an evidence) is not rewritten: the table touches units, not sentences.
- **What it does.** The sentence under a card's title is the component's fact `function`, and no row of the list. A shared component states it in the library. An asset that is not in the shared library states it in its own `assets/<id>/component.toml`:
  `[properties] function = { value = "…", label = "What it does" }`, with an `[origin]` that says who made it and how it is known. Since 2026-12-24 the eleven room items do (bookcase, distribution board, equipment rack, floor box, the three displays, the three desks, the task chair), and Rig B; each says it is our own description, read from no source.
- **A part's name and sentence.** A part that the library gives no sentence takes both from its label in the spec. The name is the label up to its first bracket or colon. The sentence is what follows the colon, or what stands in the bracket if that bracket ends the label:
  "Left leg (fixed: pale blade between dark edges)" gives "Left leg" and "Fixed: pale blade between dark edges." A label that cannot be cut into two whole pieces, such as "Five-star base (aluminium) with its hub", stays whole as the name and has no sentence. A label over 40 letters without bracket or colon is cut at its first comma.
  Until 2026-12-24 eleven parts showed a sentence with half a bracket (`named` in `generator/component-cards.ts`; a test holds every card to "no half bracket").
- **A part that is a component of its own** (a pump's motor, a breaker, a battery cell) has a card of its own. A fact it declares without a value, and that a machine states for it as its part (what must be off before it is lifted there), is left out of the part's own card: it stands on that machine's card, under the part.
  Until 2026-12-24 such a fact read "Not known" on the part's card. A gap that no machine fills still reads "Not known".

## A job

A job names parts of the component and the component's own sentences; it holds no shapes and no weights. A step says what is done (`do`,
`say`) and, where it applies: what comes off and goes on (`off`, `on`), what to look at (`show`), what lifts it (`lift`), who has to say
go and what is so from then on (`hold`), why it is critical (`critical`), what can go wrong (`wrong`), what it makes so or ends (`then`,
`ends`), who and how long (`who`, `hours`), and whether the model is cut open to show it (`cut`), with the parts the cut goes round (`whole`). In a cut only what the step itself moves is out of its place; there it is drawn whole, and what rides on it with it. A hold always comes before its step.

Where nothing comes off but something is turned, pushed or opened, a step sets joints of the model: `set = { J_breaker = "200 mm" }`, or
`"85 deg"`; the picture moves them one after the other, and frames what is shown as it stands at both ends. The job itself says with the same word where each of them stands before the first
step, and with `leaves` where the work is meant to leave one (a valve it opens); every other joint ends where it stood. What must be so before such a step is a list among the component's facts (`before-racking`), and the step names it:
`needs = ["before-racking"]`. The page shows that list under the step.

**Things of the job.** A job can bring things along and take them away again (`things`): a lid that lies where a part was (`over`); water, drawn blue
and see-through (`is = "water"`); a tube of a stated height in place of a lid (`high`: a flask that stands over the part while it is in its place and round
it when it is out); or a round lid narrower than its part (`wide`), so that what lies round the opening, a seal, stays seen. `gear` names what heavy
parts are lifted with and how many kilograms it carries. `through` names parts that stand before the work: they are drawn as an outline while
something moves.

In the picture of a step, what came off before is not seen, nor what rides on it, unless the step moves or shows something in it or on it
(a screen cleaned on a cover that was lifted off): then that stands where it was put, and the camera goes there.
What the model draws and is not there during the work, such as the water of a vessel that is drained, the job names in `without`: no step draws it,
and the check refuses a step that works on it.
Where a part moves, the camera takes in where it was and where it is put, and no more. A step that leaves an opening covered ends with a
look at the cover from above; as long as a cover lies, the later steps are seen from above too.

What a part weighs is shown under its step. Where other parts ride with it (the `with` of their ways) and are still on it, they are on the
hook too: the line gives the part with them, their stated weights added up, and then the part alone. The check counts them the same way.

The check refuses a job in which

- a part comes off while what must be off first is still on, or goes back in an order that leaves another part out;
- something the component asks for before a part is lifted, before it goes back or before it runs again is not so, is said out of the order
  in which it has to come true, is said when nobody can know it yet, or ends too early;
- a step is critical and nobody is asked before it, or the lock that keeps it from running goes on or comes off and nobody is asked;
- a part heavier than 25 kg (ISO 11228-1, one person), with what rides on it, moves without lifting gear, with gear that carries less than it can weigh, or with
  fewer than two people there;
- a part that held back pressure (`holds-pressure`) comes off, or an opening is left, in a step that is not called critical;
- an opening is left uncovered, a cover is left on, a part is left off, a joint does not end where it stood before the work or where the job says it leaves it;
- a step needs a list of sentences, and one of them is not so, has ended since, or came true out of the order of the list; or the step is not
  called critical;
- a joint is set that the model does not have, that only follows another, or past its end (this one stops the build of the library);
- a step shows a part that is already off;
- a critical step does not name at least two people;
- a hold answers what is asked before a part is lifted while what has to come off before that part is still on;
- a hold gives a sentence nobody asks for, so that nobody would miss it.

`bun tools/jobs.ts` runs it, with the parts moving through the 3-D model in the job's own order, out and back; `bun run check` does too. It
cannot see a step nobody thought of, a tool nobody named, a wrong limit, or that the one who does the work also says go (`jobs/*/mistakes.test.ts` lists what it
sees and what it does not): a person who knows the work has to read a job before it is used for anything. **No person of the trade has read any of
the jobs yet**, and each job says so under its steps until one has. What it says of the deck's height, of who sees the nuts
and of who reaches them is held to what see and reach works out (the same test file).

## A job that is driven

Some jobs take nothing apart: they are lessons on a machine one drives, such as the wheel loader's (`jobs/wheel-loader/`,
[driving and lessons](../77-wheel-loader/driving-and-lessons.md)). Such a job says where in the component's run it begins (`begin`), and
**Drive it** starts it. A line over the 3-D view tells the present step. The run itself says when the step is done (`until`: readings and
settings that have to hold for so many seconds) and when a mistake is being made (`wrong-when`); what a step shows are levers and switches, not
parts. At the end the run's own numbers say how it went, each beside what it should be (`score`). A job can have a page to read before it
(`brief`), with facts of the component or of its run.

## The briefing

The same steps, only those with a hold or a critical point. The question stands there first ("Who has to say go, and what do they
check?"), and the answer is uncovered once the crew has said it: understanding is checked by saying it back, not by reading along. Until
the last answer is uncovered the picture shows the component as it is before the step, so that it gives nothing away.

## In a headset

Asked for by the owner on 2026-12-17: the component in the owner's headset, with a way to move about and to turn the component. In a VR
headset's own browser the bar under the model has two more buttons, **Virtual reality** and **Mixed reality** (as in a scene:
[the scene editor](room-layout.md#headset)); on a job's bar and beside **Drive it** too, not while driving. A browser without a headset
shows neither and loads none of the headset's code.

- **Where the wearer starts.** On the floor beside the component, on the side it is seen from now, far enough back to see all of it
  (half its size plus 0.8 m, and at least 1.6 times half its size), at their own height, facing it. A component lower than a worktop
  stands on a plain plinth that brings its top to 0.9 m, so that it is seen as on a worktop and not at the wearer's feet; not while a
  person is shown with it, as people stand on the floor.
- **Around it.** In virtual reality a plain light floor turns into a pale sky far away, so that the model stands somewhere; in
  mixed reality it stands on the wearer's own floor, with its shadow.
- **Moving.** The left stick walks where the head looks, the right stick turns 30° a step, as in a scene.
- **Taking hold.** A grip button (under the middle finger) takes hold of the component: it moves as far as the hand moves and turns as
  the hand turns, about its own middle, and stays where it is let go (off its plinth too). Take hold again to turn it further. A or X puts
  it back, and the wearer too. Its light goes with it, so that it keeps its shadows.
- **What is shown.** The page's picture as it is: a part chosen and the rest faded, a cut, taken apart, a job's step and its people.
  Moving the component in the headset changes nothing on the page or in its address. The headset's own menu button leaves, and the
  page is as it was.

The model is moved only while the headset's picture is drawn, and put back at once (`carried` in `viewer/src/component-view.ts`), so
nothing else on the page ever sees it moved. Viewing choices are `HEADSET_VIEW` there; the check is
[C-134](../40-method/checks.md#the-headset-2026-12-17).

## See and reach

A spec names openings and what is worked on through them (`[openings]`, `[work]`: [the asset contract](../40-method/asset-contract.md)).
The page then answers, for a platform at any height below the opening:

- **Seeing.** The build draws a line from eyes at the opening to every point, every centimetre up, against all parts that are still there at
  that step. A person stands upright and goes round the openings.
- **Reaching.** The shortest way over the lower edge to the point, from the shoulder of a person leaning in, against the length of the
  straight arm to the knuckles. It is worked out twice, with a straight back and with a rounded one; bending stops where the back is level.
- **Standing.** An opening counts only where the model leaves a place 40 cm wide and 30 cm deep free in front of it.

All three are yes, no, or too close to call: the spec says how far the sizes can be off together (`range`, 9 cm for the pump), and what is
nearer to a limit than that is no answer. The two people are the 5th percentile woman and the 95th percentile man of the manikin, and a
test measures them again.

**In the open** (a hand wheel, a lifting lever, the rear row of a rack) the spec says where the front of the body is and on what floor or deck
the person stands. The rule is the same without the wall: an opening with no sides and no top, whose lower edge is the part that is reached
over, if there is one. The build measures that part: how high it comes, and how far from the body it ends; once it is taken out
before the part that is worked on (`[ways]`) there is nothing to reach over. There is one floor, so there is no slider: for each of the two
people the page says seen or hidden, and within reach or not and by how many centimetres: upright where that is enough, else leaning as far as the back allows.
Nothing has to come off for work in the open, so
the picture shows the whole component; through an opening, what comes out before the part worked on is gone.
A deck or work platform is drawn as a block from its floor down to the ground. The picture looks at the work from the side, of four round the person, from which most points are seen through a gap.

What it says of the pump: both see all the nuts of the first seal from 0.96 to 1.10 m below the openings, and nobody reaches them by
hand: the job has them loosened and tightened with a stud tensioner on a long arm. The bolts of the second and third seal are in sight from 0.94 to 1.28 m; whether they can be reached is too close to call.

**Limits.** Whether something blocks the arm is not checked, and the studs of the main flange stand around the seal. Light, hoses and other
people are not there. In the open the person faces the middle of the points and does not step closer or to the side, and what is reached over is a
block as high as its highest point, which arm and chest may touch: near live parts the real reach is shorter. Reach is enough to touch, not to pull. All of it comes from the model: a real site has to be measured.

## The types of the plant simulation

The component types Leitbild's plant simulation solves are read where Leitbild keeps them (`apps/world/src/engines/plant/laws/library` of the house), those the solver knows by their kind. They have no shape, and so are not in the gallery. A card shows what the
simulation falls back on where a plant says nothing, and what each plant has to state. The units are read from the names
(`liquidDensityKgPerM3`). None of these values has a recorded source, and the page says so at each one. Types that only pass on another
simulator's readings are left out.

## A simulation, and what it moves

A simulation is written to one small contract (`shared/simulation.ts`): what it needs, what is set, what is read. A reading can also move the
model, so that a valve's stem rises while its curve does:

```ts
readings: [{ id: "lift", label: "Stem", unit: "mm", from: 0, to: 300, digits: 0, part: "stem", joint: "J_stem" }],
turns: [{ by: "speed", parts: ["motor-shaft"] }],      // a reading in rpm
```

- **`joint`** names a joint of the model's own spec ([the asset contract](../40-method/asset-contract.md), section 5). It stands where the
  reading says: 0 of the reading is 0 of the joint. A joint that slides takes any length, one that turns any angle (`deg`, `rad`, or `turn`
  for a hand wheel). Where a reading is a band, its upper end counts.
- **`turns`** is for what turns on and on, in groups, each with its own reading: about the axis of the joint the part hangs on, or, without a joint, about the upright one through
  where the part stands. A part that is there several times, each on its own joint (four propellers), turns at every place. It is shown 60 times
  slower than it turns.
- **`speeds`** names how many times faster than life it can run, the first at the start: `speeds: [60, 600, 3600]` for a battery that lasts
  for hours. Without it 1, 10 and 60. At each speed the curves show one minute of the reader's own time, so at 3,600 times two and a half days.
- A limit in **`marks`** is passed upwards, as a hottest temperature is. `low: true` makes it one that is passed downwards: a lowest voltage, level
  or pressure. Of several the last passed is the gravest.
- **`warmth`** draws water, or anything else, as warm as a reading says, on one scale from blue to red that stands beside the picture:
  `{ what: "Water", unit: "K", from: 293, to: 618, of: [{ by: "surge", parts: ["shell:water-low"] }] }`. Give each layer that has a temperature of
  its own a part, or a material, of its own. A cut face takes the colour too.
- **Flow** needs nothing of its own: a row of small beads or arrows on one joint that slides by the distance between two of them, and an `unseen`
  reading that starts again at each full step. The faster the flow, the faster it runs; the joint is locked, so that nobody is offered it by hand.
- **`unseen: true`** is for a reading that only moves its joint and has no curve: a worm that turns with the nut, a lever that springs back. Such a
  reading may start again at each full turn, so that it never leaves what its joint can do.
- What moves is left whole when the model is cut open, as a drawing leaves a shaft, unless it lies wholly in the half the cut takes away
  (the valve's hand wheel): then it goes with that half, and does not stand in front of the cut.
- A component shown as a part of another's model stands upright on its own page, also where it leans in that model (the diesel's injector in its
  cylinder head), so a cut runs along its own axis. The lean has to be its node's (`rpy` in the spec), not drawn into its meshes
  (`viewer/src/component-upright.ts`).
- Leave the joint of something that travels unlocked: the picture then keeps room for its travel, and the first tab offers it under
  Adjustments. Lock a joint that only gives a turning part its axis.

The build refuses a joint the model does not have, a ball joint, a unit of another kind, two readings for one joint, and a run that would
begin where the joint cannot stand. Later in a run a joint stops at its limit.

The three simulations described below are examples, not all there are. `simulations/index.ts` lists every component that has one; several
components can share one model (every water pump, every aircraft). The runs of the vehicles and of the machines nobody sits in are described on
their own pages: the [patrol car](../71-patrol-car/overview.md), the [fire engine](../72-fire-engine/overview.md), the
[tipper truck](../73-tipper-truck/overview.md), the [wheel loader](../77-wheel-loader/driving-and-lessons.md) and the
[drones and ground vehicles](../78-drones/how-they-move.md).

## The simulation of the coolant pump

One pump alone in its loop: rotor, motor, the loop's water, bearing oil, motor windings, and the water below the first seal. A person
sets the motor, its supply, the oil lift, the injected water and the cooling water. All its
values are facts of the shared pump; the test loop and the table of water are its own (`simulations/coolant-pump/component.toml`).

| Held against | Result |
|---|---|
| A measured trip of all four pumps of a plant, with that plant's published pump | within 1.6 % of full flow on average, nothing fitted |
| A measured trip of one of four | within 1 %; the water turns round in the stopped loop, the rotor stands |
| Our own pump on the first of the two | within 1.6 %; its inertia was chosen for that |
| Its energy account, five runs | closes within 0.02 % |
| Steps five times shorter | the same within 0.5 rpm and 2 kg/s |
| The heat of the water below the seals | what comes in and goes out explains it within 0.01 % |

Before it starts it also checks that the values fit together: a pump that would not run at its own rated speed and flow, or that would
stand above an alarm in normal running, is refused with the reason.

**Limits.** 21 of its 44 values are estimates; the panel lists them all. The worst is how much water stands below the first seal, and so
how fast the seals heat up. Twelve amounts between the least and the most are followed side by side, and the curve is the band they
cover; the two ends alone would miss what lies between once the water comes back. Nothing breaks, the other three pumps are not there,
no protection stops the pump, repeated starts are not judged, and losing the supply takes neither water away. A rotor that seizes is left
out on purpose: with one pump alone it looks harmless, and it is not.

## The simulation of a water pump

One model, `simulations/water-pump/model.ts`; each pump it runs is a row in `rows.ts` that says where its values stand and what the water in front of
it is called. So far the cooling water pump, in a closed circuit under its tank, and the service water pump, in its basin. A person starts and stops
the motor, throttles or shuts the outlet, lets the water in front run low, or takes the supply away. The head follows a maker's chart, moved to
the pump's size and speed; how the efficiency falls beside the rated flow is an assumption, and the page says so.

| Held against | Result |
|---|---|
| The maker's chart, at every published flow | the head within 2 % |
| Flow, head, speed and power each page states | within 3 % |
| Its energy account | closes within 0.2 % |
| Steps five times shorter | the same within 1 % |

Another water pump needs a row and the same facts: a curve of head over flow, the rated point, the speed, and its motor's name plate.

## The simulation of the containment

Three days after a large pipe has broken, at 3,600, 600 or 60 times the speed of life (`simulations/cooled-by-air`). Steam fills the building and
condenses on the steel wall; outside, water runs down from the roof and evaporates, and air rises by itself. A person keeps the water shut, tops it
up, or covers the air inlets.

| Held against | Result |
|---|---|
| The steam tables, 0.1 to 0.5 MPa | pressure within 0.5 %, density within 6 % |
| The published 72 hours of the roof tank, with the published flows | 71 hours; the times of the steps are our own |
| The published design pressure, 4.07 bar over the outside | never reached while water runs; passed after about an hour without |
| Its energy account once it is calm | closes within 5 % |

**Limits.** One room of one temperature. How far the pressure climbs once the tank is empty hangs on how well air alone cools dry steel, and is the
least certain thing in it; the panel says so.

## The simulation of the vital battery

A blackout of hours, at 3,600, 600 or 60 times the speed of life. One cell stands for all sixty. Its acid is followed in three places: in the
pores of the plates, beside the plates, and over and under them. The plates take acid from their pores; how fast more arrives decides how long
the battery lasts. A person sets one thing, the loads: all, only the needed ones, or none. Three numbers were fitted, to the maker's curve for 1
to 8 hours and to nothing else (`simulations/blackout/component.toml`).

| Held against | Result |
|---|---|
| The maker's curve, 1 to 8 hours, to which it was fitted | within 6 %, 2.5 % on average |
| Measured runs of 12, 26, 37 and 48 hours at constant current | within 3 % |
| The longest measured run, 68 hours | 9 % too long |
| Four measured blackouts with changing loads, 22 to 48 hours | 3 to 6 % too long |
| The voltage all through the 48-hour run | within 0.017 V a cell, until the last bend |
| The acid's density after six runs, as if well mixed | within 0.017 kg/l, always too low; beside the plates alone it would be 0.06 too low after a fast run |

The measurements are a laboratory's, on the same type of cell (NUREG/CR-7188). At the lowest voltage the loads go off, as they did there: nothing
was measured below it.
