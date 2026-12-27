// A display of the old plant, drawn from its definition and from what one look tells of the real plant.
import { afterAll, expect, test } from 'bun:test'
import { type Answer, checkDefinition, type Definition, type Use } from '@leitbild/scenario'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { tellAlarms } from '../../../engines/alarms.ts'
import { flowDrawing } from '../../../ui/embed/vignette/flow-symbols.ts'
import { allIn, laidOver } from '../../held.ts'
import { sectionOf } from '../messages.ts'
import { type Drawn, bindingsOf, readingsOf, shownBy } from '../readings.ts'
import { FILE, overview, written } from '../tools/write-plant-overview.ts'

const drawn = overview.properties!.drawing!.is as unknown as Drawn
/** Beside the unit stands something that has one alarm, about a pump: the engine of the test raises it at once. */
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/watching', means: 'It raises one alarm.', engine: { code: 'watching', moves: ['tools/alarm'] }, contains: { slow: { of: 'tools/alarm', parameters: { label: 'The pump is slow', priority: 'warning', about: '../unit/plant/rcp-b' } } } },
  { form: 'definition/1', name: 'tools/unit with a display', means: 'A unit and its display.', contains: { desk: { of: 'people/desk' }, watching: { of: 'tools/watching' }, unit: { of: 'plant/unit', contains: { overview: { of: 'displays/plant-overview' } } } } },
]
const { definitions, clear } = await store(...own)
afterAll(clear)

test('the display is what the tool writes from the plant, and it reads only variables that the plant has', async () => {
  expect(await Bun.file(FILE).text()).toBe(written)
  expect(checkDefinition(overview).faults).toBeUndefined()
  expect(bindingsOf(drawn).length).toBeGreaterThan(30)
})

test('it shows live variables of the plant from one look, and what stands in alarm; what nobody sees is not known', async () => {
  const { session, act, pass } = await start(definitions, 'tools/unit with a display', 'try-1', '/desk', { watching: () => ({ compute: (to, read) => ({ variables: tellAlarms(read, to, { '/watching/slow': 'it turns at half speed' }) }) }) })
  // One look at everything, held open: from then on it is told what differs, and nothing asks again.
  let use: Use | undefined
  const tell = (answer: Answer): void => { if (answer.done && answer.seen !== undefined) use = laidOver(use, answer.seen as Use) }, closes = new AbortController()
  tell(await session.look('person one', { from: '/desk', component: '/', open: true }, tell, closes.signal))
  const draws = () => {
    const all = allIn('/', use!), display = all.get('/unit/overview')!, readings = readingsOf(drawn, shownBy(display), all, 5)
    const drawing = flowDrawing(sectionOf(drawn), readings, [], false)
    return { readings, drawing, all, texts: Object.fromEntries(drawing.texts.map(({ id, lines, tone }) => [id, { tone, lines: lines.map(line => line.text) }])) }
  }
  await pass(5)
  const before = draws()
  expect(before.readings.filter(({ value }) => value === null)).toEqual([])
  expect(before.texts.sgA!.lines).toEqual([expect.any(String), 'LVL 55.0 %', '6.90 MPa'])
  expect(before.texts.rcpA!.lines).toContain('RUN')
  expect([before.texts.rcpA!.tone, before.texts.rcpB!.tone]).toEqual([null, 'warning'])
  await act('/unit/plant/rcp-a', 'stop'); await pass(20)
  const after = draws()
  expect(after.texts.rcpA!.lines).not.toContain('RUN')
  expect(after.drawing.devices.find(({ id }) => id === 'rcpA')).toMatchObject({ on: false, unknown: false })
  // Seen from nowhere, everything is not known, and nothing is drawn as if it were.
  const none = flowDrawing(sectionOf(drawn), readingsOf(drawn, '/unit/plant', new Map(), 5), [], false)
  expect(none.devices.every(({ unknown }) => unknown)).toBe(true)
  closes.abort()
}, 30_000)

test('a display is taken into a unit of a session that runs already', async () => {
  const { act, look } = await start(definitions, 'engineering-thermal')
  expect(await act('/engineering-thermal', 'take in', { name: 'overview', of: 'displays/plant-overview' })).toMatchObject({ done: true })
  expect(await look('/')).not.toHaveProperty('faults')
}, 30_000)
