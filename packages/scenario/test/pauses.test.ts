// A session that works for long lets whatever else the program does have its turn between two engines. Nobody sees a step half done, and what comes of it is
// the same to the digit as without a pause.
import { expect, test } from 'bun:test'
import { type Data, type Done, type EngineCode, type Listed, type RealTime, definitionsInMemory } from '../src/index.ts'
import { ONE, PUMP, TWO, UNIT, begin, code, definition, from, scenario, town } from './town.ts'

const means = 'For a test.', EVERY = 60, WHERE = ['/', PUMP, UNIT, '/street', '/amb', '/log', '/last'], TURN = { 'an engine has': 1e9, 'an engine has to begin': 1e9 }
/** It comes after all others by its name, and shows what they gave the second before: their numbers belong together at every settled moment. */
const last: EngineCode = () => ({ compute: (_to, read) => ({ variables: { [read.engine]: { flow: read.component(PUMP)?.variables.flow ?? null, along: read.component('/amb')?.variables.along ?? null } } }) })
const all = [...town, definition('x/last', means, { engine: { code: 'last', moves: [] }, variables: { flow: { sort: 'number', means }, along: { sort: 'number', means } } }),
  scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance', at: { pos: [5, 5, 0] }, variables: { going: true } }, plant: { of: 'site/plant' }, room: { of: 'room/room' }, last: { of: 'x/last' },
    log: { of: 'tools/log', parameters: { of: ['amb.along', 'plant/unit/rcp-a.flow'] } } })]

/** The same is done in it every time. `paused`: called in each pause; without it there is none. */
const through = async (paused?: (look: () => void) => void) => {
  let real = 0, isToLook = false
  const seen: string[] = [], lists: string[] = [], halfDone: string[] = [], during: Promise<void>[] = [], port = definitionsInMemory(all)
  const { answer, session } = await begin('a/one', [], { definitions: port, code: { ...code, last }, ...(paused && { 'real time': { now: () => (real += 1), after: (seconds, does) => {
    if (seconds === 0) { if (isToLook) paused(looks); setImmediate(does) }
    return () => undefined
  }, ...TURN } satisfies RealTime }) })
  const one = (component: string): Promise<string> => session.look(ONE, { from, component }).then(gave => JSON.stringify([component, gave])),
    list = (): string => JSON.stringify([ONE, TWO].map(agent => session.listed(agent) satisfies Listed | undefined))
  /** What is seen in the pauses, and is not waited for there. */
  const looks = (): void => { lists.push(list()); for (const component of WHERE) during.push(one(component).then(x => void seen.push(x))) }
  const answers: unknown[] = [answer], settled = new Set<string>()
  const settles = async (): Promise<void> => { isToLook = false; for (const component of WHERE) settled.add(await one(component)) }
  const step = async (does: () => Promise<unknown>): Promise<void> => { const was = list(); isToLook = true; const gave = await does(); isToLook = false; answers.push(gave); halfDone.push(...lists.splice(0).filter(one => one !== was && one !== list())); await Promise.all(during.splice(0)); await settles() }
  const to = (action: string, component: string, sent?: object, more = {}): Promise<void> => step(() => session.request(ONE, { from, component, action, ...(sent && { with: sent as { [name: string]: Data } }), ...more }))
  const passes = async (seconds: number): Promise<void> => { for (let i = 0; i < seconds; i += 1) await step(() => session.pass(1)) }
  await step(() => session.request(ONE, { component: from, action: 'take' }))
  await step(() => session.look(ONE, { from, component: '/amb', open: true }, () => undefined))
  await passes(3)
  await to('stop', PUMP); await to('stop', '/amb', undefined, { tried: true }); await passes(2)
  await step(() => session.request(TWO, { component: '/room/operator', action: 'take' }))
  await to('take in', '/', { name: 'second', of: 'site/plant' }); await to('take in', '/', { name: 'third', of: 'site/plant' }, { tried: true })
  // The engine refuses these, and what was changed for them is not so.
  await to('set', '/plant/unit', { parameters: { loops: 4 } }); await to('take out', '/room'); await to('set', '/', { of: 'site/region' }, { tried: true })
  await passes(2)
  await step(() => session.keepItself(3)); await to('start', PUMP); await passes(3)
  await to('set', '/', { of: 'session/try-1/time 7' }); await passes(2)
  await to('keep', '/plant', { as: 'agent/one/plant', means }); await to('take out', '/second'); await to('set', '/', { of: 'a/one' }); await passes(2)
  await step(() => session.write()); const written = await port.read('session/try-1')
  await step(async () => { await session.rest(); return session.is }); await passes(2)
  expect((await session.look(ONE, { from, component: '/' }) as Done).time).toBeGreaterThan(0)
  await to('end', '/')
  return { answers, settled, seen, halfDone, written }
}

test('whoever looks while a session pauses in the middle of its work sees it as it was before or as it is after, and all of it comes to the same', async () => {
  let pauses = 0
  const plain = await through(), paused = await through(looks => { pauses += 1, looks() })
  expect(pauses).toBeGreaterThan(100)
  expect(paused.answers).toEqual(plain.answers)
  expect(paused.written).toEqual(plain.written)
  expect(paused.settled).toEqual(plain.settled)
  expect(paused.seen.length).toBeGreaterThan(300)
  expect([...new Set(paused.seen)].filter(x => !plain.settled.has(x))).toEqual([])
  // What sessions somebody has, and in which roles, is as right before what is being done or as right after it.
  expect(paused.halfDone).toEqual([])
})

test('an engine whose code is read first begins once the session has its turn again, and one whose code was read waits for nothing', async () => {
  const did: string[] = []
  let isRead = false
  const late: EngineCode = Object.assign(((read) => { did.push('begins'); return last(read) }) as EngineCode, { loads: async () => { if (isRead) return false; await Bun.sleep(5); did.push('read'); return isRead = true } })
  const starts = async (): Promise<string[]> => {
    did.length = 0
    const { answer } = await begin('a/one', [], { definitions: definitionsInMemory(all), code: { ...code, last: late }, 'real time': { now: () => 0, after: (seconds, does) => {
      if (seconds === 0) setImmediate(() => { did.push('turn'); does() })
      return () => undefined
    }, ...TURN } })
    expect(answer.done).toBe(true)
    return did
  }
  // Real time stands here, so it worked for none of it, and no pause is due but the one before its first engine.
  expect(await starts()).toEqual(['turn', 'read', 'turn', 'begins'])
  expect(await starts()).toEqual(['turn', 'begins'])
})
