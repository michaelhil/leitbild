---
title: Generated worlds - Halden
tldr: The page /worlds/halden/ is 2 x 2 km of Halden made by rules from open map and height data - real ground, 2,867 houses, about 25,000 trees, roads, bridges, a fortress - with cars that give way and people on foot. A visitor drives, flies or watches a flight. Nothing in it is modelled by hand; the houses, trees and street things are worked out in the visitor's browser from one packed file of the place.
status: draft
updated: 2026-12-16
tags: [worlds, landscape, town, map, traffic, people]
---

# Generated worlds - Halden

## TL;DR

- **What:** `/worlds/halden/` shows 2 x 2 km of Halden as it stands in the national height models and in OpenStreetMap: the ground at
  1 m, 2,867 buildings with their measured eaves, ridge and roof pitch, about 25,000 trees where trees stand, roads, bridges, paths,
  the fortress, the river. Cars drive and give way by the rules of the road; people walk on the pavements.
- **How to use it:** it opens on a street. **Street**: W and S drive, A and D steer, drag with the mouse to look. **Air**: W A S D fly,
  E up, Q down, Shift faster. **Flight**: a 99-second flight over the town; W, A, S or D takes over. A click on the small map starts you
  there. **Measure** (about a minute) ends in a few lines on the computer's speed to copy and send.
