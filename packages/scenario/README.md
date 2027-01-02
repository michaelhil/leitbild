# The scenario model as code

`@leitbild/scenario` holds the form and its checks, the four messages and the answer, what an engine's code is given and gives,
and a session in memory that carries out all the model says of components, scenarios, engines, roles, requests and looks.

The package is pure. It has no server, no page and no files, and it makes no time, no names and no chance of its own: those
come in with the call. It imports no app and no other package (`bun run check:boundaries`). `src` has at most 4,600 lines: it was
4,083 until another program could do the work of an engine, and a session kept itself to be set back to; 4,300 until a time was written
in words here, and the standard check of an engine could hold it to a tolerance in time. It was 4,400 until the lines of a stretch gone back over
were undone, and an engine could read the files of its program's edition.

`concepts.json` holds the words of the model, its numbered statements, the names of the form and the words never to use for a
concept. `src/guide.md` is what an AI agent is given. `test/words.test.ts` holds the comments, the names and the pages of this
package to those words. A comment that begins with `// MODEL:` marks a place where the model did not say enough to build, and
the smallest sense of it was taken.

## Use it

In the `package.json` of the package that uses it: `"@leitbild/scenario": "workspace:*"`. Then:

```ts
import { checkDefinition, definitionsInMemory, startSession, type EngineCode } from '@leitbild/scenario'
```

`startSession` is given everything it needs in one call (`src/given.ts`): the definitions and the engines' code, the files, the
limits, a port for the lines of logs, and how real time runs. Whoever holds the session calls `pass` with the real seconds.
`session.look` and `session.request` are for code; `session.send` takes a message as an agent sends it, unchecked. What stays
open tells its later answers through a function, until its signal says that the agent has gone.

## Write an engine

An engine's code is one function. It is given what the engine may read, and gives the engine: it computes up to a time, and
it may carry out actions of the components it moves. What it holds from one computing to the next is a variable of the engine
or of a component it moves, or is carried in its code and given by `carries` when the session requests it. The code in `test/plant.ts` is a whole engine in thirty lines.

```ts
export const pwr: EngineCode = read => ({
  compute: (to, read) => ({ variables: { [read.engine]: { 'left over': 0 } } }),
  carryOut: (request, read) => ({ done: true, variables: { [request.component]: { running: request.action === 'start' } } }),
})
```

What it gives is written as a file holds it, and only what differs is kept. A number that is not finite, a component it does
not move or a variable that nothing names makes it stand, with the reason told; the session goes on.

Its work may be done by another program, which its definition names under `engine` as `program`. `await read.program!()` starts it and
gives `file`, its name, `send` and `next`, and never an end: the session ends it with the engine. What the program holds, `carries` gives as variables.
`await read.program!.read('refusals.json')` gives another file that the list of the program says, also before it is started.

Try it alone with `readOf`, which makes up what an engine reads, and in a session with `startSession`. Before it is used it
passes the standard check, which keeps it in the middle, starts it from that, lets both go on and compares:

```ts
expect(await checkEngine({ definitions, code: { pwr }, scenario: 'site/region', 'kept at': 5, further: 10 })).toEqual([])
```

It compares once, when both have gone on for `further` seconds. An engine that does not go on exactly says in its definition how far off it
may be, and the check is given the same: `tolerance`, how far a number may be off, and `'tolerance in time'`, in seconds, where it may pass
a mark a step sooner or later. Then each variable may have what the session that went on had there at a step no further away than that, and
a number may be off from that by its `tolerance`. Each is one number for all, or by name: `{ flow: 1e-6, '/plant/loop.flow': 1e-3 }`.

## Write a test

```ts
import { expect, test } from 'bun:test'
import { definitionsInMemory, startSession } from '@leitbild/scenario'

test('a pump stops', async () => {
  const { answer, session } = await startSession({
    definitions: definitionsInMemory(definitions), code: { pwr }, name: 'try-1', by: 'person one', scenario: 'site/region',
  })
  expect(answer.done).toBe(true)
  await session!.request('person one', { component: '/instructor', action: 'take' })
  await session!.pass(2)
  const stopped = await session!.request('person one', { from: '/instructor', component: '/plant/unit/rcp-a', action: 'stop' })
  expect(stopped).toMatchObject({ done: true, now: { variables: { running: false } } })
})
```

`definitions` is a list of definitions as data, in the order they are written; `test/plant.ts` has one of eight.
`session.send(agent, message)` takes a message as an agent sends it, unchecked. What it answers is the agent's own: writing into it
changes nothing in the session. `session.write()` writes a running session as if it rested now, and it runs on: a server calls it from
time to time, so that after a failure the session goes on from there.

## The files

| What the model names | Files in `src/` |
| --- | --- |
| Data, names, what is said of a parameter or variable | `data.ts`, `names.ts`, `spec.ts` |
| Definition, use, role, link, line, answer | `form.ts` |
| The four messages, and what is sent with each action | `messages.ts` |
| Definitions by name; one laid over another | `definitions.ts`, `whole.ts` |
| The copy a session runs on, and how uses grow into it | `copy.ts`, `grow.ts`, `inside.ts` |
| Which engine moves a component, what a link passes; where it is | `near.ts`, `where.ts` |
| What a role sees, may request and may change | `rights.ts` |
| What leads nowhere, and what no request may give | `check.ts` |
| An engine: its code, its start, its steps, its check | `engine.ts`, `engines.ts`, `check-engine.ts` |
| Requests, and the actions every component offers | `request.ts`, `change.ts`, `set.ts`, `take.ts`, `keep.ts` |
| Look, as data, as a text, held open; what an answer tells in words | `look.ts`, `text.ts`, `open.ts`, `told.ts` |
| Lines, and the logs they are written for | `lines.ts` |
| Session: what it is given, its start, its time, its limits | `given.ts`, `start.ts`, `session.ts`, `limits.ts` |
| What an AI agent is given | `guide.ts` |
| The proof of who an agent is: made and read | `proof.ts` |

## The statements and their tests

The title of a test begins with the number of the statement it is about: `test/statements-1-to-40.test.ts`, `-41-to-81`,
`-82-to-112`. `test/try-outs.test.ts` runs longer stretches of use, `test/holes.test.ts` tries ways
round the rules. These statements are carried out outside of this package:

- By the server that holds sessions: 88 (an agent takes away what is its own); 113 to 119, who may come into a session, by the
  rules of `may.ts` (`test/may.test.ts`, and `rights.test.ts` of the server); of 74 that an earlier number is held while anything
  kept or resting names it; of 83 the proof of who an agent is.
- By the view: 107, 110 and 111; of 109 what is drawn.

A session refuses the messages that name no session: they are for whoever holds the sessions.
