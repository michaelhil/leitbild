// A trip: the tracks a train takes between two stations, cut from the railway of the whole country. The cutting is asked of the engine's
// files (`from-files.ts`), which the session server does once for all sessions; here the cut line becomes a network to run on.
import { isRefusal, type Read } from '@leitbild/scenario'
import { createNetwork, type Network } from '../../plugins/railway/engine/network.ts'
import type { Shape } from '../../plugins/railway/line/shape.ts'
import { askFiles } from '../ask-files.ts'
import { fromFiles } from './from-files.ts'

/** What is wrong with what a line says, and what to say instead. */
export class Wrong extends Error { constructor(why: string, readonly instead: string | undefined) { super(why) } }

/** A line ready for running, and how it lies in the country: with heights, bridges, tunnels and platforms. */
export type LineInUse = { readonly net: Network; readonly shape: Shape }

/** The line from one station to another, by their names on the map. A fault is told in words: no such station, several, or no way. */
export const tripOf = async (read: Read, from: string, to: string): Promise<LineInUse> => {
  const gave = await askFiles(read, fromFiles, { from, to })
  if (isRefusal(gave)) throw new Wrong(gave.why, gave.instead)
  return { net: createNetwork(gave.line), shape: gave.shape }
}
