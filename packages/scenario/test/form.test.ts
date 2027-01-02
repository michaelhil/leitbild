// Every example of the forms is taken: one test for each. The examples lie in forms-examples.json, as the forms write them.
import { expect, test } from 'bun:test'
import {
  type Checked, type SessionAction, FORM, checkAnswer, checkDefinition, checkLine, checkMessage, checkSeen, checkSent, checkUse,
} from '../src/index.ts'
import { checkAt, checkComponentName, checkDefinitionName, checkNameOrVariable, checkSpec, checkVisuals } from './parts.ts'

type Example = { readonly section: string; readonly sort: string; readonly data: unknown }
const examples: Example[] = await Bun.file(new URL('./forms-examples.json', import.meta.url)).json()
const concepts: { form: { where: string; names: string[] }[] } = await Bun.file(new URL('../concepts.json', import.meta.url)).json()

const each = (x: unknown, check: (item: unknown, name: string) => Checked<unknown>): Checked<unknown>[] =>
  Array.isArray(x) ? x.map((item, i) => check(item, String(i))) : Object.entries(x as { [name: string]: unknown }).map(([name, item]) =>
    check(item, name))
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

test('the forms have 71 examples, of the eleven sorts', () => {
  expect(examples.length).toBe(71)
  expect([...new Set(examples.map(example => example.sort))].sort()).toEqual(Object.keys(checks).sort())
})

test('"one of" of a list says what each of its items may be, and of anything else what it is as a whole', () => {
  const lamps = { sort: ['text'], 'one of': ['head', 'brake', 'reverse', 'left', 'right', 'blue'], means: 'which lamps are on' }
  const loop = (is: unknown, spec: object = lamps): string[] => (checkDefinition({ form: 'definition/1', name: 'a/car', means: 'm',
    variables: { lamps: { ...spec, ...(is === undefined ? {} : { is }) } } }).faults ?? []).map(fault => `${fault.in}: ${fault.why}`)
  for (const is of [undefined, [], ['head'], ['blue', 'head', 'brake']]) expect(loop(is)).toEqual([])
  const none = 'is none of "head", "brake", "reverse", "left", "right", "blue"'
  expect(loop(['head', 'horn', 'blue'])).toEqual([`variables.lamps.is[1]: "horn" ${none}`])
  expect(loop(['head', 7])).toEqual(['variables.lamps.is[1]: 7 is not a text', `variables.lamps.is[1]: 7 ${none}`])
  expect(loop('head')).toEqual(['variables.lamps.is: "head" is not a list'])
  // Each of them is held to the sort of an item, and to its limits.
  expect(loop(undefined, { ...lamps, 'one of': ['head', 7] })).toEqual(['variables.lamps.one of[1]: 7 is not a text'])
  expect(loop([2], { is: [1], 'one of': [1, 2, 30], limits: [0, 9], means: 'm' })).toEqual(['variables.lamps.one of[2]: 30 is outside its limits: it is at least 0 and at most 9'])
  // Not a list: as before, and data with names as a whole.
  expect([loop('winter', { 'one of': ['summer', 'winter'], means: 'm' }), loop('spring', { 'one of': ['summer', 'winter'], means: 'm' })])
    .toEqual([[], ['variables.lamps.is: "spring" is none of "summer", "winter"']])
  const data = { sort: 'data', 'one of': [{ x: 1, y: 2 }, { x: 3 }], means: 'm' }
  expect([loop({ y: 2, x: 1 }, data), loop({ x: 1 }, data)]).toEqual([[], ['variables.lamps.is: {"x":1} is none of {"x":1,"y":2}, {"x":3}']])
})

test.each(examples.map((example, i) => [`${i + 1}, ${example.sort}, of "${example.section}"`, example] as const))('example %s is taken',
  (_name, example) => {
  for (const read of checks[example.sort]!(example.data)) expect(read.faults ?? []).toEqual([])
})

test('what is checked is given back as it was written', () => {
  const pump = examples.find(example => example.sort === 'definition')!.data
  expect(checkDefinition(pump).data).toEqual(pump as never)
})

test('what was decided after the examples were written is taken: when a role lets go, the files of an engine, who may use what was kept', () => {
  const kept = { form: 'definition/1', name: 'agent/one/monday afternoon', means: 'The region on Monday afternoon.', kept: true }
  expect(checkDefinition(kept).faults).toBeUndefined()
  for (const who of ['everybody', 'link', 'person two']) expect(checkMessage({ do: 'request', name: kept.name, action: 'let in', with: { who, may: 'use' } }).faults).toBeUndefined()
  expect(checkDefinition({ form: 'definition/1', name: 'site/operator', means: 'A desk.',
    role: { for: ['person'], sees: ['plant'], 'when left': { it: 'let go', after: 30 } } }).faults).toBeUndefined()
  expect(checkDefinition({ form: 'definition/1', name: 'pwr/unit', means: 'A unit.',
    engine: { code: 'pwr', moves: ['pwr/pump'], files: [{ file: 'tables.bin', checksum: 'sha256:9f2c' }] } }).faults).toBeUndefined()
})

test('the names of the form are those of the table, row by row', () => {
  expect(Object.keys(FORM).sort()).toEqual(concepts.form.map(row => row.where).sort())
  for (const row of concepts.form) expect([row.where, [...FORM[row.where]!].sort()]).toEqual([row.where, [...row.names].sort()])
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
