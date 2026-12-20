import type { WorldPluginView } from '../../core/plugins/protocol.ts'
import { createWorldPluginDescriptor } from '../../core/plugins/protocol.ts'
import { physicalLayoutPluginId } from './model.ts'
import { physicalLayoutPageObject } from './page-object.ts'
import { describePhysicalLayoutPage, loadPhysicalLayoutPage } from './scene.ts'

export const physicalLayoutPluginView = {
  descriptor: createWorldPluginDescriptor({
    id: physicalLayoutPluginId, version: '1.0.0', name: 'Physical Layout',
    description: 'Revision-pinned spaces, architecture and physical equipment correspondence; no duplicate process state or physics runtime.',
    contributions: ['scene', 'knowledge', 'presentation'],
  }),
  presentation: {
    categories: [{ id: 'physical-layouts', label: 'Physical layouts', emptyLabel: 'No physical layouts', matches: object => object.pluginId === physicalLayoutPluginId, rail: false }],
    presentObject: object => ({
      categoryId: 'physical-layouts', icon: 'building-2', color: 'var(--element-active-color)',
      summary: `${object.label} · illustrative physical layout`, fields: [], mapIconVisible: false,
    }),
  },
  physicalScenes: { pageObject: physicalLayoutPageObject, describe: describePhysicalLayoutPage, load: loadPhysicalLayoutPage },
} satisfies WorldPluginView
