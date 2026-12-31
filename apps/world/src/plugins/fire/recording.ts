// The truth of every fire, which the map never shows: its numbers once a second of the scene, every event of the law when it happens, and
// once, when it is lit, the seed and the numbers that were drawn for it. Read through the scene's recording like any other.
import { nowIso, type IsoTimestamp, type PluginRuntimeRecordingBatch, type RecordingProfileDescriptor, type SceneRecordingSelection } from '../../core/model/index.ts'
import { recordingSeriesIdFor } from '../../core/model/recording.ts'
import type { FireEvent } from '../../engines/fire/laws/law/fire.ts'
import { fireObjectId, NOTHING, type BurningFire } from '../../engines/fire/laws/model.ts'

export const fireRecordingProfiles: ReadonlyArray<RecordingProfileDescriptor> = [{
  id: 'truth', title: 'The truth of every fire',
  description: 'Heat release, energy burnt, burning area, water flowing, water left and stage of every fire; every event of the law; the seed and each drawn number.',
  defaultIntervalMs: 1_000, minimumIntervalMs: 1_000,
}]

const EVERY_SECOND = [
  { id: 'heat-release', title: 'heat release', valueType: 'number', quantity: 'power', unit: 'kW' },
  { id: 'energy-burnt', title: 'energy burnt', valueType: 'number', quantity: 'energy', unit: 'MJ' },
  // The surface the fire has taken, wetted or not: what the water must cover.
  { id: 'burning-area', title: 'burning area', valueType: 'number', quantity: 'area', unit: 'm2' },
  { id: 'water-flowing', title: 'water flowing', valueType: 'number', quantity: 'flow', unit: 'l/min' },
  { id: 'water-left', title: 'water left', valueType: 'number', quantity: 'volume', unit: 'l' },
  { id: 'stage', title: 'stage', valueType: 'string' },
] as const
const WHEN_IT_HAPPENS = [{ id: 'event', title: 'event', valueType: 'string' }] as const
const ONCE = [
  { id: 'seed', title: 'seed', valueType: 'string' },
  { id: 'kind', title: 'kind', valueType: 'string' },
  { id: 'burning-for', title: 'burnt already when lit', valueType: 'number', quantity: 'time', unit: 's' },
  { id: 'growth', title: 'growth', valueType: 'number', unit: 'kW/s2' },
  { id: 'peak', title: 'peak heat release', valueType: 'number', quantity: 'power', unit: 'kW' },
  { id: 'energy', title: 'energy', valueType: 'number', quantity: 'energy', unit: 'MJ' },
  { id: 'drawn', title: 'which numbers were drawn', valueType: 'string' },
] as const
const SIGNALS = [...EVERY_SECOND, ...WHEN_IT_HAPPENS, ...ONCE]
export type FireSignal = typeof SIGNALS[number]['id']
export const SERIES_A_FIRE = SIGNALS.length

/** The numbers of a second are written to the thousandth: finer than anything they are read for. What was drawn is written as it is. */
const fine = (value: number): number => Math.round(value * 1_000) / 1_000

export const createRecorder = (selection: SceneRecordingSelection, seed: string, sceneTime: (s: number) => IsoTimestamp) => {
  const profile = fireRecordingProfiles.find(p => p.id === selection.profileId)
  if (profile === undefined) throw new Error(`Fire has no recording profile ${selection.profileId}`)
  const everyMs = selection.intervalMs ?? profile.defaultIntervalMs
  if (everyMs < profile.minimumIntervalMs || everyMs % 1_000 !== 0) throw new Error('Fire records by the whole second of the scene: every 1000 ms, or a whole number of seconds')
  const everyS = everyMs / 1_000
  const described = new Set<string>()
  let samples: PluginRuntimeRecordingBatch['samples'] = [], descriptors: PluginRuntimeRecordingBatch['descriptors'] = []
  const put = (fire: BurningFire, s: number, signal: FireSignal, value: number | string, as: (value: number) => number = fine): void => {
    const subjectId = fireObjectId(fire.call)
    if (!described.has(subjectId)) {
      described.add(subjectId)
      descriptors.push(...SIGNALS.map(({ id, title, valueType, ...more }) => ({ id: recordingSeriesIdFor(subjectId, id), subjectId, signalId: id, title: `Fire at ${fire.call}: ${title}`, valueType, ...more })))
    }
    samples.push({ seriesId: recordingSeriesIdFor(subjectId, signal), observedAt: nowIso(), simulationTime: sceneTime(s), elapsedMs: s * 1_000, value: typeof value === 'number' ? as(value) : value, quality: 'good' })
  }
  return {
    /** When it is lit: what it is, and what was drawn for it. */
    lit: (fire: BurningFire): void => {
      put(fire, fire.litS, 'seed', seed); put(fire, fire.litS, 'kind', fire.kind)
      // At a false alarm nothing burns, so there is nothing more to say of it.
      if (fire.kind === NOTHING) return
      put(fire, fire.litS, 'burning-for', fire.burningForS)
      const asItIs = (value: number): number => value
      put(fire, fire.litS, 'growth', fire.curve.growth, asItIs); put(fire, fire.litS, 'peak', fire.curve.peakKW, asItIs); put(fire, fire.litS, 'energy', fire.curve.energyMJ, asItIs)
      put(fire, fire.litS, 'drawn', fire.drawn.length === 0 ? 'none' : fire.drawn.join(' '))
      put(fire, fire.litS, 'event', 'lit' satisfies FireEvent)
    },
    /** After the second that ends at `s`: its numbers when their moment has come, or when the fire has just ended, and what happened in it. */
    second: (fire: BurningFire, s: number, usedL: number, happened: ReadonlyArray<FireEvent>, over: boolean): void => {
      if ((s - fire.litS) % everyS === 0 || over) {
        const { burning, water } = fire.fire
        put(fire, s, 'heat-release', burning.nowKW); put(fire, s, 'energy-burnt', burning.burntMJ); put(fire, s, 'burning-area', burning.areaM2)
        put(fire, s, 'water-flowing', usedL * 60); put(fire, s, 'water-left', water.tankL); put(fire, s, 'stage', burning.stage)
      }
      for (const event of happened) put(fire, s, 'event', event)
    },
    batch: (): PluginRuntimeRecordingBatch | undefined => {
      if (samples.length === 0) return undefined
      const batch = { descriptors, samples }
      samples = []; descriptors = []
      return batch
    },
  }
}
export type Recorder = ReturnType<typeof createRecorder>
