// Lane P's part of the increment 2 walk fix round (impl/inc23/batch2-walk-fix-round.md, from maint/walk-inc2.md):
// V4 the estimate preview on the option the planner has on the timeline; V9 the what-if keep rule as stored;
// V11 the out-of-date count of the plan's own options. On the real solver and checker where the walk was.
import { afterAll, describe, expect, test } from 'bun:test'
import { createSolverPool } from '@leitbild/schedule/solve/pool.ts'
import { createRealSolver } from '@leitbild/schedule/api/wiring.ts'
import { createSolverDouble } from './fixtures/doubles.ts'
import { formulation, ladderFor, planWith, rebuild, swap, trainAInputs, variantOf } from '@leitbild/schedule/api/fixtures/choose.ts'
import { sectionDataSchemas } from '@leitbild/schedule/api/contract.ts'
import { createHarness } from './fixtures/harness.ts'
import { trainACase, withTrainACase } from './fixtures/train-a-definition.ts'
import { summarize } from '../plan/store.ts'
import { optionSchema } from '@leitbild/schedule/plan/schema.ts'

const pool = createSolverPool()
const real = await createHarness({ definitions: withTrainACase, solver: createRealSolver(pool) })
const double = await createHarness({ definitions: withTrainACase, solver: { ...createSolverDouble(), formulation: () => formulation } })
afterAll(async () => { await pool.shutdown(); await real.close(); await double.close() })

const also = (hours: number) => ({ kind: 'span-limit' as const, key: `W${hours}`, group: 'COOL-A', limit: { value: hours, unit: 'h' as const }, singleEntry: true, words: `Train A cooling chain back within ${hours} h`, source: { by: 'planner' as const } })

describe('V4: the estimate preview runs on the option on the timeline, and says so', () => {
  // The walk: Rebuild on the timeline, "Rebuild SW A bowl assembly in workshop" from 20 h to 30 h, Preview.
  const job = trainAInputs.jobs.find(entry => entry.title === 'Rebuild SW A bowl assembly in workshop')!
  const edits = [{ edit: 'job', key: job.key, duration: { value: 30, unit: 'h' } }]

  test('on Rebuild the preview runs on Rebuild and names it; the walk\'s 30 h breaks the 72 h rule in its current order', async () => {
    // Which option each preview is re-timed on, as the solver receives it.
    const solver = createRealSolver(pool)
    const seen: string[] = []
    const local = await createHarness({ definitions: withTrainACase, solver: { ...solver, preview: async request => { seen.push(request.option.key); return solver.preview(request) } } })
    try {
      const plan = await local.store.create(local.workspaceId, planWith(local.workspaceId, [swap, rebuild]))
      // A job of Rebuild with float: the jobs after it move, said on Rebuild.
      const tag = trainAInputs.jobs.find(entry => entry.key === 'CSA-TAG')!
      const moved = await local.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'job', key: tag.key, duration: { value: tag.duration.value! + 1, unit: tag.duration.unit } }], preview: true, option: rebuild.key } })
      console.log('V4 on Rebuild:', moved.body.result.preview.consequence)
      expect(moved.body.result.preview.consequence).toMatch(/^Not saved yet\. On 'Rebuild in place': \d+ jobs? moves?; the last finish /)
      expect(moved.body.result.preview.moved.length).toBeGreaterThan(0)
      // The walk's case, on Rebuild: with its current order Rebuild breaks the 72 h rule, said as the order it
      // keeps, and that Generate may find a new one (it later finds 67 h). Never the swap's "no job moves".
      const walk = await local.call('planning.plan.edit', { resource: plan.id, input: { edits, preview: true, option: rebuild.key } })
      const consequence: string = walk.body.result.preview.consequence
      console.log('V4 walk case on Rebuild:', walk.status, consequence)
      const rule = trainAInputs.rules.find(entry => entry.key === 'R2')!
      const group = trainAInputs.groups.find(entry => entry.key === (rule.kind === 'span-limit' ? rule.group : ''))!.label
      expect(walk.status).toBe(200)
      expect(consequence).toStartWith(`With its current order, 'Rebuild in place' would break: the 72 h limit on ${group}`)
      expect(consequence).toEndWith('Generate again to look for a new order.')
      expect(walk.body.result.preview.moved.map((entry: { job: string }) => entry.job)).toContain(job.key)
      expect(seen).toEqual([rebuild.key, rebuild.key])
    } finally { await local.close() }
  }, 120_000)

  test('on the recommended Swap, which has no such job, it says so as a fact, never "no job moves"', async () => {
    const plan = await real.store.create(real.workspaceId, planWith(real.workspaceId, [swap, rebuild]))
    expect(swap.rows.some(row => row.job === job.key)).toBe(false)
    const answer = await real.call('planning.plan.edit', { resource: plan.id, input: { edits, preview: true } })
    expect(answer.body.result.preview.consequence).toBe(`Not saved yet. '${job.title}' is not part of 'Swap in refurbished spare', so this preview cannot show what the change does to it: preview it on an option with that job, or generate after saving.`)
    // An option named without preview is refused, never ignored.
    const refused = await real.call('planning.plan.edit', { resource: plan.id, input: { edits, option: rebuild.key }, expectedRevision: plan.revision })
    expect([refused.status, refused.body.error.code]).toEqual([400, 'invalid_request'])
    expect((await real.call('planning.plan.edit', { resource: plan.id, input: { edits, preview: true, option: 'nowhere' } })).body.error.code).toBe('unknown_reference')
  }, 120_000)
})

