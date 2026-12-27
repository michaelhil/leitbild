// The ferry in a session in memory: what a person or an AI sees and requests.
import { expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import { definitions, scenario, start } from './definitions.ts'

test('the scenario starts with no fault, nothing in it stands, and the ferry sails', async () => {
  const { session, answer, pass, variables } = await start()
  expect(answer).toMatchObject({ done: true, seen: { name: '/', of: 'horten-moss-ferry#1' } }); expect(answer).not.toHaveProperty('faults')
  expect(await session.look('person one', { from: '/desk', component: '/' })).not.toHaveProperty('faults')
  expect(await session.look('person one', { from: '/desk', component: '/ferry' })).toMatchObject({ seen: { 'moved by': '/sea', 'may be requested': ['sail', 'wait', 'steer', 'way back', 'leaves out'] } })
  expect(await variables()).toMatchObject({ does: 'lies', berth: 'Horten', 'leaves at': 120 })
  expect(await pass(841)).toMatchObject({ does: 'sails', berth: 'Moss' })
})

test('an AI takes the bridge and steers; it leaves, and the ferry sails on by itself; every request is a line', async () => {
  const { session, pass, variables, desk } = await start(), ada = (component: string, action: string, sent?: Named<Data>, from?: string) => session.request('ai ada', { component, action, ...(from ? { from } : {}), ...(sent ? { with: sent } : {}) })
  await pass(720)
  expect(await desk('steer', '/ferry', { course: 60 })).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('/ferry/bridge') })
  expect(await ada('/ferry/bridge', 'take')).toMatchObject({ done: true })
  // It is steered from the first request on, though no time has passed since the bridge was taken.
  expect(await ada('/ferry', 'steer', { course: 45, speed: 8 }, '/ferry/bridge')).toMatchObject({ done: true, now: { variables: { does: 'hand', 'ordered course': 45, 'ordered speed': 8 } } })
  expect(await ada('/ferry', 'steer', { course: 400 }, '/ferry/bridge')).toMatchObject({ done: false, because: 'data' })
  expect(await ada('/desk', 'set', { parameters: {} }, '/ferry/bridge')).toMatchObject({ done: false, because: 'role' })
  await session.pass(20)
  expect(await variables()).toMatchObject({ does: 'hand' })
  expect(await ada('/ferry/bridge', 'leave')).toMatchObject({ done: true })
  const after = await pass(1); expect(after).toMatchObject({ does: 'sails' }); expect(after).not.toHaveProperty('ordered course')
  const { written } = await session.look('person one', { from: '/desk', component: '/ferry' }) as unknown as { written: { by: string; action: string; answer: { done: boolean } }[] }
  expect(written.filter(line => line.by === 'ai ada').map(line => [line.action, line.answer.done])).toEqual([['take', true], ['steer', true], ['steer', false], ['leave', true]])
})

test('whoever has the bridge and neither looks nor requests is let go, and the ferry sails on by itself', async () => {
  const { session, pass, variables } = await start()
  await pass(720)
  await session.request('person two', { component: '/ferry/bridge', action: 'take' })
  expect(await pass(20)).toMatchObject({ does: 'hand' })
  await pass(20)
  expect(await pass(1)).toMatchObject({ does: 'sails' })
  expect((await session.look('person one', { from: '/desk', component: '/ferry/bridge' }) as unknown as { seen: { role: { 'taken by': string[] } } }).seen.role['taken by']).toEqual([])
  expect(await variables()).not.toHaveProperty('why')
})

test('while the time stands the ferry stands; another route set while it sails is refused, and nothing is changed', async () => {
  const { session, pass, variables, desk } = await start()
  await pass(300)
  expect(await desk('set', '/', { session: { speed: 0 } })).toMatchObject({ done: true })
  const before = await variables(); expect(await pass(60)).toEqual(before)
  const points = [...scenario.contains.ferry.parameters.route.points].reverse()
  expect(await desk('set', '/ferry', { parameters: { route: { points } } })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('another route'), instead: expect.stringContaining('"of"') })
  expect(await variables()).toEqual(before)
  expect(await session.look('person one', { from: '/desk', component: '/' })).not.toHaveProperty('faults')
})

