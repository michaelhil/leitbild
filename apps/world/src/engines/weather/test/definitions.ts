// What the tests of the weather share: its definitions, a small region with a shower, a session of it, and a road engine that
// reads the weather as any other engine may: of a probe in what it moves, of one connected with it, and by asking.
import { type Data, definitionsInMemory, type EngineCode, type Named, startSession } from '@leitbild/scenario'
import { engine } from '../engine.ts'

const folder = Bun.fileURLToPath(new URL('../definitions/weather/', import.meta.url))
export const written = await Promise.all([...new Bun.Glob('*.json').scanSync(folder)].sort().map(async file => await Bun.file(`${folder}${file}`).json() as { name: string }))
const define = (name: string, means: string, more: object) => ({ form: 'definition/1', name, means, ...more })

/** Moves cars to the east, slower where the ground is wet: it imports nothing of the weather. */
const road: EngineCode = () => ({
  compute: (to, read) => {
    const probe = (name: string): Named<Data> | undefined => { const here = read.component(name)!; return [...here.contains, ...here.connected].map(one => read.component(one)!).find(one => one.ofs.includes('weather/probe'))?.variables }
    const asked = read.requested.find(one => one.action === 'weather at')?.tells as { places: Named<Data>[] } | undefined
    return {
      variables: Object.fromEntries(read.moves.map(name => {
        const here = read.component(name)!, { lon, lat } = here.where as { lon: number; lat: number }, wetness = (probe(name)?.wetness ?? 0) as number
        return [name, { at: { lon: Math.round((lon + 0.0002 * (to - read.computedTo)) * 1e6) / 1e6, lat }, 'reads wetness': wetness, ...(asked ? { 'told rain': asked.places[0]!.rain! } : {}) }]
      })),
      requests: to !== 5 ? [] : [{ component: '/engine-desk', action: 'take' }, { from: '/engine-desk', component: '/weather', action: 'weather at', with: { places: { list: [{ lon: 11.42, lat: 59.12 }] } } }],
    }
  },
})
const others = [
  define('road/car', 'A car.', { variables: { 'reads wetness': { sort: 'number', means: 'the wetness it read' }, 'told rain': { sort: 'number', means: 'the rain it was told of' } } }),
  define('road/roads', 'Moves cars.', { engine: { code: 'road', moves: ['road/car'] } }),
  define('try/engine desk', 'For engines.', { role: { for: ['engine'], sees: ['.'], requests: ['.'] } }),
  define('try/desk', 'Sees all.', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  define('try/yard', 'A scenario that is put somewhere, with a car in it and the roads that move it.', { contains: { car: { of: 'road/car', at: { pos: [0, 0, 0] } }, roads: { of: 'road/roads' } } }),
]
export const SHOWER = { of: 'weather/area', at: { lon: 11.42, lat: 59.12 }, parameters: { 'half-length': 3000, 'half-width': 2000, falloff: 'uniform', precipitation: 'rain', rain: 30, visibility: 1500 } } as const
export const definitions = (contains: object = {}, weather: Named<Data> = {}) => definitionsInMemory([...written, ...others, define('try/region', 'A region with a shower.', {
  at: { lon: 11.4, lat: 59.1 }, session: { 'when left': { it: 'runs on' } },
  contains: { desk: { of: 'try/desk' }, 'engine-desk': { of: 'try/engine desk' }, weather: { of: 'weather/weather', parameters: weather }, shower: SHOWER, probe: { of: 'weather/probe', at: { lon: 11.42, lat: 59.12 } }, ...contains },
})] as never)

export const start = async (from = definitions(), { scenario = 'try/region', name = 'one', limits }: { scenario?: string; name?: string; limits?: Named<number> } = {}) => {
  const { answer, session } = await startSession({ definitions: from, code: { weather: engine, road }, name, by: 'person one', scenario, ...(limits ? { limits } : {}) })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: '/desk', action: 'take' })
  const look = (component: string, more: { after?: string } = {}) => session.look('person one', { from: '/desk', component, ...more }) as Promise<{ done: boolean; seen?: { variables?: Named<Data>; contains?: Named<{ of?: string; variables?: Named<Data> }> }; cut?: { after: string }; written?: readonly Named<Data>[]; faults?: unknown; n?: number }>
  return {
    session, answer, look, at: async (component: string): Promise<Named<Data>> => (await look(component)).seen?.variables ?? {},
    act: (component: string, action: string, sent?: Named<Data>, more: { tried?: true } = {}) => session.request('person one', { from: '/desk', component, action, ...(sent ? { with: sent } : {}), ...more }),
    /** Every part of the ground, each looked at by its name. */
    ground: async (): Promise<Named<Named<Data>>> => {
      const parts = Object.keys((await look('/weather')).seen!.contains ?? {})
      return Object.fromEntries(await Promise.all(parts.map(async part => [part, (await look(`/weather/${part}`)).seen!.variables!.cells as Named<Data>])))
    },
  }
}
