import { valueOf } from '../../plant/values.ts'

// Air cools the vessel from outside: it falls past the dampers, rises along the guard vessel and leaves by the stack. No
// fan drives it. The wiki has the law and its numbers (world/plugins/lfr-1/systems/air-cooling-and-cold-lead.md). Left out: the heat stored in the
// vessel wall and the concrete, and wind.

export interface AirCooling { readonly heatKw: number; readonly airKgPerS: number; readonly leavingC: number; readonly wallC: number }

/** The air warms by this much at the heat of the 420 °C point; the heat of air, kJ/kgK, then gives its flow. */
const nominalRiseK = 130, airHeatCapacity = 1.007
const nominalMw = valueOf('airCoolingMwAt420C')
/** Difference between the wall and the mean of the air at the two points the law is laid through. */
const nominalDifferenceK = 420 - 15 - nominalRiseK / 2
/** 1.73, from the two points: heat 1.6 times as large at 550 °C, where the wall is 446 K hotter than the mean of the air. */
const wallExponent = Math.log(valueOf('airCoolingMwAt550C') / nominalMw) / Math.log((550 - 15 - nominalRiseK * (valueOf('airCoolingMwAt550C') / nominalMw) ** (2 / 3) / 2) / nominalDifferenceK)

/**
 * The cooling with this damper position (share). The stack pulls with the root of the air's rise, so what the air carries
 * off grows with the rise; what the wall gives falls with it; the rise is where both agree. The wall is colder than the
 * lead inside by `dropKPerMw`; with 0 the temperature given is that of the wall itself.
 */
export const airCooling = (leadC: number, damper: number, outsideC: number, dropKPerMw = valueOf('wallDropKPerMw')): AirCooling => {
  const open = valueOf('damperLeakShare') + (1 - valueOf('damperLeakShare')) * damper
  const carriedMw = (riseK: number): number => nominalMw * open * 288 / (outsideC + 273) * (riseK / nominalRiseK) ** 1.5
  const givenMw = (wallC: number, riseK: number): number => nominalMw * (Math.max(0, wallC - outsideC - riseK / 2) / nominalDifferenceK) ** wallExponent
  let low = 0, high = leadC - outsideC
  for (let halving = 0; halving < 28; halving++) {
    const riseK = (low + high) / 2, mw = carriedMw(riseK)
    if (mw < givenMw(leadC - dropKPerMw * mw, riseK)) low = riseK
    else high = riseK
  }
  const riseK = (low + high) / 2, mw = carriedMw(riseK)
  return { heatKw: mw * 1_000, airKgPerS: mw * 1_000 / (airHeatCapacity * riseK), leavingC: outsideC + riseK, wallC: leadC - dropKPerMw * mw }
}

/** From fully open to shut: by their motors, and by a person on the spot who winds them shut against their springs. A spring opens them as fast as a motor. Own choice. */
const damperTravelS = 60, byHandTravelS = 600
export const moveDamper = (damper: number, asked: number, powered: boolean, seconds: number): number =>
  damper + Math.max(-seconds / (powered ? damperTravelS : byHandTravelS), Math.min(seconds / damperTravelS, asked - damper))
