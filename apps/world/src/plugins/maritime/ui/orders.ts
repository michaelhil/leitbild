import { topKnots } from '@leitbild/sea'
import type { SceneId } from '../../../core/model/index.ts'
import { giveOrder, markOf } from '../../../ui/person-at-page.ts'
import { querySceneCapability } from '../../../ui/scene-client.ts'
import { MARITIME_VESSELS, maritimeCommandId, type MaritimeOrder } from '../capabilities.ts'
import { sailingOf, type VesselData, type VesselSettings } from '../model.ts'

/** Gives an order as this page's person; the answer is why not, or nothing. */
export const orderVessel = async (sceneId: SceneId, order: Exclude<MaritimeOrder, 'vessel.order'>, input: object): Promise<string | undefined> => await giveOrder(sceneId, maritimeCommandId(order), { ...input, holder: markOf(sceneId) })
export const tellVessel = async (sceneId: SceneId, vessel: string, order: 'leave' | 'hold'): Promise<string | undefined> => await giveOrder(sceneId, maritimeCommandId('vessel.order'), { vessel, order })

/** What only the server knows of a vessel: who has it, and whether that is this page's person. */
export interface Told { readonly mine: boolean; readonly by: string | undefined }
export const askVessel = async (sceneId: SceneId, vessel: string): Promise<Told> => {
  const { vessels } = await querySceneCapability<{ readonly vessels: ReadonlyArray<{ readonly id: string; readonly hand?: { readonly mine: boolean; readonly by: string } }> }>(sceneId, MARITIME_VESSELS, { holder: markOf(sceneId) }), found = vessels.find(v => v.id === vessel)
  if (found === undefined) throw new Error('This vessel is not in the scene any more')
  return { mine: found.hand?.mine === true, by: found.hand?.by }
}
/** The fastest it can be ordered to sail. */
export const mostKnots = (settings: VesselSettings): number => topKnots(sailingOf(settings).f)

/** The buttons for a vessel that sails by itself: those that would do something now. */
export const buttonsFor = ({ does, waits }: VesselData['now']): ReadonlyArray<{ readonly order: 'leave' | 'hold'; readonly label: string }> =>
  does === 'hand' || does === 'stopped' ? []
    : waits !== undefined ? [{ order: 'leave', label: does === 'lies' ? 'Leave now' : does === 'sails' && waits === 'here' ? 'Sail on' : 'Cancel hold' }]
      : [...(does === 'lies' ? [{ order: 'leave', label: 'Leave now' } as const] : []), { order: 'hold', label: 'Hold' }]
/** It is taken over on open water only. */
export const canBeTaken = ({ does }: VesselData['now']): boolean => does === 'sails' || does === 'stopped'

export interface Aim { readonly course: number; readonly knots: number }
/** One step of an order, to the next whole `step`: 5 degrees of course, a knot of speed. */
export const stepped = (from: number, step: number, way: 1 | -1): number => way > 0 ? (Math.floor(from / step + 1e-6) + 1) * step : (Math.ceil(from / step - 1e-6) - 1) * step
/** An order as it is sent and told back: whole tenths, a course within the circle, a speed the vessel has. */
export const orderly = ({ course, knots }: Aim, most: number): Aim => {
  const tenths = (n: number): number => Math.round(n * 10) / 10
  return { course: tenths(((course % 360) + 360) % 360) % 360, knots: tenths(Math.max(0, Math.min(most, knots))) }
}
