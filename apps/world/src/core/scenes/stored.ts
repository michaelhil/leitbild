// The stored scene: the one thing World keeps of a scene, in <workspace>/world/scenes/<id>/.
//   scene.json       { arranged, told } (packages/components, written.ts): the scene as it is arranged, in the form, with
//                    `from` when it was made from another as that one stood; and what is told about it, its version and
//                    the texts (core/scenes/form.ts, Texts). Nothing else.
//   dashboards.json  the dashboards of its screens, kept over Reset
//   begins/          only for a scene made from another as it stood: that moment (snapshot.json, runtimes/)
//   now/             where it stands: began.json (what this now began from) and the engine's own files (snapshot.json,
//                    events.jsonl, runtimes/, history.sqlite, execution.json, guides/). Reset removes it and begins again.
// World compiles the stored scene itself (compile.ts). Its doors give and take the scene in the form too (GivenScene):
// without World's own words, read by the one reader. The form is the only shape stored.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { semanticVersionSchema } from '@leitbild/contracts'
import { stableJson } from '@leitbild/module-runtime'
import { faults, written, writtenFaults, type Scene, type Written } from '@shared/components'
import { z } from 'zod'
import { compiledScenarioSchema, simulationRunIdSchema, type CompiledScenario, type SimulationRunId } from '../model/index.ts'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../scenarios/definition.ts'
import { writeAtomic } from '../storage/atomic-write.ts'
import { sceneFileText, textsSchema, toScenario, toScene, type FormGiven, type Texts } from './form.ts'

/** The one stored record of a scene. */
export type StoredScene = Written<Texts>

/** The one reader of a stored record, each fault a sentence at its place: packages/components reads it, and World its own
 *  texts (form.ts, textsSchema), which fills in what they hold unless they say otherwise (the one writer, sceneFileText,
 *  leaves it out). */
export const storedSceneSchema = z.custom<StoredScene>().superRefine((value, context) => {
  for (const finding of writtenFaults(value)) context.addIssue({ code: 'custom', message: finding.text })
}).transform((stored, context): StoredScene => {
  const texts = textsSchema.safeParse(textsOf(stored))
  if (texts.success) return { ...stored, told: { ...texts.data, version: stored.told.version } }
  for (const issue of texts.error.issues) {
    const said = issue.code === 'unrecognized_keys' ? `${issue.keys.map(key => `"${key}"`).join(', ')} is not a word here` : issue.message
    context.addIssue({ code: 'custom', message: `${['told', ...issue.path].join('.')}: ${said}` })
  }
  return z.NEVER
})

/** What a now began from: the arrangement as compiled then, which arrangement that was, the plugins and engines it was
 *  built with, its planning epoch and when. */
const beganShape = z.object({
  at: z.string().datetime({ offset: true }),
  compiled: compiledScenarioSchema,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  packs: z.array(z.object({ id: z.string().min(1), version: semanticVersionSchema }).strict()),
  engines: z.array(z.object({
    id: z.string().min(1), version: semanticVersionSchema, packId: z.string().min(1), clock: z.enum(['simulation', 'live', 'none']),
  }).strict()),
  epoch: z.string().uuid(),
}).strict()
export type Began = Omit<z.infer<typeof beganShape>, 'compiled'> & { readonly compiled: CompiledScenario }
// The compiled scenario is checked by its schema and typed as World types it (as the compiler gives it).
export const beganSchema = beganShape as unknown as z.ZodType<Began>

/** A scene the form cannot hold: refused with one plain sentence naming the thing, the same wherever it is found, never dropped. */
export const sceneFormRefusal = (reason: string): Error =>
  Object.assign(new Error(reason), { code: 'scene_form_refused' })
export const isSceneFormRefusal = (error: unknown): error is Error =>
  error instanceof Error && (error as Error & { code?: unknown }).code === 'scene_form_refused'

const isTable = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
/**
 * A document as World reads it, for comparing two: a timeline with no cues is none, and a list of named things (each
 * entry with an id) is read by name, not by its place, but for the timeline's cues, which fire in their order. The form
 * holds things by name, so the order of plugins, of a plugin's items and of its kept types is not held.
 */
