// What the grid plugin answers about the grids of a scene (packages/components, Plugin): the words it adds to a grid (the
// operating point it starts at and what is set otherwise of it, and its automation) and what a grid can be told. All of it
// is read from its catalog and its commands; nothing is written down twice.
import type { Offered, Plugin } from '@shared/components'
import { commandsOf, wordsOf } from '../../core/scenes/words.ts'
import { electricGridCommandCapabilities } from './commands/index.ts'
import { electricGridDefinitionCatalog } from './definition-refs.ts'
import { electricGridPackId } from './model.ts'
import { electricGridScenarioItemSchema } from './scenario.ts'

/** The role of a grid. */
export const GRID = 'power-grid'

/** A catalog entry as a scene names it, without the plugin's name. */
const named = (entries: ReadonlyArray<{ readonly id: string }>) => entries.map(entry => entry.id.slice(electricGridPackId.length + 1))
const gridWords: Readonly<Record<string, Offered>> = {
  ...wordsOf(electricGridScenarioItemSchema, ['pack', 'type', 'id', 'label', 'location', 'model', 'operatingPoint', 'automation']),
  start: { values: named(electricGridDefinitionCatalog.operatingPoints), label: 'Operating point it starts at' },
  'start-overrides': { holds: 'table', label: 'Values of the operating point it starts at, set otherwise' },
  automation: { values: named(electricGridDefinitionCatalog.automations), label: 'Automation' },
}
const gridTells = commandsOf(electricGridCommandCapabilities, electricGridPackId).filter(c => c.input.includes('gridId')).map(c => c.name)

/** The grid plugin's answers (WorldPack.answers). */
export const electricGridAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: (_, roles) => roles.includes(GRID) ? gridWords : undefined,
  tells: (_, roles) => roles.includes(GRID) ? gridTells : undefined,
}
