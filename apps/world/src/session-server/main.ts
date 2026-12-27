// The session server, a program of its own: bun apps/world/src/session-server/main.ts --data <folder> --port <n>
//   --host <host>           where it listens; left out: 127.0.0.1
//   --definitions <folder>  one more folder of definitions that people wrote; may be said again
//   --files <folder>        one more folder of files that engines read; may be said again
// LETTING_IN_CHECKING_KEY is the key that proofs of who an agent is are checked with. It signs none, and is never in the repository.

import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { definitionsOnDisk } from './definitions.ts'
import { engineCodeIn, filesIn } from './engine-code.ts'
import { checkingKey, whoIs } from './let-in.ts'
import { SERVER_LIMITS, SESSION_LIMITS } from './limits.ts'
import { MESSAGES, serve } from './server.ts'
import { holdSessions } from './sessions.ts'

const { values: said } = parseArgs({
  options: {
    data: { type: 'string' }, port: { type: 'string' }, host: { type: 'string', default: '127.0.0.1' },
    definitions: { type: 'string', multiple: true, default: [] }, files: { type: 'string', multiple: true, default: [] },
  },
})
const port = Number(said.port), key = process.env.LETTING_IN_CHECKING_KEY
if (said.data === undefined || !Number.isInteger(port)) throw new Error('say --data <folder> and --port <n>')
if (key === undefined) throw new Error('LETTING_IN_CHECKING_KEY is not set: with no key no proof can be checked')

const source = resolve(import.meta.dir, '..'), engines = join(source, 'engines'), tell = (words: string): void => console.log(`${new Date().toISOString()} ${words}`)
// An engine's definitions and files lie in its folder, and scenarios beside them. A folder that is not there has none.
const code = existsSync(engines) ? await engineCodeIn(engines) : {}
const folders = [...Object.keys(code).map(name => join(engines, name, 'definitions')), join(source, 'scenarios')].filter(folder => existsSync(folder))
const definitions = await definitionsOnDisk(resolve(said.data), [...folders, ...said.definitions.map(folder => resolve(folder))])
const sessions = await holdSessions({
  definitions, code, files: filesIn([engines, ...said.files.map(folder => resolve(folder))]), sessionLimits: SESSION_LIMITS, limits: SERVER_LIMITS, tell,
  now: () => Math.round(performance.now()) / 1000, after: (seconds, does) => { const waits = setTimeout(does, seconds * 1000); return () => clearTimeout(waits) },
})
await sessions.sweep()
const server = serve({ sessions, whoIs, key: await checkingKey(key), host: said.host, port, request: SESSION_LIMITS.request, behind: SERVER_LIMITS.behind, tell })
const ticks = setInterval(() => void sessions.tick(), 100), sweeps = setInterval(() => void sessions.sweep().catch(failure => tell(`the sweep failed: ${String(failure)}`)), 3_600_000)
tell(`sessions at http://${said.host}:${server.port}${MESSAGES}; ${definitions.names('').length} definitions; code of engines: ${Object.keys(code).join(', ') || 'none'}`)

const stop = async (): Promise<void> => {
  clearInterval(ticks), clearInterval(sweeps)
  await server.stop()
  await sessions.stop()
  process.exit(0)
}
process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())
