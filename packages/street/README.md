# Street engine

Drives cars on the roads of any place, from its road lines and signs alone: nothing here knows a town. One engine for every app that
needs traffic: Leitbild's dispatch demo, and the generated world's driving page.

- `roads.ts`: nodes where road lines meet, directed edges, the biggest piece in which every road reaches every other, signs tied to the
  road they stand beside (the nearest, on its last 30 m before a node, within half its width and 5 m: measured on the give-way signs
  of the national road database at Halden and Aurland). Roads that only end are marked (from them the only way on is to turn round).
  A map may call a road `quiet` one way or both (the way up to a gate): no background car begins there or turns in by chance, as far back
  as nothing but service roads leads on beside it. Whoever is sent there, or drives there themselves, does as ever.
  Told what stands beside the roads (`near`: walls, parked cars), it notes where a lane must go round it.
  A map too big to read at once hands its roads out by parcels (`Parcel`: the roads that touch a square, whole, and the nodes that lie in
  it), settled over the whole map first; the network grows by them (`addRoads`, `Traffic.fill`). A whole place is one parcel. A lane is
  made once both its nodes are complete, a curve once both its lanes are; a vehicle at the end of the roads known waits for the road
  ahead. `Traffic.where` says which road a vehicle is on and how far along its line, for the height of what the wheels touch.
  Told what is watched (`wake`: rings), only the roads within them have background traffic: as many cars as the roads call for (`perKm`
  on the smallest at 30 km/h), `most` at the most. Once a second new ones come in, and those that drove out go, away from the middle
  of the rings and from wherever else somebody looks (`eyes`). A car that has stood for 90 s where nobody looks is taken away; where somebody
  sees them, of those that have stood for three minutes the longest one, one every ten seconds, so that nothing locks for good, and never one that somebody rides
  along with (`rides`); `cleared` counts the first, `lifted` the others, and many of them mean a fault. The drivers of this traffic differ a little in pace and in the distance they keep. A unit sent where the roads have not come
  yet drives along the way it was given as far as they reach, and waits there for the road ahead.
- `lanes.ts`: the pieces a car drives: a lane on every road (the right-hand half of a two-way road), and at every node one smooth curve
  for each way through it. Every piece carries the speed a careful driver takes along it, which follows the road's grip.
