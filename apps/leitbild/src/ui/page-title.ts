// Browser tab titles for the Workspace shell (plan v2 §13 H3): the brand is
// "Leitbild.ai" in marks and titles; prose keeps "Leitbild".

export const BRAND_TITLE = 'Leitbild.ai'

/** "<subject> · Leitbild.ai", or the brand alone while nothing is known yet. */
export const pageTitle = (subject?: string | null): string => {
  const text = subject?.trim()
  return text ? `${text} · ${BRAND_TITLE}` : BRAND_TITLE
}

export interface WorkspaceTitleParts {
  /** The Workspace's header label (never a raw id), or null while it loads. */
  readonly workspace: string | null
  /** The open scene's title (openSubjectTitle), if a scene or Planning is shown. */
  readonly scene?: string | null
  /** The open conversation's title, if one is shown without a scene. */
  readonly room?: string | null
}

/**
 * What the open scene or Planning is called in the tab: the scene; beside it, while
 * its plans show, the open plan (or "Plans" for the Library) and then the scene;
 * Planning without a scene by its plan, else "Planning".
 */
export const openSubjectTitle = (open: {
  readonly sceneSelected: boolean
  /** The selected scene's title; null without a scene or while the catalogue does not list it. */
  readonly scene: string | null
  /** Whether Planning shows. */
  readonly planning: boolean
  /** The open plan's title, when a listed plan is open. */
  readonly plan: string | null
}): string | null => {
  if (!open.planning) return open.scene
  if (!open.sceneSelected) return open.plan ?? 'Planning'
  const plans = open.plan ?? 'Plans'
  return open.scene === null ? plans : `${plans} · ${open.scene}`
}

/** The open scene, else the open conversation, else the Workspace names the tab. */
export const workspacePageTitle = (parts: WorkspaceTitleParts): string =>
  pageTitle(parts.scene || parts.room || parts.workspace)

/** "(3) PWR 4-loop · Leitbild.ai": unread direct messages lead the tab title, so a hidden tab shows them. */
export const withUnreadCount = (title: string, unread: number): string => unread > 0 ? `(${unread}) ${title}` : title
