// What the tests of this engine share: its definitions, a scenario in Halden, and a session of it.
import { join } from 'node:path'
import { type Data, definitionsInMemory, type EngineCode, type Named, type Seen, startSession, type Use } from '@leitbild/scenario'
import { filesIn } from '../../../session-server/engine-code.ts'
import { engine } from '../engine.ts'

const folder = join(import.meta.dir, '../definitions/traffic')
/** In the order in which one names another. */
export const written = await Promise.all(['cab', 'car', 'vehicle', 'trip', 'roads'].map(name => Bun.file(join(folder, `${name}.json`)).json()))
/** The files of roads as they lie on disk: a small edition of the map, the roads alone of the squares round Halden and Moss. */
export const whole = filesIn([join(import.meta.dir, '../..')])
export const files: typeof whole = whole
export const code = { traffic: engine }
export const AREA = { lon: 11.39, lat: 59.125, radius: 600 }
export const VAN: Use = { of: 'traffic/vehicle', at: { lon: 11.39, lat: 59.125, turn: 0 } }
export const TAXI: Use = { of: 'traffic/trip', parameters: { label: 'Taxi', leave: 5, from: { lon: 11.392, lat: 59.126 }, to: { lon: 11.384, lat: 59.121 }, via: { list: [{ lon: 11.388, lat: 59.1235, waits: 7 }] } } }
/** `inside`: what the traffic contains when the session starts. */
export const scenario = (inside: Named<Use> = { van: VAN, taxi: TAXI }, parameters: Named<Data> = {}) => ({
  form: 'definition/1', name: 'halden roads', means: 'Traffic in Halden.', session: { speed: 1, 'when left': { it: 'runs on' } },
  contains: {
    desk: { of: 'desk' }, traffic: { of: 'traffic/roads', parameters: { level: 'light', area: AREA, ...parameters }, contains: inside },
  },
})
const desk = { form: 'definition/1', name: 'desk', means: 'Whoever tries the traffic.', role: { sees: ['/'], requests: ['/'], changes: ['/'] } }
export const definitions = (one: object = scenario()) => definitionsInMemory([...written, desk, one] as never)

export const start = async (from = definitions(), requested = 'halden roads', of = files, by: Named<EngineCode> = code) => {
  const { answer, session } = await startSession({ definitions: from, code: by, files: of, name: 'try-1', by: 'person one', scenario: requested })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: '/desk', action: 'take' })
  const act = (component: string, action: string, sent?: Named<Data>) => session.request('person one', { from: '/desk', component, action, ...(sent ? { with: sent } : {}) })
  const look = async (component: string): Promise<Seen | undefined> => ((await session.look('person one', { from: '/desk', component })) as { readonly seen?: Seen }).seen
  /** The variables that are set: null is not set. */
  const variables = async (component: string): Promise<Named<Data>> => Object.fromEntries(Object.entries((await look(component))?.variables ?? {}).filter(([, x]) => x !== null))
  /** The names of what the traffic contains now. */
  const inside = async (): Promise<string[]> => Object.keys((await look('/traffic'))!.contains ?? {})
  const faults = async () => ((await session.look('person one', { from: '/desk', component: '/' })) as { readonly faults?: readonly { readonly component: string; readonly why: string }[] }).faults
  return { answer, session, act, look, variables, inside, faults }
}
const DEGREE = 111_320
export const metres = (a: Data | undefined, b: Data | undefined): number => {
  const p = a as { lon: number; lat: number }, q = b as { lon: number; lat: number }
  return Math.hypot((p.lon - q.lon) * DEGREE * Math.cos(p.lat * Math.PI / 180), (p.lat - q.lat) * DEGREE)
}
