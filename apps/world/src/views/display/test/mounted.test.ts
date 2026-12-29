// Every display of both plants, mounted as the page mounts it: one that a page cannot hold stops the whole page, and a drawing to HTML on the
// server does not show it.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { pageOf } from '../../test/mounted.ts'
import { type Drawn, type Row, namedBy } from '../readings.ts'

const SRC = join(import.meta.dir, '../../..'), LEAD = 'engines/lead-plant/definitions/lead-plant/displays', OLD = 'scenarios/definitions/displays/plant'
let page: Awaited<ReturnType<typeof pageOf>>
beforeAll(async () => { page = await pageOf(join(SRC, 'views/scenario/panels/display.svelte')) })
afterAll(() => page.end())

const rowsIn = (one: Definition): readonly Row[] => (one.properties?.values?.is as unknown as { readonly list?: readonly Row[] } | undefined)?.list ?? []
/** What a page holds where a display stands open: the unit, and each part that the display reads with the values given, or else the number 1. */
const given = (one: Definition, says: Readonly<Record<string, unknown>> = {}) => {
  const parts = new Map<string, Record<string, unknown>>()
  for (const ref of [...namedBy(one.properties?.drawing?.is as unknown as Drawn | undefined, rowsIn(one)), ...rowsIn(one).map(row => row.variable ?? row.ref)]) {
    const dot = ref.lastIndexOf('.'), part = ref.slice(0, dot), name = ref.slice(dot + 1)
    parts.set(part, { ...parts.get(part), [name]: says[ref] ?? 1 })
  }
  const held = { name: '/unit/displays/one', of: one.name, contains: [], parameters: { label: 'One', shown: '../plant' } } as unknown as Held
  const all = new Map<string, Held>([['/unit', { name: '/unit', contains: ['/unit/plant'] } as unknown as Held], ['/unit/plant', { name: '/unit/plant', contains: [...parts.keys()].map(part => `/unit/plant/${part}`) } as unknown as Held], [held.name, held],
    ...[...parts].map(([part, variables]) => [`/unit/plant/${part}`, { name: `/unit/plant/${part}`, contains: [], variables } as unknown as Held] as const)])
  return { held, follows: { label: 'One' }, definition: one, definitions: new Map(), all, time: 5, date: undefined, lines: [], broken: undefined, may: () => true, request: async () => ({ done: true }), choose: () => {}, looksAt: async () => ({ done: false }) }
}
const read = async (file: string): Promise<Definition> => await Bun.file(join(SRC, file)).json() as Definition

test('the display of a lead pump, which writes whether its motor is on in two rows, is mounted and follows a value', async () => {
  const one = await read(`${LEAD}/lp1.json`), twice = rowsIn(one).filter(({ ref }) => ref === 'lp1.driven')
  expect(twice).toHaveLength(2)
  const at = page.mounted(given(one, { 'lp1.driven': true, 'lp1.speed': 450 }))
  expect(at.text()).toContain(twice[1]!.label); expect(at.text()).toContain('450 rpm'); expect(at.text()).toContain('RUN')
  at.change({ time: 10, all: given(one, { 'lp1.driven': false, 'lp1.speed': 225 }).all })
  expect(at.text()).toContain('225 rpm'); expect(at.text()).toContain('STOP'); expect(at.text()).not.toContain('RUN')
  at.close()
})

test('every display of both plants is mounted, and follows a value', async () => {
  const stopped: string[] = [], files = [LEAD, OLD].flatMap(folder => [...new Bun.Glob('*.json').scanSync(join(SRC, folder))].map(file => `${folder}/${file}`))
  expect(files.length).toBeGreaterThan(200)
  for (const file of files) {
    const one = await read(file)
    try { const at = page.mounted(given(one)); at.change({ time: 10, all: given(one).all }); if (rowsIn(one).some(({ label }) => !at.text().includes(label.replace(/\s+/g, ' ').trim()))) stopped.push(`${file}: a row is not there`); at.close() } catch (error) { stopped.push(`${file}: ${(error as Error).message}`) }
  }
  expect(stopped).toEqual([])
}, 20_000)
