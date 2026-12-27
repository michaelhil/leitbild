# Schedule

The solver of a work schedule, as `packages/sea` is for the sea: the tasks, crews, rules and goals go in, and options come out that keep
every rule, each checked by a second program part that shares no code with the search. No types of an app, and nothing is stored here.

- `src/solve/`: the search. It runs in programs of its own, which it starts and ends (`pool.ts`, `child.ts`): whoever uses it calls
  `end` when done.
- `src/check/`: the checker, which judges every option, every refusal and every proof anew.
- `src/time/`: hours, shifts and time zones.
- `src/plan/`: the form of a schedule, its changes, what is missing in it, and the words for what was found.
- `src/api/`: the form of what is asked and answered (`contract.ts`), the port (`solver-port.ts`) and the solver behind it (`wiring.ts`).
- `src/for-engine/solver.ts` is the package's front: the solver as World's planning engine asks it. The Planning app reads the files by name.

It uses `@leitbild/contracts` for the form of a fact of World and `@leitbild/module-runtime` for how a program is started that may be ended.
