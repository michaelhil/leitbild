import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'
import { leadDensity } from './lead-circuit.ts'

// The rods. Two banks shut the reactor down: heavy rods that sink in lead, and light rods that float in it and are pushed
// in by springs. Each has its own motion and its own end switch. Their drives draw them out again, first the heavy ones.
// Four regulating rods hold the power; motors move them. Left out: a stuck rod and a lost spring.

const share = z.number().min(0).max(1)
const bankSchema = z.object({ /** Metres in, from fully out. */ inM: z.number().nonnegative(), mPerS: z.number().nonnegative() }).strict()
export const rodsSchema = z.object({
  /** From a trip on until both banks are out again. */
  shutDown: z.boolean(),
  /** Since the magnets let go; it stops counting once the rods are free. */
  secondsReleased: z.number().nonnegative(),
  gravity: bankSchema, spring: bankSchema,
  /** The four regulating rods: 0 fully in, 1 fully out. */
  regulating: z.array(share).length(4),
  /** The outlet temperature the automatic goes for now: on its way up to the one of full power, or there. */
  courseC: z.number(),
  /** By hand, a rise that was too fast stopped them on their way: they stand at this share until another is asked for. 0: nothing stopped them. The unit puts the order back to it, so that every place asked for afterwards counts. */
  stoppedAt: share,
  /** How long the regulating rods have not moved, up to an hour: only then does a count or a rate say how the reactor stands. */
  stillS: z.number().min(0).max(3_600),
}).strict()
export type RodState = z.infer<typeof rodsSchema>
type Bank = z.infer<typeof bankSchema>

/** Where the regulating rods start: about eleven months of fuel use still in hand. */
export const startWithdrawn = 0.6
export const startRods = (): RodState => ({ shutDown: false, secondsReleased: 0, gravity: { inM: 0, mPerS: 0 }, spring: { inM: 0, mPerS: 0 }, regulating: Array.from({ length: 4 }, () => startWithdrawn), courseC: valueOf('coreOutletC'), stoppedAt: 0, stillS: 3_600 })

/** What a shutdown rod is built to. */
export interface RodBuild { readonly kg: number; readonly litres: number; /** Newtons at the top; half of it at the bottom. */ readonly springN: number }
export const gravityRod: RodBuild = { kg: valueOf('gravityRodKg'), litres: valueOf('gravityRodLitres'), springN: 0 }
export const springRod: RodBuild = { kg: valueOf('springRodKg'), litres: valueOf('springRodLitres'), springN: valueOf('springRodForceN') }

/** Own choice: cross-section of the absorber, and the share of the guide tube it fills. */
const rodM2 = 0.01, filled = 0.29
/** The lead a rod pushes aside moves with it: this much of what it displaces. */
const leadMoved = filled / (1 - filled)
/** The throttled foot of the guide tube lets this much of the core's pressure loss act on the rod. */
const pushShare = 0.05
const rodStepS = 0.02
const strokeM = valueOf('rodStrokeM')

/** A free rod after one small step: weight, spring, buoyancy, drag (its factor 2 cancels the half) and the push of the pumps. */
export const fall = (rod: RodBuild, { inM, mPerS }: Bank, leadC: number, flowShare: number, seconds: number): Bank => {
  const density = leadDensity(leadC), m3 = rod.litres / 1_000
  const newtons = (rod.kg - density * m3) * 9.81 + rod.springN * (1 - 0.5 * inM / strokeM)
    - density * rodM2 * (mPerS / (1 - filled)) ** 2 - pushShare * valueOf('coreLossPa') * rodM2 * flowShare * Math.abs(flowShare)
  // The latch of the rod's drive holds it against moving out.
  const speed = Math.max(0, mPerS + newtons / (rod.kg + leadMoved * density * m3) * seconds), reached = inM + speed * seconds
  return reached >= strokeM ? { inM: strokeM, mPerS: 0 } : { inM: reached, mPerS: speed }
}

export const insertion = (bank: Bank): number => bank.inM / strokeM
/** The end switch of a bank. */
export const bankIn = (bank: Bank): boolean => bank.inM >= strokeM
/** Both banks quite out: only then may the regulating rods leave the core. */
export const banksOut = ({ gravity, spring }: RodState): boolean => gravity.inM <= 0 && spring.inM <= 0

/** Worth of a rod as a share of its whole, by how far it covers the core: little at the ends, most in the middle. */
export const worthShare = (covered: number): number => covered - Math.sin(2 * Math.PI * covered) / (2 * Math.PI)
/** Reactivity of all rods, counted from where they stand at the start, pcm. */
export const rodPcm = (rods: RodState): number =>
  -valueOf('shutdownBankPcm') * (worthShare(insertion(rods.gravity)) + worthShare(insertion(rods.spring)))
  + valueOf('regulatingRodPcm') * rods.regulating.reduce((sum, withdrawn) => sum + worthShare(withdrawn) - worthShare(startWithdrawn), 0)

