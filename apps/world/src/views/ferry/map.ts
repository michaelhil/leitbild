// The map of the page. Which mark a component gets is said in its visual `map` (109): `code` names a drawing in the folder
// drawings/, found by its name (110); a component whose visual names none gets the plain mark.
import { createBaseMap, type MapLibreMap } from '@shared/map'
import type { Data, Visual } from '@leitbild/scenario'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

/** A component as a drawing is told it: its visual, what the picture follows now, and where it is on the earth. */
export type Shown = { readonly name: string; readonly visual: Visual; readonly follows: { readonly [name: string]: Data }; readonly at: LonLat }
export type LonLat = { readonly lon: number; readonly lat: number }
export type Drawing = { show(shown: Shown): void; takeAway(): void }
/** What a drawing draws on. `styled` calls once the map takes lines and areas; a mark needs not wait for it. */
export type Ground = { readonly map: MapLibreMap; readonly styled: (does: () => void) => void }
export type DrawingCode = (ground: Ground, chosen: () => void) => Drawing

const drawings = Object.fromEntries(Object.entries(import.meta.glob<DrawingCode>('./drawings/*.ts', { eager: true, import: 'draw' })).map(([file, draw]) => [file.replace(/^.*\/|\.ts$/g, ''), draw]))
/** The drawing a visual names. Undefined: this view has not got it, and shows what the component means. */
export const drawingOf = (visual: Visual): DrawingCode | undefined => {
  const name = visual.code ?? 'mark'
  return typeof name === 'string' && Object.hasOwn(drawings, name) ? drawings[name] : undefined
}

export const isLonLat = (x: unknown): x is LonLat => typeof x === 'object' && x !== null && typeof (x as LonLat).lon === 'number' && typeof (x as LonLat).lat === 'number'
/** How near the map is to be seen, for an eye so many metres `up`: the picture is as wide as that eye would see. */
const zoomFrom = (up: number, lat: number, height: number): number => Math.log2((1.5 * height * 40_075_016 * Math.cos(lat * Math.PI / 180)) / (512 * up))

export type FerryMap = {
  /** Draws these components, and takes away those that are not among them. */
  show(all: readonly Shown[]): void
  /** Opens as the visual of a role says (111). */
  opensAt(opens: LonLat & { readonly up?: number }): void
  end(): void
}
export const createFerryMap = (given: { readonly element: HTMLElement; readonly style: string; readonly chosen: (name: string) => void; readonly wrong: (why: string) => void }): FerryMap => {
  const { map, destroy } = createBaseMap({ element: given.element, styleUrl: given.style, workerUrl: maplibreWorkerUrl, center: [10.6, 59.4], zoom: 8, flat: true })
  const drawn = new Map<string, Drawing>(), waiting: (() => void)[] = []
  let opened = false, isStyled = false
  const ground: Ground = { map, styled: does => { if (isStyled) does(); else waiting.push(does) } }
  map.once('style.load', () => { isStyled = true; for (const does of waiting) does() })
  map.on('error', ({ error }) => given.wrong(`The map is not whole: ${error.message}`))
  const opensAt: FerryMap['opensAt'] = ({ lon, lat, up }) => {
    opened = true
    map.jumpTo({ center: [lon, lat], ...(up === undefined ? {} : { zoom: zoomFrom(up, lat, given.element.clientHeight) }) })
  }
  return {
    opensAt,
    show: all => {
      for (const [name, drawing] of drawn) if (!all.some(shown => shown.name === name)) drawing.takeAway(), drawn.delete(name)
      for (const shown of all) {
        const has = drawn.get(shown.name) ?? drawingOf(shown.visual)?.(ground, () => given.chosen(shown.name))
        if (has === undefined) continue
        drawn.set(shown.name, has)
        has.show(shown)
      }
      // No role says how the view opens: it opens where the first component is.
      if (!opened && all[0] !== undefined) opensAt({ ...all[0].at, up: 24_000 })
    },
    end: () => { for (const drawing of drawn.values()) drawing.takeAway(); destroy() },
  }
}
