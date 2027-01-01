// What an engine's code is given, and what it gives (21 to 40). This file is the whole face an author of an engine writes against.
//
// An engine is a component whose definition names code on the server (21). The code moves components: it computes their variables
// and carries out their actions (22). The session calls it: start, compute up to this time, carry out this action, give all you
// carry, end. Every call is waited for, so the code may have an inner step of its own and may be another program (32).
// The code changes nothing by itself: what it gives, the session writes into its copy.

import { type Data, type Named, saidOf } from './data.ts'
import type { At, Line, Use } from './form.ts'
import type { SortOf } from './spec.ts'

/** Now, or when a promise is kept: the session waits. */
export type Later<T> = T | Promise<T>
/** Variables by the full name of the component they are of, and under it by their own names. */
export type Variables = Named<Named<Data>>

/** A component as an engine reads it: properties, parameters, and variables as they were before this computing (29, 34).
 *  A name in a parameter is a full name here, with `.variable` where it says one: an engine never reads a name from somewhere. */
export type ReadComponent = {
  /** The definition it is of, with its number: `pwr/pump#3`. */
  readonly of: string
  /** The names, with no numbers, of its definition and of every definition that one is of: tell what it is by these (7). */
  readonly ofs: readonly string[]
  /** Where it is put. Where an engine has moved it to is the variable `at` (12). */
  readonly at?: At
  /** Where it is, counted from "/" (102). Left out: neither it nor a scenario around it says where. */
  readonly where?: At
  readonly properties: Named<Data>
  readonly parameters: Named<Data>
  readonly variables: Named<Data>
  /** The sort of each variable its definition has, set or not: `variables` alone does not tell one that is not set from one that is
   *  not there. The same data for every component of a definition. One that is for the engine alone is left out (39). */
  readonly sorts: Named<SortOf>
  /** The full names of the components it is connected with (13). */
  readonly connected: readonly string[]
  /** The full names of the components it contains. */
  readonly contains: readonly string[]
  /** The names of the actions it offers of its own. */
  readonly actions: readonly string[]
  /** Of a role: whether it is taken. An engine is not told by whom. */
  readonly taken?: boolean
}
/** A request as an engine is told it: of which component, the action, what was sent, with full names in it, and the role it came
 *  from, never the agent (29). `tried` is said only to the engine that carries it out: it answers as it would, and changes nothing. */
export type Requested = {
  /** `with`: what was sent, and for what was not, the `is` that the definition says of it. */
  readonly component: string; readonly action: string; readonly with: Named<Data>; readonly from?: string; readonly tried?: true
  /** What was sent to say where, by its name in `with`: the same place, counted from "/" (102). */
  readonly where?: Named<At>
  /** The levers in `with` that nobody holds any more: they stand there as where they spring to (105). What is left out of `with` stays as it is. */
  readonly 'let go'?: readonly string[]
  /** Beside `let go`: whoever held them did not let go themself, but is gone, was not heard of in time, or has the role no more. An engine whose machine would be worse
   *  off with a lever where it springs to, as one that a brake holds on a slope, leaves that lever where it is. */
  readonly gone?: true
}

/** What an engine may read, and no more (29, 30). It is the same when the engine starts, computes and carries out an action. */
export type Read = {
  /** The full name of the engine itself. */
  readonly engine: string
  /** The full names of the components it moves now (24). */
  readonly moves: readonly string[]
  /** The time up to which it has computed. When it starts: the time it starts at. */
  readonly computedTo: number
  /** The day and hour that time 0 stands for, as the scenario says it. Left out: the scenario has no day. */
  readonly date?: string
  /** A component by its full name: the engine itself, what is in the scenario the engine is in, what is connected to it or to a
   *  component it moves, and what a role it has taken may see. Undefined: not there, or not for it to read. While they are as they
   *  were, `variables` of what it moves and `parameters` are the same data as at the last computing: compare them with `===`. */
  component(name: string): ReadComponent | undefined
  /** What was requested since it last computed, of the components it may read, in the order it was carried out, each with
   *  whether it was done, and with what an action told that only tells (101). What was only tried is left out, and so is what this
   *  engine carried out itself, but for a request that was held open: it is here once it has ended, with its last data (105).
   *  `why`: why it was refused, in the words of the answer, and only of a request that this engine itself made: an answer is for whoever sent it.
   *  Nothing older is ever read: what an engine needs later it holds in variables, or carries until `carries` is called (30). */
  readonly requested: readonly (Requested & { readonly done: boolean; readonly why?: string; readonly tells?: Data })[]
  /** The full names of the roles this engine has taken now (31). */
  readonly roles: readonly string[]
  /** The lines it wrote, of a log or of variables of its own, as the session holds them (65). The list holds until the engine computes next. */
  readonly written: readonly Line[]
  /** The names of the files its definition names under `engine`, in that order. */
  readonly files: readonly string[]
  /** One of the files its definition names under `engine`, by the name it has there. It reads those and no others: for any
   *  other name this fails, and code that fails has refused. Of a list it reads the files too, each by the folder of the list and
   *  its name there. `from`, `to`: only from one byte up to and without another; past the end of the file this fails. */
  file(name: string, from?: number, to?: number): Promise<Uint8Array>
  /** The program its definition names under `engine`; left out: it names none. The first call starts it, once for this engine, and
   *  every call gives the same one. `which`: the file of the list to run; `sent`: what is written behind its name when it starts. It
   *  runs in the folder it lies in. Where it is not there the engine stands and says so, unless the code says something else.
   *  Its `file` is the name the definition names it by, known before it starts, for an engine that has none to run on this server. */
  readonly program?: ((which?: string, sent?: readonly string[]) => Promise<Program>) & {
    readonly file: string
    /** One of the files that the list of the program says, whole, by the name it has there, as `which`. The program need not run. It fails,
     *  in words that say why, where the list does not say it, where it is not there as the list says, and where it is too large. */
    readonly read: (name: string) => Promise<Uint8Array>
  }
}
/** Another program that does an engine's work (32). It has no `end`: it ends with its engine, whose own `end` may send it a last word.
 *  One that ends before, or says nothing for as long as an engine has, makes the engine stand (37). Send first, and then read until the
 *  answer is whole: in a worker nothing else of the engine's code runs while it waits, no timer and no other reader. */
