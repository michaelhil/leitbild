import { expect, test } from 'bun:test'
import { start } from './tried.ts'

const DESKS = ['/blue-one-person', '/civil-desks', '/blue-military'] as const

test('each desk of halden-border sees and requests what its role lists, and of the other side only what was found', async () => {
  const { session, take, act, look, at } = await start('halden-border', '/controller')
  for (const desk of DESKS) {
    expect(await take(desk, 'person two')).toMatchObject({ done: true })
    for (const hidden of ['/red', '/red/red-armour/red-tank-1', '/moments']) expect({ desk, hidden, done: (await look(hidden, desk, 'person two')).done }).toEqual({ desk, hidden, done: false })
    // Whoever sits at one of them alone lets the time pass, and sees nothing of what is to come.
    for (const speed of [0, 1]) expect(await act('/moments/speed', 'set speed', { speed }, desk, 'person two')).toMatchObject({ done: true })
    expect(JSON.stringify(await look('/blue', desk, 'person two'))).not.toMatch(/red-tank|red-recce/)
  }
  const order = { stops: { list: [{ lon: 11.46, lat: 59.135 }] } }
  expect(await act('/blue/blue-armour/blue-tank-1', 'order', order, '/civil-desks', 'person two')).toMatchObject({ done: false, because: 'role' })
  expect(await act('/blue/blue-armour/blue-tank-1', 'order', order, '/blue-military', 'person two')).toMatchObject({ done: true })
  expect(await act('/blue/ems/amb-1', 'recall', undefined, '/blue-military', 'person two')).toMatchObject({ done: false, because: 'role' })
  let found: readonly { readonly is: string; readonly what?: string }[] = []
  const calls = new Set<string>()
  for (let time = 0; time < 1_800; time += 30) {
    await session.pass(30)
    const now = ((await at('/blue', '/blue-military', 'person two')).contacts as { list: typeof found } | undefined)?.list ?? []
    if (now.length > found.length) found = now
    for (const name of Object.keys(((await look('/blue/calls')).seen as { contains?: object }).contains ?? {})) calls.add(name)
  }
  expect((await look('/')).faults).toBeUndefined()
  expect(found.length).toBeGreaterThan(0)
  expect(JSON.stringify(found)).not.toMatch(/red-(tank|recce)|"\//)
  // A unit that was hit makes a call, and it comes in as any other call does.
  const hit = [...calls].filter(name => / hit \d+$/.test(name))
  expect(hit.length).toBeGreaterThan(0)
}, 20_000)
