// What the tests of the server share: a room with a lamp and two desks, no engine in it, and a server that holds its sessions, on a
// folder of its own. Real time is a number the test moves.

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Answer, type Data, type Definition, type Named, type Proven, makeProof, whoIs } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { definitionsBeside, engineCodeIn, filesIn } from '../engine-code.ts'
import { SERVER_LIMITS, SESSION_LIMITS, type ServerLimits } from '../limits.ts'
import { limitsHere } from '../limits-told.ts'
import { logLinesOnDisk } from '../log-lines.ts'
import { onFiles } from '../on-files.ts'
import { ownProgramsIn } from '../own-programs.ts'
import { programsIn } from '../programs.ts'
import { rightsOnDisk } from '../rights-on-disk.ts'
import { MESSAGES, serve } from '../server.ts'
import { holdSessions } from '../sessions.ts'

const definition = (name: string, means: string, more: object): Definition => ({ form: 'definition/1', name, means, ...more })
export const room: readonly Definition[] = [
  definition('try/lamp', 'A lamp.', { parameters: { bright: { is: 40, limits: [0, 100], means: 'how bright it is' } } }),
  definition('try/desk', 'The desk of whoever leads.', { role: { for: ['person'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('try/chair', 'A chair for an AI that watches the lamp.', { role: { for: ['ai'], sees: ['lamp'] } }),
  definition('try/room', 'A room with a lamp.', {
    session: { 'when left': { it: 'rests', after: 2 } }, contains: { lamp: { of: 'try/lamp' }, desk: { of: 'try/desk' }, chair: { of: 'try/chair' } },
  }),
  definition('try/count', 'It counts the time.', { engine: { code: 'count', moves: [] }, variables: { counted: { is: 0, means: 'the time it has computed to' } } }),
  definition('try/engine room', 'A room with an engine whose code counts.', { contains: { count: { of: 'try/count' }, desk: { of: 'try/desk' } } }),
  definition('try/slow', 'It takes so many real seconds each time it computes.', {
    engine: { code: 'slow', moves: [] }, variables: { counted: { is: 0, means: 'the time it has computed to' } },
    parameters: { seconds: { is: 0, means: 'how long it takes' }, holds: { is: false, means: 'whether it works all that time and lets nothing else run, or waits' } },
  }),
  definition('try/apart', 'The slow engine, in a worker of its own.', { of: 'try/slow', engine: { code: 'apart', moves: [] } }),
  definition('try/apart room', 'A room with a slow engine in a worker, and a fast one.', { contains: { slow: { of: 'try/apart' }, count: { of: 'try/count' }, desk: { of: 'try/desk' } } }),
  definition('try/slow room', 'A room with a slow engine and a fast one.', { contains: { slow: { of: 'try/slow' }, count: { of: 'try/count' }, desk: { of: 'try/desk' } } }),
]
export const one: Proven = { name: 'one', sort: 'person' }, two: Proven = { name: 'two', sort: 'person' }, ada: Proven = { name: 'ada', sort: 'ai', for: 'one' }

const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
/** The key proofs are checked with, as the program is given it. */
export const checkingText: Promise<string> = crypto.subtle.exportKey('jwk', pair.publicKey).then(({ x }) => x!)
/** A proof of the agent, as whoever lets agents in makes it and sends it on. */
export const proofOf = async (agent: Proven, until = Date.now() + 60_000): Promise<string> => `Bearer ${await makeProof(agent, until, pair.privateKey)}`

export const temporary = async (): Promise<{ readonly folder: string; readonly write: (path: string, text: string) => Promise<unknown>; readonly clean: () => Promise<void> }> => {
  const folder = await mkdtemp(join(tmpdir(), 'session-server-'))
  return { folder, write: (path, text) => Bun.write(join(folder, path), text), clean: () => rm(folder, { recursive: true, force: true }) }
}
const count = 'export const engine = () => ({ compute: (to, read) => ({ variables: { [read.engine]: { counted: to } } }) })'
const slow = `export const engine = () => ({ compute: async (to, read) => {
  const { seconds, holds } = read.component(read.engine).parameters, until = performance.now() + seconds * 1000
  if (holds) { while (performance.now() < until) { /* it works */ } } else await Bun.sleep(seconds * 1000)
  return { variables: { [read.engine]: { counted: to } } }
} })`

/** The folder in which the engines and the scenarios of this app lie. */
export const REAL = join(import.meta.dir, '../..')
/** `clock`: real time runs by itself, as in the program. A server on `folder`, with the room, or with what lies in `source`. Started again on the same folder it finds what the one before it wrote. `programs`: where programs lie, and `asks`, what says their memory in place of the system. `release`: the name of the release it says it runs from. The port is the one LEITBILD_TEST_PORT says, or any that is free. */
export const start = async (folder: string, limits: Partial<ServerLimits> = {}, source?: string, clock = false, memory = (): number => 0, programs?: string, asks?: Parameters<typeof programsIn>[3], release: string | undefined = 'try-1', free = async (): Promise<number> => Infinity) => {
  let real = 0, most = Infinity, later = 0
  const said = join(folder, 'said'), engines = join(source ?? folder, 'engines'), told: string[] = [], collected: number[] = [], wasEmpty: boolean[] = [], tell = (words: string): void => void told.push(words)
  if (source === undefined) {
    await Promise.all(room.map(each => Bun.write(join(said, `${each.name}.json`), JSON.stringify(each))))
    await Bun.write(join(engines, 'count', 'engine.ts'), count)
    await Bun.write(join(engines, 'slow', 'engine.ts'), slow)
    await Bun.write(join(engines, 'apart', 'engine.ts'), slow)
    await Bun.write(join(engines, 'apart', 'in-a-worker.md'), 'It works long.')
  }
  await mkdir(join(folder, 'data'), { recursive: true })
  // A start counts nothing here unless a test says so: the memory in use is a number the test sets.
  const all = { ...SERVER_LIMITS, startCounts: { any: 0, component: 0, worker: 0, listed: 0 }, measured: {}, empty: 0, together: [], ...limits }, work = onFiles({ folders: [engines], has: all.filesHave, held: all.filesHeld, letGo: all.filesLetGo, tell }), own = ownProgramsIn(all, () => performance.now() / 1000)
  // The engines of this app have in a worker what the server gives them: the traffic takes seconds to start.
  const code = await engineCodeIn(engines, { engineHas: limits.engineHas === undefined && source === undefined ? 3 : all.engineHas + 1, engineHasToBegin: all.engineHasToBegin + 1 }, tell, work, own), definitions = await definitionsOnDisk(join(folder, 'data'), source === undefined ? [said] : definitionsBeside(source, code), tell, all.fileBytes)
  const held = programsIn(programs, tell, all, asks)
  const rights = await rightsOnDisk(join(folder, 'data'), tell)
  const sessions = await holdSessions({
    definitions, rights, today: () => Date.now() + later, code, files: filesIn([engines]), programs: held, logs: name => logLinesOnDisk(join(folder, 'lines', name), tell), limits: await limitsHere(join(folder, 'data'), all, SESSION_LIMITS), free, stamps: { now: () => `${new Date().toISOString().slice(0, 19)}Z`, ...(release === undefined ? {} : { release }) }, now: () => (clock ? performance.now() / 1000 : real), memory: async () => memory() + await held.memory() + await own.memory(), collects: isEmpty => { collected.push(Math.round(real)); wasEmpty.push(isEmpty) }, tell,
    after: (seconds, does) => { const waits = setTimeout(does, Math.min(seconds, most) * 1000); return () => clearTimeout(waits) },
  })
  const server = serve({ sessions, whoIs: request => whoIs(request, pair.publicKey, Date.now()), host: '127.0.0.1', port: Number(process.env.LEITBILD_TEST_PORT ?? 0), request: 20_000, answer: 100_000, behind: 1_000_000, answerTakes: all.answerTakes, tell, map: async ({ url }) => new Response(new URL(url).pathname) })
  const ticks = clock ? setInterval(() => void sessions.tick(), 100) : undefined
  const at = `127.0.0.1:${server.port}${MESSAGES}`
  return {
    definitions, rights, sessions, told, at, work, held, own,
    /** The real seconds at which the server collected, one after the other. */
    collected,
    /** Of each of them, whether no session was held then. */
    wasEmpty,
    /** So many real seconds later by the calendar, with nothing passing in any session. */
    later: (seconds: number): void => { later += seconds * 1000 },
    /** From now on what is not done is given up after so many real seconds, whatever the limit says: for a test that has all it needs and waits for what never comes. */
    giveUpAfter: (seconds: number): void => { most = seconds },
    send: async (agent: Proven, message: Named<Data>): Promise<Answer> => {
      const back = await fetch(`http://${at}`, { method: 'POST', headers: { authorization: await proofOf(agent), 'content-type': 'application/json' }, body: JSON.stringify(message) })
      return await back.json() as Answer
    },
    /** A socket for one look or request that stays open: `next` gives the answers one after the other. `more`: headers. */
    socket: async (agent: Proven, more: Readonly<Record<string, string>> = {}) => {
      const socket = new WebSocket(`ws://${at}`, { headers: { authorization: await proofOf(agent), ...more } } as never), come: Answer[] = [], waits: ((answer: Answer) => void)[] = []
      socket.onmessage = ({ data }) => { const answer = JSON.parse(String(data)) as Answer, wait = waits.shift(); if (wait === undefined) come.push(answer); else wait(answer) }
      await new Promise((opened, failed) => { socket.onopen = opened, socket.onerror = failed })
      return {
        send: (message: Named<Data>): void => socket.send(JSON.stringify(message)),
        /** Of a socket that passes on: the last answer went on. */
        wentOn: (): void => socket.send(''),
        next: (): Promise<Answer> => { const answer = come.shift(); return answer === undefined ? new Promise(wait => waits.push(wait)) : Promise.resolve(answer) },
        /** Closed, and the server has seen it. */
        close: async (): Promise<void> => {
          const others = server.pendingWebSockets - 1
          await new Promise(closed => { socket.onclose = closed, socket.close() })
          while (server.pendingWebSockets > others) await Bun.sleep(1)
        },
      }
    },
    /** Real seconds pass, in ticks as the program's; or in longer ones, as where the engines are slow. */
    pass: async (seconds: number, tick = 0.1): Promise<void> => { for (let i = 0; i < Math.round(seconds / tick); i += 1) { real += tick; await sessions.tick() } },
    close: async (): Promise<void> => { clearInterval(ticks); await sessions.stop(); await server.stop(true); work.end() },
  }
}
export type Running = Awaited<ReturnType<typeof start>>
