// What a send of a stored record changed (written.ts), by path, for whoever sent it: the arrangement as difference() names
// it (play.ts), a thing by its id, an entry of a section as "<section>.<name>", a scene word as itself; and each text told
// about the scene as "told.<word>". The record's version is no text. Pure, like the form.
import { canonical } from './digest.ts'
import { difference } from './play.ts'
import type { Written } from './written.ts'

/** What came, what went and what else changed, each a list of paths. */
export interface Changes { readonly came: readonly string[]; readonly gone: readonly string[]; readonly other: readonly string[] }

/** What a send changed, by path: the arrangement as difference() names it (play.ts), each text of told as `told.<word>`. */
export function changed(was: Written<object>, now: Written<object>): Changes {
  const { came, gone, other } = difference(was.arranged, now.arranged)
  const texts = (record: Written<object>) => new Map(Object.entries(record.told).filter(([word]) => word !== 'version'))
  const before = texts(was), after = texts(now), told = (word: string) => 'told.' + word
  return {
    came: [...came, ...[...after.keys()].filter(word => !before.has(word)).map(told)],
    gone: [...gone, ...[...before.keys()].filter(word => !after.has(word)).map(told)],
    other: [...other, ...[...after].filter(([word, text]) => before.has(word) && canonical(before.get(word)) !== canonical(text)).map(([word]) => told(word))],
  }
}
