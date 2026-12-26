import { z } from 'zod'
import { electricalConnectionDefinitionSchema, electricalPortDefinitionSchema, electricalPortsFromObject, objectIdSchema, type CompiledScene } from '../model/index.ts'
import type { WorldPlugin } from '../plugins/protocol.ts'
import { defaultHistorianLimits } from '../../features/historian/policy.ts'

/** A scene arranged anew: its record's digest, which its next arrange names as seen, and whether it began again at once;
 *  `note` says, of one under way, that what is new waits for its reset (arrangedForLater). */
export const sceneArrangedSchema = z.object({ digest: z.string().min(1), began: z.boolean(), note: z.string().optional() }).strict()
/** What whoever arranged a scene under way is told: nothing of it is seen yet. */
export const arrangedForLater = 'The scene is under way and plays on as it was. What is new or changed in its arrangement comes once somebody presses Reset scene, which begins it again.'
export const scenePreviewSchema = z.object({
  preparedId: z.string().min(1),
  plugins: z.array(z.string()),
  objectives: z.array(z.string()),
  view: z.object({
    center: z.tuple([z.number().finite(), z.number().finite()]),
    zoom: z.number().finite(),
    layers: z.array(z.string()),
  }).strict(),
  assets: z.array(z.object({
    id: objectIdSchema, label: z.string(), kind: z.string(), pluginId: z.string(),
    electricalPorts: z.array(electricalPortDefinitionSchema),
  }).strict()),
  initialInventory: z.array(z.object({
    pluginId: z.string(), kind: z.string(), count: z.number().int().nonnegative(),
  }).strict()),
  connections: z.array(electricalConnectionDefinitionSchema),
  timeline: z.object({
    cueCount: z.number().int().nonnegative(),
    lastCueAtSeconds: z.number().nonnegative().nullable(),
    cues: z.array(z.object({
      id: z.string().min(1),
      atSeconds: z.number().nonnegative(),
      title: z.string().min(1).optional(),
      actions: z.array(z.object({
        type: z.string().min(1),
        capabilityId: z.string().min(1).optional(),
        inputKeys: z.array(z.string()).optional(),
        identifiers: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional(),
      }).strict()),
    }).strict()),
  }).strict(),
  recording: z.object({
    selections: z.array(z.object({ pluginId: z.string(), profileId: z.string(), intervalMs: z.number(), initialSeriesCount: z.number().int().nonnegative().nullable(), samplesPerSimulationSecond: z.number().nonnegative().nullable() }).strict()),
    sampleBudget: z.number(), ageLimitSeconds: z.number(), byteBudget: z.number(),
    sampleWindowSimulationSeconds: z.number().nonnegative().nullable(),
  }).strict(),
}).strict()
export type ScenePreview = z.infer<typeof scenePreviewSchema>

const inputOutline = (input: unknown): { inputKeys: string[]; identifiers: Record<string, string | string[]> } => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { inputKeys: [], identifiers: {} }
  const root = input as Record<string, unknown>
  const identifiers: Record<string, string | string[]> = {}
  const visit = (value: unknown, path: string, depth: number): void => {
    if (Object.keys(identifiers).length >= 16 || depth > 3 || typeof value !== 'object' || value === null) return
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const childPath = path ? `${path}.${key}` : key
      if (/id$/i.test(key) && typeof child === 'string') identifiers[childPath] = child
      else if (/ids$/i.test(key) && Array.isArray(child) && child.every(item => typeof item === 'string')) identifiers[childPath] = child.slice(0, 16)
      else visit(child, childPath, depth + 1)
      if (Object.keys(identifiers).length >= 16) return
    }
  }
  visit(root, '', 0)
  return { inputKeys: Object.keys(root).slice(0, 32), identifiers }
}

export const scenePreviewFor = (compiled: CompiledScene, plugins: ReadonlyArray<WorldPlugin>): ScenePreview => {
  const selections = compiled.recording.map(selection => {
    const plugin = plugins.find(plugin => plugin.descriptor.id === selection.pluginId)!
    const profile = plugin.recording!.profiles.find(profile => profile.id === selection.profileId)!
    const intervalMs = selection.intervalMs ?? profile.defaultIntervalMs
    const initialSeriesCount = plugin.recording?.estimateSeries?.(compiled.initialObjects.filter(object => object.pluginId === selection.pluginId), selection.profileId) ?? null
    return { pluginId: selection.pluginId, profileId: selection.profileId, intervalMs, initialSeriesCount, samplesPerSimulationSecond: initialSeriesCount === null ? null : initialSeriesCount * 1000 / intervalMs }
  })
  const rate = selections.reduce((sum, selection) => sum + (selection.samplesPerSimulationSecond ?? 0), 0)
  const inventory = new Map<string, { pluginId: string; kind: string; count: number }>()
  for (const object of compiled.initialObjects) {
    const key = `${object.pluginId}\u0000${object.kind}`
    const current = inventory.get(key)
    inventory.set(key, { pluginId: object.pluginId, kind: object.kind, count: (current?.count ?? 0) + 1 })
  }
  return scenePreviewSchema.parse({
    preparedId: compiled.id,
    plugins: compiled.plugins,
    objectives: compiled.objectives ?? [],
    view: {
      center: compiled.view.map.center.coordinates,
      zoom: compiled.view.map.zoom,
      layers: compiled.view.map.layers,
    },
    assets: compiled.initialObjects.map(object => ({
      id: object.id, label: object.label, kind: object.kind, pluginId: object.pluginId,
      electricalPorts: electricalPortsFromObject(object),
    })),
    initialInventory: [...inventory.values()].sort((left, right) => left.pluginId.localeCompare(right.pluginId) || left.kind.localeCompare(right.kind)),
    connections: compiled.connections,
    timeline: {
      cueCount: compiled.timeline?.cues.length ?? 0,
      lastCueAtSeconds: compiled.timeline?.cues.reduce<number | null>(
        (latest, cue) => latest === null ? cue.at.seconds : Math.max(latest, cue.at.seconds),
        null,
      ) ?? null,
      cues: (compiled.timeline?.cues ?? []).map(cue => ({
        id: cue.id,
        atSeconds: cue.at.seconds,
        ...(cue.title === undefined ? {} : { title: cue.title }),
        actions: cue.actions.map(action => action.type === 'invoke_capability'
          ? { type: action.type, capabilityId: action.capabilityId, ...inputOutline(action.input) }
          : { type: action.type }),
      })),
    },
    recording: {
      selections, sampleBudget: defaultHistorianLimits.maxSamples, ageLimitSeconds: defaultHistorianLimits.maxAgeMs / 1000, byteBudget: defaultHistorianLimits.maxBytes,
      sampleWindowSimulationSeconds: rate > 0 && selections.every(selection => selection.initialSeriesCount !== null) ? defaultHistorianLimits.maxSamples / rate : null,
    },
  })
}
