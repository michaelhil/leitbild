// The controls of a lead-cooled unit as its panel offers them: the plant's own list of controls (laws/model.ts) in the groups
// and the words its page has always had, each with the part it is ordered of and the action that orders it. And how the unit stands
// now, in the words it tells itself. Pure: the panel reads the page through it and requests what it names.
import type { Answer, Data, Named } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { lfrControls, startingProjection, unitNowHeading, whoSet, type LfrControl, type NumberControl, type PressControl, type SwitchControl } from '../laws/model.ts'
import { procedureToOpen } from '../laws/procedures.ts'
import type { Reach } from '../../../views/panel.ts'
import { type Definitions, offersOf } from '../../../views/scenario/shown.ts'
import { nameOn } from '../../procedure/open.ts'
import { actionOf, controlsAt, SURE } from '../words.ts'
import { becameOf, listIn, NO_READING, numberIn, placeOf, readIn, type All, type Became, type Parts } from './lead-read.ts'

export { SURE }

/** A control with where it is requested: the part by its name in the plant's model, and the action of that part. */
export type Offered<Control extends LfrControl = LfrControl> = { readonly control: Control; readonly part: string; readonly action: string }
const offer = <Control extends LfrControl>(control: Control): Offered<Control> => ({ control, part: placeOf(control.path).part, action: actionOf(control) })

const trips = lfrControls.filter(control => control.form === 'press' && control.trips)
const pumps = lfrControls.filter((control): control is SwitchControl => control.form === 'switch' && /^LP\d\.run$/u.test(control.path))
const generators = lfrControls.filter((control): control is SwitchControl => control.form === 'switch' && control.path.endsWith('.isolate'))
/** What sends people out into the plant, with the reading of the minutes they still need. */
type Sends = PressControl & { readonly left: string }
const people = lfrControls.filter((control): control is Sends => control.form === 'press' && control.left !== undefined)
/** Every control of the unit once, in the groups of its panel: what trips it, the eight lead pumps, the eight steam generators, the
 *  people who are sent out, and all the others in the order of the plant's list. */
export const GROUPS = {
  trips: trips.map(offer), pumps: pumps.map(offer), generators: generators.map(offer), people: people.map(offer),
  others: lfrControls.filter(control => ![...trips, ...pumps, ...generators, ...people].includes(control)).map(offer),
} as const
export const offered: readonly Offered[] = Object.values(GROUPS).flat()
/** What the card of one part offers, in the order of the plant's list. */
export const offeredAt = (part: string): readonly Offered[] => controlsAt(part).map(offer)

/** What each switch and each number is set to, and who set a number, by their paths in the plant's model. A switch is true in its
 *  first word. What is not seen is not there. */
export type Orders = Readonly<Record<string, boolean | number>>
export const orderedIn = (parts: Parts): Orders =>
  Object.fromEntries(lfrControls.flatMap(control => (control.form === 'press' ? [] : [control.path, ...(control.form === 'number' ? (control.setBy ?? []).map(({ path }) => path) : [])]))
    .flatMap(path => { const now = readIn(parts, path); return typeof now === 'boolean' || typeof now === 'number' ? [[path, now] as const] : [] }))

/** What a piece of work out in the plant says of itself: how long the people still need, or that nobody is at it. */
export const workWords = ({ left }: Pick<Sends, 'left'>, parts: Parts): string => {
  const minutes = numberIn(readIn(parts, left))
  return minutes === undefined ? NO_READING : minutes > 0 ? `People are at it, about ${minutes} min left` : 'Nobody is at it'
}

export const oneDecimal = (value: number): number => Math.round(value * 10) / 10
/** The word a switch stands in now. Undefined: it is not seen. */
export const standsIn = (control: SwitchControl, orders: Readonly<Record<string, unknown>>): string | undefined =>
  (typeof orders[control.path] === 'boolean' ? (orders[control.path] === true ? control.on : control.off) : undefined)
