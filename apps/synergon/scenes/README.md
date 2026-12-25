# Scene scripts

Each `*.toml` here is a room written as command steps (`name`, then `[[step]]` tables with `id` and `[step.args]`),
not a saved scene: run against a server it asks for a new scene, sends the empty room to it and runs the steps with its
edit token, so an ordinary scene results. It prints the scene's link and its edit link (keep the edit link to yourself).

    bun run rig script scenes/<file>.toml [--server URL]

It stops at the first refused step and names it. TOML has no null: write the string "null" where a command takes null
(removing an opening or a tray). Every number in a script cites its row of the measurement table in a
comment. `server/scene-scripts.test.ts` runs each file here (and an inline one) into a fresh scene on every check.

`standing.ts` is no script: it holds the scenes that every installation has under one fixed id, which the server writes at its
start (`server/room-api.ts`). It names its components here, because general code never names one (`server/room-library.test.ts`).
