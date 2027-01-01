// What an engine needs that requests what components say, from a role (31): moments do, and so does a guide.

import { type Data, type EngineRequest, type Named, type Read, checkMessage, inOneText, isPart, readComponentName } from '@leitbild/scenario'

/** What a component says is requested, under `component`, `action` and `with`. Undefined: it requests nothing. */
export const requestIn = (said: Named<Data>, from: string): EngineRequest | undefined =>
  said.component === undefined || said.action === undefined ? undefined
    : { from, component: said.component as string, action: said.action as string, with: (said.with ?? {}) as Named<Data> }
export const halfSaid = (said: Named<Data>): string | undefined =>
  (said.component === undefined) === (said.action === undefined) ? undefined : 'it says a component or an action, and not both'

/** Why what a component says is no request, in words for whoever writes it: it is held to what every message is held to. Whether the action is there and is let, only its time tells. */
export const notSent = (said: Named<Data>, read: Pick<Read, 'component'>): string | undefined => {
  const sent = requestIn(said, '/')
  if (sent === undefined) return undefined
  const { component, action } = sent, variable = readComponentName(component)?.variable
  if (variable !== undefined) return `it requests something of "${component}", and that is a variable: write the component alone, "${component.slice(0, -variable.length - 1)}"`
  const offers = read.component(component)?.actions ?? []
  if (!isPart(action)) return `"${action}" is no name of an action: small letters, digits, and inside it single spaces and hyphens${offers.length === 0 ? '' : `. ${component} offers: ${offers.join(', ')}`}`
  const { faults } = checkMessage({ do: 'request', session: 'a', ...sent })
  return faults === undefined ? undefined : `what it sends with "${action}" is not right: ${inOneText(faults)}`
}

/** The role an engine requests from: the one under its parameter `role`. */
export const roleOf = (read: Read): string | undefined => {
  const role = read.component(read.engine)!.parameters.role as string | undefined
  return role === undefined || readComponentName(role)?.variable !== undefined ? undefined : role
}
export const NO_ROLE = { done: false, why: 'its parameter "role" names no role to request from', instead: 'Set "role" to a role in its scenario that is for an engine.' } as const
/** What it requests, with the role taken first where it has not got it. Where it may not take it, each request is refused, and the lines say so. */
export const fromRole = (read: Read, role: string, requests: readonly EngineRequest[]): readonly EngineRequest[] =>
  requests.length === 0 || read.roles.includes(role) ? requests : [{ component: role, action: 'take' }, ...requests]
