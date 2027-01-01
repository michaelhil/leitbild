// What the client does by itself, with the way to the server in the test's hand: it holds a look, applies what differs, opens a
// broken look again, sends again what did not get through.
import { expect, test } from 'bun:test'
import { type Answer, type Line, type Message, SENT_AGAIN } from '@leitbild/scenario'
import { RESTS, type Told, type Transport, type Watch, createClient, isLine, namesIn, saidBy } from '../src/index.ts'

let names = 0
const clientOver = (transport: Transport) => createClient({ transport, wait: async () => undefined, newName: () => `name-${++names}` })
/** A way to the server by hand: what is sent is held, and each open look is told or broken by the test. */
const byHand = (answers: (message: Message) => Answer | Error) => {
  const sent: Message[] = [], open: { readonly look: Message; readonly again: Message[]; readonly told: (answer: Answer) => void; readonly broken: (why: string) => void; closed: boolean }[] = []
  const transport: Transport = {
    send: async message => { sent.push(message); const answer = answers(message); if (answer instanceof Error) throw answer; return answer },
    open: (look, told, broken) => { const one = { look, again: [] as Message[], told, broken, closed: false }; open.push(one); return { send: message => { one.again.push(message) }, close: () => { one.closed = true } } },
  }
  return { sent, open, client: clientOver(transport) }
}
const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

test('a line is the same one whenever it was written in real time, and whether or not it counts now', () => {
  const line: Line = { n: 3, time: 2, component: '/a', variables: { on: true }, 'written at': '2026-12-31T09:12:05Z' }, { 'written at': _at, ...old } = line
  expect([isLine(line, old), isLine(line, { ...line, 'written at': '2026-12-31T09:12:09Z', undone: 7 }), isLine(line, { ...line, variables: { on: false } })]).toEqual([true, true, false])
})

test('a broken look is opened again from the first line that is held, and the view is told what came meanwhile', async () => {
  const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }, { name: '/a/b' }], n: 1, time: 0 })), told: Told[] = [], line4 = { n: 4, time: 2, component: '/a', variables: { on: false } }
  const watching = client.session('s').watch('/desk', each => told.push(each))
  await settle()
  expect(open.map(({ look }) => look)).toEqual([{ do: 'look', session: 's', from: '/desk', component: '/a', open: true }])
  open[0]!.told({ done: true, seen: { name: '/a', contains: { b: { of: 'x/y#1' } } }, written: [line4], n: 4, time: 2 })
  const watch = await watching as Watch
  open[0]!.broken('lost')
  expect([watch.is, watch.why, watch.components.size]).toEqual(['broken', 'lost', 2])
  await settle()
  expect(open[1]!.look).toMatchObject({ component: '/a', open: true, since: 3 })
  open[1]!.told({ done: true, seen: { name: '/a', contains: { c: { of: 'x/y#1' } } }, written: [line4, { n: 5, time: 3, component: '/a', variables: { on: true } }], n: 5, time: 3 })
  expect([watch.is, watch.why, watch.time]).toEqual(['open', undefined, 3])
  expect(told.at(-1)).toMatchObject({ came: ['/a/c'], went: ['/a/b'] })
  expect([told.at(-1)!.written.map(({ n }) => n), watch.lines.map(({ n }) => n)]).toEqual([[5], [4, 5]])
  open[1]!.told({ done: false, why: 'The role is gone.', instead: 'Take it again.', because: 'role' })
  expect([watch.is, watch.why, open[1]!.closed, watch.components.size]).toEqual(['over', 'The role is gone.', true, 0])
})

test('a look that was open and is one too many when it comes back is tried again; the first that is one too many is not', async () => {
  const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }], n: 1, time: 0 })), many: Answer = { done: false, because: 'limit', why: 'An agent looks at most 9 times.', instead: 'Wait a little.' }
  const watching = client.session('s').watch('/desk', () => undefined)
  await settle()
  open[0]!.told({ done: true, seen: { name: '/a', of: 'x/y#1' }, n: 1, time: 0 })
  const watch = await watching as Watch
  open[0]!.broken('lost')
  await settle()
  open[1]!.told(many)
  expect([watch.is, watch.why, watch.components.size]).toEqual(['broken', 'An agent looks at most 9 times.', 1])
  await settle()
  open[2]!.told({ done: true, seen: { name: '/a', of: 'x/y#1' }, n: 1, time: 0 })
  expect(watch.is).toBe('open')
  const second = client.session('s').watch('/desk', () => undefined)
  await settle()
  open[3]!.told(many)
  expect((await second as Watch).is).toBe('over')
})

