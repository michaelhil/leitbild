import { z } from 'zod'

// Decay heat: what the fission products and the two isotopes bred from uranium-238 still give off. Each group's store is
// a share of what it would hold after endless full power, so that a store follows power with its own time and nothing else.

/**
 * Fission products of uranium-235: 23 exponentials, MeV per fission and second, and their rates per second. Taken from our
 * wiki page on LD-01's heat and history, which has them from ANL/NSE-22/15, tables 4.6 and 4.7. They are for thermal
 * neutrons; no set for fast ones was found, so take them as good to about a tenth.
 */
const releaseMevPerS = [0.000528, 0.6859, 0.4075, 0.2194, 0.05770, 0.02253, 0.003339, 0.0009367, 0.0008090, 0.0001957, 0.00003261, 0.000007583, 0.000002519, 4.984e-7, 1.852e-7, 2.659e-8, 2.236e-9, 8.958e-12, 8.597e-11, 2.107e-14, 7.122e-16, 8.113e-17, 9.468e-17]
const ratePerS = [2.722, 1.026, 0.3142, 0.1179, 0.03437, 0.01176, 0.003607, 0.001396, 0.0006261, 0.0001892, 0.00005507, 0.00002097, 0.000009994, 0.000002540, 6.633e-7, 1.228e-7, 2.716e-8, 3.296e-9, 7.423e-10, 2.468e-10, 1.560e-13, 2.257e-14, 2.050e-14]
/** Recoverable energy of one fission, as the published fast-core calculation that uses these groups takes it. */
const fissionMev = 200
/** Uranium-239 becomes neptunium-239, and that plutonium: MeV and rate of each (standard ANS-5.1). */
const uranium = { mev: 0.474, ratePerS: 4.91e-4 }, neptunium = { mev: 0.419, ratePerS: 3.41e-6 }
/** Neutrons caught by uranium-238 for each fission in a fast oxide core. Own judgement. */
const capturesPerFission = 0.6
const secondsPerYear = 365.25 * 86_400

const productShares = releaseMevPerS.map((mev, group) => mev / ratePerS[group]! / fissionMev)
const uraniumShare = capturesPerFission * uranium.mev / fissionMev, neptuniumShare = capturesPerFission * neptunium.mev / fissionMev

const store = z.number().nonnegative()
export const decaySchema = z.object({ products: z.array(store).length(ratePerS.length), uranium239: store, neptunium239: store }).strict()
export type DecayStores = z.infer<typeof decaySchema>
/** After so many years at full power; a few of the slowest groups are then still far from full. */
export const startDecay = (years: number): DecayStores => {
  const filled = (rate: number): number => 1 - Math.exp(-rate * years * secondsPerYear)
  return { products: ratePerS.map(filled), uranium239: filled(uranium.ratePerS), neptunium239: filled(neptunium.ratePerS) }
}

/** Decay heat as a share of full power. */
export const decayShare = (stores: DecayStores): number =>
  stores.products.reduce((sum, held, group) => sum + held * productShares[group]!, 0) + stores.uranium239 * uraniumShare + stores.neptunium239 * neptuniumShare

/** On by one step at this neutron power (1: full), exact for a power that stays the same during it. */
export const stepDecay = (stores: DecayStores, neutrons: number, seconds: number): DecayStores => {
  const toward = (held: number, goal: number, rate: number): number => goal + (held - goal) * Math.exp(-rate * seconds)
  const uranium239 = toward(stores.uranium239, neutrons, uranium.ratePerS)
  return {
    products: stores.products.map((held, group) => toward(held, neutrons, ratePerS[group]!)),
    uranium239, neptunium239: toward(stores.neptunium239, (stores.uranium239 + uranium239) / 2, neptunium.ratePerS),
  }
}
