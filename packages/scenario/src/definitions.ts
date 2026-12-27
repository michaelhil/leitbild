// Where definitions lie: a port. A session reads the definitions it is of through it, and writes through it what it keeps.
// Whoever holds definitions on a server builds this port; `definitionsInMemory` is the one for tests.

import type { Later } from './engine.ts'
import { type Definition, checkDefinition } from './form.ts'
import { readDefinitionName } from './names.ts'

export type Definitions = {
  /** The definition of this name, told with its number in its name: `pwr/pump#3`. Named with no number: the newest (8). */
  read(name: string): Later<Definition | undefined>
  /** Writes a definition under its name: it gets the next number, and its name with that number is given (8).
   *  Only keep, and a session that rests, write (10, 69, 78). */
  write(definition: Definition): Later<string>
  /** Takes away every number of a name, and everything filed under it: what a session kept for itself when it ends (80),
   *  and what an agent takes away (88). */
  takeAway(name: string): Later<void>
}

/** Definitions held in memory, in the order they are written: a name written again gets the next number.
 *  Each is checked as it enters; a wrong one fails here with every fault, since a test is written wrongly. */
export const definitionsInMemory = (written: readonly unknown[] = []): Definitions => {
  const numbers = new Map<string, Definition[]>()
  const write = (definition: Definition): string => {
    const name = readDefinitionName(definition.name)!.name, held = numbers.get(name) ?? []
    numbers.set(name, held)
    held.push({ ...definition, name: `${name}#${held.length + 1}` })
    return `${name}#${held.length}`
  }
  for (const [i, x] of written.entries()) {
    const read = checkDefinition(x)
    if (read.faults !== undefined) throw new Error(`definition ${i + 1} of those given is refused:\n${read.faults.map(fault => `  ${fault.in}: ${fault.why}`).join('\n')}`)
    write(read.data)
  }
  return {
    read: name => { const read = readDefinitionName(name), held = read && numbers.get(read.name); return held?.[(read?.number ?? held.length) - 1] },
    write,
    takeAway: name => { for (const held of [...numbers.keys()]) if (held === name || held.startsWith(`${name}/`)) numbers.delete(held) },
  }
}
