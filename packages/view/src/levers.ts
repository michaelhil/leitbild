// What a hand works. A definition says with a word which lever works each thing an action takes (`lever`), a device says which levers each of its
// controls works, and here the two meet: what a key is for on the machine in hand, what is sent while it is held, and the sentence that says so. So a
// machine nobody wrote keys for has them, and a key that is changed is changed everywhere, in the help too. Pure: no page, no session, no machine by name.

import type { ActionSpec, Data, Definition, Named, Spec } from '@leitbild/scenario'
import controllerIs from '../input/controller.json' with { type: 'json' }
import keyboardIs from '../input/keyboard.json' with { type: 'json' }
import leversAre from '../input/levers.json' with { type: 'json' }
import realLevers from '../input/real-levers.json' with { type: 'json' }
import trainKeys from '../input/train.json' with { type: 'json' }

/** Which levers each control works, by the control's name ("key w"): the first that the thing in hand has counts, and a minus is its other end.
 *  `for`: only where one of these definitions is in hand. `label`: what a control is called. */
export type Keys = { readonly label: string; readonly for?: readonly string[]; readonly works: Named<readonly string[]>; readonly called: Named<string> }
type Said = Pick<Definition, 'parameters'>
/** A device or a key set as its definition says it. */
export const keysOf = ({ parameters = {} }: Said): Keys => {
  const { label, for: only, ...controls } = parameters
  return {
    label: String(label?.is ?? ''), ...(Array.isArray(only?.is) ? { for: only.is as readonly string[] } : {}),
    works: Object.fromEntries(Object.entries(controls).map(([name, { is }]) => [name, (is ?? []) as readonly string[]])),
    called: Object.fromEntries(Object.entries(controls).map(([name, { label: called }]) => [name, called ?? name])),
  }
}
export const KEYBOARD = keysOf(keyboardIs as unknown as Said), CONTROLLER = keysOf(controllerIs as unknown as Said), REAL_LEVERS = keysOf(realLevers as unknown as Said)
/** What every page has: the sets for one kind of thing before those for all. Whoever adds their own puts them first. */
export const SHIPPED: readonly Keys[] = [keysOf(trainKeys as unknown as Said), KEYBOARD, CONTROLLER]
/** Every word for a lever, with how many ends it has. */
export const LEVERS: ReadonlyMap<string, 1 | 2> = new Map(Object.entries(leversAre.parameters).map(([name, { is }]) => [name, is as 1 | 2]))
/** Those that look and go on, and move nothing: the only ones a view may name, so that no key moves a camera where it should move a machine. */
export const OF_VIEWS: ReadonlySet<string> = new Set(['look across', 'look up', 'zoom', 'view', 'pause', 'next'])

/** One thing a lever works: what is sent with an action, a choice of it, or an action that is sent nothing. `held`: it goes back by itself. */
export type Work = { readonly lever: string; readonly component: string; readonly action: string; readonly name?: string; readonly choice?: Data; readonly held: boolean; readonly rest?: Data; readonly ends?: readonly [Data, Data]; readonly label: string; readonly says: readonly [string, string] }
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
/** What an end does, with the lever's name before it where one word alone would not say of what: "Arms: raise". */
const inWords = (label: string, end: string): string => (/\s/.test(end) || end === label ? upper(end) : `${label}: ${end.charAt(0).toLowerCase()}${end.slice(1)}`)
const ofDatum = (component: string, action: string, name: string, spec: Spec): readonly Work[] => {
  const { lever, says, label = name, limits, 'one of': all, 'springs to': rest } = spec, at = { component, action, name, held: rest !== undefined, ...(rest === undefined ? {} : { rest }) }
  if (lever === undefined) return []
  if (typeof lever !== 'string') return (all ?? []).flatMap((choice, n) => {
    const word = lever[String(choice)], called = upper(says?.[n] ?? String(choice))
    return word === undefined ? [] : [{ ...at, lever: word, choice, label: called, says: ['', called] as const }]
  })
  const ends: readonly [Data, Data] | undefined = limits ?? (typeof rest === 'boolean' ? [false, true] : undefined)
  // No definition says so: the session refuses one that does.
  if (ends === undefined || rest === undefined) return []
  const called = upper(label), [less = `${called}, less`, more = called] = says ?? []
  // What goes only one way is called by its name: "Brake", and not "Down", as a pedal says.
  return [{ ...at, lever, ends, label: called, says: [inWords(called, less), ends[0] === rest ? called : inWords(called, more)] }]
}
/** Everything a lever works on a component, by what its definition says of its actions. `may`: the actions that may be requested. */
export const worksOf = (component: string, actions: Named<ActionSpec> = {}, may: (action: string) => boolean = () => true): readonly Work[] =>
  Object.entries(actions).filter(([action]) => may(action)).flatMap(([action, { label = action, lever, with: sent = {} }]): readonly Work[] => [
    ...(lever === undefined ? [] : [{ lever, component, action, held: false, label: upper(label), says: ['', upper(label)] as const }]),
    ...Object.entries(sent).flatMap(([name, spec]) => ofDatum(component, action, name, spec)),
  ])

