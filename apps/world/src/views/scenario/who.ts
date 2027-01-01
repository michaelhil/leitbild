// Who may set the speed of a session, where the roles of this agent may not: a look tells an agent only what its own roles may, so it is
// read from the scenario's definition, which every agent may read.
import { type Definition, type Use, fullName, isIn } from '@leitbild/scenario'
import { type Holders, type Role, offered } from './holders.ts'
import { type Definitions, setsTheSpeed } from './shown.ts'

export type WhoMay = { readonly name: string; readonly label: string }
/** The components in a scenario that the speed is set from, by their full names. */
const speedsIn = (contains: Definition['contains'], at = ''): readonly string[] => Object.entries(contains ?? {}).flatMap(([name, use]: [string, Use | null]) =>
  use === null ? [] : [...(setsTheSpeed(use.of) ? [`${at}/${name}`] : []), ...speedsIn(use.contains, `${at}/${name}`)])
/** The roles beside one another in a scenario that may set its speed, but for those that are for engines alone: they may change the whole
 *  of it, or request it of the component it is set from. */
export const maySetSpeed = (scenario: Definition | undefined, roles: readonly Pick<Role, 'name' | 'of' | 'for'>[], definitions: Definitions): readonly WhoMay[] => {
  const speeds = speedsIn(scenario?.contains)
  return roles.flatMap(({ name, of, for: forWhom }) => {
    const use = scenario?.contains?.[name.slice(1)], own = definitions.get(of)
    if (use === undefined || use === null || forWhom === 'engine') return []
    const places = (list: 'changes' | 'requests'): readonly string[] => (use.role?.[list] ?? own?.role?.[list] ?? []).flatMap(place => fullName('/', place) ?? [])
    const may = places('changes').includes('/') || places('requests').some(place => speeds.some(speed => isIn(speed, place) || place === `${speed}.set speed`)), label = use.parameters?.label ?? own?.parameters?.label?.is
    return may ? [{ name, label: typeof label === 'string' && label !== '' ? label : name }] : []
  })
}
/** What the page says where the time stands and no role of this agent can let it pass: which roles can, and which of them is free for it. */
export const letsItPass = (who: readonly WhoMay[], roles: readonly Role[], holders: (role: string) => Holders): string | undefined => {
  if (who.length === 0) return undefined
  const free = who.filter(({ name }) => { const role = roles.find(each => each.name === name), its = holders(name); return role !== undefined && its.by.length === 0 && offered(role, its) === 'take' })
  const named = (all: readonly WhoMay[]): string => all.map(({ name }) => name).join(' or ')
  return `The time stands. ${named(who)} lets it pass${free.length === 0 ? '.' : `: you can take ${who.length === 1 ? 'that role' : named(free)} under Roles.`}`
}