- **The town goes on living:** cars and people move for as long as the visitor stays, in every way of looking
  ([below](#what-the-visitors-browser-does)).
- **Made by rules, not by hand.** No house is modelled. One build on our computer turns the open data into a packed file of the place;
  the visitor's browser makes walls, windows, roofs, trees and kerbs from it while it loads (about 5 s on our M2 computer). Where the
  cars drive and the people walk is worked out once, when the release is built ([below](#what-the-visitors-browser-does)).
- **The same for everybody.** Everything that is chosen by chance (a door colour, a chimney, a tree's shape) takes its chance from its own
  place on the ground, never from its turn in a list, so two visitors see the same town.
- **Not modelled:** facades as they really are (no open data has them), house numbers, shop signs, the inside of anything, winter, night.

## Where it lives

| What | Where |
|---|---|
| The page and the program that builds the town in the browser | `worlds/src/` (`page.ts`, `worker.ts` and the files they use) |
| The place's recipe and its built data | `worlds/halden/`: `where.json`, `far.json` (summits, shore and rivers within 10 km), `place.json`, `ground.bin`, `PROVENANCE.json`, `LICENSE.md` |
| The walking people, baked once | `worlds/people/` with its `PROVENANCE.json` |
| The tools | `worlds/src/make-place.ts` (the place build), `make-people.ts` (the bake of the walking figures), `make-release.ts` (writes `dist/worlds/halden/`, called by `tools/dist.ts`, and makes the stored searches there), `moves.ts` (those searches: `findMoves`, and their file), `moves.test.ts` (stored and searched equal, in the check as "worlds"), `check-page.ts` (opens the built page in the check) |
| The place's settings beside its recipe | `where.json`: the grid corner, the inputs, where the visit starts, the flight, and the number of cars (`cars`, 45) |

**Rebuild the place** from its inputs (the two national height models at 1 m and the map extract, about 55 MB, kept on our computer
outside git, as the manikin's downloads are): `bun worlds/src/make-place.ts halden --inputs <folder>`. The checksums of the inputs and of
`place.json` are in `PROVENANCE.json`, so a rebuild can be proved identical.

## What the visitor's browser does

1. Loads the place: about 10 MB the first time (heights 2.5, houses and roads 1.8, people 4.0, the stored searches 0.9, scripts 0.4,
   packed as they travel), all at once.
2. Takes the cars' rounds and starts and the people's walks from the stored searches (`moves.<hash>.bin`). The release build made them
   from the committed place with the same function a browser would run (`findMoves`), so they are exactly what the visitor's browser
   found before, byte for byte, without the 10 s of searching; they can never be older than the rules, because every release makes them
   anew. A visitor's page without them, or with a broken one, says so and does not open. The films' views (`?view=drive`, `?view=tour`),
   which search in the browser for a car or flight known in advance, are refused on the visitor's page.
3. A builder in the background (a Web Worker) makes the town in 256 squares of 125 m, each at three levels of detail, and the page asks for
   the squares near the eye first. Squares blend into each other, so detail does not jump. If the graphics card loses its state (a
   phone's tab in the background, a driver reset), three.js puts every shape back from the page and the page draws the sky's light
   again, which lived only on the card; the page check forces such a loss on every run and wants the same picture back. Letting the
   page drop its own copy of a square once it is on the card was tried and taken out: the page's copies fell from about 150–250 MB to
   under 20 MB, but Chrome kept the memory all the same, so visitors gained nothing.
4. Traffic: 45 cars (the place's number, in `where.json`) on closed rounds through the road net, one-way streets kept; a small driving simulation keeps distance, obeys
   give-way signs and roundabouts, lets oncoming traffic pass before a left turn and enters a junction only when it is clear. It runs on
   for as long as the visitor stays: the page holds about a minute and a half of it and asks the builder for the next minute before the
   end. A car that has stood or waited long at a jammed junction gives way to what blocks it, so the town never locks up (in a 20-minute
   run: no two cars touch, none stands at the end; in an hour at most two stand longer than 30 s at a time).
5. People: two figures with a recorded walk, along the mapped pavements. Each walk goes round a whole number of times in 20 minutes, so the
   whole town's walking repeats exactly every 20 minutes and is checked once to keep people apart from each other and from cars.
6. One clock: what is drawn is the town at the page's own time, which runs in every way of looking and waits while the tab is hidden.

## Credits and licences

On the page, always visible: heights © Kartverket (CC BY 4.0), map data © OpenStreetMap contributors (ODbL 1.0). Under Credits: the
walking people's clothing (CC BY 4.0, from `assets/manikin/CREDITS.md`), the recorded walk (CMU Graphics Lab Motion Capture Database), and
three.js (MIT). `place.json` and `far.json` are databases made from OpenStreetMap, so they are under the ODbL, unlike the rest of the
repository (`worlds/halden/LICENSE.md`). Nothing on the page loads anything from the internet.

## Speed

Measured on 16 December with the page's own one-minute measurement (**Measure**), release build, 1600 x 900, on our M2 laptop on mains
power with nothing else running, beside the page that was tested for the office computer (the same town without traffic and people):

| | Street | Air | Flight |
|---|---|---|---|
| Pictures a second, this page | 60 | 60 | 60 |
| Time for a finished picture, middle / one in twenty | 14.9 / 24.6 ms | 19.6 / 24.6 ms | 19.4 / 24.0 ms |
| The same for the office test page | 12.7 / 19.0 ms | 15.9 / 18.7 ms | 15.9 / 23.0 ms |

The page is ready after about 5 s (the office test page: 4.5 s). Until the stored searches it took about 14 s, 10 of them spent working
out the traffic's rounds and the people's walks in the browser. Measured on the evening of 16 December alternately, the version before
and the one with the stored searches, four runs on the same computer: ready after 16.3 and 17.7 s before, 4.8 and 5.6 s with them, the
pictures a second the same in both (60 everywhere; on that busier evening one picture in twenty took 33 ms in the air and in the flight,
in both versions alike). On a busy computer the same measurement once gave 20 pictures a second in the air: the page needs a quiet
machine. An ordinary office computer has not been tried.

## Known faults

- The visitor's own car drives through moving cars and people (only walls stop it), and cars do not stop for a visitor who stands in the road.
- Facades are made up by rules (no open data has them); walls are plain, without shop fronts or signs. Two walking figures only, both in caps.
- Seen in the last films and not yet mended: tree crowns like torn plates close to the eye, grass up a gable here and there, the hospital's low
  wings sunk into the slope, balconies that come in late, lane dashes beside the river, the land beyond the 2 x 2 km partly made up.
- On a phone the town opens and draws, but driving and flying need a keyboard; only the Flight and the small map work by touch.
- Not tried: an ordinary office computer, a real phone, Safari, Firefox.

## Next

- The owner tries it on the public site; then an ordinary office computer.
- The list of faults still to mend, then new films.
- A second, very different place by the same commands (Aurlandsvangen is prepared, not published).
- Into Leitbild: first a link from its map that opens this page at that spot; later the world as a component that a scene holds, once the
  architecture's form of a place is settled; "anywhere in Norway" is a project of its own, designed
  and partly proven, not built: [Geo data: start here](../79-geo-data/overview.md).
