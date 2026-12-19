// What World says of a scene beside its arrangement in the form (packages/components/src/scene.ts): the texts told about
// it, the form's own words for whoever writes a scene, what a scene is read with (the library and the plugins), the name
// World's engines call a kept setting by, and the one writer of a scene file. World reads a scene with the one reader
// (stored.ts) and compiles it itself (compile.ts).
import type { Answers, Library, Plugin, Value } from '@shared/components'
import { z } from 'zod'
import { guideDefinitionSchema } from '../guides/model.ts'
import { idSchema } from '../model/ids.ts'
import { scenarioRecordingSelectionSchema } from '../model/recording.ts'
import { scenarioGuidanceSchema } from '../model/scenario.ts'
import type { WorldPack } from '../packs/protocol.ts'
import type { Players } from './components.ts'

type Raw = Record<string, any>
/** The texts told about a scene beside its arrangement: what it teaches, what is said when, and what a study of it
 *  records. The scene's name is the arrangement's id and nowhere else. */
export interface Texts {
  readonly objectives?: readonly string[]
  readonly guide?: Value
  /** What is said at an event; `place` is its place among the event's acts. */
  readonly says?: readonly { readonly event: string; readonly at: number; readonly label?: string; readonly place: number; readonly guidance: Value }[]
  readonly records?: Readonly<Record<string, Value>>
  /** The words a plugin's pages use in this scene, by plugin: a dispatch desk's "Calls" and "Dispatch". */
  readonly wording?: Readonly<Record<string, Value>>
}
/**
 * The texts as the one reader checks them (stored.ts, storedSceneSchema): a word they do not have is refused at its place,
 * and what a text holds unless it says otherwise is filled in: a guide starts paused and a step has no effects
 * (guides/model.ts), guidance can be dismissed, names no objects and has the default tone (model/scenario.ts), and a text
 * said is the first of its event's acts. The words of a plugin's pages are that plugin's to check.
 */
export const textsSchema = z.strictObject({
  objectives: z.array(z.string().min(1)).optional(),
  guide: guideDefinitionSchema.optional(),
  says: z.array(z.strictObject({
    event: idSchema, at: z.number().finite().nonnegative(), label: z.string().min(1).optional(),
    place: z.number().int().nonnegative().default(0), guidance: scenarioGuidanceSchema,
  })).optional(),
  records: z.record(idSchema, scenarioRecordingSelectionSchema.omit({ packId: true })).optional(),
  wording: z.record(idSchema, z.unknown()).optional(),
}) as unknown as z.ZodType<Texts>

/**
 * The form's own words, as World takes a scene at its doors: one short text for whoever writes a scene, which describe
 * gives beside what each plugin offers (core/scenes/describe.ts). tests/scene-describe.test.ts holds it to the words the
 * form reads (packages/components, faults) and these texts; a word World does nothing with yet is left out.
 */
export const sceneFormWords = [
  'A scene is { arranged, told }.',
  'arranged is in the form "scene/1": format "scene/1", id (its name), label, about, conditions, parts, connections, types, roles, sides, events, opens.',
  'conditions: date, when it begins, like 2026-10-30T04:00:00Z, and those the plugins own.',
  'parts: things by name, each { is, label, at, set, parts }. is names a component or a kept setting; at is { lon, lat }; parts are the things it holds. A thing holds what its component holds, its base\'s and its own: set only what differs. A setting that points at a thing is { to: "<its name>" }.',
  'types: kept settings by name, each { is, label, set }; a thing whose is names one holds its settings.',
  'connections: by name, each { a, b, by }: a and b are { part, port }, by the kind of connection.',
  'sides: by name, each { label, colour, hostile }: hostile lists the sides it fights.',
  'roles: by name, each { label, class } with sees ("all" or a list of sides), or { label, plays }: plays lists other roles, or things a person may play.',
  'events: by name, each { at, label, do }: at in seconds from the beginning; do lists acts, each one of { add: { <name>: thing } }, { alter: { <name>: { set } } } (null gives back the component\'s value), { remove: [names] }, { write: { conditions } } and { tell, to: "<thing>" } or { tell, by: "<plugin>" }, with with: what it is told.',
  'opens: where the map opens, { lon, lat, zoom }.',
  'told: objectives, a list of texts; says, what is said at an event, each { event, at, label, place, guidance }; guide, the steps of a guide; records, what a plugin records, by plugin; wording, the words of a plugin\'s pages, by plugin.',
  'World says itself which scene a copy was made from and which version its texts are: leave out from and told.version.',
].join('\n')

