// What a hand works. A definition says with a word which lever works each thing an action takes (`lever`), a device says which levers each of its
// controls works, and here the two meet: what a key is for on the machine in hand, what is sent while it is held, and the sentence that says so. So a
// machine nobody wrote keys for has them, and a key that is changed is changed everywhere, in the help too. Pure: no page, no session, no machine by name.

import type { ActionSpec, Data, Definition, Named, Spec } from '@leitbild/scenario'
import controllerIs from '../input/controller.json' with { type: 'json' }
import keyboardIs from '../input/keyboard.json' with { type: 'json' }
import leversAre from '../input/levers.json' with { type: 'json' }
import realLevers from '../input/real-levers.json' with { type: 'json' }
import trainKeys from '../input/train.json' with { type: 'json' }
import viewKeys from '../input/view.json' with { type: 'json' }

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
export const SHIPPED: readonly Keys[] = [keysOf(trainKeys as unknown as Said), keysOf(viewKeys as unknown as Said), KEYBOARD, CONTROLLER]
/** Every word for a lever, with how many ends it has. */
export const LEVERS: ReadonlyMap<string, 1 | 2> = new Map(Object.entries(leversAre.parameters).map(([name, { is }]) => [name, is as 1 | 2]))
/** Those that look and go on, and move nothing: the only ones a view may name, so that no key moves a camera where it should move a machine. */
export const OF_VIEWS: ReadonlySet<string> = new Set(['look across', 'look up', 'zoom', 'view', 'pause', 'next', 'whole'])

/** One thing a lever works: what is sent with an action, a choice of it, or an action that is sent nothing. `held`: it goes back by itself. */
export type Work = {
  /** Its name among what is in hand, "do stone-work: dig": one's own keys are kept by it. */
  readonly id: string
  /** The word for it; empty where a definition says none, and then only one's own keys reach it. */
  readonly lever: string
  readonly component: string; readonly action: string; readonly name?: string; readonly choice?: Data; readonly held: boolean; readonly rest?: Data; readonly ends?: readonly [Data, Data]; readonly label: string; readonly says: readonly [string, string]
}
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
/** What an end does, with the lever's name before it where one word alone would not say of what: "Arms: raise". */
const inWords = (label: string, end: string): string => (/\s/.test(end) || end === label ? upper(end) : `${label}: ${end.charAt(0).toLowerCase()}${end.slice(1)}`)
const ofDatum = (id: string, component: string, action: string, name: string, spec: Spec, isAll: boolean): readonly Work[] => {
  const { lever = isAll ? '' : undefined, says, label = name, limits, 'one of': all, 'springs to': rest } = spec, at = { id: `${id}.${name}`, component, action, name, held: rest !== undefined, ...(rest === undefined ? {} : { rest }) }
  if (lever === undefined) return []
  if (typeof lever !== 'string' || (lever === '' && rest === undefined)) return (all ?? []).flatMap((choice, n) => {
    const word = typeof lever === 'string' ? '' : lever[String(choice)] ?? (isAll ? '' : undefined), called = upper(says?.[n] ?? String(choice))
    return word === undefined ? [] : [{ ...at, id: `${at.id} ${String(choice)}`, lever: word, choice, label: called, says: ['', called] as const }]
  })
  const ends: readonly [Data, Data] | undefined = limits ?? (typeof rest === 'boolean' ? [false, true] : undefined)
  // No definition says so: the session refuses one that does.
  if (ends === undefined || rest === undefined) return []
  const called = upper(label), [less = `${called}, less`, more = called] = says ?? []
  // What goes only one way is called by its name: "Brake", and not "Down", as a pedal says.
  return [{ ...at, lever, ends, label: called, says: [inWords(called, less), ends[0] === rest ? called : inWords(called, more)] }]
}
/** Everything a lever works on a component, by what its definition says of its actions. `may`: the actions that may be requested. `near`: what is in hand,
 *  where this is a part of it; names count from there. `all`: also what has no word and could have a key, which is what one press or one held key can say
 *  whole: an action that is sent nothing, one of a few choices, or what goes back by itself. */
