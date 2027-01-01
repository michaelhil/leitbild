import { geoPointFromLonLat, meters, objectIdSchema, type IsoTimestamp, type OperationalObject, type PluginId } from '../../core/model/index.ts'
import type { PluginRole, PluginSceneSupport, PluginSceneThing } from '../../core/plugins/protocol.ts'
import type { Lines } from '../../engines/rail/laws/line/lines.ts'
import { lonLatAt } from '../../engines/rail/laws/line/places.ts'
import { railwayAdapterId, LINE, lineDataOf, lineSettingsSchema, railwayPluginId, TRAIN, trainDataOf, trainSettingsSchema, type LineData, type LineRef, type TrainData } from '../../engines/rail/laws/model.ts'
import { faceEachOther } from '../../engines/rail/laws/run/automatic.ts'
import { beginsAt } from '../../engines/rail/laws/run/begins.ts'

/** The roles it plays, with the schema it checks a thing of each with. */
export const railwayPlays: Readonly<Record<string, PluginRole>> = {
  [LINE]: { as: LINE, settings: lineSettingsSchema },
  [TRAIN]: { as: TRAIN, settings: trainSettingsSchema },
}

const objectOf = (thing: PluginSceneThing, at: IsoTimestamp, point: readonly [number, number], pluginData: LineData | TrainData): OperationalObject => ({
  id: objectIdSchema.parse(thing.id), kind: pluginData.type === 'train' ? 'mobile_entity' : 'facility', pluginId: railwayPluginId as PluginId, label: thing.label ?? thing.id, lifecycle: 'active', revision: 0,
  spatial: { position: { point: geoPointFromLonLat(point[0], point[1]), accuracyM: meters(pluginData.type === 'train' ? 10 : 10_000), observedAt: at }, frame: { kind: 'wgs84' } },
  operational: { status: pluginData.type === 'train' ? 'waiting' : 'running', priority: 'normal', mode: 'simulated' },
  alerts: [], provenance: { source: 'simulator', adapterId: railwayAdapterId, externalId: thing.id }, timestamps: { createdAt: at, updatedAt: at }, pluginData,
})

export const createRailwaySceneSupport = (lines: Lines): PluginSceneSupport => ({
  make: async (thing, context) => {
    if (thing.as === LINE) {
      const { line, trip } = lineSettingsSchema.parse(thing.inForce), ref: LineRef = trip === undefined ? { line } : { trip: { ...trip, map: lines.edition } }, { net } = await lines.open(ref), middle = net.line.stations[Math.floor(net.line.stations.length / 2)]!
      const track = net.line.tracks.find(t => t.station === middle.id && t.number !== undefined)!
      return { objects: [objectOf(thing, context.at, lonLatAt(net, { track: track.id, at: track.lengthM / 2 }), { type: 'railway-line', ...ref, trains: 0, routes: 0, incidents: 0 })] }
    }
    const settings = trainSettingsSchema.parse(thing.inForce), line = context.objects.map(lineDataOf).find(data => data !== undefined)
    if (line === undefined) throw new Error(`${thing.id}: a train needs a railway line before it in the scene; a part named with digits alone always comes first, so name a train train-1, not 1`)
    const { net } = await lines.open(line)
    if (line.trip !== undefined && settings.direction === 'up') throw new Error(`${thing.id}: on a trip every train runs down, from ${line.trip.from} towards ${line.trip.to}; for one that runs the other way, turn the trip round`)
    return { objects: [objectOf(thing, context.at, lonLatAt(net, beginsAt(net, thing.id, settings)), { type: 'train', settings, now: { here: false, section: null, driver: settings.driver, state: 'not here yet' } })] }
  },
  // An order to a train names it; the dispatcher's own orders name none.
  act: (act, thing) => 'tell' in act ? { capabilityId: `world.${railwayPluginId}.${act.tell}`, input: { ...act.with, ...(thing === undefined || thing.as === LINE ? {} : { train: thing.id }) } } : undefined,
  validateInitialObjects: (objects, _config, _at, sides) => {
    const own = objects.filter(object => object.pluginId === railwayPluginId), count = own.filter(object => lineDataOf(object) !== undefined).length
    if (own.length > 0 && count !== 1) throw new Error(`a scene with trains has one railway line; this one has ${count}`)
    if (own.length > 0 && sides.length > 0) throw new Error('a scene with sides has no railway: every side would see the same trains, whatever it can see')
    if (own.length === 0) return
    const { net } = lines.opened(lineDataOf(own.find(object => lineDataOf(object) !== undefined)!)!), stations = new Set(net.stops.map(s => s.id)), stand = new Map<string, string>()
    for (const object of own) {
      const data = trainDataOf(object)
      if (data === undefined) continue
      for (const stop of data.settings.timetable) if (!stations.has(stop.station)) throw new Error(`${object.id}: the line has no station ${stop.station}; it has ${[...stations].join(', ')}`)
      for (const { from, to } of net.line.turns ?? []) if (data.settings.timetable.some(stop => stop.station === net.track(to).station)) throw new Error(`${object.id}: ${net.track(to).station} is where a train goes on from after it has changed ends; its stop there is called ${net.track(from).station}`)
      if (data.settings.ready[1] < data.settings.ready[0]) throw new Error(`${object.id}: ready names the earliest second first`)
      const { from, comes, ready, driver } = data.settings, moves = data.settings['on-the-way'] !== undefined
      if (moves && (comes > 0 || ready[1] > 0)) throw new Error(`${object.id}: a train on its way is there and runs from the beginning; leave comes and ready out`)
      if (moves && driver === 'hand') throw new Error(`${object.id}: a train on its way has a driver already; leave driver automatic, and whoever takes its seat drives it by hand from then on`)
      if (comes > 0) continue
      const place = moves ? beginsAt(net, object.id, data.settings).track : from!, other = stand.get(place)
      if (other !== undefined) throw new Error(`${object.id} and ${other} begin on the same track${moves ? ', and between two stations there is room for one' : ''}`)
      const facing = [...stand].find(([there]) => faceEachOther(net, place, there))
      if (facing !== undefined) throw new Error(`${object.id} and ${facing[1]} begin where the way to a station and the way back from it, after the train has changed ends, are the same rails: there is room for one`)
      stand.set(place, object.id)
    }
  },
})
