// A view on a screen of another site: what it says and hears there, as that site's page of the words has it; and how the looks rest.
import { expect, test } from 'bun:test'
import type { Answer, Message } from '@leitbild/scenario'
import { RESTS, type Told, type Watch, type WindowLetIn, createClient, createScreen, screenIn } from '../src/index.ts'

const PROTOCOL = 'live-surfaces/1'
const settle = () => Bun.sleep(1)

test('it says ready, answers each hello with how it is, takes the rate from both, and says a change once', () => {
  const sent: object[] = [], rests: boolean[] = []
  let hear: (data: unknown) => void = () => undefined
  const screen = createScreen({ send: message => sent.push(message), hears: does => { hear = does }, session: '0abc-1def-2ghj-3kmn', rests: is => rests.push(is) }), run = '0abc-1def-2ghj-3kmn'
  const status = (state: string, more = {}) => ({ protocol: PROTOCOL, type: 'status', state, run, ...more }), says = (more: object) => hear({ protocol: PROTOCOL, ...more })
  expect(sent).toEqual([{ protocol: PROTOCOL, type: 'ready', operable: false }])
  // A page that starts where nobody looks is told so in the hello, and by no other word.
  says({ type: 'hello', width: 1280, height: 720, fps: 0, use: false, more: 1 })
  expect([sent.at(-1), rests, screen.rate]).toEqual([status('starting'), [true], 0])
  screen.says('live'), screen.says('live')
  expect(sent.slice(2)).toEqual([status('live')])
  says({ type: 'rate', fps: 15 }), says({ type: 'rate', fps: 'fast' }), says({ type: 'use', active: true }), says({ type: 'other' }), hear(null), hear('hello'), hear({ type: 'rate', fps: 0 })
  expect([rests, screen.rate, sent.length]).toEqual([[true, false], 15, 3])
  says({ type: 'hello' })
  expect([sent.at(-1), screen.rate]).toEqual([status('live'), 30])
  screen.says('waiting'), screen.says('ended', `It\nended.\u202e ${'x'.repeat(200)}`)
  const last = sent.at(-1) as { text: string }
  expect([sent.at(-2), last.text.slice(0, 11), last.text.length]).toEqual([status('waiting'), 'It ended. x', 140])
  screen.says('refused', 'The first.'), screen.says('refused', 'The second.')
  expect(sent.at(-1)).toEqual(status('refused', { text: 'The first.' }))
})
test('it speaks to the site around it alone, and to nobody where it is in no frame or in one of its own site', () => {
  const posted: unknown[][] = [], hears: Parameters<WindowLetIn['addEventListener']>[1][] = [], rests: boolean[] = [], around = { postMessage: (...said: unknown[]) => { posted.push(said) } }
  const window = (site: string | undefined): WindowLetIn => ({
    parent: around, location: { origin: 'https://here.test', href: 'https://here.test/', reload: () => undefined, ...(site === undefined ? {} : { ancestorOrigins: [site] }) }, document: { referrer: '' },
    localStorage: { getItem: () => null, setItem: () => undefined }, navigator: {}, addEventListener: (_, hear) => { hears.push(hear) }, removeEventListener: () => undefined, setTimeout: () => undefined,
  })
  for (const site of [undefined, 'null', 'https://here.test']) expect(screenIn(window(site), 's', () => undefined)).toBeUndefined()
  expect(posted).toEqual([])
  expect(screenIn(window('https://room.test'), 'a/b', is => rests.push(is))).toBeDefined()
  const says = { protocol: PROTOCOL, type: 'rate', fps: 0 }
  hears[0]!({ source: {}, origin: 'https://room.test', data: says }), hears[0]!({ source: around, origin: 'https://evil.test', data: says })
  expect(rests).toEqual([])
  hears[0]!({ source: around, origin: 'https://room.test', data: { ...says, type: 'hello' } })
  // A name that would not fit there is left out: the whole message would be dropped.
  expect([rests, posted.map(([, site]) => site), posted[1]![0]]).toEqual([[true], ['https://room.test', 'https://room.test'], { protocol: PROTOCOL, type: 'status', state: 'starting' }])
})

/** A client whose looks and waits are in the test's hand. */
const byHand = () => {
  const open: { readonly look: Message; readonly told: (answer: Answer) => void; readonly broken: (why: string) => void; closed: boolean }[] = [], waits: { readonly seconds: number; readonly does: () => void }[] = []
  const client = createClient({
    newName: () => 'n', wait: seconds => new Promise(does => { waits.push({ seconds, does }) }),
    transport: { send: async () => ({ done: true, seen: [{ name: '/a' }], n: 0, time: 0 }), open: (look, told, broken) => { const one = { look, told, broken, closed: false }; open.push(one); return { send: () => undefined, close: () => { one.closed = true } } } },
  })
  return { client, open, waits }
}
const seen = (x: number, more = {}): Answer => ({ done: true, seen: { name: '/a', variables: { x } }, ...more }), line = (n: number) => ({ n, time: n, component: '/a', variables: { x: n } })
const begun = async () => {
  const its = byHand(), told: Told[] = [], watching = its.client.session('s').watch('/desk', each => told.push(each))
  await settle()
  its.open[0]!.told(seen(1, { written: [line(1)], n: 1, time: 1 }))
  return { ...its, told, watch: await watching as Watch }
}
test('a view that rests is told nothing, and at once what is so when it wakes; a short rest closes no look', async () => {
  const { client, open, waits, told, watch } = await begun(), before = told.length
  client.rest(), client.rest()
  expect(waits.map(({ seconds }) => seconds)).toEqual([RESTS])
  open[0]!.told(seen(2, { written: [line(2)], n: 2, time: 2 })), open[0]!.told(seen(3, { written: [line(3)], n: 3, time: 3 }))
  expect(told).toHaveLength(before)
  client.wake()
  expect([told.length, told.at(-1)]).toEqual([before + 1, { came: [], went: [], changed: ['/a'], written: [line(2), line(3)] }])
  waits[0]!.does(); await settle()
  expect([open.length, open[0]!.closed, watch.is, watch.time]).toEqual([1, false, 'open', 3])
})
test('after a long rest the looks are closed, with no word of it, and opened from where they were when it wakes', async () => {
  const { client, open, waits, told, watch } = await begun()
  client.rest(), waits[0]!.does(); await settle()
  expect([open[0]!.closed, watch.is, open.length]).toEqual([true, 'open', 1])
  const before = told.length
  client.wake()
  expect([open.length, open[1]!.look, watch.is, watch.components.get('/a')?.variables]).toEqual([2, expect.objectContaining({ since: 0 }), 'open', { x: 1 }])
  open[1]!.told(seen(9, { written: [line(1), line(9)], n: 9, time: 9 }))
  expect([told.at(-1)!.changed, told.at(-1)!.written, told.length > before]).toEqual([['/a'], [line(9)], true])
  // One that broke while nobody looked is not tried before somebody does.
  client.rest(), open[1]!.broken('lost'), waits[1]!.does(); await settle()
  waits.slice(2).forEach(({ does }) => does()); await settle()
  expect(open).toHaveLength(2)
  client.wake()
  expect(open).toHaveLength(3)
  watch.close()
  client.rest(), waits.at(-1)!.does(); await settle(); client.wake()
  expect(open).toHaveLength(3)
})
