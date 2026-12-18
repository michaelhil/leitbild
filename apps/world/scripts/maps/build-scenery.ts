import { mkdir, readFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { PMTiles, TileType, type Source } from 'pmtiles'
import {
  assertSceneryBuildQualityGate,
  publishStagedSceneryArtifact,
  sceneryBuildQualityGateFromEnv,
  stagingSceneryRootFor,
} from '../../src/map/scenery-build-artifact.ts'
import { defaultSceneryRecipes, mapTilesetId } from '../../src/map/capabilities.ts'
import { compileSceneryTileFromVectorTile } from '../../src/map/scenery-compiler.ts'
import { flatElevationSampler, type ElevationSampler } from '../../src/map/elevation-sampler.ts'
import { createPmtilesElevationSamplerFactory, type PmtilesElevationSamplerFactory } from '../../src/map/pmtiles-elevation-sampler.ts'
import { compileSceneryGlbTile } from '../../src/map/scenery-glb.ts'
import { buildSceneryTilesetDocument } from '../../src/map/scenery-tileset.ts'
import {
  sceneryAssetTilesetSchema,
  sceneryRoadTileFromSceneryTile,
  sceneryTileHasFeatures,
  type SceneryAssetLodLevel,
  type SceneryAssetTileSummary,
  type SceneryTile,
  type SceneryTileCoord,
} from '../../src/map/scenery.ts'
import type { TerrainDemEncoding } from '../../src/map/terrain-artifact.ts'
import { createMapPipelineConfig } from './config.ts'
import { worldPacks } from '../../src/app-assembly.ts'
import type { CompiledScenario } from '../../src/core/model/index.ts'
import { compileScene } from '../../src/core/scenes/compile.ts'
import { storedSceneSchema } from '../../src/core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { builtinScenes } from '../../src/scenarios/definitions.ts'

interface Bounds {
  readonly minLon: number
  readonly minLat: number
  readonly maxLon: number
  readonly maxLat: number
}

type SceneryTerrainMode = 'auto' | 'required' | 'flat'

interface SceneryElevationSource {
  readonly mode: 'flat' | 'dem'
  readonly reason?: string
  readonly inputArtifact?: {
    readonly kind: 'terrain-dem-pmtiles'
    readonly id: string
    readonly path: string
    readonly required: boolean
  }
  readonly samplerForTile: (tile: SceneryTile) => Promise<ElevationSampler>
}

const metersPerDegreeLat = 111_320

const createBunFileSource = (filePath: string, key: string): Source => ({
  getKey: (): string => key,
  getBytes: async (
    offset: number,
    length: number,
    signal?: AbortSignal,
  ): Promise<{ readonly data: ArrayBuffer }> => {
    signal?.throwIfAborted()
    const data = await Bun.file(filePath).slice(offset, offset + length).arrayBuffer()
    signal?.throwIfAborted()
    return { data }
  },
})

const metersPerDegreeLonAt = (latDeg: number): number =>
  Math.max(1, Math.cos(latDeg * Math.PI / 180) * metersPerDegreeLat)

const lonToTileX = (lon: number, zoom: number): number =>
  Math.floor((lon + 180) / 360 * 2 ** zoom)

const latToTileY = (lat: number, zoom: number): number => {
  const latRad = lat * Math.PI / 180
  return Math.floor((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2 * 2 ** zoom)
}

const boundsFromCenterRadius = (config: {
  readonly lon: number
  readonly lat: number
  readonly radiusM: number
}): Bounds => {
  const lonDelta = config.radiusM / metersPerDegreeLonAt(config.lat)
  const latDelta = config.radiusM / metersPerDegreeLat
  return {
    minLon: config.lon - lonDelta,
    minLat: config.lat - latDelta,
    maxLon: config.lon + lonDelta,
    maxLat: config.lat + latDelta,
  }
}

const expandedBoundsForPoints = (
  points: ReadonlyArray<readonly [number, number]>,
  radiusM: number,
): Bounds => {
  if (points.length === 0) throw new Error('cannot derive scenery bounds from an empty point set')
  const minLon = Math.min(...points.map(point => point[0]))
  const maxLon = Math.max(...points.map(point => point[0]))
  const minLat = Math.min(...points.map(point => point[1]))
  const maxLat = Math.max(...points.map(point => point[1]))
  const centerLat = (minLat + maxLat) / 2
  const lonDelta = radiusM / metersPerDegreeLonAt(centerLat)
  const latDelta = radiusM / metersPerDegreeLat
  return {
    minLon: minLon - lonDelta,
    minLat: minLat - latDelta,
    maxLon: maxLon + lonDelta,
    maxLat: maxLat + latDelta,
  }
}

const tileRangeForBounds = (
  bounds: Bounds,
  zoom: number,
): ReadonlyArray<SceneryTileCoord> => {
  const minX = lonToTileX(bounds.minLon, zoom)
  const maxX = lonToTileX(bounds.maxLon, zoom)
  const minY = latToTileY(bounds.maxLat, zoom)
  const maxY = latToTileY(bounds.minLat, zoom)
  const maxTile = 2 ** zoom - 1
  const tiles: SceneryTileCoord[] = []
  for (let x = Math.max(0, minX); x <= Math.min(maxTile, maxX); x += 1) {
    for (let y = Math.max(0, minY); y <= Math.min(maxTile, maxY); y += 1) {
      tiles.push({ z: zoom, x, y })
    }
  }
  return tiles
}

const finiteNumberEnv = (key: string): number | null => {
  const raw = process.env[key]
  if (raw === undefined || raw.trim() === '') return null
  const value = Number(raw)
  if (!Number.isFinite(value)) throw new Error(`${key} must be a finite number`)
  return value
}

const positiveIntegerEnv = (key: string, defaultValue: number): number => {
  const raw = process.env[key]
  if (raw === undefined || raw.trim() === '') return defaultValue
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${key} must be a positive integer`)
  return value
}

const positiveNumberEnv = (key: string, defaultValue: number): number => {
  const raw = process.env[key]
  if (raw === undefined || raw.trim() === '') return defaultValue
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${key} must be a positive finite number`)
  return value
}

const sceneryTerrainModeFromEnv = (): SceneryTerrainMode => {
  const raw = process.env.LEITBILD_SCENERY_TERRAIN_MODE ?? 'auto'
  if (raw === 'auto' || raw === 'required' || raw === 'flat') return raw
  throw new Error('LEITBILD_SCENERY_TERRAIN_MODE must be auto, required, or flat')
}

const terrainDemEncodingFromEnv = (): TerrainDemEncoding => {
  const raw = process.env.LEITBILD_SCENERY_TERRAIN_DEM_ENCODING ?? process.env.LEITBILD_TERRAIN_DEM_ENCODING ?? 'terrarium'
  if (raw === 'terrarium' || raw === 'mapbox') return raw
  throw new Error('terrain DEM encoding must be terrarium or mapbox')
}

const boundsCenter = (
  bounds: Bounds,
): { readonly lon: number; readonly lat: number } => ({
  lon: (bounds.minLon + bounds.maxLon) / 2,
  lat: (bounds.minLat + bounds.maxLat) / 2,
})

const parseZooms = (config: { readonly minZoom: number; readonly maxZoom: number }): ReadonlyArray<number> => {
  const defaultZooms = Array.from({ length: config.maxZoom - config.minZoom + 1 }, (_value, index) => config.minZoom + index)
  const raw = process.env.LEITBILD_SCENERY_ZOOMS ?? defaultZooms.join(',')
  const zooms = raw.split(',').map(part => {
    const value = Number(part.trim())
    if (!Number.isInteger(value) || value < 0 || value > 24) throw new Error('LEITBILD_SCENERY_ZOOMS must contain comma-separated integer zooms from 0 to 24')
    return value
  })
  return [...new Set(zooms)].sort((left, right) => left - right)
}

const lodLevelsFor = (
  summaries: ReadonlyArray<SceneryAssetTileSummary>,
): ReadonlyArray<SceneryAssetLodLevel> => {
  const byZoom = new Map<number, SceneryAssetLodLevel>()
  for (const summary of summaries) {
    const existing = byZoom.get(summary.lod.zoom)
    if (!existing || summary.lod.geometricErrorM > existing.geometricErrorM) {
      byZoom.set(summary.lod.zoom, summary.lod)
    }
  }
  return [...byZoom.values()].sort((left, right) => left.zoom - right.zoom)
}

/** Where a scene stands as World plays it: where its map first looks, and every object it places. */
const scenePositions = (scene: CompiledScenario): ReadonlyArray<readonly [number, number]> => [
  scene.view.map.center.coordinates as readonly [number, number],
  ...scene.initialObjects.flatMap(object => {
    const point = object.spatial.position?.point
    return point === undefined ? [] : [point.coordinates as readonly [number, number]]
  }),
]

/** A recipe made for scenes of some plugins takes a scene one of those plugins plays in; one that names none, every scene. */
const sceneMatchesRecipe = (scene: CompiledScenario, recipe: typeof defaultSceneryRecipes[number]): boolean => {
  const packIds = recipe.scenarioPackIds
  return !packIds || packIds.length === 0 || scene.packs.some(pack => packIds.includes(pack))
}

/** The scene files LEITBILD_SCENERY_SCENARIOS names, or World's prepared scenes; each compiled as World plays it. */
const scenesFromEnv = async (): Promise<{
  readonly scenes: ReadonlyArray<CompiledScenario>
  readonly explicit: boolean
}> => {
  const raw = process.env.LEITBILD_SCENERY_SCENARIOS?.trim() ?? ''
  const explicit = raw.length > 0
  const stored = explicit
    ? await Promise.all(raw.split(',').map(part => resolve(part.trim())).map(async path => storedSceneSchema.parse(JSON.parse(await readFile(path, 'utf8')))))
    : builtinScenes
  const routing = createDirectRoutingAdapter()
  return { explicit, scenes: await Promise.all(stored.map(scene => compileScene(scene, worldPacks, { routing }))) }
}

const boundsFromScenarioConfigs = async (
  recipe: typeof defaultSceneryRecipes[number],
): Promise<Bounds> => {
  const discovery = await scenesFromEnv()
  const points: Array<readonly [number, number]> = []
  let matchedScenarioCount = 0
  for (const scene of discovery.scenes) {
    if (!discovery.explicit && !sceneMatchesRecipe(scene, recipe)) continue
    matchedScenarioCount += 1
    points.push(...scenePositions(scene))
  }
  if (points.length === 0) {
    const recipeContext = recipe.scenarioPackIds && recipe.scenarioPackIds.length > 0
      ? ` for recipe ${recipe.id} packs ${recipe.scenarioPackIds.join(',')}`
      : ''
    throw new Error(`No scenario positions were found${recipeContext}; set LEITBILD_SCENERY_BOUNDS, center/radius, LEITBILD_SCENERY_SCENARIOS, or LEITBILD_SCENERY_ALLOW_FULL_BOUNDS=1`)
  }
  if (matchedScenarioCount === 0) throw new Error(`No scenario configs matched scenery recipe ${recipe.id}`)
  return expandedBoundsForPoints(points, positiveNumberEnv('LEITBILD_SCENERY_SCENARIO_RADIUS_M', 8_000))
}

const parseBounds = async (
  headerBounds: Bounds,
  recipe: typeof defaultSceneryRecipes[number],
): Promise<Bounds> => {
  const rawBounds = process.env.LEITBILD_SCENERY_BOUNDS
  if (rawBounds) {
    const parts = rawBounds.split(',').map(part => Number(part.trim()))
    if (parts.length !== 4 || parts.some(part => !Number.isFinite(part))) {
      throw new Error('LEITBILD_SCENERY_BOUNDS must be minLon,minLat,maxLon,maxLat')
    }
    const [minLon, minLat, maxLon, maxLat] = parts as [number, number, number, number]
    if (minLon >= maxLon || minLat >= maxLat) throw new Error('LEITBILD_SCENERY_BOUNDS has invalid ordering')
    return { minLon, minLat, maxLon, maxLat }
  }

  const centerLon = finiteNumberEnv('LEITBILD_SCENERY_CENTER_LON')
  const centerLat = finiteNumberEnv('LEITBILD_SCENERY_CENTER_LAT')
  const radiusM = finiteNumberEnv('LEITBILD_SCENERY_RADIUS_M')
  if (centerLon !== null || centerLat !== null || radiusM !== null) {
    if (centerLon === null || centerLat === null || radiusM === null || radiusM <= 0) {
      throw new Error('LEITBILD_SCENERY_CENTER_LON, LEITBILD_SCENERY_CENTER_LAT, and positive LEITBILD_SCENERY_RADIUS_M must be supplied together')
    }
    return boundsFromCenterRadius({ lon: centerLon, lat: centerLat, radiusM })
  }

  if (process.env.LEITBILD_SCENERY_ALLOW_FULL_BOUNDS === '1') return headerBounds
  return await boundsFromScenarioConfigs(recipe)
}

const createSceneryElevationSource = async (config: {
  readonly mapRoot: string
  readonly bounds: Bounds
}): Promise<SceneryElevationSource> => {
  const mode = sceneryTerrainModeFromEnv()
  if (mode === 'flat') {
    return {
      mode: 'flat',
      reason: 'LEITBILD_SCENERY_TERRAIN_MODE=flat',
      samplerForTile: async (): Promise<ElevationSampler> => flatElevationSampler,
    }
  }

  const terrainPath = resolve(process.env.LEITBILD_SCENERY_TERRAIN_PMTILES_PATH ?? join(config.mapRoot, 'current', 'terrain.pmtiles'))
  const demEncoding = terrainDemEncodingFromEnv()
  let factory: PmtilesElevationSamplerFactory
  try {
    factory = await createPmtilesElevationSamplerFactory({
      filePath: terrainPath,
      demEncoding,
      reference: boundsCenter(config.bounds),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    if (mode === 'required') {
      throw new Error(`DEM terrain is required for scenery build but unavailable at ${terrainPath}: ${reason}`)
    }
    console.warn(`DEM terrain unavailable for scenery build; using explicit flat terrain. ${reason}`)
    return {
      mode: 'flat',
      reason,
      samplerForTile: async (): Promise<ElevationSampler> => flatElevationSampler,
    }
  }

  return {
    mode: 'dem',
    inputArtifact: {
      kind: 'terrain-dem-pmtiles',
      id: 'leitbild-terrain-norway',
      path: factory.filePath,
      required: true,
    },
    samplerForTile: factory.samplerForSceneryTile,
  }
}

const mapWithConcurrency = async <Input, Output>(
  items: ReadonlyArray<Input>,
  concurrency: number,
  mapper: (item: Input, index: number) => Promise<Output>,
): Promise<ReadonlyArray<Output>> => {
  const results: Output[] = new Array(items.length)
  let nextIndex = 0
  const workerCount = Math.max(1, Math.min(concurrency, items.length))
  const runWorker = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await mapper(items[index]!, index)
    }
  }
  const workers: Promise<void>[] = []
  for (let index = 0; index < workerCount; index += 1) workers.push(runWorker())
  await Promise.all(workers)
  return results
}

const config = createMapPipelineConfig()
const pmtilesPath = resolve(process.env.LEITBILD_SCENERY_SOURCE_PMTILES ?? join(config.rootDir, 'current', 'norway.pmtiles'))
const recipeId = process.env.LEITBILD_SCENERY_RECIPE_ID ?? 'drone-urban-flight'
const recipe = defaultSceneryRecipes.find(candidate => candidate.id === recipeId)
if (!recipe) throw new Error(`unknown scenery recipe: ${recipeId}`)
const outputRoot = resolve(process.env.LEITBILD_SCENERY_OUTPUT_ROOT ?? join(config.rootDir, 'current', 'scenery'))
const stagingRoot = stagingSceneryRootFor(outputRoot)
const concurrency = positiveIntegerEnv('LEITBILD_SCENERY_BUILD_CONCURRENCY', 16)
const qualityGate = sceneryBuildQualityGateFromEnv()

const file = Bun.file(pmtilesPath)
if (!await file.exists()) throw new Error(`source PMTiles artifact does not exist: ${pmtilesPath}`)
const archive = new PMTiles(createBunFileSource(pmtilesPath, pmtilesPath))
const header = await archive.getHeader()
if (header.tileType !== TileType.Mvt) throw new Error(`scenery build requires an MVT PMTiles archive; found tileType ${header.tileType}`)
const zooms = parseZooms({ minZoom: recipe.minZoom, maxZoom: recipe.maxZoom })
const contentZooms = zooms
for (const zoom of zooms) {
  if (zoom < header.minZoom || zoom > header.maxZoom) throw new Error(`zoom ${zoom} is outside source PMTiles zoom range ${header.minZoom}-${header.maxZoom}`)
}

const bounds = await parseBounds({
  minLon: header.minLon,
  minLat: header.minLat,
  maxLon: header.maxLon,
  maxLat: header.maxLat,
}, recipe)
const elevationSource = await createSceneryElevationSource({
  mapRoot: config.rootDir,
  bounds,
})
await rm(stagingRoot, { recursive: true, force: true })
try {
let decodedTileCount = 0
let emptyTileCount = 0
let writtenTileCount = 0
let polygonCount = 0
let lineCount = 0
let labelCount = 0
let buildingCount = 0
let roadCount = 0
let waterCount = 0
let vegetationCount = 0
let byteCount = 0
const tileSummaries: SceneryAssetTileSummary[] = []

for (const zoom of contentZooms) {
  const tiles = tileRangeForBounds(bounds, zoom)
  await mapWithConcurrency(tiles, concurrency, async tile => {
    const source = await archive.getZxy(tile.z, tile.x, tile.y)
    if (!source) {
      emptyTileCount += 1
      return
    }
    decodedTileCount += 1
    const pbf = new PbfReader(new Uint8Array(source.data)) as unknown as ConstructorParameters<typeof VectorTile>[0]
    const scenery = compileSceneryTileFromVectorTile({
      vectorTile: new VectorTile(pbf),
      tile,
      recipe,
    })
    if (!sceneryTileHasFeatures(scenery)) {
      emptyTileCount += 1
      return
    }
    const elevationSampler = await elevationSource.samplerForTile(scenery)
    const glb = compileSceneryGlbTile(scenery, { elevationSampler })
    if (!glb) {
      emptyTileCount += 1
      return
    }
    const tilePath = join(stagingRoot, recipe.id, String(tile.z), String(tile.x), `${tile.y}.glb`)
    await mkdir(dirname(tilePath), { recursive: true })
    await Bun.write(tilePath, glb.bytes)
    await Bun.write(
      join(stagingRoot, recipe.id, String(tile.z), String(tile.x), `${tile.y}.roads.json`),
      `${JSON.stringify(sceneryRoadTileFromSceneryTile(scenery, { elevationSampler }))}\n`,
    )
    writtenTileCount += 1
    polygonCount += scenery.features.polygons.length
    lineCount += scenery.features.lines.length
    labelCount += scenery.features.labels.length
    buildingCount += glb.summary.featureCounts.buildings
    roadCount += glb.summary.featureCounts.roads
    waterCount += glb.summary.featureCounts.water
    vegetationCount += glb.summary.featureCounts.vegetation
    byteCount += glb.bytes.byteLength
    tileSummaries.push({
      ...glb.summary,
      byteLength: glb.bytes.byteLength,
    })
  })
}

if (writtenTileCount === 0) {
  throw new Error(`scenery build produced no GLB tiles for ${recipe.id}; check selected bounds ${JSON.stringify(bounds)} and source PMTiles coverage`)
}

await mkdir(outputRoot, { recursive: true })
const builtAt = new Date().toISOString()
const counts = {
  decodedTileCount,
  emptyTileCount,
  writtenTileCount,
  polygons: polygonCount,
  lines: lineCount,
  labels: labelCount,
  buildings: buildingCount,
  roads: roadCount,
  water: waterCount,
  vegetation: vegetationCount,
  bytes: byteCount,
}
const tiles = tileSummaries.sort((left, right) => left.z - right.z || left.x - right.x || left.y - right.y)
const tileset = buildSceneryTilesetDocument({
  tilesetId: 'leitbild-scenery-norway',
  sourceTilesetId: mapTilesetId,
  sourcePmtilesPath: pmtilesPath,
  builtAt,
  bounds,
  zooms,
  lodLevels: lodLevelsFor(tiles),
  inputArtifacts: [{
    kind: 'base-vector-pmtiles' as const,
    id: mapTilesetId,
    path: pmtilesPath,
    required: true,
  }, ...(elevationSource.inputArtifact === undefined ? [] : [elevationSource.inputArtifact])],
  recipes: [recipe],
  outputRoot,
  counts,
  tiles,
})
const parsedTileset = sceneryAssetTilesetSchema.parse(tileset)
assertSceneryBuildQualityGate(parsedTileset, qualityGate)
await mkdir(stagingRoot, { recursive: true })
await Bun.write(join(stagingRoot, 'tileset.json'), `${JSON.stringify(parsedTileset, null, 2)}\n`)
await publishStagedSceneryArtifact({ stagingRoot, outputRoot })
console.log(JSON.stringify({
  schemaVersion: parsedTileset.extras.leitbild.schemaVersion,
  artifactFormat: parsedTileset.extras.leitbild.artifactFormat,
  tileEncoding: parsedTileset.extras.leitbild.tileEncoding,
  tilesetId: parsedTileset.extras.leitbild.tilesetId,
  sourceTilesetId: parsedTileset.extras.leitbild.sourceTilesetId,
  sourcePmtilesPath: parsedTileset.extras.leitbild.sourcePmtilesPath,
  builtAt: parsedTileset.extras.leitbild.builtAt,
  bounds: parsedTileset.extras.leitbild.bounds,
  origin: parsedTileset.extras.leitbild.origin,
  zooms: parsedTileset.extras.leitbild.zooms,
  lodLevels: parsedTileset.extras.leitbild.lodLevels,
  inputArtifacts: parsedTileset.extras.leitbild.inputArtifacts,
  elevation: {
    mode: elevationSource.mode,
    ...(elevationSource.reason === undefined ? {} : { reason: elevationSource.reason }),
  },
  outputRoot: parsedTileset.extras.leitbild.outputRoot,
  quality: parsedTileset.extras.leitbild.quality,
  counts: parsedTileset.extras.leitbild.counts,
  geometricError: parsedTileset.geometricError,
}, null, 2))
} catch (error) {
  await rm(stagingRoot, { recursive: true, force: true })
  throw error
}
