import { expect, test } from 'bun:test'
import { checkEngine } from '@leitbild/scenario'
import { code, definitions, LOADS, scenario } from './tried.ts'

/** The standard check of an engine: kept in the middle of something and gone on with, it does what it would have done. */
test('kept with units on their way, at a call and with orders behind, it goes on as it was', async () => {
  const small = scenario({
    clinic: { of: 'dispatch/clinic', at: { lon: 11.41, lat: 59.13 } },
    truck: { of: 'supply-run/payload-truck', at: { lon: 11.38, lat: 59.13 }, parameters: { label: 'Truck', payload: 800 }, contains: { weather: { of: 'weather/probe' } } }, weather: { of: 'weather/weather', parameters: { visibility: 900, wetness: 0.8 } },
    calls: { of: 'dispatch/calls', contains: { kitchen: { of: 'supply-run/supply', at: { lon: 11.39, lat: 59.13 } }, school: { of: 'supply-run/supply', at: { lon: 11.4, lat: 59.14 } } } },
  }, { loads: LOADS })
  const requests = [
    { time: 5, component: '/calls/kitchen', action: 'send', with: { units: ['/truck'] } }, { time: 8, component: '/truck', action: 'order', with: { to: ['/calls/school'], when: 'after' } }, { time: 9, component: '/clinic', action: 'close for arrivals' },
    { time: 55, component: '/calls/school', action: 'set', with: { parameters: { priority: 'P1' } } },
  ]
  for (const at of [12, 55, 170]) expect({ at, faults: await checkEngine({ definitions: definitions(small), code, scenario: 'tried', 'kept at': at, further: 200, requests }) }).toEqual({ at, faults: [] })
})

test('halden-border kept in the middle of a fight goes on as it was', async () => {
  expect(await checkEngine({ definitions: definitions(), code, scenario: 'halden-border', 'kept at': 905, further: 300, requests: [{ time: 100, component: '/blue/calls/call-1', action: 'send', with: { units: ['/blue/ems/amb-1'] } }] })).toEqual([])
}, 20_000)
