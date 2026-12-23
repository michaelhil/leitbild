import { nowIso, type IsoTimestamp, type PluginRuntimeRecordingBatch, type RecordingProfileDescriptor, type SceneRecordingSelection } from '../../core/model/index.ts'
import { recordingSeriesIdFor } from '../../core/model/recording.ts'
import type { Run } from './run/run.ts'

/** Speed and handle of every train, once a second of the run: what no order says. */
export const railwayRecordingProfiles: ReadonlyArray<RecordingProfileDescriptor> = [{
  id: 'driving', title: 'Driving', description: 'Speed, handle and brake of every train.', defaultIntervalMs: 1_000, minimumIntervalMs: 200,
}]
const SIGNALS = [
  { id: 'speed', title: 'speed', quantity: 'speed', unit: 'km/h' },
  { id: 'handle', title: 'handle', quantity: 'ratio', unit: '1' },
  { id: 'brake', title: 'brake', quantity: 'ratio', unit: '1' },
] as const
export const SERIES_A_TRAIN = SIGNALS.length

export const createRecorder = (run: Run, selection: SceneRecordingSelection) => {
  const profile = railwayRecordingProfiles.find(p => p.id === selection.profileId)
  if (profile === undefined) throw new Error(`The railway has no recording profile ${selection.profileId}`)
  const every = selection.intervalMs ?? profile.defaultIntervalMs
  if (every < profile.minimumIntervalMs) throw new Error(`The railway records at most every ${profile.minimumIntervalMs} ms`)
  let next = 0, said = false, samples: PluginRuntimeRecordingBatch['samples'] = []
  return {
    /** After each step: takes the numbers when their moment has come. */
    look: (simulationTime: IsoTimestamp): void => {
      const { t, trains } = run.railway.state
      if (t < next) return
      next = t + every
      const observedAt = nowIso()
      for (const x of Object.values(trains)) if (x.stands === 'here') for (const signal of SIGNALS) {
        const value = signal.id === 'speed' ? Math.round(x.motion.speed * 360) / 100 : signal.id === 'handle' ? x.notch : Math.round(x.motion.brake * 100) / 100
        samples.push({ seriesId: recordingSeriesIdFor(x.id, signal.id), observedAt, simulationTime, elapsedMs: t, value, quality: 'good' })
      }
    },
    sample: (): PluginRuntimeRecordingBatch | undefined => {
      if (samples.length === 0) return undefined
      const batch = { samples, descriptors: said ? [] : [...run.trains.values()].flatMap(({ id, label }) => SIGNALS.map(s => ({ id: recordingSeriesIdFor(id, s.id), subjectId: id, signalId: s.id, title: `${label} ${s.title}`, valueType: 'number' as const, quantity: s.quantity, unit: s.unit }))) }
      samples = []; said = true
      return batch
    },
  }
}