describe('V9: the what-if keep rule, as stored and as Generate describes it', () => {
  test('the same what-if replaces itself; at most 8 options, the plan\'s own kept before earlier what-ifs; a Generate without keep keeps none', async () => {
    const created = await real.create(trainACase.id)
    const generate = async (input: object) => {
      const answer = await real.call('planning.plan.generate', { resource: created.id, input: { ...input, seconds: 1 }, expectedRevision: 1 })
      expect(answer.status).toBe(200)
      return (await real.store.read(real.workspaceId, created.id)).options!.options
    }
    const own = (await generate({})).map(option => option.key)
    expect(own).toHaveLength(2)
    const ask = (hours: number) => generate({ variants: [{ label: `At most ${hours} h out`, also: [also(hours)] }], keep: true })
    for (const hours of [40, 41, 42, 43, 44, 45]) await ask(hours)
    const full = await ask(45)
    // A what-if keeps its extra rule on every path, so it is never counted, ranked or recommended as one of the plan's own.
    expect(full.filter(option => option.label.startsWith('At most') && option.variant.also === undefined).map(option => option.label)).toEqual([])
    // Asked again, the 45 h what-if replaced itself: still 8, the plan's own and six cards.
    expect([full.length, full.filter(option => option.variant.also !== undefined).length, own.every(key => full.some(option => option.key === key))]).toEqual([8, 6, true])
    // A seventh what-if: the plan's own stay; one earlier what-if makes room, and the read shows which.
    const after = await ask(46)
    const gone = full.filter(option => !after.some(entry => entry.key === option.key))
    expect([after.length, own.every(key => after.some(option => option.key === key)), gone.length, gone.every(option => option.variant.also !== undefined)]).toEqual([8, true, 1, true])
    expect(after.some(option => option.label === 'At most 46 h out')).toBe(true)
    // A Generate without keep: no what-if is kept.
    expect((await generate({})).some(option => option.variant.also !== undefined)).toBe(false)
  }, 120_000)

  test('Generate\'s description states the rule', async () => {
    const capabilities = (await real.request(`/internal/workspaces/${real.workspaceId}/capabilities`)).body.capabilities as Array<{ id: string; description: string }>
    const description = capabilities.find(entry => entry.id === 'planning.plan.generate')!.description
    expect(description).toContain('the same what-if replaces itself')
    expect(description).toContain('at most 8 options')
    expect(description).toContain('without keep none stay')
  })
})

