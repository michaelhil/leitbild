import type { CompiledScene } from '../../core/model/index.ts'
import type { SceneResponse } from '../types.ts'

/**
 * Where a joining screen takes the Compiled scene it works from: the one it already installed, or the one the scene read
 * carries, which the scene has built for its view (a side view's leaves out what that view does not see).
 */
export type StartupSceneSource =
  | { readonly kind: 'installed'; readonly scene: CompiledScene }
  | { readonly kind: 'scene-read'; readonly scene: CompiledScene }

export const startupSceneSource = (
  response: SceneResponse,
  installed: CompiledScene | null,
): StartupSceneSource => {
  const preparedId = response.snapshot.scene?.preparedId
  if (!preparedId) throw new Error('scene snapshot is missing scene state')
  if (installed?.id === preparedId) return { kind: 'installed', scene: installed }
  if (response.scene?.id === preparedId) return { kind: 'scene-read', scene: response.scene }
  throw new Error(`The scene read must carry its Compiled scene ${preparedId}`)
}
