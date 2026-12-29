// The safety functions of the units of the plant, as each unit tells them: how each stands, what that means, and the procedure it asks for.
// The plant judges; this file only lays out what it said, what asks for most first. Pure.
import { scenarioOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type Definitions, type Offer, offersOf } from '../../../views/scenario/shown.ts'
import { nameOn } from '../../procedure/open.ts'
import { STATUSES, type Status, statusIn } from '../../safety-status.ts'

type All = ReadonlyMap<string, Held>
/** The procedure a status sends to: what the plant calls it, and where a shelf of the unit offers it, that offer and whether it is open there. */
export type Asked = { readonly called: string; readonly shelf?: string; readonly offer?: Offer; readonly isOpen: boolean }
export type Judged = {
  readonly name: string; readonly label: string; readonly status: Status; readonly meaning: string
  /** What was asked and read on the way to its status, and the further checks that are not met. */
  readonly why: string | undefined; readonly notMet: readonly string[]
  readonly asks: Asked | undefined
}
export type UnitJudged = {
  readonly name: string; readonly label: string
  /** Those that are not green, what asks for most first; then the green ones and those that are not judged now, by their labels. */
  readonly open: readonly Judged[]; readonly green: readonly string[]; readonly notJudged: readonly string[]
}

/** How much each asks for, in the plant's own order (plugins/process-plant/safety-functions.ts): what cannot be judged may be either, and stands
 *  before what is only off its normal. */
const RANKS: Readonly<Record<Status, number>> = { red: 5, orange: 4, unknown: 3, yellow: 2, green: 1, 'not-monitored': 0 }

/** The offer of a procedure by what the plant calls it, "FR-C.1": its label begins with that. */
export const offerOf = (called: string, offers: readonly Offer[]): Offer | undefined => offers.find(({ label }) => label.startsWith(`${called} `))
const askedOf = (called: string, unit: Held, all: All, definitions: Definitions): Asked => {
  for (const shelf of unit.contains) {
    const offer = offerOf(called, offersOf(all.get(shelf), definitions))
    if (offer !== undefined) return { called, shelf, offer, isOpen: all.has(nameOn(shelf, offer.of)) }
  }
  return { called, isOpen: false }
}
const text = (x: unknown): string | undefined => (typeof x === 'string' && x !== '' ? x : undefined)

/** Of each unit whose plant logic this page has, in order, what its safety functions tell. One that tells none is left out. */
export const judgedIn = (logics: readonly Held[], all: All, definitions: Definitions): readonly UnitJudged[] => logics.flatMap(logic => {
  const plant = all.get(scenarioOf(logic.name) ?? ''), unit = all.get(scenarioOf(plant?.name ?? '/') ?? '')
  if (plant === undefined || unit === undefined) return []
  const functions = plant.contains.flatMap(name => all.get(name) ?? []).filter(({ of, variables }) => of?.replace(/#\d+$/, '') === 'plant/safety-function' && typeof variables?.status === 'string').map((one): Judged => {
    const { status, meaning, procedure, why, 'checks-not-met': notMet } = one.variables!, called = text(procedure)
    return {
      name: one.name, label: text(one.parameters?.label) ?? one.name, status: statusIn(status), meaning: text(meaning) ?? '', why: text(why), notMet: Array.isArray(notMet) ? notMet.map(String) : [],
      asks: called === undefined ? undefined : askedOf(called, unit, all, definitions),
    }
  })
  if (functions.length === 0) return []
  const labels = (is: Status): readonly string[] => functions.filter(({ status }) => status === is).map(({ label }) => label)
  return [{
    name: unit.name, label: text(unit.parameters?.label) ?? unit.name,
    open: functions.filter(({ status }) => status !== 'green' && status !== 'not-monitored').sort((a, b) => RANKS[b.status] - RANKS[a.status]), green: labels('green'), notJudged: labels('not-monitored'),
  }]
})
/** "GREEN: Core cooling, Heat sink": those in one line, for they ask for nothing. */
export const inOneLine = (is: Status, labels: readonly string[]): string | undefined => (labels.length === 0 ? undefined : `${STATUSES[is].word}: ${labels.join(', ')}`)
