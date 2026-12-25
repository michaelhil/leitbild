import { join } from 'node:path'
import { z } from 'zod'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { maritimePlays, maritimeSceneSupport } from './scene.ts'
import { maritimePluginView } from './ui-plugin.ts'

export const maritimePlugin: WorldPlugin = {
  ...maritimePluginView,
  inspectionReferences: () => [],
  sceneConfigSchema: z.object({}).strict(),
  components: [join(import.meta.dir, 'maritime-library')],
  plays: maritimePlays,
  scene: maritimeSceneSupport,
  guide: {
    beforeStart: 'A vessel needs a route from berth to berth. World sails it there and back before it makes the scene, and refuses one on which the vessel would miss a berth: the last leg before a sharp corner needs about twelve of its lengths. Nothing checks the route against land, depth or other vessels: read them from the map.',
    liveChanges: 'A vessel takes no orders yet: it sails its route by itself.',
    needsArranging: 'Its route, its speeds, its berths and how long it lies there take effect when the scene begins again. A restored scene goes on with its vessels where they were.',
    judging: 'Read world.maritime.vessels for where each vessel is, what it does, when it is at its next berth, whether it is guided, and what the law leaves out, and judge nothing about docking from the part where it is guided, near a berth, since a drawn curve moves it there and nothing pushes it.',
  },
  knowledge: { wikiRefs: [{ name: 'Maritime', url: '/wiki?path=world%2Fplugins%2Fmaritime%2Findex.md' }] },
}
