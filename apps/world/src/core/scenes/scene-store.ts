// World's store of scenes, outside any Workspace: one folder a scene, scenes/<id>/ beside workspaces/ in World's data folder.
//   edit-token   the scene's edit token, given once when the scene is made and never in any answer
//   scene.json   its record { arranged, told } (stored.ts), from its first send on
// A new scene's id is a v4 uuid. Whoever holds its token sends its whole record, at the version it read; anyone with the
// id reads it. The scenes World ships are read here too, by their own ids, and are never sent: a copy is made of them.
// A session is a scene of the reserved Workspace made from one version of a record (scene-store-api.ts).
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { rewritten, written } from '@shared/components'
import { z, ZodError } from 'zod'
import type { CompiledScene } from '../model/index.ts'
import { createKeyedOperations } from '../storage/keyed-operations.ts'
import { isSceneFormRefusal, readStoredScene, sceneDigest, storedSceneSchema, textsOf, writeStoredScene, type StoredScene } from './stored.ts'

/** One fault of a record that was sent, at its place. */
export interface SceneFault { readonly text: string; readonly code?: string }

/** A request the store refuses: its HTTP status, a code and a sentence, and what the caller needs to go on. */
export interface SceneStoreRefusal extends Error {
  readonly status: 403 | 404 | 409 | 422
  readonly code: string
  readonly details?: Readonly<Record<string, unknown>>
}
const refusal = (status: SceneStoreRefusal['status'], code: string, message: string, details?: Readonly<Record<string, unknown>>): SceneStoreRefusal =>
  Object.assign(new Error(message), { status, code, ...(details === undefined ? {} : { details }) })
export const isSceneStoreRefusal = (error: unknown): error is SceneStoreRefusal =>
  error instanceof Error && 'status' in error && typeof (error as { status: unknown }).status === 'number' && 'code' in error

export interface SceneStore {
  /** A new scene: its id and edit token. Made from another scene (`from`), it holds that one's record as it is now, at
   *  version 0, under its own id and `from` that scene at that version; else it holds only its token until it is sent. */
  readonly create: (from?: string) => Promise<{ readonly scene: string; readonly editToken: string }>
  /** The record of a scene, or null for a scene of the store that has not been sent yet. */
  readonly read: (scene: string) => Promise<StoredScene | null>
  /** Sends a scene's whole record, at the version it was read at: its version now, the same when nothing changed. */
  readonly send: (scene: string, token: string | null, body: unknown) => Promise<{ readonly version: number }>
}

const sceneUuid = z.string().uuid()
const notFound = (scene: string) => refusal(404, 'scene_not_found', `There is no scene ${scene}`)

export const createSceneStore = (config: {
  readonly dataDir: string
  readonly compileScene: (stored: StoredScene) => Promise<CompiledScene>
  /** The scenes World ships (src/scenes), read by their ids, never sent. */
  readonly preparedScenes: ReadonlyArray<StoredScene>
}): SceneStore => {
  const root = join(config.dataDir, 'scenes')
  const paths = (scene: string) => ({ folder: join(root, scene), token: join(root, scene, 'edit-token'), record: join(root, scene, 'scene.json') })
  const sends = createKeyedOperations<string>()

  /** The token of a scene of the store; null when there is no such scene. */
  const tokenOf = async (scene: string): Promise<string | null> => {
    if (!sceneUuid.safeParse(scene).success) return null
    try { return (await readFile(paths(scene).token, 'utf8')).trim() }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
  }
  const shipped = (scene: string): StoredScene | undefined => config.preparedScenes.find(record => record.arranged.id === scene)

  const read = async (scene: string): Promise<StoredScene | null> => {
    const own = shipped(scene)
    if (own !== undefined) return own
    if (await tokenOf(scene) === null) throw notFound(scene)
    return await readStoredScene(paths(scene).record)
  }

  const create = async (from?: string): Promise<{ readonly scene: string; readonly editToken: string }> => {
    const source = from === undefined ? undefined : await read(from)
    if (source === null) throw refusal(404, 'not_sent', `Nothing has been sent to scene ${from} yet`)
    const scene = randomUUID(), editToken = randomUUID(), at = paths(scene)
    await mkdir(at.folder, { recursive: true })
    await writeFile(at.token, `${editToken}\n`, { flag: 'wx' })
    if (source !== undefined) {
      await writeStoredScene(at.record, written({ ...source.arranged, id: scene, from: { scene: from!, version: source.told.version } }, textsOf(source)))
    }
    return { scene, editToken }
  }

  /** What a compile refused, each fault a text; any other failure is not the record's and is thrown on. */
  const compileFaults = async (record: StoredScene): Promise<ReadonlyArray<SceneFault>> => {
    try { await config.compileScene(record); return [] }
    catch (error) {
      if (error instanceof ZodError) return error.issues.map(issue => ({ text: `${issue.path.join('.')}: ${issue.message}` }))
      if (isSceneFormRefusal(error)) return [{ text: error.message }]
      throw error
    }
  }

  const send = (scene: string, token: string | null, body: unknown): Promise<{ readonly version: number }> => sends.run(scene, async () => {
    const held = await tokenOf(scene)
    if (held === null && shipped(scene) === undefined) throw notFound(scene)
    if (held === null || token !== held) {
      throw refusal(403, 'edit_token', `Scene ${scene} is changed only with its edit token, in the Edit-Token header. To change a copy of your own, make one: POST /api/scenes {"from": "${scene}"}`)
    }
    const given = storedSceneSchema.safeParse(body)
    if (!given.success) throw refusal(422, 'faults', 'The record has faults; nothing was stored', { faults: given.error.issues.map(issue => ({ text: issue.message })) })
    const record = given.data, stored = await readStoredScene(paths(scene).record)
    const version = stored?.told.version ?? 0
    if (record.told.version !== version) {
      throw refusal(409, 'version', `Scene ${scene} is at version ${version}, not ${record.told.version}: read it again, make your change again and send it again`, { version })
    }
    const own: SceneFault[] = [
      ...record.arranged.id === scene ? [] : [{ code: 'id', text: `arranged.id: this scene's id is ${scene}` }],
      ...Bun.deepEquals(record.arranged.from, stored?.arranged.from) ? [] : [{ code: 'from', text: `arranged.from: World says which scene this one was made from; send it as read${stored?.arranged.from === undefined ? ', without from' : ''}` }],
    ]
    if (own.length > 0) throw refusal(422, 'faults', 'The record has faults; nothing was stored', { faults: own })
    if (stored !== null && sceneDigest(record) === sceneDigest(stored)) return { version }
    const faults = await compileFaults(record)
    if (faults.length > 0) throw refusal(422, 'faults', 'The scene does not compile; nothing was stored', { faults })
    const next = rewritten(stored ?? record, { arranged: record.arranged, texts: textsOf(record) })
    await writeStoredScene(paths(scene).record, next)
    return { version: next.told.version }
  })

  return { create, read, send }
}
