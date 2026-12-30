// The scenarios there are, and the roles in each: worked out from looks at the definitions, so no list of them is written anywhere.

import { type Answer, type Data, type Definition, type Named, type SessionForm, type Use, readDefinitionName, useOver } from '@leitbild/scenario'
import type { Messages } from './messages.ts'

export type Scenario = { readonly name: string; readonly label: string; readonly means: string; readonly tags: readonly string[] }
export type Role = { readonly name: string; readonly means: string; readonly for: readonly string[]; readonly 'at most'?: number }

const plain = (name: string): string => readDefinitionName(name)?.name ?? name
const said = (is: unknown): string | undefined => (typeof is === 'string' && is !== '' ? is : undefined)
/** The name of a definition as a heading, where the list tells no label of it. */
const inWords = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ')
/** What a definition is called where it is shown: its parameter `label`, else its name. */
export const labelOf = (definition: Definition): string => said(definition.parameters?.label?.is) ?? plain(definition.name)

/** The scenarios to start: definitions for all that are filed under nothing and say `session`, which is read only of the scenario that
 *  is requested. The refusal, where the look was refused. */
export const scenariosFrom = async (messages: Messages): Promise<readonly Scenario[] | Answer> => {
  const answer = await messages.list({ do: 'look at definitions' })
  if (!answer.done) return answer
  return (answer.seen as readonly Named<Data>[]).flatMap(each => (each.session === undefined ? [] : [{ name: plain(String(each.name)), label: said(each.label) ?? inWords(plain(String(each.name))), means: String(each.means), tags: Array.isArray(each.tags) ? each.tags.map(String) : [] }]))
}
/** The tags of these scenarios, each once: the one that most of them have first, and of two alike the one that comes first in the alphabet. */
export const tagsIn = (scenarios: readonly Pick<Scenario, 'tags'>[]): readonly string[] => {
  const many = new Map<string, number>()
  for (const { tags } of scenarios) for (const tag of tags) many.set(tag, (many.get(tag) ?? 0) + 1)
  return [...many].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([tag]) => tag)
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

/** A role as a session tells it (86). `take`: this agent may take it, and there is room. `full`: it may, and there is none; who has it is
 *  not told. Who opens this page is a person (83). */
export type RoleHere = Role & { readonly of: string; readonly take: boolean; readonly full: boolean }
/** The roles of a session, as a look at it with no role tells them. */
export const rolesOf = async (messages: Messages, answer: Answer): Promise<readonly RoleHere[]> => {
  const told = (answer.done && Array.isArray(answer.seen) ? answer.seen : []) as readonly { readonly name: string; readonly of: string; readonly role: Omit<Role, 'name' | 'means'>; readonly 'may be changed'?: readonly string[] }[]
  const all = await Promise.all(told.map(async ({ name, of, role, 'may be changed': may }) => {
    const take = may?.includes('take') === true
    return { ...role, name, of, means: (await messages.definition(of))?.means ?? '', take, full: !take && role.for.includes('person') }
  }))
  return all.filter(role => role.for.some(each => each !== 'engine'))
}
/** The place of the assistant beside a session, by its definition and never by its name: the program behind it takes it by itself, for each answer. */
const ASSISTANT = 'people/assistant'
export const isAssistants = ({ of }: Pick<RoleHere, 'of'>): boolean => plain(of) === ASSISTANT
/** The roles that are told to a person who chooses one. */
export const toChoose = (roles: readonly RoleHere[]): readonly RoleHere[] => roles.filter(role => !isAssistants(role))
/** The roles a link may ask another person into: of those this person has (`mine`), the ones that more than one may have. */
export const forAnother = (roles: readonly RoleHere[], mine: readonly string[]): readonly RoleHere[] =>
  toChoose(roles).filter(role => !role.full && !(mine.includes(role.name) && role['at most'] === 1))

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
