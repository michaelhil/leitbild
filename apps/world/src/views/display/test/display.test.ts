// A display of the old plant, drawn from its definition and from what one look tells of the real plant.
import { afterAll, expect, test } from 'bun:test'
import { type Answer, type Data, type Definition, type EngineCode, type Use } from '@leitbild/scenario'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { tellAlarms } from '../../../engines/alarms.ts'
import { flowDrawing } from '../../../ui/embed/vignette/flow-symbols.ts'
import { allIn, laidOver } from '@leitbild/view'
import { sectionOf } from '../messages.ts'
import { type Drawn, type Row, bindingsOf, nothingBefore, readingsOf, rowsOf, shownBy, standsIn, turned } from '../readings.ts'
import overview from '../../../scenarios/definitions/displays/plant/overview.json'

const drawn = overview.properties.drawing.is as unknown as Drawn, rows = rowsOf(overview.properties.values.is as unknown as Data)
/** Beside the unit stands something that has one alarm, about a pump: the engine of the test raises it at once. */
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/watching', means: 'It raises one alarm.', engine: { code: 'watching', moves: ['tools/alarm'] }, contains: { slow: { of: 'tools/alarm', parameters: { label: 'The pump is slow', priority: 'warning', about: '../unit/plant/rcp-b' } } } },
  { form: 'definition/1', name: 'tools/unit with a display', means: 'A unit and its display.', contains: { desk: { of: 'people/desk' }, watching: { of: 'tools/watching' }, unit: { of: 'plant/unit', contains: { displays: { contains: { overview: { of: 'displays/plant/overview' } } } } } } },
]
const { definitions, clear } = await store(...own)
afterAll(clear)

test('it shows live variables of the plant from one look, and what stands in alarm; what nobody sees is not known', async () => {
  const { session, act, pass } = await start(definitions, 'tools/unit with a display', 'try-1', '/desk', { watching: () => ({ compute: (to, read) => ({ variables: tellAlarms(read, to, { '/watching/slow': 'it turns at half speed' }) }) }) })
  // One look at everything, held open: from then on it is told what differs, and nothing asks again.
  let use: Use | undefined
  const tell = (answer: Answer): void => { if (answer.done && answer.seen !== undefined) use = laidOver(use, answer.seen as Use) }, closes = new AbortController()
  tell(await session.look('person one', { from: '/desk', component: '/', open: true }, tell, closes.signal))
  const past = nothingBefore()
  const draws = (time: number) => {
    const all = allIn('/', use!), display = all.get('/unit/displays/overview')!, readings = readingsOf(drawn, rows, shownBy(display), all, time, past)
    const drawing = flowDrawing(sectionOf(drawn), readings, [], false)
    return { readings, drawing, all, texts: Object.fromEntries(drawing.texts.map(({ id, lines, tone }) => [id, { tone, lines: lines.map(line => line.text) }])) }
  }
  await pass(5)
  const before = draws(5)
  expect(before.readings.filter(({ value }) => value === null)).toEqual([])
  expect(before.texts.sgA!.lines).toEqual([expect.any(String), 'LVL 55.0 %', '6.90 MPa'])
  expect(before.texts.rcpA!.lines).toContain('RUN')
  expect([before.texts.rcpA!.tone, before.texts.rcpB!.tone]).toEqual([null, 'warning'])
  // At power nobody judges whether the reactor is subcritical, and the display says why; of what is green it says no more.
  const judged = (name: string) => before.readings.find(({ ref }) => ref === `safety-function-${name}.status`)!
  expect(judged('subcriticality')).toMatchObject({ value: 'not-monitored', why: expect.stringContaining('at power the reactor is critical by design') })
  expect(judged('heat-sink')).toMatchObject({ value: 'green' }); expect(judged('heat-sink')).not.toHaveProperty('why')
  await act('/unit/plant/rcp-a', 'stop'); await pass(20)
  const after = draws(25)
  expect(after.texts.rcpA!.lines).not.toContain('RUN')
  expect(after.drawing.devices.find(({ id }) => id === 'rcpA')).toMatchObject({ on: false, unknown: false })
  // Seen from nowhere, everything is not known, and nothing is drawn as if it were.
  const none = flowDrawing(sectionOf(drawn), readingsOf(drawn, rows, '/unit/plant', new Map(), 5), [], false)
  expect(none.devices.every(({ unknown }) => unknown)).toBe(true)
  closes.abort()
}, 30_000)

test('while the engine of a unit stands, its display is told since when, and its last values stay', async () => {
  const fails: EngineCode = () => ({ compute: to => { if (to > 2) throw new Error('division by zero'); return { variables: { '/unit/plant/rcp-a': { running: true } } } }, carryOut: () => ({ done: true }) })
  const { session, pass } = await start(definitions, 'tools/unit with a display', 'try-2', '/desk', { plant: fails, watching: () => ({ compute: () => ({}) }) }), past = nothingBefore()
  let use: Use | undefined
  const tell = (answer: Answer): void => { if (answer.done && answer.seen !== undefined) use = laidOver(use, answer.seen as Use) }, closes = new AbortController()
  tell(await session.look('person one', { from: '/desk', component: '/', open: true }, tell, closes.signal))
  const running = () => { const all = allIn('/', use!), shown = shownBy(all.get('/unit/displays/overview')!); return [standsIn(shown, all), readingsOf(undefined, [{ label: 'Pump', ref: 'rcp-a.running', unit: '', quantity: 'state', turns: {} }], shown, all, 5, past)[0]!.value] }
  await pass(1)
  expect(running()).toEqual([undefined, 'on'])
  await pass(4)
  expect(running()).toEqual([{ engine: '/unit', time: expect.any(Number), why: expect.stringContaining('division by zero') }, 'on'])
  closes.abort()
}, 30_000)

test('an order that is not followed is said once the part had its time, and not before; how something ran is held', () => {
  const pump: Row = { label: 'Pump', ref: 'pump.running', unit: '', quantity: 'state', states: [{ value: 'on', label: 'RUN' }, { value: 'off', label: 'STOP' }], turns: {}, ordered: { ref: 'pump.ordered-running', turns: {}, within: { on: 10, off: 5 } } }
  const flow: Row = { label: 'Flow', ref: 'pump.flow', unit: 'kg/s', quantity: 'count', traced: true }, past = nothingBefore()
  const at = (time: number, variables: object) => readingsOf(undefined, [pump, flow], '/plant', new Map([['/plant/pump', { name: '/plant/pump', contains: [], variables } as never]]), time, past)[0]!
  expect(at(0, { running: false, 'ordered-running': true, flow: 0 })).not.toHaveProperty('why')
  expect(at(10, { running: false, 'ordered-running': true, flow: 1 })).not.toHaveProperty('why')
  expect(at(11, { running: false, 'ordered-running': true, flow: 2 })).toMatchObject({ value: 'off', why: 'CMD RUN' })
  expect(at(12, { running: true, 'ordered-running': true, flow: 3 })).not.toHaveProperty('why')
  expect(past.ran.get('pump.flow')!.map(({ v }) => v)).toEqual([0, 1, 2, 3])
  at(4, { flow: 9 }); expect(past.ran.get('pump.flow')).toEqual([{ t: 4, v: 9 }])
  expect([0.03, 0.5, 0.97].map(x => turned(x, { 'off to': 0.05, 'on from': 0.95 }))).toEqual(['off', 'between', 'on'])
})
