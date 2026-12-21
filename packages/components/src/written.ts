// A scene as it is stored, in every program: one record, `{ arranged, told }`. `arranged` is the scene as it is arranged
// (scene.ts); `told` is what is said about it and is not arranged: its version, and the program's own texts (Leitbild: what
// it teaches, what is said when, what a study records; Synergon: design decisions, which run plays on a screen).
// How far it has played is no part of it (play.ts, Stand). Pure, like the form.
import { isObj, type Finding } from './model.ts'
import { faults, type Answers, type Scene } from './scene.ts'

/** No copy of the scene's name, and the version is the record's own. */
type Own = { readonly scene?: never; readonly version?: never }
/** What is told about a scene: its version, counted up at each change of the record, and the program's own texts. */
export type Told<T extends object = {}> = { readonly version: number; readonly scene?: never } & Omit<T, 'version' | 'scene'>
/** The notes on a scene, in every program: an open table of texts (`told.notes`), the author, the brief and the checks among
 *  them. No part of a scene's script; only a send of the record changes them. */
export type Notes = Readonly<Record<string, string>>
/** The one stored record of a scene. The scene's name is `arranged.id` and nowhere else: a program keeps no copy of it. */
export interface Written<T extends object = {}> { readonly arranged: Scene; readonly told: Told<T> }

/** A new scene's record: version 0. */
export const written = <T extends object>(arranged: Scene, texts: T & Own): Written<T> => ({ arranged, told: { ...texts, version: 0 } as Told<T> })

/** The record after a change of the arrangement, of the texts, or of both: what is not given stays, and the version is one
 *  higher. */
export function rewritten<T extends object>(was: Written<T>, change: { readonly arranged?: Scene; readonly texts?: T & Own }): Written<T> {
  const { version: _, ...texts } = (change.texts ?? was.told) as T & { readonly version?: number }
  return { arranged: change.arranged ?? was.arranged, told: { ...texts, version: was.told.version + 1 } as Told<T> }
}

/** Everything wrong with a document that claims to be a stored record: its shape, then the arrangement's faults (scene.ts).
 *  What the texts hold is the program's own to check. */
export function writtenFaults(raw: unknown, app: Answers = {}): Finding[] {
  const fault = (code: string, where: string, text: string): Finding[] => [{ level: 'error', code, where, text: where + ': ' + text }]
  if (!isObj(raw)) return fault('bad-shape', 'record', 'a stored scene is a table { arranged, told }')
  const extra = Object.keys(raw).filter(k => k !== 'arranged' && k !== 'told')
  return [
    ...extra.length ? fault('unknown-key', 'record', extra.map(k => '"' + k + '"').join(', ') + ' is not a word here; the words are arranged, told') : [],
    ...!isObj(raw.told) ? fault('bad-shape', 'told', 'is a table with the version and the texts about the scene')
      : [
        ...!(Number.isSafeInteger(raw.told.version) && raw.told.version >= 0) ? fault('bad-version', 'told.version', 'is a whole number, 0 or more') : [],
        ...raw.told.scene !== undefined ? fault('copied-name', 'told.scene', "the scene's name is arranged.id; told keeps no copy of it") : [],
        ...raw.told.notes === undefined ? [] : !isObj(raw.told.notes) ? fault('bad-notes', 'told.notes', 'is a table of texts, each by its word')
          : Object.entries(raw.told.notes).flatMap(([word, text]) => typeof text === 'string' ? [] : fault('bad-notes', 'told.notes.' + word, 'is a text')),
      ],
    ...raw.arranged === undefined ? fault('bad-shape', 'arranged', 'a stored scene holds the scene as it is arranged') : faults(raw.arranged, app),
  ]
}
