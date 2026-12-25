/**
 * The status line's notice that the scene began again because what it had saved no longer fitted this release: the id and
 * reason of that reset, as the realtime ready message carries them. It stands until dismissed; the browser remembers which
 * reset was dismissed, so the same one is not said again and a later one is.
 */
export interface BegunAgain {
  readonly id: string
  readonly reason: string
}

const dismissedKey = (sceneId: string): string => `leitbild.begun-again-dismissed:${sceneId}`

export const begunAgainToShow = (sceneId: string, begunAgain: BegunAgain | undefined): BegunAgain | null => {
  if (begunAgain === undefined) return null
  try { return localStorage.getItem(dismissedKey(sceneId)) === begunAgain.id ? null : begunAgain } catch { return begunAgain }
}

export const rememberDismissed = (sceneId: string, begunAgain: BegunAgain): void => {
  try { localStorage.setItem(dismissedKey(sceneId), begunAgain.id) } catch { /* A browser that denies storage says it again at the next connection. */ }
}
