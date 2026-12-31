import { join } from 'node:path'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { situationMonitorPlays } from './form-answers.ts'
import { situationConfigSchema } from '../../engines/monitor/laws/model.ts'
import { configOfThings } from './scene-share.ts'
import { situationMonitorPluginView } from './ui-plugin.ts'

export const situationMonitorPlugin: WorldPlugin = {
  inspectionReferences: () => [],
  descriptor: situationMonitorPluginView.descriptor,
  runtime: situationMonitorPluginView.runtime!,
  presentation: situationMonitorPluginView.presentation,
  ui: situationMonitorPluginView.ui!,
  sceneConfigSchema: situationConfigSchema,
  // Its feeds and watched areas are things of a scene, of the components it brings.
  components: [join(import.meta.dir, 'monitor-library')],
  plays: situationMonitorPlays,
  // Its feeds and watched areas are its configuration, each by its label (scene-share.ts): it makes no object of them.
  scene: {
    make: () => ({ objects: [] }),
    config: share => configOfThings(share.things),
  },
  guide: {
    beforeStart: "A feed is a part of feed with an adapter and what that adapter reads (url, point, dataset, bounds or format); a watched area is a part of watched-area with its bounds. world.situation-monitor.adapters explains the formats and mappings. A feed may be disabled for a scene played offline. intervalSeconds is wall-clock time between fetches (60 to 86400), retentionHours how long evidence is kept (1 to 168). Coordinates and bounds are longitude, then latitude.",
    liveChanges: "While the scene plays, world.situation-monitor.configuration.replace replaces its feeds and areas at a revision it checks, and a feed is fetched again only when told to. Reading records and status uses the evidence kept and fetches nothing. When a record was published, observed, valid and fetched is wall-clock time, not the scene's.",
    needsArranging: "Changing its feeds and areas in the arrangement takes effect when the scene begins again; what configuration.replace changes while it plays is kept with the play, and a restored scene keeps that, not the arrangement's list.",
    judging: "Its data is live, not played, so judge what it holds: world.situation-monitor.status says whether each feed was fetched and is fresh, and world.situation-monitor.records.search what each watched area holds.",
  },
  knowledge: { wikiRefs: [{ name: 'Situation monitor knowledge', url: '/wiki?path=world%2Fplugins%2Fsituation-monitor%2Findex.md' }] },
}
