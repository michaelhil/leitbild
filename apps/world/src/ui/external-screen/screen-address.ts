import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { EXTERNAL_SCENE_ID_PATTERN } from '../../core/external-screens.ts'
import { liveSurfaceItems, lookUpLiveSurface, type LiveSurfaceItem, type LiveSurfaceView } from '../../scenes/live-surfaces.ts'
import { themeFromAddress, type ThemeMode } from '../theme.ts'

// An external screen is the scene page another site frames on one of its
// screens: /workspaces/<reserved>/world/scenes/scene-ext-<name>?item=&view=&theme=.
// Its item and view are the curated list's neutral ids
// (scenes/live-surfaces.ts), which name the scene its scene is made
// from and the surface the page shows. Everything an external screen does
// differently starts from `readExternalScreen`.

export type ExternalScreen =
  | {
      readonly kind: 'screen'
      readonly item: LiveSurfaceItem
      readonly view: LiveSurfaceView
      /** The theme the address asks for; null follows the reader's own. */
      readonly theme: ThemeMode | null
    }
  | { readonly kind: 'refused'; readonly reason: string }

const scenePage = new RegExp(`^/workspaces/${RESERVED_WORKSPACE.id}/world/scenes/([^/]+)$`)

/**
 * Null for every page that is not an external screen: a scene of another Workspace, one that is not `scene-ext-`, and
 * an external scene's page that names no item (Leitbild's own shell opening it with `surface=`, after a top-level open).
 */
export const readExternalScreen = (location: { readonly pathname: string; readonly search: string }, items: ReadonlyArray<LiveSurfaceItem> = liveSurfaceItems): ExternalScreen | null => {
  const scene = location.pathname.match(scenePage)?.[1]
  if (scene === undefined || !EXTERNAL_SCENE_ID_PATTERN.test(decodeURIComponent(scene))) return null
  const query = new URLSearchParams(location.search)
  if (!query.has('item')) return null
  const found = lookUpLiveSurface(items, query.get('item'), query.get('view'))
  return found.kind === 'refused' ? found : { kind: 'screen', item: found.item, view: found.view, theme: themeFromAddress(location.search) }
}
