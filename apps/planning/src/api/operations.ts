// The nine operations' behaviour (eight here; the World facts query is World's). The UI and the Assistant
// reach these only through Host and module-api.ts, so both take one path. Planning writes nothing in World:
// it reads World facts and looks up the source scene of a guided demonstration.
// Generate, explain and preview run on the solver port
// (lane S). Lane K's checker and its re-verifications run inside Generate's solver child, once; the service
// stores their result, validated against the plan schema, and never runs the checker on a read: "what overtime
// buys" reads each rung's stored figures through lane K's rungStanding (check/buys.ts), which runs no checker.
import { createHash } from 'node:crypto'
import { z } from 'zod'
import {
  inspectionViewSchema, planningFactsOutputSchema, workspaceResourceReferenceSchema,
  type AccessContext, type InspectionView, type PlanningFactsInput, type PlanningFactsOutput, type WorkspaceId, type WorkspaceResourceReference,
} from '@leitbild/contracts'
import { isPlanningError, planningError } from '../errors.ts'
import { applyEdits, requireAuthority, type ChangeRecord, type EditOutcome, type StoredActor, type Weakening } from '../plan/edits.ts'
import { definitionRevision, startPlan } from '../definitions/start.ts'
import { guidedPlanDefinitionIds, maintenanceDemoDefinitionId, type PlanDefinition, type PlanDefinitionsPort } from '../definitions/index.ts'
import { outTogether, readiness, worldRefs, worldSubjects, type ReadinessItem } from '../plan/readiness.ts'
import { buysItems, methodLadders, type FinishCause } from '../plan/buys.ts'
import { rungStanding } from '../check/buys.ts'
import { changesSince, versus } from '../plan/versus.ts'
import { dominatedWithin, optionName, outageFloor, whyRecommended } from '../plan/why.ts'
import { refusalLines } from '../solve/explain.ts'
import { withExtraRules } from '../solve/keys.ts'
import {
  certificateSchema, certifiedSizeSchema, optionSetSchema, planInputsSchema,
  type CertifiedSize, type Plan, type PlanInputs, type Status, type WorldFactCopy,
} from '../plan/schema.ts'
import type { Edit } from '../plan/edit-schema.ts'
import { assertRevision, inputsDigest, ownOption, type PlanStore, type RevisionGuard } from '../plan/store.ts'
import {
  attentionKind, basisWords, buildSection, clip, datedWords, names, jobsPerSolve, sizeBand, sizeCautionWarning, sizeRefusalWords, weakeningWords, byteLength, changeLines, changeSummary, nameOf, optionWarning, readinessText,
  methodWords, spanAndCost, statusSentence, timeWords, valueWords, type OptionState, type Section, type SectionContext,
} from '../plan/summary.ts'
import type { Grid } from '../time/units.ts'
import { scheduleDisplay } from './schedule-display.ts'
import type { scheduleDisplayInputSchema } from './schedule-display-contract.ts'
import {
  compactLineLength, explainResultSchema, generateResultSchema, resultLimitBytes, sectionDataSchemas, staleRefusalPreface, writeResultSchema, type ItemStatus,
  type baselineInputSchema, type createInputSchema, type editInputSchema, type explainInputSchema, type generateInputSchema, type readInputSchema, type StatusOut,
} from './contract.ts'

type Option = NonNullable<Plan['options']>['options'][number]
type OptionSet = NonNullable<Plan['options']>
type DatedRow = Option['rows'][number]
export type WriteResult = z.infer<typeof writeResultSchema>
export type GenerateResult = z.infer<typeof generateResultSchema>
export type ExplainResult = z.infer<typeof explainResultSchema>
export type GenerateVariant = NonNullable<z.infer<typeof generateInputSchema>['variants']>[number]
/** The explain asks the solver answers; recommended and versus are answered here from stored options. */
export type SolverAsk = Exclude<z.infer<typeof explainInputSchema>['ask'], 'recommended' | 'versus'>

// ───────────── ports ─────────────

/** One finding of the independent checker, as keys and a code; summary.ts words it. */
export interface CheckViolation { readonly code: string; readonly about: readonly string[]; readonly words?: string }

/** Lane S: compile, bounds, the Engine in its Worker pool, decode, date, float, status and rank. */
export interface SolverPort {
  readonly certifiedSize: CertifiedSize
  /** Compiler, bounds and engine versions, the grid and the zone data. A stored proof applies only on an equal one. */
  readonly formulation: (grid: Grid) => string
  /**
   * Options for the variants (default: one per method option), ranked. `stored` is the plan's current set:
   * per variant the better of stored and new is kept, so a stop never demotes a valid option.
   */
  readonly generate: (request: {
    readonly inputs: PlanInputs
    readonly inputsRevision: number
    readonly variants: readonly GenerateVariant[] | undefined
    readonly seconds: number
    readonly stored: OptionSet | null
    /**
     * The what-ifs are added to `stored` (each starting from the best stored option that buys no more): the
     * set returned is the whole set to store. Without it the set returned replaces the stored one.
     */
    readonly keep?: true
    readonly at: string
    readonly by: StoredActor
    readonly signal: AbortSignal
    /** Who stopped it, once the signal fires: the person (their request ended) or Host (Planning stopping). */
    readonly stoppedByWho?: () => 'person' | 'host' | undefined
  }) => Promise<OptionSet>
  /** The solver's own asks about one option's schedule. Why recommended and the comparison are the service's (plan/why.ts, plan/versus.ts). */
  readonly explain: (request: {
    readonly inputs: PlanInputs
    readonly option: Option
    readonly ask: SolverAsk
    readonly job: string | undefined
    readonly cursor: string | undefined
  }) => Promise<ExplainResult>
  /**
   * The first cause of what sets the finish of `option`'s own schedule (explain finish's first cause), or
   * undefined when its chain names none. On the option's own compile, in this process: no solver child.
   */
  readonly finishCause: (request: { readonly inputs: PlanInputs; readonly option: Option }) => Promise<FinishCause | undefined>
  /** Repairs `option`'s own schedule on the edited inputs (only what the edit forces moves), then checks it. */
  /** `signal`: the request's own; a preview it aborts is stopped and its solver child killed. */
  readonly preview: (request: { readonly inputs: PlanInputs; readonly option: Option; readonly signal?: AbortSignal }) => Promise<{
    readonly rows: readonly DatedRow[]
    readonly violations: readonly CheckViolation[]
    /** Lane S: the slot nearest a lock where the locked job's links, calendar, window and crews hold, against the saved option. */
    readonly nearestAllowed?: { readonly job: string; readonly at: string }
    /** Lane K's findings for a locked job at its lock time, against the saved option's rows: words that match the plan on screen. */
    readonly lockFindings?: readonly CheckViolation[]
    /**
     * Lane S: the first job the edit leaves with no slot for its crews and tools before the horizon (it and the
     * jobs waiting on it are not in `rows`); with lane K's crew or tool that has no slot long enough left, and from when.
     */
    readonly unplaced?: { readonly job: string; readonly resource?: string; readonly after?: string }
    /** Lane S: the edit leaves this job's row on crews or tools that no longer serve it; `rows` are then the option's own, not re-timed. */
    readonly crewsChanged?: { readonly job: string }
  }>
}

/** World's published facts query, called through Host as the caller. A read: Planning never writes World. */
export interface WorldFactsPort {
  /** `signal` ends the read: the refresh deadline or the caller's abort. */
  readonly read: (access: AccessContext, scene: WorkspaceResourceReference, input: PlanningFactsInput, signal: AbortSignal) => Promise<PlanningFactsOutput>
  /** The scene's source scene, read through Host's Workspace resource catalogue. */
  readonly sceneSource?: (scene: WorkspaceResourceReference, signal: AbortSignal) => Promise<string | undefined>
}

export interface PlanningOperationsPorts {
  readonly store: PlanStore
  readonly world: WorldFactsPort
  readonly solver: SolverPort
  readonly definitions: PlanDefinitionsPort
  readonly now?: () => Date
  /** One deadline for a whole refresh, every page included (default 20 s, inside Host's 30 s). */
  readonly refreshDeadlineMs?: number
}

/** A plan keeps at most this many baselines (the stored schema allows 32; the 4 MB file bound needs fewer). */
export const maxBaselines = 8

// ───────────── results ─────────────

