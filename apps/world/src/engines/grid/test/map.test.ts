// What the picture of the grid shows of each component, worked out without a map.
import { expect, test } from 'bun:test'
import type { Data, Named, Visual } from '@leitbild/scenario'
import type { Shown } from '../../../views/drawing.ts'
import { gridLoadingBands } from '../../../plugins/electric-grid/loading-bands.ts'
import bus from '../definitions/grid/bus.json'
import generator from '../definitions/grid/generator.json'
import line from '../definitions/grid/line.json'
import link from '../definitions/grid/link.json'
import load from '../definitions/grid/load.json'
import neighbour from '../definitions/grid/neighbour.json'
import { definitionOf } from '../law.ts'
import { featuresOf, islandsOf, signsOf } from '../on-the-map.ts'

const A = { lon: 10, lat: 60 }, B = { lon: 11, lat: 60 }, none = new Set<string>()
const of = ({ visuals: { map } }: { readonly visuals: { readonly map: object } }, name: string, follows: Named<Data>, more: Partial<Shown> = {}): Shown => ({ name, visual: map as Visual, follows, at: A, means: '', ...more })
const lineOf = (follows: Named<Data>, ends = [A, B]): Shown => of(line, '/g/lines/l', { is: 'closed', loading: 10, nominal: 420, powered: true, ...follows }, { at: undefined, ends })
const looks = (one: Shown, pointed: ReadonlySet<string> = none) => featuresOf([one], pointed)[0]?.properties

test('a line has the colour of how far it is loaded, by the marks at which the grid raises its alarms, and is wide by its voltage', () => {
  const { attentionPercent, highPercent, overloadPercent } = gridLoadingBands(definitionOf('norway.transmission', 'norway.winter-weekday-peak', 'frequency.nordic-2025').automation.alarms)
  expect(line.visuals.map.bands).toEqual({ some: attentionPercent, high: highPercent, over: overloadPercent })
  const colours = [10, 70, 90, 100].map(loading => looks(lineOf({ loading }))!.colour)
  expect(new Set(colours).size).toBe(4); expect(looks(lineOf({ loading: 69.9 }))!.colour).toBe(colours[0]!)
  const widths = [420, 300, 220, 132].map(nominal => looks(lineOf({ nominal }))!.size)
  expect([...widths].sort((a, b) => b - a)).toEqual(widths); expect(new Set(widths).size).toBe(4)
  // From far away only the high voltages, and what is wrong.
  expect([looks(lineOf({})), looks(lineOf({ nominal: 132 })), looks(lineOf({ nominal: 132, loading: 120 })), looks(lineOf({ nominal: 132, is: 'tripped' }))].map(one => one!.from)).toEqual([0, 5.5, 0, 0])
})

test('a line that is open or tripped is broken, one with no power is pale, and what stands for no line is drawn only when it is pointed at', () => {
  const [open, tripped, dead, closed] = [{ is: 'open' }, { is: 'tripped' }, { powered: false }, {}].map(one => looks(lineOf(one))!)
  expect([open, tripped, dead, closed].map(one => one!.of)).toEqual(['broken', 'broken', 'line', 'line'])
  expect(new Set([open, tripped, dead, closed].map(one => one!.colour)).size).toBe(4)
  const stands = lineOf({ sort: 'equivalent' }), inOnePlace = lineOf({ sort: 'transformer' }, [A, A])
  expect([looks(stands), looks(inOnePlace)]).toEqual([undefined, undefined])
  expect([looks(stands, new Set([stands.name]))!.of, looks(inOnePlace, new Set([inOnePlace.name]))!.of]).toEqual(['broken', 'point'])
})

test('a line is written the way its power flows, and says that nothing does where it is next to nothing', () => {
  const [there, back, little] = [300, -300, 4].map(flow => featuresOf([lineOf({ flow })], none)[0]!)
  expect([there!.geometry.coordinates, back!.geometry.coordinates]).toEqual([[[10, 60], [11, 60]], [[11, 60], [10, 60]]])
  expect([there, back, little].map(one => one!.properties.flows)).toEqual([true, true, false])
})

test('a bus with no power is hollow', () => {
  const [on, off] = [true, false].map(powered => looks(of(bus, '/g/buses/b', { powered, nominal: 420 }))!)
  expect(off!.colour).not.toBe(on!.colour); expect(off!.wide).toBeGreaterThan(on!.wide)
})

