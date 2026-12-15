import { json, errorResponse, parseBody } from './helpers.ts'
import type { RouteEntry } from './types.ts'
import type { AgentsWorkspaceRuntime } from '../../workspace-runtime.ts'
import { parseOllamaConfigPatch, type OllamaGateway } from '../../llm/gateway.ts'

// Guard: all /ollama/* routes need Ollama to be a configured provider.
// When Ollama is excluded from the router, these endpoints return 503.
const requireOllama = (system: AgentsWorkspaceRuntime): OllamaGateway | Response => {
  if (!system.ollama) {
    return errorResponse('Ollama is not a configured provider in this deployment', 503)
  }
  return system.ollama
}

export const ollamaRoutes: RouteEntry[] = [
  {
    method: 'GET',
    pattern: /^\/ollama\/health$/,
    handler: (_req, _match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      return json(gw.getHealth())
    },
  },
  {
    method: 'GET',
    pattern: /^\/ollama\/metrics$/,
    handler: (_req, _match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      return json(gw.getMetrics())
    },
  },
  {
    method: 'GET',
    pattern: /^\/ollama\/models$/,
    handler: async (_req, _match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      const health = gw.getHealth()
      return json({
        loaded: health.loadedModels,
        available: health.availableModels,
      })
    },
  },
  {
    method: 'POST',
    pattern: /^\/ollama\/models\/([^/]+)\/load$/,
    changesForEverybody: true,
    handler: async (_req, match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      const name = decodeURIComponent(match[1] ?? '')
      if (!name) return errorResponse('Model name required')
      try {
        await gw.loadModel(name)
        return json({ loaded: true, model: name })
      } catch (err) {
        return errorResponse(`Failed to load model: ${err instanceof Error ? err.message : err}`, 502)
      }
    },
  },
  {
    method: 'POST',
    pattern: /^\/ollama\/models\/([^/]+)\/unload$/,
    changesForEverybody: true,
    handler: async (_req, match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      const name = decodeURIComponent(match[1] ?? '')
      if (!name) return errorResponse('Model name required')
      try {
        await gw.unloadModel(name)
        return json({ unloaded: true, model: name })
      } catch (err) {
        return errorResponse(`Failed to unload model: ${err instanceof Error ? err.message : err}`, 502)
      }
    },
  },
  {
    method: 'POST',
    pattern: /^\/ollama\/reset-circuit$/,
    changesForEverybody: true,
    handler: (_req, _match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      gw.resetCircuitBreaker()
      return json({ reset: true, health: gw.getHealth() })
    },
  },
  {
    method: 'GET',
    pattern: /^\/ollama\/config$/,
    handler: (_req, _match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      return json(gw.getConfig())
    },
  },
  {
    method: 'PUT',
    pattern: /^\/ollama\/config$/,
    changesForEverybody: true,
    handler: async (req, _match, { system }) => {
      const gw = requireOllama(system); if (gw instanceof Response) return gw
      gw.updateConfig(parseOllamaConfigPatch(await parseBody(req)))
      return json(gw.getConfig())
    },
  },
]
