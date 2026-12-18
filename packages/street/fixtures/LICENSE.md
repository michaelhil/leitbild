# Licence of the test places

`halden-roads.json` and `aurland-roads.json` are not under the repository's MIT licence. They hold the drivable roads (lines, kind,
one-way, roundabout, speed limit, lanes, bridge, tunnel, service type) and the traffic signs of two places, copied without names from
the place files of the generated world, which are made from OpenStreetMap data. `from.sha256` is the checksum of the place file each was
copied from.

They are derived databases of OpenStreetMap (<https://www.openstreetmap.org/copyright>), available under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/), with the credit "© OpenStreetMap contributors".
`frame` (the place's middle in UTM metres, EPSG:25832) is this project's own.

`give-way-signs.json` holds the places of the give-way and stop signs (sign plates 202 and 204) of the same two places, as published in
the Norwegian road database: Statens vegvesen (NVDB), under the
[Norwegian Licence for Open Government Data (NLOD) 1.0](https://data.norge.no/nlod/en/1.0), with the credit "Statens vegvesen (NVDB)".
Only the position (in the place's frame) and the kind are kept.
