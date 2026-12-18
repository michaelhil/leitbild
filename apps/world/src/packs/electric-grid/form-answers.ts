// What the grid plugin answers about the grids of a scene (packages/components, Plugin): the schema it checks a grid's
// settings with (the operating point it starts at and what is set otherwise of it, and its automation), which its words and
// the shapes describe gives are read from (core/scenes/words.ts), and what a grid can be told. All of it is read from its
// catalog, its scenario support and its commands; nothing is written down twice.
import type { Plugin } from '@shared/components'
import { z } from 'zod'
import type { PackRole } from '../../core/packs/protocol.ts'
import { commandsOf } from '../../core/scenes/words.ts'
import { electricGridCommandCapabilities } from './commands/index.ts'
import { gridStartOverridesSchema } from './config.ts'
import { electricGridDefinitionCatalog } from './definition-refs.ts'
import { electricGridPackId } from './model.ts'

/** The role of a grid. */
export const GRID = 'power-grid'

/** A catalog entry as a scene names it, without the plugin's name. */
const named = (entries: ReadonlyArray<{ readonly id: string }>) => z.enum(entries.map(entry => entry.id.slice(electricGridPackId.length + 1)))

/** The role it plays, with the schema it checks a grid with. */
export const electricGridPlays: Readonly<Record<string, PackRole>> = {
  [GRID]: {
    as: 'grid',
    settings: z.object({
      start: named(electricGridDefinitionCatalog.operatingPoints).describe('Operating point it starts at'),
      'start-overrides': gridStartOverridesSchema.optional().describe('Values of the operating point it starts at, set otherwise'),
      automation: named(electricGridDefinitionCatalog.automations).describe('Automation'),
    }).strict(),
  },
}
const gridTells = commandsOf(electricGridCommandCapabilities, electricGridPackId).filter(c => c.input.includes('gridId')).map(c => c.name)

/** The grid plugin's other answers (WorldPack.answers). */
export const electricGridAnswers: Omit<Plugin, 'id' | 'plays' | 'words' | 'conditions'> = {
  tells: (_, roles) => roles.includes(GRID) ? gridTells : undefined,
}
