// What the tests of this engine share: every definition as the server has them, and a session of a unit with somebody at the desk.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Data, type Definition, type EngineCode, type Named, startSession } from '@leitbild/scenario'
import type { filesIn } from '../../../session-server/engine-code.ts'
import { definitionsOnDisk, writtenByPeople } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as log } from '../../log/engine.ts'
import { engine as moment } from '../../moment/engine.ts'
import { engine as plant } from '../engine.ts'

const source = join(import.meta.dir, '../../..')
const folders = [join(source, 'scenarios'), ...new Set([...new Bun.Glob('*/definitions/**/*.json').scanSync(join(source, 'engines'))].map(file => join(source, 'engines', file.split(/[\\/]/)[0]!, 'definitions')))]
export const code = { guide, log, moment, plant }
/** A bay of a grid that has power or has none, as the test wishes. */
export const joined: Definition = {
  form: 'definition/1', name: 'tools/joined unit', means: 'A unit and a grid it is joined to.',
  contains: { desk: { of: 'people/desk' }, unit: { of: 'plant/unit', contains: { bay: { connected: ['../mast/bay'] } } }, mast: { of: 'tools/mast', contains: { bay: { of: 'grid/bay' } } } },
}
export const mast: Definition = { form: 'definition/1', name: 'tools/mast', means: 'A grid of one bay.', engine: { code: 'mast', moves: ['grid/bay'] } }
export const people = await writtenByPeople(folders)

/** One unit and a desk, and nothing else. */
export const alone: Definition = {
  form: 'definition/1', name: 'tools/one unit', means: 'One unit and a desk.',
  contains: { desk: { of: 'people/desk' }, unit: { of: 'plant/unit' } },
}
export const store = async (...more: readonly Definition[]) => {
  const data = await mkdtemp(join(tmpdir(), 'plant-')), definitions = await definitionsOnDisk(data, folders)
  const own = new Map(more.map(one => [one.name, { ...one, name: `${one.name}#1` }]))
  return {
    definitions: { ...definitions, read: async (name: string) => own.get(name.split('#')[0]!) ?? await definitions.read(name) },
    clear: () => rm(data, { recursive: true, force: true }),
  }
}
export const start = async (definitions: Awaited<ReturnType<typeof store>>['definitions'], scenario = alone.name, name = 'try-1', desk = '/desk', more: Named<EngineCode> = {}, files?: ReturnType<typeof filesIn>) => {
  const { answer, session } = await startSession({ definitions, code: { ...code, ...more }, name, by: 'person one', scenario, ...(files && { files }) })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const took = await session.request('person one', { component: desk, action: 'take' })
  if (!took.done) throw new Error(took.why)
  const look = (component: string) => session.look('person one', { from: desk, component }) as unknown as Promise<{ done: boolean; seen: { variables: Named<Data>; 'may be requested': string[]; contains: Named<unknown> }; faults?: { component: string; why: string }[] }>
  const act = (component: string, action: string, sent?: Named<Data>, tried?: true) => session.request('person one', { from: desk, component, action, ...(sent && { with: sent }), ...(tried && { tried }) })
  /** Time passes with somebody looking, so that the session does not rest. */
  const pass = async (seconds: number): Promise<void> => { for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await look(desk) } }
  return { session, answer, look, act, pass, at: async (component: string) => (await look(component)).seen.variables }
}
