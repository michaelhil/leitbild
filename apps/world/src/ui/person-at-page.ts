// The person at this page, for a plugin in which one person at a time has something, such as a train's driver's seat or a vessel: the mark they are known by,
// the name they have typed, and the orders they give.
import type { SceneId } from '../core/model/index.ts'
import { invokeSceneCapability } from './scene-client.ts'

/** Who has it, as the page is told: `mine` when it is this page's person. */
export interface HeldBy { readonly name: string; readonly mine: boolean }

/** The mark this page made for its person in this scene; it goes with every order and is kept until the tab is closed. */
export const markOf = (sceneId: SceneId): string => {
  const key = `person:${sceneId}:mark`, had = sessionStorage.getItem(key)
  if (had !== null) return had
  const made = crypto.randomUUID()
  sessionStorage.setItem(key, made); return made
}
const NAME = 'person:name'
export const typedName = (): string => sessionStorage.getItem(NAME) ?? ''
export const keepName = (name: string): void => { sessionStorage.setItem(NAME, name) }

/** Gives an order; the answer is why not, or nothing. The plugin's own no comes as an answer, a failure on the way as an error. */
export const giveOrder = async (sceneId: SceneId, capabilityId: string, input: object): Promise<string | undefined> => {
  try {
    const answer = await invokeSceneCapability(sceneId, { capabilityId, input })
    if (answer.kind !== 'command') throw new Error(`${capabilityId} was answered as a question`)
    if (answer.result.ok) return undefined
    const { reason } = answer.result
    return reason.charAt(0).toUpperCase() + reason.slice(1)
  } catch (error) { return error instanceof Error ? error.message : String(error) }
}

/** One at a time: while one is on its way, the newest wish waits and is asked once after it. What it gives back is settled when one asked after the call is through. */
export const oneAtATime = (ask: () => Promise<void>): (() => Promise<void>) => {
  let now: Promise<void> | undefined, next: Promise<void> | undefined
  const go = (): Promise<void> => {
    if (now === undefined) return now = ask().finally(() => { now = undefined })
    return next ??= now.then(() => { next = undefined; return go() })
  }
  return go
}