/** What is in hand: what its levers work, and every definition it is of. */
export type InHand = { readonly works: readonly Work[]; readonly ofs: readonly string[] }
export type Reach = { readonly work: Work; readonly end: 0 | 1 }
/** Controls of a controller have the names of its sticks and buttons, all others are of a keyboard, or are drawn. */
const isOfController = (control: string): boolean => /^(left|right) (stick|trigger|bumper)|^(cross|button) /.test(control)
/** What a control is for on what is in hand. The sets are asked in their order, and of the levers that one names for the control the first that is there
 *  counts. What an earlier set has on another control of the same device is not there any more in a later one: a key that is changed is moved, and not
 *  doubled. A set that names none for it makes the control do nothing. */
export const reachOf = (control: string, { works, ofs }: InHand, sets: readonly Keys[]): Reach | undefined => {
  const taken = new Set<string>(), all = control.startsWith('drawn ') ? [{ label: '', called: {}, works: { [control]: [control.slice(6)] } }] : sets
  for (const set of all as readonly Keys[]) {
    if (set.for !== undefined && !set.for.some(of => ofs.includes(of))) continue
    const words = set.works[control]
    if (words?.length === 0) return undefined
    for (const word of words ?? []) {
      const isOther = word.startsWith('-'), lever = isOther ? word.slice(1) : word, work = taken.has(word) ? undefined : works.find(one => one.lever === lever)
      // One that goes only one way has nothing at its other end.
      if (work !== undefined && !(isOther && (work.ends === undefined || work.ends[0] === work.rest))) return { work, end: isOther ? 0 : 1 }
    }
    for (const [other, words] of Object.entries(set.works)) if (other !== control && isOfController(other) === isOfController(control)) for (const word of words) taken.add(word)
  }
  return undefined
}

/** How far each control is moved, from 0 to 1: a key that is down is 1. */
export type Moved = ReadonlyMap<string, number>
/** What one request holds: its component and action, and its levers that are not where they spring to. */
export type Holds = { readonly component: string; readonly action: string; readonly sent: Named<Data> }
/** What the levers are held at while these controls are moved so far. Two controls at the two ends of one lever work against each other, of two at one end
 *  the farther counts; a lever that is at rest is left out, and with that it is let go. While the brake of a machine is held its go is let go too. */
export const heldBy = (moved: Moved, hand: InHand, sets: readonly Keys[]): readonly Holds[] => {
  const far = new Map<Work, [number, number]>(), out = new Map<string, { component: string; action: string; sent: { [name: string]: Data } }>()
  for (const [control, by] of moved) {
    const reach = by > 0 ? reachOf(control, hand, sets) : undefined
    if (reach === undefined || !reach.work.held) continue
    const ends = far.get(reach.work) ?? [0, 0]
    ends[reach.end] = Math.max(ends[reach.end], Math.min(1, by)), far.set(reach.work, ends)
  }
  for (const [{ component, action, name, rest, choice, ends }, [first, last]] of far) {
    const by = last - first, end = ends?.[by > 0 ? 1 : 0]
    if (by === 0) continue
    const key = `${component}\n${action}`, one = out.get(key) ?? { component, action, sent: {} }
    one.sent[name!] = choice ?? (typeof end === 'number' && typeof rest === 'number' ? rest + (end - rest) * Math.abs(by) : end!)
    out.set(key, one)
  }
  for (const work of far.keys()) {
    const one = work.lever === 'go' ? out.get(`${work.component}\n${work.action}`) : undefined
    if (one !== undefined && [...far].some(([{ lever, component, action }, [, by]]) => lever === 'brake' && by > 0 && component === work.component && action === work.action)) delete one.sent[work.name!]
  }
  return [...out.values()]
}
/** What one press of a control requests: an action, with a choice where it is one. Undefined: it is no press, but is held, or is for nothing here. */
export const pressOf = (control: string, hand: InHand, sets: readonly Keys[]): { readonly component: string; readonly action: string; readonly sent?: Named<Data> } | undefined => {
  const work = reachOf(control, hand, sets)?.work
  return work === undefined || work.held || (work.name !== undefined && work.choice === undefined) ? undefined
    : { component: work.component, action: work.action, ...(work.name === undefined ? {} : { sent: { [work.name]: work.choice! } }) }
}

