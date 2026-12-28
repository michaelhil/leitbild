// Finding one component among thousands: what a person writes, and what is found by it.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import line from '../../engines/grid/definitions/grid/line.json' with { type: 'json' }
import unit from '../../engines/grid/definitions/grid/generator.json' with { type: 'json' }
import { findIn, kindsIn } from '../finding.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
const definitions = new Map<string, Definition>([['grid/line#1', line as unknown as Definition], ['grid/generator#1', unit as unknown as Definition]])
const held = (name: string, of: string, variables: object): [string, Held] => [name, { name, of, contains: [], variables } as unknown as Held]
const all = new Map([
  held('/grid/lines/osm-1', 'grid/line#1', { called: 'Svartisen – Nedre Røssåga 420 kV', is: 'closed' }),
  held('/grid/lines/osm-2', 'grid/line#1', { called: 'Smibelg – Sjona 132 kV', is: 'tripped', why: 'it carried far more than it can at once' }),
  held('/grid/lines/osm-3', 'grid/line#1', { called: 'Rana – Svartisen 420 kV', is: 'open' }),
  held('/grid/generators/nve-hydro-222', 'grid/generator#1', { called: 'Svartisen', sort: 'hydro', is: 'online' }),
  held('/grid/generators/nve-hydro-10', 'grid/generator#1', { called: 'Rana', sort: 'hydro', is: 'tripped' }),
])
const names = (sought: Parameters<typeof findIn>[2], most?: number): string[] => findIn(all, definitions, sought, most).found.map(({ name }) => name.split('/').at(-1)!)

test('it is found by the words of what it is called, in any letters and order, and by its name, its kind and what it says of itself', () => {
  // What is called so from its beginning stands first.
  expect(names({ words: 'svartisen' })).toEqual(['nve-hydro-222', 'osm-1', 'osm-3'])
  expect(names({ words: 'rossaga svart' })).toEqual(['osm-1'])
  expect(names({ words: 'Smibelg–Sjona' })).toEqual(['osm-2'])
  expect(names({ words: 'hydro-222' })).toEqual(['nve-hydro-222'])
  expect(names({ words: 'tripped' })).toEqual(['nve-hydro-10', 'osm-2'])
  expect(names({ words: 'line tripped' })).toEqual(['osm-2'])
  expect(names({ words: 'nobody' })).toEqual([])
  expect(findIn(all, definitions, { words: 'smibelg' }).found).toEqual([{ name: '/grid/lines/osm-2', label: 'Smibelg – Sjona 132 kV', kind: 'line', off: 'tripped' }])
})
test('a kind, what is off or in alarm, and what may be found at all leave out the others; with nothing sought nothing is found', () => {
  expect(names({ words: '', kind: 'generator' })).toEqual(['nve-hydro-10', 'nve-hydro-222'])
  expect(names({ words: '', troubled: true })).toEqual(['nve-hydro-10', 'osm-3', 'osm-2'])
  expect(names({ words: 'svartisen', among: name => name.startsWith('/grid/lines/') })).toEqual(['osm-1', 'osm-3'])
  expect(findIn(all, definitions, { words: ' ' })).toEqual({ found: [], count: 0 })
  expect(findIn(all, definitions, { words: 'grid' }, 2)).toMatchObject({ count: 5, found: [{}, {}] })
  expect(kindsIn(all)).toEqual([['generator', 2], ['line', 3]])
})
test('the field stands with a choice of kinds and lists nothing before something is sought', async () => {
  const { default: Find } = await import('../Find.svelte') as { default: Parameters<typeof render>[0] }
  const text = render(Find, { props: { reach: { all, definitions }, picks: () => undefined } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
  for (const says of ['type="search"', 'generator (2)', 'line (3)', 'Only what is off or in alarm']) expect(text).toContain(says)
  expect(text).not.toContain('<li>')
})