export const worksOf = (component: string, actions: Named<ActionSpec> = {}, may: (action: string) => boolean = () => true, near = component, all = false): readonly Work[] =>
  Object.entries(actions).filter(([action]) => may(action)).flatMap(([action, { label = action, lever, tells, with: sent = {} }]): readonly Work[] => {
    const part = component.slice(near.length).replace(/^\//, ''), id = `do ${part === '' ? '' : `${part}: `}${action}`, data = Object.entries(sent)
    return [
      ...(lever === undefined && (!all || tells !== undefined || data.length > 0) ? [] : [{ id, lever: lever ?? '', component, action, held: false, label: upper(label), says: ['', upper(label)] as const }]),
      ...data.flatMap(([name, spec]) => ofDatum(id, component, action, name, spec, all && (data.length === 1 || spec['springs to'] !== undefined))),
    ]
  })

/** What is in hand: what its levers work, and every definition it is of. */
export type InHand = {
  readonly works: readonly Work[]; readonly ofs: readonly string[]
  /** The view that shows it, where that can be moved too. What is in hand comes first on every control, and of the words the view has only those that look. */
  readonly beside?: InHand
}
/** Which of the two a thing is of: what is in hand, or the view beside it. */
export const handWith = (hand: InHand, { id }: Work): InHand => (hand.beside !== undefined && !hand.works.some(one => one.id === id) ? hand.beside : hand)
export type Reach = { readonly work: Work; readonly end: 0 | 1 }
/** Controls of a controller have the names of its sticks and buttons, all others are of a keyboard, or are drawn. */
const isOfController = (control: string): boolean => /^(left|right) (stick|trigger|bumper)|^(cross|button) /.test(control)
/** Of which device a control is. A device whose buttons no list names is called by its numbers, which stand first in the name: "1234:abcd button 7". */
export const deviceOf = (control: string): string => /^[0-9a-f]{4}:[0-9a-f]{4}(?= )/.exec(control)?.[0] ?? (isOfController(control) ? 'controller' : /^(mouse|wheel) /.test(control) ? 'mouse' : 'keyboard')
const isFor = (set: Keys, ofs: readonly string[]): boolean => set.for === undefined || set.for.some(of => ofs.includes(of))
/** What a word of a set means on what is in hand: a word for a lever, or one thing by its name; a minus is its other end. What goes only one way has nothing
 *  there. What is no word is left alone: a later edition of the page wrote it. */
const meant = (word: unknown, { works }: InHand, isBeside: boolean): Reach | undefined => {
  if (typeof word !== 'string') return undefined
  // A press that is the other end of a word, as the place before the next one.
  const press = word.startsWith('-') ? works.find(one => one.lever === word) : undefined
  if (press !== undefined) return isBeside && !OF_VIEWS.has(word.slice(1)) ? undefined : { work: press, end: 1 }
  const isOther = word.startsWith('-'), name = isOther ? word.slice(1) : word, work = name === '' ? undefined : works.find(one => one.id === name || (one.lever === name && (!isBeside || OF_VIEWS.has(name))))
  return work === undefined || (isOther && (work.ends === undefined || work.ends[0] === work.rest)) ? undefined : { work, end: isOther ? 0 : 1 }
}
const reachIn = (control: string, hand: InHand, sets: readonly Keys[], isBeside: boolean): Reach | undefined => {
  const taken: Reach[] = [], all: readonly Keys[] = control.startsWith('drawn ') ? [{ label: '', called: {}, works: { [control]: [control.slice(6)] } }] : sets
  for (const set of all) {
    if (!isFor(set, hand.ofs)) continue
    const words = set.works[control]
    if (words?.length === 0) return undefined
    for (const word of words ?? []) { const reach = meant(word, hand, isBeside); if (reach !== undefined && !taken.some(({ work, end }) => work === reach.work && end === reach.end)) return reach }
    for (const [other, words] of Object.entries(set.works)) if (other !== control && deviceOf(other) === deviceOf(control)) taken.push(...words.flatMap(word => meant(word, hand, isBeside) ?? []))
  }
  return undefined
}
/** What a control is for on what is in hand. The sets are asked in their order, and of the words that one has for the control the first that is there
 *  counts. What an earlier set has on another control of the same device is not there any more in a later one: a key that is changed is moved, and not
 *  doubled. A set that names none for it makes the control do nothing. What is for nothing on what is in hand is asked of the view beside it. */
export const reachOf = (control: string, hand: InHand, sets: readonly Keys[]): Reach | undefined => reachIn(control, hand, sets, false) ?? (hand.beside && reachIn(control, hand.beside, sets, true))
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

/** An end by its name, as one's own keys say it: a minus is its other end. */
export const wordOf = ({ work, end }: Reach): string => `${end === 0 ? '-' : ''}${work.id}`
/** The control of an end that a page draws, as a button or a stick on a glass: it is that lever itself, whatever the keys are. */
export const drawnOf = (reach: Reach): string => `drawn ${wordOf(reach)}`

/** One's own keys with one of them changed: from now on `control` does what `reach` is, and no other control of its device does. No reach: it does nothing.
 *  It counts for what is of the same kind as this, and nowhere else. `called`: what is written on the control, where no set of ours says it. */
export const withControl = (own: readonly Keys[], hand: InHand, reach: Reach | undefined, control: string, called?: string): readonly Keys[] => {
  const kind = (reach === undefined ? hand : handWith(hand, reach.work)).ofs[0], at = own.findIndex(one => one.for?.[0] === kind), word = reach && wordOf(reach)
  const before: Keys = own[at] ?? { label: 'My keys', ...(kind === undefined ? {} : { for: [kind] }), works: {}, called: {} }
  const kept = Object.entries(before.works).flatMap(([name, words]) => {
    const left = deviceOf(name) === deviceOf(control) ? words.filter(one => one !== word) : words
    return left.length > 0 || words.length === 0 ? [[name, left] as const] : []
  })
  const made: Keys = { ...before, works: { ...Object.fromEntries(kept), [control]: word === undefined ? [] : [word] }, called: called === undefined ? before.called : { ...before.called, [control]: called } }
  // What is for one kind of thing comes before what is for all.
  return at >= 0 ? own.map((one, n) => (n === at ? made : one)) : kind === undefined ? [...own, made] : [made, ...own]
}
/** What is written on a control: a key that no set names is called by its name. */
export const calledOf = (control: string, sets: readonly Keys[]): string => sets.find(one => one.called[control] !== undefined)?.called[control] ?? upper(control.replace(/^key /, ''))

/** Every definition that something is of, by name and with no edition: what a set of keys is `for`. */
export const kindsOf = (of: string | undefined, definitions: ReadonlyMap<string, { readonly of?: string }>): readonly string[] => {
  const all: string[] = []
  for (let now = of; now !== undefined; now = definitions.get(now)?.of) { const name = now.replace(/#\d+$/, ''); if (all.includes(name)) break; all.push(name) }
  return all
}

/** One line of the help: what an end of a lever does (`reach`), and the controls that do it, each by what is written on it. `held`: for as long as it is held. */
export type Helps = { readonly reach: Reach; readonly lever: string; readonly label: string; readonly does: string; readonly held: boolean; readonly controls: readonly string[]; readonly called: readonly string[] }
/** In the order of the list of levers, whatever order a definition says its actions in: first how it drives, last what only it has. */
export const inOrder = (works: readonly Work[]): readonly Work[] => {
  const at = [...LEVERS.keys(), '']
  const place = ({ lever }: Work): number => at.indexOf(lever.replace(/^-/, ''))
  return [...works].sort((a, b) => place(a) - place(b))
}
/** What can be done with what is in hand, and with which controls: of one device, or of all. What no control reaches is told too, with none. */
export const helpOf = (hand: InHand, device: Keys | undefined, sets: readonly Keys[]): readonly Helps[] => {
  const mine = device === undefined ? sets : [device, ...sets], its = device === undefined ? undefined : deviceOf(Object.keys(device.works)[0] ?? ''), controls = [...new Set(mine.filter(set => isFor(set, hand.ofs) || (hand.beside !== undefined && isFor(set, hand.beside.ofs))).flatMap(({ works }) => Object.keys(works)))].filter(control => its === undefined || deviceOf(control) === its)
  const all = controls.map(control => ({ control, reach: reachOf(control, hand, sets) }))
  return [...inOrder(hand.works), ...inOrder(hand.beside?.works ?? [])].flatMap(work => ([1, 0] as const).flatMap(end => {
    if (end === 0 && (work.ends === undefined || work.ends[0] === work.rest)) return []
    const by = all.flatMap(({ control, reach }) => (reach?.work === work && reach.end === end ? [control] : []))
    return [{ reach: { work, end }, lever: work.lever, label: work.label, does: work.says[end], held: work.held, controls: by, called: by.map(control => calledOf(control, mine)) }]
  }))
}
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
