// Stands in for the code of the engines that have not moved yet, in the test of the prepared scenarios: it carries out what is
// requested of it and says so, and its components are as the test wishes. An engine that moves goes out of AWAITING.

import type { Data, EngineCode, Named } from '@leitbild/scenario'
import { engine as guide } from '../../engines/guide/engine.ts'
import { engine as log } from '../../engines/log/engine.ts'
import { engine as moment } from '../../engines/moment/engine.ts'
import { engine as plant } from '../../engines/plant/engine.ts'
import { engine as sea } from '../../engines/sea/engine.ts'

export const MOVED: Named<EngineCode> = { guide, log, moment, plant, sea }
// The plant is here still, although it moved: a guide of a grid scenario waits for what the grid does to a unit, and the grid has not
// moved. It goes out of this list with the grid.
const AWAITING = ['dispatch', 'fire', 'grid', 'monitor', 'planning', 'plant', 'quarry', 'rail', 'traffic', 'weather']

/** The code of every engine, and `wish`: from the next computing on, that variable is so. */
export const pretended = () => {
  const wished = new Map<string, Named<Data>>()
  const code: EngineCode = () => ({
    compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.flatMap(name => (wished.has(name) ? [[name, wished.get(name)!]] : []))) }),
    carryOut: () => ({ done: true }),
  })
  return {
    code: { ...MOVED, ...Object.fromEntries(AWAITING.map(name => [name, code])) },
    wish: (variable: string, is: Data): void => { const dot = variable.lastIndexOf('.'), name = variable.slice(0, dot); wished.set(name, { ...wished.get(name), [variable.slice(dot + 1)]: is }) },
  }
}
