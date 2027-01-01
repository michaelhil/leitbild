// What the tests of this engine share: its definitions, the scenario with two trains on one track, a session of it, and the engine
// called with no session.
import { definitionsInMemory, type Data, type Definition, type Engine, isRefusal, type Named, type ReadComponent, readOf, type Requested, startSession, type Use } from '@leitbild/scenario'
import prepared from '../../../scenarios/two-trains-one-track.json' with { type: 'json' }
import desk from '../../../scenarios/shared/definitions/people/desk.json' with { type: 'json' }
import { engine } from '../engine.ts'
import { files as country } from './country.ts'

const folder = Bun.fileURLToPath(new URL('../definitions/rail/', import.meta.url))
/** In the order in which one names another. */
const NAMES = ['cab', 'seat', 'track ahead', 'dispatcher', 'signal', 'section', 'points', 'crossing', 'train at the desk', 'group', 'train', 'line', 'diagram']
export const files = (await Array.fromAsync(new Bun.Glob('*.json').scan({ cwd: folder }))).sort()
export const written = await Promise.all(NAMES.map(async (name): Promise<Definition> => await Bun.file(`${folder}${name}.json`).json()))
const { desk: people, line, 'train-8101': south, 'train-8104': north, 'train-8103': third } = prepared.contains
/** The prepared scenario without its guide and its log, with the time running. */
export const scenario = { ...prepared, session: { ...prepared.session, speed: 1 }, contains: { desk: people, line, 'train-8101': south, 'train-8104': north, 'train-8103': third } } as unknown as Definition & { contains: Named<Use> }
/** A trip in the made-up country, with one train that drives itself. `train`: what it says beside that. */
export const tripScenario = (train: Named<Data> = {}, name = 'vest-to-ost') => ({ ...scenario, name, contains: {
  desk: people, line: { of: 'rail/line', parameters: { label: 'Vest to Øst', from: 'Vest', to: 'Øst' } },
  'train-1': { of: 'rail/train', parameters: { label: '1', direction: 'down', from: 'vest-3a', ...train } },
} }) as unknown as Definition & { contains: Named<Use> }
/** The country's files as a session is given them: by their names, whatever checksum the definition says. */
export const given = (all: Named<Uint8Array> = country) => ({ file }: { readonly file: string }): Uint8Array => all[file] ?? (() => { throw new Error(`there is no file "${file}"`) })()
export const definitions = (scenarios: readonly Definition[] = [scenario]) => definitionsInMemory([desk, ...written, ...scenarios])

/** The scenario as a session, with person one at /desk. */
export const start = async (from = definitions(), requested = scenario.name, name = 'try-1') => {
  const { answer, session } = await startSession({ definitions: from, code: { rail: engine }, files: given(), name, by: 'person one', scenario: requested })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: '/desk', action: 'take' })
  const look = async (component: string, role = '/desk', by = 'person one') => await session.look(by, { from: role, component }) as { done: boolean; seen?: Use & { variables: Named<Data> }; faults?: unknown }
  const variables = async (component: string): Promise<Named<Data>> => (await look(component)).seen!.variables
  /** Time passes with somebody looking, so that the session does not rest; who else looks keeps the role it looks from. */
  const pass = async (seconds: number, ...others: readonly (readonly [by: string, role: string])[]): Promise<void> => {
    for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await look('/line'); for (const [by, role] of others) await look(role, role, by) }
  }
  const does = (by: string, from: string) => (component: string, action: string, sent?: Named<Data>) => session.request(by, { from, component, action, ...(sent ? { with: sent } : {}) })
  return { session, answer, look, variables, pass, does, desk: does('person one', '/desk') }
}
export const signal = (id: string): string => `/line/signals/${id}`

