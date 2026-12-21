/** The few Host and World routes the display acceptance and performance scripts call on a loopback stack, as a
 * person's page calls them: Workspace Capabilities, scene presence, the display routes. */
import { RESERVED_WORKSPACE } from '../../packages/contracts/src/index.ts'
import type { StoredScene } from '../../apps/world/src/core/scenes/stored.ts'
import { decodeSample } from '../../apps/world/src/features/displays/compose/wire.ts'

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const actor = { kind: 'human', id: 'display-eval', displayName: 'Display evaluation' }

/** Every session lives in the one Workspace. */
export const SESSIONS_WORKSPACE = RESERVED_WORKSPACE.id

const sceneRequest = async (origin: string, path: string, method: string, body: unknown, headers: Record<string, string> = {}): Promise<any> => {
  const response = await fetch(origin + path, {
    method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers }, signal: AbortSignal.timeout(600_000),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text.slice(0, 600)}`)
  return JSON.parse(text)
}

/** A session of scene `scene`, paused at its beginning, as a scene link's page asks World for one. */
export const startSession = async (origin: string, scene: string): Promise<string> =>
  (await sceneRequest(origin, `/api/scenes/${encodeURIComponent(scene)}/sessions`, 'POST', { paused: true })).session

/** A new scene holding this record, sent whole with its edit token, and a paused session of it. */
export const sessionOfRecord = async (origin: string, record: StoredScene): Promise<{ readonly scene: string; readonly session: string }> => {
  const { scene, editToken } = await sceneRequest(origin, '/api/scenes', 'POST', {})
  const { from: _from, ...arranged } = record.arranged
  await sceneRequest(origin, `/api/scenes/${scene}`, 'PUT', { ...record, arranged: { ...arranged, id: scene }, told: { ...record.told, version: 0 } }, { 'Edit-Token': editToken })
  return { scene, session: await startSession(origin, scene) }
}

/** The scene page of a session. */
export const scenePage = (origin: string, scene: string, session: string, words: Record<string, string> = {}): string =>
  `${origin}/?${new URLSearchParams({ scene, session, ...words })}`

export const createStackApi = (origin: string, workspaceId: string = SESSIONS_WORKSPACE) => {
  const request = async (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<any> => {
    const response = await fetch(origin + path, {
      method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
      signal: AbortSignal.timeout(600_000),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text.slice(0, 600)}`)
    return text ? JSON.parse(text) : undefined
  }
  const ws = `/api/workspaces/${workspaceId}`
  const scenePath = (sceneId: string, suffix = ''): string => `${ws}/world/scenes/${encodeURIComponent(sceneId)}${suffix}`
  const ref = (id: string) => ({ workspaceId, moduleId: 'world', type: 'world.scene', id })
  const invoke = (operationId: string, input: unknown, target: Record<string, unknown>): Promise<any> =>
    request(`${ws}/capabilities/${operationId}/invoke`, { ...target, input, actor })
  const onScene = (sceneId: string, operationId: string, input: unknown): Promise<any> => invoke(operationId, input, { resource: ref(sceneId) })
  const presence = (sceneId: string): Promise<any> => request(scenePath(sceneId, '/presence'))
  const simulationMs = async (sceneId: string): Promise<number> => Date.parse((await presence(sceneId)).execution.currentSimulationTime)
  const createdScene = (result: any): string => {
    const resource = result.createdResources?.find((entry: { type: string }) => entry.type === 'world.scene') ?? result.result?.resource ?? result.result
    if (typeof resource?.id !== 'string') throw new Error(`no scene in the result: ${JSON.stringify(result).slice(0, 400)}`)
    return resource.id
  }
  return {
    request, invoke, onScene, presence, simulationMs, scenePath,
    pause: (sceneId: string) => onScene(sceneId, 'world.scene.execution.set', { playback: 'paused' }),
    playRealtime: (sceneId: string) => onScene(sceneId, 'world.scene.execution.set', { playback: 'playing', pace: 'realtime' }),
    rename: async (sceneId: string, name: string) => onScene(sceneId, 'world.scene.rename', { name, expectedTitle: (await presence(sceneId)).title }),
    /** An independent paused copy at the scene's instant. */
    copy: async (sceneId: string, name: string): Promise<string> => createdScene(await onScene(sceneId, 'world.scene.copy', { name })),
    /** A paused session of a featured demo, as its scene link starts one. */
    launchFeatured: (scene: string): Promise<string> => startSession(origin, scene),
    /** Advances `minutes` of scene time at maximum pace and waits until it stands paused there. */
    advance: async (sceneId: string, minutes: number, onProgress?: (at: string) => void): Promise<string> => {
      const target = await simulationMs(sceneId) + minutes * 60_000
      await onScene(sceneId, 'world.scene.execution.advance', { minutes, onComplete: 'pause' })
      for (;;) {
        await sleep(3_000)
        const state = await presence(sceneId)
        const at = Date.parse(state.execution.currentSimulationTime)
        if (state.execution.playback === 'paused' && at >= target - 1_000) return state.execution.currentSimulationTime
        onProgress?.(state.execution.currentSimulationTime)
      }
    },
    /** The scene's Historian status (samples held against its budget). */
    historian: async (sceneId: string): Promise<any> => (await onScene(sceneId, 'world.scene.history-series.list', { limit: 1 })).result?.status ?? null,
    /** Loads the scene (World keeps a scene loaded only while someone uses it). */
    load: (sceneId: string): Promise<any> => request(scenePath(sceneId)),
    objects: async (sceneId: string): Promise<ReadonlyArray<any>> => (await request(scenePath(sceneId, '/objects'))).objects,
    /** World's default display of a subject as it composes it now (POST displays/default), compiled (POST displays/view). */
    defaultView: async (sceneId: string, subject: string): Promise<{ readonly state: string; readonly view: any }> => {
      const { result } = await request(scenePath(sceneId, '/displays/default'), { subject })
      const { view } = await request(scenePath(sceneId, '/displays/view'), { state: result.view.state })
      return { state: result.view.state, view }
    },
    view: async (sceneId: string, state: string): Promise<any> => (await request(scenePath(sceneId, '/displays/view'), { state })).view,
    /** The sample World composed, decoded from the wire as the vignette decodes it (compose/wire.ts; a sample before it decodes to itself). */
    sample: async (sceneId: string, state: string): Promise<any> => decodeSample((await request(scenePath(sceneId, '/displays/sample'), { state })).sample),
  }
}
export type StackApi = ReturnType<typeof createStackApi>
