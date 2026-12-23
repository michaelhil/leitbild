import { fileURLToPath } from 'node:url'

/** The worker's file, for a build that has no way of its own to name it. A page serves it under a name that ends in .mjs. */
export const workerFile = fileURLToPath(import.meta.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'))
