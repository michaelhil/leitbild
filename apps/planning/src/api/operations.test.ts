import { afterAll, describe, expect, test } from 'bun:test'
import type { PlanningSubject } from '@leitbild/contracts'
import { planInputsSchema, planSchema } from '../plan/schema.ts'
import { rungsOf } from '../plan/buys.ts'
import { buysPointer } from '../plan/summary.ts'
import { buysHonesty } from '../../tests/harness/buys-honesty.ts'
import { recommendedFactsSchema, sectionDataSchemas, versusFactsSchema } from './contract.ts'
import { versus } from '../plan/versus.ts'
import { whyRecommended } from '../plan/why.ts'
import { formulation, ladderFor, planWith, rebuild, refusedWith, swap, trainAInputs, variantOf } from './fixtures/choose.ts'
import { trainAInputs as flagshipInputs } from '../solve/fixtures/train-a-case.ts'
import { worldSubjects } from '../plan/readiness.ts'
import { createSolverDouble, doubleVariantKey, subjectsFor } from './fixtures/doubles.ts'
import { createHarness } from './fixtures/harness.ts'

const supplyRun = planInputsSchema.parse(await Bun.file(new URL('../plan/fixtures/supply-run.case2.json', import.meta.url)).json())
const trainA = flagshipInputs()

// World values the double answers: one per fact id the Supply run names. They are World inputs, not schedules.
const factIds = [...new Set([
  ...supplyRun.jobs.flatMap(job => [...(job.duration.origin.by === 'world' ? job.duration.origin.refs : []), ...job.durationWith.flatMap(entry => 'refs' in entry ? entry.refs : [])]),
  ...supplyRun.resources.flatMap(resource => resource.attributes.flatMap(attribute => attribute.origin.by === 'world' ? attribute.origin.refs : [])),
].map(ref => ref.fact))]
let world: PlanningSubject[] = []
const valuesFor = (scale: number) => Object.fromEntries(factIds.map((id, index) => [id, id.includes('payload')
  ? { value: (index + 3) * 100 * scale, unit: 'kg', basis: 'configured' as const }
  : { value: (index + 1) * 30 * scale, unit: 's', basis: 'owner-estimate' as const }]))
// One large item: more facts than one 4 KB page holds, so it continues on the next page under its locator.
const padded = (subjects: PlanningSubject[]) => subjects.map((subject, index) => index !== 0 ? subject : {
  ...subject, facts: [...subject.facts, ...Array.from({ length: 40 }, (_, at) => ({ id: `${subject.locator}/extra/${at}`, label: `Extra value ${at}`, quantity: 'count', unit: '1', value: at, basis: 'observed' as const, at: '2026-09-03T08:00:00Z' }))],
})

const harness = await createHarness({ subjects: () => world })
afterAll(() => harness.close())
const expectSmall = (answer: { bytes: number }) => expect(answer.bytes).toBeLessThanOrEqual(4_096)

describe('every write path keeps the store\'s rule: inputs change only with the revision (child-boundary risk)', () => {
  test('create, edit, preview, refresh (new values, then only a newer read time), generate, baseline and delete all pass', async () => {
    const { inputsDigest } = await import('../plan/store.ts')
    const local = await createHarness({ subjects: () => world })
    try {
      const ok = (answer: { status: number; body: any }) => { expect([answer.status < 300, answer.body?.error?.code]).toEqual([true, undefined]); return answer }
      const stored = () => local.store.read(local.workspaceId, created.id)
      world = subjectsFor(supplyRun, valuesFor(1), '2026-09-03T08:00:00Z')
      const created = await local.create('supply-run')
      ok(await local.call('planning.plan.edit', { resource: created.id, input: { edits: [{ edit: 'plan', run: 'run-supply' }] }, expectedRevision: 1 }))
      ok(await local.call('planning.plan.edit', { resource: created.id, input: { edits: [{ edit: 'plan', title: 'Preview only' }], preview: true } }))
      ok(await local.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 2 }))
      // The same values read again later: the revision and what the solver reads both stay.
      const before = await stored()
      world = subjectsFor(supplyRun, valuesFor(1), '2026-09-03T08:05:00Z')
      ok(await local.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 3 }))
      const after = await stored()
      expect([after.revision, inputsDigest(after.inputs)]).toEqual([before.revision, inputsDigest(before.inputs)])
      const generated = ok(await local.call('planning.plan.generate', { resource: created.id, input: {}, expectedRevision: 3 }))
      ok(await local.call('planning.plan.baseline', { resource: created.id, input: { option: generated.body.result.recommended, name: 'B' }, expectedRevision: 3 }))
      expect(inputsDigest((await stored()).inputs)).toBe(inputsDigest(after.inputs))
      ok(await local.call('planning.plan.delete', { resource: created.id, expectedRevision: 3 }))
    } finally { await local.close() }
  })
})

