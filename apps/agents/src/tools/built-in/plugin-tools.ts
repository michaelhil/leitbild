import type { Tool } from '../../core/types/tool.ts'
import type { PluginManager } from '../../plugins/manager.ts'

/** Agent-facing adapters over the deployment plugin Manager. */
export const createPluginTools = (manager: PluginManager): ReadonlyArray<Tool> => [
  {
    name: 'install_plugin',
    description: 'Installs an Agent plugin from the registry, a user/repo shorthand, or a git URL.',
    usage: 'Bring reviewed domain-specific tools, skills, scripts, or data into the deployment.',
    returns: 'The plugin id, registered contributions, and validated manifest.',
    parameters: {
      type: 'object',
      properties: { source: { type: 'string', description: 'Registry name, user/repo shorthand, or full git URL' } },
      required: ['source'],
    },
    execute: params => manager.install(typeof params.source === 'string' ? params.source : ''),
  },
  {
    name: 'update_plugin',
    description: 'Updates an installed Agent plugin and reloads its contributions.',
    returns: 'The plugin id and refreshed contribution inventory.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Plugin id' } },
      required: ['id'],
    },
    execute: params => manager.update(typeof params.id === 'string' ? params.id : ''),
  },
  {
    name: 'uninstall_plugin',
    description: 'Uninstalls an Agent plugin and removes it from every Room.',
    returns: 'The plugin id, removed contributions, and scrubbed Rooms.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Plugin id' } },
      required: ['id'],
    },
    execute: params => manager.uninstall(typeof params.id === 'string' ? params.id : ''),
  },
  {
    name: 'list_plugins',
    description: 'Lists installed and bundled Agent plugins with their discovered contributions.',
    returns: 'Agent plugin descriptors and tool, skill, wiki, and UI contributions.',
    parameters: { type: 'object', properties: {} },
    execute: () => manager.list(),
  },
  {
    name: 'list_available_plugins',
    description: 'Lists Agent plugins available from configured registries and whether each is installed.',
    returns: 'Registry entries with canonical names, sources, descriptions, and installation state.',
    parameters: { type: 'object', properties: {} },
    execute: () => manager.listAvailable(),
  },
]
