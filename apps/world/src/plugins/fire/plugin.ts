import { z } from 'zod'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { commandsOf } from '../../core/scenes/words.ts'
import { fireCapabilities } from '../../engines/fire/laws/capabilities.ts'
import { FIRE_KINDS, firePluginId } from '../../engines/fire/laws/model.ts'
import { fireRecordingProfiles } from './recording.ts'
import { firePluginView } from './ui-plugin.ts'
import { UNIT_KINDS } from '../../engines/fire/laws/units.ts'

export const firePlugin: WorldPlugin = {
  ...firePluginView,
  inspectionReferences: () => [],
  sceneConfigSchema: z.object({}).strict(),
  // It has no things of its own: a scene's events tell it to light a fire.
  answers: { pluginTells: commandsOf(fireCapabilities, firePluginId).map(command => command.name) },
  scene: {
    validateInitialObjects: (_objects, _config, _at, sides) => {
      if (sides.length > 0) throw new Error('a scene with sides has no fire: every side would see the same report, whatever it can see')
    },
  },
  // No fire burns when a scene begins, so it begins with no series.
  recording: { profiles: fireRecordingProfiles, estimateSeries: () => 0 },
  guide: {
    beforeStart: `A fire is lit by an event that tells the plugin fire to ignite, with at (longitude, then latitude), call (the id of the call it belongs to) and kind (${FIRE_KINDS.join(', ')}; with nothing the call is a false alarm, and the first unit there reports that nothing was found); burningForS says how long it has burnt already, since its call must be there before it can be lit; growth, peakKW and energyMJ may be given, and are otherwise drawn within a fifth of the kind's own; hydrantLPerMin says what a hydrant at the place gives, and without it there is none. One fire a call. The units that stand at the call fight it, by the name of their unit type: one whose name is or ends in ${Object.keys(UNIT_KINDS).join(' or ')} brings water, any other brings none. Not in a scene with sides or roles. records.fire with the profile truth keeps the fire's own numbers.`,
    liveChanges: 'ignite lights a fire while the scene plays. Nothing else is told to a fire: it is fought by sending units to its call, and it is out, or burnt out, when its law says so.',
    needsArranging: 'What burns, where and for which call is said when the fire is lit and cannot be changed after. A restored scene goes on with its fires as they were.',
    judging: 'Judge a play by what fire recorded with the profile truth (world.scene.history-series.list and history-samples.read): once a second the heat release, energy burnt, burning area, water flowing, water left and stage of every fire, each event of it (lit, water on, tank empty, held, out, flared, burnt out) and the numbers it was made with; the map shows only what a unit at the call last reported.',
  },
  knowledge: { wikiRefs: [{ name: 'Fire', url: '/wiki?path=world%2Fplugins%2Ffire%2Findex.md' }] },
}
