# Street engine

Drives cars on the roads of any place, from its road lines and signs alone: nothing here knows a town. One engine for every app that
needs traffic: Leitbild's dispatch demo, and the generated world's driving page.

- `roads.ts`: nodes where road lines meet, directed edges, the biggest piece in which every road reaches every other, signs tied to the
  one road they stand on.
- `lanes.ts`: the pieces a car drives: a lane on every road (the right-hand half of a two-way road), and at every node one smooth curve
  for each way through it. Every piece carries the speed a careful driver takes along it, which follows the road's grip.
- `zones.ts`: every place where two pieces cross, merge or run within 2.5 m of each other on the same level, and who goes first
  there: oncoming traffic before a left turn, then the bigger road (a give-way sign counts nothing, a roundabout's ring most), then
  whoever comes from the right.
- `traffic.ts`: the cars. A car's way is a list of pieces it extends as it goes; it enters a meeting place only when that place is its
  own for as long as it needs it and there is room beyond. The rules that keep traffic from locking are the live world page's give-way
  rules, carried over unchanged, with one added: when two cars each find the other in their way only by where their bodies are, the one
  inside the places it holds goes.
- `chance.ts`: every draw is a hash of the seed and the draw's own keys, so the same setup always gives the same drive, and the order
  cars are kept in changes nothing.

Not here yet: units with a goal (routes, closures, blue lights, making way, hands on the levers), and the engine surface a scene steps.

## The bar

`bun tools/bar.ts <place> <seed> <cars...>` drives a test place for half an hour (`SECS` to change it) and prints one line of JSON per
run. The bar: seeds 17, 23 and 29; Halden 45, 90 and 120 cars and Aurland 14, 28 and 60; no car standing still for a minute at any
time; touches (two cars closer than 2 m) per 1,000 km no worse than the engine before.

The test places in `fixtures/` are OpenStreetMap data under the ODbL ([licence](fixtures/LICENSE.md)).
