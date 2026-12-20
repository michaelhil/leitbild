// The maps drawn in a chat. A redraw of the chat takes a map's container off the page without a word, and Leaflet's
// listeners, tiles and references would stay alive with it, some hundred KB for each. So every map is held here with its
// container, and while there are any, those whose container has left the page are removed every two seconds.

const SWEEP_EVERY_MS = 2_000

interface Timers {
  readonly setInterval: (work: () => void, ms: number) => unknown
  readonly clearInterval: (timer: unknown) => void
}
const pageTimers: Timers = {
  setInterval: (work, ms) => globalThis.setInterval(work, ms),
  clearInterval: timer => globalThis.clearInterval(timer as ReturnType<typeof setInterval>),
}

export const createMapHolder = (timers: Timers = pageTimers) => {
  const held = new Map<{ readonly remove: () => unknown }, { readonly isConnected: boolean }>()
  let timer: unknown = null
  const sweep = (): void => {
    for (const [map, container] of held) {
      if (container.isConnected) continue
      held.delete(map)
      // Leaflet throws when a map is removed a second time.
      try { map.remove() } catch (error) { console.debug('a map was removed already', error) }
    }
    if (held.size > 0 || timer === null) return
    timers.clearInterval(timer)
    timer = null
  }
  return {
    hold: (map: { readonly remove: () => unknown }, container: { readonly isConnected: boolean }): void => {
      held.set(map, container)
      timer ??= timers.setInterval(sweep, SWEEP_EVERY_MS)
    },
  }
}

export const chatMaps = createMapHolder()
