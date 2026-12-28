// The one way from this engine to a solver: what it is given, and what it gives. The engine says a schedule in the form the solver
// reads (`Inputs`), under keys made of the names of the components, and is told every option in words and hours. What of an option
// only the solver reads is held as it came, and is given back when the option is asked about.
import type { Data, Later, Named } from '@leitbild/scenario'

export type Source = { readonly by: 'planner' | 'assumption' | 'reference'; readonly note?: string }
export type Hours = { readonly value: number; readonly unit: 'h' }
export type Period = { readonly start: string; readonly end: string }
export type Way = { readonly choice: string; readonly option: string }
export type Need = { readonly anyOf: readonly string[]; readonly amount: number; readonly handover: boolean }
export type Job = {
  readonly key: string; readonly title: string; readonly kind: 'tag-out' | 'work' | 'test'; readonly equipment: readonly string[]; readonly isolation: 'inside' | 'none'
  readonly duration: Hours & { readonly calendar: 'working' | 'elapsed'; readonly range?: { readonly low: number; readonly high: number }; readonly origin: Source }
  readonly durationWith: readonly never[]; readonly minimum?: Hours & { readonly words: string }
  readonly needs: readonly Need[]; readonly continuous: boolean; readonly method?: Way
  readonly notBefore?: { readonly at: string; readonly words: string; readonly source: Source }; readonly target?: { readonly finishBy: string; readonly words: string }
  readonly checks: readonly never[]; readonly lock?: { readonly start: string }; readonly tags: readonly string[]
}
export type Longest = { readonly kind: 'span-limit'; readonly key: string; readonly group: string; readonly limit: Hours; readonly singleEntry: boolean; readonly words: string; readonly source: Source }
export type Due = { readonly kind: 'due'; readonly key: string; readonly job: string; readonly finishBy: string; readonly words: string; readonly source: Source }
export type Rule = Longest | Due
  | { readonly kind: 'protected'; readonly key: string; readonly equipment: readonly string[]; readonly words: string; readonly source: Source }
  | { readonly kind: 'keep-in-service'; readonly key: string; readonly members: readonly ({ readonly equipment: string } | { readonly resource: string })[]; readonly atLeast: number; readonly during?: Period; readonly words: string; readonly source: Source }
export type Metric = 'span-over' | 'finish' | 'extra-cost' | 'unavailable-hours' | 'lateness'
type Amount = { readonly value: number; readonly unit: string }
/** A schedule as the solver reads it. An hour is a text with its day, in UTC. */
export type Inputs = {
  readonly settings: { readonly title: string; readonly timeZone: string; readonly window: Period; readonly dataDate: string; readonly grid: '30s' | '30min'; readonly currency: string; readonly scene: null }
  readonly equipment: readonly { readonly key: string; readonly label: string; readonly supportedBy: readonly string[]; readonly group?: string; readonly function?: string }[]
  readonly groups: readonly { readonly key: string; readonly label: string }[]
  readonly calendars: readonly { readonly key: string; readonly label: string; readonly weekly: readonly Data[]; readonly periods: readonly Period[]; readonly except: readonly Period[]; readonly source: Source }[]
  readonly resources: readonly { readonly key: string; readonly label: string; readonly kind: 'crew' | 'tool'; readonly count: number; readonly crewSize?: number; readonly calendar: string; readonly attributes: readonly never[]; readonly maxJobs?: number; readonly source: Source }[]
  readonly purchases: readonly {
    readonly key: string; readonly label: string; readonly resource: string; readonly adds: { readonly calendar: string } | { readonly periods: readonly Period[] }; readonly replaces: readonly Period[]
    readonly price: { readonly once?: number; readonly perPersonHour?: number; readonly perPeriodUsed?: number }
    readonly orderBy?: string; readonly ordered?: { readonly at: string; readonly by: { readonly kind: 'human' } }; readonly allowed: boolean
  }[]
  readonly methods: readonly { readonly key: string; readonly label: string; readonly options: readonly { readonly key: string; readonly label: string; readonly fixedCost: number; readonly words?: string; readonly caveats?: readonly { readonly label: string; readonly words: string }[] }[] }[]
  readonly jobs: readonly Job[]
  readonly links: readonly { readonly from: string; readonly to: string; readonly type: 'FS' | 'SS' | 'FF'; readonly lag: Hours; readonly method?: Way }[]
  readonly rules: readonly Rule[]
  readonly goals: readonly { readonly metric: Metric; readonly scope?: { readonly groups?: readonly string[]; readonly tags?: readonly string[] }; readonly threshold?: Amount; readonly tolerance: Amount }[]
  readonly world: { readonly refreshedAt: null; readonly facts: readonly never[] }
}

/** What stands in the way of a schedule, or what whoever plans should know. `stops`: with it nothing can be worked out. */
export type Problem = { readonly about: readonly string[]; readonly why: string; readonly stops: boolean }
/** `hours`: whom it is done with from when to when, and whether those hours were bought. */
export type Row = { readonly task: string; readonly starts: string; readonly finishes: string; readonly by: readonly string[]; readonly spare: number
  readonly hours: readonly { readonly by: string; readonly from: string; readonly to: string; readonly bought: boolean }[] }
/** One way through the schedule, as the solver tells it. `held` is the solver's own: the engine only gives it back. */
export type Option = {
  readonly key: string; readonly label: string; readonly is: 'fits' | 'cannot be done' | 'not found' | 'not worked out'; readonly says: string; readonly notes: readonly string[]
  readonly cost: number; readonly buys: readonly string[]; readonly rows: readonly Row[]; readonly held: Named<Data>
  /** Which of the `variants` it answers. Not set: the schedule as it stands, or what was worked out before. */
  readonly answers?: number
}
/** One thing tried beside the schedule as it stands: only these are bought, only so it is done, one rule more, one goal first. */
export type WhatIf = {
  readonly label: string; readonly methods?: readonly Way[]; readonly buy?: readonly string[]; readonly also?: readonly [Longest | Due]
  readonly lead?: { readonly goal: number } | { readonly group: string }
}
/** `before`: what was worked out before, to begin from. `beside`: only `variants` are worked out, and come beside those before; else the
 *  schedule as it stands is, and `variants` with it. */
export type Asked = { readonly inputs: Inputs; readonly seconds: number; readonly variants?: readonly WhatIf[]; readonly beside: boolean; readonly before: readonly Named<Data>[]; readonly worked?: string }
export type Worked = { readonly options: readonly Option[]; readonly best?: string }
export type Question = 'why it starts then' | 'what sets the finish' | 'why it cannot be done'
/** An option timed anew with the same order and the same crews, and what it then breaks. */
export type Retimed = { readonly rows: readonly Row[]; readonly breaks: readonly string[] }
export type Solver = {
  /** When each crew and tool is at work while the schedule lasts, with nothing bought. */
  atWork(inputs: Inputs): readonly { readonly by: string; readonly hours: readonly Period[] }[]
  /** Fails where a schedule is not in its form, and says why. */
  check(inputs: Inputs): readonly Problem[]
  workOut(asked: Asked): Promise<Worked>
  explain(asked: { readonly inputs: Inputs; readonly held: Named<Data>; readonly ask: Question; readonly task?: string }): Promise<readonly string[]>
  retime(asked: { readonly inputs: Inputs; readonly held: Named<Data> }): Promise<Retimed>
  end(): Later<void>
}
