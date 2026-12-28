// The one definition of an alarm, raised and acknowledged through an engine of the test: a tank that must not run dry.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Definition, type EngineCode, checkEngine } from '@leitbild/scenario'
import { definitionsOnDisk } from '../scenarios/store.ts'
import { type Causes, carryOutAlarm, tellAlarms } from './alarms.ts'
import { start } from './plant/test/definitions.ts'

/** It holds 10 at first and loses one a second; at 10 and at 20 seconds somebody fills it. */
const levelAt = (time: number): number => 10 - (time % 10)
const tank: EngineCode = () => ({
  compute: (to, read) => ({ variables: { [read.engine]: { level: levelAt(to) }, ...tellAlarms(read, to, {
    [`${read.engine}/alarms/low`]: levelAt(to) < 4 ? `the level is ${levelAt(to)}` : undefined, [`${read.engine}/alarms/dry`]: levelAt(to) < 2 ? 'almost nothing is left' : undefined }) } }),
  carryOut: (request, read) => carryOutAlarm(request, read) ?? { done: false, why: 'it does nothing else' },
})
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/tank', means: 'It must not run dry.', engine: { code: 'tank', moves: ['tools/alarms', 'tools/alarm'] }, variables: { level: { means: 'how full', is: 10 } }, contains: { alarms: { of: 'tools/alarms', contains: {
    low: { of: 'tools/alarm', parameters: { label: 'Level low', priority: 'caution' } }, dry: { of: 'tools/alarm', parameters: { label: 'Almost dry', priority: 'emergency' } } } } } },
  { form: 'definition/1', name: 'tools/try', means: 'A tank.', contains: { desk: { of: 'people/desk' }, tank: { of: 'tools/tank' } } },
]
const data = await mkdtemp(join(tmpdir(), 'alarms-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const onDisk = await definitionsOnDisk(data, [join(import.meta.dir, '../scenarios')]), more = new Map(own.map(one => [one.name, { ...one, name: `${one.name}#1` }]))
const definitions = { ...onDisk, read: async (name: string) => more.get(name.split('#')[0]!) ?? await onDisk.read(name) }

test('an alarm is raised with its cause, stays to be acknowledged when the cause is gone, and is raised anew', async () => {
  const { act, at, pass } = await start(definitions, 'tools/try', 'try-1', '/desk', { tank }), list = '/tank/alarms', low = `${list}/low`
  expect(await at(low)).toMatchObject({ standing: false, acknowledged: true, times: 0 })
  expect(await act(low, 'acknowledge')).toMatchObject({ done: false, because: 'engine' })
  await pass(7)
  expect(await at(low)).toMatchObject({ standing: true, acknowledged: false, why: 'the level is 3', since: 7, times: 1 })
  expect(await at(list)).toEqual({ standing: 1, 'not acknowledged': 1, worst: 'caution', first: low })
  await pass(2)
  expect(await at(list)).toEqual({ standing: 2, 'not acknowledged': 2, worst: 'emergency', first: low })
  expect(await act(low, 'acknowledge', undefined, true)).toMatchObject({ done: true }); expect(await at(low)).toMatchObject({ acknowledged: false })
  expect(await act(low, 'acknowledge')).toMatchObject({ done: true }); expect(await at(low)).toMatchObject({ standing: true, acknowledged: true, 'acknowledged from': '/desk' })
  await pass(3)
  expect(await at(low)).toMatchObject({ standing: false, 'gone at': 10, why: 'the level is 3' })
  expect(await at(list)).toEqual({ standing: 0, 'not acknowledged': 1, worst: 'emergency', first: `${list}/dry` })
  expect(await act(list, 'acknowledge all')).toMatchObject({ done: true }); expect(await act(list, 'acknowledge all')).toMatchObject({ done: false })
  expect(await at(list)).toEqual({ standing: 0, 'not acknowledged': 0, worst: '', first: null })
  await pass(5)
  expect(await at(low)).toMatchObject({ standing: true, acknowledged: false, since: 17, 'gone at': null, times: 2, 'acknowledged from': null })
})

test('an engine says which alarm came first and which follows from it, and what it does not say changes nothing', async () => {
  const LOW = '/tank/alarms/low', DRY = '/tank/alarms/dry', causes: { [time: number]: Causes } = {
    1: { [LOW]: { why: 'low', 'came first': true }, [DRY]: { why: 'dry', 'came first': false, 'follows from': LOW } }, 2: { [LOW]: 'low', [DRY]: 'dry' },
    3: { [LOW]: 'low', [DRY]: { why: 'dry', 'follows from': null } }, 4: { [LOW]: 'low', [DRY]: { why: 'dry', 'follows from': LOW } }, 5: { [LOW]: undefined, [DRY]: undefined }, 6: { [DRY]: 'dry again' },
  }
  const says: EngineCode = () => ({ compute: (to, read) => ({ variables: tellAlarms(read, to, causes[to] ?? {}) }) })
  const { at, pass } = await start(definitions, 'tools/try', 'try-1', '/desk', { tank: says })
  const both = async () => { await pass(1); return Promise.all([LOW, DRY].map(async name => { const is = await at(name); return [is['came first'] ?? null, is['follows from'] ?? null] })) }
  expect([(await at(LOW))['came first'] ?? null, (await at(DRY))['follows from'] ?? null]).toEqual([null, null])
  expect(await both()).toEqual([[true, null], [false, LOW]])
  expect(await both()).toEqual([[true, null], [false, LOW]])
  expect(await both()).toEqual([[true, null], [false, null]])
  expect(await both()).toEqual([[true, null], [false, LOW]])
  // Both have gone, and what followed still says from which.
  expect(await both()).toEqual([[false, null], [false, LOW]])
  expect(await both()).toEqual([[false, null], [null, null]])
})

test('kept while an alarm stands and started again, everything goes on as it was', async () => {
  expect(await checkEngine({ definitions, code: { tank }, scenario: 'tools/try', 'kept at': 9, further: 15, requests: [{ time: 8, component: '/tank/alarms/low', action: 'acknowledge' }, { time: 12, component: '/tank/alarms', action: 'acknowledge all' }] })).toEqual([])
})
