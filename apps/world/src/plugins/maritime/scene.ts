import { geoPointFromLonLat, meters, objectIdSchema, type OperationalObject, type PluginId } from '../../core/model/index.ts'
import type { PluginRole, PluginSceneSupport } from '../../core/plugins/protocol.ts'
import { routeFaults } from '@leitbild/sea'
import { maritimeAdapterId, maritimePluginId, sailingOf, VESSEL, vesselSettingsSchema, type VesselData } from './model.ts'

/** The role it plays, with the schema it checks a thing of it with. */
export const maritimePlays: Readonly<Record<string, PluginRole>> = { [VESSEL]: { as: VESSEL, settings: vesselSettingsSchema } }

export const maritimeSceneSupport: PluginSceneSupport = {
  make: async (thing, context) => {
    const settings = vesselSettingsSchema.parse(thing.inForce), { f, route } = sailingOf(settings), faults = routeFaults(f, route), names = settings.route.flatMap(p => p.berth?.name ?? [])
    if (new Set(names).size < names.length) faults.push('each berth needs a name of its own')
    if (faults.length > 0) throw new Error(`${thing.id}: ${faults.join('; ')}`)
    const { at: [lon, lat], berth } = settings.route[0]!, pluginData: VesselData = { type: 'vessel', settings, now: { does: 'lies', berth: berth!.name, astern: false } }
    return { objects: [{
      id: objectIdSchema.parse(thing.id), kind: 'mobile_entity', pluginId: maritimePluginId as PluginId, label: thing.label ?? thing.id, lifecycle: 'active', revision: 0,
      spatial: { position: { point: geoPointFromLonLat(lon, lat), headingDeg: berth!.out, speedMps: 0, accuracyM: meters(1), observedAt: context.at }, frame: { kind: 'wgs84' } },
      operational: { status: 'lies', priority: 'normal', mode: 'simulated' }, alerts: [], provenance: { source: 'simulator', adapterId: maritimeAdapterId, externalId: thing.id },
      timestamps: { createdAt: context.at, updatedAt: context.at }, pluginData,
    } satisfies OperationalObject] }
  },
  validateInitialObjects: (objects, _config, _at, sides) => {
    if (sides.length > 0 && objects.some(object => object.pluginId === maritimePluginId)) throw new Error('a scene with sides has no vessels: every side would see them all, whatever it can see')
  },
}
