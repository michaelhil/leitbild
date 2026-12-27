// The two prepared scenarios with weather, run with its engine: the shower goes as the moments say, the probe tells it, and a
// session kept on the way goes on as the one it was kept from. The other engines of these scenarios have no code here, and stand.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Data, type Named, startSession } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as log } from '../../log/engine.ts'
import { engine as moment } from '../../moment/engine.ts'
import { engine as weather } from '../engine.ts'

const data = await mkdtemp(join(tmpdir(), 'weather-')), engines = join(import.meta.dir, '../..')
afterAll(() => rm(data, { recursive: true, force: true }))
const folders = [join(engines, '../scenarios'), ...new Set([...new Bun.Glob('*/definitions/**/*.json').scanSync(engines)].map(file => join(engines, file.split(/[\\/]/)[0]!, 'definitions')))]
const definitions = await definitionsOnDisk(data, folders)
const code = { guide, log, moment, weather }
type Seen = { seen?: { variables?: Named<Data>; contains?: Named<{ variables?: Named<Data> }> } }

const start = async (scenario: string, name: string, role: string) => {
  const { answer, session } = await startSession({ definitions, code, name, by: 'person one', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: role, action: 'take' })
  // The prepared scenarios begin with time standing still.
  expect(await session.request('person one', { from: role, component: '/', action: 'set', with: { session: { speed: 1 } } })).toMatchObject({ done: true })
  const look = (component: string) => session.look('person one', { from: role, component }) as Promise<Seen>
  /** Someone looks every 20 seconds: a session that is left rests. */
  const pass = async (seconds: number): Promise<void> => { for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(left, 20)); await look('/') } }
  return { session, look, pass, at: async (component: string): Promise<Named<Data>> => (await look(component)).seen?.variables ?? {} }
}

test.each([
  { scenario: 'halden-emergency', role: '/instructor', shower: '/exercise/halden-dispatch-shower', probe: '/exercise/tistedal', weather: '/exercise/weather', half: { time: 300, at: [11.449, 59.1305] }, end: { time: 1200, at: [11.522, 59.163] } },
  { scenario: 'halden-normal-operation', role: '/desk', shower: '/halden-shower', probe: '/weather-probe-halden-complex', weather: '/weather', half: { time: 1350, at: [11.535, 59.1002] }, end: { time: 3600, at: [11.8076, 59.181] } },
])('$scenario: the shower goes its way, and kept half way it goes the same way again', async ({ scenario, role, shower, probe, weather, half, end }) => {
  const one = await start(scenario, 'one', role), near = ([lon, lat]: readonly number[]) => ({ lon: expect.closeTo(lon!, 3), lat: expect.closeTo(lat!, 3) })
  await one.pass(half.time)
  expect(await one.at(shower)).toMatchObject({ at: near(half.at), air: { precipitation: 'rain' }, 'changes until': half.time * 2 })
  expect(await one.at(probe)).toMatchObject({ severity: expect.any(String), wetness: expect.any(Number), visibility: expect.any(Number) })
  expect(await one.session.request('person one', { from: role, component: '/', action: 'keep', with: { as: `agent/one/${scenario}`, means: 'Half way.' } })).toMatchObject({ done: true })
  const two = await start(`agent/one/${scenario}`, 'two', role)
  for (const each of [one, two]) await each.pass(end.time - half.time)
  expect(await one.at(shower)).toMatchObject({ at: near(end.at), air: { precipitation: 'none', rain: 0 }, 'changes until': null })
  for (const name of [shower, probe]) expect(await two.at(name)).toEqual(await one.at(name))
  const ground = async (from: typeof one) => (await from.look(weather)).seen!.contains
  expect(Object.keys((await ground(one)) ?? {}).length).toBeGreaterThan(0)
  expect(await ground(two)).toEqual(await ground(one))
}, 60_000)
