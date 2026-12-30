import { expect, test } from 'bun:test'
import { checkEngine, type Definition, type EngineCode, isRefusal, type Seen, startSession } from '@leitbild/scenario'
import { code, definitions, LOADS, people, scenario } from './tried.ts'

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

// The second is empty in a session where no unit has set out.
test.each(['can be taken back', 'goes to'])('a session that rested with an earlier version of this engine, without "%s", says so when it is woken, and one of this version goes on', async LATER => {
  const by = 'person one', unit = people.get('dispatch/unit') as Definition
  // The earlier version: its definition of a unit has not got the variable, and the engine does not tell it.
  const { [LATER]: _, ...variables } = unit.variables!, earlier: Definition = { ...unit, variables }
  const without = <T>(gave: T): T => JSON.parse(JSON.stringify(gave, (name, x) => (name === LATER ? undefined : x))) as T
  const before: EngineCode = async read => {
    const engine = await code.dispatch!(read)
    return isRefusal(engine) ? engine : { ...engine, compute: async (to, now) => without(await engine.compute(to, now)) }
  }
  const said = scenario({ truck: { of: 'supply-run/payload-truck', at: { lon: 11.38, lat: 59.13 }, parameters: { label: 'Truck', payload: 800 } } })
  const woken = async (isEarlier: boolean) => {
    const held = definitions(...(isEarlier ? [earlier] : []), said), first = await startSession({ definitions: held, code: isEarlier ? { ...code, dispatch: before } : code, name: 'one', by, scenario: 'tried' })
    if (first.session === undefined) throw new Error(JSON.stringify(first.answer))
    await first.session.request(by, { component: '/desk', action: 'take' })
    await first.session.pass(5)
    await first.session.rest()
    if (isEarlier) await held.write(unit)
    const { answer, session } = await startSession({ definitions: held, code, name: 'one', by, scenario: 'session/one' })
    if (session === undefined) throw new Error(JSON.stringify(answer))
    // What the page reads to say it at the top, and to offer no order.
    const told = async (component: string) => (await session.look(by, { from: '/desk', component }) as { readonly seen: Seen }).seen
    expect([(await told('/')).session?.['goes on'], ((await told('/truck'))['may be requested'] ?? []).length > 0]).toEqual(isEarlier ? [false, false] : [undefined, true])
    return (answer as { readonly faults?: readonly { readonly component: string; readonly why: string }[] }).faults ?? []
  }
  expect(await woken(false)).toEqual([])
  expect(await woken(true)).toEqual([{ component: '/dispatch', why: expect.stringMatching(/^this engine stands since .*: This session was kept by an earlier version of the dispatch engine and cannot go on: start the scenario anew$/) }])
})

test('a unit that is steered while the session rests goes on from there as it was turned and as fast as it went, with nobody\'s hand on it', async () => {
  const by = 'person one', held = definitions(scenario({ truck: { of: 'supply-run/payload-truck', at: { lon: 11.38, lat: 59.13 }, parameters: { label: 'Truck', payload: 800 } } }))
  const opens = async (scenario: string) => { const { answer, session } = await startSession({ definitions: held, code, name: 'one', by, scenario }); if (session === undefined) throw new Error(JSON.stringify(answer)); return session }
  const now = async (session: Awaited<ReturnType<typeof opens>>) => { const { at, heading, 'goes at': speed, 'by hand': byHand } = ((await session.look(by, { from: '/desk', component: '/truck' })) as { readonly seen: { readonly variables: Record<string, unknown> } }).seen.variables; return { at, heading, speed: speed as number, byHand } }
  const first = await opens('tried')
  for (const role of ['/desk', '/truck/crew']) await first.request(by, { component: role, action: 'take' })
  await first.pass(1)
  expect(await first.request(by, { from: '/truck/crew', component: '/truck', action: 'steer', with: { wheel: 0.5, go: 1 } })).toMatchObject({ done: true })
  await first.pass(4)
  const was = await now(first)
  expect(was.speed).toBeGreaterThan(8); expect(was.heading).toBeGreaterThan(180)
  await first.rest()
  const again = await opens('session/one')
  expect(await now(again)).toEqual(was)
  await again.pass(1)
  const next = await now(again)
  expect(next.byHand).toBe(true); expect(next.at).not.toEqual(was.at); expect(next.speed).toBeCloseTo(was.speed - 3, 1)
})