const fit = <T extends object>(result: T, lists: ReadonlyArray<string>, overflow: (dropped: number) => unknown): T => {
  const next = { ...result } as Record<string, unknown>
  let dropped = 0
  for (const name of lists) {
    while (byteLength(next) > resultLimitBytes && Array.isArray(next[name]) && (next[name] as unknown[]).length > 0) {
      next[name] = (next[name] as unknown[]).slice(0, -1)
      dropped += 1
    }
  }
  if (dropped > 0 && Array.isArray(next.changed)) {
    const marker = overflow(dropped)
    const changed = next.changed as unknown[]
    next.changed = changed.length >= 12 ? [...changed.slice(0, 11), marker] : [...changed, marker]
    while (byteLength(next) > resultLimitBytes && (next.changed as unknown[]).length > 1) next.changed = [...(next.changed as unknown[]).slice(0, -2), marker]
  }
  return next as T
}

const resultOf = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success || byteLength(parsed.data) > resultLimitBytes) {
    throw planningError(500, 'invalid_planning_result', parsed.success ? 'Planning built a result over 4 KB' : 'Planning built a result that does not match its published schema')
  }
  return parsed.data
}

// ───────────── helpers ─────────────

export const storedActor = (access: AccessContext): StoredActor => {
  const kind = access.actor.kind === 'ai' ? 'agent' : access.actor.kind === 'system' ? 'service' : 'human'
  return {
    kind,
    ...(access.actor.id === undefined ? {} : { id: access.actor.id.slice(0, 128) }),
    ...(access.actor.displayName === undefined ? {} : { name: access.actor.displayName.slice(0, 128) }),
  }
}

export const planReference = (workspaceId: WorkspaceId, planId: string): WorkspaceResourceReference =>
  workspaceResourceReferenceSchema.parse({ workspaceId, moduleId: 'planning', type: 'planning.plan', id: planId })

export const sceneReference = (workspaceId: WorkspaceId, sceneId: string): WorkspaceResourceReference =>
  workspaceResourceReferenceSchema.parse({ workspaceId, moduleId: 'world', type: 'world.scene', id: sceneId })

