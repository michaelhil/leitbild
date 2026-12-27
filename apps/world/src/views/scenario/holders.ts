// Who holds a role, as far as the roles of this agent see it, and whether one of them may let another go from it (53). All of it is what
// the looks tell: a role that none of them sees has no holders here, and then only the answer to "take" says whether it is full.
import type { Watch } from '../client.ts'
import type { Held } from '../held.ts'
import { roleFor } from './shown.ts'

export type Holders = {
  readonly by: readonly string[]
  /** No more may have it at once: to request "take" would be refused. */
  readonly full: boolean
  /** Those that this agent may send out. Never an engine: the one that has a role needs it, as a guide does. */
  readonly out: readonly string[]
}
/** `me`: this agent, as a role says who has taken it. */
export const holdersOf = (role: string, all: ReadonlyMap<string, Held>, watches: readonly Watch[], me?: string): Holders => {
  const form = all.get(role)?.role, by = form?.['taken by'] ?? [], may = roleFor(watches, role, 'leave') !== undefined
  return { by, full: by.length >= (form?.['at most'] ?? Infinity), out: may ? by.filter(who => who !== me && !who.startsWith('engine ')) : [] }
}
