import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { SESSION_ID_PATTERN } from '../../core/external-screens.ts'
import { liveSurfaceItems, lookUpLiveSurface, type LiveSurfaceItem, type LiveSurfaceView } from '../../scenes/live-surfaces.ts'
import { themeFromAddress, type ThemeMode } from '../theme.ts'

// An external screen is the session page another site frames on one of its screens:
// /workspaces/<reserved>/world/scenes/<R>?scene=<S>&view=&theme=, R a session of the reserved Workspace that the site
// worked out (Leitbild wiki, world/scenes-and-sessions.md, "Screens on another site"). The page starts or joins R as a
// session of scene S (POST /api/scenes/<S>/sessions {"session": R}) and shows the view, a neutral id of the views of S
// (scenes/live-surfaces.ts). Everything an external screen does differently starts from `readExternalScreen`.

export type ExternalScreen =
  | {
      readonly kind: 'screen'
      /** The scene the session is of. */
      readonly scene: string
      readonly item: LiveSurfaceItem
      readonly view: LiveSurfaceView
      /** The theme the address asks for; null follows the reader's own. */
      readonly theme: ThemeMode | null
    }
  | { readonly kind: 'refused'; readonly reason: string }

const scenePage = new RegExp(`^/workspaces/${RESERVED_WORKSPACE.id}/world/scenes/([^/]+)$`)

/**
 * Null for every page that is not an external screen: a scene of another Workspace, one that is not a session, and a
 * session page that names no scene (Leitbild's own page of a session).
 */
export const readExternalScreen = (location: { readonly pathname: string; readonly search: string }, items: ReadonlyArray<LiveSurfaceItem> = liveSurfaceItems): ExternalScreen | null => {
  const session = location.pathname.match(scenePage)?.[1]
  if (session === undefined || !SESSION_ID_PATTERN.test(decodeURIComponent(session))) return null
  const query = new URLSearchParams(location.search)
  const scene = query.get('scene')
  if (scene === null) return null
  const found = lookUpLiveSurface(items, scene, query.get('view'))
  return found.kind === 'refused' ? found : { kind: 'screen', scene, item: found.item, view: found.view, theme: themeFromAddress(location.search) }
}