describe('the Supply run cycle through the operations', () => {
  test('create, link, refresh, generate, explain, baseline and read: results within 4 KB, World only read by refresh', async () => {
    world = padded(subjectsFor(supplyRun, valuesFor(1), '2026-09-03T08:00:00Z'))
    const created = await harness.create('supply-run')
    expect(created.answer.body.createdResources).toEqual([{ workspaceId: harness.workspaceId, moduleId: 'planning', type: 'planning.plan', id: created.id }])
    expect(created.answer.body.result.attention[0].kind).toBe('world')
    expect(created.answer.body.result.problems.every((problem: { code: string }) => problem.code === 'world-unread')).toBe(true)
    expectSmall(created.answer)

    // A plan-scoped edit never reads World (adversary item 20): the link is saved with the values unread.
    const linked = await harness.call('planning.plan.edit', { resource: created.id, input: { edits: [{ edit: 'plan', run: 'run-supply' }] }, expectedRevision: 1 })
    expect(linked.body.result.plan.revision).toBe(2)
    expect(harness.journal).toEqual([])
    expect(linked.body.result.problems.every((problem: { code: string }) => problem.code === 'world-unread')).toBe(true)

    // The Workspace-scoped refresh reads them.
    const refreshed = await harness.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 2 })
    expectSmall(refreshed)
    expect(refreshed.body.result.plan.revision).toBe(3)
    expect(refreshed.body.result.problems).toEqual([])
    // One read for all subjects, followed over its pages with the same question.
    const subjects = worldSubjects(supplyRun)
    expect(harness.journal.length).toBeGreaterThan(1)
    expect(harness.journal.every(entry => entry.capabilityId === 'world.simulation-run.planning-facts' && JSON.stringify((entry.input as { subjects: string[] }).subjects) === JSON.stringify(subjects))).toBe(true)
    const stored = await harness.store.read(harness.workspaceId, created.id)
    expect(stored.inputs.world.facts.length).toBe(world.reduce((sum, subject) => sum + subject.facts.length, 0))
    expect(stored.inputs.jobs.every(job => job.duration.origin.by !== 'world' || job.duration.value === null)).toBe(true)

    // Unchanged World values refresh the read time without raising the revision.
    const again = await harness.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 3 })
    expect([again.body.result.plan.revision, again.body.result.changed.length, again.body.result.changed[0].endsWith('none changed')]).toEqual([3, 1, true])

    const generated = await harness.call('planning.plan.generate', { resource: created.id, input: {}, expectedRevision: 3 })
    expectSmall(generated)
    expect(generated.body.result.plan.revision).toBe(3)
    const recommended = generated.body.result.recommended
    expect(generated.body.result.options.find((option: { key: string }) => option.key === recommended).status.word).toBe('validated feasible')

    const explained = await harness.call('planning.plan.explain', { resource: created.id, input: { ask: 'finish' } })
    expectSmall(explained)
    expect(explained.body.result.items.length).toBeGreaterThan(0)

    const baselined = await harness.call('planning.plan.baseline', { resource: created.id, input: { option: recommended, name: 'Dispatch at 08:00' }, expectedRevision: 3 })
    expectSmall(baselined)
    expect(baselined.body.result.plan.revision).toBe(3)

    for (const section of [undefined, 'jobs', 'rules', 'crews', 'sources', 'options', 'schedule', 'history']) {
      const read = await harness.call('planning.plan.read', { resource: created.id, input: section === undefined ? {} : { section } })
      expect(read.status).toBe(200)
      expectSmall(read)
    }
    const summary = (await harness.call('planning.plan.read', { resource: created.id })).body.result
    expect(summary.sections.map((section: { id: string }) => section.id)).toEqual(['summary'])
    expect(summary.sections[0].data.plan).toMatchObject({ id: created.id, revision: 3 })
    const history = (await harness.call('planning.plan.read', { resource: created.id, input: { section: 'history' } })).body.result.sections[0].data.items
    expect(history[0].summary).toBe("Baseline 'Dispatch at 08:00' from " + generated.body.result.options.find((option: { key: string }) => option.key === recommended).label)

    // A changed World value raises the revision and makes the options out of date.
    world = padded(subjectsFor(supplyRun, valuesFor(2), '2026-09-03T08:01:00Z'))
    const changed = await harness.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 3 })
    expect([changed.body.result.plan.revision, changed.body.result.attention.some((item: { kind: string; about: string[] }) => item.kind === 'stale' && item.about.includes(recommended)), changed.body.result.changed.length > 1]).toEqual([4, true, true])
    expectSmall(changed)
  })

  test('a refresh with an unknown locator is refused as World named it, and nothing is saved', async () => {
    world = []
    const created = await harness.create('supply-run')
    await harness.call('planning.plan.edit', { resource: created.id, input: { edits: [{ edit: 'plan', run: 'run-other' }] }, expectedRevision: 1 })
    const refused = await harness.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 2 })
    expect([refused.status, refused.body.error.code, refused.body.error.details.subjects.length]).toEqual([404, 'unknown_subject', worldSubjects(supplyRun).length])
    expect((await harness.store.read(harness.workspaceId, created.id)).revision).toBe(2)
  })
})