/**
 * What the form is read with: the program's component library and its plugins. A part is played by the one plugin that
 * plays a role of its component (`Plugin.plays`, base roles included), and a part no plugin plays is refused (compile.ts,
 * sceneCast). `answers` are what a scene is checked with (faults): the library's and the plugins'.
 */
export interface FormGiven {
  readonly library: Library
  readonly plugins: ReadonlyArray<Plugin>
  readonly answers: Answers
  /** Who plays a thing of each component. */
  readonly players: Players
  /** The Packs the plugins are: what makes, configures and tells a scene's things (compile.ts). */
  readonly packs: ReadonlyArray<WorldPack>
}

/** A kept setting may not have its component's name: "ambulance", as this scene sets it. */
const HERE = '-here'
/** The name World's engines call a kept setting or a component by: a kept setting's without HERE. */
export const worldName = (is: string): string => is.endsWith(HERE) ? is.slice(0, -HERE.length) : is

const same = (a: unknown, b: unknown) => Bun.deepEquals(a, b)
/**
 * What a text holds unless it says otherwise, as textsSchema fills it in. A record always holds them, and its digest is
 * taken of it. The one writer leaves them out of a scene file (sceneFileText) and the one reader fills them in again, so
 * a record written and read again is the same record.
 */
const FILLS = { guide: { startPaused: true }, step: { effects: [] }, guidance: { objectIds: [], dismissible: true, tone: 'default' }, say: { place: 0 } }
const leftOut = (x: Raw, fills: Raw): Raw => Object.fromEntries(Object.entries(x).filter(([key, value]) => !(key in fills && same(value, fills[key]))))
const shortTexts = (texts: Raw): Raw => ({
  ...texts,
  ...(texts.guide && { guide: { ...leftOut(texts.guide, FILLS.guide), steps: texts.guide.steps.map((step: Raw) => leftOut(step, FILLS.step)) } }),
  ...(texts.says && { says: texts.says.map((say: Raw) => ({ ...leftOut(say, FILLS.say), guidance: leftOut(say.guidance, FILLS.guidance) })) }),
})

type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }
/** Lists whose entries are written one to a line: every part, connection, type, role, side and event, every text said,
 *  step of the guide, record and plugin's page words. */
const ONE_TO_A_LINE = new Set(['arranged.parts', 'arranged.connections', 'arranged.types', 'arranged.roles', 'arranged.sides', 'arranged.events',
  'told.says', 'told.guide.steps', 'told.records', 'told.wording'])
const WIDTH = 120
const oneLine = (value: Json): string => Array.isArray(value) ? `[${value.map(oneLine).join(', ')}]`
  : value !== null && typeof value === 'object' ? `{${Object.entries(value).map(([key, x]) => `${JSON.stringify(key)}: ${oneLine(x)}`).join(', ')}}`
  : JSON.stringify(value)
const lines = (value: Json, path: string, indent: string, entry: boolean): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const line = oneLine(value)
  if (entry || path !== '' && indent.length + line.length <= WIDTH) return line
  const inner = `${indent}  `, each = ONE_TO_A_LINE.has(path)
  const entries: [string, Json][] = Array.isArray(value) ? value.map((x, i) => [String(i), x]) : Object.entries(value)
  if (entries.length === 0) return line
  const body = entries.map(([key, x]) => `${inner}${Array.isArray(value) ? '' : `${JSON.stringify(key)}: `}${lines(x, Array.isArray(value) ? path : path === '' ? key : `${path}.${key}`, inner, each)}`)
  return Array.isArray(value) ? `[\n${body.join(',\n')}\n${indent}]` : `{\n${body.join(',\n')}\n${indent}}`
}
/** A stored scene as people read it: one line to a part, connection, type, role, side and event, to a text said, a step
 *  of the guide, a record and a plugin's page words; a short value on one line; the rest indented by two; what a text holds unless it
 *  says otherwise left out (FILLS). Every scene file is written so, by this one writer. */
export const sceneFileText = (stored: { readonly arranged: unknown; readonly told: object }): string =>
  `${lines(JSON.parse(JSON.stringify({ arranged: stored.arranged, told: shortTexts(stored.told) })) as Json, '', '', false)}\n`