test('after a server that ended hard an open page misses no line, also where the server is past the number and the time that were held', async () => {
  const line = (n: number, time: number, on: boolean, component = '/a') => ({ n, time, component, variables: { on } }), part = (name: string) => ({ name, of: 'x/y#1' }), told: Told[] = []
  const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }, { name: '/b' }], n: 1, time: 0 })), watching = client.session('s').watch('/desk', each => told.push(each))
  await settle()
  const sinces = (from: number) => open.slice(from).map(({ look }) => (look as { since?: number }).since)
  open[0]!.told({ done: true, seen: part('/a'), written: [line(3, 30, true)], n: 4, time: 40 }); open[1]!.told({ done: true, seen: part('/b'), written: [line(4, 40, true, '/b')], n: 4, time: 40 })
  const watch = await watching as Watch
  open[0]!.told({ done: true, written: [line(5, 50, true), line(6, 60, true)], n: 6, time: 60 })
  open[0]!.broken('lost'); open[1]!.broken('lost')
  await settle()
  expect(sinces(2)).toEqual([2, 3])
  // It was written last at line 4, and has long gone on from there: lines 5 and 6 are others now, and 7 is new.
  const anew = [line(3, 30, true), line(5, 45, false), line(6, 62, true), line(7, 70, false)]
  open[2]!.told({ done: true, seen: part('/a'), written: anew, n: 8, time: 80 })
  expect([told.at(-1)!.written, watch.lines]).toEqual([anew.slice(1), [anew[0]!, line(4, 40, true, '/b'), ...anew.slice(1)]])
  // Where the first line that is held is gone too, everything is looked at anew.
  open[3]!.told({ done: true, seen: part('/b'), written: [line(8, 80, true, '/b')], n: 8, time: 80 })
  expect([open[3]!.closed, sinces(4)]).toEqual([true, [0]])
  open[4]!.told({ done: true, seen: part('/b'), written: [line(4, 41, false, '/b')], n: 8, time: 80, cut: { after: '' } })
  open[4]!.told({ done: true, written: [line(8, 80, true, '/b')], n: 8, time: 80 })
  expect(watch.lines).toEqual([anew[0]!, line(4, 41, false, '/b'), ...anew.slice(1), line(8, 80, true, '/b')])
  expect([watch.is, watch.n, watch.time]).toEqual(['open', 8, 80])
  // It went back, and is not there yet: the number and the time held are the server's. A server that ends breaks every look.
  open[2]!.broken('lost'); open[4]!.broken('lost')
  await settle()
  open[5]!.told({ done: true, seen: part('/a'), written: anew.slice(0, 2), n: 5, time: 45 })
  expect([watch.n, watch.time, watch.lines.filter(({ component }) => component === '/a')]).toEqual([5, 45, anew.slice(0, 2)])
})

test('the time of a role with several places is the latest told: one that is told later takes nothing back, and all of them told an earlier time do', async () => {
  const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }, { name: '/b' }], n: 1, time: 0 })), heard: number[] = []
  const part = (name: string) => ({ name, of: 'x/y#1' }), at = (place: number, time: number): void => open[place]!.told({ done: true, n: 1, time })
  let watch: Watch | undefined
  const watching = client.session('s').watch('/desk', () => { if (watch !== undefined) heard.push(watch.time) })
  await settle()
  open[0]!.told({ done: true, seen: part('/a'), n: 1, time: 8 }); open[1]!.told({ done: true, seen: part('/b'), n: 1, time: 8 })
  watch = await watching as Watch
  at(0, 8.1); at(1, 8); at(1, 8.1); at(1, 8.2); at(0, 8.2)
  expect(heard).toEqual([8.1, 8.1, 8.1, 8.2, 8.2])
  // Set back, each place is told so.
  at(0, 3); at(1, 3); at(0, 3.1)
  expect(heard.slice(5)).toEqual([8.2, 3, 3.1])
  // One that is broken holds no time: the other goes on, and is set back alone.
  open[1]!.broken('lost'); at(0, 2)
  expect(watch.time).toBe(2)
})

test('a first answer in several is told once, whole, and nothing is sent for the rest', async () => {
  const { sent, open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }], n: 1, time: 0 })), told: Told[] = []
  const watching = client.session('s').watch('/desk', each => told.push(each))
  await settle()
  open[0]!.told({ done: true, seen: { name: '/a', contains: { b: { of: 'x/y#1' } } }, written: [{ n: 2, time: 0, component: '/a', variables: { on: true } }], n: 3, time: 1, cut: { after: 'b' } })
  expect(told).toEqual([])
  open[0]!.told({ done: true, seen: { name: '/a', contains: { c: { of: 'x/y#1' } } }, written: [{ n: 3, time: 1, component: '/a', variables: { on: false } }], n: 3, time: 1 })
  expect(told).toMatchObject([{ came: ['/a', '/a/b', '/a/c'], written: [{ n: 2 }, { n: 3 }] }])
  expect([...(await watching as Watch).components.keys()]).toEqual(['/a', '/a/b', '/a/c'])
  expect(sent.length).toBe(1)
})

