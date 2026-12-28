// The map of the page. What a component gets on it is said in its visual `map` (109), as drawing.ts writes it.
import { Marker, createBaseMap } from '@shared/map'
import type { Drawing, DrawingCode, DrawingOfAll, Ground, Shown } from '../drawing.ts'
import type { LonLat } from '../visuals.ts'
import { type ToLay, createAsides } from './asides.ts'
import { drawingOf, drawingOfAll } from './found.ts'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

/** How near the map is to be seen, for an eye so many metres `up`: the picture is as wide as that eye would see. */
const zoomFrom = (up: number, lat: number, height: number): number => Math.log2((1.5 * height * 40_075_016 * Math.cos(lat * Math.PI / 180)) / (512 * up))

/** More marks than these in sight, and they are drawn as dots with no names, so that they do not cover each other. */
const MANY = 60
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
export const createScenarioMap = (given: { readonly element: HTMLElement; readonly style: string; readonly chosen: (name: string) => void; /** A place was pressed, where no mark is. */ readonly pressed?: (at: LonLat) => void; readonly wrong: (why: string) => void }): ScenarioMap => {
  const { map, destroy } = createBaseMap({ element: given.element, styleUrl: given.style, workerUrl: maplibreWorkerUrl, center: [10.6, 59.4], zoom: 8, flat: true })
  const drawn = new Map<string, { readonly drawing: Drawing; readonly code: DrawingCode; readonly shown: Shown; readonly pointed: boolean }>(), waiting: (() => void)[] = []
  const together = new Map<DrawingOfAll, { readonly drawing: ReturnType<DrawingOfAll>; readonly told: readonly Shown[]; readonly pointed: ReadonlySet<string> }>()
  const asides = createAsides(map)
  let opened = false, isStyled = false, spot: Marker | undefined
  const ground: Ground = { map, styled: does => { if (isStyled) does(); else waiting.push(does) } }
  map.once('style.load', () => { isStyled = true; for (const does of waiting) does() })
  map.on('error', ({ error }) => given.wrong(`The map is not whole: ${error.message}`))
  const rounded = ({ lng, lat }: { readonly lng: number; readonly lat: number }): LonLat => ({ lon: Math.round(lng * 1e6) / 1e6, lat: Math.round(lat * 1e6) / 1e6 })
  // The marks lie in the map, so a press on one comes here too.
  map.on('click', ({ originalEvent: { target }, lngLat }) => { if (!(target instanceof Element && target.closest('button') !== null)) given.pressed?.(rounded(lngLat)) })
  const opensAt: ScenarioMap['opensAt'] = ({ lon, lat, up }) => {
    opened = true
    map.jumpTo({ center: [lon, lat], ...(up === undefined ? {} : { zoom: zoomFrom(up, lat, given.element.clientHeight) }) })
  }
  /** Come nearer, and there are few enough in sight to be drawn whole again. */
  const crowd = (): void => {
    const bounds = drawn.size > MANY ? map.getBounds() : undefined, all: readonly ToLay[] = [...drawn.values()]
    const inSight = bounds === undefined ? all : all.filter(({ shown: { at } }) => at !== undefined && bounds.contains([at.lon, at.lat])), isMany = inSight.length > MANY
    given.element.classList.toggle('many', isMany)
    // Dots have no names, and lie where they are.
    if (isMany) for (const { drawing } of all) drawing.aside?.(undefined)
    asides.lay(isMany ? [] : inSight)
  }
  map.on('moveend', crowd)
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
    end: () => { spot?.remove(); asides.end(); for (const { drawing } of drawn.values()) drawing.takeAway(); for (const { drawing } of together.values()) drawing.takeAway(); destroy() },
  }
}
