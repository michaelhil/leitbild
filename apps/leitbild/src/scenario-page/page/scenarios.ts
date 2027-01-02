// The scenarios there are, and the roles in each: worked out from looks at the definitions, so no list of them is written anywhere.

import { type Answer, type Data, type Definition, type Named, type SessionForm, type Use, readDefinitionName, useOver } from '@leitbild/scenario'
import type { Messages } from './messages.ts'
import { type What, mayHave } from './rights.ts'

export type Scenario = { readonly name: string; readonly label: string; readonly means: string; readonly tags: readonly string[] }
export type Role = { readonly name: string; readonly means: string; readonly for: readonly string[]; readonly 'at most'?: number }

const plain = (name: string): string => readDefinitionName(name)?.name ?? name
const said = (is: unknown): string | undefined => (typeof is === 'string' && is !== '' ? is : undefined)
/** The name of a definition as a heading, where the list tells no label of it. */
const inWords = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ')
/** What was kept is called what the person called it: the last part of its name. */
export const calledAs = (name: string): string => (name.startsWith('agent/') ? plain(name).split('/').at(-1)! : plain(name))
/** What a definition is called where it is shown: its parameter `label`, else its name. One that was kept has the label of what it was kept from, and goes by its own name. */
export const labelOf = (definition: Definition): string => (definition.name.startsWith('agent/') ? undefined : said(definition.parameters?.label?.is)) ?? calledAs(definition.name)

/** The definitions of these names, each looked at once: what a session is called stands in that of its scenario. One that is not to be had is left out. */
export const definitionsOf = async (messages: Messages, names: readonly string[]): Promise<ReadonlyMap<string, Definition>> => {
  const all = await Promise.all([...new Set(names)].map(async name => [name, await messages.definition(name)] as const))
  return new Map(all.flatMap(([name, definition]) => (definition === undefined ? [] : [[name, definition] as const])))
}

/** The scenarios to start: definitions for all that are filed under nothing and say `session`, which is read only of the scenario that
 *  is requested. First those that say where they stand (their parameter `order`, the lowest first), then the others as the server told them: by their names. The refusal, where the look was refused. */
export const scenariosFrom = async (messages: Messages): Promise<readonly Scenario[] | Answer> => {
  const answer = await messages.list({ do: 'look at definitions' })
  if (!answer.done) return answer
  const at = ({ order }: Named<Data>): number => (typeof order === 'number' ? order : Infinity), all = [...(answer.seen as readonly Named<Data>[])].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)))
  return all.flatMap(each => (each.session === undefined ? [] : [{ name: plain(String(each.name)), label: said(each.label) ?? inWords(plain(String(each.name))), means: String(each.means), tags: Array.isArray(each.tags) ? each.tags.map(String) : [] }]))
}
/** What a search finds (86): scenarios for all, and those that somebody kept and opened, or that are this person's own. `by`: who kept it. */
export type Found = Scenario & { readonly by?: string }
export const scenariosWith = async (messages: Messages, word: string): Promise<readonly Found[] | Answer> => {
  const answer = await messages.list({ do: 'look at definitions', word })
  if (!answer.done) return answer
  return (answer.seen as readonly Named<Data>[]).flatMap(({ name, label, means, tags, session, by }): Found[] => {
    const its = plain(String(name)), isKept = its.startsWith('agent/')
    // What is filed under something is a part of it, and no scenario to start.
    return session === undefined || (!isKept && its.includes('/')) ? [] : [{ name: its, label: isKept ? calledAs(its) : said(label) ?? inWords(its), means: String(means), tags: Array.isArray(tags) ? tags.map(String) : [], ...(typeof by === 'string' ? { by } : {}) }]
  })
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
 *  not told. Neither: it is not for this person. Who opens this page is a person (83). */
export type RoleHere = Role & { readonly of: string; readonly take: boolean; readonly full: boolean }
const isForPersons = (role: Role): boolean => role.for.includes('person')
/** The roles of a session, as a look at it with no role tells them. `rights`: what this person may in it, as far as the server said it. The look tells a role that is
 *  full and one that they are not let in to in the same way, and only by the rights the two are told apart. `session`: through which its definitions are seen. */
export const rolesOf = async (messages: Messages, answer: Answer, rights: What | undefined | Promise<What | undefined>, session?: string): Promise<readonly RoleHere[]> => {
  const told = (answer.done && Array.isArray(answer.seen) ? answer.seen : []) as readonly { readonly name: string; readonly of: string; readonly role: Omit<Role, 'name' | 'means'>; readonly 'may be changed'?: readonly string[] }[]
  const [known, all] = await Promise.all([rights, Promise.all(told.map(async ({ name, of, role, 'may be changed': may }) =>
    ({ ...role, name, of, means: (await messages.definition(of, session))?.means ?? '', take: may?.includes('take') === true })))])
  return all.filter(role => role.for.some(each => each !== 'engine')).map(role => ({ ...role, full: !role.take && isForPersons(role) && known !== undefined && mayHave(known, role.name) }))
}
/** The place of the assistant beside a session, by its definition and never by its name: the program behind it takes it by itself, for each answer. */
const ASSISTANT = 'people/assistant'
export const isAssistants = ({ of }: Pick<RoleHere, 'of'>): boolean => plain(of) === ASSISTANT
/** The roles that are told to a person who chooses one. */
export const toChoose = (roles: readonly RoleHere[]): readonly RoleHere[] => roles.filter(role => !isAssistants(role))
/** The roles that another person can be let in for: not those for AIs alone, nor one that only whoever is in charge has. */
export const toLetInFor = (roles: readonly RoleHere[]): readonly string[] => toChoose(roles).filter(isForPersons).map(({ name }) => name)
/** The roles a link may ask another person into: those with room, and of those this person has (`mine`), the ones that more than one may have. */
export const forAnother = (roles: readonly RoleHere[], mine: readonly string[]): readonly RoleHere[] =>
  toChoose(roles).filter(role => isForPersons(role) && role.take && !(mine.includes(role.name) && role['at most'] === 1))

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