const asRead = (value: unknown, path = ''): unknown => {
  if (Array.isArray(value)) {
    const each = value.map(x => asRead(x, `${path}[]`))
    const named = path !== 'timeline.cues' && each.length > 0 && each.every(x => isTable(x) && typeof x.id === 'string')
    return named ? Object.fromEntries(each.map(x => [(x as { id: string }).id, x])) : each
  }
  if (!isTable(value)) return value
  return Object.fromEntries(Object.entries(value).flatMap(([key, x]) => {
    const at = path === '' ? key : `${path}.${key}`
    if (at === 'timeline' && isTable(x) && Array.isArray(x.cues) && x.cues.length === 0) return []
    return [[key, asRead(x, at)]]
  }))
}

/** The first place where two documents differ, as a dotted path; undefined when they are the same. */
const differs = (a: unknown, b: unknown, path: ReadonlyArray<string> = []): string | undefined => {
  if (Bun.deepEquals(a, b)) return undefined
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return path.join('.') || 'the scene'
  // What is gone is named before what it turned into.
  const keys = Object.keys(a), gone = keys.filter(key => (a as Record<string, unknown>)[key] !== undefined && (b as Record<string, unknown>)[key] === undefined)
  if (gone.length > 0) return [...path, gone[0]!].join('.')
  for (const key of new Set([...keys, ...Object.keys(b)])) {
    const found = differs((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], [...path, key])
    if (found !== undefined) return found
  }
  return path.join('.') || 'the scene'
}

/**
 * A scene written in today's words (the Builder, the API) as the form holds it. It must come back from the form as it
 * was written: what the form would change or lose is refused, naming it, never dropped. And it must be a scene without
 * faults, as the library and the plugins answer (faults): each fault is said at its place.
 */
export const formOf = (source: ScenarioDefinition, given: FormGiven): { readonly arranged: Scene; readonly texts: Texts } => {
  // In today's words a plugin's configuration word left empty is unsaid: the Builder leaves groups: [] when the last group
  // goes. The form keeps no such word, so the scene is read, and compared, without it. A setting's empty value is said.
  const written = scenarioDefinitionSchema.parse(source), parsed = { ...written, packs: written.packs.map(p => isTable(p.config) ? { ...p, config: Object.fromEntries(Object.entries(p.config).filter(([, v]) => !(Array.isArray(v) ? v.length === 0 : isTable(v) && Object.keys(v).length === 0))) } : p) }
  try {
    const held = toScene(parsed, given)
    const lost = differs(asRead(parsed), asRead(scenarioDefinitionSchema.parse(toScenario(held.arranged, held.texts, given))))
    if (lost !== undefined) throw new Error(`${lost}: the form has no place for it`)
    const found = faults(held.arranged, given.answers).filter(finding => finding.level === 'error')
    if (found.length > 0) throw new Error(found.map(finding => finding.text).join('; '))
    return held
  } catch (error) {
    if (isSceneFormRefusal(error)) throw error
    throw sceneFormRefusal(error instanceof Error ? error.message : String(error))
  }
}

/** A new scene's record, from today's words: version 0. */
export const storedSceneOf = (source: ScenarioDefinition, given: FormGiven): StoredScene => {
  const { arranged, texts } = formOf(source, given)
  return written(arranged, texts)
}

/** The stored scene in the words World's compiler reads, made from the form. */
export const arrangementOf = (stored: StoredScene, given: FormGiven): ScenarioDefinition =>
  scenarioDefinitionSchema.parse(toScenario(stored.arranged, textsOf(stored), given))

/** The texts told about a scene, without the record's version. */
export const textsOf = (stored: StoredScene): Texts => { const { version: _, ...texts } = stored.told; return texts }

/**
 * A scene as World's doors give and take it: the arrangement and the texts told about it, without World's own words,
 * the record's version (told.version) and the scene a copy was made from (`from`). A read leaves them out, every door
 * refuses them, and an arrange keeps the stored ones.
 */
export interface GivenScene { readonly arranged: Scene; readonly told: Texts }

/** A stored scene as a read gives it: without World's own words. */
export const givenSceneOf = (stored: StoredScene): GivenScene => {
  const { from: _, ...arranged } = stored.arranged
  return { arranged, told: textsOf(stored) }
}

