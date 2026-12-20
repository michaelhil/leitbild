import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { moduleFeaturedDefinitionCollectionSchema, moduleIdSchema, type ModuleFeaturedDefinitionCollection } from '@leitbild/contracts'
import { z } from 'zod'
import { preparedRevisionId } from '../core/scenes/prepared.ts'
import type { StoredScene } from '../core/scenes/stored.ts'

/**
 * Where World serves featured preview images. The files live in
 * `src/ui/public/assets/world/scene-previews/`, which Vite copies without
 * hashing, so each file name carries its own content hash.
 */
export const scenePreviewPath = '/assets/world/scene-previews/'

// featured.json names bundled scenes by id and carries only the demo copy
// and the previews. The title and the exact revision come from the bundled
// Scene itself; the wire contract bounds every field.
const featuredSceneSourceSchema = z.array(z.object({
  preparedId: z.string().min(1).max(128),
  summary: z.string(),
  about: z.string(),
  tags: z.array(z.string()),
  requiresModules: z.array(moduleIdSchema).optional(),
  previews: z.array(z.object({
    alt: z.string(),
    width: z.number(),
    height: z.number(),
    sources: z.array(z.object({
      file: z.string().regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*\.webp$/),
      width: z.number(),
    }).strict()),
  }).strict()),
}).strict())

// listed.json names other bundled scenes World lists for quick access
// beside the demos, in its order, with a one-sentence summary and one or two
// tags; the title and the revision come from the bundled scene, as above.
const listedSceneSourceSchema = z.array(z.object({
  preparedId: z.string().min(1).max(128),
  summary: z.string(),
  tags: z.array(z.string()),
  requiresModules: z.array(z.string()).optional(),
}).strict())

/**
 * The featured scenes World publishes, in featured.json order, and the
 * Scenes it lists beside them, in listed.json order. Every entry must name
 * a bundled scene, and a listed one must not also be featured; its
 * revision id is the prepared scene's in every Workspace, computed here from
 * the prepared scene as shipped, as core/scenes/prepared.ts computes it.
 */
export const featuredSceneDefinitionsFor = (config: {
  readonly source: unknown
  readonly listedSource: unknown
  readonly scenes: ReadonlyArray<StoredScene>
}): ModuleFeaturedDefinitionCollection => {
  const scenes = new Map(config.scenes.map(scene => [scene.arranged.id, scene]))
  const bundled = (kind: 'Featured' | 'Listed', id: string) => {
    const scene = scenes.get(id)
    if (scene === undefined) throw new Error(`${kind} scene is not bundled: ${id}`)
    return {
      definition: { moduleId: 'world', type: 'world.prepared-scene', id: scene.arranged.id },
      revisionId: preparedRevisionId(scene),
      title: scene.arranged.label,
    }
  }
  const featured = featuredSceneSourceSchema.parse(config.source)
  const featuredIds = new Set(featured.map(entry => entry.preparedId))
  return moduleFeaturedDefinitionCollectionSchema.parse({
    definitions: featured.map(entry => ({
      ...bundled('Featured', entry.preparedId),
      summary: entry.summary,
      about: entry.about,
      tags: entry.tags,
      ...(entry.requiresModules === undefined ? {} : { requiresModules: entry.requiresModules }),
      previews: entry.previews.map(preview => ({
        ...preview,
        sources: preview.sources.map(source => ({ path: `${scenePreviewPath}${source.file}`, width: source.width })),
      })),
    })),
    listed: listedSceneSourceSchema.parse(config.listedSource).map(entry => {
      if (featuredIds.has(entry.preparedId)) throw new Error(`Listed scene is also featured: ${entry.preparedId}`)
      return { ...bundled('Listed', entry.preparedId), summary: entry.summary, tags: entry.tags,
        ...(entry.requiresModules === undefined ? {} : { requiresModules: entry.requiresModules }) }
    }),
  })
}

const readBundledJson = (file: string): unknown =>
  JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), file), 'utf8')) as unknown

/** featured.json and listed.json over the prepared scenes. */
export const builtinFeaturedSceneDefinitionsFor = (prepared: ReadonlyArray<StoredScene>): ModuleFeaturedDefinitionCollection =>
  featuredSceneDefinitionsFor({ source: readBundledJson('featured.json'), listedSource: readBundledJson('listed.json'), scenes: prepared })
