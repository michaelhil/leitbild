// What the tests of the dispatch share: every definition people wrote, small scenarios, and a session of one with the engines that move in it.
import { type Data, type Definition, definitionsInMemory, type EngineCode, type Named, startSession, type Use } from '@leitbild/scenario'
import { join } from 'node:path'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import { writtenByPeople } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as moment } from '../../moment/engine.ts'
import { engine as net } from '../../net/engine.ts'
import { engine as weather } from '../../weather/engine.ts'
import { dispatchOver } from '../engine.ts'

const SRC = join(import.meta.dir, '../../..')
export const people = await writtenByPeople([join(SRC, 'scenarios'), ...['dispatch', 'guide', 'moment', 'net', 'weather', 'log', 'fire', 'traffic', 'rail'].map(name => join(SRC, 'engines', name, 'definitions'))])
export const engine = dispatchOver(createDirectRoutingAdapter())
export const code: Named<EngineCode> = { dispatch: engine, guide, moment, net, weather }
export const PRIORITIES = { list: [{ id: 'P1', label: 'Urgent', code: 'P1' }, { id: 'P2', label: 'Routine', code: 'P2' }] }

/** The kinds of load that the sites of the library receive. */
export const LOADS: Named<Data> = Object.fromEntries([['acute', 'Acute'], ['urgent', 'Urgent'], ['routine', 'Routine']].map(([id, label]) => [id!, { label: label!, code: label!, noun: { one: 'patient', other: 'patients' } }]))
/** A scenario of its own around a dispatch: components that lie beside it, and what the dispatch says. */
export const scenario = (contains: Named<Use>, dispatch: Named<Data> = {}, role: Use['role'] = {}): Definition => ({
  form: 'definition/1', name: 'tried', means: 'Units and calls.', at: { lon: 11.38, lat: 59.13 }, session: { time: 0, speed: 1 },
  contains: { desk: { of: 'people/desk', role }, 'engine-desk': { of: 'tools/desk' }, dispatch: { of: 'dispatch/dispatch', parameters: { priorities: PRIORITIES, ...dispatch } }, channel: { of: 'talk/radio' }, ...contains },
} as Definition)

export const definitions = (...own: readonly Definition[]) => definitionsInMemory([...people.values(), ...own])
export const start = async (said: Definition | string, from = '/desk', engines: Named<EngineCode> = code) => {
  const { answer, session } = await startSession({ definitions: typeof said === 'string' ? definitions() : definitions(said), code: engines, name: 'one', by: 'person one', scenario: typeof said === 'string' ? said : said.name })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const take = (role: string, by = 'person one') => session.request(by, { component: role, action: 'take' })
  const act = (component: string, action: string, sent?: Named<Data>, role = from, by = 'person one') => session.request(by, { from: role, component, action, ...(sent && { with: sent }) })
  const look = async (component: string, role = from, by = 'person one') => await session.look(by, { from: role, component }) as { readonly done: boolean; readonly seen?: { readonly variables?: Named<Data> }; readonly faults?: readonly { readonly component: string; readonly why: string }[] }
  const at = async (component: string, role = from, by = 'person one'): Promise<Named<Data>> => (await look(component, role, by)).seen?.variables ?? {}
  const taken = await take(from)
  if (!taken.done) throw new Error(JSON.stringify(taken))
  // Nobody looks while a test lets time pass, and the session goes on.
  const runs = await act('/', 'set', { session: { speed: 1, 'when left': { it: 'runs on' } } })
  if (!runs.done) throw new Error(JSON.stringify(runs))
  return { session, take, act, look, at }
}
