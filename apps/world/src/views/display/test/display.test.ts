// A display of the old plant, drawn from its definition and from what one look tells of the real plant.
import { afterAll, expect, test } from 'bun:test'
import { type Answer, type Data, type Definition, type EngineCode, type Use } from '@leitbild/scenario'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { tellAlarms } from '../../../engines/alarms.ts'
import { flowDrawing } from '../../../ui/embed/vignette/flow-symbols.ts'
import { allIn, laidOver } from '@leitbild/view'
import { drawingOf } from '../drawing-of.ts'
import { numberIn, signOf } from '../kelvin.ts'
import { sectionOf } from '../messages.ts'
import { type Drawn, type Row, namedBy, nothingBefore, readingsOf, rowsOf, shownBy, standsIn, turned } from '../readings.ts'
import overview from '../../../scenarios/definitions/displays/plant/overview.json'
import shelf from '../../../scenarios/definitions/displays/plant.json'

const drawn = overview.properties.drawing.is as unknown as Drawn, rows = rowsOf(overview.properties.values.is as unknown as Data)
/** Beside the unit stands something that has one alarm, about a pump: the engine of the test raises it at once. */
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/watching', means: 'It raises one alarm.', engine: { code: 'watching', moves: ['tools/alarm'] }, contains: { slow: { of: 'tools/alarm', parameters: { label: 'The pump is slow', priority: 'warning', about: '../unit/plant/rcp-b' } } } },
  { form: 'definition/1', name: 'tools/unit with a display', means: 'A unit and its display.', contains: { desk: { of: 'people/desk' }, watching: { of: 'tools/watching' }, unit: { of: 'plant/unit', contains: { displays: { contains: { overview: { of: 'displays/plant/overview' } } } } } } },
]
const { definitions, clear } = await store(...own)
afterAll(clear)

test('the shelf says of each display which part it is of, and the own display of a part stands before those of what is in it', async () => {
  const list: readonly { readonly of: string; readonly about?: readonly string[] }[] = shelf.properties.offers.is.list, short = (of: string): string => of.slice('displays/plant/'.length)
  const parts = Object.entries((await definitions.read('plant/pwr'))!.contains!).filter(([, use]) => use?.of?.startsWith('plant/part/') === true).map(([name]) => name)
  const first = new Map<string, string>()
  for (const { of, about = [] } of list) for (const name of about) if (!first.has(name)) first.set(name, short(of))
  expect([...first].filter(([name, own]) => name !== `../plant/${own}`)).toEqual([])
  expect([...first.values()].sort()).toEqual(parts.sort())
  expect(list.filter(({ about }) => about === undefined).map(({ of }) => short(of))).toEqual(['overview'])
  expect(list.filter(({ of, about }) => about !== undefined && about[0] !== `../plant/${short(of)}`)).toHaveLength(11)
})

