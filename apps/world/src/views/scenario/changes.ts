// What a person changes in a scenario from the page (75 to 77): parameters, a component taken in, one taken out; and the request that
// takes such a change back. No page and no session in it.
import { type Answer, type Data, type Named, type Spec, type Use, scenarioOf, sortOf } from '@leitbild/scenario'
import { calledBy, choiceInWords } from '../visuals.ts'

/** A request, but for the role it is requested from. */
export type ToRequest = { readonly component: string; readonly action: string; readonly sent?: Named<Data>
  /** The line of the change it takes back: where the same was set since, the session refuses it (98). */
  readonly reverses?: number }
export type Typed = { readonly sent: Named<Data> } | { readonly wrong: string }

/** Data as it stands in a field. */
export const written = (data: Data | undefined): string =>
  (data === undefined || data === null ? '' : typeof data === 'boolean' ? (data ? 'yes' : 'no') : typeof data === 'object' ? JSON.stringify(data) : String(data))
/** The only data a field may have, as words, each once; undefined: whatever is typed. */
export const amongOf = (says: Spec): readonly string[] | undefined => (says['one of'] !== undefined ? [...new Set(says['one of'].map(written))] : sortOf(says) === 'true or false' ? ['yes', 'no'] : undefined)
/** What stands at the two ends of the field of a number: its least and its most, each with what that does. None where its definition says no words for them. */
export const endsBeside = ({ limits, says, 'one of': among }: Spec): readonly string[] => (limits === undefined || says === undefined || among !== undefined ? [] : limits.map((end, i) => `${end}: ${says[i]}`))
/** What stands beside the name of a field: its unit. A share has none, and says between what it may be, where its ends do not say it. */
export const unitBeside = (spec: Spec): string => {
  const { unit, limits } = spec
  return unit === undefined || unit === 'count' ? '' : unit !== '1' ? `, ${unit}` : limits === undefined || endsBeside(spec).length > 0 ? '' : `, between ${limits[0]} and ${limits[1]}`
}
/** Whether what stands in a field is held back before it is sent. A number between two steps is not, though the browser would refuse it: a step says how far one
 *  press goes, and the session takes what lies between. */
export const isHeldBack = ({ badInput, rangeUnderflow, rangeOverflow }: Pick<ValidityState, 'badInput' | 'rangeUnderflow' | 'rangeOverflow'>): boolean => badInput || rangeUnderflow || rangeOverflow
export const isList = (says: Spec): boolean => Array.isArray(sortOf(says))
/** The items of a list in a form, each as it stands in its field; and the list as the form holds it. */
export const itemsIn = (text: string): readonly string[] => { try { const list: unknown = JSON.parse(text); return Array.isArray(list) ? list.map(item => written(item as Data)) : [] } catch { return [] } }
export const listAs = (items: readonly string[]): string => JSON.stringify(items)
/** What was typed, as data of the sort that is sent. Of a list, what is not empty; data with names are typed as JSON. Whether it fits, the session says. */
const read = (text: string, says: Spec): Data => {
  const sort = sortOf(says)
  if (Array.isArray(sort)) return itemsIn(text).filter(item => item !== '').map(item => read(item, { ...says, sort: sort[0] as 'text' }))
  return sort === 'number' ? Number(text) : sort === 'true or false' ? text === 'yes' : sort === 'text' || sort === 'name' ? text : JSON.parse(text) as Data
}
/** One of what a field may have, as a person reads it: in the words its definition has for it, and else as it is. */
export const inChoice = (says: Spec, text: string): string => choiceInWords(says, read(text, says)) ?? text
/** What the fields of a form say. `now`: what they began with. `changes`: only what is otherwise is sent, and a field that was emptied
 *  is not set any more; else all that has something in it. */
export const sentFrom = (fields: Named<Spec>, typed: Readonly<Record<string, string>>, now: Named<Data>, changes: boolean): Typed => {
  const sent: { [name: string]: Data } = {}
  for (const [name, says] of Object.entries(fields)) {
    const before = written(now[name]), text = typed[name] ?? before
    if (changes ? text === before : text === '') continue
    let data: Data
    try { data = text === '' ? null : read(text, says) } catch { return { wrong: `What stands under ${calledBy(name, says)} is not JSON.` } }
    // A list with the same items again is no change, and one that was begun with a field that stayed blank is none. One that was emptied, or
    // said to be empty, is sent as empty: that is not the same as a list that nobody touched.
    if (Array.isArray(data) && ((changes && written(data) === before) || (before === '' && data.length === 0 && text !== listAs([])))) continue
    sent[name] = data
  }
  return changes && Object.keys(sent).length === 0 ? { wrong: 'Nothing in it is otherwise than now.' } : { sent }
}

/** The request that takes a change back (98), if there is one: what was is sent as it is. Of a session that was set to another state the
 *  answer says only the name and the time of what was, and that brings nothing back. */
export const takesBack = ({ component, action, sent }: ToRequest, answer: Answer): ToRequest | undefined => {
  if (!answer.done) return undefined
  const reverses = answer.n === undefined ? {} : { reverses: answer.n }
  if (action === 'take in') return typeof sent?.name === 'string' ? { component: `${component === '/' ? '' : component}/${sent.name}`, action: 'take out', ...reverses } : undefined
  const was = answer.was as (Use & Named<Data>) | null | undefined
  if (was === null || was === undefined) return undefined
  if (action === 'take out') return { component: scenarioOf(component) ?? '/', action: 'take in', sent: was, ...reverses }
  return action === 'set' && !(component === '/' && sent?.of !== undefined) ? { component, action, sent: was, ...reverses } : undefined
}
