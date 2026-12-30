// The procedure as an engine of its own: one of the old plant worked through to its end with the real plant, and its rules with a small one.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Data, type Definition, type EngineCode, type Named, checkEngine } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { start } from '../../plant/test/definitions.ts'
import { engine as procedure, MOST_STEPS } from '../engine.ts'

/** What a tank holds goes up by one a second: something to read. */
const tank: EngineCode = () => ({ compute: to => ({ variables: { '/tank': { level: to } } }) })
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/tank', means: 'Something with a level.', engine: { code: 'tank' }, variables: { level: { means: 'how full', is: 0 } } },
  { form: 'definition/1', name: 'tools/filling', of: 'tools/procedure', means: 'Fill the tank.', contains: {
    fill: { of: 'tools/procedure/step', parameters: { number: 1, label: 'Fill it', does: ['Open the tap.', 'Watch it.'] }, contains: {
      full: { of: 'tools/procedure/way', parameters: { label: 'It is full' }, contains: { level: { of: 'tools/procedure/check', parameters: { label: 'The level is 30', variable: 'level', 'at least': 30, for: 10 }, connected: ['../../../tank'] } } },
      again: { of: 'tools/procedure/way', parameters: { number: 2, label: 'Begin anew', to: '../fill' } } } },
    close: { of: 'tools/procedure/step', parameters: { number: 2, label: 'Close it' } } } },
  { form: 'definition/1', name: 'tools/try', means: 'A tank and how to fill it.', contains: { desk: { of: 'people/desk' }, tank: { of: 'tools/tank' }, procedure: { of: 'tools/filling' } } },
  { form: 'definition/1', name: 'tools/one unit', means: 'A unit whose reactor trips.', contains: { desk: { of: 'people/desk' }, unit: { of: 'plant/unit' } } },
]
const data = await mkdtemp(join(tmpdir(), 'procedure-')), source = join(import.meta.dir, '../../..')
afterAll(() => rm(data, { recursive: true, force: true }))
const onDisk = await definitionsOnDisk(data, [join(source, 'scenarios'), ...['grid', 'guide', 'log', 'moment', 'plant', 'procedure'].map(name => join(source, 'engines', name, 'definitions'))])
const more = new Map(own.map(one => [one.name, { ...one, name: `${one.name}#1` }]))
const definitions = { ...onDisk, read: async (name: string) => more.get(name.split('#')[0]!) ?? await onDisk.read(name) }
const code = { procedure, tank }

test('after a trip: the procedure of the old plant is worked through to its end with the real plant, by the limits of its source', async () => {
  const { act, at, pass, look } = await start(definitions, 'tools/one unit', 'try-1', '/desk', code), it = '/unit/procedures/es-0-1'
  expect(await act('/unit/procedures', 'take in', { name: 'es-0-1', of: 'procedures/plant/es-0-1' })).toMatchObject({ done: true })
  await act('/unit/plant/manual-reactor-trip', 'press'); await pass(60)
  expect(await act(it, 'begin')).toMatchObject({ done: true, told: expect.stringContaining('Check feed') })
  await pass(5)
  // Of the feed one of five is enough, and each says what it read.
  expect(await at(`${it}/check-feed/feed-in-hand/checks-01`)).toEqual({ met: 'yes' })
  expect(await at(`${it}/check-feed/feed-in-hand/checks-01/check-01`)).toMatchObject({ met: 'yes', reads: { is: expect.any(Number) } })
  expect(await act(`${it}/check-feed`, 'confirm', { way: 'feed-in-hand' })).toMatchObject({ done: false, why: expect.stringContaining('not marked') })
  const go = async (step: string, way: string) => {
    for (const [i] of ((await look(`${it}/${step}`)).seen as unknown as { parameters: { does?: readonly string[] } }).parameters.does?.entries() ?? []) await act(`${it}/${step}`, 'mark', { line: i + 1 })
    return act(`${it}/${step}`, 'confirm', { way })
  }
  expect(await go('check-feed', 'feed-in-hand')).toMatchObject({ done: true }); await pass(5)
  expect(await go('check-steam-release', 'go-on')).toMatchObject({ done: true }); await pass(5)
  expect(await go('check-faulted-sg', 'none')).toMatchObject({ done: true }); await pass(5)
  // A way that is not so is taken only with a reason, and a way that no variable tells is judged by whoever confirms it.
  expect(await go('check-reactor-coolant', 'not-in-hand')).toMatchObject({ done: false, why: expect.stringContaining('One of these') })
  expect(await go('check-reactor-coolant', 'end-this-procedure')).toMatchObject({ done: true, told: expect.stringContaining('at its end') })
  expect(await at(it)).toMatchObject({ progress: 'at its end' })
  // Its checks are met and its words ask for more: that stays with whoever confirms it.
  const other = '/unit/procedures/e-1', way = `${other}/check-rcp-status/subcooling-margin-30-f`
  await act('/unit/procedures', 'take in', { name: 'e-1', of: 'procedures/plant/e-1' })
  expect(await act(other, 'begin', { at: 'no-such-step' })).toMatchObject({ done: false, why: expect.stringContaining('no step') })
  await act(other, 'begin', { at: 'check-rcp-status' }); await pass(5)
  expect([await at(`${way}/check-01`), await at(way)]).toMatchObject([{ met: 'yes' }, { met: 'not checked' }])
  expect(await look('/')).not.toHaveProperty('faults')
}, 60_000)

