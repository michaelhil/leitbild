// ============================================================================
// Tools about tools and Skills.
//
// test_tool: Runs a registered tool with sample input.
// list_skills: Lists all loaded skills with their bundled tools.
//
// No tool writes program code: code reaches a server only by a release.
// ============================================================================

import type { Tool, ToolRegistry } from '../../core/types/tool.ts'
import type { SkillStore } from '../../skills/loader.ts'

export const createTestToolTool = (
  registry: ToolRegistry,
): Tool => ({
  name: 'test_tool',
  description: 'Run a registered tool with sample input. Verifies a freshly-authored tool works.',
  returns: 'The tool\'s result — either { success: true, data: ... } or { success: false, error: "..." }.',
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      input: { type: 'object' },
    },
    required: ['name', 'input'],
  },
  execute: async (params, context) => {
    const name = params.name as string
    const input = params.input as Record<string, unknown>

    if (!name) return { success: false, error: 'name is required' }

    const tool = registry.get(name)
    if (!tool) return { success: false, error: `Tool "${name}" not found in registry` }

    try {
      return await tool.execute(input ?? {}, context)
    } catch (err) {
      return { success: false, error: `Tool threw: ${err instanceof Error ? err.message : String(err)}` }
    }
  },
})

export const createListSkillsTool = (store: SkillStore): Tool => ({
  name: 'list_skills',
  description: 'List loaded skills with their descriptions and bundled tools.',
  returns: 'Array of skill objects with name, description, and tools.',
  parameters: {},
  execute: async () => ({
    success: true,
    data: store.list().map(s => ({
      name: s.name,
      description: s.description,
      tools: s.tools,
    })),
  }),
})
