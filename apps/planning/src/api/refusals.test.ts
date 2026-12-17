import { afterAll, describe, expect, test } from 'bun:test'
import { planInputsSchema } from '../plan/schema.ts'
import { trainAInputs as flagshipInputs } from '../solve/fixtures/train-a-case.ts'
import { createSolverDouble, testCertifiedSize } from './fixtures/doubles.ts'
import { clip, jobsPerSolve } from '../plan/summary.ts'
import { createHarness } from './fixtures/harness.ts'

const harness = await createHarness()
afterAll(() => harness.close())
// The Train A Definition's own inputs: its plans are what these refusals are made on.
const trainA = flagshipInputs()
const protectedRule = trainA.rules.find(rule => rule.kind === 'protected')!
const supported = trainA.equipment.find(item => item.supportedBy.length > 0)!
const workJob = trainA.jobs.find(job => job.kind === 'work' && job.isolation === 'inside')!
const minimumTest = trainA.jobs.find(job => job.kind === 'test' && job.minimum !== undefined)!
const error = (answer: { status: number; body: any }) => [answer.status, answer.body.error?.code]

describe('refusals name their cause and stay within 4 KB', () => {

  test('drafts are the Module\'s list: stored with the work that drafted them, cleared by a baseline, then removed only with authority', async () => {
    const plan = await harness.create('blank', { edits: [
      { edit: 'plan', title: 'Drafts', timeZone: 'Europe/Oslo', window: { start: '2026-11-16T06:00:00Z', end: '2026-11-16T18:00:00Z' } },
      { edit: 'calendar', key: 'day', label: 'Day', periods: [{ start: '2026-11-16T06:00:00Z', end: '2026-11-16T18:00:00Z' }] },
      { edit: 'resource', key: 'ops', label: 'Operator', kind: 'crew', count: 1, calendar: 'day' },
      { edit: 'equipment', key: 'X', label: 'Pump X', supportedBy: [], group: 'G', groupLabel: 'Group G' },
    ] })
    const work = await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 1, input: { edits: [
      { edit: 'job', key: 'SEAL', title: 'Replace the seal', kind: 'work', isolation: 'inside', equipment: ['X'], duration: { value: 2, unit: 'h', calendar: 'working' }, needs: [{ anyOf: ['ops'], amount: 1 }] },
      { edit: 'job', key: 'X-TAG', needs: [{ anyOf: ['ops'], amount: 1 }] },
    ] } })
    expect(work.status).toBe(200)
    // The tag-out got its crew in the same list, so it is the planner's; the test is still a draft.
    expect((await harness.store.read(harness.workspaceId, plan.id)).drafts).toEqual(['X-RTS'])
    await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 2, input: { edits: [{ edit: 'job', key: 'X-RTS', needs: [{ anyOf: ['ops'], amount: 1 }] }] } })
    expect((await harness.store.read(harness.workspaceId, plan.id)).drafts).toBeUndefined()
    const removeTag = { edits: [{ edit: 'remove', what: 'job', key: 'X-TAG' }] }
    expect(error(await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 3, input: removeTag }))).toEqual([409, 'needs_authority'])
  })

  test('an Assistant deletes only at the revision it read; a person\'s delete card needs none (adversary item 24)', async () => {
    const plan = await harness.create('blank')
    const blind = await harness.call('planning.plan.delete', { resource: plan.id, actor: 'ai' })
    expect([...error(blind), blind.body.error.message]).toEqual([409, 'read_plan_first', 'Read the plan first: an Assistant deletes a plan only at the revision it has read; pass it as the expected revision.'])
    expect((await harness.call('planning.plan.delete', { resource: plan.id, actor: 'ai', expectedRevision: 1 })).body).toEqual({ result: { deleted: true } })
    const other = await harness.create('blank')
    expect((await harness.call('planning.plan.delete', { resource: other.id })).body).toEqual({ result: { deleted: true } })
  })

  test('a malformed edit names the failing field with its schema and the kind\'s fields', async () => {
    const plan = await harness.create('blank')
    const refused = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'job', key: 'J1', duration: { value: 2, unit: 'weeks' } }] }, expectedRevision: 1 })
    expect(error(refused)).toEqual([400, 'invalid_request'])
    expect(refused.body.error.details.expected).toMatchObject({ edit: 0, field: 'duration' })
    expect(refused.body.error.details.expected.fields).toContain('needs')
    expect(JSON.stringify(refused.body.error.details.expected).length).toBeLessThanOrEqual(1_536)
  })

  test('an unknown plan or Definition revision is 404', async () => {
    expect(error(await harness.call('planning.plan.read', { resource: crypto.randomUUID() }))).toEqual([404, 'plan_not_found'])
    const answer = await harness.request(`/internal/workspaces/${harness.workspaceId}/capabilities/planning.plan.create/invoke`, { method: 'POST', body: JSON.stringify({
      workspaceId: harness.workspaceId, capabilityId: 'planning.plan.create', input: {},
      definition: { workspaceId: harness.workspaceId, moduleId: 'planning', type: 'planning.plan-definition', id: 'blank', revisionId: '0000000000000000' },
      access: { workspaceId: harness.workspaceId, requestId: crypto.randomUUID(), actor: { kind: 'human' } },
    }) })
    expect(error(answer)).toEqual([404, 'definition_not_found'])
  })
})
