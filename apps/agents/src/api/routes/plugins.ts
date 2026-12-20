// ============================================================================
// Plugins admin routes — install / update / uninstall / list plugins from GitHub.
//
// GET    /plugins                 list installed plugins + their registered
//                                   tool/skill keys
// POST   /plugins/install         body: { source: string }
// POST   /plugins/update/:id      git pull + re-register
// DELETE /plugins/:id             unregister + delete
//
// All mutations emit a `plugins_changed` WS broadcast so open UIs refresh.
// Heavy lifting lives in the deployment plugin Manager. REST and Agent tools
// are independent thin adapters over that same domain service.
// ============================================================================

import { json, errorResponse, parseBody } from './helpers.ts'
import type { RouteEntry } from './types.ts'
import type { PluginManagerResult } from '../../plugins/manager.ts'

const responseFor = (result: PluginManagerResult): Response => {
  if (!result.success) return errorResponse(result.error ?? 'operation failed', 400)
  return json(result.data ?? {})
}

export const pluginsRoutes: RouteEntry[] = [
  {
    method: 'GET',
    pattern: /^\/plugins$/,
    handler: async (_req, _match, { pluginManager }) => responseFor(await pluginManager.list()),
  },
  {
    // Browse view — plugin registry merged with installed flag. Powers the
    // "Available plugins" section of the plugins modal. Cached 5 min server-side.
    method: 'GET',
    pattern: /^\/plugins\/registry$/,
    handler: async (_req, _match, { pluginManager }) => responseFor(await pluginManager.listAvailable()),
  },
  {
    method: 'POST',
    pattern: /^\/plugins\/install$/,
    changesForEverybody: true,
    handler: async (req, _match, { pluginManager }) => {
      const body = await parseBody(req)
      if (typeof body.source !== 'string' || !body.source.trim()) {
        return errorResponse('source is required')
      }
      return responseFor(await pluginManager.install(body.source.trim()))
    },
  },
  {
    method: 'POST',
    pattern: /^\/plugins\/update\/([^/]+)$/,
    changesForEverybody: true,
    handler: async (_req, match, { pluginManager }) => {
      const id = decodeURIComponent(match[1] ?? '')
      return responseFor(await pluginManager.update(id))
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/plugins\/([^/]+)$/,
    changesForEverybody: true,
    handler: async (_req, match, { pluginManager }) => {
      const id = decodeURIComponent(match[1] ?? '')
      return responseFor(await pluginManager.uninstall(id))
    },
  },
]