describe('V11: "N options no longer match the plan" counts the plan\'s own options, by the card\'s rule', () => {
  test('a stale what-if card is not counted, as the Workspace card does not count it', async () => {
    const card = optionSchema.parse({ ...rebuild, key: 'at-48', label: 'At most 48 h out', inputsRevision: 2, variant: { ...rebuild.variant, also: [also(48)] } })
    const plan = await double.store.create(double.workspaceId, planWith(double.workspaceId, [variantOf(swap, { revision: 2 }), variantOf(rebuild, { revision: 2 }), card]))
    const attention = (await double.call('planning.plan.read', { resource: plan.id, input: {} })).body.result.sections[0].data.attention as Array<{ text: string }>
    expect(attention.map(item => item.text)).toContain('2 options no longer match the plan; generate again.')
    expect(summarize(plan).optionCount).toBe(2)
  })
})

describe('V2: an out-of-date option keeps its stored status as a fact about its own revision, never relabelled', () => {
  /** Every item of a paged options-shaped section. */
  const items = async (id: string, section: 'options' | 'previous') => {
    const pages = []
    let cursor: string | undefined
    do {
      const data = sectionDataSchemas[section].parse((await double.call('planning.plan.read', { resource: id, input: { section, ...(cursor === undefined ? {} : { cursor }) } })).body.result.sections[0].data)
      pages.push(data)
      cursor = data.more
    } while (cursor !== undefined)
    return pages.flatMap(data => data.items)
  }
  test('after the 30 h rebuild estimate the refused ladder rungs read "proven infeasible", out of date; the earlier set too', async () => {
    // The walk: each method's ladder solved (its days-only rung refused with its certificate), then the 30 h estimate.
    const plan = await double.store.create(double.workspaceId, planWith(double.workspaceId, [...ladderFor(rebuild), ...ladderFor(swap)]))
    const job = trainAInputs.jobs.find(entry => entry.title === 'Rebuild SW A bowl assembly in workshop')!
    const saved = await double.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'job', key: job.key, duration: { value: 30, unit: 'h' } }] }, expectedRevision: plan.revision })
    expect(saved.body.result.plan.revision).toBe(plan.revision + 1)
    const stored = new Map(plan.options!.options.map(option => [option.key, option.status.word]))
    const now = await items(plan.id, 'options')
    // Every option keeps its stored word, marked out of date; none reads "unresolved".
    expect(now.map(item => [item.key, item.status.word, item.fresh])).toEqual(plan.options!.options.map(option => [option.key, stored.get(option.key)!, false]))
    expect(now.filter(item => item.status.word === 'proven infeasible')).toHaveLength(2)
    // A stored proof on a goal stays a fact about its revision too (Swap's top rung: proven optimal at 0 h over 54 h).
    expect(JSON.stringify(now.find(item => item.key === ladderFor(swap)[2]!.key)!.status)).toContain('proven optimal')
    // Generate on the new revision: the earlier set shows its stored statuses as they were.
    expect((await double.call('planning.plan.generate', { resource: plan.id, input: {}, expectedRevision: plan.revision + 1 })).status).toBe(200)
    const before = await items(plan.id, 'previous')
    expect(before.map(item => [item.key, item.status.word, item.fresh])).toEqual(plan.options!.options.map(option => [option.key, stored.get(option.key)!, false]))
    expect(JSON.stringify(before)).not.toContain('unresolved')
  })
})

