// Whether <data>/limits.json holds, before the server is started on it: bun apps/world/src/session-server/check-limits.ts <data>
// It tells each limit that is set there, or all that is wrong, and ends with 1 where something is: with that the server would not start.

import { resolve } from 'node:path'
import { SERVER_LIMITS, SESSION_LIMITS } from './limits.ts'
import { limitsSet, limitsTold } from './limits-told.ts'
import { memoryOfService } from './unit.ts'

const folder = process.argv[2]
if (folder === undefined) throw new Error('say the data folder of the server')
try {
  const { limits, sessionLimits } = await limitsSet(resolve(folder), SERVER_LIMITS, SESSION_LIMITS, await memoryOfService()), before = new Map(limitsTold(SERVER_LIMITS, SESSION_LIMITS).map(({ name, is }) => [name, is]))
  const set = limitsTold(limits, sessionLimits).filter(({ name, is }) => is !== before.get(name))
  console.log(set.length === 0 ? 'No limit is set otherwise than the program has it.' : set.map(({ name, is }) => `${name}: ${is}, and ${before.get(name)} in the program`).join('\n'))
} catch (failure) {
  console.error(failure instanceof Error ? failure.message : String(failure))
  process.exitCode = 1
}
