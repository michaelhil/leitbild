// What the tests of this engine share: the definitions as they lie on disk, and a session of a scenario with somebody in the role that
// sees all of it.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Data, type EngineCode, type Named, startSession } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as log } from '../../log/engine.ts'
import { engine as moment } from '../../moment/engine.ts'
import { engine as proposals } from '../../proposals/engine.ts'
import { engine as grid } from '../engine.ts'

const ENGINES = join(import.meta.dir, '../..'), SCENARIOS = join(ENGINES, '../scenarios')
export const CODE: Named<EngineCode> = { grid, guide, log, moment, proposals }
/** The definitions people wrote, with a folder of its own for what is kept. `close` takes that away. */
export const onDisk = async () => {
  const data = await mkdtemp(join(tmpdir(), 'grid-')), folders = [SCENARIOS, ...['grid', 'guide', 'log', 'moment', 'proposals'].map(name => join(ENGINES, name, 'definitions'))]
  return { data, definitions: await definitionsOnDisk(data, folders), close: () => rm(data, { recursive: true, force: true }) }
}
/** The same definitions, with what a scenario has coming later coming after 10 seconds: what is steady until then is not run through. */
export const sooner = (definitions: Definitions, scenario: string): Definitions => ({ ...definitions, read: async name => {
  const one = await definitions.read(name), moments = one?.contains?.moments
  if (one?.name.split('#')[0] !== scenario || !moments) return one
  const contains = Object.fromEntries(Object.entries(moments.contains ?? {}).map(([name, moment]) => [name, moment && Number(moment.parameters?.time) > 0 ? { ...moment, parameters: { ...moment.parameters, time: 10 } } : moment]))
  return { ...one, contains: { ...one.contains, moments: { ...moments, contains } } }
} })
/** The same definitions, with a scenario that begins at the hour of the highest demand: some lines then carry more than they may, and alarms stand. */
export const atThePeak = (definitions: Definitions, scenario: string): Definitions => ({ ...definitions, read: async name => {
  const one = await definitions.read(name)
  return one?.name.split('#')[0] === scenario ? { ...one, session: { ...one.session, date: '2026-01-12T07:00:00.000Z' } } : one
} })
type Definitions = Awaited<ReturnType<typeof onDisk>>['definitions']
export const start = async (definitions: Definitions, scenario: string, code = CODE) => {
  const { answer, session } = await startSession({ definitions, code, name: 'one', by: 'person one', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const from = (await definitions.read(scenario))?.contains?.instructor ? '/instructor' : '/desk'
  const taken = await session.request('person one', { component: from, action: 'take' })
  if (!taken.done) throw new Error(taken.why)
  const look = (component: string, since?: number) => session.look('person one', { from, component, ...(since === undefined ? {} : { since }) }) as Promise<{ done: boolean; seen?: { variables?: Named<Data>; contains?: Named<Named<Data>> }; written?: readonly Named<Data>[]; faults?: readonly Named<Data>[]; cut?: Data }>
  return {
    session, answer, from, look,
    at: async (component: string): Promise<Named<Data>> => (await look(component)).seen?.variables ?? {},
    act: (component: string, action: string, sent?: Named<Data>, more: object = {}) => session.request('person one', { from, component, action, ...(sent ? { with: sent } : {}), ...more }),
    pass: async (seconds: number) => { for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await look(from) } },
  }
}
