# Licences of the Halden place data

The files in this folder are not under the repository's MIT licence. They are built from open data by
`bun worlds/src/make-place.ts halden --inputs <folder>` (inputs, checksums and command in `PROVENANCE.json`).

| File | Made from | Licence | Credit |
|---|---|---|---|
| `place.json` (houses, roads, areas, trees and the land beyond) | OpenStreetMap data, with heights measured from Kartverket's height model | [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors, © Kartverket |
| `far.json` (summits, shoreline and rivers within 10 km) | OpenStreetMap data | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors |
| `ground.bin` (the ground's heights, 1 m cells, packed) | Kartverket's national height model (terrain model, DTM) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © Kartverket |

`place.json` and `far.json` are derived databases of OpenStreetMap (<https://www.openstreetmap.org/copyright>): you may
copy, share and adapt them under the ODbL 1.0; anything made from them that is shared as a database must be offered under
the same licence, and the credit "© OpenStreetMap contributors" goes with them. `ground.bin` may be shared and adapted under
CC BY 4.0 with the credit "© Kartverket". The heights in `place.json` (ground, eaves and ridges of houses, trees) are
measured from the same Kartverket model and carry its credit too.

`where.json` (the recipe) and `PROVENANCE.json` are this project's own and under the repository's MIT licence.
