# Licence of the roads

The files in `norway-small/` are not under the repository's MIT licence. They are a small edition of the map of Norway that the design site
makes for its Norway page: the squares of one kilometre round Halden and round Moss, each with its roads alone (lines, kind, one-way,
roundabout, speed limit, width, bridge, tunnel and the heights of tunnel tubes, signs to give way and to stop), without names, houses or
land. `edition.json` lists the files with their SHA-256 and says what the whole edition was made from.

- The roads are a derived database of OpenStreetMap (<https://www.openstreetmap.org/copyright>), available under the Open Database
  License 1.0 (<https://opendatacommons.org/licenses/odbl/1-0/>). © OpenStreetMap contributors. The map as it was on 8 October 2026.
- The heights of tunnel tubes are from the National Road Database (NVDB), Statens vegvesen, under the Norwegian Licence for Open
  Government Data (NLOD) 2.0 (<https://data.norge.no/nlod/en/2.0>).

They are cut out of the whole edition by `apps/synergon/worlds/norway/lab/session/small-edition.ts`, which leaves a square's roads as they
are: a square here has the roads the Norway page draws there. The form is the street package's (`packages/street/src/map.ts`): a region of
50 by 50 km is one file, its first bytes say where each square begins, and each square is squeezed by itself.
