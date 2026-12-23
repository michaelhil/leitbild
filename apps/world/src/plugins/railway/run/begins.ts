import type { Network, Place } from '../engine/network.ts'
import type { TrainSettings } from '../model.ts'

/** m a train stands before the signal it begins at. */
const BEGINS_BEFORE = 20
export const beginsAt = (net: Network, id: string, s: Pick<TrainSettings, 'from' | 'direction'>): Place => {
  const signal = net.signalsOn(net.track(s.from).id, s.direction).at(-1)
  if (signal === undefined || signal.kind !== 'exit') throw new Error(`${id}: there is no signal at the end of track ${s.from} for a train that runs ${s.direction}`)
  return { track: s.from, at: signal.at + (s.direction === 'down' ? -BEGINS_BEFORE : BEGINS_BEFORE) }
}
