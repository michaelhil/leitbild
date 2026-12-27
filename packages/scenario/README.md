# The scenario model as code

`@leitbild/scenario` holds four parts, and nothing else:

1. **The form.** Types and checks for a name, a definition, what a definition says of one property, parameter or variable and
   of what is sent with an action, a use, `at`, `engine`, `role`, `session`, a line and `written`, and visuals. A check takes
   unknown data and gives either the checked data or every fault, each with where it is and why. A name that is not known
   where it stands is refused. (`src/data.ts`, `names.ts`, `spec.ts`, `form.ts`)
2. **The four messages and the answer**, as checked shapes. (`src/messages.ts`, `form.ts`)
3. **What an engine's code is given and gives.** (`src/engine.ts`)
4. **A session in memory**: start a scenario from definitions and from engines' code given in the call, look, request, let
   real seconds pass, end. (`src/session.ts`, `copy.ts`, `definitions.ts`)

The package is pure. It has no server, no page and no files, and it makes no time, no names and no chance of its own: those
come in with the call. It imports no app and no other package (`bun run check:boundaries`).

`concepts.json` holds the words of the model, its numbered statements, the names of the form and the words never to use for a
concept. `guide.md` is what an AI agent is given. `test/words.test.ts` holds the comments, the names and the pages of this
package to those words. A comment that begins with `// MODEL:` marks a place where the model did not say enough to build, and
the smallest sense of it was taken.

## Use it

In the `package.json` of the package that uses it: `"@leitbild/scenario": "workspace:*"`. Then:

```ts
import { checkDefinition, definitionsInMemory, startSession, type EngineCode } from '@leitbild/scenario'
```

## Write an engine

An engine's code is one function. It is given what the engine may read, and gives the engine: it computes up to a time, and
it may carry out actions of the components it moves. Everything it holds from one computing to the next is a variable of the
engine or of a component it moves. The code in `test/plant.ts` is a whole engine in thirty lines.

```ts
export const pwr: EngineCode = read => ({
  compute: (to, read) => ({ variables: { [read.engine]: { 'left over': 0 } } }),
  carryOut: (request, read) => ({ done: true, variables: { [request.component]: { running: request.action === 'start' } } }),
})
```

Try it alone with `readOf`, which makes up what an engine reads, and in a session with `startSession`.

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
`session.send(agent, message)` takes a message as an agent sends it, unchecked.

## What a session in memory carries out

- Start: the copy is made from the definitions (a definition that is of another, uses, `contains`, `takes`, the engine
  nearest to each component, the lists of a role as full names), and what cannot start is refused with every fault. Each
  engine starts and computes once; one whose code is missing, refuses or fails stands, and the rest goes on.
- A look: with no role, the roles and who may take each; from a role, the places it sees, or one component in the one form
  with its lines, as far as the role may see.
- A request: `take`, `leave`, `end` of "/", `set` of parameters and of the speed of the time, and a component's own actions,
  through the engine that moves it. Every request is written down with its answer as a line. A request with a name under
  `once` is carried out once. Requests are carried out in the order they arrive, and an engine requests as an agent does.
- Real seconds pass when `pass` says so: the time runs, the engines compute in steps, a session that is left rests, runs on
  or ends, and an agent is let go from a role that says so.
- An engine reads the files its definition names through `files` of the call, and no others.

## What it does not carry out yet

Each of these is refused, and the refusal says "not carried out yet": the actions `keep`, `take in` and `take out`;
`set` of anything but parameters and the speed; `leave` with `who`; a request with `tried` or `open`; a request that a link
passes on; a look with `word`, `as`, `open` or `after`; the limits of a session; a scenario that brings lines; starting from
what was kept or from a session that rests; an engine that takes components in or out, or refuses a request later.

Not done, and nothing is refused for it: `where` in a look is not told; a session that rests is held in memory and not
written away; an engine is never called for all it carries, since nothing is kept yet; an engine is waited for without limit.
A session refuses the two messages that name no session, a look at definitions and start: they are for whoever holds the
sessions.
