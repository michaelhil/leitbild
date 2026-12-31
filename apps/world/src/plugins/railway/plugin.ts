import { join } from 'node:path'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { commandsOf } from '../../core/scenes/words.ts'
import { AT_THE_CONTROLS, railwayCapabilities } from './capabilities.ts'
import { LINE, railwayPluginId, TRAIN, trainDataOf } from '../../engines/rail/laws/model.ts'
import { railwayRecordingProfiles, SERIES_A_TRAIN } from './recording.ts'
import { publishedLines } from './line/published.ts'
import { createRailwaySceneSupport, railwayPlays } from './scene.ts'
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
  scene: createRailwaySceneSupport(publishedLines),
  recording: { profiles: railwayRecordingProfiles, estimateSeries: objects => objects.filter(object => trainDataOf(object) !== undefined).length * SERIES_A_TRAIN },
  guide: {
    beforeStart: `A railway is one part of railway-line and after it the trains. The line is either line, one that is ready with passing tracks, or trip: from one station of Norway to another by their names, such as Oslo S and Halden, on the tracks a train would take. A trip is refused, with the reason, where the rails do not join, or where its two ends lie too close together for a signal between them. A trip has only those tracks: its trains all run down, and none can pass another. Where the rails lead on only the other way, the trains change ends at a station, which the line's description names: an automatic one by itself in about three minutes, one driven by hand when its driver orders it. That station stands twice in the line, and a timetable names the first, where the train comes in. For somebody who wants to be on a train somewhere, take a trip and one train on-the-way past its first station. Each train has direction (down is away from the capital, or along the trip), from (the track it begins on) or on-the-way (the station it has passed last), and driver: hand for one a person drives, automatic otherwise. comes is when it comes onto the line, ready the earliest and latest second it is ready to leave, drawn anew for each run, timetable the stations on its way in order, each with at, when it is due there, or stands, how many seconds it stops there (60 for an ordinary stop), or both; a station without stands is run through, and the last one is where its run ends. Without a timetable a train runs through every station: for an ordinary journey give it the larger stations with stands. Where stations lie too close together for signals of their own, some of them are halts, where trains stop all the same: a timetable names them in the same way. world.railway.line lists stations, halts, tracks, signals and routes of a scene that plays. Signals and sections are placed by rule, not as in reality.`,
    liveChanges: 'Tell the line to set or take back routes and to close or reopen sections, and an automatic train to depart or hold. Only the person in a seat gives its orders; an agent may direct while the dispatcher\'s seat is empty and never holds a handle.',
    needsArranging: 'Changing the line, a train, where it begins or its timetable takes effect when the scene begins again. A restored scene goes on with its trains, routes and people where they were.',
    judging: 'Read world.railway.record for who did what and when, with every stop at a station and every refusal and incident, world.railway.dispatcher for how the line stands and when trains are expected, and world.railway.driver, with the id of a train as train, for where that train is, how fast it runs and may run, and where it stops next.',
  },
  knowledge: { wikiRefs: [{ name: 'Railway', url: '/wiki?path=world%2Fplugins%2Frailway%2Findex.md' }] },
}
