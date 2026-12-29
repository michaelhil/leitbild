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
  }
  for (const [desk, hidden] of [['/civil-desks', '/blue'], ['/blue-military', '/blue'], ['/blue-one-person', '/red/contacts']] as const) expect({ desk, hidden, done: (await look(hidden, desk, 'person two')).done }).toEqual({ desk, hidden, done: false })
  const order = { stops: { list: [{ lon: 11.46, lat: 59.135 }] } }
  expect(await act('/blue/blue-armour/blue-tank-1', 'order', order, '/civil-desks', 'person two')).toMatchObject({ done: false, because: 'role' })
  expect(await act('/blue/blue-armour/blue-tank-1', 'order', order, '/blue-military', 'person two')).toMatchObject({ done: true })
  expect(await act('/blue/ems/amb-1', 'recall', undefined, '/blue-military', 'person two')).toMatchObject({ done: false, because: 'role' })
  let found: readonly { readonly is: string; readonly what?: string }[] = []
  const calls = new Set<string>(), told: (typeof found)[number][] = []
  for (let time = 0; time < 1_800; time += 30) {
    await session.pass(30)
    const now = ((await at('/blue/contacts', '/blue-military', 'person two')).contacts as { list: typeof found } | undefined)?.list ?? []
    if (now.length > found.length) found = now
    told.push(...now)
    for (const name of Object.keys(((await look('/blue/calls')).seen as { contains?: object }).contains ?? {})) calls.add(name)
  }
  expect((await look('/')).faults).toBeUndefined()
  expect(found.length).toBeGreaterThan(0)
  expect(JSON.stringify(found)).not.toMatch(/red-(tank|recce)|"\//)
  // The side is told once it is known whose it is, in words and in the colour the scenario gives it, and not before.
  expect(told.filter(({ is }) => is === 'identified').length).toBeGreaterThan(0)
  for (const one of told) expect(one).toMatchObject(one.is === 'identified' ? { side: 'Red', 'side colour': '#dc2626', label: expect.stringMatching(/^Contact \d+ · Red$/) } : { is: one.is })
  for (const one of told.filter(({ is }) => is === 'contact')) { expect(one).not.toHaveProperty('side'); expect(one).not.toHaveProperty('side colour'); expect(one).not.toHaveProperty('what') }
  // A unit that was hit makes a call, and it comes in as any other call does.
  const hit = [...calls].filter(name => / hit \d+$/.test(name))
  expect(hit.length).toBeGreaterThan(0)
}, 20_000)

/** Each desk with the place of its calls, and that of the other. */
const APART = [
  { desk: '/civil-desks', own: '/blue/calls', other: '/blue/military-calls', units: ['/blue/ems', '/blue/police', '/blue/fire'], hidden: ['/blue/blue-recce', '/blue/blue-armour'] },
  { desk: '/blue-military', own: '/blue/military-calls', other: '/blue/calls', units: ['/blue/blue-recce', '/blue/blue-armour'], hidden: ['/blue/ems', '/blue/police', '/blue/fire'] },
] as const