/** The regulating rods cover the 1.3 m of the core. */
const regulatingStrokeMm = 1_300
/** In automatic the rods move at full speed from this error on, and slower the smaller it is. Own setting. */
const fullSpeedErrorK = 20

export interface RodOrders {
  /** The magnets let both banks go. */
  readonly release: boolean
  /** The drives draw the banks out, the gravity bank first; else they hold them where they are. */
  readonly draw: boolean
  readonly automatic: boolean
  /** On automatic with no reading to go by: they stand where they are. */
  readonly onHold: boolean
  /** By hand: share withdrawn asked for. */
  readonly asked: number
  /** Too much power holds the regulating rods from going further out, by hand too. */
  readonly mayGoOut: boolean
  /** So does power that rises too fast, below a tenth of full power. */
  readonly risesTooFast: boolean
  /** From a trip on and through a start: the feedwater holds the lead and follows no load. */
  readonly holdsLead: boolean
}
export interface RodSurroundings {
  /** Lead leaving the core. */
  readonly leadC: number
  /** What the thermometer shows that the automatic goes by. */
  readonly shownC: number
  /** Where the outlet would settle with the power, flow and inlet of now. Fuel and lead take some ten seconds to show at the outlet what a rod has done, so the automatic goes by both. */
  readonly settlingC: number
  readonly flowShare: number
}

/** The rods after one step, and what they gave at the end of each small part of it: one part while the banks stand. */
export const stepRods = (rods: RodState, orders: RodOrders, around: RodSurroundings, seconds: number): { readonly rods: RodState; readonly pcm: ReadonlyArray<number> } => {
  const drawnM = valueOf('shutdownRodDrawMmPerS') / 1_000 * seconds, onDrive = (bank: Bank, draw: boolean): Bank => ({ inM: draw ? Math.max(0, bank.inM - drawnM) : bank.inM, mPerS: 0 })
  const standing = orders.release ? rods : { ...rods, secondsReleased: 0, gravity: onDrive(rods.gravity, orders.draw), spring: onDrive(rods.spring, orders.draw && rods.gravity.inM <= 0) }
  const shutDown = orders.release || rods.shutDown && !banksOut(standing)
  // At a start the outlet goes on from where a person has brought it, as slowly as the lead may warm.
  const goal = valueOf('coreOutletC'), courseC = Math.min(goal, orders.automatic && !shutDown ? rods.courseC + (orders.onHold ? 0 : valueOf('cooldownKPerH') / 3_600 * seconds) : orders.holdsLead ? around.shownC : goal)
  const isOut = rods.regulating.reduce((sum, one) => sum + one, 0) / rods.regulating.length, stillStopped = rods.stoppedAt > 0 && Math.abs(orders.asked - rods.stoppedAt) < 1e-6
  const stoppedAt = orders.automatic || shutDown ? 0 : stillStopped ? rods.stoppedAt : orders.risesTooFast && orders.asked > isOut ? Math.floor(1_000 * isOut) / 1_000 : 0
  const furtherOut = orders.mayGoOut && !orders.risesTooFast && stoppedAt === 0
  const furthest = seconds * valueOf('regulatingRodMmPerS') / regulatingStrokeMm
  const regulating = rods.regulating.map(withdrawn => {
    const wanted = shutDown ? -withdrawn : orders.automatic ? orders.onHold ? 0 : furthest * (courseC - (around.shownC + around.settlingC) / 2) / fullSpeedErrorK : orders.asked - withdrawn
    // A rod has two ends, and its motor one speed.
    return Math.min(1, Math.max(0, withdrawn + Math.max(-furthest, Math.min(furtherOut ? furthest : 0, wanted))))
  })
  const stillS = regulating.some((withdrawn, index) => Math.abs(withdrawn - rods.regulating[index]!) > 1e-9) ? 0 : Math.min(3_600, rods.stillS + seconds)
  const moved: RodState = { ...standing, shutDown, regulating, courseC, stoppedAt, stillS }
  if (!orders.release || (bankIn(rods.gravity) && bankIn(rods.spring))) return { rods: moved, pcm: [rodPcm(moved)] }
  const parts = Math.max(1, Math.round(seconds / rodStepS)), pcm: number[] = []
  let { gravity, spring, secondsReleased } = rods
  for (let part = 0; part < parts; part++) {
    secondsReleased += seconds / parts
    if (secondsReleased > valueOf('shutdownRodDelayS') + 1e-9) {
      gravity = fall(gravityRod, gravity, around.leadC, around.flowShare, seconds / parts)
      spring = fall(springRod, spring, around.leadC, around.flowShare, seconds / parts)
    }
    pcm.push(rodPcm({ ...moved, gravity, spring }))
  }
  return { rods: { ...moved, gravity, spring, secondsReleased }, pcm }
}
