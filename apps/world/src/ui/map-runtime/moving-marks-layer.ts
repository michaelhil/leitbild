import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import type { MarksMoved, MovingMark } from '../../core/plugins/moving-marks.ts'

/**
 * Marks that move and are no objects (core/plugins/moving-marks.ts), as small
 * plain dots of the map's own, beneath its labels and so beneath every unit,
 * call and route, which the deck overlay draws. They are told about once a
 * second and glide in between, a second behind, as units do. From far out
 * hundreds of dots are a texture, no information: none are drawn there.
 */
export const MOVING_MARKS_LAYER = 'leitbild-moving-marks'
/** Zoom from which they are drawn, and from which one can be chosen: closer in, the dots stand apart. */
export const MARKS_FROM_ZOOM = 12.5, MARK_CHOICE_ZOOM = 15
/** px: how far beside a dot a click still means it, by mouse and by finger. */
export const MARK_REACH_PX = 10, MARK_TOUCH_PX = 22
/** ms: between two words; between two pictures; a dot that comes or goes takes this long to. */
const GLIDE = 1_000, DRAW = 100, FADE = 800
/** m: a mark that comes further than this in a second did not drive there: it is shown there at once. */
const JUMP_M = 250
/** Greys that no alarm and no unit has: colour is for what the operator must act on (tests/plugin-colour-distance.test.ts). */
export const markColours = { light: '#374151', dark: '#e5e7eb' } as const

interface Shown { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly cameAt: number; readonly goneAt?: number }

const metresBetween = (a: readonly [number, number], b: readonly [number, number]): number =>
  Math.hypot((b[0] - a[0]) * 111_320 * Math.cos(a[1] * Math.PI / 180), (b[1] - a[1]) * 111_200)

/** Where each mark is drawn between the last two words of it. */
export const createMarkGlide = () => {
  let marks = new Map<string, Shown>(), heardAt = 0
  const at = (shown: Shown, now: number): readonly [number, number] => {
    const share = Math.max(0, Math.min(1, (now - heardAt) / GLIDE))
    return [shown.from[0] + (shown.to[0] - shown.from[0]) * share, shown.from[1] + (shown.to[1] - shown.from[1]) * share]
  }
  return {
    hear: (told: ReadonlyArray<MovingMark>, now: number): void => {
      const next = new Map<string, Shown>()
      for (const [id, lon, lat] of told) {
        const to = [lon, lat] as const, had = marks.get(id), from = had === undefined ? to : at(had, now)
        next.set(id, { from: metresBetween(from, to) > JUMP_M ? to : from, to, cameAt: had === undefined || had.goneAt !== undefined ? now : had.cameAt })
      }
      // One left out stands where it was and fades.
      for (const [id, had] of marks) if (!next.has(id) && now - (had.goneAt ?? now) < FADE) next.set(id, had.goneAt === undefined ? { from: at(had, now), to: at(had, now), cameAt: had.cameAt, goneAt: now } : had)
      marks = next
      heardAt = now
    },
    /** Every mark, where it is and how much of it is to be seen, 0 to 1. */
    at: (now: number): ReadonlyArray<readonly [id: string, at: readonly [number, number], share: number]> => [...marks].map(([id, shown]) =>
      [id, at(shown, now), Math.max(0, Math.min(1, shown.goneAt === undefined ? (now - shown.cameAt) / FADE : 1 - (now - shown.goneAt) / FADE))] as const).filter(([id, , share]) => share > 0 || marks.get(id)!.goneAt === undefined),
    /** Whether anything still glides. */
    moving: (now: number): boolean => marks.size > 0 && now - heardAt <= GLIDE + DRAW,
    clear: (): void => { marks = new Map() },
  }
}

export interface MovingMarksView {
  readonly map: MapLibreMap
  readonly theme: 'light' | 'dark'
  readonly visible: boolean
  /** An order is being given: the marks step back. */
  readonly faint: boolean
  /** The one that is ridden along with: it stands out. */
  readonly chosen: string | null
}