/** The control of an end that a page draws, as a button or a stick on a glass: it is that lever itself, whatever the keys are. */
export const drawnOf = ({ work: { lever }, end }: Reach): string => `drawn ${end === 0 ? '-' : ''}${lever}`

/** One's own keys, with one of them changed: from now on `control` works what `reach` is, and no other control of its device does. A lever means the same on
 *  every machine, so it is changed on all of them; what one machine alone has (own 1 to 9) is changed for its kind. */
export const withControl = (own: readonly Keys[], { ofs: [kind] }: InHand, { work, end }: Reach, control: string): readonly Keys[] => {
  const only = work.lever.startsWith('own ') ? kind : undefined, isIts = (one: Keys): boolean => one.for?.[0] === only, word = `${end === 0 ? '-' : ''}${work.lever}`
  const { works, ...mine } = own.find(isIts) ?? { label: 'My keys', called: {}, works: {}, ...(only === undefined ? {} : { for: [only] }) }
  const without = Object.entries(works).map(([name, words]) => [name, isOfController(name) === isOfController(control) ? words.filter(one => one !== word) : words] as const).filter(([name, words]) => words.length > 0 || works[name]!.length === 0)
  const made: Keys = { ...mine, works: { ...Object.fromEntries(without), [control]: [word, ...(works[control] ?? []).filter(one => one !== word)] } }, others = own.filter(one => !isIts(one))
  return only === undefined ? [...others, made] : [made, ...others]
}
/** What is written on a control: a key that no set names is called by its name. */
export const calledOf = (control: string, sets: readonly Keys[]): string => sets.find(one => one.called[control] !== undefined)?.called[control] ?? upper(control.replace(/^key /, ''))

/** Every definition that something is of, by name and with no edition: what a set of keys is `for`. */
export const kindsOf = (of: string | undefined, definitions: ReadonlyMap<string, { readonly of?: string }>): readonly string[] => {
  const all: string[] = []
  for (let now = of; now !== undefined; now = definitions.get(now)?.of) { const name = now.replace(/#\d+$/, ''); if (all.includes(name)) break; all.push(name) }
  return all
}

/** One line of the help: what an end of a lever does, and the controls that do it, each by what is written on it. `held`: for as long as it is held. */
export type Helps = { readonly lever: string; readonly label: string; readonly does: string; readonly held: boolean; readonly controls: readonly string[]; readonly called: readonly string[] }
/** In the order of the list of levers, whatever order a definition says its actions in: first how it drives, last what only it has. */
export const inOrder = (works: readonly Work[]): readonly Work[] => { const at = [...LEVERS.keys()]; return [...works].sort((a, b) => at.indexOf(a.lever) - at.indexOf(b.lever)) }
/** What can be done with what is in hand, and with which controls of a device. What no control of it reaches is told too, with none. */
export const helpOf = (hand: InHand, device: Keys, sets: readonly Keys[]): readonly Helps[] => {
  const mine = [device, ...sets], controls = [...new Set(mine.flatMap(({ works }) => Object.keys(works)))].filter(control => isOf(control, device))
  const all = controls.map(control => ({ control, reach: reachOf(control, hand, sets) }))
  return inOrder(hand.works).flatMap(work => ([1, 0] as const).flatMap(end => {
    if (end === 0 && (work.ends === undefined || work.ends[0] === work.rest)) return []
    const by = all.flatMap(({ control, reach }) => (reach?.work === work && reach.end === end ? [control] : []))
    return [{ lever: work.lever, label: work.label, does: work.says[end], held: work.held, controls: by, called: by.map(control => calledOf(control, mine)) }]
  }))
}
const isOf = (control: string, device: Keys): boolean => isOfController(control) === isOfController(Object.keys(device.works)[0] ?? '')
/** "Hold I: Raise the arms", "Press 1: Dig". */
export const inSentence = ({ held, called, does }: Helps): string => (called.length === 0 ? does : `${held ? 'Hold' : 'Press'} ${called.join(' or ')}: ${does}`)

/** The name of a key by its place on the keyboard, as the browser says it ("KeyW"): "key w". */
export const controlOf = (code: string): string => (/^(Key.|Digit.)$/.test(code) ? `key ${code.at(-1)!.toLowerCase()}` : code.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase())
/** The same the other way round. Undefined: it is on no keyboard. */
export const codeOf = (control: string): string | undefined => {
  if (isOfController(control)) return undefined
  const key = /^key (.)$/.exec(control)?.[1]
  return key === undefined ? control.split(' ').map(upper).join('') : /\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`
}
