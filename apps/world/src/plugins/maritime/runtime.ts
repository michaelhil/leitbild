// The vessels of a scene: each sails its route by the sea package's law (@leitbild/sea, passage.ts), ten steps to a second of scene time. They are
// objects of the scene, told about once a second for the map, and written into its record whenever what one does changes.
import { begins, berthOf, giveBack, hold, KNOT, leave, MISSES, ONLY_GUIDED, DOCK_MISSES, orderedOf, sailOn, steer, STEP, takeOver, toGo, type Voyage } from '@leitbild/sea'
import { geoJsonLineStringSchema, geoPointFromLonLat, meters, nowIso, type IsoTimestamp, type OperationalObject } from '../../core/model/index.ts'
import type { CommandOrigin, PluginRuntimeAdapter, PluginRuntimeEvent, PluginRuntimeEventHandler } from '../../simulation/protocol.ts'
import { createSceneStepper } from '../../simulation/scene-stepper.ts'
import { MARITIME_VESSELS, maritimeCapabilities, maritimeCommandId, maritimeInputs, type MaritimeOrder } from './capabilities.ts'
import { maritimePluginId, maritimeRuntimeId, placeOf, sailingOf, savedRun, vesselDataOf, type Hand, type RunState, type Sailing, type VesselData } from './model.ts'

const STEP_MS = Math.round(STEP * 1_000)
/** m/s: one that is slower is told of once more, and then only when something is ordered or changes. The law takes the last of its way off ever more slowly, and never all of it. */
const MOVES = 0.001

const vesselsOf = (objects: Iterable<OperationalObject>): Map<string, Sailing> => new Map([...objects].flatMap(object => { const data = vesselDataOf(object); return data === undefined ? [] : [[object.id, sailingOf(data.settings)] as const] }))

/** What a vessel does, in the words of its object. */
const nowOf = ({ settings }: VesselData, { route }: Sailing, v: Voyage, hand: Hand | undefined): VesselData['now'] => {
  const { course, speed } = orderedOf(v)
  return {
    does: v.does.is, berth: settings.route[berthOf(route, v)]!.berth!.name, astern: v.ends < 0, ...(v.does.is === 'stopped' ? { why: v.does.why } : {}),
    ...(v.waits === undefined ? {} : { waits: v.waits }), ...(hand === undefined ? {} : { hand: { by: hand.name, course: +course.toFixed(1) % 360, knots: +(speed / KNOT).toFixed(1) } }),
  }
}

/** Who gives an order: a person by the mark of their page, else all agents as one, or the scene. */
const giverOf = (origin: CommandOrigin | undefined, { holder, name }: { readonly holder?: string | undefined; readonly name?: string | undefined }): Hand | undefined =>
  origin === 'ai' ? { mark: 'ai', name: 'an agent' } : origin === 'system' ? { mark: 'system', name: 'the scene' } : origin === 'person' ? { mark: `person:${holder ?? ''}`, name: name ?? '' } : undefined

/** The object of a vessel where its voyage has it. */
const objectAt = (object: OperationalObject, data: VesselData, sailing: Sailing, v: Voyage, hand: Hand | undefined): OperationalObject => {
  const at = nowIso(), { lon, lat } = placeOf(sailing, v.m), now = nowOf(data, sailing, v, hand), goes = toGo(sailing.f, sailing.route, v), n = data.settings.route.length
  const points = v.way === 1 ? data.settings.route : [...data.settings.route].reverse()
  return {
    ...object, revision: object.revision + 1, timestamps: { ...object.timestamps, updatedAt: at }, pluginData: { ...data, now },
    operational: { ...object.operational, status: now.does },
    spatial: {
      frame: object.spatial.frame,
      position: { point: geoPointFromLonLat(lon, lat), headingDeg: v.m.heading, speedMps: Math.abs(v.m.speed), accuracyM: meters(1), observedAt: at },
      ...(goes === undefined ? {} : { route: {
        planned: geoJsonLineStringSchema.parse({ type: 'LineString', coordinates: points.map(point => point.at) }), etaSeconds: Math.round(goes.seconds), source: 'simulator' as const,
        // the next point of the way it goes, from which on the map draws what is left
        progress: { segmentIndex: v.way === 1 ? v.at + 1 : n - v.at, remainingDistanceM: meters(goes.metres), updatedAt: at },
      } }),
    },
  }
}

