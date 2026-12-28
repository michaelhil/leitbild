import { expect, test } from 'bun:test'
import { type Definition, definitionOver, type Seen } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { isGoalOf, senderOf, waysTo } from '../../../views/scenario/pointing.ts'
import { marksIn } from '../drawings/marks.ts'
import { callsIn, doesOf, isBusy, saidByDispatch, unitsIn } from '../seen.ts'
import { people, start } from './tried.ts'

/** A definition over those it is of, as the client gives it to a view. */
const whole = (name: string): Definition => { const own = people.get(name.replace(/#.*/, '')) as Definition; return own.of === undefined ? own : definitionOver(whole(own.of), own) }

test('the panels find calls and units in what a desk sees, the most urgent call first, in the words of the scenario', async () => {
  const { session, act, look } = await start('halden-emergency', '/instructor')
  await act('/exercise/calls/tistedal-fall', 'send', { units: ['/exercise/ambulance/amb-4'] })
  await session.pass(400)
  const all = new Map<string, Held>(), definitions = new Map<string, Definition>()
  const collect = async (name: string): Promise<void> => {
    const { contains = {}, ...own } = (await look(name)).seen as unknown as Seen, inner = Object.keys(contains).map(one => (name === '/' ? `/${one}` : `${name}/${one}`))
    all.set(name, { ...own, name, contains: inner })
    if (own.of !== undefined) definitions.set(own.of, whole(own.of))
    for (const one of inner) await collect(one)
  }
  await collect('/')
  const given = { all, definitions }, said = saidByDispatch(given), calls = callsIn(given, said), units = unitsIn(given)
  expect(calls.length).toBeGreaterThan(3)
  expect(calls.map(({ rank }) => rank)).toEqual(calls.map(({ rank }) => rank).sort())
  expect(units.filter(({ moves }) => moves)).toHaveLength(10)
  expect(units.filter(({ moves }) => !moves).map(({ name }) => name)).toEqual(['/exercise/halden-clinic', '/exercise/remmen-triage'])
  const sent = units.find(({ label }) => label === 'A4')!, free = units.find(({ label }) => label === 'Patrol 1')!
  expect(doesOf(free, said)).toBe('free')
  expect(isBusy(free)).toBe(false)
  expect(doesOf(sent, said)).not.toBe('free')
})
test('only what says a place becomes a mark', () => {
  expect(marksIn({ list: [{ lon: 1, lat: 2, label: 'a' }, { label: 'nowhere' }] })).toEqual([{ lon: 1, lat: 2, label: 'a' }])
  expect(marksIn(undefined)).toEqual([])
})

test('a unit is sent by pointing on the map at a call, a site or a place, and what is sent is done; a site is sent nowhere', async () => {
  const { act, look } = await start('halden-emergency', '/instructor'), AMB = '/exercise/ambulance/amb-4', CALL = '/exercise/calls/tistedal-fall'
  const held = async (name: string): Promise<Held> => { const { contains: _, ...own } = (await look(name)).seen as unknown as Seen; return { ...own, name, contains: [] } }
  const senderIn = async (name: string) => { const its = await held(name); return senderOf(its, whole(its.of!), () => true) }
  const isGoal = async (name: string) => { const its = await held(name); return isGoalOf((await senderIn(AMB))!, its, whole(its.of!)) }
  expect(await Promise.all([CALL, '/exercise/halden-clinic', '/exercise/remmen-triage', '/exercise/ambulance/amb-1'].map(isGoal))).toEqual([true, true, true, false])
  expect(await senderIn('/exercise/halden-clinic')).toBeUndefined()
  const [free, ...more] = waysTo((await senderIn(AMB))!, { name: CALL })
  expect([free!.sent, more]).toEqual([{ to: [CALL] }, []])
  expect(await act(AMB, 'order', free!.sent)).toMatchObject({ done: true })
  // Now it is busy: behind what it does, or now, and the call it drops is named.
  const at = { lon: 11.39, lat: 59.13 }, [after, now, ...others] = waysTo((await senderIn(AMB))!, { at })
  expect([after!.sent, now!.sent, others]).toEqual([{ stops: { list: [at] }, when: 'after' }, { stops: { list: [at] }, when: 'now', drops: CALL }, []])
  expect(await act(AMB, 'order', after!.sent)).toMatchObject({ done: true })
  expect(await act(AMB, 'order', now!.sent)).toMatchObject({ done: true })
  expect((await held(AMB)).variables?.call).toBeUndefined()
})

test('the mark of a unit and of a call has a sign for all it can do, and a site has none; no two that mean something else look alike', () => {
  type States = { readonly [is: string]: { readonly says: string; readonly sign: string; readonly colour: string } }
  const statesOf = (name: string): States | undefined => whole(name).visuals!.map!.states as unknown as States | undefined
  for (const name of ['dispatch/ambulance', 'dispatch/tank', 'dispatch/call']) expect(Object.keys(statesOf(name)!).sort()).toEqual([...whole(name).variables!.does!['one of'] as string[]].sort())
  for (const name of ['clinic', 'hospital', 'depot', 'objective', 'observation-post', 'triage-post']) expect(statesOf(`dispatch/${name}`)).toBeUndefined()
  const looks = new Map<string, string>()
  for (const { says, sign, colour } of [...Object.values(statesOf('dispatch/unit')!), ...Object.values(statesOf('dispatch/call')!)]) {
    expect(looks.get(`${sign} ${colour}`) ?? says).toBe(says)
    looks.set(`${sign} ${colour}`, says)
  }
})
