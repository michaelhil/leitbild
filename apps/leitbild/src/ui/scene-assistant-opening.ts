import { workspaceResourceReferenceSchema, type WorkspaceResourceReference } from '@leitbild/contracts'

export interface SceneAssistantResolution {
  readonly scene: WorkspaceResourceReference
  readonly room: WorkspaceResourceReference
}
const same = (a: WorkspaceResourceReference, b: WorkspaceResourceReference): boolean => a.workspaceId === b.workspaceId && a.moduleId === b.moduleId && a.type === b.type && a.id === b.id

/** One pending open per exact scene. An admitted Room remains real after navigation, but cannot select another scene's UI. */
export const createSceneAssistantOpening = (config: {
  current: () => WorkspaceResourceReference | null
  resolve: (scene: WorkspaceResourceReference, assertCurrent: () => void) => Promise<SceneAssistantResolution>
}) => {
  const pending = new Map<string, Promise<SceneAssistantResolution>>()
  return (): Promise<SceneAssistantResolution> => {
    const current = config.current()
    if (!current) return Promise.reject(new Error('No scene is currently shown'))
    const scene = workspaceResourceReferenceSchema.parse(current)
    if (scene.moduleId !== 'world' || scene.type !== 'world.scene') return Promise.reject(new Error('The Assistant belongs to an exact scene'))
    const key = JSON.stringify([scene.workspaceId, scene.moduleId, scene.type, scene.id])
    const existing = pending.get(key)
    if (existing) return existing
    const assertCurrent = (): void => {
      const shown = config.current()
      if (!shown || !same(shown, scene)) throw new Error('The scene changed while its Assistant was opening; open the Assistant for the scene now shown')
    }
    const opening = (async (): Promise<SceneAssistantResolution> => {
      assertCurrent()
      const result = await config.resolve(scene, assertCurrent)
      assertCurrent()
      const resolvedScene = workspaceResourceReferenceSchema.parse(result.scene), room = workspaceResourceReferenceSchema.parse(result.room)
      if (!same(resolvedScene, scene) || room.workspaceId !== scene.workspaceId || room.moduleId !== 'agents' || room.type !== 'agents.room') throw new Error('The Assistant response does not name this scene and its exact Agents Room')
      return { scene: resolvedScene, room }
    })().finally(() => { if (pending.get(key) === opening) pending.delete(key) })
    pending.set(key, opening)
    return opening
  }
}
