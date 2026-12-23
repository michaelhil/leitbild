# Shared place

Shows a place in Norway where several people work together in 3D, each at a machine of their own. The first is the Halden quarry with a wheel loader and a truck.

A program of Synergon's plays the place and owns its machines and its ground (`apps/synergon/packages/place`). This plugin asks it once a second over HTTP and moves the machines on the map. It never moves a machine itself, and nothing goes back.

- **On the map:** each machine with its heading, its driver and its load, and the place of the task.
- **In the panel:** the task and, once it has ended, its result; the machines' readings, a link to drive each free machine, and the place from the air.
- **In a scene:** parts of `place-machine`, each with `place`, `machine` and, if it is no truck, its `symbol` on the map; and at most one part of `place-task`. A scene shows one place, and each scene has a session of its own there, named by the scene's id. `src/scenes/halden-quarry.scene.json` is such a scene.
- **The task** (`task.ts`): `carrier` brings `tonnes` to within `withinM` metres of where the task stands, in `minutes`. World counts it itself from the machines' loads, places and speeds, once a second. The clock starts with the first driver. Seconds in which the place is not heard are not counted. It ends when all is there or the time is over; after that nothing changes. The state lies in the task's object, so a restart of World goes on with it and a Reset begins it anew.
- **In 3D:** the page's address says where the task stands (`tip`: longitude, latitude, `withinM`), and the page puts a sign there.
- **On the server:** `LEITBILD_PLACES_URL` is where the program answers World, `LEITBILD_PLACES_PAGE` the page a browser opens: on Synergon's site `/api/places` and its Norway page (`apps/leitbild/deploy/world.env.example`). Without them the panel says that the server has no shared places.

The place keeps its own time: World's pause and Reset do not reach it, and the panel says so. When it does not answer, the panel says why and the machines stay where they were last heard.