/** The same for where it is shown: a switch that is not set says so. */
export const wordOf = (control: SwitchControl, orders: Readonly<Record<string, unknown>>): string => standsIn(control, orders) ?? NO_READING
/** What a number is set to, to one decimal. Undefined: it is not set, and nothing stands for it. */
export const askedOf = (control: NumberControl, orders: Readonly<Record<string, unknown>>): number | undefined => { const now = numberIn(orders[control.path]); return now === undefined ? undefined : oneDecimal(now) }
/** Its controller sets the number, and not a person. */
export const setByController = (control: NumberControl, orders: Readonly<Record<string, unknown>>): boolean => control.automatic !== undefined && orders[control.automatic] === true
export const limitsWords = ({ min, max, unit }: NumberControl): string => `${min} to ${max} ${unit}`
/** "Set to 100 % by the springs", where not only a person sets it. */
export const setWords = (control: NumberControl, orders: Readonly<Record<string, unknown>>): string | undefined => {
  const who = whoSet(control, orders), now = askedOf(control, orders)
  return who === undefined || now === undefined ? undefined : `Set to ${now} ${control.unit} ${who}`
}

/** What is sent with the action of a switch that is put the other way, and what the line of that press says. */
export const switched = (control: SwitchControl, to: boolean): { readonly sent: Named<Data>; readonly words: string } =>
  ({ sent: { to: to ? control.on : control.off }, words: `${control.label}: ${to ? control.on : control.off}` })
export const numbered = (control: NumberControl, value: number): { readonly sent: Named<Data>; readonly words: string } =>
  ({ sent: { to: value }, words: `${control.label} ${value} ${control.unit}` })

/** An order waits until time next passes: the unit tells nothing of its own to it. */
export const ORDERED = 'ordered.'
/** Requests an action of a component. `words`: what the line of it says, `done`: what it says once that is done, where the panel has a
 *  word of its own. Undefined: the component is not seen, and nothing was requested. */
export type Press = (component: string | undefined, action: string, words: string, sent?: Named<Data>, done?: string) => Promise<Answer | undefined>
/** Presses go out one after the other, so that none is lost and their order holds. `tells` is given the lines of what became of those
 *  since nothing waited, what was not done first; `says` puts one sentence there in their place, while nothing waits. */
export const sendsInOrder = (request: Reach['request'], tells: (answers: readonly Became[]) => void): { readonly press: Press; readonly says: (sentence: string) => void } => {
  let waiting = 0, sent: Promise<unknown> = Promise.resolve(), answers: readonly Became[] = []
  const now = (these: readonly Became[]): void => { answers = these; tells(these) }
  return {
    press: async (component, action, words, data, done) => {
      if (component === undefined) return undefined
      if (waiting === 0) now([])
      waiting += 1
      const mine = sent.then(() => request(component, action, data))
      sent = mine.catch(() => undefined)
      try {
        const answer = await mine
        now([...answers, becameOf(words, answer, done)].sort((one, other) => Number(other.refused) - Number(one.refused)))
        return answer
      } finally { waiting -= 1 }
    },
    says: text => { if (waiting === 0) now([{ text, refused: false }]) },
  }
}

/** The procedure that fits how the unit stands now, as the button that opens it says it. With `of` and `shelf` it can be opened; else
 *  `why` says why there is nothing to open. */
export type Fitting = { readonly label: string; readonly shelf: string; readonly of: string } | { readonly label?: string; readonly why: string }
const numberOf = (label: unknown): string => String(label).split(' ')[0]!
/** The procedure that is under way in the unit and leads on to the one that fits, by its number: it is gone on with first. */
export const leadingIn = (unit: Held, all: All): string | undefined => {
  const fits = numberOf(unit.variables?.procedure), held = (one: Held): Held[] => one.contains.flatMap(name => all.get(name) ?? [])
  const first = procedureToOpen(fits, held(unit).flatMap(held).filter(one => one.variables?.progress === 'under way').map(one => numberOf(one.parameters?.label)))
  return first === fits ? undefined : first
}
/** The unit names it by its number and title, and the unit's shelf offers it under the same words. One that is under way and leads on
 *  to it is ended first, as the procedures themselves say it (laws/procedures.ts). */
