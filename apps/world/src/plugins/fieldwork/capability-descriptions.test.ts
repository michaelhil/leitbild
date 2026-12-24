import { describe, expect, test } from 'bun:test'
import { capabilityJsonSchema, isPublicCapability } from '../../simulation/capabilities.ts'
import { fieldworkCapabilities, fieldworkGuidance } from './capabilities.ts'
import { fieldworkPlugin } from './plugin.ts'

/**
 * The Fieldwork Capability surface an agent reads: twenty-four Capabilities, each
 * public one described in at most 600 characters with an example, every
 * input field described, search terms set, and one line of plugin guidance.
 * The planning projection is World core's system read, not an agent's.
 */

type JsonSchema = { readonly description?: string; readonly properties?: Readonly<Record<string, JsonSchema>>; readonly items?: JsonSchema; readonly anyOf?: ReadonlyArray<JsonSchema>; readonly oneOf?: ReadonlyArray<JsonSchema> }

/** A GeoJSON point is core's wire value, described as a whole where a field takes one. */
const isPoint = (schema: JsonSchema): boolean => Object.keys(schema.properties ?? {}).sort().join() === 'coordinates,type'

/** Every object property under a schema, by path, with whether it carries a description. */
const fields = (schema: JsonSchema, path: string): Array<readonly [string, boolean]> => isPoint(schema) ? [] : [
  ...Object.entries(schema.properties ?? {}).flatMap(([key, value]) => [[`${path}.${key}`, typeof value.description === 'string' && value.description.length > 0] as const, ...fields(value, `${path}.${key}`)]),
  ...(schema.items === undefined ? [] : fields(schema.items, `${path}[]`)),
  ...[...schema.anyOf ?? [], ...schema.oneOf ?? []].flatMap(member => fields(member, path)),
]

describe('Fieldwork Capability descriptions', () => {
  test('twenty-four Capabilities: eight queries, sixteen commands, none of the cut ids', () => {
    expect(fieldworkCapabilities).toHaveLength(24)
    expect(fieldworkCapabilities.filter(capability => capability.kind === 'query')).toHaveLength(8)
    const ids = fieldworkCapabilities.map(capability => capability.id)
    // Driving by hand, and the desk's report that a person was shown a call's advice, are no step of a scene and no command of an AI agent.
    const byHand = fieldworkCapabilities.filter(capability => capability.kind === 'command' && capability.schedulable !== true)
    expect(byHand.map(capability => [capability.id, capability.withheldFromAgents?.({})])).toEqual([['world.fieldwork.task.advice.shown', true], ['world.fieldwork.unit.place', true]])
    for (const cut of ['send', 'queue', 'step.remove', 'resume', 'clear', 'hold', 'plan.reorder']) expect(ids).not.toContain(`world.fieldwork.unit.${cut}`)
  })

  for (const capability of fieldworkCapabilities.filter(isPublicCapability)) {
    test(`${capability.id}: at most 600 characters with an example, search terms, every input field described`, () => {
      expect(capability.description.length).toBeLessThanOrEqual(600)
      expect(capability.description).toContain('Example')
      expect(capability.searchTerms?.length ?? 0).toBeGreaterThan(0)
      const undescribed = fields(capabilityJsonSchema(capability.input) as JsonSchema, 'input').filter(([, described]) => !described).map(([path]) => path)
      expect(undescribed).toEqual([])
    })
  }

  test('the plugin guidance fits one line and names the three-call recipe', () => {
    expect(fieldworkGuidance.length).toBeLessThanOrEqual(200)
    expect(fieldworkPlugin.knowledge?.guidance).toBe(fieldworkGuidance)
    for (const id of ['world.fieldwork.situation', 'world.fieldwork.recommend', 'world.fieldwork.unit.order']) expect(fieldworkGuidance).toContain(id)
  })
})