export type Program = {
  /** The name the definition names it by. */
  readonly file: string
  /** Writes to its input. Kept when it is taken. */
  readonly send: (bytes: Uint8Array) => Promise<void>
  /** What it says next, as it comes; undefined once it has ended. Where one word of it ends and the next begins is the code's to know. */
  readonly next: () => Promise<Uint8Array | undefined>
}

/** An engine's refusal: why, and what can be done instead. */
export type Refusal = { readonly done: false; readonly why: string; readonly instead?: string }
/** What an engine requests, as an agent does (31): `take` of a role in the scenario it is in, and from that role what the role may. */
export type EngineRequest = { readonly from?: string; readonly component: string; readonly action: string; readonly with?: Named<Data> }

/** What an engine gives when it has computed. Everything may be left out. */
export type Computed = {
  /** Variables of itself and of the components it moves, and of no others (27): those that are now otherwise. */
  readonly variables?: Variables
  /** Components it takes into itself, each by its name in it and as a use (28): `lamp`, or `lamps/left` where it moves `lamps`. */
  readonly takesIn?: Named<Use>
  /** Components it takes out of itself, by full name: only components it moves (28). */
  readonly takesOut?: readonly string[]
  readonly requests?: readonly EngineRequest[]
  /** What is to be written now, by the full name of the component, its variables: a log writes those of what it reads, any other
   *  engine variables of its own. The session makes a line of each and
   *  numbers it (65). The time of the line is the time the variables are of: `read.computedTo`. */
  readonly writes?: Variables
  /** The lines it wrote from before this time are let go. */
  readonly cuts?: number
  /** Requests it said it would carry out later, and now refuses (100): the newest such request of this component, action,
   *  role and what was sent. */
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
   *  nothing is changed (36). Or the engine requested something as it carried out a request of a person or an AI: that was answered, and
   *  stands under `read.requested`. While the time runs, a refusal or a failure lets the engine stand (37). */
  compute(to: number, read: Read): Later<Computed | Refusal>
  /** Carry out an action of a component it moves, or of itself (95). Tried, it answers as it would and changes nothing (103).
   *  A failure is a refusal (36). Where it refuses or fails, what it carries in its code is as it was: the session gives back the
   *  variables, and has no call to undo the rest. Left out: every such request is refused. */
  carryOut?(request: Requested, read: Read): Later<CarriedOut | Refusal>
  /** Give all it carries in its code beyond the variables the session has: before the session keeps or rests, and before the engine
   *  is taken out, set anew or gets another name (39). It gives variables of its components and of itself; one that its definition
   *  says is `for` the engine only this engine reads. Left out: it carries nothing more. */
  carries?(read: Read): Later<Variables>
  /** The session ends, or the engine is taken out: let go of whatever it has outside, such as another program. */
  end?(): Later<void>
}
/** The code a definition names under `engine` (21). The session calls it once for each engine of that code, when the engine
 *  starts: on what its definition and its scenario say, or on the variables it left when it was kept, and then it goes on as it
 *  was (40). It gives the engine, or refuses what it is started on: then the engine stands and says why (37). */
export type EngineCode = ((read: Read) => Later<Engine | Refusal>) & {
  /** Reads the code where the server has not read it yet, and says whether it did. The session calls this before it starts an engine with
   *  it: while the code is read others have their turn, and the engine begins once it is this session's again. Where the code cannot be read
   *  the call above says why. */
  readonly loads?: () => Later<boolean>
}

export const isRefusal = (x: object): x is Refusal => 'done' in x && x.done === false

/** From which byte to which a file of this size is read: what is not in it is refused, and not cut short. */
export const partOf = (file: string, size: number, from = 0, to = size): readonly [from: number, to: number] => {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to > size)
    throw new Error(`the file "${file}" has ${size} bytes, and none from ${from} to ${to}`)
  return [from, to]
}

/** A made-up read, to try an engine's code alone, with no session: components by full name; what is left out of one is empty.
 *  The engine moves every component given but itself, unless `more` says which. Write every name in it full. */
type ReadMore = Partial<Pick<Read, 'moves' | 'computedTo' | 'requested' | 'roles' | 'written' | 'date' | 'program'>> & { readonly files?: Named<Uint8Array> }
export const readOf = (engine: string, components: Named<Partial<ReadComponent>>, { files = {}, ...more }: ReadMore = {}): Read => ({
  engine, roles: [], written: [], requested: [], computedTo: 0, moves: Object.keys(components).filter(name => name !== engine), ...more, files: Object.keys(files),
  file: async (name, from, to) => {
    const bytes = saidOf(files, name)
    if (bytes === undefined) throw new Error(`its definition names no file "${name}"`)
    return bytes.slice(...partOf(name, bytes.length, from, to))
  },
  component: name => {
    const given = saidOf(components, name)
    if (given === undefined) return undefined
    const ofs = given.of === undefined ? [] : [given.of.split('#')[0]!]
    return { of: '', ofs, properties: {}, parameters: {}, variables: {}, sorts: {}, connected: [], contains: [], actions: [], ...given }
  },
})
