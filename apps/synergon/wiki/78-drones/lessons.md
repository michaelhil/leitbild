---
title: "Drones and ground robots: lessons"
tldr: What making eight machines at once taught, beyond the single machine. Do it by kind and not by machine, draw plain first, let somebody who knows the trade read a page of numbers, and prove the checks themselves.
status: stable
updated: 2026-12-24
order: 4
tags: [drones, lessons, process]
---

# Drones and ground robots: lessons

## TL;DR

- **Write once what all of them share.** Flight, driving, troubles and the place were written once; a machine added a sheet, a row and a shape.
- **The cheapest review was one page of numbers read by somebody playing a pilot:** seven faults, most of them a line or two to repair, none of which a test had seen.
- **A check can be wrong too.** Before a machine is changed, show that the check would have passed on a right one.

## Do the same again

1. **Plain shapes of the whole set first,** moving, on their pages. Eight stood in under an hour after the first one worked, because one script did rows, densities, copy, build and tests.
2. **Hold some published figures back** and compare at the end. Beside each, print what the simplest rule would say. That showed us honestly that our law of energy is no better than *flying costs what hovering costs*, except for range.
3. **Say what nothing stands behind.** The page of numbers begins with what was measured by nobody.
4. **Let what a person asks for stand until they touch a lever again.** A hand that lets go of a lever and presses *Hold* at once does so while the lever is still easing back.
5. **Word a message so that it stays true for as long as it is shown.** "It stands, braked, until a lever is moved" was still on the screen while the vehicle drove off.

## Do differently

1. **Run the master's own tests with the first copy of a sheet.** Leitbild's tests for components take a third of a second. They ran for the first time after eight hours, and found three faults.
2. **Look for parts that touch nothing** as soon as a shape is built. The closed-solids check does not see a part that hangs in the air; a picture does, and so does `bun tools/solids.ts --asset <id>` since 2026-12-16.
3. **Do not work density out from the drawn volume and then call the weight tested.** The test passes by construction. It is worth something only as a question: a density of 13,000 for a steel tube showed that four kilograms stood in the wrong part.
4. **No bare number in a law of motion.** A limit of 2 m/s² was hidden in the code; with the levers let go at full climb, the first-person drone rose another 112 m. It is 37 m now.
5. **Let a beginner's machine hold its height.** A first-person drone flown by hand from the start sinks to the ground before a guest has read the screen.
6. **In a browser check, wait for drawn pictures, not for seconds.** On a busy Mac a page needs many times longer, and three machines seemed broken that were not.
7. **Merge the live version often.** Two other pieces of work changed the same view on the same day. Both merges were solved by hand, each time because both sides had made a name general in their own way.
8. **Commit a merge as soon as it is resolved,** with a line that says what has not been proved. An open merge is what a flat battery takes.
9. **A check that has only met one machine is not proved for several.** The check that steers by every hand kept the overlay's size from one machine to the next, and the check of moving parts looked for a slider on a wheel that only the run turns. Both had passed for days on the wheel loader alone.
10. **Detail starts at the surface it sits on.** Sleeves drawn from the middle of each knot of the cage counted the same material twice, and the cage became too heavy for its sheet. The shape was corrected, not the weight.

11. **Give what stands beside a machine the same care.** The worst fault of the whole set was no part of any machine: it was the bare boxes next to the carrier.
12. **Put dirt where work puts it.** Mud between the bars and none on their tops, scratches along the way loads are pushed, spatter from below. Soft clouds of noise read as marble or camouflage, however weak they are.
13. **Black paint needs a form.** At `#26282a` a part is a hole in the picture; from about `#36383a` its edges can be seen.
14. **Draw a flowing line through the sections of a body.** Straight pieces between few sections show as a kink, and on a nose as a second ball. Counted by the root of the distance from the tip, the same sections close round.
15. **Fine lines belong in the picture of the surface,** not on it as thin tubes, which look drawn with a marker.

## For whoever adds a drone

A sheet of facts in the shared package (`../../packages/components/src/common/<id>/` from Synergon's folder; nothing is copied since 2026-12-21); a shape under `assets/<id>/`; a row in `simulations/flight/rows.ts` or `simulations/ground`; a row in `simulations/index.ts` and one in `server/room-library.ts`. If the law needs a line for this one machine, a fact is missing from its sheet.
