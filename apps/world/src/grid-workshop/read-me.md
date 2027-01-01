# The grid's workshop

It makes Norway's grid model (`engines/grid/laws`, the files of the model) out of public data, and checks it. Nothing that is played uses it. Without it the model cannot be made again.

The scripts that run it are in `apps/world/scripts/electric-grid`. It takes the forms of the model from the grid's engine, and nothing from the old plugin or its pages.

- `sources`: reads the public data. `topology`: makes stations and lines of it. `model-build`: makes the model. `audit`: checks it against what is known.
- `datasets`: the tiles of the map, and the colours and zoom steps they share with the pages. `schemas`: the forms of the files between the steps.
