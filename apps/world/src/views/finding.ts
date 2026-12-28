// Finding components among thousands: by words, by what they are, and those alone that are off or in alarm. Pure.
import { type Data, type Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { alarmedIn, offOf, rowsIn } from './at-a-glance.ts'
import { type Definitions, calledIn, definitionOf } from './scenario/shown.ts'
import { dataOf } from './visuals.ts'

type All = ReadonlyMap<string, Held>
export type Found = { readonly name: string; readonly label: string; readonly kind: string; /** That it is off, in words. */ readonly off: string | undefined }
export type Sought = { readonly words: string; readonly kind?: string; /** Only what is off or in alarm. */ readonly troubled?: boolean; /** Which may be found at all. */ readonly among?: (name: string) => boolean }

/** What a component is: the last part of the name of its definition. */
const kindOf = (held: Held): string => held.of?.replace(/#\d+$/, '').split('/').at(-1) ?? ''
/** As it is compared: small letters, with none of the marks and letters that a keyboard may not have. */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ø', 'o').replaceAll('æ', 'ae')
type Read = Found & { readonly by: Definition | undefined; readonly called: string; readonly says: string }
/** What was read of a component once is read again only when it is other data. */
const known = new WeakMap<Held, Read>()
const readOf = (held: Held, definitions: Definitions): Read => {
  const by = definitionOf(held, definitions), has = known.get(held)
  if (has !== undefined && has.by === by) return has
  const label = calledIn(held, by), kind = kindOf(held), off = offOf(held, by), called = plain(label)
  const words = rowsIn(by).flatMap(([, of]) => { const is: Data | undefined = dataOf(held, of); return typeof is === 'string' ? [is] : [] })
  const read = { name: held.name, label, kind, off, by, called, says: plain([label, held.name, kind, off ?? '', ...words].join(' ')) }
  known.set(held, read)
  return read
}
const { compare } = new Intl.Collator('en', { numeric: true })

/** Every word is to be in what a component is called, in its name, in what it is or in what it says of itself. First what is called so from
 *  its beginning, then what is called so at all. None is told where nothing is sought. */
export const findIn = (all: All, definitions: Definitions, { words, kind, troubled = false, among }: Sought, most = 40): { readonly found: readonly Found[]; readonly count: number } => {
  const sought = plain(words).split(/[\s–-]+/).filter(word => word !== '')
  if (sought.length === 0 && kind === undefined && !troubled) return { found: [], count: 0 }
  const alarmed = troubled ? alarmedIn(all) : undefined
  const rank = ({ called }: Read): number => (sought.length === 0 || called.startsWith(sought[0]!) ? 0 : sought.every(word => called.includes(word)) ? 1 : 2)
  const found = [...all.values()].flatMap(held => {
    if (held.name === '/' || among?.(held.name) === false) return []
    const read = readOf(held, definitions)
    if ((kind !== undefined && read.kind !== kind) || (alarmed !== undefined && read.off === undefined && !alarmed.has(read.name))) return []
    return sought.every(word => read.says.includes(word)) ? [{ read, rank: rank(read) }] : []
  }).sort((a, b) => a.rank - b.rank || compare(a.read.label, b.read.label))
  return { found: found.slice(0, most).map(({ read: { name, label, kind: its, off } }) => ({ name, label, kind: its, off })), count: found.length }
}
/** What there is more than one of, with how many. */
export const kindsIn = (all: All, among?: (name: string) => boolean): readonly (readonly [kind: string, count: number])[] => {
  const counts = new Map<string, number>()
  for (const held of all.values()) if (held.of !== undefined && among?.(held.name) !== false) { const kind = kindOf(held); counts.set(kind, (counts.get(kind) ?? 0) + 1) }
  return [...counts].filter(([, count]) => count > 1).sort(([a], [b]) => compare(a, b))
}
