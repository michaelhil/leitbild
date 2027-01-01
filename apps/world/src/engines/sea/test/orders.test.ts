// What a person is offered of a ferry fits what it does: every button that stands is done, and none that is left out would have changed
// anything. And the helm warns far off the route, and says nothing of a shore it does not know.
import { expect, test } from 'bun:test'
import type { Data, Named, Visual } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import vessel from '../definitions/sea/vessel.json' with { type: 'json' }
import { calledBy, calledNow } from '../../../views/visuals.ts'
import { FAR, isSteerable, offRoute, warnedOf } from '../off-route.ts'
import { alone, ferry, route } from './definitions.ts'

const text = vessel.visuals.text as unknown as Visual
const called = (variables: Named<Data>, action: string): string | undefined => calledNow(text, { name: '/ferry', contains: [], variables } as Held, action, calledBy(action, (vessel.actions as Named<{ readonly label?: string }>)[action]))

test('on a whole crossing and while it waits, the buttons for sail and wait are those the engine would carry out', async () => {
  const one = alone(), seen = new Map<string, readonly (string | undefined)[]>()
  const tries = async (): Promise<void> => {
    const { variables, time } = one
    for (const action of ['sail', 'wait']) {
      const { done } = await alone(ferry, variables, time).request(action, {}, '/desk')
      expect({ does: variables.does, waits: variables.waits, action, offered: called(variables, action) !== undefined }).toEqual({ does: variables.does, waits: variables.waits, action, offered: done })
    }
    seen.set(`${String(variables.does)} ${String(variables.waits)}`, [called(variables, 'sail'), called(variables, 'wait')])
  }
  await one.compute(0); await tries()
  while (one.time < 2_400) { await one.pass(60); await tries() }
  // From open water on, once told to wait where it is and once told to wait at the berth.
  const waits = alone(); await waits.pass(900); await waits.request('wait', {}, '/desk'); await waits.pass(300)
  expect([called(waits.variables, 'sail'), called(waits.variables, 'wait')]).toEqual(['Sail on', undefined])
  const lies = alone(); await lies.compute(0); await lies.request('wait', {}, '/desk')
  expect([called(lies.variables, 'sail'), called(lies.variables, 'wait')]).toEqual(['Leave now', undefined])
  expect(seen.get('lies no')).toEqual(['Leave now', 'Wait'])
  expect(seen.get('sails no')).toEqual([undefined, 'Wait'])
  expect([...seen.keys()]).toContain('docks no')
})

test('steered by hand it is offered neither, and is asked whether it would come in; an action no visual names is called by its label or its name', async () => {
  const one = alone(); await one.pass(900); one.take(true); await one.pass(1)
  expect(one.variables.does).toBe('hand')
  expect(['sail', 'wait', 'way back', 'leaves out', 'steer'].map(action => called(one.variables, action))).toEqual([undefined, undefined, 'Would it come in from here?', 'What its motion leaves out', 'Steer'])
  expect([calledNow(undefined, { name: '/x', contains: [] } as Held, 'sail'), calledNow({}, { name: '/x', contains: [] } as Held, 'toString')]).toEqual(['sail', 'toString'])
})

test('on its route the helm says nothing; steered away from it, it says how far off it is, and never that a place is clear', async () => {
  const one = alone(), said = route as unknown as Data
  for (let i = 0; i < 20; i += 1) { await one.pass(100); expect(warnedOf(offRoute(one.variables.at, said))).toBeUndefined() }
  const away = alone(); await away.pass(900); away.take(true); await away.pass(1)
  await away.request('steer', { course: 180, speed: 12 }); await away.pass(300)
  const off = offRoute(away.variables.at, said)!
  expect(off).toBeGreaterThan(FAR)
  expect(warnedOf(off)).toMatch(/^It is [\d.]+ k?m off its route\. The shore and shallow water may be near, and nothing here knows them/)
  expect([warnedOf(642), warnedOf(1_449)].map(words => words?.slice(0, 26))).toEqual(['It is 640 m off its route. ', 'It is 1.4 km off its route.'].map(words => words.slice(0, 26)))
  // Beyond its ends the nearest place is the end, and where nothing says where, nothing is said.
  expect(offRoute({ lon: 0, lat: 0.01 }, { points: [{ at: { lon: 0, lat: 0 } }, { at: { lon: 0.01, lat: 0 } }] })).toBeCloseTo(1113.2, 0)
  expect(offRoute({ lon: 0.02, lat: 0 }, { points: [{ at: { lon: 0, lat: 0 } }, { at: { lon: 0.01, lat: 0 } }] })).toBeCloseTo(1113.2, 0)
  expect([offRoute(undefined, said), offRoute({ lon: 1, lat: 1 }, null), warnedOf(undefined)]).toEqual([undefined, undefined, undefined])
  expect(['lies', 'docks', 'sails', 'stopped', 'hand', undefined].map(isSteerable)).toEqual([false, false, true, true, true, true])
})
