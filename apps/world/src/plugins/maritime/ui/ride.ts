import type { OperationalObject } from '../../../core/model/index.ts'
import { vesselDataOf } from '../model.ts'

// What the 3D page of Norway is told of a vessel, from its object alone (the words are Synergon's: wiki/50-implementation/framed-page.md).

type At = readonly [number, number]
/** Where the person is: on the vessel, or on the shore at a berth. */
export type Where = { readonly on: 'board' } | { readonly on: 'shore'; readonly name: string; readonly at: At }

export interface VesselMessage {
  readonly type: 'set'
  readonly eye: { readonly from: 'seat'; readonly vehicle: string } | { readonly from: 'shore'; readonly at: At; readonly vehicle: string }
  readonly vehicles: ReadonlyArray<{
    readonly id: string; readonly at: At
    /** ms, by the clock that stamped the object. */
    readonly when: number
    readonly heading: number; readonly speed: number; readonly floats: true
    /** Its stern leads. */
    readonly astern: boolean
    /** The berth it is on its way to; not on the last stretch, where the mark on it would stand in the picture. */
    readonly to?: At
    readonly model?: string
  }>
}

/** The places it lies at, in the order of its route. */
export const berthsOf = (object: OperationalObject): ReadonlyArray<{ readonly name: string; readonly at: At }> =>
  (vesselDataOf(object)?.settings.route ?? []).flatMap(({ at, berth }) => berth === undefined ? [] : [{ name: berth.name, at }])

/** Null for an object that is no vessel. */
export const vesselMessage = (object: OperationalObject, where: Where): VesselMessage | null => {
  const data = vesselDataOf(object), { position } = object.spatial
  if (data === undefined || position === undefined) return null
  const { does, berth, astern } = data.now, [lon, lat] = position.point.coordinates, model = data.settings['described-by']
  const to = does === 'sails' ? berthsOf(object).find(b => b.name === berth)?.at : undefined
  return {
    type: 'set', eye: where.on === 'board' ? { from: 'seat', vehicle: object.id } : { from: 'shore', at: where.at, vehicle: object.id },
    vehicles: [{
      id: object.id, at: [lon!, lat!], when: Date.parse(position.observedAt), heading: position.headingDeg ?? 0, speed: position.speedMps ?? 0, floats: true, astern,
      ...(to === undefined ? {} : { to }), ...(model === undefined ? {} : { model }),
    }],
  }
}
