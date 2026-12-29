// The layers of the map: what a visual says belongs together, and what one page hides.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { layerOf, layersOn, seenOn } from '../scenario/layers.ts'
import { isAreaIn, onMap } from '../scenario/shown.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const of = (name: string, colour: string, more: object = {}): Definition => ({ form: 'definition/1', name, means: 'For a test.', visuals: { map: { colour, shows: { layer: 'belongs to', label: 'label' }, ...more } } })
const definitions = new Map([of('t/boat', '#112233'), of('t/buoy', '#445566'), of('t/rock', '#778899', { shows: {} }), of('t/source', '#000000')].map(one => [one.name, one]))
const held = (name: string, its: string, to?: string): [string, Held] => [name, { name, of: its, contains: [], parameters: to === undefined ? {} : { 'belongs to': to }, variables: { at: { lon: 10, lat: 59 } } }]
const all = new Map([held('/sea/a', 't/boat', '/fleet'), held('/sea/b', 't/boat', '../fleet'), held('/sea/c', 't/buoy', '/fleet'), held('/sea/d', 't/buoy', 'Marks'), held('/sea/e', 't/rock'), ['/fleet', { name: '/fleet', of: 't/source', contains: [], parameters: { label: 'The fleet' } } as Held]])
const shown = onMap(all, definitions, 0), names = (some: typeof shown) => some.map(({ name }) => name)

test('a layer is called by the label of the component it names, or by its word; one that says none is in none', () => {
  expect(shown.map(layerOf)).toEqual(['/fleet', '/fleet', '/fleet', '/sea/Marks', undefined])
  // Only where all marks of a layer have one colour does that stand for it.
  expect(layersOn(shown, all, definitions)).toEqual([{ name: '/sea/Marks', label: 'Marks', marks: 1, colour: '#445566' }, { name: '/fleet', label: 'The fleet', marks: 3 }])
  expect(layersOn(shown.filter(({ name }) => name === '/sea/e'), all, definitions)).toEqual([])
})

test('a hidden layer is off the map, but for what is pointed at, and what is in no layer stays', () => {
  expect(seenOn(shown, new Set(), new Set())).toBe(shown)
  expect(names(seenOn(shown, new Set(['/fleet']), new Set()))).toEqual(['/sea/d', '/sea/e'])
  expect(names(seenOn(shown, new Set(['/fleet', '/sea/Marks']), new Set(['/sea/b'])))).toEqual(['/sea/b', '/sea/e'])
})

test('the page offers each layer with how many marks it has, checked while it is seen, and nothing where there is none', async () => {
  const { default: Legend } = await import('../scenario/Legend.svelte') as { default: Parameters<typeof render>[0] }
  const drawn = (props: object): string => render(Legend, { props: { states: [], ...props } as never }).body, page = drawn({ layers: layersOn(shown, all, definitions), hidden: new Set(['/fleet']) })
  expect(page).toContain('Shown on the map'); expect(page).not.toContain('Signs on the map')
  expect([...page.matchAll(/<input type="checkbox"([^>]*)>/g)].map(([, more]) => /checked/.test(more!))).toEqual([true, false])
  expect(drawn({})).not.toContain('<details')
})

test('a stretch of road is no area, though its definition fills areas', () => {
  const lines = [{ points: [{ at: { lon: 10, lat: 59 } }, { at: { lon: 11, lat: 59 } }, { at: { lon: 11, lat: 60 } }] }]
  expect([{ is: 'area', lines }, { lines }, { is: 'line', lines }, { is: 'points', lines }, undefined, 3].map(said => isAreaIn(said as never))).toEqual([true, true, false, false, false, false])
})
