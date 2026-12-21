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
import { isObj, writtenFaults, type Scene, type Written } from '@shared/components'
import { z } from 'zod'
import { compiledSceneSchema, sceneIdSchema, type CompiledScene, type SceneId } from '../model/index.ts'
import { writeAtomic } from '../storage/atomic-write.ts'
import { sceneFileText, textsSchema, type Texts } from './form.ts'

/** The one stored record of a scene. */
export type StoredScene = Written<Texts>

/** The one reader of a stored record, each fault a sentence at its place: packages/components reads it, and World its own
 *  texts (form.ts, textsSchema), which fills in what they hold unless they say otherwise (the one writer, sceneFileText,
 *  leaves it out). */
export const storedSceneSchema = z.custom<StoredScene>().superRefine((value, context) => {
  for (const finding of writtenFaults(value)) context.addIssue({ code: 'custom', message: finding.text, params: { code: finding.code } })
}).transform((stored, context): StoredScene => {
  const texts = textsSchema.safeParse(textsOf(stored))
  if (texts.success) return { ...stored, told: { ...texts.data, version: stored.told.version } }
  for (const issue of texts.error.issues) {
    const said = issue.code === 'unrecognized_keys' ? `${issue.keys.map(key => `"${key}"`).join(', ')} is not a word here` : issue.message
    context.addIssue({ code: 'custom', message: `${['told', ...issue.path].join('.')}: ${said}`, params: { code: issue.code } })
  }
  return z.NEVER
})

/** What a now began from: the arrangement as compiled then, which arrangement that was, the plugins and engines it was
 *  built with, its planning epoch and when. */
const beganShape = z.object({
  at: z.string().datetime({ offset: true }),
  compiled: compiledSceneSchema,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  plugins: z.array(z.object({ id: z.string().min(1), version: semanticVersionSchema }).strict()),
  engines: z.array(z.object({
    id: z.string().min(1), version: semanticVersionSchema, pluginId: z.string().min(1), clock: z.enum(['simulation', 'live', 'none']),
  }).strict()),
  epoch: z.string().uuid(),
}).strict()
export type Began = Omit<z.infer<typeof beganShape>, 'compiled'> & { readonly compiled: CompiledScene }
// The compiled scene is checked by its schema and typed as World types it (as the compiler gives it).
export const beganSchema = beganShape as unknown as z.ZodType<Began>

/** One fault of a scene: a sentence that begins with its place, and the code of its kind where it has one. */
export interface SceneFault { readonly text: string; readonly code?: string }

/** A scene the form cannot hold: refused with every fault found, each a plain sentence naming the thing, the same wherever it
 *  is found, never dropped. Its message is the sentences joined. */
export const sceneFormRefusal = (reason: string | ReadonlyArray<SceneFault>): Error => {
  const faults = typeof reason === 'string' ? [{ text: reason }] : reason
  return Object.assign(new Error(faults.map(fault => fault.text).join('; ')), { code: 'scene_form_refused', faults })
}
export const isSceneFormRefusal = (error: unknown): error is Error =>
  error instanceof Error && (error as Error & { code?: unknown }).code === 'scene_form_refused'

/** Every fault of a refusal from compileScene or the stored-scene reader, uncut, each at its place with its code (a zod
 *  issue's own, or the one it carries); null for any other error. */
export const sceneFaultsOf = (error: unknown): ReadonlyArray<SceneFault> | null => {
  if (isSceneFormRefusal(error)) return (error as Error & { readonly faults: ReadonlyArray<SceneFault> }).faults
  if (!(error instanceof z.ZodError)) return null
  return error.issues.map(issue => {
    const code = (issue as { readonly params?: { readonly code?: unknown } }).params?.code ?? (issue.code === 'custom' ? undefined : issue.code)
    return { text: issue.path.length === 0 ? issue.message : `${issue.path.map(String).join('.')}: ${issue.message}`, ...(typeof code === 'string' && { code }) }
  })
}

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
 * The one reading of a scene given at a door, `{ arranged, told }`, `told` left out when nothing is told, as the record
 * of a new scene. What is no such pair and World's own words are refused here, in words for whoever gives it; the rest is
 * read as a stored record is (storedSceneSchema). Every fault is a sentence at its place, all refused together
 * (sceneFormRefusal), as compile refuses a scene's faults.
 */
