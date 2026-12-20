import { sceneIdSchema, type SceneId } from './ids.ts'

export const newSceneId = (): SceneId => {
  if (!globalThis.crypto?.randomUUID) throw new Error('crypto.randomUUID is not available in this runtime')
  return sceneIdSchema.parse(`scene-${globalThis.crypto.randomUUID()}`)
}
