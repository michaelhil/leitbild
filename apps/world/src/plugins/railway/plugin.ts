import { join } from 'node:path'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { commandsOf } from '../../core/scenes/words.ts'
import { AT_THE_CONTROLS, railwayCapabilities } from './capabilities.ts'
import { LINE, railwayPluginId, TRAIN, trainDataOf } from './model.ts'
import { railwayRecordingProfiles, SERIES_A_TRAIN } from './recording.ts'
import { railwayPlays, railwaySceneSupport } from './scene.ts'
import { railwayPluginView } from './ui-plugin.ts'
import { z } from 'zod'

const commands = commandsOf(railwayCapabilities, railwayPluginId).filter(c => !AT_THE_CONTROLS.has(c.name))

export const railwayPlugin: WorldPlugin = {
  ...railwayPluginView,
  inspectionReferences: () => [],
  sceneConfigSchema: z.object({}).strict(),
  components: [join(import.meta.dir, 'railway-library')],
  plays: railwayPlays,
  answers: { tells: (_, roles) => roles.includes(TRAIN) ? commands.filter(c => c.input.includes('train')).map(c => c.name) : roles.includes(LINE) ? commands.filter(c => !c.input.includes('train')).map(c => c.name) : undefined },
  scene: railwaySceneSupport,
  recording: { profiles: railwayRecordingProfiles, estimateSeries: objects => objects.filter(object => trainDataOf(object) !== undefined).length * SERIES_A_TRAIN },
  guide: {
    beforeStart: 'A railway is one part of railway-line, with line, and after it the trains, each with direction (down is away from the capital), from (the track it begins on), and driver: hand for one a person drives, automatic otherwise. comes is when it comes onto the line, ready the earliest and latest second it is ready to leave, drawn anew for each run, timetable when it is due where. world.railway.line lists tracks, signals and routes of a scene that plays. Signals and sections are placed by rule, not as in reality.',
    liveChanges: 'Tell the line to set or take back routes and to close or reopen sections, and an automatic train to depart or hold. Only the person in a seat gives its orders; an agent may direct while the dispatcher\'s seat is empty and never holds a handle.',
    needsArranging: 'Changing the line, a train, where it begins or its timetable takes effect when the scene begins again. A restored scene goes on with its trains, routes and people where they were.',
    judging: 'Read world.railway.record for who did what and when, with every refusal and incident, and world.railway.dispatcher for how the line stands and when trains are expected.',
  },
  knowledge: { wikiRefs: [{ name: 'Railway', url: '/wiki?path=world%2Fplugins%2Frailway%2Findex.md' }] },
}
