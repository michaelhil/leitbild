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
    liveChanges: 'A vessel is told to leave or to wait with world.maritime.vessel.order. On open water it is taken over with world.maritime.control.take, ordered with world.maritime.course.set and given back with world.maritime.control.give. Read the shore from the map before you order a course: nothing keeps it off.',
    needsArranging: 'Its route, its speeds, its berths and how long it lies there take effect when the scene begins again. A restored scene goes on with its vessels where they were.',
    judging: 'Read world.maritime.vessels for where each vessel is, what it does, when it is at its next berth, whether it is guided, and what the laws leave out, such as wind where it docks by its thrusters, and judge nothing about docking where it is guided, since a drawn curve moves it there and nothing pushes it.',
  },
  knowledge: { wikiRefs: [{ name: 'Maritime', url: '/wiki?path=world%2Fplugins%2Fmaritime%2Findex.md' }] },
}
