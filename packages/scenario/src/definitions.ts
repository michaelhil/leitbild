// Where definitions lie: a port. A session reads the definitions it is of through it, and writes through it what it keeps.
// Whoever holds definitions on a server builds this port; `definitionsInMemory` is the one for tests.

import { inOneText } from './data.ts'
import type { Later } from './engine.ts'
import { type Definition, type Use, checkDefinition } from './form.ts'
import { readDefinitionName } from './names.ts'

/** A definition or a use, with every definition it names under `of`, itself or in what it contains, named as `named` says. */
export const naming = <T extends Definition | Use>(said: T, named: (name: string) => string): T => ({
  ...said, ...(said.of === undefined ? {} : { of: named(said.of) }),
  ...(said.contains === undefined ? {} : { contains: Object.fromEntries(Object.entries(said.contains).map(([name, use]) =>
    [name, use && naming(use, named)])) }),
})
export const namesIn = (said: Definition | Use): string[] => { const all: string[] = []; naming(said, name => (all.push(name), name)); return all }

/** Why nothing is written after a number: `newest` stands under the name, since `at`, in milliseconds since 1970, where that is known; or the name never
 *  had that number. */
export type NotAfter = { readonly newest: string; readonly at?: number } | { readonly never: true }
/** What `read` fails with where a definition is there and is not as this release reads it, or is larger than it reads. Whoever named it is told so; it stays as it is. */
export class CannotRead extends Error {
  constructor(readonly definition: string, readonly why = 'cannot be read by this release of the server') { super(`the definition ${definition} ${why}`) }
}
export type Definitions = {
  /** The definition of this name, told with its number in its name: `pwr/pump#3`. Named with no number: the newest (8). One that is there and
   *  cannot be read fails with `CannotRead`. */
  read(name: string): Later<Definition | undefined>
  /** Writes a definition under its name: it gets the next number, and its name with that number is given (8).
   *  Only keep, and a session that rests, write (10, 69, 78). How a session rested before goes when it is written again:
   *  `session/try-1` is there once. */
  write(definition: Definition): Later<string>
  /** As `write`, for what an agent keeps: only where nothing newer stands under its name than the number it was begun from, and with none, where nothing
   *  stands there. That is looked at where the number is given: so of two that are written at once one is refused. Then nothing is written. */
  writeAfter(definition: Definition, begunFrom: number | undefined): Later<string | NotAfter>
  /** What stands against that now; undefined: nothing. */
  notAfter(name: string, begunFrom: number | undefined): Later<NotAfter | undefined>
  /** Takes a definition away: a name with a number, that one, as an agent does (88); a name with none, every number of it and
   *  everything filed under it, as when a session ends (80). A number that something kept or resting still names is read by that
   *  name with its number for as long (74); by its name alone, and in `names`, it is gone. */
  takeAway(name: string): Later<void>
  /** The name with its number that this name means now; undefined where there is none. */
  find(name: string): Later<string | undefined>
  /** The names, with numbers, of the definition `under` and of all that is filed under it: the newest of each, or `every` number.
   *  With "" those of all definitions. */
  names(under: string, every?: true): Later<readonly string[]>
}

/** Definitions held in memory, in the order they are written: a name written again gets the next number, and so does every
 *  definition that means another now, since it names that one with no number: a number means the same for good (8).
 *  Each is checked as it enters; a wrong one fails here with what is wrong, since a test is written wrongly. */
export const definitionsInMemory = (written: readonly unknown[] = []): Definitions => {
  const numbers = new Map<string, Definition[]>(), gone = new Set<string>()
  const there = (name: string): readonly Definition[] => (numbers.get(name) ?? []).filter(one => !gone.has(one.name))
  const find = (name: string): string | undefined => {
    const read = readDefinitionName(name)
    return read && (read.number === undefined ? there(read.name).at(-1) : there(read.name).find(one => one.name === name))?.name
  }
  /** As a server reads it again from its disk: what a session wrote and this package refuses is a fault of the session's. */
  const checkedAgain = (definition: Definition): Definition => {
    const { faults } = checkDefinition(definition)
    if (faults !== undefined) throw new Error(`what the session wrote as ${definition.name} is refused: ${inOneText(faults)}`)
    return definition
  }
  const add = (name: string, definition: Definition): string => {
    const held = numbers.get(name) ?? []
    numbers.set(name, held)
    if (/^session\/[^/]+$/.test(name)) for (const earlier of held) gone.add(earlier.name)
    held.push({ ...definition, name: `${name}#${held.length + 1}` })
    return `${name}#${held.length}`
  }
  const notAfter = (name: string, begunFrom = 0): NotAfter | undefined => {
    const newest = find(name)
    return begunFrom > (numbers.get(name)?.length ?? 0) ? { never: true }
      : newest !== undefined && readDefinitionName(newest)!.number! > begunFrom ? { newest } : undefined
  }
  const write = (definition: Definition): string => {
    const { name } = readDefinitionName(definition.name)!, again = new Map<string, Definition>()
    const meansAnother = (one: string): void => {
      const now = there(one).at(-1)
      if (now === undefined || again.has(one)) return
      again.set(one, now)
      for (const other of numbers.keys()) { const newest = there(other).at(-1); if (newest && namesIn(newest).includes(one)) meansAnother(other) }
    }
    if (!/^(session|agent)\//.test(name)) meansAnother(name)
    // Each earlier one says the numbers it meant till now.
    const were = [...again].map(([one, now]) => [one, naming(now, inner => find(inner) ?? inner)] as const)
    for (const [one, was] of were) numbers.get(one)![readDefinitionName(was.name)!.number! - 1] = was
    const full = add(name, definition)
    for (const [one, now] of again) if (one !== name) add(one, now)
    return full
  }
  for (const [i, x] of written.entries()) {
    const read = checkDefinition(x)
    if (read.faults !== undefined) throw new Error(`definition ${i + 1} of those given is refused:\n  ${inOneText(read.faults, '\n  ')}`)
    write(read.data)
  }
  return {
    read: name => {
      const read = readDefinitionName(name)
      return read && (read.number === undefined ? there(read.name).at(-1) : numbers.get(read.name)?.[read.number - 1])
    },
    write: definition => write(checkedAgain(definition)), find, notAfter,
    writeAfter: (definition, begunFrom) => notAfter(definition.name, begunFrom) ?? write(checkedAgain(definition)),
    names: (under, every) => [...numbers.keys()].filter(name => under === '' || name === under || name.startsWith(`${under}/`)).sort()
      .flatMap(name => (every ? there(name) : there(name).slice(-1)).map(one => one.name)),
    takeAway: name => {
      if (name.includes('#')) return void gone.add(name)
      for (const held of [...numbers.keys()]) if (held === name || held.startsWith(`${name}/`)) numbers.delete(held)
    },
  }
}
