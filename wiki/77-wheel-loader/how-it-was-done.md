---
title: "How the wheel loader was made"
tldr: Documents and photographs first, then a yardstick for judging it, a plain model that already drives and digs, a check that no part meets another in any movement, then five modellers at once with a picture critic's notes in hand. The plain model drove after about an hour; the joints were frozen after three and a half.
status: draft
updated: 2026-12-15
order: 2
tags: [wheel-loader, method, agents, modelling]
---

# How the wheel loader was made

## TL;DR

- **Order that worked:** sources → yardstick → plain model that drives → sweep of all movements → freeze → detail in five groups → join → review.
- **The plain model came first and was driven by the owner about an hour after the start.** That trial changed the controls more than any review on paper.
- **The critic read the photographs before the modellers drew,** and wrote down per group what makes this machine recognisable, what is usually drawn wrong and what no picture shows.
- **Times** are from the coordinator's journal of 2026-12-15 and from the commits.

To make another machine, use the Skill `making-components` ([skills](../80-reference/skills-and-agents.md)); this page says what a machine that *moves* needs on top.

## The request

On 2026-12-15 the owner asked for a model of one particular loader: fully functional, usable for training operators and for a pre-job brief, with controls better than
single sliders and an overlay in the picture instead of only a side panel. Later the same day: drive it by Xbox controller as well as by keys, with one method for every
machine; a simple way for guests; and this case on the wiki. The maker's name was to appear nowhere, the form and behaviour to be faithful, and the make to be fictional.

## The steps

**1. Sources, all read at once.** Eight readers worked side by side: sizes and weights, linkage and engine, the operator's work and training, sharing between our apps, remote-operation
software we already have, ways to draw ground that can be dug, our own page and rig, and what earlier components had cost. Each wrote into its own file from the first minute.

**2. A yardstick before anything was built.** One agent, the fidelity auditor, wrote what an operator would accept: how it looks from three distances, how it moves, 24 driving
tests with numbers (D1 to D24), and what a habit learned here must not get wrong. Reviewers later judged against that text and not against the model.

**3. One design of 70 lines, attacked twice:** by the auditor, and by an agent whose only question is "could this be simpler?". It approved the design with cuts and set a ceiling of 1,900 new lines of code.

**4. The plain model.** One builder drew every part as a plain body on its real pins. Others built at the same time, in files of their own: the machine's simulation, the yard and
the view, the overlay of levers, the facts. After about an hour it drove, dug and tipped, and the owner tried it.

PICTURE: the plain model (pictures/blockout-side.png) beside the finished machine, same view.

**5. Linkage first, in one place.** Arms, crank, links and bucket depend on two cylinders. The build works out the whole linkage once, as tables, and stops if a pin is more than 1 mm off.
Page, checks, lessons and simulation all read those tables, so there is one linkage and not four.

**6. The sweep.** Every joint was moved alone at its limits and at places between, bend, lift, tilt and axle swing also together, and every part was tested against every other. The first
sweep found **24 places where parts met**: the door swung inward, steering cylinders stood in the gearbox, the pedals ran into the front of the cab. By 15:13 none was left. On plain bodies such a repair is quick; on finished ones it means drawing again.

**7. Freeze.** The names of the parts, the pins, the joints and the outline were declared final at 15:22. From then on a modeller who found a pin wrong wrote it down and did not move it.

**8. Detail in five groups,** each with one file for shape and one for numbers: linkage; front frame; rear; cab; wheels and drive. Each got a limit of draws and triangles and
the critic's notes for its group. Two rounds at most on one feature, then leave it and say so. Each modeller showed pictures at half time.

PICTURE: the five groups in five colours, machine pulled slightly apart.

**9. One sweep for all five groups together,** at 10 mm, from a clean copy of what is committed. (Sweeps by group had been started; they were stopped in favour of this one.)

**10. Weights.** Each part is weighed as drawn and compared with its estimated weight, and the estimates are made to add up to the published total.

**11. Join, badge, last review, full check.**

TO FILL: steps 9 to 11: what the one sweep found, what the weights came to, the join, the badge on the plain plate of the tail and on the wheel's hub, the last review, the full check.

## How to read the photographs

- **Take the scale drawing first.** The side and top view in the data sheet are drawn to scale as lines. One known length (the wheelbase) gives all others, to about 15 mm on the body and
  30 mm in height. Measure on an enlargement, not on the page.
- **Find the traps in the drawing.** This one shows the tyres without load, so heights above the ground come out 65 mm too large, and it shows the raised arms below full lift.
- **Then the photographs, group by group.** For each group the critic wrote ten things that must be there, the most important first; three things people usually draw wrong; what must not
  be there (names, signs, labels); and what no picture shows. The last list keeps guesses honest.
- **Look at the current machine only.** The generation before has another tail, another camera place and other numbers.
- **Expect to read it wrong the first time.** The outline of the arms was cut off by the tower and the tyre in front of it, the cylinders were placed 0.2 m too near the middle, and
  the lock bar was put on the wrong half. The last two were found by somebody else looking at the same drawing.

## What it cost

| When, 2026-12-15 | What |
|---|---|
| 11:53 | start; ten readers and judges sent out within a minute |
| 12:05 | the yardstick is written |
| 12:12 | the design, 70 lines |
| 12:24 | the last reader is done; the pins are final |
| 12:34 to 12:41 | the simulation drives, then digs; the plain model bends and lifts |
| 12:56 | the owner drives it |
| 13:09 | the loader stops at the lorry instead of passing through it |
| until 14:18 | a pause; the journal does not say when it began, the entry before it is of 13:42 |
| 14:31, 14:35 | ergonomist and auditor report on the driven plain model |
| 14:53 | the first modeller (wheels and drive) starts |
| 15:22 | frozen; the other modellers start, the cab a little earlier |
| 15:48 to 16:13 | front, rear, cab and linkage at half time |
| 16:02 | wheels and drive are done, after 69 minutes |
| 16:07 | a script drives a whole round on the real page by key presses, 41 s |

TO FILL: when the join, the last review and the full check were done; the time of the whole case.

By comparison, the [emergency ambulance](../log.md) took 2 h 22 min from scope to hand-over with eight modellers, but nobody drives it.

## What went wrong, and how it was put right

| What | Found by | Put right |
|---|---|---|
| The first controls were unusable: "the view is too small and not usable" | the owner, in the first trial | one see-through line over a picture that fills the window; it moves, grows and opens |
| The arms tipped a level bucket by 11° on the way up; the real machine keeps it level | the auditor, by running our own fit with a stricter wish | fitted again: at most 4.8° back and 3.4° forward |
| With a raised bucket the loader drove through the lorry | the coordinator, driving it | 17 boxes on the machine, each tested against the lorry; it stops at the side |
| A bucket rolled back at once filled as well as a good one, in half the time | the auditor, by digging badly on purpose | the heap now slows the roll-back; that bucket comes out little more than half full |
| In lesson 6 somebody who spilt on the way stood before the lorry with an empty bucket and no way on | a clumsy scripted driver, not the test | the step takes a poor bucket; the score says what was wanted |
| The upright screen hid the bucket's corner in a right bend | the auditor, then the coordinator | moved between driver and post, on purpose not where the original has it |
| Two sweeps held both places in the queue for drawing, though they draw nothing | the coordinator | sweeps run beside the queue; the queue is for what draws |
| One agent's commit took another's open lines with it | the agent itself | commit by explicit path only; the five modellers share one checkout |
