// World's store of scenes, outside any Workspace: one folder a scene, scenes/<id>/ beside workspaces/ in World's data folder.
//   edit-token          the scene's edit token, given once when the scene is made and never in any answer
//   scene.json          its record { arranged, told } (stored.ts) as it is now, from its first send on
//   versions/<n>.json   the record as it was stored at version n, every one kept; the file's time is when it was stored
// A new scene's id is a v4 uuid. Whoever holds its token sends its whole record, at the version it read, or a session's
// record as it stands; anyone with the id reads it and every version of it. The scenes World ships are read here too, by
// their own ids, and are never sent: a copy is made of them. A session is a scene of the reserved Workspace made from one
// version of a record (scene-store-api.ts); its record is read here from that Workspace's folder, as it stands.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { behind, changed, isObj, player, rewritten, written, type Changes, type Scene, type Things } from '@shared/components'
import { z } from 'zod'
import { COMPONENT_SITE } from '../external-screens.ts'
import { sceneIdSchema, type CompiledScene } from '../model/index.ts'
import { createKeyedOperations } from '../storage/keyed-operations.ts'
import { worldWorkspacePaths } from '../workspaces/paths.ts'
import type { FormGiven } from './form.ts'
import { readStoredScene, sceneDigest, sceneFaultsOf, scenePaths, storedSceneSchema, textsOf, writeStoredScene, type SceneFault, type StoredScene } from './stored.ts'

/** A request the store refuses: its HTTP status, a code and a sentence, and what the caller needs to go on. */
export interface SceneStoreRefusal extends Error {
  readonly status: 400 | 403 | 404 | 409 | 422
  readonly code: string
  readonly details?: Readonly<Record<string, unknown>>
}
const refusal = (status: SceneStoreRefusal['status'], code: string, message: string, details?: Readonly<Record<string, unknown>>): SceneStoreRefusal =>
  Object.assign(new Error(message), { status, code, ...(details === undefined ? {} : { details }) })
export const isSceneStoreRefusal = (error: unknown): error is SceneStoreRefusal =>
  error instanceof Error && 'status' in error && typeof (error as { status: unknown }).status === 'number' && 'code' in error

/** A version of a scene as listed: when it was stored, which a shipped scene does not say. */
export interface SceneVersion { readonly version: number; readonly at?: string }
/** A scene of the store as the list by author gives it. */
export interface AuthorsScene { readonly scene: string; readonly label: string; readonly version: number }

export interface SceneStore {
  /** A new scene: its id and edit token. Made from another scene (`from`), it holds that one's record as it is now, at
   *  version 0, under its own id and `from` that scene at that version; else it holds only its token until it is sent. */
  readonly create: (from?: string) => Promise<{ readonly scene: string; readonly editToken: string }>
  /** The record of a scene, or null for a scene of the store that has not been sent yet. */
  readonly read: (scene: string) => Promise<StoredScene | null>
  /** Every version stored, oldest first. */
  readonly versions: (scene: string) => Promise<ReadonlyArray<SceneVersion>>
  /** The record as it was stored at version n. */
  readonly version: (scene: string, version: number) => Promise<StoredScene>
  /** Sends a scene's whole record, at the version it was read at, or `{session}`, a session's record as it stands: its
   *  version now, the same when nothing changed, and what changed. */
  readonly send: (scene: string, token: string | null, body: unknown) => Promise<{ readonly version: number; readonly changes: Changes }>
  /** Session `session` of scene `scene`, its record as it stands. */
  readonly session: (scene: string, session: string) => Promise<StoredScene>
  /** The scenes of the store whose `told.notes.author` is exactly `author`, the most recently sent first; and those of
   *  that author this release cannot read, by id. */
  readonly byAuthor: (author: string) => Promise<{ readonly scenes: ReadonlyArray<AuthorsScene>; readonly unreadable: ReadonlyArray<string> }>
}

const sceneUuid = z.string().uuid()
const notFound = (scene: string) => refusal(404, 'scene_not_found', `There is no scene ${scene}`)
const noVersion = (scene: string, n: number) => refusal(404, 'version_not_found', `Scene ${scene} has no version ${n}`)
const nothingChanged: Changes = { came: [], gone: [], other: [] }
const sessionBody = z.strictObject({ session: z.string() })
const missing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT'

