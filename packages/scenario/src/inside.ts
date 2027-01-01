// What a session holds while it runs: its copy, its lines, its time, and what waits (56). Every file that carries something out is
// given this. When the session rests, all of it goes, and is made again from what was written (78).

import type { Copy } from './copy.ts'
import type { Computed, EngineRequest, Requested } from './engine.ts'
import type { Data, Named } from './data.ts'
import { type Answer, type Limits, type Line, type SessionForm, type UnderRelease, type Use, type WhenLeft } from './form.ts'
import type { Given, RequestSent, Told } from './given.ts'
import type { LogLines } from './lines.ts'
import { readAgent } from './names.ts'
import type { Undone } from './undone.ts'
import type { Reader, Who } from './whole.ts'

/** A request as engines read it, with the number of its line and the engine that carried it out, which has read it (35). `refused`: why, for
 *  the agent that sent it and for no other. */
export type Heard = Requested & { readonly n: number; readonly done: boolean; readonly tells?: Data; readonly carriedBy?: string
  readonly refused?: { readonly by: string; readonly why: string } }
/** What an engine gave, of which lines, later refusals and requests are carried out only once the change is settled. */
export type Later = { readonly engine: string; readonly time: number; readonly gave: Computed }
/** `before`: what was last told, by full name. */
export type OpenLook = {
  readonly who: Who; readonly role: string; readonly component: string; readonly told: Told; before: ReadonlyMap<string, ToldOnce>;
  n: number; time: number; readonly text: boolean
  /** The number of the first line it may have been told, and what was undone when it was told last. */
  readonly first: number; undone: Undone
  /** Opened in this turn: its first answer is not given yet. */
  isNew: boolean
}
/** One component as it was told: from which copy of it, and what. */
export type ToldOnce = { readonly here: unknown; readonly shape: number; readonly use: Use }
/** What carrying out a request gave beside its answer: where a link passed it on to, as which request, and which engine did it. */
export type CarriedOut = { readonly answer: Answer; readonly through?: string; readonly request?: Requested; readonly carriedBy?: string }
/** Where each lever stands that one open request holds. `moved`: the count of the change that put it there, so that of two the newer is known. */
export type Levers = Named<{ readonly is: Data; readonly moved: number }>
/** The levers one open request holds: of which component and action, at the end of the links, and where each springs to. */
export type Hold = { readonly component: string; readonly action: string; readonly springs: Named<Data>; readonly levers: Levers }
/** The latest that was sent with it and carried out. `until`: the real seconds of the session at which it ends, unless it is sent again, which is `seconds`
 *  after it was last sent. `off`: called when it has ended: nobody waits any more for whoever sent it to be gone. */
export type OpenRequest = { readonly who: Who; readonly sent: RequestSent & { readonly from: string }; readonly done: CarriedOut; hold?: Hold | undefined
  until: number; seconds: number; off?: (() => void) | undefined }
export type Inside = {
  readonly given: Given; readonly name: string; readonly reader: Reader; readonly copy: Copy; readonly logs: LogLines
  readonly startedBy: string
  /** What stands under `session` of "/", as set since; without the time and the speed. */
  says: SessionForm
  limits: Limits
  time: number; speed: number
  /** How fast the time runs in fact (33). */
  runsAt: number
  /** The number of the last line, and of the first this session wrote. */
  count: number; firstLine: number
  lines: Line[]
  /** The lines of requests that stayed open and ended because nothing came for so many seconds: whoever sends one again is told that. */
  readonly ranOut: WeakMap<Line, number>
  /** The bytes of all of them, as they are written. */
  linesHave: number
  /** Under which release which lines were written, the earliest first. */
  readonly releases: readonly UnderRelease[]
  /** Which of all lines, those of the logs too, do not count now. */
  undone: Undone
  heard: Heard[]
  /** The requests an engine said it carries out later, as it was told them: it may still refuse them (100). */
  carriedOut: { readonly n: number; readonly action: string; readonly with: Named<Data> }[]
  later: Later[]
  /** Where the session kept itself, the earliest first: the definition, its time, and what engines had said by then they carry out later. `left`: the
   *  session was set back over it since; it goes forward again to the last of these until it next keeps itself (76). */
  goesBackTo: { readonly name: string; readonly time: number; readonly left: boolean; readonly carriedOut: Inside['carriedOut'] }[]
  /** The time at which it last kept itself, or went on: from there on the next is counted. */
  keptAt: number
  waiting: (readonly [engine: string, request: EngineRequest])[]
  readonly openLooks: Set<OpenLook>
  readonly openRequests: Map<string, OpenRequest>
  /** Levers that nobody holds any more and that have not gone back yet, with the role they were held from, and whether whoever held them let go or is gone; and
   *  how often a lever was moved. */
  readonly loose: { readonly hold: Hold; readonly from: string; readonly isGone: boolean }[]
  moves: number
  /** How a role was lost since open looks were last told, by role and agent: who sent `leave`, and from which role; or after how many
   *  seconds in which nothing came; or because its right to it ended. */
  readonly lost: Map<string, { readonly by: string; readonly from?: string } | { readonly after: number } | { readonly may: true }>
  /** While engines compute, or one carries out an action, the copy is as it was before. `looks`: called when that begins (92). */
  isComputing: boolean
  looks?: () => void
  /** Real seconds that passed, the seconds since an agent came, and when each agent last came from each role. */
  real: number; left: number
  readonly lastFrom: Map<string, number>
  readonly sent: Map<string, readonly number[]>
  /** The real time since which it has worked without letting whatever else the program has to do have its turn. Where it starts or wakes, others go on before its first engine too. */
  since: number
}
/** For so many real seconds a session works at a stretch. */
const AT_A_STRETCH = 0.1
/** Called between two engines, and between two requests of engines: where the session has worked for long enough, whatever else the program has to do has its turn. Nothing of
 *  the session goes on meanwhile: what comes to it waits, as it does for an engine that is waited for, and only while engines compute, on a copy that is as it was, are
 *  looks answered (92). */
export const letsOthers = async (on: Inside): Promise<void> => {
  const port = on.given['real time']
  if (port !== undefined && port.now() - on.since > AT_A_STRETCH) await waitsItsTurn(on)
}
/** Whatever else the program has to do has its turn, however long the session has worked: after something it waited for, its turn is over. */
export const waitsItsTurn = async (on: Inside): Promise<void> => {
  const port = on.given['real time']
  if (port === undefined) return
  await new Promise<void>(goesOn => { port.after(0, goesOn) })
  on.since = port.now()
}
/** An agent comes. An engine is none: what it requests keeps no session from resting (78, 82). */
export const comes = (on: Inside, role: string | undefined, by: string): void => {
  if (readAgent(by)?.is !== 'engine') on.left = 0
  if (role !== undefined) on.lastFrom.set(`${role}\n${by}`, on.real)
}
export const whenLeft = (on: Inside): Required<WhenLeft> => ({ it: 'rests', after: 30, ...on.says['when left'] })
