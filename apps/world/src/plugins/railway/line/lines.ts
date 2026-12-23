import { createNetwork, type Network } from '../engine/network.ts'
import type { LINES } from '../model.ts'
import { lineSchema } from './schema.ts'
import sarpsborgHalden from './sarpsborg-halden.json'

/** The lines that come with the plugin, each made ready for running on first use. */
const files: Readonly<Record<typeof LINES[number], unknown>> = { 'sarpsborg-halden': sarpsborgHalden }
const ready = new Map<string, Network>()
export const networkOf = (line: typeof LINES[number]): Network => {
  const had = ready.get(line)
  if (had !== undefined) return had
  const net = createNetwork(lineSchema.parse(files[line]))
  ready.set(line, net); return net
}
