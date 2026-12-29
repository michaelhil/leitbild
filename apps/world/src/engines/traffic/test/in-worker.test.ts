// The traffic works in a worker of its own: there it gives what it gives here, and it asks for little of what the session holds.
import { expect, test } from 'bun:test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { checkEngine, type EngineCode, isRefusal, type Named } from '@leitbild/scenario'
import { codeInOneWorker, codeInWorker } from '../../../session-server/in-worker.ts'
import { code, definitions, files, scenario, start } from './definitions.ts'

const PATH = pathToFileURL(join(import.meta.dir, '../engine.ts')).href, apart: Named<EngineCode> = { traffic: codeInWorker(PATH, 30) }

test('in a worker every car, the taxi and a steered van are where they are without one, and what does not fit is refused in the same words', async () => {
  const cab = '/traffic/van/cab'
  const drive = async (by: Named<EngineCode>): Promise<unknown[]> => {
    const { session, look, inside, act, faults } = await start(undefined, undefined, undefined, by), saw: unknown[] = []
    const all = async (): Promise<void> => { for (const name of (await inside()).sort()) saw.push([name, (await look(`/traffic/${name}`))!.variables]) }
    const steer = async (sent: object): Promise<void> => { saw.push(await session.request('ai ada', { component: '/traffic/van', action: 'steer', from: cab, with: sent as never })) }
    await session.pass(10); await all()
    await session.request('ai ada', { component: cab, action: 'take' })
    await steer({ wheel: 0.2, go: 0.5 }); await session.pass(3); await steer({}); await all()
    const car = (await inside()).filter(name => name.startsWith('car-')).sort()[0]!
    for (const [component, action, sent] of [[`/traffic/${car}`, 'take out', undefined], ['/traffic', 'set', { parameters: { level: 'busy' } }]] as const) {
      const answer = await act(component, action, sent)
      expect(answer).toMatchObject({ done: false, because: 'engine' })
      saw.push(answer)
    }
    await session.pass(30); await all()
    expect(await faults()).toBeUndefined()
    await session.request('person one', { component: '/', action: 'end', from: '/desk' })
    return saw
  }
  const there = await drive(apart), here = await drive(code)
  expect(here.length).toBeGreaterThan(20)
  expect(there).toEqual(here)
}, 60_000)

test('kept and started from what was kept in a worker, it goes on as a run never kept', async () => {
  expect(await checkEngine({ definitions: definitions(), code: apart, files, scenario: 'halden roads', 'kept at': 40, further: 30 })).toEqual([])
}, 60_000)

test('a step reads nothing of the cars the engine took in itself: in a worker each would be waited for', async () => {
  let read: string[] = []
  const counted: EngineCode = async started => {
    const engine = await code.traffic(started)
    if (isRefusal(engine)) return engine
    return { ...engine, compute: (to, now) => { read = []; return engine.compute(to, { ...now, component: name => { read.push(name); return now.component(name) }, get requested() { return now.requested }, get written() { return now.written } }) } }
  }
  const { session, inside } = await start(undefined, undefined, undefined, { traffic: counted })
  await session.pass(10)
  expect((await inside()).filter(name => name.startsWith('car-')).length).toBeGreaterThan(5)
  expect(read).toContain('/traffic/van')
  expect(read.filter(name => name.startsWith('/traffic/car-'))).toEqual([])
}, 60_000)

test('two sessions in one worker, of the same area and with other seeds, step by step beside each other: in each every car is where it is when it is alone', async () => {
  const together: Named<EngineCode> = { traffic: codeInOneWorker(PATH, 30) }, seeds = ['one', 'two']
  const begin = async (seed: string, by: Named<EngineCode>) => {
    const { session, look, inside, faults } = await start(definitions(scenario(undefined, { seed })), undefined, undefined, by)
    return {
      step: async (): Promise<unknown> => { await session.pass(5); return Promise.all((await inside()).sort().map(async name => [name, (await look(`/traffic/${name}`))!.variables])) },
      end: async (): Promise<void> => { expect(await faults()).toBeUndefined(); await session.request('person one', { component: '/', action: 'end', from: '/desk' }) },
    }
  }
  const alone = await Promise.all(seeds.map(async seed => { const one = await begin(seed, code), saw: unknown[] = []; for (let i = 0; i < 8; i += 1) saw.push(await one.step()); await one.end(); return saw }))
  const both = await Promise.all(seeds.map(seed => begin(seed, together))), saw: unknown[][] = [[], []]
  for (let i = 0; i < 8; i += 1) for (const [n, gave] of (await Promise.all(both.map(one => one.step()))).entries()) saw[n]!.push(gave)
  // One goes, and the other drives on.
  await both[0]!.end(); await both[1]!.step(); await both[1]!.end()
  expect(alone[0]).not.toEqual(alone[1]); expect(saw).toEqual(alone)
}, 60_000)
