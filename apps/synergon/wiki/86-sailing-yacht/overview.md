---
title: "Sailing yacht: what its sails say on a camera"
tldr: The Grovberg BRIS 34 is a 10 m cruising yacht with sails and a small engine, seen by an operator ashore on a camera. Its sails can be set, slack or put away, because that decides who must keep clear.
status: draft
updated: 2026-12-25
order: 1
tags: [sailing-yacht, vessel, component, maritime]
---

# Sailing yacht: what its sails say on a camera

## TL;DR

- **What:** a kind of cruising yacht that is common on a fjord in summer: 10.36 m of hull, 3.47 m wide, 1.90 m deep, mast top 16.4 m over the water, 5,980 kg, 63.7 m² of sail, 21 kW. Make and model, Grovberg BRIS 34, are fictional.
- **Why it is here:** it is the boat ahead of an automatic ferry in the take-over study. An operator ashore sees it on a camera and has to tell: is it sailing, lying slack, or under engine?
- **What moves:** wheels and rudders, boom and mainsail, headsail, propeller; the mainsail goes up and down, the headsail rolls round its stay, a black cone is hoisted when the engine drives it with sails up. Five lamps.
- **On its page:** `/components/#cruising-sailing-yacht`: move every joint, switch the lamps, sit at the wheel, cut it open.
- **Not here:** motion through water, wind and waves. The yacht stands where it is put; heel is the roll of the whole model. A vessel run is separate work.
- **Not for:** learning to sail or to keep a lookout. No sailor has tried it; one reviewer, an agent, judged it as a sailor would.

## What the sails say

In open water a vessel under engine keeps clear of one under sail, unless she is being overtaken by the sailing vessel or is bound to a narrow channel or a traffic lane (rules 9, 10, 13 and 18). A yacht whose engine drives it is a vessel under engine, sails up or not.

**In Norwegian waters inside the skerries it can be the other way round:** in narrow waters, busy lanes and harbours a pleasure craft, under sail too, keeps clear "as far as possible" of larger vessels, scheduled ferries and other commercial traffic (rule 44). Whoever writes a question about a ferry and a yacht must say which water they are in.

| What is seen | How the model shows it | Can be read from | What it means |
|---|---|---|---|
| Both sails up and full to one side, the boat leaning away from the wind | as stored: boom 12° and headsail 16° to port, each belly to that side | sails up: 1 km and more; the belly: a few hundred metres | Probably under sail. It may be using its engine too; steady way straight into the wind says so |
| Sails up but slack: flat, or the belly going from side to side | `main-slack` and `jib-slack` | a few hundred metres, and only by the movement and because the boat stands upright | Under sail if no engine drives it, but it can hardly move or turn. Expect nothing of it |
| Mainsail up and flat amidships, headsail rolled, a black cone point down before the mast | boom at 0, headsail rolled, `cone` up; by night the mast light | one sail: 1 km; the cone: a few hundred metres | Under engine. The cone is often left out in life |
| No sails: a bundle on the boom, a thick stay | mainsail lowered, headsail rolled | 1 km and more | Under engine, at anchor or adrift |

The distances are ours, from pictures 1,400 points wide over 26°; a longer lens moves them out. **At a kilometre a still picture of slack sails and one of drawing sails look alike.** Flapping sails alone do not say "under sail": a yacht heading into the wind with a slack mainsail is usually under engine.

By night: sidelights (red to port, green to starboard) and a stern light under sail; the same and a white mast light under engine; one white light at the masthead at anchor. On a yacht under 12 m the coloured ones need to be seen at one mile only, the white ones at two. **Not for a night study yet:** each lamp here glows all round, so the green one is seen from astern too. A real one is hidden outside its arc.

## The signals

A program sets radians and metres; the component's page shows degrees.

| Signal | Joint | From, to | More is | Stored at |
|---|---|---|---|---|
| `steer` | `J_wheel`, the port wheel; both rudders and the other wheel follow | ±6.28 rad, one turn each way | the bow to port | 0 |
| `main-sheet` | `J_boom` | ±1.15 rad (66°) | the boom to port | 0.21 (12°) |
| `jib-sheet` | `J_jib` | ±0.70 rad (40°) | the sail to port | 0.28 (16°) |
| `main-slack` | `J_main_slack` | ±0.42 rad (24°) | the belly pushed to port | 0, drawing |
| `jib-slack` | `J_jib_slack` | ±0.42 rad (24°) | the belly pushed to port | 0, drawing |
| `main-hoist` | `J_main_halyard` | 0 to 12.9 m | hoisted | 12.9 |
| `jib-furl` | `J_furler` | 0 to 145.8 rad (23.2 turns) | rolled | 0, set |
| `cone` | `J_cone` | 0 to 3.5 m | hoisted | 0, stowed |

The propeller, `J_propeller_drive`, has no signal: whoever spins it does so by its name.

**Slack.** A sail takes its belly from its sheet by itself: 12° to the side the sheet is let out to. The slack signal is added to that, **against the sheet's side**: with the boom to port, −0.21 is flat and −0.42 full to the wrong side; with the boom to starboard, +0.21 and +0.42. To flap, let it run to and fro between 0 and that end. The wrong sign makes a sail twice as deep as it should be.

