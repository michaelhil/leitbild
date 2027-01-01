// The map of the page. What a component gets on it is said in its visual `map` (109), as drawing.ts writes it.
import { Marker, createBaseMap } from '@shared/map'
import { eyeInHand } from '@leitbild/view'
import type { Drawing, DrawingCode, DrawingOfAll, Ground, Shown } from '../drawing.ts'
import { PACE, STEERED, eyeOnMap, isSteered } from '../eye-on-map.ts'
import type { LonLat } from '../visuals.ts'
import { type ToLay, createAsides } from './asides.ts'
import { MANY, dotsAmong, isNameless, kindOf } from './crowd.ts'
import { drawingOf, drawingOfAll } from './found.ts'
import { DEEPEST } from './groups.ts'
import { createHeaps } from './heaps.ts'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

/** How near the map is to be seen, for an eye so many metres `up`: the picture is as wide as that eye would see. */
const zoomFrom = (up: number, lat: number, height: number): number => Math.log2((1.5 * height * 40_075_016 * Math.cos(lat * Math.PI / 180)) / (512 * up))

/** What a flat map can do: it has north up, and looks nowhere else. */
const EYE = eyeInHand(['ahead', 'aside', 'near', 'faster', 'show all'])
/** ms after the last of our own moves: then what lies on the map is laid out anew, and not with each picture. */
const RESTS = 120

/** From how high the map is seen over a component that an address says, in metres. */
export const NEAR = 4000

