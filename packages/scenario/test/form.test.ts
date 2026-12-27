// Every example of the forms is taken: one test for each. The examples lie in forms-examples.json, as the forms write them.
import { expect, test } from 'bun:test'
import {
  type Checked, type SessionAction, FORM, checkAnswer, checkComponentName, checkDefinition, checkDefinitionName, checkLine, checkMessage, checkNameOrVariable,
  checkSeen, checkSent, checkSpec, checkUse,
} from '../src/index.ts'
import { checkAt, checkVisuals } from './parts.ts'

type Example = { readonly section: string; readonly sort: string; readonly data: unknown }
const examples: Example[] = await Bun.file(new URL('./forms-examples.json', import.meta.url)).json()
const concepts: { form: { where: string; names: string[] }[] } = await Bun.file(new URL('../concepts.json', import.meta.url)).json()

const each = (x: unknown, check: (item: unknown, name: string) => Checked<unknown>): Checked<unknown>[] =>
  Array.isArray(x) ? x.map((item, i) => check(item, String(i))) : Object.entries(x as { [name: string]: unknown }).map(([name, item]) => check(item, name))
const isComponent = (name: unknown): boolean => typeof name === 'string' && (name.startsWith('/') || name.startsWith('.') || name.includes('.'))
/** How each sort of example is checked. */
const checks: { readonly [sort: string]: (x: unknown) => Checked<unknown>[] } = {
  names: x => each(x, name => (isComponent(name) ? checkNameOrVariable(name) : checkDefinitionName(name))),
  definition: x => [checkDefinition(x)],
  members: x => each(x, checkSpec),
  uses: x => each(x, checkUse),
  at: x => each(x, checkAt),
  look: x => [checkSeen(x)],
  line: x => [checkLine(x)],
  message: x => [checkMessage(x)],
  answer: x => [checkAnswer(x)],
  sent: x => { const sent = x as { action: SessionAction; with?: unknown }; return [checkSent(sent.action, sent.with)] },
  visuals: x => [checkVisuals(x)],
}

test('the forms have 58 examples, of the eleven sorts', () => {
  expect(examples.length).toBe(58)
  expect([...new Set(examples.map(example => example.sort))].sort()).toEqual(Object.keys(checks).sort())
})

test.each(examples.map((example, i) => [`${i + 1}, ${example.sort}, of "${example.section}"`, example] as const))('example %s is taken', (_name, example) => {
  for (const read of checks[example.sort]!(example.data)) expect(read.faults ?? []).toEqual([])
})

test('what is checked is given back as it was written', () => {
  const pump = examples.find(example => example.sort === 'definition')!.data
  expect(checkDefinition(pump).data).toEqual(pump as never)
})

test('what was decided after the examples were written is taken: when a role lets go, the files of an engine, for whom a kept definition is', () => {
  const kept = { form: 'definition/1', name: 'agent/one/monday afternoon', means: 'The region on Monday afternoon.', kept: true }
  expect(checkDefinition({ ...kept, for: ['two', 'ada'] }).faults).toBeUndefined()
  expect(checkDefinition({ ...kept, for: 'all' }).faults).toBeUndefined()
  expect(checkDefinition({ form: 'definition/1', name: 'site/operator', means: 'A desk.', role: { for: ['person'], sees: ['plant'], 'when left': { it: 'let go', after: 30 } } }).faults).toBeUndefined()
  expect(checkDefinition({ form: 'definition/1', name: 'pwr/unit', means: 'A unit.', engine: { code: 'pwr', moves: ['pwr/pump'], files: [{ file: 'tables.bin', checksum: 'sha256:9f2c' }] } }).faults).toBeUndefined()
})

test('the names of the form are those of the table, row by row', () => {
  expect(Object.keys(FORM).sort()).toEqual(concepts.form.map(row => row.where).sort())
  // Decided for the bridge of a vessel, and not in the table yet.
  const more: { readonly [where: string]: readonly string[] } = { role: ['at most'] }
  for (const row of concepts.form) expect([row.where, [...FORM[row.where]!].sort()]).toEqual([row.where, [...new Set([...row.names, ...(more[row.where] ?? [])])].sort()])
})

test('a full name is read from the scenario of the component that says it', async () => {
  const { fullName } = await import('../src/index.ts')
  expect(fullName('/plant/room', '../unit/rcp-a')).toBe('/plant/unit/rcp-a')
  expect(fullName('/plant', 'unit/bus.powered')).toBe('/plant/unit/bus.powered')
  expect(fullName('/plant', '.')).toBe('/plant')
  expect(fullName('/', '/plant/unit')).toBe('/plant/unit')
  expect(fullName('/', '..')).toBeUndefined()
  expect(checkComponentName('/').faults).toBeUndefined()
})