test('a request that did not get through is sent again under its name; requests go in the order given', async () => {
  let fails = 1
  const { sent, client } = byHand(() => (fails-- > 0 ? new Error('no way') : { done: true, told: 'Done.' })), session = client.session('s')
  const both = await Promise.all([session.request('/r', '/a', 'stop'), session.request('/r', '/a', 'start')])
  expect(both.every(answer => answer.done)).toBe(true)
  expect(sent.map(message => (message as { action: string }).action)).toEqual(['stop', 'stop', 'start'])
  expect((sent[0] as { once: string }).once).toBe((sent[1] as { once: string }).once)
  fails = 9
  expect(await session.request('/r', '/a', 'stop')).toMatchObject({ done: false, because: 'server' })
})

test('a request that is held follows what is sent under one name, and is not taken up again by itself', async () => {
  const { open, client } = byHand(() => new Error('not asked')), told: Answer[] = []
  const held = client.session('s').hold('/r', '/a', 'steer', { course: 10 }, answer => told.push(answer))
  held.change({ course: 20 })
  expect(open[0]!.look).toMatchObject({ do: 'request', open: true, with: { course: 10 } })
  expect(open[0]!.again).toEqual([{ ...open[0]!.look, with: { course: 20 } } as Message])
  open[0]!.broken('lost')
  await settle()
  expect([open.length, told[0]]).toMatchObject([1, { done: false, because: 'server' }])
  held.close()
  expect(open[0]!.closed).toBe(true)
})

test('what is held is sent again in time for as long as it is held, as it was last; and not any more once the server has ended it', async () => {
  const waited: { readonly seconds: number; readonly goes: () => void }[] = [], sent: Message[] = [], told: Answer[] = []
  let answers: (answer: Answer) => void = () => undefined
  const transport: Transport = { send: () => { throw new Error('not asked') }, open: (_first, hears) => { answers = hears; return { send: message => { sent.push(message) }, close: () => undefined } } }
  const client = createClient({ transport, wait: seconds => new Promise(goes => waited.push({ seconds, goes })), newName: () => 'hand' })
  const held = client.session('s').hold('/r', '/a', 'steer', { go: 1 }, answer => told.push(answer)), goes = async (): Promise<void> => { waited.at(-1)!.goes(); await settle() }
  await settle()
  expect(waited).toHaveLength(0)
  answers({ done: true, told: 'Now.', 'held for': 5, n: 1, time: 1 })
  expect(waited.map(({ seconds }) => seconds)).toEqual([1])
  await goes()
  expect(sent).toMatchObject([{ with: { go: 1 }, once: 'hand', open: true }])
  // The same said again is not told again.
  answers({ done: true, told: 'Now.', 'held for': 5, n: 1, time: 2 })
  expect(told).toHaveLength(1)
  held.change({ go: 0.5 }); await goes()
  expect(sent.map(message => (message as { with: unknown }).with)).toEqual([{ go: 1 }, { go: 0.5 }, { go: 0.5 }])
  answers({ done: false, because: 'message', why: 'It has ended.', instead: 'Request it again.' }); await goes()
  expect([sent.length, told.length]).toEqual([3, 2])
})

test('a server that lets go at once, or says 0, is not flooded: one wait at a time, and never shorter than the least', async () => {
  for (const holds of [0, 0.001]) {
    const waited: { readonly seconds: number; readonly goes: () => void }[] = [], sent: Message[] = []
    let answers: (answer: Answer) => void = () => undefined
    const transport: Transport = { send: () => { throw new Error('not asked') }, open: (_first, hears) => { answers = hears; return { send: message => { sent.push(message) }, close: () => undefined } } }
    const held = createClient({ transport, wait: seconds => new Promise(goes => waited.push({ seconds, goes })), newName: () => 'hand' }).session('s').hold('/r', '/a', 'steer', { go: 1 }, () => undefined)
    for (let k = 1; k <= 4; k++) {
      answers({ done: true, told: 'Now.', 'held for': holds, n: 1, time: k })
      expect([sent.length, waited.map(({ seconds }) => seconds)]).toEqual([k - 1, Array(k).fill(SENT_AGAIN.least)])
      waited.at(-1)!.goes(); await settle()
    }
    held.close()
  }
})

