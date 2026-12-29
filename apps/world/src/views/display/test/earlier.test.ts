// How a number ran before a display was opened: read from the log of a session, laid under what the display holds, and in few looks.
import { afterAll, expect, test } from 'bun:test'
import type { Answer, Definition, EngineCode, Line } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { type LooksAt, linesBack, logsOf, opensEarlier } from '../earlier.ts'
import { type Row, WINDOW, nothingBefore, readingsOf } from '../readings.ts'

const own: Definition[] = [
  { form: 'definition/1', name: 'tools/counting pump', means: 'A pump whose flow is the time.', variables: { flow: { is: 0, unit: 'kg/s', means: 'the time' }, warmth: { is: 273.15, unit: 'K', means: 'the time in degrees Celsius' }, quiet: { is: 0, means: 'what no log keeps' } } },
  { form: 'definition/1', name: 'tools/counting plant', means: 'A plant with one pump.', engine: { code: 'counting', moves: ['tools/counting pump'] }, contains: { pump: { of: 'tools/counting pump' } } },
  { form: 'definition/1', name: 'tools/counted', means: 'A plant, its log and a desk.', contains: { desk: { of: 'people/desk' }, plant: { of: 'tools/counting plant' }, log: { of: 'tools/log', parameters: { of: ['plant/pump.flow', 'plant/pump.warmth'], every: 5 } }, other: { of: 'tools/log', parameters: { of: ['desk'] } } } },
]
const counting: EngineCode = () => ({ compute: to => ({ variables: { '/plant/pump': { flow: to, warmth: to + 273.15, quiet: to } } }) })
const { definitions, clear } = await store(...own)
afterAll(clear)
const flow: Row = { label: 'Flow', ref: 'pump.flow', unit: 'kg/s', quantity: 'count', traced: true }
const rows: readonly Row[] = [flow, { ...flow, label: 'Warmth', ref: 'pump.warmth', unit: 'degC', quantity: 'temperature' }, { ...flow, label: 'Quiet', ref: 'pump.quiet' }]
const pump = (time: number, log: readonly string[] = ['plant/pump.flow', 'plant/pump.warmth']): ReadonlyMap<string, Held> => new Map<string, Held>([
  ['/plant/pump', { name: '/plant/pump', contains: [], variables: { flow: time, warmth: time + 273.15, quiet: time } }], ['/log', { name: '/log', of: 'tools/log#1', contains: [], parameters: { of: log } }]])

test('a display that is opened after a quarter of an hour shows the last ten minutes, in its own units, and of what no log keeps only what it is told', async () => {
  const { session, pass } = await start(definitions, 'tools/counted', 'try-1', '/desk', { counting })
  await pass(900)
  let asked = 0
  const looks: LooksAt = (component, since) => { asked += 1; return session.look('person one', { from: '/desk', component, ...(since === undefined ? {} : { since }) }) }
  const before = nothingBefore(), all = pump(900)
  readingsOf(undefined, rows, '/plant', all, 900, before)
  await new Promise<void>(laid => { opensEarlier(before, laid)(900, looks, undefined, rows, '/plant', all) })
  const ran = before.ran.get('pump.flow')!, times = ran.map(({ t }) => t)
  expect(times[0]).toBeWithin(900 - WINDOW, 900 - WINDOW + 20)
  expect(times.at(-1)).toBe(900)
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b))
  expect(Math.max(...times.slice(1).map((t, i) => t - times[i]!))).toBeLessThanOrEqual(20)
  expect(ran.every(({ t, v }) => t === v)).toBe(true)
  expect(before.ran.get('pump.warmth')!.every(({ t, v }) => Math.abs(t - v) < 1e-6)).toBe(true)
  expect(before.ran.get('pump.warmth')).toHaveLength(ran.length)
  expect(before.ran.get('pump.quiet')).toEqual([{ t: 900, v: 900 }])
  expect(asked).toBeLessThanOrEqual(4)
}, 30_000)

test('only the logs that write of what is shown are asked', () => {
  const asks = (...of: readonly string[]) => logsOf('/plant', pump(0, of))
  expect([asks('plant/pump.flow'), asks('plant'), asks('/'), asks('plant-b/pump.flow'), asks('desk')]).toEqual([['/log'], ['/log'], ['/log'], [], []])
})

/** A log of one line a second, whose answers hold so many lines at most. */
const lines = (many: number): readonly Line[] => Array.from({ length: many }, (_, i) => ({ n: i + 1, time: i, component: '/plant/pump', variables: { flow: i } }))
const logOf = (all: readonly Line[], most = Infinity, asked: (number | undefined)[] = []): LooksAt => async (_, since): Promise<Answer> => {
  asked.push(since)
  const told = since === undefined ? all.slice(-20) : all.filter(({ n }) => n > since), some = told.slice(0, most)
  return { done: true, time: all.length - 1, n: all.length, written: some, ...(some.length < told.length ? { cut: { after: String(some.at(-1)!.n) } } : {}) }
}
test('an answer that is cut is asked on, a young log is read whole, and a refusal leaves the lines fewer', async () => {
  const whole = await linesBack(logOf(lines(3000)), '/log', 600)
  expect([whole[0]!.time, whole.at(-1)!.time, whole.length]).toEqual([2399, 2999, 601])
  expect(await linesBack(logOf(lines(3000), 250), '/log', 600)).toEqual(whole)
  expect(await linesBack(logOf(lines(100)), '/log', 600)).toHaveLength(100)
  expect(await linesBack(logOf([]), '/log', 600)).toEqual([])
  const asked: (number | undefined)[] = [], refuses: LooksAt = async (log, since) => (since === undefined ? logOf(lines(3000), Infinity, asked)(log) : { done: false, because: 'role', why: 'no', instead: 'no' })
  expect(await linesBack(refuses, '/log', 600)).toHaveLength(20)
  // Lines that do not count now ran another way.
  expect(await linesBack(logOf(lines(100).map(line => (line.n > 90 ? { ...line, undone: 200 } : line))), '/log', 600)).toHaveLength(90)
})

test('it is read once, again when the time went back, and what was on its way then is not laid', async () => {
  const before = nothingBefore(), waits: ((answer: Answer) => void)[] = [], looks: LooksAt = () => new Promise(resolve => { waits.push(resolve) }), all = pump(0)
  let laid = 0
  const earlier = opensEarlier(before, () => { laid += 1 }), told = (time: number): void => earlier(time, looks, undefined, rows, '/plant', all)
  told(50); told(51); told(52); expect(waits).toHaveLength(1)
  told(10); expect(waits).toHaveLength(2)
  const says = async (which: number, time: number, last: number): Promise<void> => { waits[which]!({ done: true, time, n: 1, written: [{ n: 1, time: last, component: '/plant/pump', variables: { flow: last } }] }); await Bun.sleep(1) }
  // The first look comes back too late.
  await says(0, 52, 40); await says(2, 52, 40); expect([laid, before.ran.size]).toEqual([0, 0])
  await says(1, 10, 5); await says(3, 10, 5); expect(laid).toBe(1)
  expect(before.ran.get('pump.flow')).toEqual([{ t: 5, v: 5 }])
})
