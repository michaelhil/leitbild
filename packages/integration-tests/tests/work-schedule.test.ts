// The planning engine with today's solver, on the schedule as it lies prepared: the solver runs in programs of its own, as it does in
// service. This is where the two are held to one port, until one may import the other.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Data, type EngineCode, type Named, startSession } from '../../scenario/src/index.ts'
import { solverForEngine } from '../../../apps/planning/src/for-engine/solver.ts'
import { planningOver } from '../../../apps/world/src/engines/planning/engine.ts'
import { definitionsOnDisk } from '../../../apps/world/src/scenarios/store.ts'

const WORLD = join(import.meta.dir, '../../../apps/world/src'), data = await mkdtemp(join(tmpdir(), 'work-schedule-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const definitions = await definitionsOnDisk(data, [join(WORLD, 'scenarios'), ...['guide', 'log', 'moment', 'plant', 'grid', 'planning'].map(name => join(WORLD, 'engines', name, 'definitions'))])
const still: EngineCode = () => ({ compute: () => ({}) })
type Told = { readonly done: boolean; readonly why?: string; readonly told?: string; readonly tells?: Named<Data> }

test('the solver works the prepared schedule out, tells why, tries an earlier hour and a longer task', async () => {
  const { session, answer } = await startSession({ definitions, code: { guide: still, log: still, plant: still, planning: planningOver(solverForEngine) }, name: 'one', by: 'person one', scenario: 'nuclear-maintenance-planning' })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  await session.request('person one', { component: '/desk', action: 'take' })
  const act = async (component: string, action: string, sent?: Named<Data>) => await session.request('person one', { from: '/desk', component, action, ...(sent && { with: sent }) }) as Told
  const seen = async (component: string) => (await session.look('person one', { from: '/desk', component }) as unknown as { seen: { variables: Named<Data> } }).seen.variables
  try {
    const worked = await act('/schedule', 'work out', {})
    expect(worked).toMatchObject({ done: true })
    const best = (await seen('/schedule')).best as string, option = await seen(best)
    expect(option).toMatchObject({ is: 'fits', recommended: true, 'still holds': true })
    // Every task has its hour and its crews, after those it waits for, and before the hour it is due.
    const rows = (option.tasks as unknown as { list: readonly { task: string; starts: string; finishes: string; by: readonly string[] }[] }).list, of = new Map(rows.map(row => [row.task.split('/').at(-1)!, row]))
    expect(rows).toHaveLength(16)
    expect(rows.every(row => row.by.length > 0)).toBe(true)
    expect(Date.parse(of.get('isolate')!.finishes)).toBeLessThanOrEqual(Date.parse(of.get('verify-isolation')!.starts))
    expect(Date.parse(of.get('restore')!.finishes)).toBeLessThanOrEqual(Date.parse('2026-11-19T15:00+01:00'))
    const why = await act(best, 'explain', {}), longer = await act(best, 'try', { task: 'tasks/hx-work', lasts: 4 })
    expect((why.tells as unknown as { list: readonly string[] }).list.length).toBeGreaterThan(0)
    expect(longer).toMatchObject({ done: true, tells: { breaks: expect.any(Array) } })
    const earlier = await act('/schedule', 'work out', { label: 'By 14:00', task: 'schedule/tasks/restore', by: '2026-11-18T14:00+01:00' })
    expect(earlier).toMatchObject({ done: true, told: expect.stringContaining('By 14:00') })
    const tried = Object.keys((await session.look('person one', { from: '/desk', component: '/schedule' }) as unknown as { seen: { contains: object } }).seen.contains).filter(name => name.startsWith('option')), all = await Promise.all(tried.map(name => seen(`/schedule/${name}`)))
    const refused = tried[all.findIndex(one => one.label === 'By 14:00')]!
    expect(await seen(`/schedule/${refused}`)).toMatchObject({ is: 'cannot be done' })
    expect(await act(`/schedule/${refused}`, 'explain', { ask: 'why it cannot be done' })).toMatchObject({ done: true })
  } finally { await session.request('person one', { from: '/desk', component: '/', action: 'end' }) }
}, 60_000)
