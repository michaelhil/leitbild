// Stands in for the code of the engines that have not moved yet, and of the traffic, in the test of the prepared scenarios: it carries out what is
// requested of it and says so, and its components are as the test wishes. An engine that moves goes out of AWAITING.

import type { Data, EngineCode, Named } from '@leitbild/scenario'
import { dispatchOver } from '../../engines/dispatch/engine.ts'
import { engine as fire } from '../../engines/fire/engine.ts'
import { engine as grid } from '../../engines/grid/engine.ts'
import { engine as guide } from '../../engines/guide/engine.ts'
import { engine as log } from '../../engines/log/engine.ts'
import { engine as moment } from '../../engines/moment/engine.ts'
import { monitorOver } from '../../engines/monitor/engine.ts'
import { madeUp } from '../../engines/monitor/test/outside.ts'
import { engine as net } from '../../engines/net/engine.ts'
import { engine as plant } from '../../engines/plant/engine.ts'
import { engine as quarry } from '../../engines/quarry/engine.ts'
import { engine as rail } from '../../engines/rail/engine.ts'
import { engine as sea } from '../../engines/sea/engine.ts'
import { engine as traffic } from '../../engines/traffic/engine.ts'
import { engine as weather } from '../../engines/weather/engine.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'

export const MOVED: Named<EngineCode> = { dispatch: dispatchOver(createDirectRoutingAdapter()), fire, grid, guide, log, moment, monitor: monitorOver(madeUp()), net, plant, quarry, rail, sea, traffic, weather }
const AWAITING = ['planning']

/** The code of every engine that a guide is run with, and `wish`: from the next computing on, that variable is so. */
export const pretended = () => {
  const wished = new Map<string, Named<Data>>()
  const code: EngineCode = () => ({
    compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.flatMap(name => (wished.has(name) ? [[name, wished.get(name)!]] : []))) }),
    carryOut: () => ({ done: true }),
  })
  return {
    // The traffic stands here too: its own test runs what these scenarios send on the road, and that takes seconds.
    code: { ...MOVED, ...Object.fromEntries([...AWAITING, 'traffic'].map(name => [name, code])) },
    wish: (variable: string, is: Data): void => { const dot = variable.lastIndexOf('.'), name = variable.slice(0, dot); wished.set(name, { ...wished.get(name), [variable.slice(dot + 1)]: is }) },
  }
}