test('the buses of each island that split off have a ring of one colour, and those of the largest have none', () => {
  const at = (island: string, count: number, powered = true): Shown[] => Array.from({ length: count }, (_, i) => of(bus, `/g/buses/${island}-${i}`, { powered, nominal: 420, island }))
  const all = [...at('small', 1), ...at('main', 4), ...at('part', 2), ...at('dark', 9, false)]
  expect(islandsOf(all).map(({ name }) => name)).toEqual(['part', 'small'])
  const ringOf = (island: string): readonly string[] => [...new Set(featuresOf(all.filter(({ follows }) => follows.island === island), none, new Map(islandsOf(all).map(({ name, colour }) => [name, colour]))).map(({ properties: { edge, wide } }) => `${edge} ${wide}`))]
  expect([ringOf('main'), ringOf('part'), ringOf('small')].map(rings => rings.length)).toEqual([1, 1, 1])
  expect(new Set([...ringOf('main'), ...ringOf('part'), ...ringOf('small')]).size).toBe(3)
  expect(islandsOf(at('main', 4))).toEqual([])
})

test('what is pointed at is drawn from however far: a bus, a unit and a load as well as a line', () => {
  const all = [of(bus, '/b', { powered: true, nominal: 132 }), of(generator, '/u', { is: 'online', capacity: 10, output: 5 }), of(load, '/l', { demand: 1, served: 1 })]
  expect(featuresOf(all, none).map(({ properties: { from, pointed } }) => [from, pointed])).toEqual([[5.5, false], [7, false], [8, false]])
  expect(featuresOf(all, new Set(['/b', '/u', '/l'])).map(({ properties: { from, pointed } }) => [from, pointed])).toEqual([[0, true], [0, true], [0, true]])
})

test('a link to another country is a line of its own with a ring abroad, and a neighbour is a ring wherever lines go to it', () => {
  const linkOf = (follows: Named<Data>): readonly ReturnType<typeof featuresOf>[number][] => featuresOf([of(link, '/g/links/l', { is: 'runs', flow: 700, ...follows }, { at: undefined, ends: [A, B] })], none)
  const [way, ring] = linkOf({ flow: -700 })
  expect(way).toMatchObject({ geometry: { type: 'LineString', coordinates: [[11, 60], [10, 60]] }, properties: { of: 'link', from: 0, flows: true } })
  expect(ring).toMatchObject({ geometry: { type: 'Point', coordinates: [11, 60] }, properties: { of: 'abroad', name: '/g/links/l', flows: false } })
  expect(new Set(['runs', 'blocked', 'tripped'].map(is => linkOf({ is })[0]!.properties.colour)).size).toBe(3)
  expect(featuresOf([of(neighbour, '/g/neighbours/n', { powered: true }, { at: undefined, ends: [A, B] })], none)).toMatchObject([{ geometry: { type: 'MultiPoint', coordinates: [[10, 60], [11, 60]] }, properties: { of: 'abroad' } }])
})

test('a unit is as large as what it is built to give and as full as what it gives, and a load that is not served whole is red', () => {
  const unit = (follows: Named<Data>) => looks(of(generator, '/g/generators/u', { is: 'online', capacity: 100, output: 50, ...follows }))!
  expect(unit({ capacity: 1200 }).size).toBeGreaterThan(2 * unit({}).size); expect(unit({ output: 100 }).fill).toBe(1); expect(unit({ output: 0 }).fill).toBeLessThan(unit({}).fill)
  expect([unit({}).from, unit({ capacity: 1200 }).from, unit({ is: 'tripped' }).from]).toEqual([7, 0, 0])
  expect(new Set([unit({}), unit({ is: 'offline' }), unit({ is: 'tripped' })].map(({ colour }) => colour)).size).toBe(3)
  const [whole, shed] = [20, 12].map(served => looks(of(load, '/g/loads/l', { demand: 20, served }))!)
  expect(whole!.colour).toBe(load.visuals.map.colour); expect(shed!.colour).not.toBe(whole!.colour)
})

test('the legend says what is on the map now, and no more, with the numbers of the bands', () => {
  const says = (...all: Shown[]): readonly string[] => signsOf(all).map(one => one.says)
  expect(signsOf([])).toEqual([])
  expect(says(lineOf({}), lineOf({ loading: 95 }))).toEqual(['Line loaded below 70 %', 'Line loaded 90 to 100 %', expect.stringContaining('the higher its voltage')])
  expect(says(lineOf({ is: 'tripped' }))[0]).toBe('Line tripped by its protection')
  const buses = ['a', 'b', 'c'].map(name => of(bus, `/g/buses/${name}`, { powered: true, nominal: 420, label: `Bus ${name}`, island: name === 'c' ? 'c' : 'a' }))
  expect(says(...buses)).toEqual(['Island that split off, at Bus c'])
  // No two entries are the same: the page tells them apart by sign, colour and words.
  const all = signsOf([...buses, lineOf({}), lineOf({ is: 'open' }), of(link, '/k', { is: 'blocked' }), of(generator, '/u', { is: 'offline' }), of(load, '/l', {})])
  expect(new Set(all.map(({ sign, colour, says }) => `${sign} ${colour} ${says}`)).size).toBe(all.length)
})
