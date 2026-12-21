import { workspaceSurfaceStringSchema } from '@leitbild/contracts'
import { z } from 'zod'
import generated from './live-surfaces.generated.json'

// The views another site's screen may show of a shipped scene: every scene of the demo catalogue (featured.json, then
// listed.json) that World starts on its own, by its scene id, in catalogue order (made by live-surfaces-catalogue.ts on
// the server; the screen's page imports only this file and the generated list). Each view is one of World's surfaces
// (ui/surface-route.ts): the dashboard, each plant unit's display and procedures, each grid's display, and the map. A
// screen names the view by its neutral id (`view=` of a session page, ui/external-screen/screen-address.ts), and the page
// maps it back to a surface here. A scene that is not listed has the dashboard only.

const oneLine = (most: number) => z.string().min(1).max(most).regex(/^[^\u0000-\u001f\u007f-\u009f]+$/, 'One line of text')
const viewIdSchema = z.string().regex(/^[A-Za-z0-9._:-]{1,64}$/)

const liveSurfaceViewSchema = z.object({
  id: viewIdSchema,
  label: oneLine(80),
  surface: workspaceSurfaceStringSchema,
}).strict()

const liveSurfaceItemSchema = z.object({
  /** The shipped scene's id. */
  scene: z.string().min(1).max(128),
  label: oneLine(80),
  /** The role set a screen of a scene that declares roles plays; absent for a scene without roles. */
  roles: z.array(z.string().min(1).max(128)).min(1).max(16).optional(),
  views: z.array(liveSurfaceViewSchema).min(1).max(32),
}).strict()

export const liveSurfaceListSchema = z.array(liveSurfaceItemSchema).min(1).max(64).superRefine((items, context) => {
  const ids = new Set<string>()
  for (const [index, item] of items.entries()) {
    if (ids.has(item.scene)) context.addIssue({ code: 'custom', path: [index, 'scene'], message: `Duplicate scene: ${item.scene}` })
    ids.add(item.scene)
    const views = new Set<string>()
    for (const [viewIndex, view] of item.views.entries()) {
      if (views.has(view.id)) context.addIssue({ code: 'custom', path: [index, 'views', viewIndex, 'id'], message: `Duplicate view: ${view.id}` })
      views.add(view.id)
    }
  }
})

export type LiveSurfaceItem = z.infer<typeof liveSurfaceItemSchema>
export type LiveSurfaceView = z.infer<typeof liveSurfaceViewSchema>

/** The list (live-surfaces.generated.json, written by scripts/live-surfaces.ts from the catalogue), validated when first imported. */
export const liveSurfaceItems: ReadonlyArray<LiveSurfaceItem> = liveSurfaceListSchema.parse(generated)

/** The view every scene has, the one of a scene the list does not name. */
export const DASHBOARD_VIEW: LiveSurfaceView = Object.freeze({ id: 'dashboard', label: 'Dashboard', surface: 'display:dashboard' })

/** What a screen of scene `scene` shows: the list's entry for it, or, for a scene it does not name, the dashboard alone. */
export const liveSurfaceItem = (items: ReadonlyArray<LiveSurfaceItem>, scene: string): LiveSurfaceItem =>
  items.find(item => item.scene === scene) ?? { scene, label: 'This scene', views: [DASHBOARD_VIEW] }

/** The view a screen's address names, or the sentence the screen shows instead. */
export type LiveSurfaceLookup =
  | { readonly kind: 'view'; readonly item: LiveSurfaceItem; readonly view: LiveSurfaceView }
  | { readonly kind: 'refused'; readonly reason: string }

export const lookUpLiveSurface = (items: ReadonlyArray<LiveSurfaceItem>, scene: string, viewId: string | null): LiveSurfaceLookup => {
  const item = liveSurfaceItem(items, scene)
  const view = viewId === null ? item.views[0]! : item.views.find(candidate => candidate.id === viewId)
  if (view === undefined) return { kind: 'refused', reason: `${item.label} has no view of this name.` }
  return { kind: 'view', item, view }
}
