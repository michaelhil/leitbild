import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { worldPlugins } from '../app-assembly.ts'
import { formGiven } from '../core/scenes/components.ts'
import { storedSceneSchema, type StoredScene } from '../core/scenes/stored.ts'

/** What World's prepared scenes are read with: its own plugins, their components and the roles they play. */
export const worldForm = formGiven(worldPlugins)

const sceneDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'scenes')

/** The stored scenes (`*.scene.json`) of a directory, in name order. */
export const discoverScenes = (directory: string): ReadonlyArray<StoredScene> => {
  const ids = new Set<string>()
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.scene.json'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => {
      const scene = storedSceneSchema.parse(JSON.parse(readFileSync(join(directory, entry.name), 'utf8')))
      if (ids.has(scene.arranged.id)) throw new Error(`duplicate bundled scene: ${scene.arranged.id}`)
      ids.add(scene.arranged.id)
      return scene
    })
}

/** The prepared scenes World ships (src/scenes), as stored. */
export const builtinScenes = discoverScenes(sceneDir)

/** Every scene World ships: those, and LFR-01's, which lie in a folder of their own. The lists of scenes and of views name any of them. */
export const shippedScenes = [...builtinScenes, ...discoverScenes(join(sceneDir, 'lfr-1'))]

/** One prepared scene by its id, as a copy of its own. */
export const builtinScene = (id: string): StoredScene => {
  const found = builtinScenes.find(scene => scene.arranged.id === id)
  if (found === undefined) throw new Error(`no prepared scene ${id}`)
  return structuredClone(found)
}
