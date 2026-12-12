---
title: The component page
tldr: The page /components/ shows every component of the library on its own - its facts with how each is known, its parts, its connections and its 3-D model, which can be turned, cut open and taken apart - plays the jobs done on it step by step, with a briefing view, and runs its simulation.
status: living
updated: 2026-12-12
tags: [components, viewer, jobs, briefing, simulation]
---

# The component page

## TL;DR

- `/components/` lists every component of the library; `/components/#<component>/<part>` opens one, or one of its parts.
- Nothing on the page knows a component by name. Each is one card (`shared/component-card.ts`), written at build from the shared
  library and the model's description file by `generator/component-cards.ts`.
- **Cut open** and **Take apart** work on any model that has closed solids and a `[ways]` table ([the asset contract](../40-method/asset-contract.md), section 5).
- **Jobs** are files of steps, `jobs/<component>/<job>.toml`. They are held against the component's facts and against its model, played
  in the picture, and shown as a briefing.
- **Run** starts the component's simulation, where there is one: a few things to set, curves of what follows, limits and warnings.

## What is where

| File | What it does |
|---|---|
| `generator/component-cards.ts` | The cards: facts, parts, ports, ways out, jobs |
| `viewer/src/component-app.ts` | The page: list, card, tools under the picture, address |
| `viewer/src/component-view.ts` | The picture: one record, `Look`, says all that is seen (chosen part, what is faded or hidden, the cut, how far each part is out) |
| `viewer/src/component-facts.ts` | How values and units are written |
| `viewer/src/component-job.ts` | The steps and the briefing, and the `Look` of a step |
| `viewer/src/component-run.ts` | The simulation's settings, curves and clock |
| `shared/simulation.ts` | What the page knows of a simulation: what it needs, what is set, what is read |
| `generator/simulations.ts` | Takes the values a simulation needs from the card, in its units; a missing or impossible one stops the build |
| `simulations/<name>/` | One simulation: `model.ts`, its own facts (`component.toml`), its tests; `simulations/index.ts` says which component each runs |
| `shared/job.ts` | What a job is, where it stands after a step, and the check against the facts |
| `generator/jobs.ts` | Reads the job files, strictly |
| `tools/ways.ts`, `tools/jobs.ts` | Whether the parts can move as stated without meeting anything |

## A job

A job names parts of the component and the component's own sentences; it holds no shapes and no weights. A step says what is done (`do`,
`say`) and, where it applies: what comes off and goes on (`off`, `on`), what to look at (`show`), what lifts it (`lift`), who has to say
go and what is so from then on (`hold`), why it is critical (`critical`), what can go wrong (`wrong`), what it makes so or ends (`then`,
`ends`), who and how long (`who`, `hours`), and whether the model is cut open to show it (`cut`). A hold always comes before its step.

The check refuses a job in which

- a part comes off while what must be off first is still on, or goes back in an order that leaves another part out;
- something the component asks for before a part is lifted, before it goes back or before it runs again is not so, is said out of the order
  in which it has to come true, is said when nobody can know it yet, or ends too early;
- a step is critical and nobody is asked before it;
- a part heavier than 25 kg (ISO 11228-1, one person) moves without lifting gear, with gear that carries less than it can weigh, or with
  fewer than two people there;
- an opening is left uncovered, a cover is left on, a part is left off;
- a hold gives a sentence nobody asks for, so that nobody would miss it.

`bun tools/jobs.ts` runs it, with the parts moving through the 3-D model in the job's own order, out and back; `bun run check` does too. It
cannot see a step nobody thought of, a wrong limit, or that the one who does the work also says go (`jobs/*/mistakes.test.ts` lists what it
sees and what it does not): a person who knows the work has to read a job before it is used for anything. **No maintenance planner of flesh and
blood has read the seal job yet.**

## The briefing

The same steps, only those with a hold or a critical point. The question stands there first ("Who has to say go, and what do they
check?"), and the answer is uncovered once the crew has said it: understanding is checked by saying it back, not by reading along. Until
the last answer is uncovered the picture shows the component as it is before the step, so that it gives nothing away.

## The simulation of the coolant pump

One pump alone in its loop: rotor, motor, the loop's water, bearing oil, motor windings, and the water below the first seal. All its
values are facts of the shared pump; the test loop and the table of water are its own (`simulations/coolant-pump/component.toml`).

| Held against | Result |
|---|---|
| A measured trip of all four pumps of a plant, with that plant's published pump | within 1.6 % of full flow on average, nothing fitted |
| A measured trip of one of four | within 1 %; the water turns round in the stopped loop, the rotor stands |
| Our own pump on the first of the two | within 1.6 %; its inertia was chosen for that |
| Its energy account, five runs | closes within 0.02 % |
| Steps five times shorter | the same within 0.5 rpm and 2 kg/s |

**Limits.** 21 of its 44 values are estimates; the panel lists them all. The worst is how fast the seal heats up, drawn as
a band. Nothing breaks, the other three pumps are not there, and no protection stops the pump. Losing only the injected water, and a
rotor that seizes, are left out on purpose: with one pump alone both look harmless, and they are not.
