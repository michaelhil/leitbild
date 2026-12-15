---
title: "Wheel loader: reviews and lessons"
tldr: What the reviewers said about the plain model and its controls, word for word, what was done about each point and what was left. The finished model has not been reviewed yet. Ends with what to do the same and what to do differently for the next machine.
status: draft
updated: 2026-12-15
order: 5
tags: [wheel-loader, review, lessons, ergonomics]
---

# Wheel loader: reviews and lessons

## TL;DR

- **Judged so far:** the design, the plain model as it drives, the overlay and the controller. Not yet: the finished form.
- **The auditor:** "an operator would know this machine and could work with it, but would not accept it yet". All six red points were worked on the same day; one fault that came with them is left open and said.
- **The ergonomist:** "Good enough today to learn the levers and the order of the work; not yet to learn judging height and distance, and not yet for the study". All six changes were accepted and built.
- **All reviewers are AI agents working by script.** The owner has driven an early version. No operator, no trainer and no beginner has.

TO FILL: the last review of the finished model (auditor, ergonomist, picture critic with the five published views laid beside ours): verdicts word for word, what was done, what is left.

## The verdicts

### The owner, first trial, 12:56

> "the view is too small and not usable ... rethink and refine the UI, maybe make it a very compact, extendable and resizable transparent overlay"

Done the same hour: the picture fills the window, and the controls are one see-through line that moves, grows and opens.

TO FILL: the owner's words on the finished machine.

### Simplicity agent, on the design, 12:17

> "Approved with the cuts named here. Nothing is refused. Builders may start: A with the three loops, B and C after the contract of (c) is committed, D with simplicity-1-controls.md."

On the controls: "Overlay for every asset: approved with cuts. Driving controls: approved with cuts, to be built with the block-out. What the spec declares: refused as it stands; one field (`says`) is enough, the rest can be read off the model."

Done: the cuts were made. An asset declares only what the two ends of a movement are called ("Dumped", "Rolled back").

### Fidelity auditor, on paper, 12:15 and 12:19

On the controls: "Verdict: right in its bones, not yet safe to build. 3 red, 8 amber."

On the design: "Verdict: the right machine and the right plan. Go on with the slice. 6 red, 7 amber, 3 to take out."

| Red | Done |
|---|---|
| *Float* lay at the end of the lowering lever's way | a key of its own, refused with a load |
| On a controller, one stick did opposite things for two levers | one table of what each lever's ends are |
| No sign of how hard the engine works | engine speed is shown; sound was made in the afternoon |
| The steering wheel turned, though a lever steers | the wheel stands still, the small lever moves |
| A level bucket rolled back 11° on the way up | pins fitted again, at most 4.8° |
| The machine did not nod | a spring and a damper over the tyres |
| No width of view was given; in a full bend the bucket would leave the picture | 75° across, the head turns into the bend |
| Nothing said what happens when steel meets the lorry | it stops, is told and is counted |
| Mistakes were only written down, not told while they happen | told within the lesson, as they are made |

Taken out on the auditor's word: blasted rock as a second material, a setting for the surface, the turning wheel.

### Fidelity auditor, on the driven plain model, 14:35

> "Verdict: an operator would know this machine and could work with it, but would not accept it yet: the lift cylinders stand in his view, the heap rewards a beginner's habit, and one warning is wrong."
>
> "6 red, 8 amber. Marks, 0 to 4: looks 2 (plain form, as planned), standing still 3, driving and loading 2, controls and view 2, training not judged."

| Red | Done |
|---|---|
| Lift cylinders too near the middle, in front of the driver's eyes | moved out under the arm plates, 0.54 m aside, as drawn |
| A bucket rolled back at once filled as well as a good one, in half the time | such a bucket now comes out little more than half full. **Left:** all three levers held at once is still as quick as the good way |
| "Lower the load" was said when the bucket was already low | the sentence now names what helps |
| The rear view showed only gravel | 92° high, camera looking 40° down: from the skyline to the machine's tail |
| The front frame ended like a box at the joint | it flares into the joint as in the drawing |
| Screen and lamps stood before the bucket's corners | screen between driver and post, so that it covers only the post; lamps flat, on leaning arms |

Amber points done: hood, long rod, glass of the cab, arms that rise in the pile, the head that goes up with the bucket, flat faces on the counterweight, a real cross in the shaft.
Half done: a full bucket still loses about half a tonne (it was about one) when one pulls away backwards at full pedal.