export const createMovingMarksLayer = (now: () => number = () => performance.now()) => {
  const glide = createMarkGlide()
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let view: MovingMarksView | null = null, timer: ReturnType<typeof setInterval> | null = null, styled = ''

  const drawn = (): boolean => view !== null && view.visible && view.map.getZoom() >= MARKS_FROM_ZOOM && !document.hidden
  const draw = (time: number): void => {
    const source = view?.map.getSource(MOVING_MARKS_LAYER) as GeoJSONSource | undefined
    source?.setData({ type: 'FeatureCollection', features: glide.at(time).map(([id, at, share]) => ({ type: 'Feature', properties: { id, share }, geometry: { type: 'Point', coordinates: [...at] } })) })
  }
  const stop = (): void => { if (timer !== null) clearInterval(timer); timer = null }
  /** Draws while something glides and somebody can see it; otherwise the map rests. */
  const run = (): void => {
    if (!drawn()) { stop(); return }
    // Told to move less, a dot steps to its place once a second.
    if (still) { draw(now() + GLIDE + FADE); return }
    draw(now())
    timer ??= setInterval(() => {
      const time = now()
      if (!drawn()) { stop(); return }
      draw(time)
      if (!glide.moving(time)) stop()
    }, DRAW)
  }
  const style = (): void => {
    if (view === null) return
    const { map, theme, visible, faint, chosen } = view
    if (map.getSource(MOVING_MARKS_LAYER) === undefined) {
      map.addSource(MOVING_MARKS_LAYER, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({
        id: MOVING_MARKS_LAYER, type: 'circle', source: MOVING_MARKS_LAYER, minzoom: MARKS_FROM_ZOOM,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2, 15, 3, 17, 4.5] },
      }, map.getStyle().layers.find(layer => layer.type === 'symbol')?.id)
      styled = ''
    }
    const wanted = `${theme} ${visible} ${faint} ${chosen}`
    if (wanted === styled) return
    styled = wanted
    const seen = (most: number): ExpressionSpecification => ['*', ['get', 'share'], most * (faint ? 0.35 : 1)]
    map.setLayoutProperty(MOVING_MARKS_LAYER, 'visibility', visible ? 'visible' : 'none')
    map.setPaintProperty(MOVING_MARKS_LAYER, 'circle-color', markColours[theme])
    map.setPaintProperty(MOVING_MARKS_LAYER, 'circle-stroke-color', theme === 'light' ? '#ffffff' : '#111827')
    map.setPaintProperty(MOVING_MARKS_LAYER, 'circle-stroke-width', chosen === null ? 0 : ['case', ['==', ['get', 'id'], chosen], 3, 0])
    map.setPaintProperty(MOVING_MARKS_LAYER, 'circle-radius', ['interpolate', ['linear'], ['zoom'],
      13, chosen === null ? 2 : ['case', ['==', ['get', 'id'], chosen], 6, 2], 15, chosen === null ? 3 : ['case', ['==', ['get', 'id'], chosen], 7, 3], 17, chosen === null ? 4.5 : ['case', ['==', ['get', 'id'], chosen], 8, 4.5]])
    map.setPaintProperty(MOVING_MARKS_LAYER, 'circle-opacity', ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13, seen(0.5), 15, seen(0.6), 16, seen(0.8)])
    map.setPaintProperty(MOVING_MARKS_LAYER, 'circle-stroke-opacity', ['get', 'share'])
  }
  const zoomed = (): void => { if (timer === null) run() }

  return {
    hear: (told: MarksMoved | null): void => {
      if (told === null) glide.clear()
      else glide.hear(told.marks, now())
      run()
    },
    /** With each change of the map, its style (which takes the layer with it), the switch or an order. */
    sync: (next: MovingMarksView): void => {
      if (view?.map !== next.map) { view?.map.off('zoomend', zoomed); next.map.on('zoomend', zoomed) }
      view = next
      style()
      run()
    },
    /** The mark at a point of the screen, the nearest within reach; none while marks cannot be chosen. */
    pick: (point: { readonly x: number; readonly y: number }, reach: number): string | null => {
      if (view === null || !drawn() || view.faint || view.map.getZoom() < MARK_CHOICE_ZOOM) return null
      let best: string | null = null, near = reach
      for (const [id, at] of glide.at(now())) {
        const spot = view.map.project([at[0], at[1]]), d = Math.hypot(spot.x - point.x, spot.y - point.y)
        if (d < near) { near = d; best = id }
      }
      return best
    },
    destroy: (): void => { stop(); view?.map.off('zoomend', zoomed); view = null; glide.clear() },
  }
}
