import type { SceneId } from '../../../core/model/index.ts'
import { invokeSceneCapability, querySceneCapability } from '../../../ui/scene-client.ts'
import type { RailwayOrder } from '../capabilities.ts'

/** The mark this page made for its person in this scene; it goes with every order and is kept until the tab is closed. */
export const markOf = (sceneId: SceneId): string => {
  const key = `railway:${sceneId}:mark`, had = sessionStorage.getItem(key)
  if (had !== null) return had
  const made = crypto.randomUUID()
  sessionStorage.setItem(key, made); return made
}
const NAME = 'railway:name'
export const typedName = (): string => sessionStorage.getItem(NAME) ?? ''
export const keepName = (name: string): void => { sessionStorage.setItem(NAME, name) }

export const askRailway = async <T>(sceneId: SceneId, what: 'line' | 'dispatcher' | 'driver' | 'record' | 'track' | 'sight', input: object = {}): Promise<T> => await querySceneCapability<T>(sceneId, `world.railway.${what}`, input)
/** Gives an order; the answer is why not, or nothing. The railway's own no comes as an answer, a failure on the way as an error. */
export const orderRailway = async (sceneId: SceneId, order: RailwayOrder, input: object): Promise<string | undefined> => {
  try {
    const answer = await invokeSceneCapability(sceneId, { capabilityId: `world.railway.${order}`, input: { ...input, holder: markOf(sceneId) } })
    if (answer.kind !== 'command') throw new Error(`${order} was answered as a question`)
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

/** The scene's time of day at a moment of the run, as World shows its clock: UTC. */
export const clockAt = (began: string, ms: number, seconds = false): string => new Date(Date.parse(began) + ms).toISOString().slice(11, seconds ? 19 : 16)
