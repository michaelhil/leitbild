---
title: Next steps
tldr: What is still to do and by whom, each entry checked against the log on 2026-12-19; first a tape session on the reference rig, then a test of the reviewer with planted errors and the photograph Skill on a second object.
status: living
updated: 2026-12-19
tags: [next-steps, planning, open-questions]
---

# Next steps

## TL;DR

- **First, a tape session** on the reference rig (owner or client, 30–40 minutes on site) with four questions answered: which of the owner's three figures is right, what really adjusts on the seat, pods and pedals, the touchscreen's model label, and the seat's maker and model. Nothing else improves the model's accuracy as much.
- **Second, test the reviewer** with planted errors of known size (agents, a few hours). Until then its "accepted" has no stated power.
- **Third, build a second, different object** with only the photograph Skill, against tape values the owner keeps sealed (owner and agents). That is what turns it (0.2.0) into 1.0.
- **Scenery for anywhere in Norway** is live since 2026-12-19; eighteen improvements are in [ideas for later](../79-geo-data/future-improvements.md).
- Changing the model is described in the [asset contract](../40-method/asset-contract.md), releasing it on [deployment](../50-implementation/deployment.md).

What was done or dropped since November 2026 is in the [log](../log.md), not here. The wider pool is the [ideas page](../60-lessons/ideas.md).

## Who does what

| Who | Means |
|---|---|
| **Owner** | the human factors researcher who commissioned the work; decides, answers questions, may measure |
| **Client** | the company that built and runs the rigs; holds the rigs, the parts lists and the makers' documents |
| **Agents** | AI agents in a session on the project repository, briefed from this wiki |

Sizes as on the [ideas page](../60-lessons/ideas.md): **S** up to one agent-hour, **M** a few
agent-hours, **L** about a day with several agents, **XL** a project phase. They are *judgment* after
one run.

## In priority order

