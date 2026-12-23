import {
  getWorkerUrl,
  Map as MapLibre,
  NavigationControl,
  setWorkerCount,
  setWorkerUrl,
  type Map as MapLibreMap,
  type MapOptions,
} from 'maplibre-gl'
import { installContainerResize } from './container-resize.ts'

export { Marker, type Map as MapLibreMap } from 'maplibre-gl'

/** MapLibre's own options (centre, zoom, bounds, limits, gestures, …) are taken as they are, but for what the base map owns. */
export interface BaseMapOptions extends Omit<MapOptions, 'container' | 'style' | 'trackResize' | 'transformRequest'> {
  readonly element: HTMLElement
  /** The site this lies on is the site its tiles and fonts are read from. */
  readonly styleUrl: string
  /** Where the page serves `maplibre-gl/dist/maplibre-gl-worker.mjs`: each app's bundler has its own way to say so. */
  readonly workerUrl: string
  /** North stays up and the map is seen from straight above. */
  readonly flat?: boolean
}

export interface BaseMap {
  /** Whatever a page adds (sources, layers, markers, listeners) it adds here. */
  readonly map: MapLibreMap
  readonly destroy: () => void
}

/** A style names its tiles and fonts by paths of its own site ("/map/tiles/…"); a page on another site has to ask there, not at home. */
export const addressFrom = (styleUrl: string, page: string) => {
  const site = new URL(styleUrl, page).href
  return (url: string): string => new URL(url, site).href
}

const useOneWorker = (workerUrl: string): void => {
  // One worker per page in every browser; MapLibre gives Safari up to three otherwise. Set before the first map takes
  // the page's worker pool.
  setWorkerCount(1)
  if (getWorkerUrl() !== workerUrl) setWorkerUrl(workerUrl)
}

/** Leitbild's map without anything on it: the vector map with its worker, its size, its zoom buttons and its way out. */
export const createBaseMap = ({ element, styleUrl, workerUrl, flat = false, ...options }: BaseMapOptions): BaseMap => {
  useOneWorker(workerUrl)
  const address = addressFrom(styleUrl, location.href)
  const map = new MapLibre({
    ...options,
    ...(flat ? { dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0 } : {}),
    container: element,
    style: styleUrl,
    transformRequest: url => ({ url: address(url) }),
    // The container's observed geometry is resized by one observer, ours (container-resize.ts).
    trackResize: false,
  })
  if (flat) {
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
  }
  map.addControl(new NavigationControl({ showCompass: !flat, visualizePitch: true }), 'bottom-right')
  const releaseSize = installContainerResize(element, map)
  return {
    map,
    destroy: () => {
      map.remove()
      releaseSize()
    },
  }
}