/** One guided plan per scene, including when the launcher retries an interrupted request. */
const demoPlanId = (scene: WorkspaceResourceReference, definition: string): string => {
  const bytes = createHash('sha256').update(JSON.stringify([scene.workspaceId, scene.id, definition])).digest().subarray(0, 16)
  // UUID version 8, with the RFC variant for application-defined identifiers.
  bytes[6] = (bytes[6]! & 0x0f) | 0x80
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const appendChange = (plan: Plan, change: Omit<Plan['changes'][number], 'seq'>): Pick<Plan, 'changes' | 'droppedChanges'> => {
  const seq = (plan.changes.at(-1)?.seq ?? plan.droppedChanges) + 1
  const changes = [...plan.changes, { ...change, seq }]
  const overflow = Math.max(0, changes.length - 500)
  return { changes: changes.slice(overflow), droppedChanges: plan.droppedChanges + overflow }
}

const editKinds = (edits: readonly Edit[]): Plan['changes'][number]['kinds'] => [...new Set(edits.map(edit => edit.edit))].slice(0, 16)

/** The first of `candidates`, longest first, that fits whole; only if none does is the shortest cut, at a word. */
const wholeWithin = (candidates: readonly string[], limit = 300): string => candidates.find(text => text.length <= limit) ?? clip(candidates.at(-1) ?? '', limit)

/** Preview findings given whole (at most 600 characters each, 1,600 in all, 6 findings); later ones are left out first. */
const wholeFindings = (texts: readonly string[]): string[] => {
  const kept: string[] = []
  let total = 0
  for (const text of texts.slice(0, 6)) {
    const whole = clip(text, 600)
    if (total + whole.length > 1_600) break
    kept.push(whole)
    total += whole.length
  }
  return kept
}

/** The plan's drafted brackets for applyEdits. */
const draftsOf = (plan: Plan): ReadonlySet<string> => new Set(plan.drafts ?? [])
/** The plan with its drafted brackets as given: the list is absent when there are none. */
export const withDrafts = (plan: Plan, drafts: readonly string[]): Plan => {
  const { drafts: _previous, ...rest } = plan
  return drafts.length === 0 ? rest : { ...rest, drafts: [...drafts] }
}

/** An Assistant never gives authority, even on an edit that weakens nothing (adversary recheck 2). */
const refuseAgentAuthorityField = (authority: unknown, access: AccessContext): void => {
  if (authority === undefined || access.actor.kind !== 'ai') return
  throw planningError(409, 'needs_person', 'Only a person gives authority, in the plan screen: send the edit without it, or ask them to make the change.')
}

/**
 * The structured status the Assistant reads: the stored words, goals in order by the plan's ids, a what-if's
 * lead (the proof rule depends on it, so it is never left out), and a cause only for a proof.
 */
export const statusOut = (status: Status): StatusOut => {
  if (status.word === 'validated feasible') {
    const line = (goal: { readonly word: StatusOut['goals'][number]['word']; readonly value: number; readonly unit: string; readonly bound?: { readonly value: number } | undefined }) =>
      ({ word: goal.word, value: goal.value, unit: goal.unit, ...(goal.bound === undefined ? {} : { bound: goal.bound.value, gap: goal.value - goal.bound.value }) })
    const lead = status.lead === undefined ? undefined : 'goal' in status.lead ? { goal: status.lead.goal } : { group: status.lead.group, ...line(status.lead) }
    return { word: status.word, goals: status.goals.map(goal => ({ goal: goal.goal, ...line(goal) })), ...(lead === undefined ? {} : { lead }) }
  }
  if (status.word !== 'proven infeasible') return { word: status.word, goals: [] }
  const cause = certificateSchema.parse(status.cause)
  switch (cause.kind) {
    case 'chain': return { word: status.word, goals: [], cause: { kind: 'chain', requiredHours: cause.workHours, availableHours: cause.availableHours, about: cause.jobs.slice(0, 4) } }
    case 'energy': return { word: status.word, goals: [], cause: { kind: 'energy', requiredHours: cause.requiredHours, availableHours: cause.availableHours, about: cause.resources.slice(0, 4) } }
    case 'availability': return { word: status.word, goals: [], cause: { kind: 'availability', about: [cause.rule, ...cause.items].slice(0, 4) } }
    case 'temporal': return { word: status.word, goals: [], cause: { kind: 'temporal', about: cause.steps.map(step => step.job).slice(0, 4) } }
  }
}

const sliceCursor = (cursor: string | undefined): number => {
  if (cursor === undefined) return 0
  const offset = Number(cursor)
  if (!Number.isSafeInteger(offset) || offset < 0) throw planningError(400, 'invalid_request', 'The cursor is not one this plan gave', { expected: { cursor: 'the "more" value of the previous page' } })
  return offset
}

// ───────────── the operations ─────────────

export const createPlanningOperations = (ports: PlanningOperationsPorts) => {
  const { store, solver } = ports
  const now = (): string => (ports.now?.() ?? new Date()).toISOString()
  const certifiedSize = certifiedSizeSchema.parse(solver.certifiedSize)
  const refreshDeadlineMs = ports.refreshDeadlineMs ?? 20_000
  // One Generate per plan at a time; stopping the Module stops every running Generate through its signal.
  const generating = new Map<string, Promise<unknown>>()
  const stopping = new AbortController()

  /**
   * A stored status stands only on the plan revision and the solver formulation it was generated on: lane
   * K checked it then, inside Generate's solver child, and nothing it rests on has changed. Otherwise the
   * option is out of date (`stale`, with its reason): its stored status is kept unchanged, as a fact about
   * the plan it was made on, never relabelled ("unresolved", "best found") nor re-derived on the current
   * inputs (walk V2). It is never baselined, recommended, compared or used as a current proof, and no
   * checker runs on a read (coordinator's memory decision, 11 Nov).
   */
  const optionState = (plan: Plan, option: Option): OptionState => {
    const stored = option.status
    const reason = option.inputsRevision !== plan.revision ? 'revision' as const
      : 'run' in stored && stored.run.formulation !== solver.formulation(plan.inputs.settings.grid) ? 'formulation' as const : undefined
    const shown: Status = stored
    // The function-key rule, judged on the current inputs, so only for a fresh option: nothing is re-derived on a stale one.
    const warning = reason === undefined && shown.word === 'validated feasible' ? outTogether(plan.inputs, option.rows) : undefined
    // An option solved above the certified size says so beside its status (lane S's sizeCaution).
    const warnings = [...(shown.word === 'validated feasible' && option.sizeCaution === true ? [sizeCautionWarning(certifiedSize)] : []), ...(warning === undefined ? [] : [optionWarning(warning, plan.inputs)])]
    return { stale: reason !== undefined, ...(reason === undefined ? {} : { reason }), warnings, shown, item: itemStatus(plan.inputs, option, shown), baselineAllowed: reason === undefined && stored.word === 'validated feasible' }
  }
  /**
   * A status as the options and previous sections page it (coordinator, shape E): a refusal keeps its own
   * method's cause and its span as a summary; each method combination is one `line`, built here from its stored
   * span or cause with no checker: the figures first, then the method's name (its picks among the choices the
   * combinations differ in), so a clip at 150 characters never cuts the figures. The option's own comes first,
   * the rest in the plan's combination order. Picks, purchases, path, later start and energy proof stay in
   * storage, for explain refusal.
   */
  const itemStatus = (inputs: PlanInputs, option: Option, status: Status): ItemStatus => {
    if (status.word !== 'proven infeasible') return status
    const summary = (span: NonNullable<typeof status.span>) => ({ rule: span.rule, leastHours: span.leastHours, limitHours: span.limitHours })
    const item = { word: status.word, cause: status.cause, run: status.run, ...(status.span === undefined ? {} : { span: summary(status.span) }) }
    const combinations = status.byMethod
    if (combinations === undefined) return item
    type Entry = (typeof combinations)[number]
    const ruled = withExtraRules(inputs, option.variant.also)
    const asked = new Set((option.variant.also ?? []).map(rule => rule.key))
    const picks = (entry: Entry, pick: { readonly choice: string; readonly option: string }) => entry.methods.some(other => other.choice === pick.choice && other.option === pick.option)
    // A pick another combination does not make is one the combinations differ in; the rest are shared.
    const name = (entry: Entry) => methodWords(inputs, entry.methods.filter(pick => combinations.some(other => !picks(other, pick)))) ?? 'another method'
    const line = (entry: Entry): string => clip(entry.span !== undefined
      ? `Out at least ${valueWords(entry.span.leastHours, 'h')}, against the ${valueWords(entry.span.limitHours, 'h')} ${asked.has(entry.span.rule) ? 'asked' : 'limit'}: ${name(entry)}.`
      : `${(refusalLines(entry.cause, ruled, undefined, entry.purchases, entry.methods)[0] ?? 'Not possible with what this method may use.').replace(/\.$/, '')}: ${name(entry)}.`, compactLineLength)
    // The plan's combination order (methodCombinations): by each choice's option, the plan's first choice first.
    const place = (entry: Entry) => inputs.methods.map(choice => {
      const at = choice.options.findIndex(entryOption => entryOption.key === entry.methods.find(pick => pick.choice === choice.key)?.option)
      return at === -1 ? choice.options.length : at
    })
    const inOrder = (a: Entry, b: Entry): number => {
      const [x, y] = [place(a), place(b)]
      const k = x.findIndex((at, index) => at !== y[index])
      return k === -1 ? 0 : x[k]! - y[k]!
    }
    const own = (entry: Entry) => entry.methods.length === option.variant.methods.length && option.variant.methods.every(pick => picks(entry, pick))
    return { ...item, byMethod: [...combinations].sort((a, b) => Number(own(b)) - Number(own(a)) || inOrder(a, b)).map(entry => ({ line: line(entry) })) }
  }
  const optionStates = (plan: Plan): ReadonlyMap<string, OptionState> =>
    new Map((plan.options?.options ?? []).map(option => [option.key, optionState(plan, option)]))

  const readinessOf = (plan: Plan, states: ReadonlyMap<string, OptionState>): readonly ReadinessItem[] =>
    // "N options no longer match the plan" counts the plan's own options, the table's rows, as the Workspace card does (V11).
    readiness(plan, { staleOptions: (plan.options?.options ?? []).filter(option => ownOption(option) && states.get(option.key)?.stale === true).map(option => option.key), now: now() })

  const writeResult = (plan: Plan, changed: readonly string[], extra: Partial<Pick<WriteResult, 'preview'>> = {}): WriteResult => {
    const items = readinessOf(plan, optionStates(plan))
    const result: WriteResult = {
      plan: { id: plan.id, title: plan.inputs.settings.title, revision: plan.revision },
      target: { kind: 'resource', ref: planReference(plan.workspaceId, plan.id) },
      changed: changed.slice(0, 12).map(line => clip(line, 200)),
      attention: items.filter(item => !item.blocks).slice(0, 6).map(item => ({ kind: attentionKind(item), text: readinessText(item, plan.inputs), about: [...item.about.slice(0, 4)] })),
      problems: items.filter(item => item.blocks).slice(0, 8).map(item => ({ about: [...item.about.slice(0, 4)], code: item.code, text: readinessText(item, plan.inputs) })),
      ...extra,
    }
    return resultOf(writeResultSchema, fit(result, ['problems', 'attention', 'changed'], dropped => `…and ${dropped} more lines: read the plan`))
  }

  const readGuarded = async (workspaceId: WorkspaceId, planId: string, guard: RevisionGuard): Promise<Plan> => {
    const plan = await store.read(workspaceId, planId)
    assertRevision(plan, guard)
    return plan
  }

  const findOption = (plan: Plan, key: string | undefined): Option => {
    const wanted = key ?? plan.options?.recommended
    if (wanted === undefined) throw planningError(409, 'option_stale', 'There is no option yet; generate first')
    const option = plan.options?.options.find(entry => entry.key === wanted)
    if (option === undefined) throw planningError(400, 'unknown_reference', `No option ${wanted} in this plan`, { about: [wanted] })
    return option
  }

  const requireFresh = (plan: Plan, option: Option): OptionState => {
    const state = optionState(plan, option)
    if (state.stale) throw planningError(409, 'option_stale', `Option ${option.label} no longer matches the plan (${state.reason === 'formulation' ? 'the solver changed' : 'the plan changed'}); generate again`, { about: [option.key], currentRevision: plan.revision })
    return state
  }

  /**
   * Option keys are unique per generated set, so a baseline can only name an option its caller saw. A key
   * is the solver's variant key and a set suffix (`swap.3f9a2c1d`); the solver sees its own variant keys, so
   * it can keep the better of stored and new per variant (D12). An option it kept keeps its key.
   */
  const variantKey = (key: string): string => key.replace(/\.[0-9a-f]{8}$/, '')
  const unkeyed = (stored: OptionSet | null): OptionSet | null => stored === null ? null : {
    ...stored, options: stored.options.map(option => ({ ...option, key: variantKey(option.key) })),
    ...(stored.recommended === undefined ? {} : { recommended: variantKey(stored.recommended) }),
  }
  const keyed = (generated: OptionSet, stored: OptionSet | null): OptionSet => {
    const set = crypto.randomUUID().slice(0, 8)
    const kept = new Map((stored?.options ?? []).map(option => [variantKey(option.key), { key: option.key, text: JSON.stringify({ ...option, key: variantKey(option.key) }) }]))
    const renamed = new Map<string, string>()
    const options = generated.options.map(option => {
      const old = kept.get(option.key)
      const key = old !== undefined && old.text === JSON.stringify(option) ? old.key : `${option.key.slice(0, 55)}.${set}`
      renamed.set(option.key, key)
      return { ...option, key }
    })
    const recommended = generated.recommended === undefined ? undefined : renamed.get(generated.recommended)
    return { ...generated, options, ...(recommended === undefined ? {} : { recommended }) }
  }

  /**
   * Reads every World value the plan names from its linked scene: at most 32 subjects per request, per plugin,
   * every page followed, all within `deadline`. Fieldwork projects arrival facts only for units and tasks read
   * together, so a Fieldwork plan with more than 32 Fieldwork items is refused, never truncated.
   */
  const readWorld = async (reference: WorkspaceResourceReference, subjects: readonly string[], access: AccessContext, deadline: AbortSignal, late: () => Error): Promise<{ readonly facts: WorldFactCopy[]; readonly observedAt: string }> => {
    const byPlugin = new Map<string, string[]>()
    for (const locator of subjects) {
      const plugin = locator.slice(0, locator.indexOf('/'))
      byPlugin.set(plugin, [...(byPlugin.get(plugin) ?? []), locator])
    }
    const fieldwork = byPlugin.get('fieldwork')?.length ?? 0
    if (fieldwork > 32) throw planningError(400, 'world_read_limit', `This plan names ${fieldwork} Fieldwork items; their arrival times are read together, at most 32 at once. Remove the items the plan does not need.`, { about: [] })
    const batches = [...byPlugin.values()].flatMap(locators => Array.from({ length: Math.ceil(locators.length / 32) }, (_, index) => locators.slice(index * 32, index * 32 + 32)))
    const facts: WorldFactCopy[] = []
    let oldestRead: string | undefined
    for (const batch of batches) {
      let cursor: string | undefined
      do {
        if (deadline.aborted) throw late()
        let raw: PlanningFactsOutput
        try { raw = await ports.world.read(access, reference, { subjects: batch, ...(cursor === undefined ? {} : { cursor }) }, deadline) } catch (error) {
          if (deadline.aborted) throw late()
          throw error
        }
        const answer = planningFactsOutputSchema.safeParse(raw)
        if (!answer.success) throw planningError(502, 'invalid_host_response', 'World answered the facts query outside its contract')
        if (answer.data.scene.id !== reference.id || answer.data.scene.workspaceId !== reference.workspaceId) throw planningError(502, 'invalid_host_response', 'World answered for another simulation')
        // The oldest read time of the batches: every value is at least this fresh.
        if (oldestRead === undefined || Date.parse(answer.data.observedAt) < Date.parse(oldestRead)) oldestRead = answer.data.observedAt
        // An item larger than a page continues on the next one under the same locator: facts merge by locator.
        for (const item of answer.data.items) for (const fact of item.facts) facts.push({ ...fact, locator: item.locator })
        cursor = answer.data.more
      } while (cursor !== undefined)
    }
    return { facts, observedAt: oldestRead ?? now() }
  }

  const openGuidedDemo = async (definition: PlanDefinition, scene: WorkspaceResourceReference, access: AccessContext, signal: AbortSignal): Promise<{ plan: Plan; created: boolean }> => {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(refreshDeadlineMs)])
    const late = () => planningError(503, 'world_unavailable', 'World is taking longer than expected. Try opening Planning again.')
    if (ports.world.sceneSource === undefined) throw planningError(503, 'world_unavailable', 'Planning could not check the World simulation.')
    let preparedId: string | undefined
    try { preparedId = await ports.world.sceneSource(scene, deadline) } catch (error) {
      if (deadline.aborted) throw late()
      throw error
    }
    if (deadline.aborted) throw late()
    if (preparedId !== definition.inputs.settings.prepared?.id) {
      throw planningError(409, 'demo_scene_mismatch', 'Start this plan’s matching demo in World before opening Planning.')
    }
    const workspaceId = scene.workspaceId
    const id = demoPlanId(scene, definition.id)
    const checkLink = (plan: Plan): Plan => {
      if (plan.inputs.settings.scene?.id !== scene.id) throw planningError(409, 'demo_scene_mismatch', 'This plan’s World link was changed in the full editor. Start another demo run to make a new plan.')
      return plan
    }
    const readDemoInputs = async (plan: Plan): Promise<PlanInputs> => {
      // Another guided plan reads only its map-link locators. Maintenance reads both
      // pump locators as well as every input, so its running precheck is real.
      const subjects = definition.id === maintenanceDemoDefinitionId ? worldSubjects(plan.inputs)
        : [...new Set(worldRefs(plan.inputs).map(({ ref }) => ref.locator))]
      const { facts, observedAt } = await readWorld(scene, subjects, access, deadline, late)
      if (deadline.aborted) throw late()
      const inputs = planInputsSchema.parse({ ...plan.inputs, world: { refreshedAt: observedAt, facts } })
      if (readinessOf({ ...plan, inputs }, new Map()).some(item => item.blocks
        || definition.id === maintenanceDemoDefinitionId && (item.code === 'precondition-unmet' || item.code === 'precondition-unread'))) {
        throw planningError(409, 'demo_world_values_missing', 'The required World readings or running preconditions are unavailable. Return to the World demo and check its source state.')
      }
      return inputs
    }
    try {
      const current = checkLink(await store.read(workspaceId, id))
      if (definition.id !== maintenanceDemoDefinitionId) return { plan: current, created: false }
      const inputs = await readDemoInputs(current)
      const at = now(), by = storedActor(access)
      const plan = await store.update(workspaceId, id, { expectedRevision: current.revision, required: true }, saved => {
        if (deadline.aborted) throw late()
        const revision = inputsDigest(saved.inputs) === inputsDigest(inputs) ? saved.revision : saved.revision + 1
        return { ...saved, inputs, revision, updatedAt: at,
          ...appendChange(saved, { at, by, revision, summary: 'Read World values when reopening the maintenance plan', kinds: ['refresh'] }) }
      })
      return { plan, created: false }
    } catch (error) {
      if (!isPlanningError(error) || error.code !== 'plan_not_found') throw error
    }

    const { plan } = startPlan({ definition, workspaceId, id, at: now(), by: storedActor(access), edits: [{ edit: 'plan', scene: scene.id }] })
    const linked = { ...plan, inputs: await readDemoInputs(plan) }
    try {
      return { plan: await store.create(workspaceId, linked), created: true }
    } catch (error) {
      if (!isPlanningError(error) || error.code !== 'plan_exists') throw error
      return { plan: checkLink(await store.read(workspaceId, id)), created: false }
    }
  }

  /**
   * An Assistant never supplies authority: an edit that loosens a hard rule is a person's to make, in the
   * plan screen. The actor kind is the caller's own statement, not authentication (a stated platform limit).
   */
  const refuseAgentAuthority = (weakens: readonly Weakening[], access: AccessContext): void => {
    if (weakens.length === 0 || access.actor.kind !== 'ai') return
    throw planningError(409, 'needs_person', 'A person must make this change in the plan screen: ask them.', {
      about: [...new Set(weakens.flatMap(weakening => weakening.about.slice(0, 1)))].slice(0, 4),
    })
  }

  /** What a re-timed option breaks, by rule key and its limit: "R2 (72 h)", "D1 (due Thu 12:00)", "the window". */
  const retimingBreaks = (violations: readonly CheckViolation[], inputs: PlanInputs, shown: 0 | 1 | 2 = 2): string => {
    const zone = inputs.settings.timeZone
    const named = violations.map(violation => {
      const key = violation.code === 'protected-equipment' ? violation.about[1] : violation.about[0]
      const rule = inputs.rules.find(entry => entry.key === key)
      // A rule is named by what it says, never by its key (walk 3, R3-6): "the 72 h limit on Train A cooling chain".
      if (rule?.kind === 'span-limit') return `the ${valueWords(rule.limit.value, rule.limit.unit)} limit on ${nameOf(inputs, rule.group)}`
      if (rule?.kind === 'due') return `the due time of '${nameOf(inputs, rule.job)}' (${timeWords(rule.finishBy, zone)})`
      if (rule?.kind === 'keep-in-service') return `keeping at least ${rule.atLeast} of ${names(inputs, rule.members.map(member => 'equipment' in member ? member.equipment : member.resource), 2)} in service`
      if (rule?.kind === 'protected') return `the protection of ${names(inputs, rule.equipment, 2)}`
      const name = (at: number) => `'${nameOf(inputs, violation.about[at] ?? '')}'`
      switch (violation.code) {
        case 'beyond-window': case 'outside-window': return 'the window'
        case 'link': return `the link ${name(0)} before ${name(1)}`
        case 'lock': return `the fixed start of ${name(0)}`
        case 'over-capacity': return `the capacity of ${name(0)}`
        case 'use-outside-calendar': case 'start-off-calendar': return `the shifts of ${name(0)}`
        case 'release': return `the earliest start of ${name(0)}`
        case 'before-data-date': return 'the plan\'s now'
        default: return violation.code.replaceAll('-', ' ')
      }
    })
    // A broken rule is said first: it is what a planner weighs; a crew clash or a link follows from the times.
    const ruled = (index: number) => inputs.rules.some(rule => rule.key === (violations[index]!.code === 'protected-equipment' ? violations[index]!.about[1] : violations[index]!.about[0])) ? 0 : 1
    const distinct = [...new Set(named.map((name, index) => ({ name, rank: ruled(index), index })).sort((left, right) => left.rank - right.rank || left.index - right.index).map(entry => entry.name))]
    // Fewer names when the sentence would not fit whole; with none, the count: the findings list names each.
    if (shown === 0) return `${distinct.length} rule${distinct.length === 1 ? '' : 's'}, links or limits, listed with this preview`
    return distinct.length <= shown ? distinct.join(' and ') : `${distinct.slice(0, shown).join(', ')} and ${distinct.length - shown} more`
  }

  /**
   * "What overtime buys" from stored options only (design §4.1), one ladder per method: each rung's option is
   * the one lane S keys for that method and buy list, and only when fresh on this revision and formulation (else still to solve); where it
   * stands is lane K's, from stored figures. A "proven: no gain" row names the higher rung's cause of the finish.
   */
  const buysOf = async (plan: Plan, states: ReadonlyMap<string, OptionState>) => {
    const formulation = solver.formulation(plan.inputs.settings.grid)
    const ladders = methodLadders(plan.inputs, key => {
      const option = plan.options?.options.find(entry => variantKey(entry.key) === key && states.get(entry.key)?.stale === false && entry.variant.lead === undefined && entry.variant.also === undefined)
      return option === undefined ? undefined : { key: option.key, standing: rungStanding(plan, option, formulation) }
    })
    const causes = await Promise.all([...new Set(ladders.flatMap(ladder => ladder.rows.flatMap(({ finishFrom }) => finishFrom === undefined ? [] : [finishFrom])))].map(async key => {
      const cause = await solver.finishCause({ inputs: plan.inputs, option: plan.options!.options.find(entry => entry.key === key)! })
      return cause === undefined ? [] : [[key, cause] as const]
    }))
    const finish = new Map(causes.flat())
    return ladders.flatMap(ladder => buysItems(ladder, finish))
  }

  /**
   * An explain answer with its facts within 4 KB: the facts' last moved jobs go first, which `movedMore` then
   * counts, then the last lines. The facts are never cut in any other way.
   */
  const withinResult = (result: ExplainResult): ExplainResult => {
    let next = result
    while (byteLength(next) > resultLimitBytes && next.versus !== undefined && next.versus.moved.length > 0) {
      next = { ...next, versus: { ...next.versus, moved: next.versus.moved.slice(0, -1), movedMore: next.versus.movedMore + 1 } }
    }
    while (byteLength(next) > resultLimitBytes && next.lines.length > 1) next = { ...next, lines: next.lines.slice(0, -1) }
    return next
  }

  /** The purchases the schedule uses; an option's stored purchases are the set it was allowed. */
  const purchasesUsed = (option: Option): readonly string[] => [...new Set(option.rows.flatMap(row => row.uses.flatMap(use => use.purchase === undefined ? [] : [use.purchase])))]

  /**
   * A what-if's extra rule needs a key no plan rule has (design §6.6): rules are looked up by key when a
   * refusal or a re-timing names them, so a 48 h what-if keyed as R2 would read "the 72 h limit".
   */
  const refuseRuleKeyClash = (inputs: PlanInputs, input: z.infer<typeof generateInputSchema>): void => {
    const clashes = (input.variants ?? []).flatMap((variant, index) => (variant.also ?? []).flatMap((rule, at) => {
      const plans = inputs.rules.find(entry => entry.key === rule.key)
      return plans === undefined ? [] : [{ path: ['variants', String(index), 'also', String(at), 'key'], key: rule.key, message: `The extra rule's key ${rule.key} is the key of the plan's rule "${clip(plans.words, 120)}"; give the extra rule a key no plan rule has` }]
    }))
    if (clashes.length === 0) return
    throw planningError(400, 'invalid_request', clashes[0]!.message, {
      issues: clashes.slice(0, 4).map(({ path, message }) => ({ path, message })),
      about: [...new Set(clashes.map(clash => clash.key))].slice(0, 4),
    })
  }

  /**
   * The set before this Generate, for "what differs" (design §6.3): when Generate runs on a newer revision
   * than the stored set, that set becomes the previous one; on the same revision (another look, or a rung
   * added with keep) the previous set stays as it is.
   */
  const previousAfter = (current: Plan): Pick<Plan, 'previousOptions'> => {
    const older = current.options !== null && current.options.options.some(option => option.inputsRevision < current.revision)
    if (older) return { previousOptions: current.options! }
    return current.previousOptions === undefined ? {} : { previousOptions: current.previousOptions }
  }

  const generateOnce = async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof generateInputSchema>, expectedRevision: number | undefined, access: AccessContext, signal: AbortSignal): Promise<GenerateResult> => {
    const guard = { expectedRevision, required: true }
    const plan = await readGuarded(workspaceId, planId, guard)
    refuseRuleKeyClash(plan.inputs, input)
    if (sizeBand(plan.inputs, certifiedSize) === 'refused') {
      throw planningError(413, 'above_certified_size', sizeRefusalWords(certifiedSize, plan.inputs), { maxJobs: certifiedSize.maxJobs, limitJobs: certifiedSize.limitJobs, jobs: jobsPerSolve(plan.inputs) })
    }
    const at = now()
    const by = storedActor(access)
    const answer = optionSetSchema.safeParse(await solver.generate({
      inputs: plan.inputs, inputsRevision: plan.revision, variants: input.variants, seconds: input.seconds ?? 20, stored: unkeyed(plan.options),
      ...(input.keep === undefined ? {} : { keep: input.keep }), at, by, signal,
      stoppedByWho: () => stopping.signal.aborted ? 'host' : signal.aborted ? 'person' : undefined,
    }))
    if (!answer.success) throw planningError(500, 'invalid_planning_result', 'Generate returned options that do not match the plan schema')
    // Only the plan's own options are recommended: a what-if (an extra rule or a leading goal) is a card (G2).
    const named = answer.data.options.find(option => option.key === answer.data.recommended)
    if (named !== undefined && (named.variant.also !== undefined || named.variant.lead !== undefined)) throw planningError(500, 'invalid_planning_result', 'Generate recommended a what-if; only the plan\'s own options are recommended')
    // A set on one revision only: a stored option kept from an older revision would read as fresh beside the new ones.
    if (answer.data.options.some(option => option.inputsRevision !== plan.revision)) throw planningError(500, 'invalid_planning_result', 'Generate returned an option of another plan revision')
    // Lane K's check, its certificate and bound re-verifications ran on these options inside the solver
    // child; the set is validated against the plan schema above and stored as it came.
    const generated = keyed(answer.data, plan.options)
    const saved = await store.update(workspaceId, planId, guard, current => ({
      ...current, updatedAt: at, options: generated, ...previousAfter(current),
      ...appendChange(current, { at, by, revision: current.revision, summary: `Generated ${generated.options.length} option${generated.options.length === 1 ? '' : 's'}`, kinds: [] }),
    }))
    const states = optionStates(saved)
    const options = generated.options.map(option => {
      const { span, cost } = spanAndCost(saved.inputs, option)
      return {
        key: option.key, label: option.label.slice(0, 80), status: statusOut(states.get(option.key)?.shown ?? option.status),
        ...(span === undefined ? {} : { span }), ...(cost === undefined ? {} : { cost }),
        // The redundancy warning sits beside the status wherever the status is shown (adversary item 7).
        warnings: [...(states.get(option.key)?.warnings ?? []).slice(0, 4)],
      }
    })
    const recommended = generated.options.find(option => option.key === generated.recommended)
    const used = recommended === undefined ? [] : purchasesUsed(recommended)
    const sentence = recommended === undefined
      ? 'No option can be recommended: no ranked option is validated feasible.'
      : `${optionName(saved.inputs, recommended)}: ${statusSentence(states.get(recommended.key)?.shown ?? recommended.status, saved.inputs)}${used.length === 0 ? '' : ` Buys: ${used.map(key => nameOf(saved.inputs, key)).join(', ')}.`}`
    const cautioned = recommended !== undefined && (states.get(recommended.key)?.warnings ?? []).some(warning => warning.kind === 'above-certified-size')
    const sizeNote = cautioned ? ` Above the certified size (${certifiedSize.maxJobs} jobs): it may not be near the best.` : ''
    const result: GenerateResult = {
      plan: { id: saved.id, revision: saved.revision }, options,
      ...(generated.recommended === undefined ? {} : { recommended: generated.recommended }),
      // The one sentence an Assistant quotes never recommends a plan solved above the certified size without
      // saying so (size decision, 15 Nov); the full caution is in the option's warnings.
      text: `${clip(sentence, 300 - sizeNote.length)}${sizeNote}`,
    }
    return resultOf(generateResultSchema, fit(result, ['options'], () => undefined))
  }

  return {
    certifiedSize,

    list: async (workspaceId: WorkspaceId) => store.list(workspaceId),

    create: async (workspaceId: WorkspaceId, definition: { readonly id: string; readonly revisionId: string }, input: z.infer<typeof createInputSchema>, access: AccessContext, signal: AbortSignal = new AbortController().signal): Promise<{ readonly result: WriteResult; readonly created?: WorkspaceResourceReference }> => {
      const found = definitionRevision(ports.definitions, definition)
      if (input.demoScene !== undefined) {
        if (!guidedPlanDefinitionIds.has(found.id) || input.edits !== undefined || input.grid !== undefined) {
          throw planningError(400, 'invalid_request', 'demoScene applies only to a guided plan and takes no other inputs.')
        }
        const { plan, created } = await openGuidedDemo(found, sceneReference(workspaceId, input.demoScene), access, signal)
        return {
          result: writeResult(plan, ['Opened the linked plan with its World values']),
          ...(created ? { created: planReference(workspaceId, plan.id) } : {}),
        }
      }
      if (guidedPlanDefinitionIds.has(found.id)) {
        throw planningError(400, 'demo_scene_required', 'Start this plan’s demo from Demos, then open its plan from the World guide.')
      }
      const { plan, changes } = startPlan({ definition: found, workspaceId, id: crypto.randomUUID(), at: now(), by: storedActor(access), edits: input.edits ?? [], ...(input.grid === undefined ? {} : { grid: input.grid }) })
      const stored = await store.create(workspaceId, plan)
      return { result: writeResult(stored, [`Created '${stored.inputs.settings.title}' from '${found.title}'`, ...changeLines(changes, stored.inputs, 11)]), created: planReference(workspaceId, stored.id) }
    },

    edit: async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof editInputSchema>, expectedRevision: number | undefined, access: AccessContext, signal?: AbortSignal): Promise<WriteResult> => {
      const at = now()
      const by = storedActor(access)
      refuseAgentAuthorityField(input.authority, access)
      if (input.option !== undefined && input.preview !== true) {
        throw planningError(400, 'invalid_request', 'An option is named only with preview: it says which option the preview re-times', { issues: [{ path: ['option'], message: 'Name an option only with preview: true' }] })
      }
      if (input.preview === true) {
        const plan = await readGuarded(workspaceId, planId, { expectedRevision, required: false })
        // An edit that is invalid in itself is refused in a preview exactly as on save (walk 2, R2-4): the
        // same 4xx, never only preview violations. Problems and violations of a valid edit do not refuse it.
        const outcome: EditOutcome = applyEdits(plan.inputs, input.edits, { now: at, by, drafts: draftsOf(plan) })
        const previewed: Plan = withDrafts({ ...plan, inputs: outcome.inputs }, outcome.drafts)
        const weakens = [...new Set(outcome.weakens.flatMap(weakening => weakening.about.slice(0, 1)))].slice(0, 6)
        // The option the planner has on the timeline (V4), else the recommended one; its name opens the answer.
        const recommended = input.option === undefined ? plan.options?.options.find(option => option.key === plan.options?.recommended) : findOption(plan, input.option)
        const shownName = recommended === undefined ? '' : optionName(plan.inputs, recommended)
        // An Assistant is told what a save would answer it (adversary recheck 5): it never gives the agreement.
        // The summary is never cut (walk 7, screenshot 06): each part is said whole, in its long form when the
        // sentence fits 300 characters, else in a shorter one. What a short form leaves out is in the result's
        // own fields: `violations`, `nearestAllowed`, `weakens`.
        const authorities = outcome.weakens.length === 0 || input.authority !== undefined ? ['']
          : access.actor.kind === 'ai' ? [' A person must make this change in the plan screen: ask them.']
            : [` Saving it needs a named person's agreement: ${outcome.weakens.slice(0, 2).map(weakening => weakeningWords(weakening, plan.inputs)).join(' ')}`, ' Saving it needs a named person\'s agreement.']
        if (recommended === undefined || recommended.rows.length === 0) {
          return writeResult(previewed, changeLines(outcome.changes, outcome.inputs), { preview: { saved: false, consequence: wholeWithin(authorities.map(authority => `Not saved.${authority} No schedule to re-time yet.`)), violations: [], weakens } })
        }
        const timed = await solver.preview({ inputs: outcome.inputs, option: recommended, ...(signal === undefined ? {} : { signal }) })
        const before = new Map(recommended.rows.map(row => [row.job, row]))
        const moved = timed.rows.filter(row => before.get(row.job)?.start !== row.start || before.get(row.job)?.finish !== row.finish)
        const finish = (rows: readonly DatedRow[]) => rows.reduce((latest, row) => row.finish > latest ? row.finish : latest, '')
        const zone = outcome.inputs.settings.timeZone
        // A lock's gap is measured against the saved option (walk 2, R2-5): lane K's findings for the locked
        // job with every other job where the plan on screen has it, in place of the re-timed findings about it.
        const lockedKeys = input.edits.flatMap(edit => edit.edit === 'job' && typeof edit.lock === 'string' ? [edit.key] : [])
        const locked = timed.nearestAllowed?.job ?? (lockedKeys.length === 1 ? lockedKeys[0] : undefined)
        const findings = timed.lockFindings === undefined || timed.lockFindings.length === 0 ? timed.violations
          : [...timed.lockFindings, ...timed.violations.filter(violation => locked === undefined || !violation.about.includes(locked))]
        const nearests = timed.nearestAllowed !== undefined ? [` The nearest allowed start for ${nameOf(outcome.inputs, timed.nearestAllowed.job)} is ${timeWords(timed.nearestAllowed.at, zone)}.`, ` The nearest allowed start is ${timeWords(timed.nearestAllowed.at, zone)}.`]
          : locked !== undefined && (timed.lockFindings?.length ?? 0) > 0 ? [` No start for ${nameOf(outcome.inputs, locked)} keeps every rule with the other jobs where the plan has them.`, ' No start keeps every rule with the other jobs where the plan has them.'] : ['']
        // A valid change is saved even when this option cannot keep a rule: every option made before it goes
        // out of date, and Generate makes new ones (walk 2, R2-4). The breaks are shortened first (the findings
        // list names each), then the nearest start, then the agreement.
        // A job the edits change that this option does not have: said as that, never as "no job moves" (V4).
        const absent = [...new Set(input.edits.flatMap(entry => entry.edit === 'job' && plan.inputs.jobs.some(job => job.key === entry.key) && !recommended.rows.some(row => row.job === entry.key) ? [entry.key] : []))]
        const notPart = absent.length === 0 ? undefined : `${absent.map(key => `'${nameOf(plan.inputs, key)}'`).join(' and ')} ${absent.length === 1 ? 'is' : 'are'} not part of '${shownName}'`
        const moves = moved.length === 0 && notPart !== undefined
          ? `Not saved yet. ${notPart}, so this preview cannot show what the change does to ${absent.length === 1 ? 'it' : 'them'}: preview it on an option with that job, or generate after saving.`
          : `Not saved yet. On '${shownName}': ${moved.length === 0 ? 'no job moves' : `${moved.length} job${moved.length === 1 ? ' moves' : 's move'}`}; the last finish ${finish(timed.rows) === finish(recommended.rows) ? 'stays' : `moves from ${timeWords(finish(recommended.rows), zone)} to ${timeWords(finish(timed.rows), zone)}`}.${notPart === undefined ? '' : ` ${notPart}.`}`
        // A job the edit leaves with no slot is what this option would break, in lane K's words (walk V4, T12).
        const window = outcome.inputs.settings.window
        const days = window === null ? undefined : (Date.parse(window.end) - Date.parse(window.start)) / 86_400_000
        const within = days === undefined ? 'within the window\'s length after the window' : `within ${Number.isInteger(days) ? `${days} ${days === 1 ? 'day' : 'days'}` : valueWords(days * 24, 'h')} after the window`
        const unplaced = timed.unplaced === undefined ? undefined : timed.unplaced.resource !== undefined && timed.unplaced.after !== undefined
          ? `'${nameOf(outcome.inputs, timed.unplaced.job)}' could not be done: ${nameOf(outcome.inputs, timed.unplaced.resource)} has no slot long enough left after ${timeWords(timed.unplaced.after, zone)}, ${within}`
          : `'${nameOf(outcome.inputs, timed.unplaced.job)}' could not be done: no slot is left for it ${within}`
        // The preview keeps the option's current order; Generate re-plans. So a break is said as the current
        // order's, with the way to a new one, never as the plan's last word (walk V4, T12).
        const broken = (what: string, nearest: string, authority: string) => `With its current order, '${shownName}' would break: ${what}.${nearest}${authority} Generate again to look for a new order.`
        // A change of crews is beyond what a preview re-times: said as that, never as "no job moves" or a fault (L1).
        const crews = timed.crewsChanged === undefined ? undefined : `Not saved yet. A preview cannot re-time '${nameOf(outcome.inputs, timed.crewsChanged.job)}' on other crews; save the change and Generate to see it.`
        const consequence = crews !== undefined ? wholeWithin(authorities.map(authority => `${crews}${authority}`))
          : unplaced !== undefined ? wholeWithin(authorities.map(authority => broken(unplaced, '', authority)))
          : wholeWithin(findings.length === 0 ? authorities.map(authority => `${moves}${authority}`)
          : authorities.flatMap(authority => nearests.flatMap(nearest => ([2, 1, 0] as const).map(shown =>
            broken(retimingBreaks(findings, outcome.inputs, shown), nearest, authority)))))
        return writeResult(previewed, changeLines(outcome.changes, outcome.inputs), { preview: {
          saved: false, consequence,
          // Whole, so a rule's words are never cut (walk 3, R3-6); within the 4 KB result, later findings go first.
          violations: wholeFindings([...(unplaced === undefined ? [] : [`${unplaced}.`]), ...findings.map(violation => violation.words ?? `${violation.code.replaceAll('_', ' ').replaceAll('-', ' ')}: ${violation.about.map(key => nameOf(outcome.inputs, key)).join(', ')}`)]),
          weakens,
          ...(timed.nearestAllowed === undefined ? {} : { nearestAllowed: timed.nearestAllowed.at }),
          moved: moved.slice(0, 6).map(row => ({ job: row.job, start: row.start, finish: row.finish, because: input.edits.map((_, edit) => edit) })),
        } })
      }
      // A plan-scoped edit never reads World: an added World item or a linked scene is saved with its values
      // unread, and the Workspace-scoped planning.sources.refresh reads them (the screen calls it next).
      const guard = { expectedRevision, required: true }
      const before = await readGuarded(workspaceId, planId, guard)
      const draft = applyEdits(before.inputs, input.edits, { now: at, by, drafts: draftsOf(before) })
      refuseAgentAuthority(draft.weakens, access)
      requireAuthority(draft.weakens, input.authority, before.inputs)
      let changes: readonly ChangeRecord[] = []
      const saved = await store.update(workspaceId, planId, guard, plan => {
        const outcome = applyEdits(plan.inputs, input.edits, { now: at, by, drafts: draftsOf(plan) })
        refuseAgentAuthority(outcome.weakens, access)
        requireAuthority(outcome.weakens, input.authority, plan.inputs)
        changes = outcome.changes
        if (outcome.changes.length === 0) return plan
        const revision = plan.revision + 1
        return {
          ...withDrafts(plan, outcome.drafts), revision, updatedAt: at, inputs: outcome.inputs,
          ...appendChange(plan, {
            at, by, revision, summary: changeSummary(outcome.changes, outcome.inputs), kinds: editKinds(input.edits),
            ...(input.reason === undefined ? {} : { reason: input.reason }),
            ...(input.authority === undefined ? {} : { authority: input.authority }),
          }),
        }
      })
      return writeResult(saved, changes.length === 0 ? ['No change: the plan already says this'] : changeLines(changes, saved.inputs))
    },

    generate: async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof generateInputSchema>, expectedRevision: number | undefined, access: AccessContext, signal: AbortSignal): Promise<GenerateResult> => {
      const running = `${workspaceId}/${planId}`
      if (stopping.signal.aborted) throw planningError(503, 'planning_busy', 'Planning is stopping; try again in a moment')
      if (generating.has(running)) throw planningError(409, 'generate_running', 'Generate is already working on this plan; wait for it to finish, then read the options')
      const work = generateOnce(workspaceId, planId, input, expectedRevision, access, AbortSignal.any([signal, stopping.signal]))
      generating.set(running, work)
      try { return await work } finally { generating.delete(running) }
    },

    display: async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof scheduleDisplayInputSchema>) => {
      const plan = await store.read(workspaceId, planId)
      const option = findOption(plan, input.option)
      return scheduleDisplay({ plan, option, fresh: candidate => !optionState(plan, candidate).stale,
        status: candidate => statusOut(optionState(plan, candidate).shown), ...(input.digest === undefined ? {} : { expectedDigest: input.digest }),
        ...(input.reference === undefined ? {} : { reference: input.reference }) })
    },

    explain: async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof explainInputSchema>): Promise<ExplainResult> => {
      const plan = await store.read(workspaceId, planId)
      const ask = input.ask
      // Why recommended: the recommended option against the next in rank, or the option named. Only options
      // fresh on this revision and formulation are compared (C5); none runs the solver.
      if (ask === 'recommended') {
        if (plan.options !== null && plan.options.recommended === undefined) return resultOf(explainResultSchema, { lines: ['No option is recommended: no ranked option is validated feasible.'], items: [] })
        const recommended = findOption(plan, undefined)
        requireFresh(plan, recommended)
        const named = input.option === undefined ? undefined : findOption(plan, input.option)
        if (named !== undefined) requireFresh(plan, named)
        const others = plan.options!.options.filter(option => option.key !== recommended.key && !optionState(plan, option).stale)
        const why = whyRecommended(plan.inputs, recommended, others, named, outageFloor(plan, recommended, solver.formulation(plan.inputs.settings.grid)))
        return resultOf(explainResultSchema, withinResult({ lines: why.lines, items: [], recommended: why.facts }))
      }
      // What differs from an option of the previous set, kept from before the last Generate on a newer revision.
      if (ask === 'versus') {
        const option = findOption(plan, input.option)
        requireFresh(plan, option)
        if (plan.previousOptions === undefined) throw planningError(409, 'no_previous_options', 'There is no earlier set of options to compare with: one is kept when Generate runs after the plan changed.')
        const wanted = input.versus!.previous
        const previous = plan.previousOptions.options.find(entry => entry.key === wanted)
        if (previous === undefined) throw planningError(400, 'unknown_reference', `No option ${wanted} in the previous options`, { about: [wanted] })
        // The moved jobs come in pages (walk V10): `cursor` is the first one to give, `more` the next page's.
        const from = sliceCursor(input.cursor)
        const compared = versus({ inputs: plan.inputs, option, previous, plan, movedFrom: from })
        const result = withinResult({ lines: compared.lines, items: [], versus: compared.facts })
        const next = result.versus!.movedMore > 0 ? String(from + result.versus!.moved.length) : undefined
        return resultOf(explainResultSchema, next === undefined ? result : { ...result, more: next })
      }
      const option = findOption(plan, input.option)
      // A refusal is worded from its stored status alone, so it answers for an out-of-date option too, as a fact
      // about the plan before the latest change (re-walk N4, as B1); every other ask needs a fresh option.
      const stale = optionState(plan, option).stale
      if (ask !== 'refusal' || !stale) requireFresh(plan, option)
      if (input.job !== undefined && !plan.inputs.jobs.some(job => job.key === input.job)) throw planningError(400, 'unknown_reference', `No job ${input.job} in this plan`, { about: [input.job] })
      if (ask === 'refusal' && option.status.word === 'validated feasible') throw planningError(409, 'option_not_feasible', `Option ${option.label} was not refused; ask why a job starts then or what sets the finish`, { about: [option.key] })
      const answer = await solver.explain({ inputs: plan.inputs, option, ask, job: input.job, cursor: input.cursor })
      if (ask !== 'refusal' || !stale) return resultOf(explainResultSchema, answer)
      return resultOf(explainResultSchema, withinResult({ ...answer, lines: [staleRefusalPreface, ...answer.lines].slice(0, 20) }))
    },

    read: async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof readInputSchema>): Promise<InspectionView> => {
      const plan = await store.read(workspaceId, planId)
      const states = optionStates(plan)
      const section = input.section ?? 'summary'
      const context: SectionContext = {
        plan, readiness: readinessOf(plan, states), options: states, certifiedSize,
        ...(section === 'buys' ? { buys: await buysOf(plan, states) } : {}),
        // Dominance within the set the section pages: the current set's fresh options, or the previous set as stored.
        ...(section === 'options' ? { dominated: dominatedWithin(plan.inputs, (plan.options?.options ?? []).filter(option => states.get(option.key)?.stale === false)) } : {}),
        ...(section === 'previous' ? (() => {
          const previous = plan.previousOptions?.options ?? []
          // Dominance on the plan's goals only while they are the goals that set was made with (finding 5).
          const made = Math.max(0, ...previous.map(option => option.inputsRevision))
          return { previous: new Map(previous.map(option => [option.key, optionState(plan, option)])), dominated: changesSince(plan, made).goalsSame ? dominatedWithin(plan.inputs, previous) : new Map() }
        })() : {}),
      }
      const option = section === 'schedule' ? findOption(plan, input.option) : undefined
      const offset = sliceCursor(input.cursor)
      const frame = { target: { kind: 'resource' as const, resource: planReference(workspaceId, plan.id) }, title: plan.inputs.settings.title, observedAt: now() }
      const budget = resultLimitBytes - byteLength({ ...frame, sections: [{ id: section, title: 'Calendars, crews, tools and purchases', data: null }] })
      // The paging refuses for itself (a cursor past the end, with its hint; a record larger than a page as
      // record_too_large); what else does not fit is refused as it is, with no cursor hint.
      let sections: Section[]
      try { sections = buildSection(section, context, offset, budget, option) } catch (error) {
        if (error instanceof RangeError) throw planningError(400, 'invalid_request', error.message)
        throw error
      }
      for (const entry of sections) {
        if (!sectionDataSchemas[section].safeParse(entry.data).success) throw planningError(500, 'invalid_planning_result', `Planning built a ${section} section that does not match its schema`)
      }
      return resultOf(inspectionViewSchema, { ...frame, sections: sections.map(entry => ({ ...entry, data: JSON.parse(JSON.stringify(entry.data)) })) })
    },

    baseline: async (workspaceId: WorkspaceId, planId: string, input: z.infer<typeof baselineInputSchema>, expectedRevision: number | undefined, access: AccessContext): Promise<WriteResult> => {
      const at = now()
      const by = storedActor(access)
      const saved = await store.update(workspaceId, planId, { expectedRevision, required: true }, plan => {
        const option = findOption(plan, input.option)
        if (option.status.word !== 'validated feasible') throw planningError(409, 'option_not_feasible', `Option ${option.label} is ${option.status.word}; only a validated feasible option can become the baseline`, { about: [option.key] })
        if (!requireFresh(plan, option).baselineAllowed) throw planningError(409, 'option_stale', `Option ${option.label} no longer re-checks as feasible; generate again`, { about: [option.key] })
        if (plan.baselines.length >= maxBaselines) throw planningError(409, 'baseline_limit', `This plan already keeps ${plan.baselines.length} baselines, the most a plan may keep`, { maxBaselines })
        const number = Math.max(0, ...plan.baselines.map(baseline => Number(baseline.key.replace(/^B/, '')) || 0)) + 1
        // A baseline makes every drafted bracket the plan's own: removing one then needs authority.
        return {
          ...withDrafts(plan, []), updatedAt: at,
          baselines: [...plan.baselines, { key: `B${number}`, name: input.name, ...(input.note === undefined ? {} : { note: input.note }), at, by, option: structuredClone(option), inputs: structuredClone(plan.inputs) }],
          ...appendChange(plan, { at, by, revision: plan.revision, summary: clip(`Baseline '${input.name}' from ${option.label}`, 240), kinds: [] }),
        }
      })
      const baseline = saved.baselines.at(-1)!
      return writeResult(saved, [`Made ${baseline.option.label} the baseline '${baseline.name}'`])
    },

    refresh: async (workspaceId: WorkspaceId, planId: string, expectedRevision: number | undefined, access: AccessContext, signal: AbortSignal): Promise<WriteResult> => {
      const guard = { expectedRevision, required: true }
      // One deadline for the whole refresh, every page included, and the caller's abort: past it nothing is saved.
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(refreshDeadlineMs)])
      const late = () => planningError(503, 'world_unavailable', `World did not answer within ${refreshDeadlineMs / 1000} s; nothing was saved. Try again.`)
      const plan = await readGuarded(workspaceId, planId, guard)
      const scene = plan.inputs.settings.scene
      const zone = plan.inputs.settings.timeZone
      if (scene === null) return writeResult(plan, ['Nothing read: no simulation is linked to this plan'])
      const { facts, observedAt } = await readWorld(sceneReference(workspaceId, scene.id), worldSubjects(plan.inputs), access, deadline, late)
      const key = (fact: WorldFactCopy) => `${fact.locator}\u0000${fact.id}`
      const previous = new Map(plan.inputs.world.facts.map(fact => [key(fact), fact]))
      const valueChanged = (fact: WorldFactCopy) => {
        const old = previous.get(key(fact))
        return old === undefined || old.value !== fact.value || old.unit !== fact.unit || old.basis !== fact.basis
      }
      const changedFacts = facts.filter(valueChanged)
      const removed = plan.inputs.world.facts.filter(fact => !facts.some(next => key(next) === key(fact)))
      const raises = changedFacts.length > 0 || removed.length > 0
      const at = now()
      const by = storedActor(access)
      const saved = await store.update(workspaceId, planId, guard, current => {
        if (deadline.aborted) throw late()
        const inputs = planInputsSchema.parse({ ...current.inputs, world: { refreshedAt: observedAt, facts } })
        const revision = raises ? current.revision + 1 : current.revision
        return {
          ...current, revision, updatedAt: at, inputs,
          ...appendChange(current, { at, by, revision, summary: raises ? `Read World values: ${changedFacts.length} new or changed, ${removed.length} gone` : 'Read World values: none changed', kinds: ['refresh'] }),
        }
      })
      const owners = new Map([...saved.inputs.equipment, ...saved.inputs.resources, ...saved.inputs.jobs.map(job => ({ locator: job.locator, label: job.title }))].flatMap(item => item.locator === undefined ? [] : [[item.locator, item.label] as const]))
      // Lines name World items by the plan's own labels, never by locator.
      const factWords = (fact: WorldFactCopy) => `${owners.has(fact.locator) ? `${owners.get(fact.locator)}: ` : ''}${fact.label} ${typeof fact.value === 'number' && fact.unit !== undefined ? valueWords(fact.value, fact.unit) : String(fact.value)} (${basisWords[fact.basis]}, ${datedWords(fact.at, zone)})`
      // observedAt is World's wall time of the read; the values describe their own simulation time, said with its date.
      const simulated = facts.reduce<string | undefined>((latest, fact) => latest === undefined || Date.parse(fact.at) > Date.parse(latest) ? fact.at : latest, undefined)
      const head = `Read ${facts.length} World value${facts.length === 1 ? '' : 's'}${simulated === undefined ? '' : ` describing ${datedWords(simulated, zone)} (simulation time)`}: ${changedFacts.length === 0 && removed.length === 0 ? 'none changed' : `${changedFacts.length} new or changed${removed.length === 0 ? '' : `, ${removed.length} gone`}`}`
      // The linked simulation's time outside the plan window is said once, with what to do (walk 2, R2-6). A
      // window ahead of the simulation is planning ahead when the plan's now is the simulation's (Train A);
      // a window the simulation has passed, or one far from a plan whose now is not the simulation's, is not.
      const window = saved.inputs.settings.window
      const simulatedMs = simulated === undefined ? undefined : Date.parse(simulated)
      const planNow = Date.parse(saved.inputs.settings.dataDate ?? at)
      const outside = window !== null && simulated !== undefined && simulatedMs !== undefined
        && (simulatedMs >= Date.parse(window.end) || (simulatedMs < Date.parse(window.start) && simulatedMs < planNow - 86_400_000))
        ? [`The simulation's time, ${datedWords(simulated, zone)}, is outside the plan window (${datedWords(window.start, zone)} to ${datedWords(window.end, zone)}): align the window to it.`] : []
      const lines = [head, ...outside, ...changedFacts.map(factWords)]
      return writeResult(saved, lines.length <= 12 ? lines : [...lines.slice(0, 11), `…and ${lines.length - 11} more values: read the sources section`])
    },

    /** Stops every running Generate through its signal (the solver keeps its best option) and waits for them. */
    shutdown: async (): Promise<void> => {
      stopping.abort(new Error('Planning is stopping'))
      await Promise.allSettled([...generating.values()])
    },

    delete: async (workspaceId: WorkspaceId, planId: string, expectedRevision: number | undefined, access: AccessContext): Promise<{ readonly deleted: true }> => {
      // A person's delete card sends no revision (L2); an Assistant deletes only the revision it has read.
      if (access.actor.kind === 'ai' && expectedRevision === undefined) {
        throw planningError(409, 'read_plan_first', 'Read the plan first: an Assistant deletes a plan only at the revision it has read; pass it as the expected revision.')
      }
      await store.delete(workspaceId, planId, { expectedRevision, required: false })
      return { deleted: true }
    },

  }
}

export type PlanningOperations = ReturnType<typeof createPlanningOperations>