describe('ai fixes: the plan target in results, refresh batches', () => {
  test('every write result names the plan as the next call targets it', async () => {
    const created = await harness.create('blank')
    const target = { kind: 'resource', ref: { workspaceId: harness.workspaceId, moduleId: 'planning', type: 'planning.plan', id: created.id } }
    expect(created.answer.body.result.target).toEqual(target)
    const edited = await harness.call('planning.plan.edit', { resource: created.id, input: { edits: [{ edit: 'plan', title: 'Week 48' }] }, expectedRevision: 1 })
    expect(edited.body.result.target).toEqual(target)
    expect((await harness.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 2 })).body.result.target).toEqual(target)
  })

  test('a refresh reads at most 32 subjects per request, per Pack, and refuses more than 32 Einsatz items in words', async () => {
    const many = (pack: string, count: number) => Array.from({ length: count }, (_, index) => ({ edit: 'equipment', key: `E${pack}${index}`, label: `${pack} item ${index}`, locator: `${pack}/item/${index}` }))
    const subjects = (pack: string, count: number): PlanningSubject[] => Array.from({ length: count }, (_, index) => ({ locator: `${pack}/item/${index}`, label: `${pack} item ${index}`, kind: 'item', facts: [{ id: `${pack}/${index}/state`, label: 'State', quantity: 'state', value: 'on', basis: 'observed', at: '2026-11-12T09:00:00Z' }] }))
    world = [...subjects('process-plant', 40), ...subjects('einsatz', 33)]
    const local = await createHarness({ subjects: () => world })
    try {
      const plant = await local.create('blank', { edits: [...many('process-plant', 40), { edit: 'plan', run: 'run-many' }] })
      const read = await local.call('planning.sources.refresh', { input: { plan: plant.id }, expectedRevision: 1 })
      expect(read.status).toBe(200)
      // Each request names at most 32 subjects; a batch's later pages repeat its question with a cursor.
      const asked = local.journal.map(entry => (entry.input as { subjects: string[] }).subjects)
      expect(asked.every(batch => batch.length <= 32)).toBe(true)
      expect([...new Set(asked.map(batch => JSON.stringify(batch)))].map(batch => JSON.parse(batch).length)).toEqual([32, 8])
      expect((await local.store.read(local.workspaceId, plant.id)).inputs.world.facts.length).toBe(40)
      // One deadline covers every batch: each answer alone is in time, together they are not, and nothing is saved.
      const slow = await createHarness({ subjects: () => world, worldAnswerAfterMs: 60, refreshDeadlineMs: 100 })
      try {
        const late = await slow.create('blank', { edits: [...many('process-plant', 40), { edit: 'plan', run: 'run-many' }] })
        const refusedLate = await slow.call('planning.sources.refresh', { input: { plan: late.id }, expectedRevision: 1 })
        expect([refusedLate.status, refusedLate.body.error.code, slow.journal.length > 1]).toEqual([503, 'world_unavailable', true])
        expect((await slow.store.read(slow.workspaceId, late.id)).inputs.world.facts).toEqual([])
      } finally { await slow.close() }
      const einsatz = await local.create('blank', { edits: [...many('einsatz', 33), { edit: 'plan', run: 'run-many' }] })
      const refused = await local.call('planning.sources.refresh', { input: { plan: einsatz.id }, expectedRevision: 1 })
      expect([refused.status, refused.body.error.code, refused.body.error.message]).toEqual([400, 'world_read_limit', 'This plan names 33 Einsatz items; their arrival times are read together, at most 32 at once. Remove the items the plan does not need.'])
    } finally { await local.close() }
  })
})

