// Where what is inside is: no open look says it, so what is held works it out, and it is the same as the session says when that
// component alone is looked at.
import { expect, test } from 'bun:test'
import { type Answer, type At, type Done, type EngineCode, type Seen, type Use, definitionsInMemory, metresOfLat, metresOfLon, startSession } from '@leitbild/scenario'
import { type Held, allIn, between, laidOver, placeOf } from '../src/index.ts'

const NAME = '/site/pit/loader', means = 'It is for one test.', definition = (name: string, more: object = {}): object => ({ form: 'definition/1', name, means, ...more })
/** It drives the loader and turns it; from 2 s on it lifts the arm too. */
const drives: EngineCode = () => ({ compute: to => ({ variables: { [NAME]: { at: { pos: [3 + to, 4, 0], turn: 35 + to } }, ...(to >= 2 ? { [`${NAME}/arm`]: { at: { pos: [2, 0, 1 + to] } } } : {}) } }) })
const part = (at: object | undefined, contains: object = {}): object => ({ of: 'a/part', ...(at ? { at } : {}), contains })
const definitions = (site: object): object[] => [
  definition('a/part', { contains: {} }), definition('a/loader', { of: 'a/part' }), definition('a/arm', { of: 'a/part' }),
  definition('a/drives', { engine: { code: 'drives', moves: ['a/loader', 'a/arm'] } }), definition('a/desk', { role: { for: ['person'], sees: ['.'] } }),
  definition('a/yard', { contains: { desk: { of: 'a/desk' }, drives: { of: 'a/drives' }, site: part(site, { pit: part({ pos: [40, 5000, -2], turn: 20 }, { loader: { of: 'a/loader', at: { pos: [3, 4, 0], turn: 35 }, contains: {
    cab: part({ pos: [0, 0, 2] }, { seat: part(undefined), lamp: part({ pos: [0, 10, 1], turn: -400 }) }), arm: { of: 'a/arm', at: { pos: [2, 0, 1] }, contains: { bucket: part({ pos: [8, 0.5, 0], turn: 5 }) } }, flag: part({ lon: 11, lat: 61 }, { knob: part({ pos: [0, 0, 3] }) }),
  } } }) }) } }),
]
/** A look held open, laid over as the client does it. */
const heldAt = async (component: string, site: object) => {
  const { answer, session } = await startSession({ definitions: definitionsInMemory(definitions(site)), scenario: 'a/yard', code: { drives }, name: 'one', by: 'person one' })
  expect(answer).toMatchObject({ done: true })
  const running = session!
  let held: Use | undefined
  const hear = (answer: Answer): void => { held = laidOver(held, (answer as Done).seen as Use) }
  expect(await running.request('person one', { component: '/desk', action: 'take' })).toMatchObject({ done: true })
  hear(await running.look('person one', { from: '/desk', component, open: true }, hear))
  return {
    pass: () => running.pass(1),
    now: (): ReadonlyMap<string, Held> => allIn(component, held!),
    alone: async (name: string): Promise<Seen> => (await running.look('person one', { from: '/desk', component: name }) as Done).seen as Seen,
  }
}
/** Metres between two places. */
const apart = (a: At, b: At): number => {
  if ('pos' in a && 'pos' in b) return Math.hypot(...a.pos.map((x, i) => x - b.pos[i]!))
  if (!('lon' in a) || !('lon' in b)) return Infinity
  return Math.hypot((a.lon - b.lon) * metresOfLon(a.lat), (a.lat - b.lat) * metresOfLat(a.lat), (a.up ?? 0) - (b.up ?? 0))
}
const PARTS = ['/cab', '/cab/seat', '/cab/lamp', '/arm', '/arm/bucket', '/flag', '/flag/knob'].map(part => `${NAME}${part}`)
/** The most metres any part held lies from where the session says it is, and the most degrees it is turned otherwise. */
const most = async ({ now, alone }: Awaited<ReturnType<typeof heldAt>>) => {
  const held = now(), all = await Promise.all(PARTS.map(async part => {
    const here = placeOf(held.get(part)!)!, there = placeOf(await alone(part))!
    return [apart(here, there), Math.abs((here.turn ?? 0) - (there.turn ?? 0))] as const
  }))
  return { metres: Math.max(...all.map(([metres]) => metres)), degrees: Math.max(...all.map(([, degrees]) => degrees)) }
}

test('what is held says of every part of a turned and moved machine where the session says it is', async () => {
  for (const site of [{ pos: [1000, -500, 12], turn: 200 }, { lon: 10, lat: 60, up: 5, turn: 200 }]) for (const component of ['/', NAME]) {
    const look = await heldAt(component, site)
    for (let passed = 0; passed < 4; passed += 1) {
      const { metres, degrees } = await most(look)
      // Told numbers are rounded: to a millionth of a millimetre in metres, to a tenth of a millimetre on the earth. And a look that
      // begins deep in a scenario on the earth counts a degree of longitude at the latitude of what it looks at, the session at that of
      // the scenario: 5 km apart that is a centimetre and a half for a part ten metres off.
      expect(metres).toBeLessThan('pos' in site || component === '/' ? 1e-6 : 0.02)
      expect(degrees).toBeLessThan(1e-6)
      await look.pass()
    }
  }
})

test('a machine that moves changes all that is in it, and nothing beside it; what did not move is given again as it was', async () => {
  const { now, pass } = await heldAt('/', { pos: [1000, -500, 12] }), first = now()
  expect([...now()].every(([name, held]) => first.get(name) === held)).toBe(true)
  await pass()
  const second = now(), moved = between(first, second).changed
  // The flag is put on the earth: it does not go along.
  expect(PARTS.filter(part => !moved.includes(part))).toEqual([`${NAME}/flag`, `${NAME}/flag/knob`])
  for (const name of ['/desk', '/site', '/site/pit', `${NAME}/flag/knob`]) expect(second.get(name)?.where).toEqual(first.get(name)?.where)
  expect([second.get('/desk') === first.get('/desk'), second.get(`${NAME}/flag/knob`) === first.get(`${NAME}/flag/knob`)]).toEqual([true, true])
})

test('where nothing says where, nothing is held; and where the variable `at` is on the earth, it is not said twice', () => {
  const inner = { of: 'a/part#1' }, at = { lon: 11, lat: 61 }
  expect(allIn('/', { contains: { a: { ...inner, contains: { b: inner } } } }).get('/a/b')).toEqual({ ...inner, name: '/a/b', contains: [] })
  expect(allIn('/', { contains: { a: { ...inner, variables: { at } } } }).get('/a')).not.toHaveProperty('where')
  // The component looked at may say where it is by its variable alone.
  expect(allIn('/a', { ...inner, variables: { at }, contains: { b: { ...inner, at: { pos: [0, 0, 3] } } } }).get('/a/b')!.where).toEqual({ ...at, up: 3, turn: 0 })
})
