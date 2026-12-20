import { z } from 'zod'
import { moduleIdSchema, semanticVersionSchema } from './ids.ts'

const pluginTokenSchema = z.string()
  .min(1)
  .max(128)
  .regex(/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/)

export const pluginContributionDescriptorSchema = z.object({
  kind: pluginTokenSchema,
  id: pluginTokenSchema.optional(),
}).strict()

export const pluginDependencySchema = z.object({
  id: pluginTokenSchema,
  versionRange: z.string().min(1),
}).strict()

export const pluginDescriptorSchema = z.object({
  schemaVersion: semanticVersionSchema,
  id: pluginTokenSchema,
  moduleId: moduleIdSchema,
  version: semanticVersionSchema,
  name: z.string().min(1).max(256),
  description: z.string().min(1).max(2048).optional(),
  platformVersionRange: z.string().min(1),
  dependencies: z.array(pluginDependencySchema).default([]),
  contributions: z.array(pluginContributionDescriptorSchema).min(1),
}).strict().superRefine((descriptor, ctx) => {
  const dependencyIds = new Set<string>()
  descriptor.dependencies.forEach((dependency, index) => {
    if (dependency.id === descriptor.id) {
      ctx.addIssue({ code: 'custom', path: ['dependencies', index, 'id'], message: 'plugin cannot depend on itself' })
    }
    if (dependencyIds.has(dependency.id)) {
      ctx.addIssue({ code: 'custom', path: ['dependencies', index, 'id'], message: `duplicate dependency: ${dependency.id}` })
    }
    dependencyIds.add(dependency.id)
  })

  const contributionKeys = new Set<string>()
  descriptor.contributions.forEach((contribution, index) => {
    const key = `${contribution.kind}:${contribution.id ?? ''}`
    if (contributionKeys.has(key)) {
      ctx.addIssue({ code: 'custom', path: ['contributions', index], message: `duplicate contribution: ${key}` })
    }
    contributionKeys.add(key)
  })
})
export type PluginDescriptor = z.infer<typeof pluginDescriptorSchema>
