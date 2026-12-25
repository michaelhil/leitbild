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
    beforeStart: 'A vessel has a route: a list of points with at (longitude, then latitude), and knots where it must go slower than its service speed. The first and the last point have a berth: its name, out (the way out to sea along the berth, degrees from true north) and stands (seconds it lies there). at of a berth is where the middle of the vessel lies. The point next to a berth lies on the berth\'s own line, at least four of the vessel\'s lengths out. With back it goes to and fro, else it stays at the end. Nothing checks the route against land, depth or other vessels: read them from the map.',
    liveChanges: 'A vessel takes no orders yet: it sails its route by itself.',
    needsArranging: 'Its route, its speeds, its berths and how long it lies there take effect when the scene begins again. A restored scene goes on with its vessels where they were.',
    judging: 'Read world.maritime.vessels for where each vessel is, what it does, when it is at its next berth, whether it is guided, and what the law leaves out. While it is guided, near a berth, a drawn curve moves it and nothing pushes it: judge nothing about docking from that part.',
  },
  knowledge: { wikiRefs: [{ name: 'Maritime', url: '/wiki?path=world%2Fplugins%2Fmaritime%2Findex.md' }] },
}