describe('ops fixes: option identity, one Generate at a time, baseline bound, refresh deadline, stopping', () => {

  test('a refresh has one deadline for all its pages; past it nothing is saved and it says so', async () => {
    const slow = await createHarness({ subjects: () => world, worldAnswerAfterMs: 400, refreshDeadlineMs: 100 })
    try {
      world = padded(subjectsFor(supplyRun, valuesFor(1), '2026-09-03T08:00:00Z'))
      const created = await slow.create('supply-run')
      await slow.call('planning.plan.edit', { resource: created.id, input: { edits: [{ edit: 'plan', run: 'run-slow' }] }, expectedRevision: 1 })
      const refused = await slow.call('planning.sources.refresh', { input: { plan: created.id }, expectedRevision: 2 })
      expect([refused.status, refused.body.error.code, refused.body.error.retryable, refused.body.error.message]).toEqual([503, 'world_unavailable', true, 'World did not answer within 0.1 s; nothing was saved. Try again.'])
      const stored = await slow.store.read(slow.workspaceId, created.id)
      expect([stored.revision, stored.inputs.world]).toEqual([2, { refreshedAt: null, facts: [] }])
    } finally { await slow.close() }
  })
})

describe('the time step chosen at create (walk fix 18)', () => {
  test('create stores the requested grid; without one a Definition keeps its own', async () => {
    const chosen = await harness.create('blank', { grid: '30s' })
    expect((await harness.store.read(harness.workspaceId, chosen.id)).inputs.settings.grid).toBe('30s')
    const blank = await harness.create('blank')
    expect((await harness.store.read(harness.workspaceId, blank.id)).inputs.settings.grid).toBe('30min')
    const supply = await harness.create('supply-run')
    expect((await harness.store.read(harness.workspaceId, supply.id)).inputs.settings.grid).toBe(supplyRun.settings.grid)
  })
})

describe('a plan-scoped edit never reads World; preview names what the re-timing breaks (adversary items 20, 22)', () => {
  test('adding World items and linking a Run make no World call; refresh then reads them', async () => {
    world = [{ locator: 'einsatz/unit/unit%3Atruck-9', label: 'Truck 9', kind: 'unit', facts: [{ id: 'unit:truck-9/property/payloadKg', label: 'Payload', quantity: 'payloadKg', unit: 'kg', value: 900, basis: 'configured', at: '2026-09-03T08:00:00Z' }] }]
    const local = await createHarness({ subjects: () => world })
    try {
      const plan = await local.create('blank', { edits: [{ edit: 'calendar', key: 'duty', label: 'On duty', periods: [{ start: '2026-09-03T08:00:00Z', end: '2026-09-03T08:30:00Z' }] }] })
      const added = await local.call('planning.plan.edit', { resource: plan.id, expectedRevision: 1, input: { edits: [
        { edit: 'plan', run: 'run-any' },
        { edit: 'resource', key: 'truck-9', label: 'Truck 9', kind: 'tool', count: 1, calendar: 'duty', locator: 'einsatz/unit/unit%3Atruck-9', attributes: [{ key: 'payloadKg', label: 'Payload', unit: 'kg', fromWorld: { locator: 'einsatz/unit/unit%3Atruck-9', fact: 'unit:truck-9/property/payloadKg' } }] },
        // The payload is used: a job asks for at least 500 kg (walk 3, R3-2: only a used value is required).
        { edit: 'job', key: 'haul', title: 'Haul water', kind: 'work', isolation: 'none', duration: { value: 10, unit: 'min', calendar: 'working' }, needs: [{ anyOf: ['truck-9'], amount: 1, where: { attribute: 'payloadKg', atLeast: 500, unit: 'kg' } }] },
      ] } })
      expect([added.status, local.journal.length]).toEqual([200, 0])
      expect(added.body.result.problems.map((problem: { code: string }) => problem.code)).toEqual(['world-unread'])
      const read = await local.call('planning.sources.refresh', { input: { plan: plan.id }, expectedRevision: 2 })
      expect([read.status, read.body.result.problems, local.journal.length]).toEqual([200, [], 1])
    } finally { await local.close() }
  })
})

