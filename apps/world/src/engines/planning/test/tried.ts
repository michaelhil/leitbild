// What the tests of planning share: a session in memory with its solver, which works in programs of its own as it does in service, and
// a plant that is made up, of which only the two pumps the schedule names are read.
import { join } from 'node:path'
import { solverForEngine } from '@leitbild/schedule'
import { type Answer, type Data, type EngineCode, type Named, definitionsInMemory, startSession } from '@leitbild/scenario'
import { writtenByPeople } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { planningOver } from '../engine.ts'
import type { Asked, Solver } from '../solver.ts'

const WORLD = join(import.meta.dir, '../../..')
export const definitions = definitionsInMemory([...(await writtenByPeople([join(WORLD, 'scenarios'), ...['guide', 'log', 'moment', 'plant', 'grid', 'planning'].map(name => join(WORLD, 'engines', name, 'definitions'))])).values()])
export const still: EngineCode = () => ({ compute: () => ({}) })

let sessions = 0
/** `other`: the code of the schedule, in place of the one that says what was asked of its solver. */
export const begin = async (scenario = 'nuclear-maintenance-planning', other?: EngineCode) => {
  const pumps = { runs: true }, asked: Asked[] = [], solver = { ended: false }
  const plant: EngineCode = () => ({ compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.filter(name => /\/(service-water|component-cooling-water)-pump-b$/.test(name)).map(name => [name, { running: pumps.runs }])) }) })
  /** The solver itself, and what was asked of it. */
  const planning = planningOver((): Solver => {
    const real = solverForEngine()
    return { ...real, workOut: sent => { asked.push(sent); return real.workOut(sent) }, end: async () => { await real.end(); solver.ended = true } }
  })
  const { session, answer } = await startSession({ definitions, code: { guide, log: still, plant, planning: other ?? planning }, name: `planning-${++sessions}`, by: 'person one', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const act = (component: string, action: string, sent?: Named<Data>, more: object = {}): Promise<Answer> => session.request('person one', { from: '/desk', component, action, ...(sent && { with: sent }), ...more })
  const seen = async (component: string): Promise<Named<Data>> => (await session.look('person one', { from: '/desk', component }) as unknown as { seen: { variables: Named<Data> } }).seen.variables
  await session.request('person one', { component: '/desk', action: 'take' })
  return { session, answer, act, seen, pumps, asked, solver, options: async () => Object.keys((await session.look('person one', { from: '/desk', component: '/schedule' }) as unknown as { seen: { contains: object } }).seen.contains).filter(name => name.startsWith('option')).sort(),
    ai: async (component: string, action: string, sent?: Named<Data>) => session.request({ agent: 'ai ada', for: 'one' }, { from: '/ai-desk', component, action, ...(sent && { with: sent }) }) }
}
