// The bay of a unit: where it and the grid meet. The unit says in its own bay whether it is joined and what it gives, and reads in the
// bay connected with it what the grid has there. A unit whose bay is connected with none runs on the grid of its own model.
//
// A fault at the station's own side cuts it off: it stays cut off, whatever the grid has there, until the supply is ordered back.
import type { Data, Named, Read, Variables } from '@leitbild/scenario'
import { processPlantElectricalBoundaries, processPlantElectricalPortsAt } from '../../plugins/process-plant/electrical-ports.ts'
import type { VariablePath } from '../../plugins/process-plant/graph/index.ts'
import type { ProcessPlantRuntimeInstance } from '../../plugins/process-plant/runtime-instance.ts'
import type { OffsiteIsolation } from '../../plugins/process-plant/sim/offsite-isolation.ts'

const BAY = 'grid/bay'
/** The law marks what it tells with an hour, and nobody reads it here. */
const NO_HOUR = new Date(0).toISOString() as Parameters<typeof processPlantElectricalPortsAt>[0]['at']

export const bayOf = (unit: ProcessPlantRuntimeInstance, carried: Data | null | undefined) => {
  const [boundary, more] = processPlantElectricalBoundaries(unit.plant)
  if (boundary === undefined || more !== undefined) throw new Error('the plant is made for one bay to the grid')
  const { component: { id }, port } = boundary, own = (local: string): VariablePath => `${id}.${local}` as VariablePath
  let cut = (carried as { readonly offsiteIsolations?: readonly OffsiteIsolation[] } | null | undefined)?.offsiteIsolations ?? []
  const bayIn = (read: Read): string | undefined => read.moves.find(name => read.component(name)!.ofs.includes(BAY))
  /** What the grid says in its bay. Undefined: the unit is connected with no grid, or that grid has said nothing yet. */
  const gridAt = (read: Read): Named<Data> | undefined => {
    const bay = bayIn(read), others = bay === undefined ? [] : read.component(bay)!.connected.map(name => read.component(name))
    const variables = others.find(other => other?.ofs.includes(BAY))?.variables
    return typeof variables?.powered === 'boolean' ? variables : undefined
  }
  return {
    /** What was ordered of the supply from the grid: a fault takes it away, and an order brings it back. */
    ordered: (path: string, to: number | boolean): void => { if (path === own('available')) cut = to === false ? [{ portId: port.id, cause: 'a fault of the station' }] : [] },
    /** Puts into the plant what the grid has now. No voltage found there is none: the plant takes it as a lost supply. */
    takesIn: (read: Read): void => {
      const grid = gridAt(read)
      if (grid === undefined) return
      const { powered, voltage, frequency } = grid, live = cut.length === 0 && powered === true && typeof voltage === 'number' && typeof frequency === 'number'
      const put = (local: string, value: number | boolean): void => unit.runtime.writeCommand({ type: 'setVariable', path: own(local), value })
      put('available', live)
      put('voltageFraction', live ? voltage / port.nominalKv : 0)
      if (live) put('frequencyHz', frequency)
    },
    gives: (read: Read): Variables => {
      const bay = bayIn(read), state = processPlantElectricalPortsAt({ plant: unit, connected: true, at: NO_HOUR })[0]!.state!
      return bay === undefined ? {} : { [bay]: { joined: state.connected, power: +state.activePowerMw.toPrecision(6) } }
    },
    /** As the plant's own form of what is kept has it. */
    cutOff: (plant: string): ReadonlyMap<string, readonly OffsiteIsolation[]> => new Map([[plant, cut]]),
  }
}
