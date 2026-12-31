// Who holds a role, as far as the roles of this agent see it, and whether one of them may let another go from it (53). All of it is what
// the looks tell: a role that none of them sees has no holders here, and the list of the roles says only whether it may be taken.
import { type Answer, type RoleForm, readDefinitionName } from '@leitbild/scenario'
import type { Held, Watch } from '@leitbild/view'
import { roleFor } from './shown.ts'

/** A role as the list of a look with no role tells it (86). `may`: this agent may take it, and there is room. */
export type Role = { readonly name: string; readonly of: string; readonly for: string; readonly most: number | undefined; readonly may: boolean }
export const rolesFrom = (answer: Answer): readonly Role[] => {
  const list = (answer.done && Array.isArray(answer.seen) ? answer.seen : []) as unknown as readonly { readonly name: string; readonly of: string; readonly role: RoleForm; readonly 'may be changed'?: readonly string[] }[]
  return list.map(({ name, of, role, 'may be changed': may }) => ({ name, of, for: (role.for ?? []).join(', '), most: role['at most'] ?? undefined, may: may?.includes('take') === true }))
}

export type Holders = {
  /** Whether a role of this agent sees it, and so who has it. */
  readonly seen: boolean
  readonly by: readonly string[]
  /** Those from whom nothing has come from it for a while. That is only said: it lets nobody go. */
  readonly away: readonly string[]
  /** No more may have it at once: to request "take" would be refused. */
  readonly full: boolean
  /** Those that this agent may send out. Never an engine: the one that has a role needs it, as a guide does. */
  readonly out: readonly string[]
}
/** `me`: this agent, as a role says who has taken it. */
export const holdersOf = (role: string, all: ReadonlyMap<string, Held>, watches: readonly Watch[], me?: string): Holders => {
  const form = all.get(role)?.role, by = form?.['taken by'] ?? [], may = roleFor(watches, role, 'leave') !== undefined
  return { seen: form !== undefined, by, away: form?.away ?? [], full: by.length >= (form?.['at most'] ?? Infinity), out: may ? by.filter(who => who !== me && !who.startsWith('engine ')) : [] }
}
/** What the page offers at a role this agent has not. The list is no open look, so what a role of this agent sees goes before it. Who opens
 *  the page is a person (83): a role that is for persons and may not be taken is full, or they are not let in to it. Only where it is seen that is known: else it is
 *  not free for them, and no more is said. One that any number may have is never full. */
export const offered = ({ for: whom, may, most }: Role, its?: Holders): 'take' | 'full' | 'not free' | undefined => {
  if (!may && !whom.split(', ').includes('person')) return undefined
  if (its?.seen === true && its.full) return 'full'
  return may || (its?.seen === true && most !== undefined) ? 'take' : 'not free'
}
/** Whether an AI may be asked into a role here. Not the place of the assistant: that one is spoken with beside the session, and whoever were asked
 *  into its place could be read nowhere. */
export const isForAskedIn = ({ of, for: whom }: Role): boolean => whom.split(', ').includes('ai') && readDefinitionName(of)?.name !== 'people/assistant'
/** Whether there may be room in a role for another than this agent, `has`: this agent has it. Only what is known to be full is left out. */
export const roomForAnother = (role: Role, has: boolean, its?: Holders): boolean =>
  its?.seen === true ? !its.full : has ? role.most !== 1 : offered(role) !== 'not free'