test('a desk of halden-border sees its own calls, and nothing it can look at or ask tells of one of the other', async () => {
  const { session, take, act, look } = await start('halden-border', '/controller'), by = 'person two'
  for (const { desk } of APART) expect(await take(desk, by)).toMatchObject({ done: true })
  /** The calls that lie at a place, as the controller sees them: their names and what they are called. */
  const callsAt = async (place: string): Promise<readonly string[]> => {
    const names = Object.keys(((await look(place)).seen as unknown as { readonly contains?: object } | undefined)?.contains ?? {})
    return (await Promise.all(names.map(async name => [`${place}/${name}`, String(((await look(`${place}/${name}`)).seen as unknown as { readonly parameters?: { readonly label?: string } } | undefined)?.parameters?.label)]))).flat()
  }
  type Told = { readonly contains?: Readonly<Record<string, unknown>> }
  /** Everything a desk is told, look by look, from the top down to what it may see. */
  const toldTo = async (desk: string): Promise<string> => {
    const { sees } = ((await look(desk)).seen as unknown as { readonly role: { readonly sees: readonly string[] } }).role, told: string[] = []
    const collect = async (name: string): Promise<void> => {
      const gave = await look(name, desk, by), seen = gave.seen as unknown as Told | undefined
      told.push(JSON.stringify(gave))
      for (const inner of Object.keys(seen?.contains ?? {})) await collect(name === '/' ? `/${inner}` : `${name}/${inner}`)
    }
    expect(sees.length).toBeGreaterThan(5)
    for (const name of ['/', ...sees.map(one => (one.startsWith('/') ? one : `/${one}`))]) await collect(name)
    // And every line that was written since the start, as far as its role is told them.
    told.push(JSON.stringify(await session.look(by, { from: desk, since: 0 })))
    return told.join('\n')
  }
  // Both have units under way when it is looked, so that plans, orders and what would be sent are told.
  await session.pass(200)
  expect(await act('/blue/calls/call-1', 'send', { units: ['/blue/ems/amb-1'] }, '/civil-desks', by)).toMatchObject({ done: true })
  expect(await act('/blue/military-calls/blue-screen', 'send', { units: ['/blue/blue-recce/blue-recce-1'] }, '/blue-military', by)).toMatchObject({ done: true })
  for (const time of [30, 700, 300]) {
    await session.pass(time)
    for (const { desk, own, other, units, hidden } of APART) {
      const [mine, not] = await Promise.all([callsAt(own), callsAt(other)]), all = await toldTo(desk)
      expect(mine.length).toBeGreaterThan(0); expect(not.length).toBeGreaterThan(0)
      for (const said of mine) expect({ desk, said, is: all.includes(said) }).toEqual({ desk, said, is: true })
      for (const said of not) expect({ desk, said, is: all.includes(said) }).toEqual({ desk, said, is: false })
      for (const name of [other, ...hidden]) expect({ desk, name, done: (await look(name, desk, by)).done }).toEqual({ desk, name, done: false })
      // What a unit is asked, it tells of the calls of its own desk; and none can be sent to a call of the other.
      for (const group of units) for (const unit of Object.keys(((await look(group)).seen as unknown as Told | undefined)?.contains ?? {})) {
        const asked = await act(`${group}/${unit}`, 'options', undefined, desk, by), text = JSON.stringify(asked)
        for (const said of not) expect({ unit, said, is: text.includes(said) }).toEqual({ unit, said, is: false })
      }
    }
  }
  // Tried last, since a desk's own refused request stands among its lines, with the name it gave. The refusal does not say what that call is.
  for (const { desk, other, units } of APART) {
    const [name, label] = await callsAt(other), refused = await act(`${units[0]}/${desk === '/civil-desks' ? 'amb-2' : 'blue-recce-2'}`, 'order', { to: [name!] }, desk, by)
    expect(refused).toMatchObject({ done: false }); expect(JSON.stringify(refused)).not.toContain(label!)
  }
  // The colour of a side goes with its name, on what the desk sees of its own units.
  expect((await look('/blue/ems/amb-2', '/civil-desks', by)).seen).toMatchObject({ variables: { side: 'Blue', 'side colour': '#2563eb' } })
}, 30_000)

test('whoever leads all of Blue sees the calls of both desks, and a unit is told only of those for its group', async () => {
  const { session, take, act, look } = await start('halden-border', '/controller'), by = 'person two', desk = '/blue-one-person'
  expect(await take(desk, by)).toMatchObject({ done: true })
  await session.pass(200)
  for (const name of ['/blue/calls/call-1', '/blue/military-calls/blue-screen']) expect(await look(name, desk, by)).toMatchObject({ done: true })
  const asked = async (unit: string): Promise<readonly string[]> => ((await act(unit, 'options', undefined, desk, by)) as unknown as { readonly tells: { readonly calls: readonly { readonly name: string }[] } }).tells.calls.map(({ name }) => name)
  const [civil, military] = [await asked('/blue/ems/amb-1'), await asked('/blue/blue-recce/blue-recce-1')]
  expect(civil).toContain('/blue/calls/call-1'); expect(civil.every(name => name.startsWith('/blue/calls/'))).toBe(true)
  expect(military).toContain('/blue/military-calls/blue-screen'); expect(military.every(name => name.startsWith('/blue/military-calls/'))).toBe(true)
}, 20_000)
