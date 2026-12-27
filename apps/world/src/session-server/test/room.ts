// What the tests of the server share: a room with a lamp and two desks, no engine in it, and a server that holds its sessions, on a
// folder of its own. Real time is a number the test moves.

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Answer, Data, Definition, Named } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { definitionsBeside, engineCodeIn, filesIn } from '../engine-code.ts'
import { checkingKey, whoIs } from '../let-in.ts'
import { SERVER_LIMITS, SESSION_LIMITS, type ServerLimits } from '../limits.ts'
import { MESSAGES, serve } from '../server.ts'
import { type Agent, holdSessions } from '../sessions.ts'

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
]
export const one: Agent = { name: 'one', sort: 'person' }, two: Agent = { name: 'two', sort: 'person' }, ada: Agent = { name: 'ada', sort: 'ai', for: 'one' }

const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
export const CHECKING = (await crypto.subtle.exportKey('jwk', pair.publicKey)).x!
/** A proof, as whoever lets agents in makes it. */
export const proofOf = async (agent: object, until = Date.now() + 3_600_000): Promise<string> => {
  const said = Buffer.from(JSON.stringify({ ...agent, until })).toString('base64url')
  return `Bearer ${said}.${Buffer.from(await crypto.subtle.sign('Ed25519', pair.privateKey, Buffer.from(said))).toString('base64url')}`
}

export const temporary = async (): Promise<{ readonly folder: string; readonly write: (path: string, text: string) => Promise<unknown>; readonly clean: () => Promise<void> }> => {
  const folder = await mkdtemp(join(tmpdir(), 'session-server-'))
  return { folder, write: (path, text) => Bun.write(join(folder, path), text), clean: () => rm(folder, { recursive: true, force: true }) }
}
const count = 'export const engine = () => ({ compute: (to, read) => ({ variables: { [read.engine]: { counted: to } } }) })'

/** The folder in which the engines and the scenarios of this app lie. */
export const REAL = join(import.meta.dir, '../..')
/** A server on `folder`, with the room, or with what lies in `source`. Started again on the same folder it finds what the one before it wrote. The port is the one LEITBILD_TEST_PORT says, or any that is free. */
export const start = async (folder: string, limits: Partial<ServerLimits> = {}, source?: string) => {
  let real = 0
  const said = join(folder, 'said'), engines = join(source ?? folder, 'engines'), told: string[] = [], tell = (words: string): void => void told.push(words)
  if (source === undefined) {
    await Promise.all(room.map(each => Bun.write(join(said, `${each.name}.json`), JSON.stringify(each))))
    await Bun.write(join(engines, 'count', 'engine.ts'), count)
  }
  await mkdir(join(folder, 'data'), { recursive: true })
  const code = await engineCodeIn(engines), definitions = await definitionsOnDisk(join(folder, 'data'), source === undefined ? [said] : definitionsBeside(source, code))
  const key = await checkingKey(CHECKING), sessions = await holdSessions({
    definitions, code, files: filesIn([engines]), sessionLimits: SESSION_LIMITS, limits: { ...SERVER_LIMITS, ...limits }, now: () => real, tell,
    after: (seconds, does) => { const waits = setTimeout(does, seconds * 1000); return () => clearTimeout(waits) },
  })
  const server = serve({ sessions, whoIs: request => whoIs(request, key), host: '127.0.0.1', port: Number(process.env.LEITBILD_TEST_PORT ?? 0), request: 20_000, behind: 1_000_000, tell })
  const at = `127.0.0.1:${server.port}${MESSAGES}`
  return {
    definitions, sessions, told, at,
    send: async (agent: Agent, message: Named<Data>): Promise<Answer> => {
      const back = await fetch(`http://${at}`, { method: 'POST', headers: { authorization: await proofOf(agent), 'content-type': 'application/json' }, body: JSON.stringify(message) })
      return await back.json() as Answer
    },
    /** A socket for one look or request that stays open: `next` gives the answers one after the other. */
    socket: async (agent: Agent) => {
      const socket = new WebSocket(`ws://${at}`, { headers: { authorization: await proofOf(agent) } } as never), come: Answer[] = [], waits: ((answer: Answer) => void)[] = []
      socket.onmessage = ({ data }) => { const answer = JSON.parse(String(data)) as Answer, wait = waits.shift(); if (wait === undefined) come.push(answer); else wait(answer) }
      await new Promise((opened, failed) => { socket.onopen = opened, socket.onerror = failed })
      return {
        send: (message: Named<Data>): void => socket.send(JSON.stringify(message)),
        next: (): Promise<Answer> => { const answer = come.shift(); return answer === undefined ? new Promise(wait => waits.push(wait)) : Promise.resolve(answer) },
        /** Closed, and the server has seen it. */
        close: async (): Promise<void> => {
          const others = server.pendingWebSockets - 1
          await new Promise(closed => { socket.onclose = closed, socket.close() })
          while (server.pendingWebSockets > others) await Bun.sleep(1)
        },
      }
    },
    /** Real seconds pass, in ticks as the program's. */
    pass: async (seconds: number): Promise<void> => { for (let i = 0; i < Math.round(seconds * 10); i += 1) { real += 0.1; await sessions.tick() } },
    close: async (): Promise<void> => { await sessions.stop(); await server.stop(true) },
  }
}
export type Running = Awaited<ReturnType<typeof start>>
