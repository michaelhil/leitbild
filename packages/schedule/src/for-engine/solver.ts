// Today's solver behind the port of the planning engine (apps/world/src/engines/planning/solver.ts), which it fits by its shape: this
// package knows no app, so World says the port and its type check holds the two together.
import { z } from 'zod'
import { createRealSolver } from '../api/wiring.ts'
import { readiness } from '../plan/readiness.ts'
import { optionSchema, planInputsSchema, type Plan, type PlanInputs } from '../plan/schema.ts'
import { methodWords, nameOf, readinessText, sizeCautionWords, spanAndCost, statusSentence, timeWords, valueWords } from '../plan/summary.ts'
import { CERTIFIED_SIZE, type GenerateInput, MAX_SUB_SOLVES, variantsOf } from '../solve/generate.ts'
import { methodCombinations, methodLabel } from '../solve/keys.ts'
import { createSolverPool } from '../solve/pool.ts'
import { expandCalendar } from '../time/calendar.ts'
import { gridSlotMs } from '../time/units.ts'

type Option = NonNullable<Plan['options']>['options'][number]
type Variant = NonNullable<GenerateInput['variants']>[number]
/** An option as plain data: the engine holds it, and gives it back as it came. */
type Data = null | boolean | number | string | readonly Data[] | Held
type Held = { readonly [name: string]: Data }
/** What the engine reads of the plant itself, and tells itself. */
const NOT_ASKED = new Set(['link-scene', 'world-unread', 'world-unusable', 'world-duration', 'precondition-unmet', 'precondition-unread', 'options-stale'])
const IS = { 'validated feasible': 'fits', 'proven infeasible': 'cannot be done', unresolved: 'not found', cancelled: 'not found', 'invalid input': 'not worked out', 'unsupported feature': 'not worked out' } as const
/** What an option is called that asks nothing more than the schedule says, and in which there is no way to choose. */
const AS_IT_STANDS = 'As the schedule stands'
const QUESTIONS = { 'why it starts then': 'why-start', 'what sets the finish': 'finish', 'why it cannot be done': 'refusal' } as const

const read = <T>(schema: z.ZodType<T>, given: unknown): T => {
  const found = schema.safeParse(given)
  if (found.success) return found.data
  throw new Error(found.error.issues.slice(0, 3).map(issue => `${issue.path.join(' ')}: ${issue.message}`).join('; '))
}
const rowsOf = (rows: Option['rows']) => rows.map(row => ({ task: row.job, starts: row.start, finishes: row.finish, by: [...new Set(row.uses.map(use => use.resource))], spare: row.float.workingHours,
  hours: row.uses.map(use => ({ by: use.resource, from: use.from, to: use.to, bought: use.purchase !== undefined })) }))

/** When each crew and tool is at work while the schedule lasts, by its shifts, with nothing bought. */
const atWorkOf = ({ settings, calendars, resources }: PlanInputs) => {
  const slotMs = gridSlotMs[settings.grid], window = settings.window!, origin = Math.floor(Date.parse(window.start) / slotMs) * slotMs, slots = Math.ceil((Date.parse(window.end) - origin) / slotMs)
  const hour = (slot: number): string => new Date(origin + slot * slotMs).toISOString()
  return resources.map(({ key, calendar }) => {
    const found = expandCalendar(calendars.find(one => one.key === calendar)!, { zone: settings.timeZone, slotMs, origin, slots }), hours: { start: string; end: string }[] = []
    // Hours that do not fit the steps of the schedule are among its problems.
    if (found.ok) for (let slot = 0; slot < slots; slot++) {
      if (found.work[slot] !== 1) continue
      const first = slot
      while (slot < slots && found.work[slot] === 1) slot++
      hours.push({ start: hour(first), end: hour(slot) })
    }
    return { by: key, hours }
  })
}

/** What becomes of an option if every task takes its longest, where that was worked out. */
const longest = (inputs: PlanInputs, option: Option): readonly string[] => {
  if (option.robust === undefined || !('allPessimistic' in option.robust)) return []
  const all = option.robust.allPessimistic, head = 'If every task takes its longest'
  if (all.holds) return [`${head}, every rule is still kept.`]
  if ('rule' in all) return [`${head}, ${nameOf(inputs, all.job)} breaks "${nameOf(inputs, all.rule)}" by ${valueWords(all.by.value, all.by.unit)}.`]
  if ('window' in all) return [`${head}, ${nameOf(inputs, all.job)} is finished only at ${timeWords(all.window.by, inputs.settings.timeZone)}, after the schedule ends.`]
  if ('unplaced' in all) return [`${head}, ${nameOf(inputs, all.unplaced.job)} cannot be done: ${nameOf(inputs, all.unplaced.resource)} has no time left.`]
  return [`${head}, ${nameOf(inputs, all.lock.job)} cannot start at the hour it is fixed at.`]
}
const toldOf = (inputs: PlanInputs, option: Option) => {
  const caveats = option.variant.methods.flatMap(pick => inputs.methods.find(choice => choice.key === pick.choice)?.options.find(way => way.key === pick.option)?.caveats ?? [])
  return {
    key: option.key, label: option.label, is: IS[option.status.word], says: statusSentence(option.status, inputs), cost: spanAndCost(inputs, option).cost ?? option.metrics.find(metric => metric.id === 'extra-cost')?.value ?? 0,
    notes: [...(methodWords(inputs, option.variant.methods) === undefined ? [] : [`Done by: ${methodWords(inputs, option.variant.methods)}.`]), ...caveats.map(one => one.words), ...(option.sizeCaution === true ? [sizeCautionWords(CERTIFIED_SIZE)] : []), ...longest(inputs, option)],
    buys: option.metrics.flatMap(({ id, value }) => (id.startsWith('bought:') && value > 0 ? [id.slice('bought:'.length)] : [])),
    rows: option.status.word === 'validated feasible' ? rowsOf(option.rows) : [], held: JSON.parse(JSON.stringify(option)) as Held,
  }
}