test('in a page that nobody sees, whose timers stand still, what is held is sent again with what the looks tell; and they stay open until it is let go', async () => {
  const opened: { readonly first: Message; readonly tells: (answer: Answer) => void; closed: boolean }[] = [], sent: Message[] = [], waited: { readonly seconds: number; readonly goes: () => void }[] = []
  const transport: Transport = {
    send: async () => ({ done: true, seen: [{ name: '/a' }], n: 1, time: 0 }),
    open: (first, tells) => { const one = { first, tells, closed: false }; opened.push(one); return { send: message => { sent.push(message) }, close: () => { one.closed = true } } },
  }
  let now = 0
  // No timer ever goes off, but for the one that closes the looks.
  const client = createClient({ transport, wait: seconds => new Promise(goes => waited.push({ seconds, goes })), newName: () => 'hand', clock: () => now }), session = client.session('s')
  const watching = session.watch('/r', () => undefined), moves = (): void => opened[0]!.tells({ done: true, seen: { name: '/a', variables: { at: now } }, n: 1, time: now })
  await settle(); moves(); await watching
  const held = session.hold('/r', '/a', 'steer', { go: 1 }, () => undefined)
  opened[1]!.tells({ done: true, told: 'Now.', 'held for': 5, n: 1, time: 0 })
  now = 0.5; moves(); expect(sent).toHaveLength(0)
  now = 1; moves(); now = 1.5; moves(); expect(sent).toMatchObject([{ with: { go: 1 }, open: true }])
  client.rest(); waited.find(({ seconds }) => seconds === RESTS)!.goes(); await settle()
  expect(opened[0]!.closed).toBe(false)
  now = 2; moves(); expect(sent).toHaveLength(2)
  held.close()
  expect(opened[0]!.closed).toBe(true)
})

test('a list that was cut is asked for to its end, and a definition is told with what it is of', async () => {
  const { client } = byHand(message => {
    if (message.do !== 'look at definitions') throw new Error('not asked')
    if (message.name === undefined) return message.after === undefined ? { done: true, seen: [{ name: 'a' }], cut: { after: 'a' } } : { done: true, seen: [{ name: 'b' }] }
    if (message.name === 'x/base') return { done: true, seen: { form: 'definition/1', name: 'x/base#2', means: 'Base.', variables: { on: { is: true, means: 'whether it is on' } }, visuals: { map: { symbol: 'ship' } } } }
    return { done: true, seen: { form: 'definition/1', name: 'x/own#1', means: 'Own.', of: 'x/base', visuals: { text: {} } } }
  })
  expect(namesIn(await client.definitions())).toEqual(['a', 'b'])
  expect(await client.definition('x/own#1')).toMatchObject({ name: 'x/own#1', means: 'Own.', variables: { on: { is: true } }, visuals: { map: { symbol: 'ship' }, text: {} } })
})

test('a refusal is two sentences, also where the engine gave no full stop', () => {
  const refused = (why: string): string => saidBy({ done: false, because: 'engine', why, instead: 'Wait.' })
  expect([refused('It is busy'), refused('It is busy.'), refused('Is it busy?')]).toEqual(['It is busy. Wait.', 'It is busy. Wait.', 'Is it busy? Wait.'])
})

test('lines told again since the session was set back stand in the place of the old ones, and a view is given those that count unless it asked for all', async () => {
  const line = (n: number, undone?: number) => ({ n, time: n, component: '/a', variables: { on: true }, ...(undone === undefined ? {} : { undone }) }), told: Told[] = []
  for (const asks of [undefined, true] as const) {
    const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }], n: 1, time: 0 })), watching = client.session('s').watch('/desk', each => told.push(each), undefined, asks)
    await settle()
    expect((open[0]!.look as { undone?: true }).undone).toBe(asks)
    open[0]!.told({ done: true, seen: { name: '/a', of: 'x/y#1' }, written: [line(3), line(4)], n: 4, time: 4 })
    const watch = await watching as Watch
    open[0]!.told({ done: true, written: [line(4, 5), line(5)], n: 5, time: 3 })
    expect([told.at(-1)!.written, watch.lines]).toEqual([[line(5)], asks ? [line(3), line(4, 5), line(5)] : [line(3), line(5)]])
    // Broken while the session goes forward again: the line that is held is the same line, and it counts.
    open[0]!.broken('lost')
    await settle()
    open[1]!.told({ done: true, seen: { name: '/a', of: 'x/y#1' }, written: [line(3), line(4), line(5), line(6)], n: 6, time: 6 })
    expect([told.at(-1)!.written, watch.lines, open.length]).toEqual([[line(6)], [line(3), line(4), line(5), line(6)], 2])
  }
})