describe('the linked simulation against the plan window (walk 2, R2-6)', () => {
  test('a refresh says, with dates, when the simulation time lies outside the window, and not when inside', async () => {
    world = [{ locator: 'einsatz/unit/unit%3Atruck-9', label: 'Truck 9', kind: 'unit', facts: [{ id: 'unit:truck-9/property/payloadKg', label: 'Payload', quantity: 'payloadKg', unit: 'kg', value: 900, basis: 'configured', at: '2026-09-03T08:00:00Z' }] }]
    const local = await createHarness({ subjects: () => world })
    try {
      const truck = { edit: 'resource', key: 'truck-9', label: 'Truck 9', kind: 'tool', count: 1, calendar: 'duty', locator: 'einsatz/unit/unit%3Atruck-9', attributes: [{ key: 'payloadKg', label: 'Payload', unit: 'kg', fromWorld: { locator: 'einsatz/unit/unit%3Atruck-9', fact: 'unit:truck-9/property/payloadKg' } }] }
      const plan = await local.create('blank', { edits: [
        { edit: 'plan', timeZone: 'Europe/Oslo', window: { start: '2026-11-12T08:00:00Z', end: '2026-11-17T08:00:00Z' }, run: 'run-any' },
        { edit: 'calendar', key: 'duty', label: 'On duty', periods: [{ start: '2026-11-12T08:00:00Z', end: '2026-11-13T08:00:00Z' }] }, truck,
      ] })
      const read = await local.call('planning.sources.refresh', { input: { plan: plan.id }, expectedRevision: 1 })
      expect(read.body.result.changed.slice(0, 2)).toEqual([
        expect.stringMatching(/^Read 1 World value describing Thu 3 Sept? 10:00 \(simulation time\): 1 new or changed$/),
        expect.stringMatching(/^The simulation's time, Thu 3 Sept? 10:00, is outside the plan window \(Thu 12 Nov 09:00 to Tue 17 Nov 09:00\): align the window to it\.$/),
      ])
      const aligned = await local.call('planning.plan.edit', { resource: plan.id, expectedRevision: 2, input: { edits: [{ edit: 'plan', window: { start: '2026-09-03T08:00:00Z', end: '2026-09-08T08:00:00Z' } }] } })
      expect(aligned.status).toBe(200)
      const again = await local.call('planning.sources.refresh', { input: { plan: plan.id }, expectedRevision: 3 })
      expect(again.body.result.changed).toEqual([expect.stringMatching(/^Read 1 World value describing Thu 3 Sept? 10:00 \(simulation time\): none changed$/)])
    } finally { await local.close() }
  })
})

describe('increment 2: keep, the previous set, why recommended, versus and what overtime buys (lane P)', () => {

  test('explain recommended and versus come from stored, fresh options; the solver is never asked', async () => {
    const calls: Array<{ readonly kind: string }> = []
    const local = await createHarness({ solver: { ...createSolverDouble({ calls }), formulation: () => formulation } })
    try {
      const explain = (id: string, input: object) => local.call('planning.plan.explain', { resource: id, input })
      const plan = await local.store.create(local.workspaceId, planWith(local.workspaceId, [swap, rebuild]))
      const why = await explain(plan.id, { ask: 'recommended' })
      expect([why.status, why.body.result.lines[1], why.bytes <= 4_096]).toEqual([200, `Next in rank: '${rebuild.label}'.`, true])
      expect((await explain(plan.id, { ask: 'recommended', option: rebuild.key })).body.result.lines[1]).toBe(`Against '${rebuild.label}':`)
      const none = await explain(plan.id, { ask: 'versus', versus: { previous: swap.key } })
      expect([none.status, none.body.error.code]).toEqual([409, 'no_previous_options'])
      expect((await explain(plan.id, { ask: 'versus' })).body.error.code).toBe('invalid_request')
      // With the set of revision 2 kept as the previous one.
      const previous = { at: plan.options!.at, by: plan.options!.by, options: [variantOf(swap, { revision: 2 })] }
      const compared = await local.store.create(local.workspaceId, planWith(local.workspaceId, [swap, rebuild], 3, { previousOptions: previous }))
      const versus = await explain(compared.id, { ask: 'versus', option: rebuild.key, versus: { previous: swap.key } })
      expect([versus.status, versus.body.result.lines[0], versus.bytes <= 4_096]).toEqual([200, `'${rebuild.label}' against '${swap.label}' of the previous options (revision 2; now revision 3).`, true])
      expect((await explain(compared.id, { ask: 'versus', versus: { previous: 'nowhere' } })).body.error.code).toBe('unknown_reference')
      // Options of an older revision are out of date: nothing is said from them.
      const stale = await local.store.create(local.workspaceId, planWith(local.workspaceId, [variantOf(swap, { revision: 2 }), variantOf(rebuild, { revision: 2 })]))
      expect((await explain(stale.id, { ask: 'recommended' })).body.error.code).toBe('option_stale')
      const refusedOnly = await local.store.create(local.workspaceId, planWith(local.workspaceId, [refusedWith(swap, rungsOf(plan.inputs)[0]!.buy)]))
      expect((await explain(refusedOnly.id, { ask: 'recommended' })).body.result.lines).toEqual(['No option is recommended: no ranked option is validated feasible.'])
      expect(calls.filter(call => call.kind === 'explain')).toEqual([])
    } finally { await local.close() }
  })
})

describe('increment 2: the structured facts, dominance and the previous section (decision "Lane P batch 2", 3)', () => {
  test('explain recommended and versus carry the facts their lines come from, one per answer, within 4 KB', async () => {
    const local = await createHarness({ solver: { ...createSolverDouble(), formulation: () => formulation } })
    try {
      const previous = { at: planWith(local.workspaceId, [swap]).options!.at, by: { kind: 'human' as const }, options: [variantOf(swap, { revision: 2 })] }
      const plan = await local.store.create(local.workspaceId, planWith(local.workspaceId, [swap, rebuild], 3, { previousOptions: previous }))
      const why = await local.call('planning.plan.explain', { resource: plan.id, input: { ask: 'recommended' } })
      expect([why.status, why.bytes <= 4_096, why.body.result.versus]).toEqual([200, true, undefined])
      expect(recommendedFactsSchema.parse(why.body.result.recommended)).toEqual(whyRecommended(plan.inputs, swap, [rebuild]).facts)
      expect(why.body.result.recommended).toMatchObject({ option: swap.key, against: rebuild.key, deciding: 0 })
      const compared = await local.call('planning.plan.explain', { resource: plan.id, input: { ask: 'versus', option: rebuild.key, versus: { previous: swap.key } } })
      expect([compared.status, compared.bytes <= 4_096, compared.body.result.recommended]).toEqual([200, true, undefined])
      const facts = versusFactsSchema.parse(compared.body.result.versus)
      const expected = versus({ inputs: plan.inputs, option: rebuild, previous: previous.options[0]!, plan }).facts
      // Within 4 KB the last moved jobs may go, counted in movedMore; nothing else is cut.
      expect({ ...facts, moved: [], movedMore: 0 }).toEqual({ ...expected, moved: [], movedMore: 0 })
      expect(facts.moved.length + facts.movedMore).toBe(expected.moved.length + expected.movedMore)
      expect(facts.moved).toEqual(expected.moved.slice(0, facts.moved.length))
    } finally { await local.close() }
  })
})
