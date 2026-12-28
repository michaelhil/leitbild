// What the panels of the lead-cooled plant share: how they find the parts of a unit in what the page holds, how they read a part by
// its name in the plant's own model, and the line they keep of a request. Pure: no page and no session in it.
import type { Answer, Data } from '@leitbild/scenario'
import { asSentence, type Held } from '@leitbild/view'
import { timeInWords } from '../../../views/visuals.ts'
import { kebab } from '../words.ts'

export type All = ReadonlyMap<string, Held>
/** The parts of a plant, each by its name in the plant's own model ("TG", "LP3"). */
export type Parts = ReadonlyMap<string, Held>

/** The parts inside a component, however deep: each says which it is as its parameter `part`. What is not seen is not there. */
export const partsIn = (within: Held | undefined, all: All, found = new Map<string, Held>()): Parts => {
  for (const name of within?.contains ?? []) {
    const held = all.get(name), part = held?.parameters?.part
    if (held === undefined) continue
    if (typeof part === 'string') found.set(part, held); else partsIn(held, all, found)
  }
  return found
}
/** The component that holds this one: the unit of its plant, the plant of a part. */
export const around = (held: Held, all: All): Held | undefined => all.get(held.name.slice(0, held.name.lastIndexOf('/')) || '/')

/** The unit that a component of the lead-cooled plant belongs to: itself where it is the engine, else the engine that moves it, else
 *  the nearest around it that is one. Undefined: it is not seen from here. */
export const unitOf = (held: Held, all: All): Held | undefined => {
  if (held.engine !== undefined) return held
  const moved = typeof held['moved by'] === 'string' ? all.get(held['moved by']) : undefined, outer = held.name === '/' ? undefined : around(held, all)
  return moved ?? (outer === undefined ? undefined : unitOf(outer, all))
}
/** "The unit stands since 00:10:00: …", where the unit's engine stands: what a look at the session tells as the fault "this engine
 *  stands since …" of the unit, read where it comes from, in what the unit carries under `engine`. A panel that reads the unit says
 *  it at its top, and then shows nothing of the unit: what it held would be read as if it lived. */
export const standsWords = (unit: Held | undefined, date?: string, now?: number): string | undefined => {
  const stands = unit?.engine?.stands
  return stands === undefined ? undefined : `The unit stands since ${timeInWords(stands.time, date, now)}: ${asSentence(stands.why)}`
}
/** What stands where a reading is not set: never a 0. */
export const NO_READING = 'no reading'
/** A number that is one. What is not set is not 0. */
export const numberIn = (data: unknown): number | undefined => (typeof data === 'number' && Number.isFinite(data) ? data : undefined)

/** A path of the plant's model, "TG.loadDemand", as the part and the name its reading has as a variable. */
export const placeOf = (path: string): { readonly part: string; readonly variable: string } => {
  const dot = path.indexOf('.')
  return { part: path.slice(0, dot), variable: kebab(path.slice(dot + 1)) }
}
/** What a part reads or is set to now, by its path in the plant's model. Undefined: it is not seen, or it says nothing now. */
export const readIn = (parts: Parts, path: string): Data | undefined => {
  const { part, variable } = placeOf(path)
  return parts.get(part)?.variables?.[variable] ?? undefined
}
/** A list that a unit tells as data. */
export const listIn = <T>(data: Data | undefined): readonly T[] => (data as { readonly list?: readonly T[] } | null | undefined)?.list ?? []

/** The line a panel keeps of a request. */
export type Became = { readonly text: string; readonly refused: boolean }
/** What became of a request: what the unit told, or `done` where the panel has a word of its own for it; or that it was not done.
 *  Why not, the page says itself under the panel, in the unit's own sentence, so the panel does not say it a second time. */
export const becameOf = (words: string, answer: Answer, done?: string): Became =>
  answer.done ? { text: `${words}: ${done ?? answer.told ?? 'Done.'}`, refused: false } : { text: `${words}: not done. Why stands under this panel.`, refused: true }
