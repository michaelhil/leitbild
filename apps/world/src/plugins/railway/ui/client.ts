import type { SceneId } from '../../../core/model/index.ts'
import { giveOrder, markOf } from '../../../ui/person-at-page.ts'
import { querySceneCapability } from '../../../ui/scene-client.ts'
import type { RailwayOrder } from '../capabilities.ts'

export const askRailway = async <T>(sceneId: SceneId, what: 'line' | 'dispatcher' | 'driver' | 'record' | 'track' | 'sight', input: object = {}): Promise<T> => await querySceneCapability<T>(sceneId, `world.railway.${what}`, input)
/** Gives an order as this page's person; the answer is why not, or nothing. */
export const orderRailway = async (sceneId: SceneId, order: RailwayOrder, input: object): Promise<string | undefined> => await giveOrder(sceneId, `world.railway.${order}`, { ...input, holder: markOf(sceneId) })
/** Takes a seat, by the name typed, and leaves it: for the form (../../../ui/Seat.svelte). */
export const seatAt = (sceneId: SceneId, seat: string) => ({
  take: async (name: string, over: boolean): Promise<string | undefined> => await orderRailway(sceneId, 'seat.take', { seat, name, over }),
  leave: async (): Promise<string | undefined> => await orderRailway(sceneId, 'seat.leave', { seat }),
})

/** The scene's time of day at a moment of the run, as World shows its clock: UTC. */
export const clockAt = (began: string, ms: number, seconds = false): string => new Date(Date.parse(began) + ms).toISOString().slice(11, seconds ? 19 : 16)
