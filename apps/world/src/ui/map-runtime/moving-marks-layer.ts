import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import { metresApart, type MarksMoved, type MovingMark } from '../../core/plugins/moving-marks.ts'

/**
 * Marks that move and are no objects (core/plugins/moving-marks.ts), as small
 * plain dots of the map's own, beneath its labels and so beneath every unit,
 * call and route, which the deck overlay draws. They are told about once a
 * second and glide in between, a second behind, as units do. From far out
 * hundreds of dots are a texture, no information: none are drawn there. People
 * on foot are smaller dots, and drawn only close in.
 */
export const MOVING_MARKS_LAYER = 'leitbild-moving-marks'
/** Zoom from which they are drawn, and from which one can be chosen: closer in, the dots stand apart. */
export const MARKS_FROM_ZOOM = 12.5, MARK_CHOICE_ZOOM = 15
/** Zoom from which people are drawn and can be chosen: a map some 700 m wide. */
export const PEOPLE_FROM_ZOOM = 16.5
/** px: how far beside a dot a click still means it, by mouse and by finger. */
export const MARK_REACH_PX = 10, MARK_TOUCH_PX = 22
/** ms: between two words; between two pictures; a dot that comes or goes takes this long to. */
const GLIDE = 1_000, DRAW = 100, FADE = 800
/** m: a mark that comes further than this in a second did not drive there: it is shown there at once. */
const JUMP_M = 250
/** Greys that no alarm and no unit has: colour is for what the operator must act on (tests/plugin-colour-distance.test.ts). */
export const markColours = { light: '#374151', dark: '#e5e7eb' } as const

type Stops = ReadonlyArray<readonly [zoom: number, px: number]>
/** The two kinds of marks: from which zoom, how large the dots are and how large the chosen one is, px, and how much of them is to be seen. */
const KINDS = {
  marks: { layer: MOVING_MARKS_LAYER, from: MARKS_FROM_ZOOM, choice: MARK_CHOICE_ZOOM, dots: [[13, 2], [15, 3], [17, 4.5]], chosen: [6, 7, 8], share: [[12.5, 0], [13, 0.5], [15, 0.6], [16, 0.8]] },
  people: { layer: `${MOVING_MARKS_LAYER}-people`, from: PEOPLE_FROM_ZOOM, choice: PEOPLE_FROM_ZOOM, dots: [[16.5, 2.2], [17.5, 3], [19, 4]], chosen: [5, 5.5, 6], share: [[16.5, 0], [16.8, 0.8]] },
} as const satisfies Record<'marks' | 'people', { layer: string; from: number; choice: number; dots: Stops; chosen: readonly number[]; share: Stops }>
type Kind = keyof typeof KINDS
const kinds: ReadonlyArray<Kind> = ['marks', 'people']

interface Shown { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly cameAt: number; readonly goneAt?: number }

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
        next.set(id, { from: metresApart(from, to) > JUMP_M ? to : from, to, cameAt: had === undefined || had.goneAt !== undefined ? now : had.cameAt })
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
  const glides = { marks: createMarkGlide(), people: createMarkGlide() }
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let view: MovingMarksView | null = null, timer: ReturnType<typeof setInterval> | null = null, styled = ''

  const drawn = (): boolean => view !== null && view.visible && view.map.getZoom() >= MARKS_FROM_ZOOM && !document.hidden
  /** How many of each kind the map holds: one that is empty and stays empty is not told again. */
  const held = { marks: 0, people: 0 }
  const draw = (time: number): void => {
    for (const kind of kinds) {
      const source = view?.map.getSource(KINDS[kind].layer) as GeoJSONSource | undefined, now = view !== null && view.map.getZoom() >= KINDS[kind].from ? glides[kind].at(time) : []
      if (source === undefined || now.length === 0 && held[kind] === 0) continue
      held[kind] = now.length
      source.setData({ type: 'FeatureCollection', features: now.map(([id, at, share]) => ({ type: 'Feature', properties: { id, share }, geometry: { type: 'Point', coordinates: [...at] } })) })
    }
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
      if (!kinds.some(kind => glides[kind].moving(time))) stop()
    }, DRAW)
  }
  const style = (): void => {
    if (view === null) return
    const { map, theme, visible, faint, chosen } = view
    for (const kind of kinds) {
      const { layer, from } = KINDS[kind]
      if (map.getSource(layer) !== undefined) continue
      map.addSource(layer, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({ id: layer, type: 'circle', source: layer, minzoom: from }, map.getStyle().layers.find(other => other.type === 'symbol')?.id)
      styled = ''; held[kind] = 0
    }
    const wanted = `${theme} ${visible} ${faint} ${chosen}`
    if (wanted === styled) return
    styled = wanted
    const isChosen = (yes: number, no: number): ExpressionSpecification | number => chosen === null ? no : ['case', ['==', ['get', 'id'], chosen], yes, no]
    const byZoom = (stops: ReadonlyArray<readonly [number, ExpressionSpecification | number]>): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], ...stops.flat()] as unknown as ExpressionSpecification
    for (const kind of kinds) {
      const { layer, dots, chosen: large, share } = KINDS[kind]
      map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none')
      map.setPaintProperty(layer, 'circle-color', markColours[theme])
      map.setPaintProperty(layer, 'circle-stroke-color', theme === 'light' ? '#ffffff' : '#111827')
      map.setPaintProperty(layer, 'circle-stroke-width', isChosen(3, 0))
      map.setPaintProperty(layer, 'circle-radius', byZoom(dots.map(([zoom, px], k) => [zoom, isChosen(large[k]!, px)] as const)))
      map.setPaintProperty(layer, 'circle-opacity', byZoom(share.map(([zoom, most]) => [zoom, most === 0 ? 0 : ['*', ['get', 'share'], most * (faint ? 0.35 : 1)] as ExpressionSpecification] as const)))
      map.setPaintProperty(layer, 'circle-stroke-opacity', ['get', 'share'])
    }
  }
  const zoomed = (): void => { if (timer === null) run() }

  return {
    hear: (told: MarksMoved | null): void => {
      for (const kind of kinds) if (told === null) glides[kind].clear(); else glides[kind].hear(told[kind], now())
      run()
    },
    /** With each change of the map, its style (which takes the layer with it), the switch or an order. */
    sync: (next: MovingMarksView): void => {
      if (view?.map !== next.map) { view?.map.off('zoomend', zoomed); next.map.on('zoomend', zoomed) }
      view = next
      style()
      run()
    },
    /** The mark or person at a point of the screen, the nearest within reach; none while they cannot be chosen. */
    pick: (point: { readonly x: number; readonly y: number }, reach: number): string | null => {
      if (view === null || !drawn() || view.faint) return null
      let best: string | null = null, near = reach
      for (const kind of kinds) if (view.map.getZoom() >= KINDS[kind].choice) for (const [id, at] of glides[kind].at(now())) {
        const spot = view.map.project([at[0], at[1]]), d = Math.hypot(spot.x - point.x, spot.y - point.y)
        if (d < near) { near = d; best = id }
      }
      return best
    },
    destroy: (): void => { stop(); view?.map.off('zoomend', zoomed); view = null; for (const kind of kinds) glides[kind].clear() },
  }
}