test('it shows live variables of the plant from one look, and what stands in alarm; what nobody sees is not set', async () => {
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
  // Seen from nowhere, nothing is set, and nothing is drawn as if it were: the drawing says so in the words of every other view.
  const none = drawingOf(drawn, readingsOf(drawn, rows, '/unit/plant', new Map(), 5)), words = none.texts.flatMap(({ lines, title }) => [title, ...lines.map(line => line.text)])
  expect(none.devices.every(({ unknown }) => unknown)).toBe(true)
  expect(none.texts.find(({ id }) => id === 'sgA')!.lines.map(line => line.text)).toEqual([expect.any(String), 'LVL not set', 'not set'])
  expect([...words, ...[...none.vessels, ...none.devices, ...none.buses].map(({ title }) => title)].filter(text => text.includes('?'))).toEqual([])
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

test('one variable is read in two ways, as a number and in words, and an alarm about its component marks both', () => {
  const share: Row = { label: 'Valve', ref: 'valve.position', unit: '%', quantity: 'level' }
  const word: Row = { label: 'Valve, in words', ref: 'valve.position in words', variable: 'valve.position', unit: '', quantity: 'state', states: [{ value: 'on', label: 'OPEN' }, { value: 'off', label: 'SHUT' }], turns: { 'off to': 1, 'on from': 99 } }
  const all = new Map([{ name: '/plant/valve', contains: [], variables: { position: 0.4 } }, { name: '/stuck', contains: [], parameters: { about: 'plant/valve', priority: 'warning' }, variables: { standing: true } }].map(one => [one.name, one as never]))
  expect(readingsOf(undefined, [share, word], '/plant', all, 1)).toMatchObject([{ ref: 'valve.position', value: 0.4, priority: 'warning' }, { ref: 'valve.position in words', value: 'off', priority: 'warning' }])
  expect(namedBy(undefined, [share, word])).toEqual(['valve.position'])
})

test('a difference of two temperatures is in kelvin and nothing is taken from it, and a temperature is in degrees Celsius', () => {
  const rows = rowsOf({ list: [{ label: 'Lead', ref: 'pool.lead', unit: 'degC', quantity: 'temperature' }, { label: 'Lead, change in an hour', ref: 'pool.change', unit: 'degC', quantity: 'temperature-difference' }] })
  const readings = readingsOf(undefined, rows, '/plant', new Map([['/plant/pool', { name: '/plant/pool', contains: [], variables: { lead: 673.15, change: -2.5 } } as never]]), 1)
  expect(rows.map((row, i) => `${numberIn(readings[i]!.value as number, row)} ${signOf(row)}`)).toEqual(['400.0 °C', '-2.5 K'])
  // In a drawing too, where the box of a part has both.
  const box = drawn.nodes.find(({ id }) => id === 'sgA')!, both = rows.map(({ ref, unit, quantity }) => ({ role: 'value' as const, ref, unit, quantity }))
  const [text] = drawingOf({ ...drawn, nodes: [{ ...box, bindings: both }] }, readings).texts
  expect(text!.lines.slice(1).map(line => line.text)).toEqual(['400.0 °C', 'Temperature difference -2.5 K'])
  expect(text!.title).toEndWith(' · 400.0 °C · Temperature difference -2.5 K')
})

test('since when something is so is an hour of the scenario, or the time since its start, in a row and in a drawing; how long it is stays a number', () => {
  const since: Row = { label: 'Tripped since', ref: 'protection.tripped since', unit: 's', quantity: 'time', traced: true }, lasts: Row = { label: 'Pumps run on for', ref: 'protection.runs on', unit: 's', quantity: 'duration' }
  const box = { ...drawn.nodes.find(({ id }) => id === 'sgA')!, bindings: [{ role: 'value' as const, ref: since.ref, unit: 's', quantity: 'time' as const }] }, drawing = { ...drawn, edges: [], nodes: [box] }
  const said = (variables: object, date?: string) => {
    const past = nothingBefore(), readings = readingsOf(drawing, [since, lasts], '/plant', new Map([['/plant/protection', { name: '/plant/protection', contains: [], variables } as never]]), 200, past, date)
    return { row: readings.find(({ ref }) => ref === since.ref)!.value, lasts: readings.find(({ ref }) => ref === lasts.ref)!.value, drawn: drawingOf(drawing, readings).texts[0]!.lines.at(-1)!.text, ran: past.ran.has(since.ref) }
  }
  const tripped = { 'tripped since': 130, 'runs on': 70 }
  expect(said(tripped, '2026-07-12T04:00:00.000Z')).toEqual({ row: '04:02:10', lasts: 70, drawn: '04:02:10', ran: false })
  expect(said(tripped)).toEqual({ row: '00:02:10', lasts: 70, drawn: '00:02:10', ran: false })
  // The time it is now is 200: of the day before it has its day.
  expect(said({ ...tripped, 'tripped since': -10 * 3600 }, '2026-07-12T04:00:00.000Z')).toMatchObject({ row: '11 Jul 18:00:00', drawn: '11 Jul 18:00:00' })
  expect(said({ 'tripped since': null }, '2026-07-12T04:00:00.000Z')).toEqual({ row: null, lasts: null, drawn: 'not set', ran: false })
})