export const readGivenScene = (given: unknown): StoredScene => {
  if (!isObj(given)) throw sceneFormRefusal('scene: a scene is a table { arranged, told }')
  const { arranged, told: texts, ...others } = given, told = texts ?? {}, unknown = Object.keys(others)
  const own: SceneFault[] = [
    ...unknown.length > 0 ? [{ code: 'unknown-key', text: `scene: ${unknown.map(word => `"${word}"`).join(', ')} is not a word here; the words are arranged, told` }] : [],
    ...!isObj(told) ? [{ code: 'bad-shape', text: 'told: is a table of the texts about the scene' }]
      : told.version !== undefined ? [{ code: 'version', text: 'told.version: World counts the versions of a scene itself; leave it out' }] : [],
    ...isObj(arranged) && arranged.from !== undefined ? [{ code: 'from', text: 'from: World says which scene a copy was made from; leave it out' }] : [],
  ]
  const read = storedSceneSchema.safeParse({ arranged, told: { ...(isObj(told) && told), version: 0 } })
  if (!read.success || own.length > 0) throw sceneFormRefusal([...own, ...read.error === undefined ? [] : sceneFaultsOf(read.error)!])
  return read.data
}

/**
 * A scene's script: the events it plays, what is said at them and its guide. An AI caller is never given it (D13): it reads
 * a scene without it (withoutScript), and arranges one that carries none (carriesScript) and keeps the stored one
 * (withKept). Named here and nowhere else.
 */
const SCRIPT: ReadonlySet<string> = new Set(['arranged.events', 'told.says', 'told.guide'])
/** The words of a scene that are its script, or all the others. */
const part = (scene: GivenScene, script: boolean): GivenScene => Object.fromEntries(Object.entries(scene).map(([half, said]) =>
  [half, Object.fromEntries(Object.entries(said).filter(([word]) => SCRIPT.has(`${half}.${word}`) === script))])) as unknown as GivenScene
export const withoutScript = (scene: GivenScene): GivenScene => part(scene, false)
/** Whether what is given as a scene, not read yet, says anything of a script. */
export const carriesScript = (given: unknown): boolean =>
  Object.entries(given ?? {}).some(([half, said]) => Object.keys(said ?? {}).some(word => SCRIPT.has(`${half}.${word}`)))
/** A scene given without its script, with what it leaves out of the stored one: its script, and each text it does not give
 *  (the reader adds no text that was not given, textsSchema). */
export const withKept = (stored: StoredScene, given: StoredScene): StoredScene =>
  ({ arranged: { ...given.arranged, ...part(stored, true).arranged }, told: { ...stored.told, ...textsOf(given) } })

/** The digest of a stored record, or of what is said in one: changes when, and only when, what it says changes. The order
 *  of words says nothing, but that of the events does: those of one second play in the order they are written. */
export const sceneDigest = ({ arranged, told }: GivenScene | StoredScene): string => createHash('sha256').update(stableJson({
  arranged: { ...arranged, ...(arranged.events !== undefined && { events: Object.entries(arranged.events) }) }, told,
})).digest('hex')

export const compiledSceneDigest = (compiled: CompiledScene): string =>
  createHash('sha256').update(JSON.stringify(compiledSceneSchema.parse(compiled))).digest('hex')

export const scenePaths = (root: string, id: SceneId) => {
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
export const listStoredScenes = async (root: string): Promise<ReadonlyArray<SceneId>> => {
  let entries: ReadonlyArray<{ readonly isDirectory: () => boolean; readonly name: string }>
  try { entries = await readdir(root, { withFileTypes: true }) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  return entries
    .filter(entry => entry.isDirectory())
    .flatMap(entry => { const id = sceneIdSchema.safeParse(entry.name); return id.success ? [id.data] : [] })
    .sort()
}
