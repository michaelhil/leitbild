// What the studies tell of an outage that cuts the Norwegian grid in two is what the grid then does. Where Sweden and Finland still hold both
// parts, it stays one island and nobody goes without power; where they do not, it is a split. Each line is tried out, then really opened.
import { afterAll, expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import { onDisk, sooner, start } from './start.ts'

const disk = await onDisk(), { definitions } = disk
afterAll(disk.close)
const NORWAY = '/exercise/norway', SCENARIO = 'nordland-corridor-security', TIE = 'osm-0fb54dfbafcab6d8'
type Told = { of: string; 'splits the grid': boolean; 'not served': number }

/** Sweden and Finland hold both parts: lines and a transformer in Finnmark, Nordland and on the border in the south. */
const HELD = ['osm-03f201cc8985058e', 'osm-ca23a33102d9b180', 'osm-d58ba3bd02ba3132', 'osm-faba48dc56dce421', 'transformer-osm-way-257192868-220-132']
/** Once the tie Smibelg - Sjona is open, Svartisen - Rana and Rana - Nedre Røssåga are two more. */
const HELD_WITH_THE_TIE_OPEN = [...HELD, 'osm-ac345cb49df196e1', 'osm-03de625d538eeac0']

const session = async (tieOpen: boolean) => {
  // A long time before anything of the exercise comes: only what is opened here happens.
  const one = await start(definitions, SCENARIO)
  await one.pass(2)
  if (tieOpen) { expect(await one.act(`${NORWAY}/lines/${TIE}`, 'open')).toMatchObject({ done: true }); await one.pass(10) }
  const outages = async (sent: Named<Data>): Promise<Told[]> => {
    const answer = await one.act(`${NORWAY}/studies`, 'screen outages', sent) as unknown as { done: boolean; tells: { outages: Told[] } }
    expect(answer.done).toBe(true); return answer.tells.outages
  }
  /** All parts the grid is in, with power or without it: `islands` of the balance counts only those with power. */
  const really = async () => ({ islands: Object.keys((await one.at(`${NORWAY}/islands`)).each as Named<Data>).length, notServed: (await one.at(`${NORWAY}/balance`))['not-served'] as number })
  return { ...one, outages, really }
}

for (const [tieOpen, lines] of [[false, HELD], [true, HELD_WITH_THE_TIE_OPEN]] as const) test(`with the tie ${tieOpen ? 'open' : 'closed'}: the two parts that Sweden and Finland hold together are told as one island, and stay one when the line is opened`, async () => {
  const { act, outages, really, pass } = await session(tieOpen), before = await really()
  expect(before).toEqual({ islands: 1, notServed: 0 })
  for (const line of lines) {
    const [told] = await outages({ outages: [`lines/${line}`] })
    expect({ line, splits: told!['splits the grid'], notServed: told!['not served'] }).toEqual({ line, splits: false, notServed: 0 })
    expect(await act(`${NORWAY}/lines/${line}`, 'open')).toMatchObject({ done: true })
    await pass(3)
    expect({ line, ...await really() }).toEqual({ line, islands: 1, notServed: 0 })
    expect({ line, ...await act(`${NORWAY}/lines/${line}`, 'close') }).toMatchObject({ line, done: true })
    await pass(20)
  }
}, 120_000)

test('a real split is told as a split, with what goes without power', async () => {
  const { outages } = await session(false), all = (await outages({ most: 500 })).filter(one => one['splits the grid'] && one.of.startsWith('lines/'))
  expect(all.length).toBeGreaterThan(100)
  const dark = all.filter(one => one['not served'] > 1), alive = all.filter(one => one['not served'] === 0)
  const chosen = [dark[0]!, dark.at(-1)!, alive[0]!, alive.at(-1)!]
  for (const told of chosen) {
    const own = await session(false)
    expect(await own.act(`${NORWAY}/${told.of}`, 'open')).toMatchObject({ done: true })
    const now = await own.really()
    expect({ of: told.of, islands: now.islands }).toEqual({ of: told.of, islands: 2 })
    expect(Math.abs(now.notServed - told['not served'])).toBeLessThan(0.1 + told['not served'] * 0.02)
  }
}, 120_000)
