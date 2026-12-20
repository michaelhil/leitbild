/** The few Host and World routes the display acceptance and performance scripts call on a loopback stack, as a
 * person's page calls them: Workspace Capabilities, scene presence, the display routes. */
import { decodeSample } from '../../apps/world/src/features/displays/compose/wire.ts'

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const actor = { kind: 'human', id: 'display-eval', displayName: 'Display evaluation' }

export const createStackApi = (origin: string, workspaceId: string) => {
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
    /** Starts a featured demo through its Definition's published Capability, as the Host's Start demo does; paused. */
    launchFeatured: async (definitionId: string): Promise<string> => {
      const featured = await request('/api/featured-definitions')
      const demo = featured.definitions.find((entry: any) => entry.definition?.id === definitionId)
      if (!demo) throw new Error(`featured definition ${definitionId} missing`)
      const { definitions } = await request(`${ws}/definitions?moduleId=world`)
      const descriptor = definitions.find((entry: any) => entry.ref.moduleId === 'world' && entry.ref.id === definitionId)
      const sceneId = createdScene(await invoke(descriptor.primaryCapabilityId, {}, { definition: { ...descriptor.ref, revisionId: demo.revisionId } }))
      await onScene(sceneId, 'world.scene.execution.set', { playback: 'paused' })
      return sceneId
    },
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