/**
 * The one reading of a scene given at a door, `{ arranged, told }`, `told` left out when nothing is told: World's own
 * words are refused, then it is read as a stored record is (storedSceneSchema). Every fault is a sentence at its place,
 * all refused together (sceneFormRefusal), as compile refuses a scene's faults.
 */
export const readGivenScene = (given: unknown): GivenScene => {
  const told = isTable(given) ? given.told ?? {} : undefined
  const own = [
    ...isTable(told) && told.version !== undefined ? ['told.version: World counts the versions of a scene itself; leave it out'] : [],
    ...isTable(given) && isTable(given.arranged) && given.arranged.from !== undefined ? ['from: World says which scene a copy was made from; leave it out'] : [],
  ]
  if (own.length > 0) throw sceneFormRefusal(own.join('; '))
  const read = storedSceneSchema.safeParse(isTable(given) && isTable(told) ? { ...given, told: { ...told, version: 0 } } : given)
  if (!read.success) throw sceneFormRefusal(read.error.issues.map(issue => issue.message).join('; '))
  return givenSceneOf(read.data)
}

/** The stored record's digest: changes when, and only when, what is stored of the scene changes. */
export const sceneDigest = (stored: StoredScene): string => createHash('sha256').update(stableJson(stored)).digest('hex')

export const compiledScenarioDigest = (scenario: CompiledScenario): string =>
  createHash('sha256').update(JSON.stringify(compiledScenarioSchema.parse(scenario))).digest('hex')

export const scenePaths = (root: string, id: SimulationRunId) => {
  const folder = join(root, id), begins = join(folder, 'begins'), now = join(folder, 'now')
  return {
    folder,
    scene: join(folder, 'scene.json'),
    dashboards: join(folder, 'dashboards.json'),
    begins,
    beginsSnapshot: join(begins, 'snapshot.json'),
    beginsRuntimes: join(begins, 'runtimes'),
    now,
    began: join(now, 'began.json'),
    snapshot: join(now, 'snapshot.json'),
    events: join(now, 'events.jsonl'),
    runtimes: join(now, 'runtimes'),
    runtime: (runtimeId: string) => join(now, 'runtimes', `${runtimeId}.json`),
    history: join(now, 'history.sqlite'),
    execution: join(now, 'execution.json'),
    guides: join(now, 'guides'),
  }
}
export type ScenePaths = ReturnType<typeof scenePaths>

const readJson = async <T>(path: string, schema: z.ZodType<T>): Promise<T | null> => {
  let text: string
  try { text = await readFile(path, 'utf8') }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  return schema.parse(JSON.parse(text) as unknown)
}
const writeJson = async <T>(path: string, schema: z.ZodType<T>, value: T): Promise<void> => {
  const valid = schema.parse(value)
  await mkdir(dirname(path), { recursive: true })
  await writeAtomic(path, `${JSON.stringify(valid, null, 2)}\n`)
}

export const readStoredScene = (path: string): Promise<StoredScene | null> => readJson(path, storedSceneSchema)
export const writeStoredScene = async (path: string, scene: StoredScene): Promise<void> => {
  const valid = storedSceneSchema.parse(scene)
  await mkdir(dirname(path), { recursive: true })
  await writeAtomic(path, sceneFileText(valid))
}
export const readBegan = (path: string): Promise<Began | null> => readJson(path, beganSchema)
export const writeBegan = (path: string, began: Began): Promise<void> => writeJson(path, beganSchema, began)

/**
 * The scenes stored under a Workspace's scene folder, one directory each, named by its id. Lists the directory only;
 * a scene it names may still prove unreadable when read. A missing folder holds none.
 */
export const listStoredScenes = async (root: string): Promise<ReadonlyArray<SimulationRunId>> => {
  let entries: ReadonlyArray<{ readonly isDirectory: () => boolean; readonly name: string }>
  try { entries = await readdir(root, { withFileTypes: true }) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  return entries
    .filter(entry => entry.isDirectory())
    .flatMap(entry => { const id = simulationRunIdSchema.safeParse(entry.name); return id.success ? [id.data] : [] })
    .sort()
}
