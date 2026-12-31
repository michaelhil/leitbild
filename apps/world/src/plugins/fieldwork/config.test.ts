import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import atlas from '../../core/map-symbols/common.json'
import { isMapSymbol } from '../../core/map-symbols/catalog.ts'
import { builtinScene } from '../../scenes/definitions.ts'
import { fieldworkConfigShapeSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { fieldworkConfigSchema, validateFieldworkConfig } from '../../engines/dispatch/laws/config-validation.ts'
import combinations from './fixtures/combinations.config.json'
import refused from './fixtures/refused-configs.json'
import { compiledScene } from './fixtures/scene-harness.ts'
import { fieldworkPluginId } from '../../engines/dispatch/laws/ids.ts'
import { neutralLexicon, wordFor } from '../../engines/dispatch/laws/lexicon.ts'
import { configurationRefusalCodes, refusal, refusalCode } from '../../engines/dispatch/laws/refusal.ts'
import { capabilities, capabilityOf, hasCapability } from '../../engines/dispatch/laws/unit-capabilities.ts'

interface ExpectedIssue { readonly code: string; readonly path: ReadonlyArray<string | number> }
interface RefusedCase { readonly name: string; readonly config: unknown; readonly issues: ReadonlyArray<ExpectedIssue> }
const semanticCases: ReadonlyArray<RefusedCase> = refused.semantic
const structuralCases: ReadonlyArray<RefusedCase> = refused.structural

/** Fieldwork refusals are read back through the convention; structural issues keep Zod's own code. */
const issuesOf = (raw: unknown): ExpectedIssue[] => {
  const result = fieldworkConfigSchema.safeParse(raw)
  if (result.success) return []
  return result.error.issues.map(issue => ({ code: issue.code === 'custom' ? refusalCode(issue.message) : issue.code, path: issue.path.map(key => typeof key === 'symbol' ? String(key) : key) }))
}
const sorted = (issues: ReadonlyArray<ExpectedIssue>): string[] => issues.map(issue => JSON.stringify([issue.code, issue.path])).sort()
/** The configuration the shipped supply-run scene compiles to. */
const supplyRun = (await compiledScene(builtinScene('supply-run'))).pluginConfigs[fieldworkPluginId]

describe('Fieldwork configuration', () => {
  test('an empty configuration declares nothing and has a JSON Schema for authoring', () => {
    expect(fieldworkConfigSchema.parse({})).toEqual({ hostility: {}, lexicon: {}, loadClasses: [], unitTypes: [], taskTemplates: [], priorities: [], groups: [] })
    expect(z.toJSONSchema(fieldworkConfigSchema)).toMatchObject({ type: 'object', additionalProperties: false })
  })

  test('the supply-run configuration validates, with a payload floor on its requirement', () => {
    expect(issuesOf(supplyRun)).toEqual([])
    const config = fieldworkConfigSchema.parse(supplyRun)
    const [requirement] = config.taskTemplates.flatMap(template => template.requires)
    expect(requirement?.where).toEqual([{ property: 'payloadKg', atLeast: 500 }])
    const provider = config.unitTypes.find(type => capabilityOf(type, 'service')?.provides.includes(requirement!.provides))
    expect(provider?.properties).toEqual([{ id: 'payloadKg', label: 'Payload', kind: 'number', unit: 'kg', min: 0, max: 20000, default: 1000, show: true }])
    expect(provider).toMatchObject({ 'mobility-mode': 'road', 'speed-factor': 1, 'mobilize-time': 0 })
  })

  test('the supply-run icons are catalogue symbols the operational atlas has never drawn', () => {
    const config = fieldworkConfigSchema.parse(supplyRun)
    const icons = [...config.unitTypes, ...config.taskTemplates].map(entry => entry.icon)
    for (const icon of icons) {
      expect(isMapSymbol(icon)).toBe(true)
      expect(Object.keys(atlas)).not.toContain(icon)
    }
  })

  test('allowed combinations validate: an effector without a sensor, a sensor-only post and a targetable static object', () => {
    expect(issuesOf(combinations)).toEqual([])
    const types = fieldworkConfigSchema.parse(combinations).unitTypes.map(type => capabilities.filter(capability => hasCapability(type, capability)))
    expect(types.some(held => held.includes('effector') && !held.includes('sensor'))).toBe(true)
    expect(types.some(held => held.join() === 'sensor')).toBe(true)
    expect(types.some(held => held.includes('durability') && !held.includes('mobility') && !held.includes('receiving'))).toBe(true)
  })

  for (const entry of semanticCases) {
    test(`refuses ${entry.name}`, () => expect(sorted(issuesOf(entry.config))).toEqual(sorted(entry.issues)))
  }

  for (const entry of structuralCases) {
    test(`refuses the structure of ${entry.name}`, () => expect(sorted(issuesOf(entry.config))).toEqual(sorted(entry.issues)))
  }

  test('every configuration refusal code has a refused fixture', () => {
    const covered = new Set(semanticCases.flatMap(entry => entry.issues.map(issue => issue.code)))
    expect(configurationRefusalCodes.filter(code => !covered.has(code))).toEqual([])
  })

  test('the validator on its own reports exactly what the parser refuses, each with a worded reason', () => {
    for (const entry of semanticCases) {
      const found = validateFieldworkConfig(fieldworkConfigShapeSchema.parse(entry.config))
      expect(sorted(found)).toEqual(sorted(entry.issues))
      for (const issue of found) expect(issue.message.trim().length).toBeGreaterThan(0)
    }
  })

  test('refusals read `<code>: <message>` and nothing else parses as one', () => {
    expect(refusal('unknown_icon', 'Unknown icon "x"')).toBe('unknown_icon: Unknown icon "x"')
    expect(refusalCode('duplicate_id: Unit type "a" appears more than once')).toBe('duplicate_id')
    for (const reason of ['no_such_code: text', 'duplicate_id:', 'duplicate_id text', 'Duplicate ids']) expect(() => refusalCode(reason)).toThrow('Not a Fieldwork refusal')
  })

  test('an id is any name a scene may give; a side\'s and a property\'s stay within 64 characters, for the tracks and the planning facts called after them', () => {
    const group = (id: string, side: string) => ({ groups: [{ id, label: 'G', category: 'C', side }] })
    const property = (id: string) => ({ unitTypes: [{ id: 'carrier', label: 'Carrier', icon: 'flag', tags: [], public: false, 'mobility-mode': 'road', 'speed-factor': 1, 'mobilize-time': 0, properties: [{ id, label: 'P', kind: 'number', default: 1 }] }] })
    const long = 'a'.repeat(64)
    for (const config of [group('north:g.1', 'side:a.1'), group('g'.repeat(128), long), property('p:1.a'), property(long)]) expect(issuesOf(config)).toEqual([])
    expect(issuesOf(group('g', `${long}a`))).toEqual([{ code: 'too_big', path: ['groups', 0, 'side'] }])
    expect(issuesOf(property(`${long}a`))).toEqual([{ code: 'too_big', path: ['unitTypes', 0, 'properties', 0, 'id'] }])
  })

  test('the unknown icon reason points to the map symbol catalogue', () => {
    const result = fieldworkConfigSchema.safeParse({ priorities: [{ id: 'p', label: 'Routine', code: 'P' }], taskTemplates: [{ id: 'job', label: 'Job', icon: 'nor-this-one' }] })
    expect(result.error?.issues[0]?.message).toBe('unknown_icon: Unknown icon "nor-this-one"; discover names with world.map.symbols')
  })
})

describe('Fieldwork priorities', () => {
  test('priorities are declared highest first, with an optional response target, and a template names one', () => {
    const config = fieldworkConfigSchema.parse({
      priorities: [{ id: 'p1', label: 'Emergency', code: 'P1', responseTargetS: 480 }, { id: 'p2', label: 'Routine', code: 'P2' }],
      taskTemplates: [{ id: 'job', label: 'Job', icon: 'flag', priority: 'p1' }, { id: 'chore', label: 'Chore', icon: 'flag' }],
    })
    expect(config.priorities.map(priority => [priority.code, priority.responseTargetS])).toEqual([['P1', 480], ['P2', undefined]])
    expect(config.taskTemplates.map(template => template.priority)).toEqual(['p1', undefined])
  })

  test('a load class carries no priority and the configuration has no authority section', () => {
    expect(fieldworkConfigSchema.safeParse({ loadClasses: [{ id: 'l', label: 'L', code: 'L', noun: { one: 'item', other: 'items' }, priority: 'p1' }] }).success).toBe(false)
    expect(fieldworkConfigSchema.safeParse({ authority: [] }).success).toBe(false)
  })

  test('a type that does not move is a site; a public place and a combat object are allowed', () => {
    expect(issuesOf({
      loadClasses: [{ id: 'l', label: 'L', code: 'L', noun: { one: 'item', other: 'items' } }],
      unitTypes: [{ id: 'site', label: 'Site', icon: 'house-plus', tags: [], public: false, accepts: ['l'], slots: 1, 'handover-time': 0, accepting: true }],
    })).toEqual([])
    expect(issuesOf({ unitTypes: [{ id: 'place', label: 'Place', icon: 'flag', tags: [], public: true }] })).toEqual([])
  })
})

describe('Fieldwork wording', () => {
  test('a unit type word wins over the configuration word, which wins over the neutral word', () => {
    const config = fieldworkConfigSchema.parse(combinations)
    const [ownWords] = config.unitTypes.flatMap(type => type.lexicon === undefined ? [] : [type.lexicon])
    expect(wordFor({}, 'calls')).toBe(neutralLexicon.calls)
    expect(wordFor({}, 'send')).toBe('Dispatch')
    expect(wordFor(config.lexicon, 'tracks')).toBe('Sightings')
    expect(wordFor(config.lexicon, 'on-task', ownWords)).toBe('Screening')
    expect(wordFor(config.lexicon, 'returning', ownWords)).toBe(neutralLexicon.returning)
  })
})