What the auditor wants untouched: the outline, the linkage, the steering, the weight, and that the cutting edge is hidden from the cab.

### Ergonomist, on the driven plain model, 14:31

> "Good enough today to learn the levers and the order of the work; not yet to learn judging height and distance, and not yet for the study: the line at the foot teaches a wrong key, one slip empties the bucket, and the views fail at the lorry and in reverse. Six small repairs; none puts a new thing on the screen."

| Asked for | Done |
|---|---|
| A letter on a button must be its key | F, N, R choose the direction; each control shows its key |
| One slip must not empty the bucket | *Return to dig* is refused with a load |
| Show the height of the edge, not of the pin | done; 0.00 m when it lies on the ground |
| Views that help at the lorry and in reverse | the outside view turns with the machine; a new rear view; a sentence says when the bucket is above the picture |
| What is wrong, or switched on, stays visible as long as it is so | done; the warning before tipping over comes 2 s ahead instead of 0.6 |
| The delay holds back everything | levers, pedals and switches |

### Ergonomist and code critic, on the controller, 15:08 and 15:11

> "The layout is sound and a script drove the round with it (heap to lorry 24 s; raise, tip 15 s, in a second run), but a person who picks the controller up does not get that far: in the yard no button lets go of the parking brake, a stick moved first is dead without a word, and every letter and sentence names a key. Six small repairs come first; the worst fault is one of safety: while the trigger is down, Space, Esc and N do nothing."

> "The browser side is sound: both of the owner's kinds of controller reach Chrome 156 and the desktop app's pane in the standard order, by Apple's own driver. Our side does not do what was asked: with the controller alone the loader cannot leave its first start, the first press is lost without a word, it listens in windows that are not in front, and the two readers have different rules; one module of 44 lines with one rule repairs all of that and is smaller than what it replaces."

Done: one design out of both reports, one reader for scenes and driven machines, and one rule: **the newest hand has the levers**, so that Space brakes at once whatever the controller does.
A check drives the page with a made-up controller (C-132, [checks](../40-method/checks.md)).

### Picture critic, 14:53 to 15:10

No verdict: the critic wrote the list the modellers drew from ([How to read the photographs](how-it-was-done.md#how-to-read-the-photographs)) and named the five published views by which the finished machine will be judged.

## What is left

1. Nobody from the trade has seen or driven it. First questions for an operator: is it right that all three levers at once fill the bucket so well; is the warning before tipping too early or too late; does the spill feel right?
2. Nobody has tried the lessons. The ergonomist would start with five beginners: is the first bucket on the lorry within ten minutes, and which key do they look for longest?
3. The views give no depth. Whether the number for the edge's height is used at all, only a trial can tell.
4. The known weak spots in form: [open questions](measurements-and-accuracy.md#open-questions).
5. The rig does not drive it, and the two missing lessons ([not there](driving-and-lessons.md#what-was-planned-and-is-not-there)).

TO FILL: what the last review leaves open; how the sources' addresses are shown on the public page (asked of the owner at 16:35).

## For the next machine

Do the same:

- **Let the plain model work first, and let the owner use it.** One trial changed the controls more than the reviews on paper did ([L-60](../60-lessons/lessons-learned.md#l-60)).
- **Sweep every movement on plain bodies, then freeze** ([L-61](../60-lessons/lessons-learned.md#l-61)).
- **Have the yardstick written by somebody who does not build** ([L-63](../60-lessons/lessons-learned.md#l-63)).
- **Let a critic read the photographs before anybody draws,** the list of what *no* picture shows included ([L-64](../60-lessons/lessons-learned.md#l-64)).
- **Give each modeller a limit at the start** and keep a little back. Of 80 draws 76 were given out; second materials and our badge took the other four.

Do differently:

- **Hold some published numbers back when fitting,** and write down which, before fitting ([L-62](../60-lessons/lessons-learned.md#l-62)).
- **Drive it badly on purpose from the first hour.** Good scripted hands found none of the traps ([L-65](../60-lessons/lessons-learned.md#l-65)).
- **Check which generation a photograph shows** before measuring in it. The rear camera was first put where the older machine has it.
- **Let the simulation read the model,** not a copy of it. The hand-drawn bucket needed a made-up factor; the model's own outline did not.
- **Plan one sweep for all groups together,** not one per group.
- **One checkout for five modellers works only with commits by explicit path** ([L-67](../60-lessons/lessons-learned.md#l-67)).
