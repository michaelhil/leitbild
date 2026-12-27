// Who may set the speed of a session, where the roles of this agent may not: a look tells an agent only what its own roles may, so it is
// read from the scenario's definition, which every agent may read.
import type { Definition } from '@leitbild/scenario'
import type { Definitions } from './shown.ts'

export type WhoMay = { readonly name: string; readonly label: string }
/** The roles beside one another in a scenario that may change the whole of it, but for those that are for engines alone. */
export const mayChangeAll = (scenario: Definition | undefined, roles: readonly { readonly name: string; readonly of: string; readonly for: string }[], definitions: Definitions): readonly WhoMay[] =>
  roles.flatMap(({ name, of, for: forWhom }) => {
    const use = scenario?.contains?.[name.slice(1)], own = definitions.get(of)
    if (use === undefined || use === null || forWhom === 'engine') return []
    const changes = use.role?.changes ?? own?.role?.changes ?? [], label = use.parameters?.label ?? own?.parameters?.label?.is
    return changes.some(place => place === '.' || place === '/') ? [{ name, label: typeof label === 'string' && label !== '' ? label : name }] : []
  })