/** The kinds of every thing in a scene, those that stand in another included. */
const kindsOf = (parts: Things | undefined): string[] => Object.values(parts ?? {}).flatMap(thing => [thing.is, ...kindsOf(thing.parts)])
/** A scene with nothing in it but its words, to tell what a first send brought. */
const emptied = ({ format, id, label, about, place, opens }: Scene): Scene =>
  ({ format, id, label, ...(about !== undefined && { about }), ...(place !== undefined && { place }), ...(opens !== undefined && { opens }), conditions: {}, parts: {} })

export const createSceneStore = (config: {
  readonly dataDir: string
  readonly compileScene: (stored: StoredScene) => Promise<CompiledScene>
  /** What World reads a scene's form with: which of its things a plugin here plays. */
  readonly form: FormGiven
  /** The scenes World ships (src/scenes), read by their ids, never sent. */
  readonly preparedScenes: ReadonlyArray<StoredScene>
}): SceneStore => {
  const root = join(config.dataDir, 'scenes')
  const sessionsRoot = worldWorkspacePaths(config.dataDir, RESERVED_WORKSPACE.id).scenes
  const paths = (scene: string) => {
    const folder = join(root, scene), versions = join(folder, 'versions')
    return { folder, token: join(folder, 'edit-token'), record: join(folder, 'scene.json'), versions, version: (n: number) => join(versions, `${n}.json`) }
  }
  const sends = createKeyedOperations<string>()

  /** The token of a scene of the store; null when there is no such scene. */
  const tokenOf = async (scene: string): Promise<string | null> => {
    if (!sceneUuid.safeParse(scene).success) return null
    try { return (await Bun.file(paths(scene).token).text()).trim() }
    catch (error) { if (missing(error)) return null; throw error }
  }
  const shipped = (scene: string): StoredScene | undefined => config.preparedScenes.find(record => record.arranged.id === scene)
  /** A scene of the store, or the refusal that there is none. */
  const known = async (scene: string): Promise<void> => { if (await tokenOf(scene) === null) throw notFound(scene) }
  /** A record as it is now, and kept as its version. */
  const store = async (scene: string, record: StoredScene): Promise<void> => {
    await writeStoredScene(paths(scene).version(record.told.version), record)
    await writeStoredScene(paths(scene).record, record)
  }

  /** A kept file as its record. One this release cannot read (not JSON, or not of the form) is refused saying what is
   *  wrong with it; it is never converted, and stays as it is until its author sends the scene again. */
  const kept = async (what: string, path: string, mend = ''): Promise<StoredScene | null> => {
    try { return await readStoredScene(path) }
    catch (error) {
      const faults = error instanceof SyntaxError ? [{ code: 'not_json', text: `the file is not JSON: ${error.message}` }] : sceneFaultsOf(error)
      if (faults === null) throw error
      throw refusal(409, 'scene_unreadable', `${what} is kept in a form this release of World cannot read; the file is left as it is${mend}`, { faults })
    }
  }
  const unreadable = (error: unknown): boolean => isSceneStoreRefusal(error) && error.code === 'scene_unreadable'
  /** A scene's record as it is now. Its author can replace an unreadable one: a send at the newest version listed. */
  const recordOf = (scene: string): Promise<StoredScene | null> =>
    kept(`Scene ${scene}`, paths(scene).record, '. Whoever holds its edit token can replace it: send the scene whole, with told.version the newest version listed')

  const read = async (scene: string): Promise<StoredScene | null> => {
    const own = shipped(scene)
    if (own !== undefined) return own
    await known(scene)
    return await recordOf(scene)
  }

  const withoutAuthor = (texts: ReturnType<typeof textsOf>): ReturnType<typeof textsOf> => {
    if (texts.notes?.author === undefined) return texts
    const { author: _, ...notes } = texts.notes
    return { ...texts, notes }
  }

  const create = async (from?: string): Promise<{ readonly scene: string; readonly editToken: string }> => {
    const source = from === undefined ? undefined : await read(from)
    if (source === null) throw refusal(404, 'not_sent', `Nothing has been sent to scene ${from} yet`)
    const scene = randomUUID(), editToken = randomUUID(), at = paths(scene)
    await mkdir(at.folder, { recursive: true })
    await writeFile(at.token, `${editToken}\n`, { flag: 'wx' })
    // A copy is its maker's: it keeps the notes but not their author, so it lists under nobody until its author sends it.
    if (source !== undefined) await store(scene, written({ ...source.arranged, id: scene, from: { scene: from!, version: source.told.version } }, withoutAuthor(textsOf(source))))
    return { scene, editToken }
  }

  const versions = async (scene: string): Promise<ReadonlyArray<SceneVersion>> => {
    const own = shipped(scene)
    if (own !== undefined) return [{ version: own.told.version }]
    await known(scene)
    let names: string[]
    try { names = await readdir(paths(scene).versions) }
    catch (error) { if (missing(error)) return []; throw error }
    const numbers = names.flatMap(name => { const n = /^(0|[1-9]\d*)\.json$/.exec(name)?.[1]; return n === undefined ? [] : [Number(n)] }).sort((a, b) => a - b)
    return await Promise.all(numbers.map(async version => ({ version, at: (await stat(paths(scene).version(version))).mtime.toISOString() })))
  }

  const version = async (scene: string, n: number): Promise<StoredScene> => {
    const own = shipped(scene)
    if (own !== undefined) { if (own.told.version === n) return own; throw noVersion(scene, n) }
    await known(scene)
    const record = await kept(`Version ${n} of scene ${scene}`, paths(scene).version(n))
    if (record === null) throw noVersion(scene, n)
    return record
  }

  const session = async (scene: string, id: string): Promise<StoredScene> => {
    const parsed = sceneIdSchema.safeParse(id)
    const record = parsed.success ? await kept(`Session ${id}`, scenePaths(sessionsRoot, parsed.data).scene) : null
    if (record === null || record.arranged.from?.scene !== scene) throw refusal(404, 'session_not_found', `Scene ${scene} has no session ${id}`)
    return record
  }

  /** What a compile refused, every fault with its code, uncut; any other failure is not the record's and is thrown on. */
  const compileFaults = async (record: StoredScene): Promise<ReadonlyArray<SceneFault>> => {
    try { await config.compileScene(record); return [] }
    catch (error) { const faults = sceneFaultsOf(error); if (faults === null) throw error; return faults }
  }

  /** A scene with things, none of which a plugin here plays, is the other site's. */
  const otherSite = (arranged: Scene): boolean => {
    const kinds = kindsOf(arranged.parts)
    return kinds.length > 0 && kinds.every(is => player(config.form.library, behind(arranged, { is }).is, config.form.formPlugins) === undefined)
  }

  /** The record a send gives, checked against what is stored now: the record sent, or the session's made the scene's. */
  const given = async (scene: string, body: unknown, stored: StoredScene | null, replaces?: number): Promise<StoredScene> => {
    const version = replaces ?? stored?.told.version ?? 0
    if (isObj(body) && 'session' in body) {
      const asked = sessionBody.safeParse(body)
      if (!asked.success) throw refusal(400, 'invalid_request', 'A session is sent to its scene as {"session": "<its id>"} and nothing else')
      const kept = await session(scene, asked.data.session), made = kept.arranged.from?.version ?? 0
      if (version > made) {
        throw refusal(409, 'version', `Scene ${scene} is at version ${version}, past version ${made}, which session ${asked.data.session} was made from: start a session of the newest version and make the change there again`, { version })
      }
      const { from: _, ...arranged } = kept.arranged, from = stored?.arranged.from
      return { arranged: { ...arranged, id: scene, ...(from !== undefined && { from }) }, told: { ...textsOf(kept), version } }
    }
    const read = storedSceneSchema.safeParse(body)
    if (!read.success) throw refusal(422, 'faults', 'The record has faults; nothing was stored', { faults: sceneFaultsOf(read.error) })
    const record = read.data
    if (record.told.version !== version) {
      throw refusal(409, 'version', `Scene ${scene} is at version ${version}, not ${record.told.version}: read it again, make your change again and send it again`, { version })
    }
    const own: SceneFault[] = [
      ...record.arranged.id === scene ? [] : [{ code: 'id', text: `arranged.id: this scene's id is ${scene}` }],
      // Which scene an unreadable record was made from World can no longer say: its author's word is taken.
      ...replaces !== undefined || Bun.deepEquals(record.arranged.from, stored?.arranged.from) ? [] : [{ code: 'from', text: `arranged.from: World says which scene this one was made from; send it as read${stored?.arranged.from === undefined ? ', without from' : ''}` }],
    ]
    if (own.length > 0) throw refusal(422, 'faults', 'The record has faults; nothing was stored', { faults: own })
    return record
  }

  const send = (scene: string, token: string | null, body: unknown): Promise<{ readonly version: number; readonly changes: Changes }> => sends.run(scene, async () => {
    const held = await tokenOf(scene)
    if (held === null && shipped(scene) === undefined) throw notFound(scene)
    if (held === null || token !== held) {
      throw refusal(403, 'edit_token', `Scene ${scene} is changed only with its edit token, in the Edit-Token header. To change a copy of your own, make one: POST /api/scenes {"from": "${scene}"}`)
    }
    // A record this release cannot read is replaced by its author's send, at the newest version kept: the next is one higher.
    let stored: StoredScene | null = null, replaces: number | undefined
    try { stored = await recordOf(scene) }
    catch (error) { if (!unreadable(error)) throw error; replaces = (await versions(scene)).at(-1)?.version ?? 0 }
    const record = await given(scene, body, stored, replaces)
    if (stored !== null && sceneDigest(record) === sceneDigest(stored)) return { version: stored.told.version, changes: nothingChanged }
    if (otherSite(record.arranged)) {
      throw refusal(422, 'other_site', `This site plays none of the things in this scene; ${COMPONENT_SITE} does: ask that site for a new scene and send the file there`, { site: COMPONENT_SITE })
    }
    const faults = await compileFaults(record)
    if (faults.length > 0) throw refusal(422, 'faults', 'The scene does not compile; nothing was stored', { faults })
    const next = rewritten(stored ?? record, { arranged: record.arranged, texts: textsOf(record) })
    await store(scene, next)
    return { version: next.told.version, changes: changed(stored ?? { arranged: emptied(record.arranged), told: { version: 0 } }, next) }
  })

  /** The author a record this release cannot read still names: only to name the scene in that author's list. */
  const authorOfUnreadable = async (scene: string): Promise<unknown> => {
    try { const raw: unknown = await Bun.file(paths(scene).record).json(); return isObj(raw) && isObj(raw.told) && isObj(raw.told.notes) ? raw.told.notes.author : undefined }
    catch (error) { if (error instanceof SyntaxError) return undefined; throw error } // no JSON: it names nobody, and is in the log only
  }
  const loggedUnreadable = new Set<string>()

  const byAuthor = async (author: string): Promise<{ readonly scenes: ReadonlyArray<AuthorsScene>; readonly unreadable: ReadonlyArray<string> }> => {
    let names: string[]
    try { names = await readdir(root) }
    catch (error) { if (missing(error)) return { scenes: [], unreadable: [] }; throw error }
    const unreadableOnes: string[] = []
    const found = await Promise.all(names.filter(name => sceneUuid.safeParse(name).success).map(async scene => {
      let record: StoredScene | null
      try { record = await recordOf(scene) }
      catch (error) {
        // One unreadable record is skipped, never the whole list: the log is told once, its author each time.
        if (!unreadable(error)) throw error
        if (!loggedUnreadable.has(scene)) console.error(`${(error as Error).message}: ${JSON.stringify((error as SceneStoreRefusal).details)}`)
        loggedUnreadable.add(scene)
        if (await authorOfUnreadable(scene) === author) unreadableOnes.push(scene)
        return []
      }
      if (record?.told.notes?.author !== author) return []
      return [{ sent: (await stat(paths(scene).record)).mtimeMs, scene, label: record.arranged.label, version: record.told.version }]
    }))
    return { scenes: found.flat().sort((a, b) => b.sent - a.sent || a.scene.localeCompare(b.scene)).map(({ sent: _, ...scene }) => scene), unreadable: unreadableOnes.sort() }
  }

  return { create, read, versions, version, send, session, byAuthor }
}