| # | Step | Who | Size | Why in this place | Ideas |
|---|---|---|---|---|---|
| 1 | [Tape session and the owner's answers](#the-tape-session-and-the-owners-questions) | owner or client; agents prepare and enter | S for agents; 30–40 min on site | the only route to "sizes verified"; settles the three conflicting figures | [I-04](../60-lessons/ideas.md#i-04), [I-13](../60-lessons/ideas.md#i-13) |
| 2 | [Planted-error test of the reviewer](#test-the-reviewer-with-planted-errors) | agents | S per variant, about 6 variants | gives the review a stated detection threshold | [I-01](../60-lessons/ideas.md#i-01), [I-20](../60-lessons/ideas.md#i-20) |
| 3 | [Skill trial on a second object](#the-skill-on-a-second-different-object) with sealed tape values | owner (object, photos, tape); agents (build) | L | the only test of reuse; the condition for Skill 1.0 | [I-05](../60-lessons/ideas.md#i-05), [I-02](../60-lessons/ideas.md#i-02), [I-07](../60-lessons/ideas.md#i-07) |
| 4 | [The control room's leftovers](#the-control-rooms-leftovers) | agents | M | three assets nobody independent has looked at | — |
| 5 | [Small fixes of the rig](#small-fixes-of-the-rig) | agents | S–M each | closes known gaps before more is built on the asset | [I-03](../60-lessons/ideas.md#i-03), [I-18](../60-lessons/ideas.md#i-18), [I-23](../60-lessons/ideas.md#i-23) |
| 6 | [Other rig configurations as overlays](#other-rig-configurations-as-overlays) | agents; owner chooses which | M each | the same seat and pods appear in a van and a control room | [I-08](../60-lessons/ideas.md#i-08) |
| 7 | [What the assessment still lacks](#what-the-assessment-still-lacks) | owner (questions, standards); agents (build) | L | the owner's purpose; its numbers need steps 1 and 2 | [I-10](../60-lessons/ideas.md#i-10), [I-19](../60-lessons/ideas.md#i-19) |
| 8 | [What the simulator still lacks](#what-the-simulator-still-lacks) | agents; owner or client provides hardware | M | the training use; the asset is prepared for it | [I-11](../60-lessons/ideas.md#i-11) |

Steps 2, 3 and 4 do not depend on step 1 and can run in parallel with it.

## The tape session and the owner's questions

**Questions for the owner** (or, through the owner, the client):

| # | Question | Why it matters | Where the conflict is recorded |
|---|---|---|---|
| Q-a | **Which of the three figures is right**, and measured between which points? Platform "1.5 × 1.5 m" (photos: 1.50 × 1.41 m); seat "1.4 m high" (photos: seat back top 1.28 m above the deck, 1.48 m above the floor); head to display "1.2 m" (photos: eye to screen centre 0.89–1.05 m, headrest to screen 1.08–1.21 m) | the deck width is the scale of the whole model; viewing distance drives every vision result | [D-24](../20-decisions/decision-log.md#d-24), [F-13](../60-lessons/failures-and-fixes.md#f-13), [model card](../70-results/rig-b-model-card.md#the-owners-three-figures-against-the-photos) |
| Q-b | **What really adjusts?** On the seat: slide, height, swivel, tilt, recline (and how far). On the pods: does the armrest pad slide, or are there fixed hole positions? On the pedals: does the tray slide? | six joints are assumed; without this, reach against seat position cannot be studied | [model card, joints](../70-results/rig-b-model-card.md#joints) |
| Q-c | **The touchscreen's model label** | confirms the 13.3-inch size and gives its outer width (now by proportion, 0.33 ± 0.03 m) | [D-34](../20-decisions/decision-log.md#d-34) |
| Q-d | **The seat's maker and model** | the maker's seat reference point would replace the two estimated seat references; adjustment ranges come with it | [standards](../80-reference/standards.md) |

Still open from the plan and worth an answer at the same time: will the owner send the client a
measurement sheet and ask for drawings (plan question Q4); which assessments come first (reach, vision,
posture or clearance; plan question Q8).

**The ten tape measurements** that would settle most, ranked, are on
[measurement results](../50-implementation/measurement-results.md#the-most-useful-tape-measurements):
the deck on both sides and outside the rim; the seat back top; the deck above the floor; the cushion
(front lip height, depth to the backrest, width); backrest to screen centre; the recline hub; the shelf
edges; the pod plates and joystick spacing; the armrest pad top (now "at the high end"); the
touchscreen housing and the pedal heel edge. Record who measured, when, with what tool and between
which two points.

**Photos that would close the largest gaps** (any phone, the same day): Rig B from its left side; the
backrest front; behind the monitor (the arm); under the right pod's nose (the touchscreen arm's base);
under the seat (the mechanism). Each answers an "observation that would settle it" on the
[decomposition page](../40-method/decomposition.md#uncertain-connections-and-what-would-settle-them).

**What the agents then do** (S): save the current description file, enter each value in
`assets/rig-b/params/measured.toml`, rebuild, score every estimate in or out of its range, look at the
changed parts against the photos, and update the model card, the measurement results and the log. The
procedure and a tested snippet are on the
[model card](../70-results/rig-b-model-card.md#updating-the-model-when-tape-measurements-arrive). The
plan's rule: sizes count as **verified** if at least 8 of 10 taped values fall inside their stated
ranges; otherwise "ranges too narrow" or "unverified".

## Test the reviewer with planted errors

**Agents, about six variants of size S** ([I-01](../60-lessons/ideas.md#i-01)). Build copies of the
model each with one known error (a part 1, 2, 5 or 10 cm out of place; one wrong shape; one clean copy),
give each to a fresh reviewer with the standard brief, and report detection per error size and false
alarms on the clean copy. The build takes 0.2 s, so the cost is reviewer time (18–27 minutes per review
in this run). If affordable, run one of the reviews with an agent of another model family or with a
person who knows the rig ([I-20](../60-lessons/ideas.md#i-20)), because builders and reviewers here
share a family.

## The Skill on a second, different object

A second object, a control-room desk, was built on 2026-11-26/27, though not under the sealed-tape rules below: see [Operator desk](../75-operator-desk/overview.md).

**Owner and agents, size L** ([I-05](../60-lessons/ideas.md#i-05)). The condition for Skill 1.0,
from its changelog ([skills and agents](../80-reference/skills-and-agents.md#the-photograph-skills-version-and-what-makes-it-10)):

1. The owner chooses a different object with moving parts, photographs it casually, tapes about ten
   dimensions and **keeps the values sealed**.
2. A fresh agent session, given only the project template (Skill, agent definitions, toolkit, viewer),
   builds it to blockout level and freezes its dimension table with ranges.
3. The tape values are opened and scored.
4. The rules are written down beforehand: the checks pass at blockout level; most sealed values fall
   inside their ranges; the Skill triggers without being named; no vocabulary from Rig B appears in the
   output.

Add, if the owner can spare about 40 minutes, the plan's other independent controls: a separately
written acceptance specification and about forty points clicked by the owner and kept from the builders
([I-02](../60-lessons/ideas.md#i-02)), which needs a small click page ([I-07](../60-lessons/ideas.md#i-07)).

## The control room's leftovers

**Agents.** The [control-room demo](../50-implementation/control-room-demo.md) is live since 2026-12-01; a person in the task chair came the same day.

- **An independent review of the three concept assets** (video wall, supervisor desk, task chair). Every size is invented or assumed, and only the
  coordinator has looked at their contact sheets. A fresh reviewer agent, or a person who knows such furniture.
- **An outline editor in the room panel:** drag or type the corners of a room. Today an outline is set with `room.set`, by an agent or on the command
  line ([scene editor](../50-implementation/room-layout.md#rooms-of-any-outline)).
- Smaller: live content on the supervisor desk's tilted display, which faces up more than the limit for offering content.

## Small fixes of the rig

**Agents, S to M each.** None changes the model's layout.

| Item | Source |
|---|---|
| The clearance sweep for the reference rig too: `tools/clearance.ts` is part of the check only for a spec with `[clearance]` (the three desks and the task chair have one) | [I-03](../60-lessons/ideas.md#i-03) |
| Automate the before-and-after report for tape values | [model card](../70-results/rig-b-model-card.md#updating-the-model-when-tape-measurements-arrive) |
| Run the three re-adjustment drills (enter a measured value, swap a device record, change a range) | [I-18](../60-lessons/ideas.md#i-18) |
| The reviewer's remaining minor findings: blade end and tray tail (N4), lip pinch (N6), hard shadow on the cushion (N7), pedal-face convention in the labels (N8) | [model card, known deviations](../70-results/rig-b-model-card.md#known-deviations) |
| Look up the makers' sheets still missing (touchscreen outer size, joystick pivot height, pedal travel) | [I-13](../60-lessons/ideas.md#i-13) |
| Look up the anthropometric source of the rig's own eye points; make them follow the recline | [I-14](../60-lessons/ideas.md#i-14) |
| Mark the 13 parameter records read by nothing, so that the check warns only about real leftovers | [I-23](../60-lessons/ideas.md#i-23) |
| Correct "rear left" to "rear right" for photos 2511 and 2530 in the photo descriptions file | [F-27](../60-lessons/failures-and-fixes.md#f-27) |
| Enforce in the loader what is now convention: assumed joints locked, rounding by class | [filling gaps](../40-method/filling-gaps.md#what-keeps-invented-values-from-looking-measured) |

## Other rig configurations as overlays

**Agents; the owner chooses which, size M each** ([I-08](../60-lessons/ideas.md#i-08)). The photos
show the same seat and pods in a van (Rig A) and in a control room (Rigs C1, C2) with a keyboard shelf,
loudspeakers, a control box or steering-wheel base under the shelf and a gooseneck microphone. Each
configuration is a small parameter and spec difference on the same asset; the reference rig already
borrows its seat's left side from those units, so their photos are partly measured.

## What the assessment still lacks

**Owner (questions, standards) and agents (building).** The digital human, people in the seats and a first [viewing check](../50-implementation/assessment.md)
are built; their panel is hidden since 2026-12-07 at the owner's word. Every result depends on taped sizes and on a reviewer whose threshold is known
(steps 1 and 2). No check is accepted by a person yet.

| Piece | Why | Ideas |
|---|---|---|
| **Frames in bulk**: every reference frame for many poses in one file | an assessment tool needs positions over the whole adjustment range, not one pose at a time | [I-19](../60-lessons/ideas.md#i-19) |
| **Per-component mesh export (OBJ)** | some analysis tools want one mesh file per part | [I-19](../60-lessons/ideas.md#i-19) |
| **Distances with their range** ("62 cm (55–69)") from every measurement | makes the uncertainty visible where a reader is tempted to read a number | [I-21](../60-lessons/ideas.md#i-21) |
| The **viewing-distance envelope** over the monitor arm's whole range | the viewing check answers for the seat and the monitor as set | [I-10](../60-lessons/ideas.md#i-10) |

**Which standards to buy.** Nothing in this project was read from a purchased standard
([standards](../80-reference/standards.md)); the owner may already hold the texts. Suggested order
(*judgment* from that page): ISO 11064-4 and ISO 9241-5 (the nearest yardstick for a seated,
display-based station in a control room); ISO 15817 (the only standard scoped to remote operator control
systems, and ISO 13850 for the emergency stop it calls up); ISO 16001 (camera and monitor systems, since
the whole view is indirect); ISO 5353 and ISO 6682 (seat index point and reach zones, by analogy);
ISO 15536-1 and -2 (requirements and verification for computer manikins, for the layer to be built).

## What the simulator still lacks

**Agents; owner or client provides hardware** ([I-11](../60-lessons/ideas.md#i-11)). Live pictures on the screens, the view from a person's eyes, and game
controllers that steer the camera and drive the machines are built.

| Piece | What exists already | What to build |
|---|---|---|
| **The station's joysticks and pedals** moved by real ones | joints with signal names `joy_L.x`, `joy_L.y`, `joy_R.x`, `joy_R.y`, `pedal_1` to `pedal_3`, limits from the maker or assumed | a mapping from device axes to these signals, with calibration and dead zones for devices outside the standard layout |
| Buttons, key switch and emergency stop | separate nodes, so they can be lit and pressed | pressed and lit states, and their signals |

## At the next change of the scene format

**Agents.** A person's `style` has one value left, `dressed`. Saved scenes state it, so the field stays until the scene format changes for another reason; it then goes from `person/component.toml` (Leitbild's
component package), `shared/person-state.ts` and the stored scenes.

## An agent inside the app

**Owner decides.** The platform plan of 2026-11-24 had an "Ask" panel as its fourth step: ask in words, watch each step, stop or undo it. It was not started; agents work on a
scene from outside, over MCP. The recommendation put to the owner then: on the public site only behind a shared passphrase, with daily and monthly spending caps.
