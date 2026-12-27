// The scenarios there are, and the roles in each: worked out from looks at the definitions, so no list of them is written anywhere.

import { type Answer, type Data, type Definition, type Named, type SessionForm, type Use, readDefinitionName, useOver } from '@leitbild/scenario'
import type { Messages } from './messages.ts'

export type Scenario = { readonly name: string; readonly label: string; readonly means: string }
export type Role = { readonly name: string; readonly means: string; readonly for: readonly string[]; readonly 'at most'?: number }

const plain = (name: string): string => readDefinitionName(name)?.name ?? name
const said = (is: unknown): string | undefined => (typeof is === 'string' && is !== '' ? is : undefined)
/** What a definition is called where it is shown: its parameter `label`, else its name. */
export const labelOf = (definition: Definition): string => said(definition.parameters?.label?.is) ?? plain(definition.name)

/** The scenarios to start: definitions for all that are filed under nothing and say `session`, which is read only of the scenario that
 *  is requested. The refusal, where the look was refused. */
export const scenariosFrom = async (messages: Messages): Promise<readonly Scenario[] | Answer> => {
  const answer = await messages.list({ do: 'look at definitions' })
  if (!answer.done) return answer
  // A definition is told with its number; a name with none is only what others are filed under (forms 1).
  const names = (answer.seen as readonly Named<Data>[]).map(each => String(each.name)).filter(name => name.includes('#'))
  const found = await Promise.all(names.map(name => messages.definition(name)))
  return found.flatMap(definition => (definition?.session === undefined ? [] : [{ name: plain(definition.name), label: labelOf(definition), means: definition.means }]))
    .sort((a, b) => a.label.localeCompare(b.label, 'en'))
}

/** Every role in a scenario that is not for engines alone, however far in, by its full name. */
export const rolesIn = async (messages: Messages, scenario: string): Promise<readonly Role[]> => {
  const inside = async (use: Use, name: string): Promise<readonly Role[]> => {
    const below = use.of === undefined ? undefined : await messages.definition(use.of), role = below?.role === undefined && use.role === undefined ? undefined : { ...below?.role, ...use.role }
    const contains = useOver({ contains: below?.contains ?? {} }, { contains: use.contains ?? {} })?.contains ?? {}
    const further = await Promise.all(Object.entries(contains).map(([part, each]) => (each === null ? [] : inside(each, `${name}/${part}`))))
    const whom = role?.for?.length ? role.for : ['whoever started'], own: readonly Role[] = role === undefined || whom.every(each => each === 'engine') ? []
      : [{ name, means: below?.means ?? '', for: whom, ...(role['at most'] == null ? {} : { 'at most': role['at most'] }) }]
    return [...own, ...further.flat()]
  }
  return inside({ of: scenario }, '')
}

/** A role as a session tells it (86). `take`: whether this agent may take it. */
export type RoleHere = Role & { readonly take: boolean }
/** The roles of a session, as a look at it with no role tells them. `agent`: who looks, as `person one`. */
export const rolesOf = async (messages: Messages, answer: Answer, agent: string): Promise<readonly RoleHere[]> => {
  const told = (answer.done && Array.isArray(answer.seen) ? answer.seen : []) as readonly { readonly name: string; readonly of: string; readonly role: Omit<Role, 'name' | 'means'>; readonly 'may be changed'?: readonly string[] }[]
  // Forms 11: `take` stands under `may be changed` where the role is for this agent. Until the package tells it, what `for` says is read here.
  const says = told.some(each => 'may be changed' in each)
  const all = await Promise.all(told.map(async ({ name, of, role, 'may be changed': may }) => ({
    ...role, name, means: (await messages.definition(of))?.means ?? '', take: says ? may?.includes('take') === true : role.for.some(each => ['person', 'whoever started', agent].includes(each)),
  })))
  return all.filter(role => role.for.some(each => each !== 'engine'))
}

const WHOM: Readonly<Record<string, string>> = { person: 'persons', ai: 'AIs', engine: 'engines', 'whoever started': 'whoever started the session' }
/** Who may take a role, in words. */
export const whomInWords = (role: Role): string => {
  const whom = role.for.filter(each => each !== 'engine').map(each => WHOM[each] ?? each), last = whom.at(-1) ?? ''
  const all = whom.length > 1 ? `${whom.slice(0, -1).join(', ')} and ${last}` : last
  return role['at most'] === undefined ? all : `${all}, ${role['at most']} at once`
}
/** What a session does when nobody looks at it, as its scenario says (79). */
export const whenLeftInWords = (session: SessionForm | undefined): string => {
  const { it = 'rests', after = 30 } = session?.['when left'] ?? {}
  return it === 'runs on' ? 'Runs on when nobody looks.' : `${it === 'ends' ? 'Ends' : 'Rests'} when nobody has looked for ${after} seconds.`
}
