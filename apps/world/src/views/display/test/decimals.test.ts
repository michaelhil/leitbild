// How many digits a display writes: said beside the unit, in a row and in a drawing. It changes what is written and nothing else.
import { afterAll, expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Data, Definition, EngineCode, Use } from '@leitbild/scenario'
import { allIn, laidOver } from '@leitbild/view'
import { engine as procedure } from '../../../engines/procedure/engine.ts'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { decimalsWrong } from '../decimals.ts'
import { drawingOf } from '../drawing-of.ts'
import { type Drawn, type Row, nothingBefore, readingsOf } from '../readings.ts'
import overview from '../../../scenarios/definitions/displays/plant/overview.json'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const FLOW: Row = { label: 'Feedwater', ref: 'pump.flow', unit: 'kg/s', quantity: 'flow' }
const withDigits = (row: Row, decimals: number | undefined): Row => (decimals === undefined ? row : { ...row, decimals })
const plant = (variables: object) => new Map([['/plant/pump', { name: '/plant/pump', contains: [], variables } as never]])
/** The words of the rows, as the display draws them. */
const rowsDrawn = async (rows: readonly Row[], all: Parameters<typeof readingsOf>[3], shown = '/plant'): Promise<string> => {
  const { default: Values } = await import('../Values.svelte') as { default: Parameters<typeof render>[0] }
  const { body } = render(Values, { props: { rows, readings: readingsOf(undefined, rows, shown, all, 1), ran: new Map(), time: 1 } as never })
  return body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

test('a row is written with the digits it says, and else by its unit; its limits too, and what is read is the number itself', async () => {
  const said = (decimals: number | undefined, flow = 4.2, more: Partial<Row> = {}) => rowsDrawn([withDigits({ ...FLOW, ...more }, decimals)], plant({ flow }))
  expect([await said(undefined), await said(1), await said(0), await said(3)]).toEqual(['Feedwater 4 kg/s', 'Feedwater 4.2 kg/s', 'Feedwater 4 kg/s', 'Feedwater 4.200 kg/s'])
  expect([await said(1, -0.04), await said(1, 1200)]).toEqual(['Feedwater 0.0 kg/s', 'Feedwater 1200.0 kg/s'])
  expect(await said(1, 4.2, { limits: [{ at: 3.5, says: 'low below' }] })).toBe('Feedwater 4.2 kg/s low below 3.5')
  // Pascals are read in kilopascals, and a temperature in degrees Celsius: the digits are those of what is written.
  expect(await said(2, 7534, { unit: 'Pa', quantity: 'pressure' })).toBe('Feedwater 7.53 kPa')
  // An instrument that is silent has no reading; a state, or since when something is so, is not set.
  const silent = (more: Partial<Row>) => rowsDrawn([{ ...FLOW, ...more }], plant({}))
  expect([await silent({}), await silent({ quantity: 'state', unit: '' }), await silent({ turns: {} }), await silent({ quantity: 'time', unit: 's' })]).toEqual(['Feedwater no reading', 'Feedwater not set', 'Feedwater not set', 'Feedwater not set'])
  expect(await said(0, 673.15, { unit: 'degC', quantity: 'temperature' })).toBe('Feedwater 400 °C')
  expect(readingsOf(undefined, [withDigits(FLOW, 0)], '/plant', plant({ flow: 4.2 }), 1)).toEqual(readingsOf(undefined, [FLOW], '/plant', plant({ flow: 4.2 }), 1))
})

test('a variable in a drawing is written with the digits it says, in its box and in its title; the others beside it are as they were', () => {
  const own = overview.properties.drawing.is as unknown as Drawn, box = own.nodes.find(({ id }) => id === 'sgA')!
  const drawn = (decimals: number | undefined, more: object = {}, variables: object = { flow: 4.2, change: -2.54, level: 55 }) => {
    const bindings = [{ role: 'level' as const, word: 'LVL', ref: 'pump.level', unit: '%', quantity: 'level' as const }, { role: 'flow' as const, ref: FLOW.ref, unit: FLOW.unit, quantity: FLOW.quantity, ...(decimals === undefined ? {} : { decimals }), ...more }]
    const one = { ...own, edges: [], nodes: [{ ...box, bindings }] } as Drawn, [text] = drawingOf(one, readingsOf(one, [], '/plant', plant(variables), 1, nothingBefore())).texts
    return [...text!.lines.slice(1).map(line => line.text), text!.title.split(' · ').slice(-2).join(' · ')]
  }
  expect(drawn(undefined)).toEqual(['LVL 55.0 %', '4 kg/s', 'LVL 55.0 % · 4 kg/s'])
  expect(drawn(1)).toEqual(['LVL 55.0 %', '4.2 kg/s', 'LVL 55.0 % · 4.2 kg/s'])
  expect(drawn(1, {}, { level: 55 })).toEqual(['LVL 55.0 %', 'no reading', 'LVL 55.0 % · no reading'])
  expect(drawn(2, { ref: 'pump.change', unit: 'degC', quantity: 'temperature-difference' })[1]).toEndWith('-2.54 K')
})

test('of a variable that is read in turn by two instruments, the digits are of the one that is read now', () => {
  const own = overview.properties.drawing.is as unknown as Drawn, box = own.nodes.find(({ id }) => id === 'sgA')!
  const bindings = [{ role: 'value' as const, ref: 'pump.fine', unit: 'kg/s', quantity: 'flow' as const, decimals: 3 }, { role: 'value' as const, ref: 'pump.wide', unit: 'kg/s', quantity: 'flow' as const, decimals: 1, while: 'pump.is wide' }]
  const one = { ...own, edges: [], nodes: [{ ...box, bindings }] } as Drawn
  const said = (wide: boolean) => drawingOf(one, readingsOf(one, [], '/plant', plant({ fine: 4.21, wide: 4.24, 'is wide': wide }), 1, nothingBefore())).texts[0]!.lines.at(-1)!.text
  expect([said(false), said(true)]).toEqual(['4.210 kg/s', '4.2 kg/s'])
})

test('what is no whole number from 0 to 6 is refused, in a row and in a drawing, of a display only; so are digits beside decades', () => {
  const base: Definition = { form: 'definition/1', name: 'tools/shows', means: 'A display.', visuals: { display: {} } }, of = (name: string) => (name === base.name ? base : undefined)
  const wrong = (row: object, more: Partial<Definition> = { of: 'tools/shows' }) => decimalsWrong({ form: 'definition/1', name: 'tools/one', means: 'One.', properties: { values: { means: 'Rows.', is: { list: [row] } as Data } }, ...more }, of)
  for (const decimals of [0, 1, 6]) expect(wrong({ decimals })).toEqual([])
  for (const decimals of [7, -1, 1.5, '1', null]) expect(wrong({ decimals })).toEqual([{ in: 'properties.values.is.list[0]', why: `"decimals" is ${JSON.stringify(decimals)}, and is a whole number from 0 to 6, or left out` }])
  expect(wrong({ decimals: 1, decades: true })).toMatchObject([{ why: expect.stringContaining('say one of them') }])
  expect(wrong({ decimals: 7 }, {})).toEqual([])
  const drawing = { nodes: [{ bindings: [{ ref: 'a.b' }, { ref: 'a.c', decimals: 7 }] }] }
  expect(decimalsWrong({ ...base, properties: { drawing: { means: 'It.', is: drawing } } }, of).map(one => one.in)).toEqual(['properties.drawing.is.nodes[0].bindings[1]'])
})

test('a visual says the digits by the names it shows: another name, or no whole number from 0 to 6, is refused', () => {
  const wrong = (decimals: Data) => decimalsWrong({ form: 'definition/1', name: 'tools/one', means: 'One.', visuals: { panel: { shows: { frequency: 'frequency' }, decimals } } }, () => undefined)
  expect(wrong({ frequency: 3 })).toEqual([])
  expect(wrong({ flow: 3 })).toEqual([{ in: 'visuals.panel.decimals', why: '"flow" is no name under "shows"' }])
  for (const digits of [7, -1, 1.5, '1', null]) expect(wrong({ frequency: digits })).toMatchObject([{ why: expect.stringContaining('a whole number from 0 to 6') }])
  expect(wrong(3)).toHaveLength(1)
})

/** What a pump gives never changes. */
const pump: EngineCode = () => ({ compute: () => ({ variables: { '/pump': { flow: 4.2 } } }) })
const rows = (decimals: number): NonNullable<Definition['properties']> => ({ values: { means: 'Its flow.', is: { list: [withDigits({ ...FLOW, ref: 'pump.flow' }, decimals)] } as unknown as Data } })
const check = (least: number): Use => ({ of: 'tools/procedure/way', contains: { flow: { of: 'tools/procedure/check', parameters: { label: 'The flow', variable: 'flow', 'at least': least }, connected: ['../../../pump'] } } })
const { definitions, clear } = await store(
  { form: 'definition/1', name: 'tools/pump', means: 'A pump.', engine: { code: 'pump' }, variables: { flow: { means: 'what it gives', sort: 'number', unit: 'kg/s' } } },
  { form: 'definition/1', name: 'tools/whole', of: 'tools/display', means: 'It writes whole numbers.', properties: rows(0) },
  { form: 'definition/1', name: 'tools/try', means: 'A pump, a display and a check of one variable.', contains: {
    desk: { of: 'people/desk' }, pump: { of: 'tools/pump' }, display: { of: 'tools/whole', parameters: { shown: '.' } },
    procedure: { of: 'tools/procedure', contains: { look: { of: 'tools/procedure/step', contains: { met: check(4.15), not: check(4.25) } } } } } },
)
afterAll(clear)
test('a check of the same variable goes by the number itself', async () => {
  const { session, act, at, pass } = await start(definitions, 'tools/try', 'try-1', '/desk', { pump, procedure })
  await act('/procedure', 'begin'); await pass(3)
  expect([await at('/procedure/look/met/flow'), await at('/procedure/look/not/flow')]).toMatchObject([{ met: 'yes', reads: { is: 4.2 } }, { met: 'no', reads: { is: 4.2 } }])
  const closes = new AbortController(), answer = await session.look('person one', { from: '/desk', component: '/', open: true }, () => {}, closes.signal); closes.abort()
  if (!answer.done) throw new Error(answer.why)
  const list = ((await definitions.read('tools/whole'))!.properties!.values!.is as unknown as { readonly list: readonly Row[] }).list
  expect(await rowsDrawn(list, allIn('/', laidOver(undefined, answer.seen as Use)!), '')).toBe('Feedwater 4 kg/s')
})