type Own = { [component: string]: { [name: string]: Data } }
/** The engine alone: a line and trains as the definitions say them, with a cab in each train and the dispatcher's desk. */
export const alone = (trains: Named<Named<Data>>, given: { readonly variables?: Own; readonly from?: number; readonly built?: readonly string[]; readonly line?: Named<Data>; readonly files?: Named<Uint8Array> } = {}) => {
  const is = Object.fromEntries(Object.entries(written.find(one => one.name === 'rail/train')!.parameters!).flatMap(([name, spec]) => (spec.is === undefined ? [] : [[name, spec.is]])))
  const taken = new Set<string>(), own: Own = structuredClone(given.variables ?? {}), names = Object.keys(trains).map(name => `/${name}`)
  let time = given.from ?? 0, runs: Engine | undefined, built = [...given.built ?? []]
  const now = () => {
    const all: { [name: string]: Partial<ReadComponent> } = {
      '/line': { ofs: ['rail/line'], parameters: { line: 'sarpsborg-halden', ...given.line }, variables: own['/line'] ?? {}, contains: ['/line/dispatcher'] }, '/line/dispatcher': { taken: taken.has('/line/dispatcher') },
      ...Object.fromEntries(built.map(name => [name, { variables: own[name] ?? {} }])),
    }
    for (const name of names) { all[name] = { ofs: ['rail/train'], parameters: { ...is, ...trains[name.slice(1)] }, variables: own[name] ?? {}, contains: [`${name}/cab`, `${name}/seat`, `${name}/track`] }; all[`${name}/track`] = { ofs: ['rail/track ahead'] }; all[`${name}/cab`] = { ofs: ['rail/cab'], taken: taken.has(`${name}/cab`) }; all[`${name}/seat`] = { ofs: ['rail/seat'], taken: taken.has(`${name}/seat`) } }
    return readOf('/line', all, { moves: [...names, ...built], computedTo: time, ...(given.files ? { files: given.files } : {}) })
  }
  const engineNow = async (): Promise<Engine> => {
    if (runs === undefined) { const gave = await engine(now()); if (isRefusal(gave)) throw new Error(`${gave.why} | ${gave.instead ?? ''}`); runs = gave }
    return runs
  }
  /** What the engine gave, laid over what was there, as a file holds it. The session does this for every engine. */
  const laid = (gave: Named<Named<Data>> = {}): void => { for (const [name, variables] of Object.entries(JSON.parse(JSON.stringify(gave)) as Own)) own[name] = { ...own[name], ...variables } }
  const compute = async (until: number): Promise<void> => {
    const gave = await (await engineNow()).compute(until, now())
    if (isRefusal(gave)) throw new Error(gave.why)
    const more = Object.entries(gave.takesIn ?? {}).flatMap(([group, use]) => [`/line/${group}`, ...Object.entries(use.contains ?? {}).map(([name, one]) => { own[`/line/${group}/${name}`] = { ...one!.variables }; return `/line/${group}/${name}` })])
    built = [...built, ...more]
    laid(gave.variables); time = until
  }
  return {
    compute, own, get built() { return built }, get time() { return time },
    take: (role: string, are = true): void => { if (are) taken.add(role); else taken.delete(role) },
    pass: async (seconds: number, step = 1): Promise<void> => { for (const until = time + seconds; time < until - 1e-9;) await compute(Math.min(until, Math.round((time + step) * 1e6) / 1e6)) },
    keep: async (): Promise<Own> => { const more = (await engineNow()).carries!(now()) as Own; return JSON.parse(JSON.stringify({ ...own, ...Object.fromEntries(Object.entries(more).map(([name, variables]) => [name, { ...own[name], ...variables }])) })) as Own },
    request: async (component: string, action: string, sent: Named<Data> = {}, from: string | undefined = '/desk', tried = false, back?: 'let go' | 'gone') => {
      const request = { component, action, with: sent, from, ...(tried ? { tried: true } : {}), ...(back === undefined ? {} : { 'let go': Object.keys(sent) }), ...(back === 'gone' ? { gone: true } : {}) } as Requested, gave = await (await engineNow()).carryOut!(request, now())
      if (gave.done && !tried) laid(gave.variables)
      return gave
    },
  }
}