test('a step that is open is confirmed only with a reason; what is refused changes nothing, and a way may lead back', async () => {
  const { act, at, pass } = await start(definitions, 'tools/try', 'try-1', '/desk', code), fill = '/procedure/fill'
  expect(await act(fill, 'mark', { line: 1 })).toMatchObject({ done: false, why: expect.stringContaining('not under way') })
  await act('/procedure', 'begin'); await pass(5)
  expect(await act('/procedure', 'begin')).toMatchObject({ done: false }); expect(await act('/procedure/close', 'confirm')).toMatchObject({ done: false, why: expect.stringContaining('not in this step') })
  await act(fill, 'mark', { line: 1 })
  const all = async (): Promise<Named<Data>[]> => Promise.all(['/procedure', fill, `${fill}/full`, `${fill}/full/level`].map(at)), before = await all()
  for (const sent of [{}, { way: 'none' }, { way: 'full' }, { way: 'full', why: ' ' }]) expect(await act(fill, 'confirm', sent)).toMatchObject({ done: false })
  expect(await act(fill, 'mark', { line: 3 })).toMatchObject({ done: false }); expect(await act(fill, 'confirm', { way: 'full', why: 'to see' }, true)).toMatchObject({ done: true })
  expect(await all()).toEqual(before)
  expect(before[3]).toEqual({ reads: { is: 4 }, met: 'no', 'so since': null })
  await pass(30)
  expect(await at(`${fill}/full/level`)).toEqual({ reads: { is: 34 }, met: 'not yet', 'so since': 31 }) // It reads what was so when the time last passed.
  expect(await act(fill, 'confirm', { way: 'again', why: 'the wrong tap' })).toMatchObject({ done: true })
  expect(await at(fill)).toMatchObject({ done: [], 'began at': 35 })
  expect(await act(fill, 'confirm', { way: 'full', why: 'it is full enough' })).toMatchObject({ done: true })
  expect(await at(fill)).toMatchObject({ way: 'full', why: 'it is full enough', open: ['not marked: Open the tap.', 'not marked: Watch it.', 'not yet: The level is 30'], 'confirmed from': '/desk' })
  expect(await act('/procedure', 'stop', { why: 'the shift is over' })).toMatchObject({ done: true })
  expect(await at('/procedure')).toMatchObject({ progress: 'stopped', why: 'the shift is over' })
})

test('one that cannot be worked through as it is written is refused, and one that is kept goes on where it was', async () => {
  const { act } = await start(definitions, 'tools/try', 'try-1', '/desk', code)
  expect(await act('/procedure/fill/again', 'set', { parameters: { to: '../../tank' } })).toMatchObject({ done: false, why: expect.stringContaining('no step of this procedure') })
  expect(await act('/procedure/fill/full/level', 'set', { parameters: { 'at least': null } })).toMatchObject({ done: false })
  const steps = Object.fromEntries(Array.from({ length: MOST_STEPS + 1 }, (_, i) => [`s${i}`, { of: 'tools/procedure/step', parameters: { number: i + 1, label: 'One of many' } }]))
  expect(await act('/', 'take in', { name: 'long', of: 'tools/procedure', contains: steps })).toMatchObject({ done: false, why: expect.stringContaining(`it has ${MOST_STEPS + 1} steps, and one procedure has ${MOST_STEPS} at most`) })
  const { s0: _, ...fits } = steps
  expect(await act('/', 'take in', { name: 'long', of: 'tools/procedure', contains: fits })).toMatchObject({ done: true })
  expect(await checkEngine({ definitions, code: { ...code, guide: tank }, scenario: 'tools/try', 'kept at': 32, further: 20, requests: [
    { time: 1, component: '/procedure', action: 'begin' }, { time: 3, component: '/procedure/fill', action: 'mark', with: { line: 2 } }, { time: 45, component: '/procedure/fill', action: 'confirm', with: { way: 'full', why: 'in a hurry' } }] })).toEqual([])
})
