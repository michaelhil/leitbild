import { valueOf } from '../../plant/values.ts'
import { heatedM } from './core.ts'
import { columnPa, lossPower } from './lead-circuit.ts'

// What slag does to the flow through the core. It is caught at the inlets of the assemblies and closes them bit by bit,
// one assembly more than the others. All assemblies have the same pressure over them, so the one that is closed most
// gets less lead, and the others a little more. Lead that is hotter than its neighbours' is lighter and pulls itself up:
// nothing beside the pumps at power, but most of what is left when they stand.
// Own reckoning: nobody has published such a measurement for a core like ours.

/** Of an assembly's pressure loss, the part its inlet takes in a clean core. */
const inletShare = 0.3
/** The average assembly closes by this part of what the worst one does. */
const averageShare = 1 / 3
/** Lead always finds some way through slag. */
const mostClosed = 0.97

/** Share of the worst assembly's inlet that is closed. */
const closedShare = (slagKg: number): number => Math.min(mostClosed, slagKg / valueOf('slagClosesKg'))
const lossTimes = (closed: number): number => 1 - inletShare + inletShare / (1 - closed) ** 2

/** Pressure loss of the whole core against a clean one at the same flow. */
export const coreLossTimes = (slagKg: number): number => lossTimes(closedShare(slagKg) * averageShare)
/** To a power, with the sign kept: lead can run down through the core. */
const signed = (value: number, power: number): number => Math.sign(value) * Math.abs(value) ** power
/**
 * Flow of the worst assembly, as if the whole core were like it. The others leave a pressure over it; to that comes the
 * pull of its own lead, warmer than theirs by so much over the heated length. The lead above that length is left out.
 */
export const hottestKgPerS = (slagKg: number, coreKgPerS: number, warmerK: number): number => {
  const full = valueOf('leadFlowKgPerS')
  const over = coreLossTimes(slagKg) * signed(coreKgPerS / full, lossPower) + columnPa(warmerK, heatedM) / valueOf('coreLossPa')
  return full * signed(over / lossTimes(closedShare(slagKg)), 1 / lossPower)
}
