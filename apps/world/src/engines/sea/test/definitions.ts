// What the tests of this engine share: its definitions, the ferry's scenario, a session of it, and the engine called with no session.
import { definitionsInMemory, type Data, type Engine, isRefusal, type Named, type ReadComponent, readOf, type Requested, startSession } from '@leitbild/scenario'
import { engine } from '../engine.ts'
import ferryScenario from '../../../scenarios/horten-moss-ferry.json' with { type: 'json' }

const folder = Bun.fileURLToPath(new URL('../definitions/sea/', import.meta.url))
const read = async (name: string): Promise<{ name: string; parameters?: Named<{ is?: Data }> }> => await Bun.file(`${folder}${name}.json`).json()
/** In the order in which one names another. */
export const written = await Promise.all(['ashore', 'bridge', 'desk', 'water', 'vessel', 'car-ferry'].map(read))
export const files = (await Array.fromAsync(new Bun.Glob('*.json').scan({ cwd: folder }))).sort()
const { desk, sea, ferry: sails } = ferryScenario.contains
/** The prepared scenario without its guide, with the time running. */
export const scenario = { ...ferryScenario, session: { ...ferryScenario.session, speed: 1 }, contains: { desk, sea, ferry: sails } }
export const definitions = () => definitionsInMemory([...written, scenario])

/** The ferry's scenario as a session with somebody at the desk. */
export const start = async (from = definitions(), requested: string = scenario.name) => {
  const { answer, session } = await startSession({ definitions: from, code: { sea: engine }, name: 'try-1', by: 'person one', scenario: requested })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: '/desk', action: 'take' })
  /** The variables that are set: null is not set. */
  const variables = async (component = '/ferry'): Promise<Named<Data>> => {
    const { seen } = await session.look('person one', { from: '/desk', component }) as { seen: { variables: Named<Data> } }
    return Object.fromEntries(Object.entries(seen.variables).filter(([, x]) => x !== null))
  }
  /** Time passes with somebody at the desk looking, so that the session does not rest. */
  const pass = async (seconds: number): Promise<Named<Data>> => {
    for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await variables() }
    return variables()
  }
  const desk = (action: string, component = '/ferry', sent?: Named<Data>) => session.request('person one', { from: '/desk', component, action, ...(sent ? { with: sent } : {}) })
  return { session, answer, variables, pass, desk }
}

export const route = scenario.contains.ferry.parameters.route
export const ferry: Named<Data> = {
  ...Object.fromEntries(Object.entries(written.at(-1)!.parameters!).map(([name, { is }]) => [name, is!])), route,
}
/** What an engine gave, laid over what was there, as a file holds it. The session does this for every engine. */
const laid = (before: Named<Data>, gave: Named<Data> = {}): Named<Data> => ({ ...before, ...JSON.parse(JSON.stringify(gave)) as Named<Data> })
/** The engine alone. */
export const alone = (parameters: Named<Data> = ferry, variables: Named<Data> = {}, from = 0) => {
  let time = from, taken = false, own = variables, runs: Engine | undefined
  const now = () => {
    const components: Named<Partial<ReadComponent>> = { '/sea': {}, '/ferry': { parameters, variables: own, contains: ['/ferry/bridge'] }, '/ferry/bridge': { taken } }
    return readOf('/sea', components, { moves: ['/ferry'], computedTo: time })
  }
  const engineNow = async (): Promise<Engine> => {
    if (runs === undefined) { const gave = await engine(now()); if (isRefusal(gave)) throw new Error(gave.why); runs = gave }
    return runs
  }
  /** A copy: `toMatchObject` writes its matchers into what it is given. */
  const told = (): Named<Data> => structuredClone(own)
  const compute = async (until: number): Promise<Named<Data>> => {
    const gave = await (await engineNow()).compute(until, now())
    if (isRefusal(gave)) throw new Error(gave.why)
    own = laid(own, gave.variables?.['/ferry']); time = until
    return told()
  }
  return {
    compute, take: (is: boolean) => { taken = is }, get variables() { return told() }, get time() { return time },
    carries: async () => { const running = await engineNow(); return running.carries?.(now()) },
    pass: async (seconds: number, step = 1) => { for (const until = time + seconds; time < until - 1e-9;) await compute(Math.min(until, Math.round((time + step) * 1e6) / 1e6)); return told() },
    request: async (action: string, sent: Named<Data> = {}, by = '/ferry/bridge') => {
      const request: Requested = { component: '/ferry', action, with: sent, from: by }, gave = await (await engineNow()).carryOut!(request, now())
      if (gave.done) own = laid(own, gave.variables?.['/ferry'])
      return gave
    },
  }
}
