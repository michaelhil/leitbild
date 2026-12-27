// What the tests of this engine share: its definitions as they lie on disk, the prepared scenario without its guide, and a session of it.
import { type Data, type Definitions, definitionsInMemory, type Named, startSession, type Use } from '@leitbild/scenario'
import prepared from '../../../scenarios/norway-situation-monitor.json' with { type: 'json' }
import { monitorOver, type Outside } from '../engine.ts'

const folder = Bun.fileURLToPath(new URL('../definitions/', import.meta.url)), here = Bun.fileURLToPath(new URL('../../../scenarios/', import.meta.url))
const files = [...new Bun.Glob('**/*.json').scanSync({ cwd: folder })].map(file => file.replaceAll('\\', '/')).sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1))
const [desk] = [...new Bun.Glob('**/people/desk.json').scanSync({ cwd: here })]
export const written = await Promise.all([...files.map(file => Bun.file(folder + file).json()), Bun.file(here + desk!).json()])
const { guide: _guide, 'engine-desk': _desk, ...contains } = prepared.contains
export const scenario = { ...prepared, contains }
/** The definitions, with the prepared scenario, or one that contains `more` beside a monitor and a desk. */
export const definitions = (more?: Named<Use>) =>
  definitionsInMemory([...written, more === undefined ? scenario : { form: 'definition/1', name: scenario.name, means: 'A scenario for a test.', contains: { desk: { of: 'people/desk' }, monitor: { of: 'monitor/monitor' }, ...more } }])

type Seen = { readonly variables: Named<Data>; readonly parameters: Named<Data>; readonly of: string; readonly contains?: Named<Use> }
/** A session with a person at the desk. */
export const start = async (outside: Outside, from: Definitions = definitions(), requested: string = scenario.name) => {
  const { answer, session } = await startSession({ definitions: from, code: { monitor: monitorOver(outside) }, name: 'try-1', by: 'person one', scenario: requested })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: '/desk', action: 'take' })
  const look = async (component: string): Promise<Seen> => (await session.look('person one', { from: '/desk', component }) as unknown as { seen: Seen }).seen
  /** The variables that are set: null is not set. */
  const variables = async (component: string): Promise<Named<Data>> => Object.fromEntries(Object.entries((await look(component)).variables).filter(([, x]) => x !== null))
  return {
    answer, session, look, variables,
    act: (component: string, action: string, sent?: Named<Data>) => session.request('person one', { from: '/desk', component, action, ...(sent ? { with: sent } : {}) }),
    /** Time passes with somebody at the desk looking, so that the session does not rest. */
    pass: async (seconds: number): Promise<void> => { for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await look('/') } },
    faults: async () => (await session.look('person one', { from: '/desk', component: '/' }) as { faults?: readonly { component: string; why: string }[] }).faults,
    /** The reports in the monitor by their label, with their names. */
    reports: async () => new Map(Object.entries((await look('/monitor')).contains ?? {}).map(([name, use]) => [String(use.variables!.label), { name: `/monitor/${name}`, ...use }])),
  }
}
export type Running = Awaited<ReturnType<typeof start>>
/** Everything of the monitor and its feeds, to be compared. */
export const all = async (one: Running): Promise<unknown> => {
  const feeds = Object.keys((await one.look('/')).contains ?? {}).filter(name => name !== 'desk' && name !== 'monitor')
  return { monitor: (await one.look('/monitor')).contains, feeds: await Promise.all(feeds.map(name => one.look(`/${name}`))) }
}
