// What the grid plugin answers about the grids of a scene (packages/components, Plugin): the schema it checks a grid's
// settings with (the operating point it starts at and what is set otherwise of it, and its automation), which its words and
// the shapes describe gives are read from (core/scenes/words.ts), and what a grid can be told. All of it is read from its
// catalog, its scene support and its commands; nothing is written down twice.
import { z } from 'zod'
import type { PluginAnswers, PluginRole } from '../../core/plugins/protocol.ts'
import { commandsOf } from '../../core/scenes/words.ts'
import { electricGridCommandCapabilities } from '../../engines/grid/laws/commands/index.ts'
import { gridStartOverridesSchema } from '../../engines/grid/laws/config.ts'
import { electricGridDefinitionCatalog } from '../../engines/grid/laws/definition-refs.ts'
import { electricGridPluginId } from '../../engines/grid/laws/model.ts'

/** The role of a grid. */
export const GRID = 'power-grid'

/** A catalog entry as a scene names it, without the plugin's name. */
const named = (entries: ReadonlyArray<{ readonly id: string }>) => z.enum(entries.map(entry => entry.id.slice(electricGridPluginId.length + 1)))

/** The role it plays, with the schema it checks a grid with. */
export const electricGridPlays: Readonly<Record<string, PluginRole>> = {
  [GRID]: {
    as: 'grid', at: true,
    settings: z.object({
      start: named(electricGridDefinitionCatalog.operatingPoints).describe('Operating point it starts at'),
      'start-overrides': gridStartOverridesSchema.optional().describe('Values of the operating point it starts at, set otherwise'),
      automation: named(electricGridDefinitionCatalog.automations).describe('Automation'),
    }).strict(),
  },
}
const gridTells = commandsOf(electricGridCommandCapabilities, electricGridPluginId).filter(c => c.input.includes('gridId')).map(c => c.name)

/** The grid plugin's other answers (WorldPlugin.answers). */
export const electricGridAnswers: PluginAnswers = {
  tells: (_, roles) => roles.includes(GRID) ? gridTells : undefined,
}
