// A vessel begins as a scenario says its variables are, or is refused with the reason. It never begins at its berth instead.
import { expect, test } from 'bun:test'
import { type Data, definitionsInMemory, type Named } from '@leitbild/scenario'
import { range, toLocal } from '@leitbild/sea'
import { scenario, start, written } from './definitions.ts'

/** On the fairway, a little after its third point, and what heads along it there. */
const at = { lon: 10.5689, lat: 59.4029 }, along = 88, moss = { lon: 10.6535767, lat: 59.4294458 }
const metres = (a: Data, to: { lon: number; lat: number }): number => range({ east: 0, north: 0 }, toLocal(to, a as { lon: number; lat: number }))
/** The prepared scenario, with this said of the ferry too. */
const said = (more: { readonly variables?: Named<Data>; readonly at?: object }) => start(definitionsInMemory([...written,
  { ...scenario, contains: { ...scenario.contains, ferry: { ...scenario.contains.ferry, ...more } } }]))
const stands = async (more: { readonly variables?: Named<Data>; readonly at?: object }): Promise<string> => {
  const { session } = await said(more)
  const { seen } = await session.look('person one', { from: '/desk', component: '/sea' }) as { seen: { engine?: { stands?: { why: string } } } }
  return seen.engine?.stands?.why ?? 'it runs'
}

test('said to be on the water with a speed, the ferry sails on from there', async () => {
  const { pass, variables } = await said({ variables: { at, does: 'sails', heading: along, speed: 12 } }), soon = await pass(1)
  expect(soon).toMatchObject({ does: 'sails', berth: 'Moss', way: 1, astern: false, 'next point': 3 })
  expect(metres(soon.at!, at)).toBeLessThan(10)
  expect(soon.speed as number).toBeGreaterThan(11.5)
  let lies = false
  for (let i = 0; i < 90 && !lies; i += 1) lies = (await pass(20)).does === 'lies'
  expect(metres((await variables()).at!, moss)).toBeLessThan(0.1)
})

test('its place alone is enough: it sails to the berth at the end of its route, from rest', async () => {
  const { pass } = await said({ variables: { at } }), soon = await pass(1)
  expect(soon).toMatchObject({ does: 'sails', berth: 'Moss' })
  expect(metres(soon.at!, at)).toBeLessThan(2)
})

test('where a scenario puts it counts as its place, and it goes on from there when it moves', async () => {
  const { pass } = await said({ at: { ...at, turn: 360 - along } })
  expect(metres((await pass(1)).at!, at)).toBeLessThan(2)
  expect(metres((await pass(300)).at!, at)).toBeGreaterThan(500)
})

test('said to go to the other berth it goes there, with the end ahead that is said', async () => {
  const { pass } = await said({ variables: { at, berth: 'Horten', heading: along, speed: -10 } })
  expect(await pass(1)).toMatchObject({ does: 'sails', berth: 'Horten', way: -1, astern: true })
})

test('said to lie at the other berth, or to leave later, it does', async () => {
  const { pass } = await said({ variables: { berth: 'Moss', 'leaves at': 300 } }), lies = await pass(1)
  expect(lies).toMatchObject({ does: 'lies', berth: 'Moss', 'leaves at': 300 }); expect(metres(lies.at!, moss)).toBeLessThan(0.1)
  expect(await pass(310)).toMatchObject({ does: 'undocks', berth: 'Moss' })
})

test('said to have stopped, it stands there and says why', async () => {
  const { pass } = await said({ variables: { at, does: 'stopped', why: 'Its power failed.' } })
  expect(await pass(60)).toMatchObject({ does: 'stopped', why: 'Its power failed.', speed: 0 })
})

test('what cannot be sailed on from is refused with the reason, and the ferry is nowhere else instead', async () => {
  for (const [variables, why] of [
    [{ speed: 9 }, 'say its place on the water too'],
    [{ does: 'sails' }, 'and not where'],
    [{ at, does: 'docks' }, 'cannot begin there'],
    [{ at, speed: 40 }, 'it sails 15'],
    [{ at, does: 'lies', berth: 'Moss', 'leaves at': 9 }, 'on the water'],
    [{ berth: 'Oslo' }, 'no berth "Oslo"'],
    [{ 'to go': 900 }, 'is worked out'],
    [{ at, 'ordered speed': 5, does: 'sails' }, 'steered by hand'],
    [{ at: { lon: 10.6533, lat: 59.4291 }, heading: 90, speed: 12 }, 'cannot begin where it is said to be'],
  ] as const) expect(await stands({ variables })).toContain(why)
})

test('set while the session runs, a new place and speed hold from then on; where it is put is said for its beginning only', async () => {
  const { session, pass, variables } = await said({ variables: { at, heading: along, speed: 12 } }), there = { lon: 10.58, lat: 59.4031 }
  await pass(20)
  const set = async (sent: Named<Data>) => session.request('person one', { from: '/desk', component: '/ferry', action: 'set', with: sent })
  expect(await set({ variables: { at: there, speed: 6 } })).toMatchObject({ done: true })
  await pass(1)
  const now = await variables()
  expect(metres(now.at!, there)).toBeLessThan(10); expect(now.speed as number).toBeLessThan(7); expect(now.heading as number).toBeCloseTo(along, -1)
  expect(await set({ at: there })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('says only where it begins') })
})
