// What the tests of the three engines here share: a small region with parts that have power, a frequency and a status, the code
// that moves them, and the definitions as they lie on disk.
import { type Data, type Definitions, type EngineCode, type Named, definitionsInMemory, startSession } from '@leitbild/scenario'
import { engine as guide } from './guide/engine.ts'
import { engine as log } from './log/engine.ts'
import { engine as moment } from './moment/engine.ts'

export type Said = { readonly [name: string]: unknown }
export const define = (name: string, means: string, more: Said): Said => ({ form: 'definition/1', name, means, ...more })
const folder = Bun.fileURLToPath(new URL('.', import.meta.url))
export const onDisk: readonly unknown[] = await Promise.all([...new Bun.Glob('{log,moment,guide}/definitions/*.json').scanSync({ cwd: folder })].sort().map(file => Bun.file(`${folder}${file}`).json()))

/** Moves parts: `trip` lowers the frequency, and it comes back by 0.02 each second. */
const region: EngineCode = () => ({
  compute: (to, read) => ({
    variables: Object.fromEntries(read.moves.flatMap(name => {
      const is = read.component(name)!.variables.frequency as number
      return is < 50 && to > read.computedTo ? [[name, { frequency: Math.min(50, Math.round((is + 0.02 * (to - read.computedTo)) * 1e6) / 1e6) }]] : []
    })),
  }),
  carryOut: ({ component, action, with: sent }, read) => {
    if (action === 'close' && read.component(component)!.variables.powered === true) return { done: false, why: 'it is closed' }
    const gave: Named<Named<Data>> = { open: { powered: false }, close: { powered: true }, trip: { frequency: 49.5 }, arrive: { status: 'at its task' }, say: { status: sent.words ?? '' } }
    return { done: true, variables: { [component]: gave[action]! } }
  },
})
const parts: readonly Said[] = [
  define('try/part', 'A part of the region.', {
    variables: { powered: { is: true, means: 'whether it has power' }, frequency: { is: 50, unit: 'Hz', means: 'its frequency' }, status: { is: 'waits', means: 'what it does, or what was last said' } },
    actions: {
      open: { means: 'take its power' }, close: { means: 'give it power' }, trip: { means: 'lower its frequency' }, arrive: { means: 'be at its task' },
      say: { means: 'say something', with: { words: { sort: 'text', means: 'what is said' } } },
    },
  }),
  define('try/region', 'Moves the parts beside it.', { engine: { code: 'region', moves: ['try/part'] } }),
  define('try/desk', 'A desk for whoever is led.', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
]
/** Starts a session of a scenario that contains `contains`, a region and three roles. A person has taken "/learner" where
 *  somebody is led; an AI has taken "/assistant". */
export const start = async (contains: Said, { more = [], led = true, says = {}, code = {} }: { more?: readonly Said[]; led?: boolean; says?: Said; code?: Named<EngineCode> } = {}) => {
  const scenario = define('try/scenario', 'A scenario for a test.', {
    session: { 'when left': { it: 'runs on' }, ...says },
    contains: { region: { of: 'try/region' }, desk: { of: 'tools/desk' }, learner: { of: 'try/desk' }, assistant: { of: 'try/desk' }, ...contains },
  })
  return begin(definitionsInMemory([...onDisk, ...parts, ...more, scenario]), 'try/scenario', led, code)
}
/** Starts a session of a scenario that lies among the definitions: also of one that was kept. */
export const begin = async (definitions: Definitions, scenario: string, led = true, code: Named<EngineCode> = {}) => {
  const { answer, session } = await startSession({ definitions, code: { region, guide, log, moment, ...code }, name: 'try-1', by: 'person one', scenario })
  if (session === undefined) throw new Error('why' in answer ? answer.why : 'it did not start')
  await session.request('ai ada', { component: '/assistant', action: 'take' })
  if (led) await session.request('person one', { component: '/learner', action: 'take' })
  /** A component as a look tells it, with its lines. */
  const look = (component: string) => session.look('ai ada', { from: '/assistant', component }) as Promise<{ seen?: { variables?: Named<Data>; engine?: Named<Data> }; written?: readonly Named<Data>[]; faults?: unknown }>
  return {
    definitions, session, look,
    /** The variables of a component. */
    at: async (component: string): Promise<Named<Data>> => (await look(component)).seen?.variables ?? {},
    act: (component: string, action: string, sent?: Named<Data>) => session.request('person one', { from: '/learner', component, action, ...(sent === undefined ? {} : { with: sent }) }),
  }
}
/** Whether a session carries out an action yet that a test needs: the test runs by itself once it does. */
export const carriesOut = async (action: string, sent: Said): Promise<boolean> => {
  const { session } = await start({})
  const answer = await session.request('person one', { from: '/learner', component: '/', action, with: sent as never })
  return !('why' in answer && answer.why.startsWith('Not carried out yet'))
}
