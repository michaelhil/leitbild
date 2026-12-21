// "Recent scenes in this browser": the scenes this browser opened, each with its last session, newest first. A
// browser-local list in localStorage: never a cookie, never read by a server. Storage that is missing or throws
// (private mode, blocked site data) means an empty list and dropped writes; the page works the same without it.

export const RECENT_SCENES_KEY = 'leitbild:recent-scenes'
export const RECENT_LIMIT = 8

export interface RecentScene {
  readonly scene: string
  readonly session: string
  readonly label: string | null
}

export type RecentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface RecentScenes {
  recent(): ReadonlyArray<RecentScene>
  /** The page showed this session of the scene: it goes first, replacing the scene's older entry. */
  opened(entry: RecentScene): void
}

const attempt = <T>(action: () => T, otherwise: T): T => {
  try { return action() } catch { return otherwise }
}

const isEntry = (value: unknown): value is RecentScene => {
  const entry = value as Partial<RecentScene> | null
  return typeof entry?.scene === 'string' && typeof entry.session === 'string' && (entry.label === null || typeof entry.label === 'string')
}

export const createRecentScenes = (storage: RecentStorage | null): RecentScenes => {
  const recent = (): ReadonlyArray<RecentScene> => {
    const raw = storage === null ? null : attempt(() => storage.getItem(RECENT_SCENES_KEY), null)
    if (raw === null) return []
    const parsed = attempt<unknown>(() => JSON.parse(raw), null)
    return Array.isArray(parsed) ? parsed.filter(isEntry).slice(0, RECENT_LIMIT) : []
  }
  return {
    recent,
    opened: entry => {
      if (storage === null) return
      const kept = [{ scene: entry.scene, session: entry.session, label: entry.label }, ...recent().filter(item => item.scene !== entry.scene)].slice(0, RECENT_LIMIT)
      attempt(() => storage.setItem(RECENT_SCENES_KEY, JSON.stringify(kept)), undefined)
    },
  }
}

/** The page's list. Reading `localStorage` itself can throw, so it is guarded too. */
export const browserRecentScenes = (): RecentScenes =>
  createRecentScenes(attempt<RecentStorage | null>(() => globalThis.localStorage ?? null, null))

/** A recent entry's link: its session, which gives a fresh one when it has lapsed. */
export const recentHref = (entry: RecentScene): string => `/?${new URLSearchParams({ scene: entry.scene, session: entry.session })}`