export const createMaritimeRuntimeAdapter = (): PluginRuntimeAdapter => ({
  id: maritimeRuntimeId, version: '1.0.0', pluginId: maritimePluginId, clock: 'simulation', capabilities: maritimeCapabilities,
  refuseRestore: ({ objects, runtimeState }) => {
    const odd = objects.find(object => vesselDataOf(object) === undefined)
    if (odd !== undefined) throw new Error(`what is kept of ${odd.id} is not how a vessel is kept now`)
    const vessels = vesselsOf(objects); if (vessels.size > 0) savedRun(vessels, runtimeState)
  },
  connect: async config => {
    const clock = config.sceneClock
    if (clock === undefined) throw new Error('Vessels sail by their scene\'s clock, and this one has none')
    const objects = new Map((config.initialObjects ?? config.scene.initialObjects).filter(o => o.pluginId === maritimePluginId).map(o => [o.id, o])), vessels = vesselsOf(objects.values()), asOpened = new Map(objects)
    const kept = vessels.size === 0 || config.initialObjects === undefined ? undefined : savedRun(vessels, await config.runtimeStateStore?.load())
    const voyages = new Map([...vessels].map(([id, { f, route }]) => [id, kept?.voyages[id] ?? begins(f, route)]))
    const hands = new Map<string, Hand>(Object.entries(kept?.hands ?? {}))
    let atMs = kept?.atMs ?? 0, pending: PluginRuntimeEvent[] = []
    const handlers = new Set<PluginRuntimeEventHandler>()
    const upsert = (id: string, history: 'record' | 'snapshot-only', cause?: string): PluginRuntimeEvent => {
      const was = objects.get(id as OperationalObject['id'])!, object = objectAt(was, vesselDataOf(was)!, vessels.get(id)!, voyages.get(id)!, hands.get(id))
      objects.set(object.id, object)
      return { type: 'object.upserted', object, history, at: object.timestamps.updatedAt, provenance: { source: 'simulator', adapterId: maritimeRuntimeId, ...(cause === undefined ? {} : { causedByCommandId: cause }) } as PluginRuntimeEvent['provenance'] }
    }
    /** One step of the law; the vessels that now do something else. */
    const step = (): string[] => {
      const others: string[] = []
      for (const [id, { f, route }] of vessels) {
        const was = voyages.get(id)!, next = sailOn(f, route, was)
        voyages.set(id, next)
        if (next.does.is !== was.does.is) others.push(id)
      }
      atMs += STEP_MS
      return others
    }
    // A server that died saved the run up to ten seconds before the scene's own record. What the record already has is not told again, and what it lacks is told now.
    if (kept !== undefined) while (Date.parse(config.scene.world.startsAt) + atMs + STEP_MS <= Date.parse(clock.read().currentTime)) step()
    for (const id of voyages.keys()) {
      const event = upsert(id, 'record'), was = vesselDataOf(asOpened.get(id as OperationalObject['id'])!)!.now
      if (event.type === 'object.upserted' && !Bun.deepEquals(vesselDataOf(event.object)!.now, was)) pending.push(event)
    }
    const tell = (): void => {
      if (handlers.size === 0) return
      const events = [...pending, ...[...voyages].filter(([id, v]) => Math.max(Math.abs(v.m.speed), objects.get(id as OperationalObject['id'])!.spatial.position?.speedMps ?? 0) > MOVES).map(([id]) => upsert(id, 'snapshot-only'))]
      pending = []
      if (events.length === 0) return
      for (const handler of handlers) handler({ type: 'event.emission', runtimeId: maritimeRuntimeId, emittedAt: nowIso(), events })
    }
    const stepper = createSceneStepper<RunState>({
      runtimeId: maritimeRuntimeId, label: 'The vessels', clock, startsAt: config.scene.world.startsAt, stepMs: STEP_MS, reachedMs: () => atMs,
      step: () => { for (const id of step()) pending.push(upsert(id, 'record')) },
      tell,
      ...(config.runtimeStateStore === undefined ? {} : { store: config.runtimeStateStore }), readState: () => ({ atMs, voyages: Object.fromEntries(voyages), hands: Object.fromEntries(hands) }),
    })
    if (vessels.size > 0) await stepper.begin()

    /** Carries an order out, or says why not. One vessel is one person's, one agent's or the scene's at a time, and nobody orders it but them; a person may take it from
     *  whoever has it, an agent and the scene only from nobody. */
    const carryOut = (kind: MaritimeOrder, raw: unknown, origin: CommandOrigin | undefined): string | undefined => {
      const input = maritimeInputs[kind].parse(raw) as { readonly vessel: string; readonly holder?: string; readonly name?: string; readonly over?: boolean; readonly order?: 'leave' | 'hold'; readonly course?: number; readonly knots?: number }
      const id = input.vessel, sailing = vessels.get(id), v = voyages.get(id), has = hands.get(id), giver = giverOf(origin, input)
      if (sailing === undefined || v === undefined) return `There is no vessel ${id}`
      if (giver === undefined) return 'Nobody is known to give this order'
      if (kind !== 'vessel.order' && origin === 'person' && input.holder === undefined) return 'The page has to say which person it is'
      if (kind === 'control.take') {
        if (origin === 'person' && giver.name === '') return 'Type your name first'
        if (has !== undefined && has.mark !== giver.mark && !(origin === 'person' && input.over === true)) return `${has.name} has it`
        // it goes on as it was ordered when it changes hands
        const next = has === undefined ? takeOver(v) : v
        if (typeof next === 'string') return next
        voyages.set(id, next); hands.set(id, giver); return undefined
      }
      if (has !== undefined && has.mark !== giver.mark) return `${has.name} has it`
      const next = kind === 'vessel.order' ? input.order === 'hold' ? hold(sailing.f, sailing.route, v) : leave(v)
        : kind === 'course.set' ? steer(sailing.f, v, { course: input.course, speed: input.knots === undefined ? undefined : input.knots * KNOT }) : giveBack(sailing.f, sailing.route, v)
      if (typeof next === 'string') return next
      voyages.set(id, next); if (kind === 'control.give') hands.delete(id)
      return undefined
    }

    const soon = (seconds: number): IsoTimestamp => new Date(Date.parse(config.scene.world.startsAt) + atMs + seconds * 1_000).toISOString() as IsoTimestamp
    return {
      getSnapshot: async () => ({ sceneId: config.sceneId, objects: [...objects.values()], capturedAt: nowIso() }),
      subscribe: handler => { handlers.add(handler); return () => { handlers.delete(handler) } },
      sendCommand: async (command, { origin }) => {
        const reject = (reason: string) => ({ ok: false as const, commandId: command.id, rejectedAt: nowIso(), reason })
        const kind = (Object.keys(maritimeInputs) as MaritimeOrder[]).find(order => maritimeCommandId(order) === command.kind)
        if (kind === undefined) return reject(`The vessels take no command ${command.kind}`)
        try {
          // it takes effect now, not at the step the server last had time for
          await stepper.setClock(clock.read())
          const failed = stepper.failed(), why = failed === undefined ? carryOut(kind, command.payload, origin) : `The vessels have stopped after a fault: ${failed}`
          if (why !== undefined) return reject(why)
          pending.push(upsert((command.payload as { readonly vessel: string }).vessel, 'record', command.id))
          await stepper.save(); tell()
          return { ok: true, commandId: command.id, acceptedAt: nowIso() }
        } catch (error) { return reject(error instanceof Error ? error.message : String(error)) }
      },
      invokeQuery: async query => {
        if (query.capabilityId !== MARITIME_VESSELS) throw new Error(`The vessels have no query ${query.capabilityId}`)
        const failed = stepper.failed(), { holder } = maritimeCapabilities[0]!.input.parse(query.input) as { readonly holder?: string }
        if (failed !== undefined) throw new Error(`The vessels have stopped after a fault: ${failed}`)
        return {
          vessels: [...vessels].map(([id, sailing]) => {
            const object = objects.get(id as OperationalObject['id'])!, v = voyages.get(id)!, has = hands.get(id), { does, berth, why, waits, hand } = nowOf(vesselDataOf(object)!, sailing, v, has), goes = toGo(sailing.f, sailing.route, v), { lon, lat } = placeOf(sailing, v.m)
            return {
              id, label: object.label, at: [+lon.toFixed(7), +lat.toFixed(7)], heading: +v.m.heading.toFixed(1), knots: +(v.m.speed / KNOT).toFixed(1), does, berth, guided: does === 'guided-in' || does === 'guided-out',
              ...(why === undefined ? {} : { why }), ...(waits === undefined ? {} : { waits }), ...(hand === undefined ? {} : { hand: { ...hand, mine: holder !== undefined && has!.mark === `person:${holder}` } }), ...(goes === undefined ? {} : { metresToGo: Math.round(goes.metres), thereAbout: soon(goes.seconds) }), ...(v.does.is === 'lies' && waits === undefined ? { leaves: soon(v.does.until - v.m.t) } : {}),
              assumed: sailing.f.assumed,
            }
          }),
          leavesOut: { onOpenWater: MISSES, whereItDocks: DOCK_MISSES, whereItIsGuided: ONLY_GUIDED },
        }
      },
      observeCommittedEvents: async () => {},
      validateObjectDeletion: objectId => { if (objects.has(objectId)) throw new Error('A vessel cannot be taken out while the scene plays') },
      setClock: async to => { if (vessels.size > 0) await stepper.setClock(to) },
      advanceTo: async to => { if (vessels.size > 0) await stepper.advanceTo(to) },
      checkpoint: async () => { if (vessels.size > 0) await stepper.save() },
      health: stepper.health,
      close: async () => { await stepper.close(); handlers.clear() },
    }
  },
})
