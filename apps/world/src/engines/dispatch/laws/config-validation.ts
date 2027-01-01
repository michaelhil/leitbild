import { unitCapabilities } from './config-components.ts'
import type { ConfigCheck, ConfigIssue } from './config-issues.ts'
import { consistentProperties, satisfiableRequirements } from './config-properties.ts'
import { catalogueIcons, hostilityPairs, knownReferences, packagesKeepNeedsHidden, uniqueIds } from './config-references.ts'
import { fieldworkConfigShapeSchema, type FieldworkConfig } from './config-schema.ts'
import { refusal } from './refusal.ts'

const checks: ReadonlyArray<ConfigCheck> = [
  uniqueIds,
  knownReferences,
  packagesKeepNeedsHidden,
  consistentProperties,
  satisfiableRequirements,
  unitCapabilities,
  catalogueIcons,
  hostilityPairs,
]

/**
 * Every issue of a structurally valid configuration, each at its path. These
 * checks need nothing but the configuration; checks against a scene's roles
 * and sides take that context and report the same `ConfigIssue`s.
 */
export const validateFieldworkConfig = (config: FieldworkConfig): ReadonlyArray<ConfigIssue> => checks.flatMap(check => check(config))

/** The Fieldwork plugin Selection config parser: strict structure, then every semantic refusal as `<code>: <message>` at its path. */
export const fieldworkConfigSchema = fieldworkConfigShapeSchema.superRefine((config, context) => {
  for (const found of validateFieldworkConfig(config)) context.addIssue({ code: 'custom', path: [...found.path], message: refusal(found.code, found.message), params: { code: found.code } })
})