describe('V10: every moved job of the comparison is reachable, page by page', () => {
  test('versus pages its moved jobs by cursor: each once, in the same order, until no more', async () => {
    const previous = { at: planWith(double.workspaceId, [swap]).options!.at, by: { kind: 'human' as const }, options: [variantOf(swap, { revision: 2 })] }
    const plan = await double.store.create(double.workspaceId, planWith(double.workspaceId, [swap, rebuild], 3, { previousOptions: previous }))
    const before = new Map(swap.rows.map(row => [row.job, row]))
    const moved = rebuild.rows.filter(row => before.has(row.job) && (before.get(row.job)!.start !== row.start || before.get(row.job)!.finish !== row.finish)).map(row => row.job)
    const seen: string[] = []
    let cursor: string | undefined
    let pages = 0
    do {
      const answer = await double.call('planning.plan.explain', { resource: plan.id, input: { ask: 'versus', option: rebuild.key, versus: { previous: swap.key }, ...(cursor === undefined ? {} : { cursor }) } })
      expect([answer.status, answer.bytes <= 4_096]).toEqual([200, true])
      const facts = answer.body.result.versus
      seen.push(...facts.moved.map((entry: { job: string }) => entry.job))
      expect(facts.movedMore).toBe(moved.length - seen.length)
      cursor = answer.body.result.more
      pages += 1
    } while (cursor !== undefined && pages < 20)
    expect(pages).toBeGreaterThan(1)
    expect([...seen].sort()).toEqual([...moved].sort())
    expect(new Set(seen).size).toBe(seen.length)
  })
})

describe('V4 and T12: a job the edit leaves with no slot is said as what the option would break, never as stale', () => {
  test('the preview names the option, the job, the crew or tool and from when, as lane K judges it', async () => {
    const inner = createSolverDouble()
    const local = await createHarness({ definitions: withTrainACase, solver: { ...inner, formulation: () => formulation, preview: async request => ({
      rows: request.option.rows.filter(row => row.job !== 'CCWHXA-ECT'), violations: [],
      unplaced: { job: 'CCWHXA-ECT', resource: 'ect-team', after: '2026-11-18T10:30:00.000Z' },
    }) } })
    try {
      const plan = await local.store.create(local.workspaceId, planWith(local.workspaceId, [swap, rebuild]))
      const clean = trainAInputs.jobs.find(entry => entry.key === 'CCWHXA-CLEAN') ?? trainAInputs.jobs.find(entry => entry.kind === 'work')!
      const answer = await local.call('planning.plan.edit', { resource: plan.id, input: { edits: [{ edit: 'job', key: clean.key, duration: { value: 12, unit: 'h' } }], preview: true } })
      expect(answer.status).toBe(200)
      const name = (key: string) => trainAInputs.jobs.find(entry => entry.key === key)?.title ?? trainAInputs.resources.find(entry => entry.key === key)!.label
      const words = `'${name('CCWHXA-ECT')}' could not be done: ${name('ect-team')} has no slot long enough left after Wed 11:30, within 5 days after the window`
      expect(answer.body.result.preview.consequence).toBe(`With its current order, 'Swap in refurbished spare' would break: ${words}. Generate again to look for a new order.`)
      expect(answer.body.result.preview.violations[0]).toBe(`${words}.`)
      // Without lane K's crew and instant, the job alone.
      const bare = await createHarness({ definitions: withTrainACase, solver: { ...inner, formulation: () => formulation, preview: async request => ({ rows: request.option.rows, violations: [], unplaced: { job: 'CCWHXA-ECT' } }) } })
      try {
        const other = await bare.store.create(bare.workspaceId, planWith(bare.workspaceId, [swap, rebuild]))
        const said = await bare.call('planning.plan.edit', { resource: other.id, input: { edits: [{ edit: 'job', key: clean.key, duration: { value: 12, unit: 'h' } }], preview: true } })
        expect(said.body.result.preview.consequence).toBe(`With its current order, 'Swap in refurbished spare' would break: '${name('CCWHXA-ECT')}' could not be done: no slot is left for it within 5 days after the window. Generate again to look for a new order.`)
      } finally { await bare.close() }
    } finally { await local.close() }
  })
})
