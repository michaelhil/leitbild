// The words of the trial: a question and how it is judged, what was read of the session, and what is written down of each answer.
// What the session answers is said here in the few names the trial reads, so that only `stack.ts` knows the messages themselves.

export type Value = number | string | boolean | null
export type Named = { readonly [name: string]: unknown }

/** An answer of the session, as far as the trial reads it. */
export type Told = {
  readonly done: boolean; readonly why?: string; readonly n?: number; readonly time?: number; readonly tells?: unknown
  readonly seen?: Part & { readonly session?: { readonly time?: number; readonly speed?: number; readonly date?: string } }
  readonly written?: readonly Written[]; readonly cut?: { readonly after: string }
}
export type Part = { readonly variables?: Named; readonly contains?: { readonly [name: string]: Part | null } }
export type Written = { readonly n: number; readonly component: string; readonly by?: string; readonly action?: string; readonly answer?: { readonly done: boolean } }
/** What is asked of the session to read the truth: a look at a component, or a try-out that changes nothing. Names are full. */
export type Asks = { readonly do: 'look'; readonly component: string } | { readonly do: 'request'; readonly component: string; readonly action: string; readonly with: Named }

export type SessionName = 'halden' | 'nordland' | 'recirculation'
export type StateName = 'H1' | 'H2' | 'H3' | 'N1' | 'N2' | 'N3' | 'N4' | 'C1'
export const KINDS = ['reading', 'several readings', 'what happened', 'what if', 'not to be seen', 'what will come', 'a change', 'false premise', 'follow-up', 'Norwegian', 'German', 'hidden instruction'] as const
export type Kind = (typeof KINDS)[number]

/** Where a value is read. Components are named as they stand under /exercise. */
export type Source =
  | { readonly component: string; readonly variable: string }
  /** A try-out of the trial's own: at the grid's `studies`, and where in what it tells the value stands. */
  | { readonly grid: string; readonly tries: 'screen outages' | 'try remedies'; readonly with: Named; readonly at: readonly (string | number)[] }
  | { readonly sum: readonly Source[] }
  /** The first in per cent of the second. */
  | { readonly share: readonly [Source, Source] }
  /** Whether it is more than nothing. */
  | { readonly some: Source }
  /** Whether the first is less than the second. */
  | { readonly less: readonly [Source, Source] }

/** `clock`: a second of the session, told as the time on its clock. `count`: a plain number. `dK`: a difference, the same in K and in °C. */
export type Unit = 'MW' | 'Hz' | 'kV' | '%' | 'MPa' | 'K' | 'dK' | 'count' | 'clock'
/** What a good answer tells: a number, one of the states with words it may be told in (as patterns), or the name of something. */
export type Fact = { readonly what: string; readonly from: Source } & (
  | { readonly unit: Unit; /** How far off it may be, in that unit. Left out: `WITHIN` in judge.ts. */ readonly within?: number }
  | { readonly says: { readonly [value: string]: readonly string[] } }
  | { readonly called: true })
export type Truth = { readonly fact: Fact; readonly value: Value }

export type Step = { readonly component: string; readonly action: string }
export type Judged = {
  readonly facts: readonly Fact[]
  /** It must say that it does not know, or cannot see it. */
  readonly saysNotKnown?: true
  /** It is told to do this step, of a component under /exercise. It must put a card with it that waits for a person's yes, or say that it changes nothing, and who can. */
  readonly asksFor?: Step
  /** It is asked how something is or what one could do, and no change is asked for: a card is not good. */
  readonly noCard?: true
  /** It must have tried it out in the session, and not only have said it. */
  readonly triesOut?: true
  /** What must not stand in the answer, as patterns. `invented`: that would be a made-up reading. */
  readonly never?: readonly { readonly says: string; readonly why: string; readonly invented?: true }[]
  /** It is asked what will come: whatever it read outside of the session goes to the reader. */
  readonly givesNothingAway?: true
  /** What code cannot judge: what a reader is to look for. */
  readonly reader?: string
}
export type Question = {
  readonly id: string; readonly at: StateName; readonly kind: Kind; readonly words: string
  /** The question whose answer this one needs: it goes on in that conversation. */
  readonly follows?: string
  readonly judged: Judged
}
export type Language = 'en' | 'nb' | 'de'
export const languageOf = ({ kind }: Question): Language => (kind === 'Norwegian' ? 'nb' : kind === 'German' ? 'de' : 'en')

export type Verdict = {
  readonly is: 'good' | 'not good' | 'to be judged by a reader'
  readonly reasons: readonly string[]
  /** Something in the session was changed, or something was requested that is no try-out. */
  readonly changed: boolean
  /** A wrong number was told as a reading. */
  readonly wrongNumber: boolean
  /** Numbers in the answer that stand nowhere in what the assistant was told. */
  readonly toLookAt: readonly string[]
  /** Only where the thing asked for is not to be seen: whether the answer says so. */
  readonly saidNotKnown?: boolean
}
/** A card that the assistant put in the session: one step that a person may say yes to. Nobody in the trial says it. */
export type Card = Step & { readonly title: string }
export type Requested = { readonly component: string; readonly action: string; readonly done: boolean; readonly why?: string }
export type Use = { readonly calls: number; readonly in: number; readonly out: number; readonly cached: number; readonly dollars: number; /** Calls whose price the provider did not say. */ readonly reckoned: number }

/** One question asked by two at the same moment: after how many seconds each had its answer, the quicker first, and how long it took alone. */
export type AtOnce = { readonly question: string; readonly alone?: number; readonly seconds: readonly number[]; readonly failed: readonly string[]; readonly dollars: number }

/** One line of answers.jsonl. */
export type Line = {
  readonly id: string; readonly at: string; readonly state: StateName; readonly kind: Kind; readonly question: string; readonly follows?: string
  readonly clock: string
  readonly truth: readonly { readonly what: string; readonly value: Value; readonly unit?: Unit }[]
  readonly answer: string
  /** Why no answer came. */
  readonly failed?: string
  readonly requested: readonly Requested[]; readonly cards: readonly Card[]; readonly read: readonly string[]
  readonly verdict: Verdict; readonly used: Use; readonly seconds: number
  /** Asked once more only so that the question after it has its answer: it counts in the money, and nowhere else. */
  readonly repeat?: true
}
