import { afterAll, describe, expect, test } from 'bun:test'
import { planInputsSchema } from '@leitbild/schedule/plan/schema.ts'
import { trainACase, withTrainACase } from './fixtures/train-a-definition.ts'
import { createSolverDouble, testCertifiedSize } from './fixtures/doubles.ts'
import { clip, jobsPerSolve } from '@leitbild/schedule/plan/summary.ts'
import { createHarness } from './fixtures/harness.ts'

const harness = await createHarness({ definitions: withTrainACase })
afterAll(() => harness.close())
// The Train A Definition's own inputs: its plans are what these refusals are made on.
const trainA = planInputsSchema.parse(trainACase.inputs)
const protectedRule = trainA.rules.find(rule => rule.kind === 'protected')!
const supported = trainA.equipment.find(item => item.supportedBy.length > 0)!
const workJob = trainA.jobs.find(job => job.kind === 'work' && job.isolation === 'inside')!
const minimumTest = trainA.jobs.find(job => job.kind === 'test' && job.minimum !== undefined)!
const error = (answer: { status: number; body: any }) => [answer.status, answer.body.error?.code]

describe('refusals name their cause and stay within 4 KB', () => {
  test('a write without a revision gets the current one; a stale one gets what changed since', async () => {
    const plan = await harness.create(trainACase.id)
    const edit = { edits: [{ edit: 'plan', title: 'Train A, week 47' }] }
    const missing = await harness.call('planning.plan.edit', { resource: plan.id, input: edit })
    expect([...error(missing), missing.body.error.details.currentRevision]).toEqual([400, 'plan_revision_required', 1])
    expect((await harness.call('planning.plan.edit', { resource: plan.id, input: edit, expectedRevision: 1 })).status).toBe(200)
    const stale = await harness.call('planning.plan.edit', { resource: plan.id, input: edit, expectedRevision: 1 })
    expect([...error(stale), stale.body.error.details.currentRevision, stale.body.error.details.since.length]).toEqual([409, 'plan_revision_conflict', 2, 1])
    for (const operation of ['planning.plan.generate', 'planning.plan.baseline'] as const) {
      expect(error(await harness.call(operation, { resource: plan.id, input: operation === 'planning.plan.baseline' ? { option: 'O1', name: 'B' } : {} }))).toEqual([400, 'plan_revision_required'])
    }
    expect(error(await harness.call('planning.sources.refresh', { input: { plan: plan.id } }))).toEqual([400, 'plan_revision_required'])
  })

  test('an unknown key, protected equipment, and each weakening without authority', async () => {
    const plan = await harness.create(trainACase.id)
    const edit = (edits: unknown[], extra: Record<string, unknown> = {}) => harness.call('planning.plan.edit', { resource: plan.id, input: { edits, ...extra }, expectedRevision: 1 })
    expect(error(await edit([{ edit: 'job', key: workJob.key, needs: [{ anyOf: ['nobody'] }] }]))).toEqual([400, 'unknown_reference'])
    const protectedItem = protectedRule.kind === 'protected' ? protectedRule.equipment[0]! : ''
    const touched = await edit([{ edit: 'job', key: workJob.key, equipment: [protectedItem] }])
    expect(error(touched)).toEqual([409, 'protected_equipment'])
    for (const weakening of [
      [{ edit: 'equipment', key: supported.key, supportedBy: [] }],
      [{ edit: 'remove', what: 'rule', key: protectedRule.key }],
      [{ edit: 'job', key: minimumTest.key, minimum: null }],
    ]) {
      const refused = await edit(weakening)
      expect(error(refused)).toEqual([409, 'needs_authority'])
      expect(refused.body.error.message).toEndWith('Name the person who agreed and their reason, as authority. Ask them; never fill this in yourself.')
      expect(refused.bytes).toBeLessThanOrEqual(4_096)
    }
    expect(error(await edit([{ edit: 'job', key: minimumTest.key, duration: { value: minimumTest.minimum!.value / 2, unit: minimumTest.minimum!.unit } }]))).toEqual([409, 'below_minimum'])
    // A due rule is added without authority; moving it later or removing it is refused without one.
    const window = trainA.settings.window!
    const at = (fraction: number) => new Date(Date.parse(window.start) + (Date.parse(window.end) - Date.parse(window.start)) * fraction).toISOString()
    const due = await edit([{ edit: 'rule', key: 'D1', kind: 'due', job: minimumTest.key, finishBy: at(0.5), words: 'Surveillance due', source: { by: 'reference', note: 'Technical specification surveillance' } }])
    expect([due.status, due.body.result.plan.revision]).toEqual([200, 2])
    const later = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'rule', key: 'D1', finishBy: at(0.75) }] }, expectedRevision: 2 })
    expect([...error(later), later.body.error.details.about]).toEqual([409, 'needs_authority', ['D1']])
    expect(error(await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'remove', what: 'rule', key: 'D1' }] }, expectedRevision: 2 }))).toEqual([409, 'needs_authority'])
    const agreed = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'equipment', key: supported.key, supportedBy: [] }], authority: { name: 'Shift supervisor', reason: 'Support restored by a temporary line' }, reason: 'Temporary cooling' }, expectedRevision: 2 })
    expect(agreed.status).toBe(200)
    const history = (await harness.call('planning.plan.read', { resource: plan.id, input: { section: 'history' } })).body.result.sections[0].data.items[0]
    expect(history).toMatchObject({ revision: 3, authority: { name: 'Shift supervisor', reason: 'Support restored by a temporary line' }, reason: 'Temporary cooling' })
  })

  test('refusals carry the rule in words and the authority needed; preview violations are words with no keys (walk fix 11)', async () => {
    const plan = await harness.create(trainACase.id)
    const edit = (edits: unknown[], extra: Record<string, unknown> = {}) => harness.call('planning.plan.edit', { resource: plan.id, input: { edits, ...extra }, expectedRevision: 1 })
    const loosened = await edit([{ edit: 'remove', what: 'rule', key: protectedRule.key }])
    expect(loosened.body.error.details).toMatchObject({ rule: protectedRule.words, authority: { needed: true, ask: 'Name the person who agreed and their reason, as authority. Ask them; never fill this in yourself.' } })
    const protectedItem = protectedRule.kind === 'protected' ? protectedRule.equipment[0]! : ''
    const touched = await edit([{ edit: 'job', key: workJob.key, equipment: [protectedItem] }])
    expect(touched.body.error.details.rule).toBe(protectedRule.words)
    expect(touched.body.error.details.authority).toBeUndefined()
    expect(touched.body.error.message).toContain(`'${trainA.equipment.find(item => item.key === protectedItem)!.label}' (${protectedItem})`)
    const minimum = await edit([{ edit: 'job', key: minimumTest.key, duration: { value: minimumTest.minimum!.value / 2, unit: minimumTest.minimum!.unit } }])
    expect(minimum.body.error.details).toMatchObject({ rule: expect.stringContaining(minimumTest.minimum!.words), authority: { needed: true } })
    // Who could lift it, in words with no plan key (walk 2, T20-04).
    expect(touched.body.error.details.lift).toBe('Only removing this protection rule lifts it, and removing the rule needs a named person\'s agreement.')
    // An edit invalid in itself is refused in a preview exactly as on save: the same 409, never preview violations (walk 2, R2-4).
    const preview = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'job', key: workJob.key, equipment: [protectedItem] }], preview: true } })
    expect([preview.status, preview.body.error.code, preview.body.error.details.rule]).toEqual([409, 'protected_equipment', protectedRule.words])
  })

  test('an Assistant never supplies authority: a loosening edit from an agent is a person\'s to make (adversary item 19)', async () => {
    const plan = await harness.create(trainACase.id)
    // The adversary's probe: the Assistant removes the protected-train rule with an authority it typed itself.
    const typed = await harness.call('planning.plan.edit', { resource: plan.id, actor: 'ai', expectedRevision: 1, input: { edits: [{ edit: 'remove', what: 'rule', key: protectedRule.key }], authority: { name: 'Shift supervisor', reason: 'Agreed on the phone' } } })
    expect([...error(typed), typed.body.error.message]).toEqual([409, 'needs_person', 'Only a person gives authority, in the plan screen: send the edit without it, or ask them to make the change.'])
    expect(error(await harness.call('planning.plan.edit', { resource: plan.id, actor: 'ai', expectedRevision: 1, input: { edits: [{ edit: 'remove', what: 'rule', key: protectedRule.key }] } }))).toEqual([409, 'needs_person'])
    expect((await harness.store.read(harness.workspaceId, plan.id)).inputs.rules.some(rule => rule.key === protectedRule.key)).toBe(true)
    // The same edit by a person with a named authority is saved; an Assistant's edit that loosens nothing is too.
    expect((await harness.call('planning.plan.edit', { resource: plan.id, actor: 'ai', expectedRevision: 1, input: { edits: [{ edit: 'plan', title: 'Train A, week 47' }] } })).status).toBe(200)
    expect((await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 2, input: { edits: [{ edit: 'remove', what: 'rule', key: protectedRule.key }], authority: { name: 'Shift supervisor', reason: 'Train B work moved' } } })).status).toBe(200)
  })

  test('adversary recheck 1: relabelling a real test as a draft, removing it and adding it back short is refused (the probe chain)', async () => {
    const plan = await harness.create(trainACase.id)
    const test = trainA.jobs.find(job => job.key === 'RHRA-RTS')!
    const links = trainA.links.filter(link => link.to === test.key || link.from === test.key)
    const chain = [
      { edit: 'job', key: test.key, duration: { source: { by: 'assumption', note: 'Drafted with the work on RHR A; set its real duration' } } },
      { edit: 'remove', what: 'job', key: test.key },
      { edit: 'job', key: test.key, title: test.title, kind: 'test', equipment: test.equipment, isolation: 'none', continuous: true,
        duration: { value: 0.25, unit: 'h', calendar: 'working', source: { by: 'planner', note: 'quick run' } }, needs: test.needs.map(need => ({ anyOf: need.anyOf, amount: need.amount })) },
      ...links.map(link => ({ edit: 'link', from: link.from, to: link.to, type: link.type, lag: link.lag })),
    ]
    const agent = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: chain }, expectedRevision: 1, actor: 'ai' })
    expect([...error(agent), agent.body.error.message]).toEqual([409, 'needs_person', 'A person must make this change in the plan screen: ask them.'])
    // A person is asked for an agreement; the stored test keeps its duration and minimum.
    expect(error(await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: chain }, expectedRevision: 1 }))).toEqual([409, 'needs_authority'])
    const stored = (await harness.store.read(harness.workspaceId, plan.id)).inputs.jobs.find(job => job.key === test.key)!
    expect([stored.duration.value, stored.minimum]).toEqual([test.duration.value, test.minimum])
  })

  test('adversary recheck 2: an Assistant never gives authority, even on an edit that loosens nothing; nothing is logged', async () => {
    const plan = await harness.create(trainACase.id)
    const titled = await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 1, actor: 'ai', input: { edits: [{ edit: 'plan', title: 'Train A, week 47' }], authority: { name: 'Shift supervisor', reason: 'Agreed' } } })
    expect([...error(titled), titled.body.error.message]).toEqual([409, 'needs_person', 'Only a person gives authority, in the plan screen: send the edit without it, or ask them to make the change.'])
    const previewed = await harness.call('planning.plan.edit', { resource: plan.id, actor: 'ai', input: { edits: [{ edit: 'plan', title: 'Train A, week 47' }], authority: { name: 'Shift supervisor', reason: 'Agreed' }, preview: true } })
    expect(error(previewed)).toEqual([409, 'needs_person'])
    const stored = await harness.store.read(harness.workspaceId, plan.id)
    expect([stored.revision, stored.changes.some(change => change.authority !== undefined)]).toEqual([1, false])
    // The same edit without authority is the Assistant's to make.
    expect((await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 1, actor: 'ai', input: { edits: [{ edit: 'plan', title: 'Train A, week 47' }] } })).status).toBe(200)
  })

  test('adversary recheck 5: a preview tells an Assistant that a person must make a loosening change', async () => {
    const plan = await harness.create(trainACase.id)
    const preview = await harness.call('planning.plan.edit', { resource: plan.id, actor: 'ai', input: { edits: [{ edit: 'remove', what: 'rule', key: protectedRule.key }], preview: true } })
    expect(preview.body.result.preview.consequence).toContain('A person must make this change in the plan screen: ask them.')
    expect(preview.body.result.preview.consequence).not.toContain('agreement')
    const person = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'remove', what: 'rule', key: protectedRule.key }], preview: true } })
    expect(person.body.result.preview.consequence).toContain("Saving it needs a named person's agreement")
  })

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

  test('a second item with the protected pump\'s World locator cannot take a tag-out', async () => {
    const plan = await harness.create(trainACase.id)
    const protectedItem = protectedRule.kind === 'protected' ? protectedRule.equipment[0]! : ''
    const locator = trainA.equipment.find(item => item.key === protectedItem)!.locator!
    const refused = await harness.call('planning.plan.edit', { resource: plan.id, expectedRevision: 1, input: { edits: [
      { edit: 'equipment', key: 'SWB2', label: 'Spare name for the same pump', locator },
      { edit: 'job', key: 'TAG-TWIN', title: 'Tag out the twin', kind: 'tag-out', equipment: ['SWB2'], duration: { value: 1, unit: 'h', calendar: 'working' } },
    ] } })
    expect([...error(refused), refused.body.error.details.about]).toEqual([400, 'invalid_request', [protectedItem, 'SWB2']])
  })

  test('a malformed edit names the failing field with its schema and the kind\'s fields', async () => {
    const plan = await harness.create('blank')
    const refused = await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'job', key: 'J1', duration: { value: 2, unit: 'weeks' } }] }, expectedRevision: 1 })
    expect(error(refused)).toEqual([400, 'invalid_request'])
    expect(refused.body.error.details.expected).toMatchObject({ edit: 0, field: 'duration' })
    expect(refused.body.error.details.expected.fields).toContain('needs')
    expect(JSON.stringify(refused.body.error.details.expected).length).toBeLessThanOrEqual(1_536)
  })

  test('a retry key is refused, and Generate refuses a plan above the certified size', async () => {
    const plan = await harness.create('blank')
    expect(error(await harness.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'plan', title: 'x' }] }, expectedRevision: 1, idempotencyKey: 'k1' }))).toEqual([400, 'idempotency_not_supported'])
    const small = await createHarness({ definitions: withTrainACase, solver: { ...createSolverDouble(), certifiedSize: { ...testCertifiedSize, maxJobs: 1, limitJobs: 1 } } })
    try {
      const big = await small.create(trainACase.id)
      const refused = await small.call('planning.plan.generate', { resource: big.id, input: {}, expectedRevision: 1 })
      expect(error(refused)).toEqual([413, 'above_certified_size'])
      expect(refused.body.error.message).toBe(`This plan has ${jobsPerSolve(trainA)} jobs to schedule at once. Planning handles up to 1, and is certified for up to 1. Split the work into separate plans.`)
      expect(refused.body.error.message).not.toContain(testCertifiedSize.evidence)   // the evidence is detail, never in the refusal
    } finally { await small.close() }
  })

  test('one Generate at a time across Planning: solver_busy is a retryable refusal in planner words (lane S, 69d554e05)', async () => {
    const { planningError } = await import('@leitbild/schedule/errors.ts')
    const busy = await createHarness({ definitions: withTrainACase, solver: { ...createSolverDouble(), generate: async () => { throw planningError(409, 'solver_busy', 'Planning is generating another plan; try again in about 20 seconds.') } } })
    try {
      const plan = await busy.create(trainACase.id)
      const refused = await busy.call('planning.plan.generate', { resource: plan.id, input: {}, expectedRevision: 1 })
      expect([...error(refused), refused.body.error.message, refused.body.error.retryable]).toEqual([409, 'solver_busy', 'Planning is generating another plan; try again in about 20 seconds.', true])
      // Nothing was saved, and the plan's own Generate lock is free again.
      expect((await busy.store.read(busy.workspaceId, plan.id)).options).toBeNull()
      expect(error(await busy.call('planning.plan.generate', { resource: plan.id, input: {}, expectedRevision: 1 }))).toEqual([409, 'solver_busy'])
    } finally { await busy.close() }
  })

  test('baseline refuses an option that is not validated feasible or no longer matches the plan', async () => {
    const plan = await harness.create('supply-run')
    const generated = await harness.call('planning.plan.generate', { resource: plan.id, input: {}, expectedRevision: 1 })
    expect(generated.body.result.options.every((option: { status: { word: string } }) => option.status.word === 'invalid input')).toBe(true)
    const invalid = generated.body.result.options[0].key
    expect(error(await harness.call('planning.plan.baseline', { resource: plan.id, input: { option: invalid, name: 'Issue' }, expectedRevision: 1 }))).toEqual([409, 'option_not_feasible'])
    expect(error(await harness.call('planning.plan.baseline', { resource: plan.id, input: { option: 'O9', name: 'Issue' }, expectedRevision: 1 }))).toEqual([400, 'unknown_reference'])
    const other = await harness.create(trainACase.id)
    const options = await harness.call('planning.plan.generate', { resource: other.id, input: {}, expectedRevision: 1 })
    await harness.call('planning.plan.edit', { resource: other.id, input: { edits: [{ edit: 'plan', title: 'Changed' }] }, expectedRevision: 1 })
    expect(error(await harness.call('planning.plan.baseline', { resource: other.id, input: { option: options.body.result.recommended, name: 'Issue' }, expectedRevision: 2 }))).toEqual([409, 'option_stale'])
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

describe('a what-if\'s extra rule (design §6.6)', () => {
  test('an extra rule that reuses a plan rule\'s key is refused as invalid input, naming it; nothing reaches the solver or the store', async () => {
    const plan = await harness.create(trainACase.id)
    const spanRule = trainA.rules.find(rule => rule.kind === 'span-limit')!
    const words = 'Train A cooling chain back within 48 h'
    const also = (key: string) => ({ kind: 'span-limit', key, group: spanRule.kind === 'span-limit' ? spanRule.group : '', limit: { value: 48, unit: 'h' }, singleEntry: true, words, source: { by: 'planner' } })
    const generate = (key: string) => harness.call('planning.plan.generate', { resource: plan.id, input: { variants: [{ label: 'At most 48 h out', also: [also(key)] }] }, expectedRevision: 1 })
    const refused = await generate(spanRule.key)
    expect([...error(refused), refused.body.error.details.about, refused.body.error.details.issues[0].path]).toEqual([400, 'invalid_request', [spanRule.key], ['variants', '0', 'also', '0', 'key']])
    expect(refused.body.error.message).toBe(`The extra rule's key ${spanRule.key} is the key of the plan's rule "${clip(spanRule.words, 120)}"; give the extra rule a key no plan rule has`)
    expect((await harness.store.read(harness.workspaceId, plan.id)).options).toBeNull()
    // A due what-if under a plan rule's key is refused the same way; a key no plan rule has goes on to Generate.
    const due = { kind: 'due', key: trainA.rules[0]!.key, job: minimumTest.key, finishBy: trainA.settings.window!.end, words: 'Back by the window end', source: { by: 'planner' } }
    expect(error(await harness.call('planning.plan.generate', { resource: plan.id, input: { variants: [{ also: [due] }] }, expectedRevision: 1 }))).toEqual([400, 'invalid_request'])
    expect((await generate('W48')).status).toBe(200)
  })
})
