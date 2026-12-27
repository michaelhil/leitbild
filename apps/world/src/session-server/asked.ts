// What this server needs of the package and the package does not name yet. Each is given or called in a way that does nothing while
// the package does not know it. When the package names it, its lines here go and the call says it plainly. Nothing else is here.

import { type Answer, type Given, type Named, type Session, readDefinitionName } from '@leitbild/scenario'
import type { Agent } from './let-in.ts'

/** An agent as the forms write one: `person one`, `ai ada`. */
export const written = (agent: Agent): string => `${agent.sort} ${agent.name}`
/** The most a session may hold and be sent (68). The scenario says less. */
export const givenAlso = (given: Given, limits: Named<number>): Given & { readonly limits: Named<number> } => ({ ...given, limits })

/** `until`: from then on the look or the request that stays open is over, because the agent has gone. */
export const sendUntil = (session: Session, agent: string, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> =>
  (session.send as (agent: string, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal) => Promise<Answer>)(agent, message, told, until)

/** Lets a session rest now: before the server stops, and where it ran on for too long with nobody in it. False: the package cannot yet. */
export const restNow = async (session: Session): Promise<boolean> => {
  const rest = (session as Session & { rest?(): Promise<void> }).rest
  if (rest === undefined) return false
  await rest.call(session)
  return true
}

/** `{"do": "request", "name": …, "action": "take out"}`: an agent takes a definition away (forms 10). The package's check does not know this message yet. */
export const definitionToTakeAway = (message: unknown): string | undefined => {
  const x = (message ?? {}) as { readonly do?: unknown; readonly name?: unknown; readonly action?: unknown }
  return x.do === 'request' && x.action === 'take out' && Object.keys(x).length === 3 && typeof x.name === 'string' && readDefinitionName(x.name) !== undefined ? x.name : undefined
}