export type ScenarioMap = {
  /** Draws these components, and takes away those that are not among them. */
  show(all: readonly Shown[], pointed: ReadonlySet<string>): void
  /** Opens as the visual of a role says (111). */
  opensAt(opens: LonLat & { readonly up?: number }): void
  /** Marks the place that was pressed, or none. */
  spot(at: LonLat | undefined): void
  /** What lies in the middle of the map now. */
  middle(): LonLat
  /** Does it once the map is drawn for the first time. */
  whenDrawn(does: () => void): void
  end(): void
}
export const createScenarioMap = (given: { readonly element: HTMLElement; readonly style: string; readonly chosen: (name: string) => void; /** A place was pressed, where no mark is. */ readonly pressed?: (at: LonLat) => void; readonly wrong: (why: string) => void; /** Whether keys and a controller are for the map now. Left out: it is moved by the mouse alone, as on a screen. */ readonly hasKeys?: (event?: KeyboardEvent) => boolean }): ScenarioMap => {
  const { map, destroy } = createBaseMap({ element: given.element, styleUrl: given.style, workerUrl: maplibreWorkerUrl, center: [10.6, 59.4], zoom: 8, flat: true })
  const drawn = new Map<string, { readonly drawing: Drawing; readonly code: DrawingCode; readonly shown: Shown; readonly pointed: boolean }>(), waiting: (() => void)[] = []
  const together = new Map<DrawingOfAll, { readonly drawing: ReturnType<DrawingOfAll>; readonly told: readonly Shown[]; readonly pointed: ReadonlySet<string> }>()
  const asides = createAsides(map), heaps = createHeaps(map, () => { lay = undefined })
  let opened = false, isStyled = false, spot: Marker | undefined, first: (() => void) | undefined, rests: ReturnType<typeof setTimeout> | undefined
  const ground: Ground = { map, styled: does => { if (isStyled) does(); else waiting.push(does) } }
  map.once('style.load', () => { isStyled = true; for (const does of waiting) does() })
  map.on('error', ({ error }) => given.wrong(`The map is not whole: ${error.message}`))
  const rounded = ({ lng, lat }: { readonly lng: number; readonly lat: number }): LonLat => ({ lon: Math.round(lng * 1e6) / 1e6, lat: Math.round(lat * 1e6) / 1e6 })
  // The marks lie in the map, so a press on one comes here too.
  map.on('click', ({ originalEvent: { target }, lngLat }) => { if (!(target instanceof Element && target.closest('button') !== null)) given.pressed?.(rounded(lngLat)) })
  const opensAt: ScenarioMap['opensAt'] = ({ lon, lat, up }) => {
    opened = true
    // A narrow map, as beside a panel, shows as much ground across as one that is a little wider than high.
    lay = () => { const { clientHeight, clientWidth } = given.element; map.jumpTo({ center: [lon, lat], ...(up === undefined ? {} : { zoom: zoomFrom(up, lat, Math.min(clientHeight, clientWidth / 1.2)) }) }) }
    first ??= lay, lay()
  }
  /** What it was opened over last, as long as nobody moved it: when a panel takes room from the map, that is still seen. */
  let lay: (() => void) | undefined
  map.on('movestart', event => { if (isSteered(event) || ('originalEvent' in event && event.originalEvent !== undefined)) lay = undefined })
  map.on('resize', () => { if (given.element.clientWidth > 0 && given.element.clientHeight > 0) lay?.() })
  /** What is many and alike is dots (crowd.ts). Come nearer, and there are few enough in sight to be drawn whole again. */
  const crowd = (): void => {
    // What has no form as a dot, a lamp beside a line, is small as it is and does not count.
    const all: readonly ToLay[] = [...drawn.values()], may = all.filter(({ drawing }) => drawing.dot !== undefined), bounds = may.length > MANY ? map.getBounds() : undefined
    const inSight = (one: ToLay): boolean => bounds === undefined || (one.shown.at !== undefined && bounds.contains([one.shown.at.lon, one.shown.at.lat]))
    const dots = bounds === undefined ? new Set<string>() : dotsAmong(may.filter(inSight).map(({ shown }) => shown)), isDeep = map.getZoom() >= DEEPEST
    const isDot = ({ shown }: ToLay): boolean => dots.has(kindOf(shown)) && !(isDeep && !isNameless(shown.visual))
    for (const one of may) one.drawing.dot!(isDot(one))
    // Dots have no names on the map, and lie where they are; those that have one of their own and lie near each other are one disc with their number.
    for (const one of may) if (isDot(one) && isNameless(one.shown.visual)) one.drawing.aside?.(undefined)
    heaps.lay(may.filter(one => isDot(one) && !isNameless(one.shown.visual)))
    asides.lay(all.filter(one => !(one.drawing.dot !== undefined && isDot(one)) && inSight(one)))
  }
  map.on('moveend', event => { clearTimeout(rests); if (isSteered(event)) rests = setTimeout(crowd, RESTS); else crowd() })
  const stops = given.hasKeys === undefined ? undefined : eyeOnMap({
    map, hand: () => EYE, isHere: event => given.hasKeys!(event),
    presses: () => { lay = first, lay?.() },
    steers: ({ ahead, aside, near, faster }, seconds) => {
      const fast = seconds * (faster ? PACE.faster : 1), step = PACE.move * given.element.clientHeight * fast, { x, y } = map.project(map.getCenter())
      map.jumpTo({ center: map.unproject([x - aside * step, y - ahead * step]), zoom: map.getZoom() + near * PACE.near * fast }, STEERED)
    },
  })
  return {
    opensAt, whenDrawn: does => { map.once('load', does) }, middle: () => rounded(map.getCenter()),
    spot: at => {
      spot?.remove(), spot = undefined
      if (at === undefined) return
      const element = document.createElement('div')
      element.className = 'spot', spot = new Marker({ element }).setLngLat([at.lon, at.lat]).addTo(map)
    },
    show: (shows, pointed) => {
      const parts = new Map<DrawingOfAll, Shown[]>([...together.keys()].map(code => [code, []])), all: Shown[] = []
      for (const shown of shows) {
        const code = drawingOfAll(shown.visual), others = code === undefined ? all : parts.get(code) ?? []
        others.push(shown)
        if (code !== undefined) parts.set(code, others)
      }
      for (const [code, told] of parts) {
        const has = together.get(code)
        // What is the same data is not drawn again.
        if (has?.told.length === told.length && has.told.every((one, i) => one === told[i]) && [...has.pointed].join() === [...pointed].join()) continue
        const { drawing } = has ?? { drawing: code(ground, given.chosen) }
        together.set(code, { drawing, told, pointed })
        drawing.show(told, pointed)
      }
      const now = new Set(all.map(({ name }) => name))
      for (const [name, { drawing }] of drawn) if (!now.has(name)) drawing.takeAway(), drawn.delete(name)
      for (const shown of all) {
        const has = drawn.get(shown.name), is = pointed.has(shown.name)
        // What is the same data is not drawn again.
        if (has?.shown === shown && has.pointed === is) continue
        const code = drawingOf(shown.visual), drawing = has?.code === code ? has?.drawing : code?.(ground, () => given.chosen(shown.name))
        if (has !== undefined && has.drawing !== drawing) has.drawing.takeAway(), drawn.delete(shown.name)
        if (drawing === undefined || code === undefined) continue
        drawn.set(shown.name, { drawing, code, shown, pointed: is })
        drawing.show(shown, is)
      }
      crowd()
      // No role says how the view opens: it opens where the first component is.
      const at = opened ? undefined : shows.find(shown => shown.at !== undefined)?.at
      if (at !== undefined) opensAt({ ...at, up: 24_000 })
    },
    end: () => { clearTimeout(rests), stops?.(); spot?.remove(); asides.end(); heaps.end(); for (const { drawing } of drawn.values()) drawing.takeAway(); for (const { drawing } of together.values()) drawing.takeAway(); destroy() },
  }
}
