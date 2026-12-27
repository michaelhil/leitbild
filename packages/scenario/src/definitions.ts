// Where definitions lie: a port. A session reads the definitions it is of through it, and writes through it what it keeps.
// Whoever holds definitions on a server builds this port; `definitionsInMemory` is the one for tests.

import type { Later } from './engine.ts'
import { type Definition, checkDefinition } from './form.ts'
import { readDefinitionName } from './names.ts'

export type Definitions = {
  /** The definition of this name, told with its number in its name: `pwr/pump#3`. Named with no number: the newest (8). */
  read(name: string): Later<Definition | undefined>
  /** Writes a definition under its name: it gets the next number, and its name with that number is given (8).
   *  Only keep, and a session that rests, write (10, 69, 78). How a session rested before goes when it is written again:
   *  `session/try-1` is there once. */
  write(definition: Definition): Later<string>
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

/** Definitions held in memory, in the order they are written: a name written again gets the next number.
 *  Each is checked as it enters; a wrong one fails here with every fault, since a test is written wrongly. */
export const definitionsInMemory = (written: readonly unknown[] = []): Definitions => {
  const numbers = new Map<string, Definition[]>(), gone = new Set<string>()
  const write = (definition: Definition): string => {
    const name = readDefinitionName(definition.name)!.name, held = numbers.get(name) ?? []
    numbers.set(name, held)
    if (/^session\/[^/]+$/.test(name)) for (const earlier of held) gone.add(earlier.name)
    held.push({ ...definition, name: `${name}#${held.length + 1}` })
    return `${name}#${held.length}`
  }
  for (const [i, x] of written.entries()) {
    const read = checkDefinition(x)
    if (read.faults !== undefined) throw new Error(`definition ${i + 1} of those given is refused:\n${read.faults.map(fault => `  ${fault.in}: ${fault.why}`).join('\n')}`)
    write(read.data)
  }
  const there = (name: string): readonly Definition[] => (numbers.get(name) ?? []).filter(one => !gone.has(one.name))
  const find = (name: string): string | undefined => {
    const read = readDefinitionName(name)
    return read && (read.number === undefined ? there(read.name).at(-1) : there(read.name).find(one => one.name === name))?.name
  }
  return {
    read: name => {
      const read = readDefinitionName(name)
      return read && (read.number === undefined ? there(read.name).at(-1) : numbers.get(read.name)?.[read.number - 1])
    },
    write, find,
    names: (under, every) => [...numbers.keys()].filter(name => under === '' || name === under || name.startsWith(`${under}/`)).sort()
      .flatMap(name => (every ? there(name) : there(name).slice(-1)).map(one => one.name)),
    takeAway: name => {
      if (name.includes('#')) return void gone.add(name)
      for (const held of [...numbers.keys()]) if (held === name || held.startsWith(`${name}/`)) numbers.delete(held)
    },
  }
}
