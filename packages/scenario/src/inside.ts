// What a session holds while it runs: its copy, its lines, its time, and what waits (56). Every file that carries something out is
// given this. When the session rests, all of it goes, and is made again from what was written (78).

import type { Copy } from './copy.ts'
import type { EngineRequest, Requested } from './engine.ts'
import type { Data, Named } from './data.ts'
import { type Answer, type Limits, type Line, type SessionForm, type Use } from './form.ts'
import type { Given, Told } from './given.ts'
import type { LogLines } from './lines.ts'
import { readAgent } from './names.ts'
import type { Undone } from './undone.ts'
import type { Reader, Who } from './whole.ts'

/** A request as engines read it, with the number of its line and the engine that carried it out, which has read it (35). */
export type Heard = Requested & { readonly n: number; readonly done: boolean; readonly tells?: Data; readonly carriedBy?: string }
/** What an engine gave that is carried out only once the change is settled: lines, later refusals, requests. */
export type Later = {
  readonly engine: string; readonly time: number; readonly writes: Named<Named<Data>>; readonly cuts?: number
  readonly refuses: readonly (Requested & { readonly why: string; readonly instead?: string })[]; readonly requests: readonly EngineRequest[]
}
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
export type OpenRequest = {
  readonly who: Who; readonly from: string; readonly component: string; readonly action: string; readonly once: string
  with: Named<Data>; answer: Answer; through?: string; request?: Requested
}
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
  /** How a role was lost since open looks were last told, by role and agent: who sent `leave`, and from which role; or after how many
   *  seconds in which nothing came. */
  readonly lost: Map<string, { readonly by: string; readonly from?: string } | { readonly after: number }>
  /** While engines compute, or one carries out an action, the copy is as it was before. `looks`: called when that begins (92). */
  isComputing: boolean
  looks?: () => void
  /** Real seconds that passed, the seconds since an agent came, and when each agent last came from each role. */
  real: number; left: number
  readonly lastFrom: Map<string, number>
  readonly sent: Map<string, readonly number[]>
}
/** An agent comes. An engine is none: what it requests keeps no session from resting (78, 82). */
export const comes = (on: Inside, role: string | undefined, by: string): void => {
  if (readAgent(by)?.is !== 'engine') on.left = 0
  if (role !== undefined) on.lastFrom.set(`${role}\n${by}`, on.real)
}
const WHEN_LEFT = { it: 'rests', after: 30 } as const
export const whenLeft = (on: Inside): { readonly it: 'rests' | 'runs on' | 'ends'; readonly after: number } =>
  ({ it: on.says['when left']?.it ?? WHEN_LEFT.it, after: on.says['when left']?.after ?? WHEN_LEFT.after })
