// The session server, a program of its own: bun apps/world/src/session-server/main.ts --data <folder> --port <n>
//   --host <host>           where it listens; left out: 127.0.0.1
//   --definitions <folder>  one more folder of definitions that people wrote; may be said again
//   --files <folder>        one more folder of files that engines read; may be said again
// Told to stop (SIGTERM, or Ctrl+C on its console), it lets every session rest and ends with 0; a second time, it ends at once.
// LETTING_IN_CHECKING_KEY is the key that proofs of who an agent is are checked with. It signs none, and is never in the repository.
// LEITBILD_PROGRAMS_ROOT is the folder of the programs that do the work of engines. Left out, there is none, and a scenario with such an engine is not offered.
// <data>/limits.json is what whoever runs the server set otherwise than the program has it (limits-told.ts).
// LEITBILD_MAP_ROOT is the folder of the map. Where it has no map, there is none, and a page draws a plain ground.

import { mkdir, rm, statfs } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { checkingKey, whoIs } from '@leitbild/scenario'
import { definitionsOnDisk } from '../scenarios/store.ts'
import { definitionsBeside, engineCodeIn, filesIn } from './engine-code.ts'
import { SERVER_LIMITS, SESSION_LIMITS } from './limits.ts'
import { limitsHere } from './limits-told.ts'
import { logLinesOnDisk } from './log-lines.ts'
import { onFiles } from './on-files.ts'
import { ownProgramsIn } from './own-programs.ts'
import { programsIn } from './programs.ts'
import { stampsOf } from './release.ts'
import { rightsOnDisk } from './rights-on-disk.ts'
import { MESSAGES, serve } from './server.ts'
import { holdSessions } from './sessions.ts'
import { memoryOfThis } from './unit.ts'
import { mapFilesIn } from '../views/map-files.ts'
import { mapRootFromEnv } from '../map/capabilities.ts'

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
const folders = [engines, ...said.files.map(folder => resolve(folder))]
const data = resolve(said.data), here = await limitsHere(data, SERVER_LIMITS, SESSION_LIMITS, await memoryOfThis()), { limits, sessionLimits } = here
const work = onFiles({ folders, has: limits.filesHave, held: limits.filesHeld, letGo: limits.filesLetGo, tell })
const now = (): number => Math.round(performance.now()) / 1000, own = ownProgramsIn(limits, now)
const code = await engineCodeIn(engines, limits, tell, work, own), lines = join(data, 'lines')
// Lines of a server that ended hard: every session was written with its own.
await rm(lines, { recursive: true, force: true })
await mkdir(data, { recursive: true })
const definitions = await definitionsOnDisk(data, [...definitionsBeside(source, code), ...said.definitions.map(folder => resolve(folder))], tell, limits.fileBytes)
const programs = programsIn(process.env.LEITBILD_PROGRAMS_ROOT, tell, limits)
// However this program ends, unless it is killed: then the input of each ends, and its service or Windows ends it.
process.on('exit', () => { programs.end(); own.end() })
// Not Bun.gc(false): after a session ended it came back in 2 ms and left it all standing (about 600 MB, on a PC); this takes 17 to 35 ms and left 230.
// With no session held the translated code and what else the runtime keeps to be quick goes too. On a PC a used server so stands at 185 to 235 MB in place of
// 205 to 290, and the northern grid beside its copy reaches 830 in place of 886; with two processors, as the server has, 872 in place of 923.
const sessions = await holdSessions({
  definitions, rights: await rightsOnDisk(data, tell), today: Date.now, code, files: filesIn(folders), programs, stamps: await stampsOf(resolve(source, '../../../DEPLOYMENT.json'), tell), limits: here, tell, logs: session => logLinesOnDisk(join(lines, session), tell),
  free: async () => { const disk = await statfs(data); return disk.bavail * disk.bsize },
  // For no time at all: whatever has come over the network and is due by now has its turn first, and no thousandth of a second is waited.
  now, memory: async () => process.memoryUsage().rss + await programs.memory() + await own.memory(), collects: isEmpty => { if (isEmpty) Bun.shrink(); Bun.gc(true) }, after: (seconds, does) => { if (seconds === 0) { const next = setImmediate(does); return () => clearImmediate(next) } const waits = setTimeout(does, seconds * 1000); return () => clearTimeout(waits) },
})
await sessions.sweep()
const proofs = await checkingKey(key)
const server = serve({ sessions, whoIs: request => whoIs(request, proofs, Date.now()), host: said.host, port, request: sessionLimits.request, answer: sessionLimits.answer ?? Infinity, behind: limits.behind, answerTakes: limits.answerTakes, tell, map: mapFilesIn(mapRootFromEnv()) })
const ticks = setInterval(() => void sessions.tick(), 100), sweeps = setInterval(() => void sessions.sweep().catch(failure => tell(`the sweep failed: ${String(failure)}`)), 3_600_000)
tell(`sessions at http://${said.host}:${server.port}${MESSAGES}; ${definitions.names('').length} definitions; code of engines: ${Object.keys(code).join(', ') || 'none'}`)
// Code of an engine that fails beside what it was called for, such as in a timer of its own, is told and ends no session.
for (const failed of ['uncaughtException', 'unhandledRejection']) process.on(failed, failure => tell(`something failed that nothing waited for: ${failure instanceof Error ? failure.stack : String(failure)}`))

const stop = async (): Promise<void> => {
  clearInterval(ticks), clearInterval(sweeps)
  // Nobody new is let in, every session rests, and what was open is told so before its socket closes.
  void server.stop()
  await sessions.stop()
  await server.stop(true)
  work.end()
  process.exit(0)
}
process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())
