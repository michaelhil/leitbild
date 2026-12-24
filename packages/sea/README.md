# Sea

What every app that sails a vessel shares, as `packages/street` is for cars: pure functions and plain data, with no state, no
runtime and no types of an app. World's maritime plugin, Synergon's vessel run and the Norway page read it; it reads none of them
(`scripts/check-boundaries.ts`).

Each part lives in a folder of its own under `src/` and adds one export line to `src/index.ts`; its tests stand in `test/`.

- `src/file/`: the reader of the sea file of a country (coast and depths by the chart, fairways and traffic lanes, marks and lights,
  ferry quays and links). The file is made by one script from open data and is **not for navigation**.
- The law of a vessel's motion: its own folder, by the session that writes it.
