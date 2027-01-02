// What somebody set for themself, as a file: their own keys, how their mouse turns a view, and what they call their devices. Both sites write and read the same
// one. A file is taken whole or not at all: whatever does not fit is said, by its place, and then nothing of it counts. What a file does not name is left as it
// is, so that the keys of somebody else for one machine do not take one's own for another. Pure: no page, no store.
import type { Keys } from './levers.ts'
import { type Mouse, OUR_MOUSE, SPEEDS } from './mouse.ts'

export type OwnControls = { readonly keys: readonly Keys[]; /** Left out: it is ours. */ readonly mouse?: Mouse; /** What devices are called, by their numbers. */ readonly devices: Readonly<Record<string, string>> }
/** How the file is laid out. Another layout gets another number, and is then no file for a page that does not know it. */
export const FORM = 'controls/1'
/** What differs from ours, and no more. */
export const ownToText = ({ keys, mouse, devices }: OwnControls): string => `${JSON.stringify({
  form: FORM, ...(keys.length === 0 ? {} : { keys }), ...(mouse === undefined || JSON.stringify(mouse) === JSON.stringify(OUR_MOUSE) ? {} : { mouse }), ...(Object.keys(devices).length === 0 ? {} : { devices }),
}, null, 2)}\n`

const isNamed = (x: unknown): x is Readonly<Record<string, unknown>> => typeof x === 'object' && x !== null && !Array.isArray(x)
const shown = (x: unknown): string => { const text = JSON.stringify(x) ?? 'nothing'; return text.length > 40 ? `${text.slice(0, 40)}…` : text }
/** What a file says there, as it has to be. Thrown where it is not: the message says where and what. */
const need = (is: boolean, where: string, has: string, found: unknown): void => { if (!is) throw new Misfit(`${where} has to be ${has}, and is ${shown(found)}`) }
class Misfit extends Error {}
const only = (x: unknown, where: string, names: readonly string[]): Readonly<Record<string, unknown>> => {
  need(isNamed(x), where, 'a group of names', x)
  const odd = Object.keys(x as object).find(name => !names.includes(name))
  if (odd !== undefined) throw new Misfit(`${where} has “${odd}”, which nothing here knows`)
  return x as Readonly<Record<string, unknown>>
}
const isText = (x: unknown): x is string => typeof x === 'string', isWords = (x: unknown): x is readonly string[] => Array.isArray(x) && x.every(isText)
const keysIn = (x: unknown, n: number): Keys => {
  const where = `set ${n + 1} of “keys”`, { label, for: kinds, works, called } = only(x, where, ['label', 'for', 'works', 'called'])
  need(isText(label), `“label” in ${where}`, 'a text', label)
  need(kinds === undefined || (isWords(kinds) && kinds.length > 0), `“for” in ${where}`, 'a list of names', kinds)
  need(isNamed(works), `“works” in ${where}`, 'a group of names', works), need(isNamed(called), `“called” in ${where}`, 'a group of names', called)
  for (const [control, words] of Object.entries(works as object)) need(isWords(words), `“${control}” in ${where}`, 'a list of what it does', words)
  for (const [control, name] of Object.entries(called as object)) need(isText(name), `the name of “${control}” in ${where}`, 'a text', name)
  return { label, ...(kinds === undefined ? {} : { for: kinds }), works, called } as Keys
}
const mouseIn = (x: unknown): Mouse => {
  const { left, flips = false, wheel = false, speed = 1 } = only(x, '“mouse”', ['left', 'flips', 'wheel', 'speed'])
  need(left === undefined || left === 'turns' || left === 'moves', '“left” of the mouse', '“turns” or “moves”', left)
  need(typeof flips === 'boolean', '“flips” of the mouse', 'true or false', flips), need(typeof wheel === 'boolean', '“wheel” of the mouse', 'true or false', wheel)
  need(typeof speed === 'number' && speed >= SPEEDS[0] && speed <= SPEEDS[1], '“speed” of the mouse', `a number from ${SPEEDS[0]} to ${SPEEDS[1]}`, speed)
  return { ...(left === undefined ? {} : { left }), flips, wheel, speed } as Mouse
}
/** What a set of keys is kept for: the first thing it names. Undefined: for everything. */
export const kindOf = (one: Keys): string | undefined => one.for?.[0]
/** What a file says, or what is wrong with it. */
export const ownInText = (text: string): OwnControls | { readonly wrong: string } => {
  let said: unknown
  try { said = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { return { wrong: 'it cannot be read as a file that was saved here' } }
  try {
    if (!isNamed(said) || said.form !== FORM) throw new Misfit(`it does not say at “form” that it is “${FORM}”, so it is another sort of file`)
    const { keys = [], mouse, devices = {} } = only(said, 'the file', ['form', 'keys', 'mouse', 'devices'])
    if (!Array.isArray(keys)) throw new Misfit(`“keys” has to be a list, and is ${shown(keys)}`)
    const sets = keys.map(keysIn), kinds = sets.map(kindOf), twice = kinds.findIndex((kind, n) => kinds.indexOf(kind) !== n)
    if (twice >= 0) throw new Misfit(`it has two sets of keys for ${kinds[twice] === undefined ? 'everything' : `“${kinds[twice]}”`}`)
    need(isNamed(devices), '“devices”', 'a group of names', devices)
    for (const [id, name] of Object.entries(devices as object)) need(isText(name) && name.trim() !== '', `the name of the device “${id}”`, 'a text', name)
    return { keys: sets, ...(mouse === undefined ? {} : { mouse: mouseIn(mouse) }), devices: devices as Readonly<Record<string, string>> }
  } catch (error) { if (error instanceof Misfit) return { wrong: error.message }; throw error }
}
/** One's own keys with those of a file: what the file has for a kind of thing takes the place of all one had for it. */
export const withKeysOf = (own: readonly Keys[], from: readonly Keys[]): readonly Keys[] => {
  const all = [...from, ...own.filter(one => !from.some(other => kindOf(other) === kindOf(one)))]
  // What is for one kind of thing comes before what is for all.
  return [...all.filter(one => one.for !== undefined), ...all.filter(one => one.for === undefined)]
}
const counted = (n: number, one: string, more: string): readonly string[] => (n === 0 ? [] : [n === 1 ? one : `${n} ${more}`])
/** What is in it, in words: "keys for 2 kinds of things, the mouse and the name of a device". Empty: nothing. */
export const inOwn = ({ keys, mouse, devices }: OwnControls): string => {
  const all = [...counted(keys.length, `keys for ${keys[0]?.for === undefined ? 'everything' : 'one kind of thing'}`, 'sets of keys'), ...(mouse === undefined || JSON.stringify(mouse) === JSON.stringify(OUR_MOUSE) ? [] : ['the mouse']), ...counted(Object.keys(devices).length, 'the name of a device', 'names of devices')]
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)!}`
}