/** How many seconds a search may still take to answer once its own are over; then its program is ended. */
export const MARGIN = 3

/** `began`: told the process of every program it starts, one after the other: at most one runs. */
export const solverForEngine = (began: (process: number) => void = () => {}) => {
  const pool = createSolverPool({ deadlineMarginMs: MARGIN * 1000, began }), solver = createRealSolver(pool), by = { kind: 'service' } as const, never = new AbortController().signal
  /** The engine gives a new number for no change: it hands over earlier options only where the schedule is as it was. */
  const REVISION = 1
  return {
    atWork: (given: unknown) => atWorkOf(read(planInputsSchema, given)),
    check: (given: unknown) => {
      const inputs = read(planInputsSchema, given), at = inputs.settings.dataDate ?? new Date(0).toISOString()
      const plan: Plan = { id: '00000000-0000-4000-8000-000000000000', workspaceId: 'schedule' as Plan['workspaceId'], revision: REVISION, createdAt: at, updatedAt: at, inputs, options: null, baselines: [], changes: [], droppedChanges: 0 }
      return readiness(plan, { staleOptions: [], now: at }).filter(item => !NOT_ASKED.has(item.code)).map(item => ({ about: item.about, why: readinessText(item, inputs), stops: item.blocks }))
    },
    workOut: async (asked: { readonly inputs: unknown; readonly seconds: number; readonly variants?: readonly unknown[]; readonly beside: boolean; readonly before: readonly unknown[]; readonly worked?: string }) => {
      const inputs = read(planInputsSchema, asked.inputs), before = asked.before.map(one => read(optionSchema, one))
      // Not beside: the schedule as it stands, once for each way through it, comes before what is tried with it. All of it shares the seconds.
      const own = (asked.variants ?? []) as readonly Variant[], plain = asked.beside ? [] : methodCombinations(inputs).map((methods): Variant => ({ label: (methodLabel(inputs, methods) || AS_IT_STANDS).slice(0, 160), methods }))
      const variants = [...plain, ...own], found = variantsOf(inputs, { variants }), plans = found.reduce((sum, one) => sum + one.combos.length, 0)
      if (plans > MAX_SUB_SOLVES) throw new Error(`${plans} plans would have to be worked out at once, one for each way and each try, and ${MAX_SUB_SOLVES} can be`)
      const answers = new Map(found.slice(plain.length).map(({ key }, i) => [key, i]))
      const set = await solver.generate({
        inputs, inputsRevision: REVISION, seconds: asked.seconds, by, at: inputs.settings.dataDate!, signal: never, stored: before.length === 0 ? null : { at: asked.worked ?? inputs.settings.dataDate!, by, options: before },
        variants, ...(asked.beside ? { keep: true as const } : {}),
      })
      return { options: set.options.map(option => {
        const answered = answers.get(option.key)
        // A try that was there before and is as good stays; it is called as it is now.
        return { ...toldOf(inputs, option), ...(answered === undefined ? {} : { answers: answered, ...(asked.beside ? {} : { label: own[answered]!.label ?? option.label }) }) }
      }), ...(set.recommended === undefined ? {} : { best: set.recommended }) }
    },
    explain: async (asked: { readonly inputs: unknown; readonly held: unknown; readonly ask: keyof typeof QUESTIONS; readonly task?: string }) =>
      (await solver.explain({ inputs: read(planInputsSchema, asked.inputs), option: read(optionSchema, asked.held), ask: QUESTIONS[asked.ask], job: asked.task, cursor: undefined })).lines,
    retime: async (asked: { readonly inputs: unknown; readonly held: unknown }) => {
      const inputs = read(planInputsSchema, asked.inputs), found = await pool.preview(inputs, read(optionSchema, asked.held))
      return { rows: rowsOf([...found.rows]), breaks: [
        ...found.violations.map(one => one.words ?? `${one.code.replaceAll('_', ' ')}: ${one.about.map(key => nameOf(inputs, key)).join(', ')}`),
        ...(found.unplaced === undefined ? [] : [`${nameOf(inputs, found.unplaced.job)} has no hour left in which it can be done.`]),
      ] }
    },
    end: () => pool.shutdown(),
  }
}
