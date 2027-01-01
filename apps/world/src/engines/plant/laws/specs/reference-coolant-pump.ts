import { COMMON, convert, read, resolve } from '@shared/components'
import type { StatedValue, StatedValues } from './reference-setpoints.ts'

// What the reference PWR's coolant pumps take from the shared component of the same name
// (packages/components/src/common/reactor-coolant-pump): the pump is described there once, for both apps, and each
// number comes with its class and evidence. The template states only what is the loop's and not the pump's: how fast the
// loop's water follows, the height natural circulation works over, and which loop it is.

/** The shared component library, read once for the plugin. */
export const sharedLibrary = read([COMMON])
const referenceCoolantPumpComponent = 'reactor-coolant-pump'

const taken = (fact: string, unit: StatedValue['unit'], key: string): StatedValue => {
  const answer = resolve(sharedLibrary, referenceCoolantPumpComponent, fact)
  const value = answer.status === 'value' && typeof answer.value === 'number' ? convert(sharedLibrary.words, answer.value, answer.unit ?? '1', unit) : `${answer.status}: ${answer.trail.join('; ')}`
  if (typeof value !== 'number') throw new Error(`shared reactor coolant pump, ${fact}: ${String(value)}`)
  return {
    label: `Reactor coolant pump: ${String(sharedLibrary.comps.get(referenceCoolantPumpComponent)!.props[fact]!.decl.label)}`, value, unit,
    class: answer.stmt!.class as StatedValue['class'], evidence: String(answer.stmt!.evidence), at: [{ owner: 'component', id: 'rcp*', key }],
  }
}

export const referenceCoolantPump = {
  values: {
    'coolant-pump-flow': taken('rated-flow', 'kg/s', 'nominalFlowKgPerS'),
    'coolant-pump-pressure-rise': taken('rated-pressure-rise', 'Pa', 'nominalHeadPa'),
    'coolant-pump-shutoff-pressure-rise': taken('shutoff-pressure-rise', 'Pa', 'shutoffHeadPa'),
    'coolant-pump-speed': taken('rated-speed', 'rpm', 'nominalSpeedRpm'),
    'coolant-pump-efficiency': taken('efficiency', '1', 'hydraulicEfficiencyFraction'),
    'coolant-pump-water-density': taken('rated-density', 'kg/m3', 'fluidDensityKgPerM3'),
    'coolant-pump-coastdown': taken('coastdown-time', 's', 'coastdownTimeConstantS'),
    'coolant-pump-start': taken('start-time', 's', 'runUpTimeS'),
  },
  ordered: [],
} satisfies StatedValues
