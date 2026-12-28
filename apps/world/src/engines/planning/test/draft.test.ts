// The scenario in which a plan is finished with an AI, led as its guide says, with the solver as in service and a plant that is made up.
import { expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import { LAST_TASK } from '../../../scenarios/test/last-task.ts'
import { begin } from './tried.ts'

const EXCHANGER = '../items/component-cooling-exchanger-a'
const task = (name: string, label: string, after: string, needs: Named<readonly string[]>): Named<Data> => ({
  name, of: 'planning/task', parameters: { label, on: [EXCHANGER], lasts: 2, after: [after] },
  contains: Object.fromEntries(Object.entries(needs).map(([need, crews]) => [need, { of: 'planning/need', parameters: { 'any of': crews.map(crew => `../../crews/${crew}`) } }])),
})

test('a draft says what is missing; an AI adds tasks and changes no rule, a person adds the last one, and the options are those of the whole plan', async () => {
  const { session, act, ai, seen, options } = await begin('outage-plan-from-a-draft'), problems = async (): Promise<string> => ((await seen('/schedule')).problems as string[]).join(' ')
  expect(await seen('/schedule')).toMatchObject({ ready: false })
  expect(await problems()).toContain('Component Cooling Water Pump A: worked on inside but never tested back into service.')
  expect(await act('/schedule', 'work out')).toMatchObject({ done: false, because: 'engine' })

  expect(await session.request({ agent: 'ai ada', for: 'one' }, { component: '/ai-desk', action: 'take' })).toMatchObject({ done: true })
  for (const sent of [
    task('hx-open', 'Open the exchanger', 'verify-isolation', { mechanics: ['station-crew'] }), task('hx-work', 'Clean its tubes', 'hx-open', { mechanics: ['station-crew', 'extra-crew'] }),
    task('hx-nde', 'Inspect it', 'hx-work', { specialists: ['nde-team'], inspector: ['inspector'] }), task('hx-close', 'Close it', 'hx-nde', { mechanics: ['station-crew'] }),
  ]) expect(await ai('/schedule/tasks', 'take in', sent)).toMatchObject({ done: true })
  expect(await ai('/schedule/tasks/sw-restore', 'set', { parameters: { after: ['sw-strainer', 'sw-electrical', 'hx-close'] } })).toMatchObject({ done: true })
  expect(await ai('/schedule/tasks/ready-to-test', 'set', { parameters: { after: ['motor-reconnect', 'hx-close', 'sw-restore'] } })).toMatchObject({ done: true })
  for (const [action, sent] of [['take out', undefined], ['set', { parameters: { items: [] } }]] as const)
    expect(await ai('/schedule/rules/both-b-pumps', action, sent)).toMatchObject({ done: false, because: 'role' })
  expect(await problems()).toContain('Component Cooling Heat Exchanger A: worked on inside but never tested back into service.')

  expect(await act('/schedule/tasks', 'take in', LAST_TASK)).toMatchObject({ done: true })
  expect(await seen('/schedule')).toMatchObject({ ready: true })
  expect(await act('/schedule', 'work out')).toMatchObject({ done: true })
  expect(await options()).toEqual(['option 1', 'option 2'])
  const option = await seen('/schedule/option 1')
  expect(option).toMatchObject({ is: 'fits', recommended: true, finishes: '2026-11-18T20:00+01:00', cost: 24_000 })
  expect((option.tasks as unknown as { list: readonly unknown[] }).list).toHaveLength(16)
  expect(await seen('/schedule/option 2')).toMatchObject({ label: 'With nobody more', is: 'fits', cost: 0 })
  // The AI reads the same comparison, and may ask for one of its own.
  expect(await ai('/schedule/tries', 'take in', { name: 'by-seven', of: 'planning/try', parameters: { label: 'By 19:00', task: '../tasks/restore', by: '2026-11-18T19:00+01:00' } })).toMatchObject({ done: true })
  expect(await ai('/schedule', 'work out')).toMatchObject({ done: true, told: expect.stringContaining('By 19:00') })
  expect(await act('/schedule/option 1', 'hold', { as: 'Agreed' })).toMatchObject({ done: true })
}, 30_000)
