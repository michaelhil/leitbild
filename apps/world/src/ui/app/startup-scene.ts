import type { CompiledScene } from '../../core/model/index.ts'
import type { SceneResponse } from '../types.ts'

/**
 * Where a joining screen takes the Compiled scene it works from: the one
 * it already installed, the one the scene read carries, or, in open mode only,
 * the scene fetch. A screen holding roles always takes the scene read's,
 * which the scene has built for its view; the scene fetch would hand a side
 * view the whole compiled truth.
 */
export type StartupSceneSource =
  | { readonly kind: 'installed'; readonly scene: CompiledScene }
  | { readonly kind: 'scene-read'; readonly scene: CompiledScene }
  | { readonly kind: 'scene-fetch'; readonly preparedId: string }

export const startupSceneSource = (
  response: SceneResponse,
  installed: CompiledScene | null,
  holdsRoles: boolean,
): StartupSceneSource => {
  const preparedId = response.snapshot.scene?.preparedId
  if (!preparedId) throw new Error('scene snapshot is missing scene state')
  if (installed?.id === preparedId) return { kind: 'installed', scene: installed }
  if (response.scene?.id === preparedId) return { kind: 'scene-read', scene: response.scene }
  if (holdsRoles) throw new Error(`The scene read of a role scene must carry its Compiled scene ${preparedId}`)
  return { kind: 'scene-fetch', preparedId }
}
