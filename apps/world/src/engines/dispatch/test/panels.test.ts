import { expect, test } from 'bun:test'
import { type Definition, definitionOver, type Seen } from '@leitbild/scenario'
import type { Held } from '../../../views/held.ts'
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
