import { join } from 'node:path'
import type { WorldPack } from '../../core/packs/protocol.ts'
import { situationMonitorAnswers } from './form-answers.ts'
import { situationConfigSchema } from './model.ts'
import { situationMonitorPackView } from './ui-pack.ts'

export const situationMonitorPack: WorldPack = {
  inspectionReferences: () => [],
  descriptor: situationMonitorPackView.descriptor,
  runtime: situationMonitorPackView.runtime!,
  presentation: situationMonitorPackView.presentation,
  ui: situationMonitorPackView.ui!,
  scenarioConfigSchema: situationConfigSchema,
  // Its feeds and watched areas are things of a scene, of the components it brings.
  components: [join(import.meta.dir, 'monitor-library')],
  plays: { feed: { as: 'feed' }, 'watched-area': { as: 'watched-area' } },
  answers: situationMonitorAnswers,
  // Its feeds and watched areas are its configuration, each by its label: it makes no object of them.
  scenario: {
    make: () => ({ objects: [] }),
    config: share => {
      const listed = (as: string) => share.things.filter(thing => thing.as === as).map(thing => ({ id: thing.id, name: thing.label, ...thing.inForce }))
      return { ...(listed('feed').length > 0 && { sources: listed('feed') }), ...(listed('watched-area').length > 0 && { areas: listed('watched-area') }) }
    },
  },
  authoring: {
    configuration: {
      beforeStart: "Configure bounded sources and watched areas; this Pack has no OperationalObject item types. world.situation-monitor.adapters explains supported formats and mapping. Sources may be disabled for an offline scenario. intervalSeconds is wall-clock acquisition cadence (60–86400); retentionHours is wall-clock evidence retention (1–168). Coordinates/bounds use longitude then latitude.",
      liveChanges: "world.situation-monitor.configuration.replace validates an expected revision before replacing Run configuration; source refresh is an explicit bounded network command. Ordinary records/status/config reads use retained evidence and do not fetch. Source publication/observation/validity times and retrieval/freshness wall time remain distinct from simulation time.",
      needsArranging: "Editing the scene's arrangement takes effect when it begins again. Existing Run source edits use configuration.replace and persist separately; a restore resumes saved configuration/evidence, not the original authored source list.",
    },
    itemTypes: [], configFields: [],
  },
}
