A small edition of the Norway page's map, for the page's browser check (`../check-page.ts`): nine squares of 1 km, unchanged, and four height tiles
(zoom 12, cells of 10 m) under them. Cut from the national edition of 19 December 2026 by `../bake/small.ts`; to be cut again when the form of the
facts changes. No name is in it (`names.json` is empty).

These files are not under the repository's MIT licence:
- The squares (`*.facts`, `*.forest`, `roads.bin`) are a database made from OpenStreetMap's, offered under the
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): © OpenStreetMap contributors. In it: buildings and land cover © Kartverket (CC BY 4.0),
  forest © NIBIO (NLOD), signs and tunnels © Statens vegvesen (NLOD).
- Leitbild's map (`map/`, its style as served on 23 December 2026 and three tiles of level 12): © OpenStreetMap contributors, ODbL, in the form of OpenMapTiles.
- The heights (`heights/`): © Kartverket (CC BY 4.0), by way of Mapterhorn. Unchanged.
