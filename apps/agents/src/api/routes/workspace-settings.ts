import { json } from './helpers.ts'
import type { RouteEntry } from './types.ts'

export const workspaceSettingsRoutes: RouteEntry[] = [
  {
    method: 'GET',
    pattern: /^\/settings$/,
    handler: (_req, _match, { system }) => json({
      workspacePrompt: system.settings.getPrompt(),
      responseFormat: system.settings.getResponseFormat(),
    }),
  },
]
