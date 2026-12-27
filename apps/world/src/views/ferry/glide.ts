// A mark glides from where it was drawn to where it is told, within a second. What is drawn between two tellings is no variable.
import type { LonLat } from '../visuals.ts'

/** Farther than this in one telling, in degrees, a mark is set down and does not glide: the time ran fast, or it began anew. */
const FAR = 0.02
export const glide = (put: (at: LonLat) => void, ms = 1000): { to(at: LonLat): void; end(): void } => {
  let now: LonLat | undefined, frame = 0
  return {
    to: at => {
      cancelAnimationFrame(frame)
      const from = now, begins = performance.now()
      if (from === undefined || (from.lon === at.lon && from.lat === at.lat) || Math.hypot(at.lon - from.lon, at.lat - from.lat) > FAR || document.hidden) return now = at, put(at)
      const step = (time: number): void => {
        const share = Math.min(1, Math.max(0, (time - begins) / ms))
        now = { lon: from.lon + (at.lon - from.lon) * share, lat: from.lat + (at.lat - from.lat) * share }
        put(now)
        if (share < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    },
    end: () => cancelAnimationFrame(frame),
  }
}
