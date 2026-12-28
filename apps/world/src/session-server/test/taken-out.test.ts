// A component that an engine has moved is taken out, or set to be of another definition, and brought back from what the session kept
// of it, on the disk of this server: it stands where it stood, with its variables, after a new start of the server too.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Data, Done, Named, Seen } from '@leitbild/scenario'
import { REAL, type Running, one, start, temporary } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), running = await start(place.folder, {}, REAL) }, 60_000)
afterEach(async () => { await running.close(); await place.clean() })

/** A session of one of World's scenarios that runs by itself, ten times as fast, and what this test does in it. */
const begun = async (scenario: string, from: string, component: string) => {
  const { session } = await running.send(one, { do: 'start', scenario }) as Done
  const done = async (to: string, action: string, sent?: Named<Data>): Promise<Done> => {
    const answer: Answer = await running.send(one, { do: 'request', session: session!, component: to, action, ...(action === 'take' ? {} : { from }), ...(sent && { with: sent }) })
    if (!answer.done) throw new Error(`${action} ${to}: ${JSON.stringify(answer)}`)
    return answer
  }
  const now = async (): Promise<Named<Data>> => {
    const { at, parameters, variables } = (await running.send(one, { do: 'look', session: session!, from, component }) as Done).seen as Seen
    return { at: at as Data, parameters: parameters!, variables: variables! }
  }
  await done(from, 'take')
  await done('/', 'set', { session: { speed: 10, 'when left': { it: 'runs on' } } })
  /** Until the engine has moved it from where the scenario put it. */
  const moved = async (): Promise<Named<Data>> => {
    const first = placeOf(await now())
    for (let i = 0; i < 12; i += 1) { await running.pass(5); const is = await now(); if (!sameData(placeOf(is), first)) return is }
    throw new Error(`${component} was not moved`)
  }
  return { done, now, moved, name: session! }
}
const again = async (): Promise<void> => { await running.close(); running = await start(place.folder, {}, REAL) }
const sameData = (a: Data, b: Data): boolean => Bun.deepEquals(a, b)
const placeOf = (is: Named<Data>): Named<Data> => (is.variables as Named<Data>).at as Named<Data>

test('a ferry on its way is taken out and taken in again as it was, after a new start of the server too, and sails on', async () => {
  const from = '/desk', { done, now, moved, name } = await begun('horten-moss-ferry', from, '/ferry'), was = await moved()
  const back = (await done('/ferry', 'take out')).was as Named<Data>
  expect(back.of).toMatch(new RegExp(`^session/${name}/taken out \\d+$`))
  await done('/', 'take in', back)
  expect(await now()).toEqual(was)
  // What it was lies on the disk of the server.
  const later = (await done('/ferry', 'take out')).was as Named<Data>
  await again()
  await done(from, 'take')
  await done('/', 'take in', later)
  expect(await now()).toEqual(was)
  await again()
  expect(await now()).toEqual(was)
  await running.pass(3)
  expect(placeOf(await now())).not.toEqual(placeOf(was))
  expect(running.told).toEqual([])
}, 60_000)

test('an ambulance on its way is taken out and taken in again: at once as it was, and later where it stood, and free', async () => {
  const from = '/instructor', around = '/exercise/ambulance', unit = `${around}/amb-4`, { done, now, moved } = await begun('halden-emergency', from, unit)
  await done(unit, 'order', { stops: { list: [{ lon: 11.3898, lat: 59.1213 }] } })
  const was = await moved()
  await done(around, 'take in', (await done(unit, 'take out')).was as Named<Data>)
  expect(await now()).toEqual(was)
  const later = (await done(unit, 'take out')).was as Named<Data>
  await again()
  await done(from, 'take')
  await done(around, 'take in', later)
  // Its dispatch has gone on without it, and its order with it.
  const is = await now()
  expect(placeOf(is)).toEqual(placeOf(was))
  expect(is).toMatchObject({ at: was.at!, parameters: was.parameters!, variables: { does: 'available' } })
  expect(running.told).toEqual([])
}, 60_000)

test('a train on its way is set to be of another definition, and set back to what it was, after a new start of the server too', async () => {
  const from = '/desk', train = '/train-8104', { done, now, moved, name } = await begun('two-trains-one-track', from, train), was = await moved()
  const another = `session/${name}/another`
  await done(train, 'keep', { as: another, means: 'Another train.' })
  const back = (await done(train, 'set', { of: another })).was as Named<Data>
  expect(back.of).toMatch(/\/taken out \d+$/)
  await again()
  await done(from, 'take')
  await done(train, 'set', back)
  expect(await now()).toEqual(was)
  expect(running.told).toEqual([])
}, 60_000)
