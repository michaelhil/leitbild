// Everything that was made of the displays and the procedures of the old plant, against one session of its unit: each can be opened from its
// shelf, every step of a procedure can be reached and done, and every variable that is read is one that the plant has.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { type Data, type Definition, type Named, type Use, checkDefinition } from '@leitbild/scenario'
import { allIn, type Held, laidOver } from '../../../views/held.ts'
import { type Drawn, namedBy, rowsOf } from '../../../views/display/readings.ts'
import { alone, start, store } from '../../plant/test/definitions.ts'
import { engine as procedure } from '../engine.ts'

const { definitions, clear } = await store(alone)
const shelves = await Promise.all(['displays', 'procedures'].map(async name => (await definitions.read(`${name}/plant`)) as Definition))
const offered = (shelf: Definition) => (shelf.properties!.offers!.is as unknown as { readonly list: readonly { readonly of: string; readonly label: string }[] }).list
let session: Awaited<ReturnType<typeof start>>, plant: ReadonlyMap<string, Held>
/** What one look at everything tells, and the look is over. */
const all = async (): Promise<ReadonlyMap<string, Held>> => {
  const closes = new AbortController(), answer = await session.session.look('person one', { from: '/desk', component: '/', open: true }, () => {}, closes.signal)
  closes.abort()
  if (!answer.done || answer.seen === undefined) throw new Error(JSON.stringify(answer))
  return allIn('/', laidOver(undefined, answer.seen as Use)!)
}
beforeAll(async () => { session = await start(definitions, alone.name, 'try-1', '/desk', { procedure }); await session.pass(5); plant = await all() }, 30_000)
afterAll(clear)
const last = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
const has = (ref: string): boolean => { const dot = ref.lastIndexOf('.'); return ref.slice(dot + 1) in (plant.get(`/unit/plant/${ref.slice(0, dot)}`)?.variables ?? {}) }

test('every display reads only variables of the plant, and there is something to see in each', async () => {
  const wrong: string[] = []
  expect(offered(shelves[0]!).length).toBeGreaterThan(150)
  for (const { of } of offered(shelves[0]!)) {
    const one = (await definitions.read(of)) as Definition, drawn = one.properties?.drawing?.is as unknown as Drawn | undefined, rows = rowsOf(one.properties?.values?.is), faults = checkDefinition(one).faults
    if (faults !== undefined || (drawn === undefined && rows.length === 0)) wrong.push(`${of}: ${JSON.stringify(faults ?? 'empty')}`)
    wrong.push(...namedBy(drawn, rows).filter(ref => !has(ref)).map(ref => `${of}: ${ref}`))
  }
  expect(wrong).toEqual([])
})

test('every procedure is opened from the shelf, and each of its steps is begun at, read and confirmed by each of its ways', async () => {
  const wrong: string[] = [], procedures = offered(shelves[1]!)
  expect(procedures).toHaveLength(39)
  for (const { of, label } of procedures) {
    const it = `/unit/procedures/${last(of)}`, taken = await session.act('/unit/procedures', 'take in', { name: last(of), of })
    if (!taken.done) { wrong.push(`${of}: ${JSON.stringify(taken)}`); continue }
    const now = await all(), held = now.get(it)!, inside = (name: string): readonly Held[] => now.get(name)!.contains.map(one => now.get(one)!)
    if (held.parameters?.label !== label || inside(it).length === 0) wrong.push(`${of}: it has no step or another label`)
    for (const step of inside(it)) {
      const begun = await session.act(it, 'begin', { at: last(step.name) })
      if (!begun.done) { wrong.push(`${step.name}: ${JSON.stringify(begun)}`); continue }
      const reads = ((step.parameters?.reads as { readonly list?: readonly { readonly variable?: string }[] } | undefined)?.list ?? []).flatMap(({ variable }) => variable ?? [])
      wrong.push(...reads.filter(ref => !has(ref)).map(ref => `${step.name}: ${ref}`))
      for (const line of (step.parameters?.does ?? []) as readonly Data[]) if (typeof line !== 'string' || line === '') wrong.push(`${step.name}: an empty line`)
      for (const way of inside(step.name)) {
        const confirmed = await session.act(step.name, 'confirm', { way: last(way.name), why: 'to try it' }, true), other = String(way.parameters?.['goes on in'] ?? '').split(', at the step ')[0]
        if (!confirmed.done) wrong.push(`${way.name}: ${JSON.stringify(confirmed)}`)
        if (other !== '' && !procedures.some(one => one.label === other)) wrong.push(`${way.name}: it goes on in ${other}`)
      }
      if (step.contains.length === 0 && !(await session.act(step.name, 'confirm', { why: 'to try it' }, true)).done) wrong.push(`${step.name}: it is not confirmed`)
      await session.act(it, 'stop')
    }
    // What a check reads is there: of a variable that the plant has not, it would be unknown.
    const checks = [...(await all()).values()].filter(({ name, of: what }) => name.startsWith(`${it}/`) && String(what).startsWith('tools/procedure/check#'))
    wrong.push(...checks.filter(({ variables }) => (variables as Named<Data>).reads === null).map(({ name }) => `${name}: it reads nothing`))
    if (!(await session.act(it, 'take out')).done) wrong.push(`${it}: it is not closed`)
  }
  expect(wrong).toEqual([])
}, 120_000)
