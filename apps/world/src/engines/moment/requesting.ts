// What an engine needs that requests what components say, from a role (31): moments do, and so does a guide.

import type { Data, EngineRequest, Named, Read } from '@leitbild/scenario'

/** What a component says is requested, under `component`, `action` and `with`. Undefined: it requests nothing. */
export const requestIn = (said: Named<Data>, from: string): EngineRequest | undefined =>
  said.component === undefined || said.action === undefined ? undefined
    : { from, component: said.component as string, action: said.action as string, with: (said.with ?? {}) as Named<Data> }
export const halfSaid = (said: Named<Data>): string | undefined =>
  (said.component === undefined) === (said.action === undefined) ? undefined : 'it says a component or an action, and not both'

/** The role an engine requests from: the one under its parameter `role`. */
export const roleOf = (read: Read): string | undefined => read.component(read.engine)!.parameters.role as string | undefined
export const NO_ROLE = { done: false, why: 'its parameter "role" names no role to request from', instead: 'Set "role" to a role in its scenario that is for an engine.' } as const
/** What it requests, with the role taken first where it has not got it. Where it may not take it, each request is refused, and the lines say so. */
export const fromRole = (read: Read, role: string, requests: readonly EngineRequest[]): readonly EngineRequest[] =>
  requests.length === 0 || read.roles.includes(role) ? requests : [{ component: role, action: 'take' }, ...requests]