**Hoist and furl are for their two ends.** Each sail is there in one of two forms: the set mainsail from half the hoist upward, its bundle on the boom below that; the set headsail up to half the turns, its roll beyond. Between the ends a whole sail stands over a car that is on its way. This is the contract's `seen` ([asset contract](../40-method/asset-contract.md), section 5a).

**For whoever drives it.** Heel is the roll of the whole model about x: port side down is negative.

- *Sailing:* sails up, sheets at the angle for the course, the model heeled away from the wind by about 15°, less before the wind. Wind from starboard: boom and headsail to port (positive), port side down.
- *A lull:* upright, the boom swinging slowly 15 to 25° to each side of the middle at the pace the boat rolls, both sails flat or their belly wandering.
- *Slack in wind:* sheets let go. A sail then streams downwind like a flag: head to wind it shakes in the middle, wind abeam boom and headsail lie far out, shaking. Set the sheets there and run the slack signals to and fro, the two not in step. How fast is the driver's choice; we found no number for it.
- *Off the wind:* let both sheets out together. With the boom right out and the headsail still sheeted hard, the boom passes through the headsail's corner. The headsail also passes through mast and shrouds within 15° of the middle, because its cloth is stiff here.
- *Under engine with the mainsail up:* boom in the middle, headsail rolled, cone up, mast light.

![The yacht from ahead to port, both sails full to its port side](../img/cruising-sailing-yacht/sail.jpg)
*As stored: wind from starboard, both sails drawing.*

![The same view: the headsail hangs flat, the mainsail's belly has gone to the other side](../img/cruising-sailing-yacht/slack.jpg)
*Slack: `main-slack` at its far end, `jib-slack` half way.*

![The same view: a bare mast, a blue bundle on the boom, the headsail rolled round its stay, a black cone hanging before the mast](../img/cruising-sailing-yacht/away.jpg)
*Put away: mainsail lowered, headsail rolled. The cone is up here to show it; without sails set it stays down.*

![Three small pictures side by side: two alike with full sails, one with a bare mast](../img/cruising-sailing-yacht/far.jpg)
*The light version at a kilometre, cut out and enlarged four times: drawing, slack, put away.*

## The yacht in numbers

| | | Known from |
|---|---|---|
| Hull length, with the bowsprit, beam, draught | 10.36, 10.95, 3.47, 1.90 m | builder's data table |
| Mast top above the water, without the wind vane | 16.42 m | builder's data table |
| Weight, empty as delivered; with half its load | 5,980 kg; 7,060 kg | data table; speed table |
| Keel | 2,300 kg of lead (as drawn: 2,380 kg) | specification |
| Sails | 63.7 m²: mainsail 33.3, headsail 30.4 | specification, speed table, the difference |
| Speed under engine: cruising, at most | 10.8 and 13.0 km/h (5.85 and 7.0 knots) | builder's measurements |
| Speed close to the wind in 6.2 m/s of wind | 11.5 km/h, 39° off the wind | designer's speed table |
| Freeboard, boom's height, sail corners | see the card | **scaled by us** from the builder's drawings, to about 0.1 m |
| Rudders turn, wheel turns | 35° each way, one turn each way | a steering maker's general guide |
| Turning circle under engine | 21 m, give or take 5 | **our estimate** |
| Radar echo without a reflector | 1 m², between 0.3 and 3 | **our estimate** |

Every value with its source stands on the yacht's card.

## How far to believe it

- **Outside sizes, sail areas and weights** are published ones and drawn to them.
- **The hull's shape between those sizes** is ours: no lines plan is published. It floats a little differently from the real one.
- **A sail is two stiff panels with a fold between them.** That gives the right outline and the right side for its belly, and nothing finer: no twist, no ripples, no reefs. Close up the fold reads as folded card. Light cannot be made to run over it: the fold bends the other way on the other tack, and a smoothed edge would be right on one tack only. Two reviewers found it good enough for its purpose. A better way for later: one curved sail for each side and a flat one between, chosen by `seen`.
- **Drawn weights.** Only the keel is solid as drawn. Both forms of each sail are in the file, though one of them is there at a time.
- **The headsail's sheets are not drawn**, nor the folded sprayhood, the ropes on deck, or anything inside but floor, two bulkheads and the engine's block.

## Made so that

- The full model has 14,514 triangles in 43 draws and 0.43 MB; the light one 3,674 in 26 and 0.16 MB.
- The light version is for 40 m and more. It has the rails, on which the lamps hang, but no wheels, shrouds, mainsheet, winches, rudders or propeller, and its windscreen is grey instead of clear.
- The boom stops at 66°, where the mainsail lies on the spreaders; from 61° its front panel eases to lie along them.
- The mainsheet is three rods that slide in one another and follow the boom by tables; its upper end is at most 13 mm off the strap under the boom. With the boom right out it passes between the guard wires, where a rope would chafe on the upper one.
- The rolled headsail and the bundle on the boom are parts of their own, there only in their state.
- **The Norway page and Leitbild's World do not know `seen` yet** and draw both forms of each sail at once, and the cone.

## Not built

Motion through water, heel by itself, wind; reefs and a downwind sail; anchor ball; the three-colour light at the masthead that small yachts may use under sail; a cabin; a sailor's own judgement of it.