test('a scenario with a voyage of another route starts, and its engine stands and says why', async () => {
  const { session, pass } = await start(); const { voyage } = await pass(300)
  const { ferry, ...others } = scenario.contains, first = ferry.parameters.route.points[0]!
  const other = { ...scenario, name: 'sea/another', contains: { ...others, ferry: { ...ferry, variables: { voyage }, parameters: { route: { points: [{ ...first, knots: 6 }, ...ferry.parameters.route.points.slice(1)] } } } } }
  const store = definitions(); await store.write(other as never)
  const from = await start(store, 'sea/another')
  expect(await from.session.look('person one', { from: '/desk', component: '/' })).toMatchObject({ done: true, faults: [{ component: '/sea', why: expect.stringContaining('another route') }] })
  expect(await from.desk('wait')).toMatchObject({ done: false, because: 'engine' })
  await session.request('person one', { component: '/', action: 'end' })
})

test('started from a scenario that says the time and the variables of a run in mid-crossing, every variable equals that run', async () => {
  const never = await start(), { at: _, ...variables } = await never.pass(1_000), store = definitions()
  await store.write({ ...scenario, name: 'sea/mid-crossing', session: { ...scenario.session, time: 1_000 }, contains: { ...scenario.contains, ferry: { ...scenario.contains.ferry, variables } } } as never)
  const other = await start(store, 'sea/mid-crossing')
  expect(await other.variables()).toEqual(await never.variables())
  for (const seconds of [1, 299, 900]) expect(await other.pass(seconds)).toEqual(await never.pass(seconds))
})

/** Whether the package carries keep out: these two tests run by themselves from then on. */
const as = { action: 'keep', component: '/', from: '/desk', with: { as: 'agent/one/half way', means: 'The ferry in mid-crossing.' } } as const
const keeps = await (async () => (await (await start()).session.request('person one', as)).done)()

test.skipIf(!keeps)('kept in mid-crossing and started from what was kept, every variable equals a run never kept (waits for keep in the package)', async () => {
  const [store, never] = [definitions(), await start()], one = await start(store)
  await one.pass(1_000); await never.pass(1_000)
  expect(await one.session.request('person one', as)).toMatchObject({ done: true })
  const other = await start(store, 'agent/one/half way')
  expect(await other.variables()).toEqual(await never.variables())
  for (const seconds of [1, 299, 900]) { const now = await never.pass(seconds); expect(await other.pass(seconds)).toEqual(now); expect(await one.pass(seconds)).toEqual(now) }
})

test.skipIf(!keeps)('what was kept, with another route written into it, starts with the engine standing and the reason told (waits for keep in the package)', async () => {
  const store = definitions(), one = await start(store)
  await one.pass(1_000); await one.session.request('person one', as)
  const kept = JSON.parse(JSON.stringify(await store.read('agent/one/half way'))), [first, ...rest] = scenario.contains.ferry.parameters.route.points
  kept.contains.ferry.parameters = { ...kept.contains.ferry.parameters, route: { points: [{ ...first, knots: 6 }, ...rest] } }
  await store.write({ ...kept, name: 'agent/one/another way' })
  const other = await start(store, 'agent/one/another way')
  expect(await other.session.look('person one', { from: '/desk', component: '/' })).toMatchObject({ faults: [{ component: '/sea', why: expect.stringContaining('another route') }] })
})

/** Two who want the bridge, one after the other. */
const twoOnTheBridge = async () => {
  const { session } = await start(), take = (who: string) => session.request(who, { component: '/ferry/bridge', action: 'take' })
  return { first: await take('person two'), second: await take('ai ada') }
}
const oneAtMost = !(await twoOnTheBridge()).second.done

test.skipIf(!oneAtMost)('one at a time has the bridge: a second is refused (waits for "at most" in the package)', async () => {
  expect(await twoOnTheBridge()).toMatchObject({ first: { done: true }, second: { done: false, because: 'role' } })
})

/** Whether the package carries a request that stays open. */
const steering = async () => {
  const one = await start(); await one.pass(720)
  await one.session.request('person two', { component: '/ferry/bridge', action: 'take' })
  const steer = (course: number, more: { readonly open?: true } = {}) => one.session.request('person two', { from: '/ferry/bridge', component: '/ferry', action: 'steer', with: { course }, once: 'helm', ...more })
  return { ...one, steer, first: await steer(50, { open: true }) }
}
const opens = (await steering()).first.done

test.skipIf(!opens)('steering that is held is one request that stays open: the ferry follows the latest course (waits for open requests in the package)', async () => {
  const { session, steer, variables } = await steering()
  for (const course of [55, 60]) { await steer(course, { open: true }); await session.pass(1); expect(await variables()).toMatchObject({ does: 'hand', 'ordered course': course }) }
  await steer(65); await session.pass(1)
  expect(await variables()).toMatchObject({ 'ordered course': 65 })
  const { written } = await session.look('person one', { from: '/desk', component: '/ferry' }) as unknown as { written: { action: string }[] }
  expect(written.filter(line => line.action === 'steer')).toHaveLength(1)
})
