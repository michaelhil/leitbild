// The stored scene: the one thing World keeps of a scene, in <workspace>/world/scenes/<id>/.
//   scene.json       { scene, beside }: the scene in the form (packages/components/src/scene.ts), with `from` when it was
//                    made from another as that one stood, and the texts about it (core/scenes/form.ts). Nothing else.
//   dashboards.json  the dashboards of its screens, kept over Reset
//   begins/          only for a scene made from another as it stood: that moment (snapshot.json, runtimes/)
//   now/             where it stands: began.json (what this now began from) and the engine's own files (snapshot.json,
//                    events.jsonl, runtimes/, history.sqlite, execution.json, guides/). Reset removes it and begins again.
// What World's compiler reads is made from the form at each beginning (`arrangementOf`); the form is the only shape stored.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { semanticVersionSchema } from '@leitbild/contracts'
import { stableJson } from '@leitbild/module-runtime'
import type { Scene } from '@shared/components'
import { z } from 'zod'
import { compiledScenarioSchema, simulationRunIdSchema, type CompiledScenario, type SimulationRunId } from '../model/index.ts'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../scenarios/definition.ts'
import { writeAtomic } from '../storage/atomic-write.ts'
import { toScenario, toScene, WORLD_THINGS, type Beside, type ThingLibrary } from './form.ts'

const formSceneSchema = z.custom<Scene>(value => typeof value === 'object' && value !== null
  && (value as { format?: unknown }).format === 'scene/1'
  && typeof (value as { id?: unknown }).id === 'string'
  && typeof (value as { label?: unknown }).label === 'string'
  && typeof (value as { parts?: unknown }).parts === 'object', 'a scene in the form (scene/1)')
const besideSchema = z.custom<Beside>(value => typeof value === 'object' && value !== null
  && typeof (value as { scene?: unknown }).scene === 'string', 'the texts beside a scene')

export const storedSceneSchema = z.object({ scene: formSceneSchema, beside: besideSchema }).strict()
export type StoredScene = z.infer<typeof storedSceneSchema>

/** What a now began from: the arrangement as compiled then, which arrangement that was, the plugins and engines it was
 *  built with, its planning epoch and when. */
const beganShape = z.object({
  at: z.string().datetime({ offset: true }),
  compiled: compiledScenarioSchema,
  arranged: z.string().regex(/^[a-f0-9]{64}$/),
  packs: z.array(z.object({ id: z.string().min(1), version: semanticVersionSchema }).strict()),
  engines: z.array(z.object({
    id: z.string().min(1), version: semanticVersionSchema, packId: z.string().min(1), clock: z.enum(['simulation', 'live', 'none']),
  }).strict()),
  epoch: z.string().uuid(),
}).strict()
export type Began = Omit<z.infer<typeof beganShape>, 'compiled'> & { readonly compiled: CompiledScenario }
// The compiled scenario is checked by its schema and typed as World types it (as the compiler gives it).
export const beganSchema = beganShape as unknown as z.ZodType<Began>

/** A save the form cannot hold: refused with a plain sentence naming the thing, never dropped. */
export const sceneFormRefusal = (reason: string): Error =>
  Object.assign(new Error(`This scene cannot be saved yet: ${reason}`), { code: 'scene_form_refused' })
export const isSceneFormRefusal = (error: unknown): error is Error =>
  error instanceof Error && (error as Error & { code?: unknown }).code === 'scene_form_refused'

/** A scene written in today's words (the Builder, the API) as it is stored. What the form cannot hold is refused. */
export const storedSceneOf = (source: ScenarioDefinition, library: ThingLibrary = WORLD_THINGS): StoredScene => {
  const parsed = scenarioDefinitionSchema.parse(source)
  try { return toScene(parsed, library) as StoredScene }
  catch (error) { throw sceneFormRefusal(error instanceof Error ? error.message : String(error)) }
}

/** The stored scene in the words World's compiler reads, made from the form. */
export const arrangementOf = (stored: StoredScene, library: ThingLibrary = WORLD_THINGS): ScenarioDefinition =>
  scenarioDefinitionSchema.parse(toScenario(stored.scene, stored.beside, library))

/** Which arrangement this is: changes when, and only when, what is stored of the scene changes. */
export const arrangedDigest = (stored: StoredScene): string => createHash('sha256').update(stableJson(stored)).digest('hex')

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
export const writeStoredScene = (path: string, scene: StoredScene): Promise<void> => writeJson(path, storedSceneSchema, scene)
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
