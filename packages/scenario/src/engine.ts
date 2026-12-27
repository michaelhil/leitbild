// What an engine's code is given, and what it gives (21 to 40). This file is the whole face an author of an engine writes against.
//
// An engine is a component whose definition names code on the server (21). The code moves components: it computes their variables
// and carries out their actions (22). The session calls it: start, compute up to this time, carry out this action, give all you
// carry, end. Every call is waited for, so the code may have an inner step of its own and may be another program (32).
// The code changes nothing by itself: what it gives, the session writes into its copy.

import type { Data, Named } from './data.ts'
import type { At, Use } from './form.ts'

/** Now, or when a promise is kept: the session waits. */
export type Later<T> = T | Promise<T>
/** Variables by the full name of the component they are of, and under it by their own names. */
export type Variables = Named<Named<Data>>

/** A component as an engine reads it: parameters, and variables as they were before this computing (29, 34). */
export type ReadComponent = {
  /** The definition it is of, with its number: `pwr/pump#3`. */
  readonly of: string
  /** Where it is put. Where an engine has moved it to is the variable `at` (12). */
  readonly at?: At
  readonly parameters: Named<Data>
  readonly variables: Named<Data>
  /** The full names of the components it is connected with (13). */
  readonly connected: readonly string[]
  /** The full names of the components it contains. */
  readonly contains: readonly string[]
  /** Of a role: whether it is taken. An engine is not told by whom. */
  readonly taken?: boolean
}
/** A request as an engine is told it: of which component, the action, what was sent, and the role it came from, never the agent (29). */
export type Requested = { readonly component: string; readonly action: string; readonly with: Named<Data>; readonly from?: string; readonly tried?: true }

/** What an engine may read, and no more (29, 30). It is the same when the engine starts, computes and carries out an action. */
export type Read = {
  /** The full name of the engine itself. */
  readonly engine: string
  /** The full names of the components it moves now (24). */
  readonly moves: readonly string[]
  /** The time up to which it has computed. When it starts: the time it starts at, or the time it had computed to when it was kept. */
  readonly computedTo: number
  /** A component by its full name: the engine itself, what is in the scenario the engine is in, what is connected to a component
   *  it moves, and what a role it has taken may see. Undefined: not there, or not for it to read. */
  component(name: string): ReadComponent | undefined
  /** What was requested since it last computed, of the components it may read, in the order it was carried out, each with
   *  whether it was done. Nothing older is ever read: what an engine needs later it holds in variables (30). */
  readonly requested: readonly (Requested & { readonly done: boolean })[]
  /** One of the files its definition names under `engine`, by the name it has there. It reads those and no others: for any
   *  other name this fails, and code that fails has refused. */
  file(name: string): Promise<Uint8Array>
}

/** An engine's refusal: why, and what can be done instead. */
export type Refusal = { readonly done: false; readonly why: string; readonly instead?: string }
/** What an engine requests, as an agent does (31): `take` of a role in the scenario it is in, and from that role what the role may. */
export type EngineRequest = { readonly from?: string; readonly component: string; readonly action: string; readonly with?: Named<Data> }

/** What an engine gives when it has computed. Everything may be left out. */
export type Computed = {
  /** Variables of itself and of the components it moves, and of no others (27): those that are now otherwise. */
  readonly variables?: Variables
  /** Components it takes into itself, each by a name of one part and as a use (28). */
  readonly takesIn?: Named<Use>
  /** Components it takes out of itself, by full name: only components it moves (28). */
  readonly takesOut?: readonly string[]
  readonly requests?: readonly EngineRequest[]
  /** Requests it said it would carry out later, and now refuses (100). */
  readonly refuses?: readonly (Requested & Refusal)[]
}
/** What an engine gives when it has carried out an action (95, 97). */
export type CarriedOut = Computed & {
  readonly done: true
  /** A text for whoever reads. Left out: the session says what is now so. */
  readonly told?: string
  /** The data of an action that only tells (101). Such an action changes nothing. */
  readonly tells?: Data
  /** Where it carries the request out later: the time from which it will be so (100). Left out: it is so now. */
  readonly time?: number
}

/** The code of one engine in one session, from when it starts until it ends. */
export type Engine = {
  /** Compute up to this time (32). Where `to` is `read.computedTo`, no time has passed: the session has changed the engine's
   *  components, or is about to keep, rest or end (35); a refusal then says that the engine cannot go on with the change, and
   *  nothing is changed (36). While the time runs, a refusal or a failure lets the engine stand (37). */
  compute(to: number, read: Read): Later<Computed | Refusal>
  /** Carry out an action of a component it moves, or of itself (95). Tried, it answers as it would and changes nothing (103).
   *  A failure is a refusal (36). Left out: every such request is refused. */
  carryOut?(request: Requested, read: Read): Later<CarriedOut | Refusal>
  /** Give all it carries beyond the variables the session has, before the session keeps or rests (39): variables of its
   *  components and of itself; one of its own may be data that only this engine reads. Left out: it carries nothing more. */
  carries?(read: Read): Later<Variables>
  /** The session ends, or the engine is taken out: let go of whatever it has outside, such as another program. */
  end?(): Later<void>
}
/** The code a definition names under `engine` (21). The session calls it once for each engine of that code, when the engine
 *  starts: on what its definition and its scenario say, or on the variables it left when it was kept, and then it goes on as it
 *  was (40). It gives the engine, or refuses what it is started on: then the engine stands and says why (37). */
export type EngineCode = (read: Read) => Later<Engine | Refusal>

export const isRefusal = (x: object): x is Refusal => 'done' in x && x.done === false

/** A made-up read, to try an engine's code alone, with no session: components by full name; what is left out of one is empty.
 *  The engine moves every component given but itself, unless `more` says which. */
export const readOf = (engine: string, components: Named<Partial<ReadComponent>>, more: Partial<Pick<Read, 'moves' | 'computedTo' | 'requested'>> & { readonly files?: Named<Uint8Array> } = {}): Read => ({
  engine, moves: more.moves ?? Object.keys(components).filter(name => name !== engine), computedTo: more.computedTo ?? 0, requested: more.requested ?? [],
  file: async name => more.files?.[name] ?? Promise.reject(new Error(`its definition names no file "${name}"`)),
  component: name => { const given = components[name]; return given === undefined ? undefined : { of: '', parameters: {}, variables: {}, connected: [], contains: [], ...given } },
})