- `zones.ts`: every place where two pieces cross, merge or run within 2.5 m of each other on the same level (the two lanes of a road too,
  where something beside it leaves one car's width), and who goes first there: a way under a give-way or stop sign gives way to every way from another road; then oncoming traffic before a left turn; then
  the bigger road (a roundabout's ring most); then whoever comes from the right.
- `routes.ts`: the quickest way between two places over the pieces, at the speeds cars drive them. Service roads, turns and turning
  round are priced so that a way uses them only when it must; the time a way is said to take is its driving time. Closed roads are
  never used, except to drive off the one it is on; a point off the roads is reached on the nearest open road.
- `traffic.ts`: every vehicle. Its way is a list of pieces it extends as it goes; it enters a meeting place only when that place is its
  own for as long as it needs it and there is room beyond, wherever those ahead may still have to stand. The rules that keep traffic from locking are the live world page's give-way
  rules, carried over, with three changes: when two vehicles each find the other in their way only by where their bodies are, the
  one inside the places it holds goes; whoever is on a roundabout's ring with somebody close behind on it does not stop to let in
  somebody who has waited long, as those with the right of way do elsewhere, because they would stand in front of the ways out; and where the queue ahead leads round to a
  vehicle itself (a full ring), one that has waited long closes up instead of waiting for room beyond. Every road user keeps the same rules; only the chooser of its way differs:
  - a car of the background traffic wanders, choosing each way by chance (more likely onto bigger roads; sharply back, as at the tip of a roundabout's island, only where nothing else leads on);
  - a unit (`unit`, `send`) follows a route to the place it was sent to and stands there at the road's edge (never in a meeting place,
    in the 10 m before a junction, or where another unit stands or is to stand). Others pass a vehicle standing at the edge when
    nobody comes the other way and there is room beyond it; while alongside, the one passing stays out and the one at the edge stays
    there. It is set down at the road's edge too, and stays there to the millimetre until somebody drives or sends it. A unit nobody
    sent, a person's, moves sideways only as it drives (0.3 m for each metre ahead at most), never on the spot: out of the edge into
    its lane, and back to the edge as it rolls to a stand once it is let go. Standing, a unit
    may turn round on the spot first, when nobody is within 15 m. Its length and top speed are facts of its component. Nobody drives past the end of the way it knows;
  - with blue lights it goes first wherever it meets others (except one waiting in the queue behind them), and whoever is ahead of it,
    or coming the other way on the same road, makes way: on a road it pulls over and stops, in a junction it drives on slowly;
  - `hold` and `go`; `turnRound`; `close` and `open` a road (everybody who would drive into it gets a way round, and whoever is on
    it drives off it; with no way round, a unit stands before it and says why, and goes on to the place it was sent to when the road
    opens; a car turns round); `levers` take a unit off the road into the hands of whoever holds it, and without levers it is put back
    and drives on to where it was sent, or slows to a stand, its wheels straight; `pull` says how hard a heavy one can speed up just now, or that a hill slows it. What a unit does for each input in each state:
    [A unit and the hands](#a-unit-and-the-hands). Commands are for units only;
  - `others`: what else moves on the road (a vehicle of another engine, somebody walking); everybody keeps clear of it;
  - `kept`: how the whole drive stands, as text. Begun from it on the same roads, it goes on to the last digit as if it had never
    stopped; `test/engine.test.ts` keeps and begins a busy drive again every ten seconds and compares;
  - what happens to a unit (a route and why, arrived, blocked, turned) is a fact in `facts`, and `left` says what is left of its way.
  A refused command returns its reason.
- `handled.ts`: the law of a vehicle in somebody's hands, two levers and nothing else: it knows no road and no other vehicle. The traffic moves a
  unit off the road by it (`levers`), and an engine that moves vehicles of its own on any ground may take it alone and gets the same drive to the
  last digit (`test/handled.test.ts`).
- `net.ts`: the lanes, meeting places and router of some roads, made once for many drives (`netOf`, given as `TrafficSetup.net`). No drive writes to
  it: closed roads, vehicles and places held are each drive's own, a drive on it takes no more roads, and each grip needs a net of its own.
  A net made for one drive alone (`own`) grows with it by `fill`, and is refused to every other.
- `engine.ts`: the street as one engine of a playing scene. The scene begins it (roads, seed, number of cars, its things, or how it
  stood), steps it ten times a second with what was said and where everything else is, and gets back a row for every vehicle, what was
  born and ended, what happened, and an answer to every word (taken, or refused and why). It plays things of the role `road-vehicle`.
  Each row's readings are its speed, its blue lights, its level (bridge or tunnel) and its lamps (`signals`): one bit for each of
  `SIGNALS` (brake, reverse, left, right, blue, head), from what the engine knows. Brake: slowing harder than 0.8 m/s² (lit for 0.5 s at least), or standing.
  Left or right: the turn it takes at a junction, from 4 s or 30 m before it until it is made; turning round; pulling out or over.
  Head: whenever it is in use. A unit put somewhere and not sent, or arrived, is parked and lights only its blue lights. A page lights
  every lamp group whose bit is on, one mapping for every vehicle.
  A thing it plays may come with its `width` (its body's without mirrors, from its component's facts): its sides then keep 0.2 m inside the road's edge, so
  on a narrow two-way road a wide vehicle keeps towards the middle, never past it. Background cars have no width yet: they keep
  their lane (their widths come with traffic, under the bar).
- `people.ts`: people on foot, a second engine beside the cars. They walk on the pavements and footways round every place somebody looks at (`wake`:
  rings), cross where a crossing or a junction lets them, and turn as they like. A place that is looked at anew has people at once; elsewhere they
  come and go where nobody sees it, and where nobody looks there are none. A car stops for them (`boxes`, given to the cars as `others`); they wait for a car
  that cannot stop, and for a unit whose way is told (`way`) they wait until it has passed.
- `walls.ts`: the footways of a map without the houses they would run through, the same for every app.
- `chance.ts`: every draw is a hash of the seed and the draw's own keys, so the same setup always gives the same drive, and the order
  cars are kept in changes nothing.

Vehicles another part of the scene moves are told as bodies (`others`); with `road` they are met as vehicles on their own lane: others
give way to them, make way for their blue lights, and drive past one that stands.

Not here yet: traffic lights, stop signs as a full
stop (they count as give way). Known: where two roads meet at a very narrow angle their lanes can lie side by side before the node
with no meeting place between them (one leads into the other), and cars there can touch (seen at one place in Aurland).

## A unit and the hands

Only a place a unit was sent to, until it arrives, is somewhere to go. A unit nobody sent is started by exactly two things: the go lever,
for as long as it is held, and a set speed above nought. Nothing else starts it or moves it from where it stands: Space, the set speed
taken away and a side do not (a side is remembered for when it drives), and turning round turns it and it stands. Any place to stand
the engine gave it (where it was put, where it stands with nowhere to go, where it arrived) never holds back the lever or a set speed,
and nothing routes it back there.

Each cell says where the unit ends, 40 s after the input, on a loop of roads with traffic:
- `edge`: stands at the road's edge, nobody drives it, and traffic passes it.
- `lane`: stands in its lane, the person's with no set speed. Traffic waits behind it.
- `drives`: the person's, at its set speed, by its own ways.
- `lever`: driven by the held lever, by its own ways.
- `sent`: on its way to where it was sent.
- `hand`: off the road on the levers.
- `→` before a standing end: it moved first.

A lever input is held through the cell. Every other input is given once. Cells marked (a) to (f) are changed on purpose from Leitbild
d0bcf2192, for the reason given below the table. Every other cell is as that engine did it, step for step. `test/hands-table.test.ts`
plays every cell; `tools/hands-table.ts` records the cells of the older engine.

| state | go held | let go | speed | no speed | side | Space | T | send | steer |
|---|---|---|---|---|---|---|---|---|---|
| placed | lever (a) | edge | drives (f) | edge (c) | edge (c) | edge (c) | →edge (f) | sent (f) | hand |
| let go | lever (e) | edge (e) | drives (e) | edge (e) | edge (e) | edge (e) | →edge (e) | sent (e) | hand (e) |
| turned | lever (a) | edge | drives (b) | edge | edge | edge | →edge | sent (f) | hand |
| arrived | lever (a) | edge | drives (b) | edge | edge (d) | edge | →edge | sent (f) | hand |
| stopped | lever | lane | drives | lane | lane | lane | lane | sent | hand |
| speed | lever | drives | drives | →lane | drives | →lane | drives | sent | hand |
| lever | lever (e) | →edge (e) | lever (e) | lever (e) | lever (e) | lever (e) | lever (e) | sent (e) | hand (e) |
| sent | sent | sent | sent | sent | sent | sent | sent | sent | hand |
| steered | hand | sent | hand | hand | hand | hand | hand | hand | hand |

The states are reached from a freshly placed unit as follows:
- placed: left alone.
- let go: the go lever held for 5 s, then let go.
- turned: turned round.
- arrived: sent 150 m and arrived.
- stopped: the speed of the road for 10 s, then Space.
- speed: the speed of the road.
- lever: the go lever held.
- sent: sent 800 m.
- steered: sent, then steered off the road and held there.

Why the marked cells changed:
- **(a)** The go lever starts a unit nobody sent. Before, it moved 0 m.
- **(b)** A set speed starts a unit standing at a place the engine gave it (after turning round, or where it arrived). Before, it
  moved 0 m.
- **(c)** Space, the set speed taken away and a side do not start a unit or move it. Before, they pulled a freshly placed unit into its
  lane, where it held the traffic up for 27 s.
- **(d)** A side on a unit nobody drives is only remembered. Before, an arrived unit given a side drove off by itself, with no lamps.
- **(e)** The state could not be reached before: the go lever did not move a freshly placed unit.
- **(f)** A unit moves sideways only as it drives, 0.3 m for each metre ahead at most, never on the spot: anybody from the road's
  edge back into its lane (it pulls out), and a unit nobody sent every way. Before, it moved the 1.6 m in 1.3 s whatever its speed, most
  of it standing. So a unit is set down at the edge; let go, it pulls over as it rolls to its stand and stays where it stands, short of
  the edge if it stood too soon; turning round, it comes to the other edge within the turn. Still sideways on the spot: a unit where it
  arrived after being sent, one blocked on its way, and the background traffic that makes way for blue lights.

## The bar

`bun tools/bar.ts <place> <seed> <cars...>` drives a test place for half an hour (`SECS` to change it) and prints one line of JSON per
run. The bar: seeds 17, 23 and 29; Halden 45, 90 and 120 cars and Aurland 14, 28 and 60; no car standing still for a minute at any
time; touches (two cars closer than 2 m) per 1,000 km no worse than the engine before. `UNITS=n` adds units on planned trips (every
other with blue lights) and reports their trips, how late they came against the time they were told, and how long they stood.
`SIGNS=real` adds the give-way and stop signs of the national road database (`fixtures/give-way-signs.json`).

`bun tools/live.ts <place> <minutes> <radius> <cars a km> <most> <units> <seeds...>` plays it as a visitor or a scene has it, within a ring,
and says how many cars stand for good at the end, how many were taken away, and how often a unit's body lay in a car's.

The test places in `fixtures/` are OpenStreetMap data under the ODbL ([licence](fixtures/LICENSE.md)).
