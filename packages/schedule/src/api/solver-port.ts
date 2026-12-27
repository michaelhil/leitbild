// The port of the solver: what is asked of it and what it answers. wiring.ts puts the real solver behind it.
import type { z } from 'zod'
import type { FinishCause } from '../plan/buys.ts'
import type { StoredActor } from '../plan/edits.ts'
import type { CertifiedSize, Plan, PlanInputs } from '../plan/schema.ts'
import type { Grid } from '../time/units.ts'
import type { explainInputSchema, explainResultSchema, generateInputSchema } from './contract.ts'

type Option = NonNullable<Plan['options']>['options'][number]
type OptionSet = NonNullable<Plan['options']>
type DatedRow = Option['rows'][number]
export type ExplainResult = z.infer<typeof explainResultSchema>
export type GenerateVariant = NonNullable<z.infer<typeof generateInputSchema>['variants']>[number]
/** The explain asks the solver answers; recommended and versus are answered here from stored options. */
export type SolverAsk = Exclude<z.infer<typeof explainInputSchema>['ask'], 'recommended' | 'versus'>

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
