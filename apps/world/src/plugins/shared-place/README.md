# Shared place

Shows a place in Norway where several people work together in 3D, each at a machine of their own. The first is the Halden quarry with a wheel loader and a truck.

A program of Synergon's plays the place and owns its machines and its ground (`apps/synergon/packages/place`). This plugin asks it once a second over HTTP and moves the machines on the map. It never moves a machine itself, and nothing goes back.

- **On the map:** each machine with its heading, its driver and its load.
- **In the panel:** the machines' readings, a link to drive each free machine, and the place from the air.
- **In a scene:** parts of `place-machine`, each with `place` and `machine`. A scene shows one place, and each scene has a session of its own there, named by the scene's id. `halden-quarry.scene.json` is such a scene; it is not among the bundled ones, because the public servers do not have both sides of it yet.
- **On the server:** `LEITBILD_PLACES_URL` is where the program answers World, `LEITBILD_PLACES_PAGE` the page a browser opens: on Synergon's site `/api/places` and its Norway page. Without them the panel says that the server has no shared places.

The place keeps its own time: World's pause, speed and Reset do not reach it. When it does not answer, the panel says why and the machines stay where they were last heard.