export const fittingIn = (unit: Held, all: All, definitions: Definitions): Fitting => {
  const label = unit.variables?.procedure
  if (typeof label !== 'string') return { why: 'No procedure fits how the unit stands now.' }
  const shelves = unit.contains.flatMap(name => all.get(name) ?? []), shelf = shelves.find(one => offersOf(one, definitions).some(offer => offer.label === label))
  const offer = offersOf(shelf, definitions).find(one => one.label === label)
  if (shelf === undefined || offer === undefined) return { label, why: 'It is not offered from here.' }
  const first = leadingIn(unit, all)
  if (first !== undefined) return { label, why: `${first} is under way and leads on to it: go on there.` }
  return all.has(nameOn(shelf.name, offer.of)) ? { label, why: 'It is open, at the top of the session\'s page.' } : { label, shelf: shelf.name, of: offer.of }
}

/** The trips of a unit, which are reset together: the component in it that says whether they can be. */
export const protectionIn = (unit: Held, all: All): Held | undefined => unit.contains.flatMap(name => all.get(name) ?? []).find(one => one.variables !== undefined && 'can be reset' in one.variables)

type Ask = { readonly title: string; readonly text: string; readonly urgent: boolean }
export type Fact = { readonly text: string; readonly good: boolean }
/** A sentence with what stands out in it. */
export type Said = { readonly before?: string; readonly strong?: string; readonly bad?: boolean; readonly text: string }
export type UnitNow = {
  readonly heading: string
  /** What stands before the facts, the facts with what is not as it should be first, and what stands after them. */
  readonly before: readonly Said[]; readonly facts: readonly Fact[]; readonly after: readonly Said[]
}
/** How the unit stands now: after a trip its facts and the procedure that says what to do, at power what each alarm says and asks
 *  for. `unit` and `protection` are their variables, `leading` the procedure under way that leads on to the one that fits. */
export const unitNow = (unit: Named<Data>, protection: Named<Data> = {}, leading?: string): UnitNow => {
  const text = (name: string): string | undefined => { const said = unit[name]; return typeof said === 'string' ? said : undefined }
  const asks = listIn<Ask>(unit.asks), facts = unit.facts === null || unit.facts === undefined ? undefined : listIn<Fact>(unit.facts), first = text('first'), refused = protection['not reset because']
  // Only an alarm that cannot wait stands before the facts: with all power lost five urgent ones would push them out of sight.
  const leads = asks.filter(({ title }) => first?.startsWith(`${title}: `) === true), cause = text('tripped by'), stood = text('stood at trip'), procedure = text('procedure')
  const asked = ({ title, text: says, urgent }: Ask, bad = urgent): Said => ({ strong: `${title}.`, bad, text: ` ${says}` })
  const before: readonly Said[] = [
    ...(cause === undefined ? [] : [{ before: 'The trip that came first: ', strong: cause, bad: true, text: `.${stood === undefined ? '' : ` ${stood}`}` }]),
    ...(typeof refused === 'string' ? [{ text: `No reset: ${refused}` }] : protection['can be reset'] === true && unit.tripped === true ? [{ text: 'After the reset the shutdown rods stay in until they are drawn out.' }] : []),
    ...(text('lead') === undefined ? [] : [{ text: text('lead')! }]),
    // The list says it too, where there is one.
    ...(facts === undefined && text('steam generators') !== undefined ? [{ text: text('steam generators')! }] : []),
    ...leads.map(ask => asked(ask, true)),
    ...(procedure === undefined ? [] : leading !== undefined ? [{ before: 'Go on in ', strong: leading, text: `. It is under way and leads on to ${procedure}.` }] : [{ before: 'What to do stands in the procedure ', strong: procedure, text: procedure.endsWith('?') ? '' : '.' }]),
  ]
  return {
    heading: unitNowHeading({ ...startingProjection, asks: [...asks], ...(facts === undefined ? {} : { facts: [...facts] }) }),
    before, facts: [...facts ?? []].sort((one, other) => Number(one.good) - Number(other.good)),
    // A unit that says no state says nothing of itself: then nothing is said for it either.
    after: [...asks.filter(ask => !leads.includes(ask)).map(ask => asked(ask)), ...(text('state') === undefined ? [{ text: 'The unit tells nothing of itself now.' }] : facts === undefined && asks.length === 0 ? [{ text: 'No alarm asks for anything.' }] : [])],
  }
}
/** Whether there are hours to look back on, between hot and frozen: from a trip on, through a start, until a person asks for a load. */
export const hoursKept = (unit: Named<Data>): boolean => unit['shut down'] === true || unit['starting up'] === true || listIn(unit.sheet).length > 0
