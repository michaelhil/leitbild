// What the tests of this engine share: every definition as the server has them, and a session of a unit with somebody at the desk.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Data, type Definition, type EngineCode, type Named, startSession } from '@leitbild/scenario'
import { filesIn } from '../../../session-server/engine-code.ts'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as log } from '../../log/engine.ts'
import { engine as moment } from '../../moment/engine.ts'
import { engine as procedure } from '../../procedure/engine.ts'
import { engine as leadPlant } from '../engine.ts'

const source = join(import.meta.dir, '../../..')
const folders = [join(source, 'scenarios'), ...new Set([...new Bun.Glob('*/definitions/**/*.json').scanSync(join(source, 'engines'))].map(file => join(source, 'engines', file.split(/[\\/]/)[0]!, 'definitions')))]
export const code = { guide, log, moment, procedure, 'lead-plant': leadPlant }
export const files = filesIn([join(source, 'engines')])
const form = 'definition/1' as const

/** One unit at full power, a desk that sees and requests everything, and what can happen to the unit, beside it. */
export const alone: Definition = {
  form, name: 'tools/one lead unit', means: 'One lead-cooled unit, a desk, and what can happen to the unit.',
  contains: { desk: { of: 'people/desk' }, unit: { of: 'lead-plant/unit' }, events: { of: 'lead-plant/events' } },
}
/** The same three days after a trip by hand. */
export const thirdDay: Definition = {
  form, name: 'tools/lead unit on its third day', means: 'One lead-cooled unit, three days after a trip, and a desk.',
  contains: { desk: { of: 'people/desk' }, unit: { of: 'lead-plant/unit', parameters: { start: 'third-day' } }, events: { of: 'lead-plant/events' } },
}
/** A unit with a crew that sees the unit and nothing else, and an instructor who sees all of it. */
export const exercise: Definition = {
  form, name: 'tools/lead unit with a crew', means: 'One lead-cooled unit, a crew at its desk, and an instructor.',
  contains: {
    crew: { of: 'people/desk', role: { sees: ['unit'], requests: ['unit'], changes: ['unit/procedures'] } },
    instructor: { of: 'people/desk', role: { for: ['person'] } },
    unit: { of: 'lead-plant/unit' }, events: { of: 'lead-plant/events' },
  },
}

export const store = async (...more: readonly Definition[]) => {
  const data = await mkdtemp(join(tmpdir(), 'lead-plant-')), definitions = await definitionsOnDisk(data, folders)
  const own = new Map(more.map(one => [one.name, { ...one, name: `${one.name}#1` }]))
  return {
    definitions: { ...definitions, read: async (name: string) => own.get(name.split('#')[0]!) ?? await definitions.read(name) },
    clear: () => rm(data, { recursive: true, force: true }),
  }
}
type Looked = { done: boolean; seen: { variables: Named<Data>; parameters?: Named<Data>; 'may be requested'?: string[]; contains?: Named<unknown> }; faults?: { component: string; why: string }[] }
/** `step`: how many seconds the session goes on at a time. The plant computes each of them all the same; hours of it take half as long with 8. */
export const start = async (definitions: Awaited<ReturnType<typeof store>>['definitions'], scenario = alone.name, name = 'try-1', desk = '/desk', more: Named<EngineCode> = {}, step = 1) => {
  const { answer, session } = await startSession({ definitions, code: { ...code, ...more }, files, name, by: 'person one', scenario, step })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const took = await session.request('person one', { component: desk, action: 'take' })
  if (!took.done) throw new Error(took.why)
  /** Somebody at one of the desks: what they see and what they request. */
  const at = (role: string, by = 'person one') => {
    const look = (component: string) => session.look(by, { from: role, component }) as unknown as Promise<Looked>
    return {
      look, variables: async (component: string) => (await look(component)).seen.variables,
      act: (component: string, action: string, sent?: Named<Data>, tried?: true) => session.request(by, { from: role, component, action, ...(sent && { with: sent }), ...(tried && { tried }) }),
    }
  }
  const first = at(desk)
  /** Time passes with somebody looking, so that the session does not rest. */
  const pass = async (seconds: number): Promise<void> => { for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await first.look(desk) } }
  return { session, answer, at, pass, ...first }
}
