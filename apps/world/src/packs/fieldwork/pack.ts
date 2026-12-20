import { fieldworkInspectionReferences } from './inspection.ts'
import type { WorldPack } from '../../core/packs/protocol.ts'
import { fieldworkGuidance } from './capabilities.ts'
import { fieldworkConfigSchema } from './config-validation.ts'
import { fieldworkScenarioRoles } from './groups.ts'
import { fieldworkAnswers, fieldworkConditions, fieldworkPlays } from './form-answers.ts'
import { dispatchLibraryRoot } from './library.ts'
import { validateFieldworkScenarioConfig } from './scenario-config.ts'
import { fieldworkScenarioSupport } from './scenario.ts'
import { fieldworkPackView } from './ui-pack.ts'

/**
 * The Fieldwork World Pack, registered with its runtime adapter in the World
 * application assembly beside the other road Pack, on the same routing.
 *
 * It is role-aware: in a Run that declares sides every object it writes
 * carries its side, or `public` for a public type; its queries and refusals
 * answer within the viewer core stamps; a public object holds counts only;
 * a command id stays on objects its caller's view holds; and it emits no
 * realtime messages. In a Scenario with sides each declared group becomes
 * an operator role (`groups.ts`); without sides a Run is open.
 *
 * One link to another Pack, through what that Pack publishes: with the
 * Weather Pack in the Run road units move at the pace the weather at their
 * position allows (`interactions/road-weather.ts`, read by the runtime).
 */
export const fieldworkPack: WorldPack = {
  inspectionReferences: fieldworkInspectionReferences,
  ...fieldworkPackView,
  scenarioConfigSchema: fieldworkConfigSchema,
  components: [dispatchLibraryRoot],
  // Its units are things of the dispatch library's base, its calls, groups and kinds of load things of those components.
  plays: fieldworkPlays,
  conditions: fieldworkConditions,
  answers: fieldworkAnswers,
  guide: {
    beforeStart: "A unit is a part of a type of the dispatch library, each made from its base \"dispatch-unit\": choose the type and set only what differs from it. A type the library does not hold is a kept setting (types) whose is is \"dispatch-unit\" and which sets every value a unit needs; icon, tags and public have no default, so set them on every type whose library type leaves them unstated. Each number is a plain number in the unit its word names. A call is a part of call, or of a kept setting made from it; its priority is one of the scene's priorities (a condition, the most urgent first) and its loads count kinds of load, parts of load-class. A unit that carries sets carry-classes, the kinds of load it takes. A group is a part of group; once a scene has one, every unit that is not public sets group, { to: \"<group>\" }, and in a scene with sides a group's side agrees with its units'. A unit that does not move and accepts load is a site.",
    liveChanges: "While the scene plays, tell a unit (to) or the plugin (by: fieldwork) its commands: give units plans (unit.order), remove a stop, undo an order, return a unit to its base, adjust a unit's values (by property id), create and close calls and open or close sites; world.fieldwork.situation shows what is happening. A scene that declares no roles or sides is open: any caller, an AI agent among them, commands every unit. A scene that declares roles refuses AI callers.",
    needsArranging: "Changing a unit's or a call's type, the priorities, the groups, sides or roles changes the scene's arrangement and takes effect when it begins again; commands while it plays do not change them.",
  },
  knowledge: { wikiRefs: [{ name: 'Fieldwork knowledge', url: '/wiki?path=world%2Fpacks%2Ffieldwork%2Findex.md' }], guidance: fieldworkGuidance },
  roleAware: true,
  validateScenarioConfig: validateFieldworkScenarioConfig,
  scenarioRoles: fieldworkScenarioRoles,
  scenario: fieldworkScenarioSupport,
}
