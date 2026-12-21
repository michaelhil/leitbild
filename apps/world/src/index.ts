import { createWorldApplicationAssembly } from './app-assembly.ts'
import { builtinWorldStartup } from './builtin-startup.ts'
import { createGuidePromptEvidenceReader } from './core/guides/prompt-evidence.ts'
import { createServer } from './core/api/server.ts'
import { compileScene } from './core/scenes/compile.ts'
import { formGiven } from './core/scenes/components.ts'
import { createSceneStore } from './core/scenes/scene-store.ts'
import { createSceneRuntimeResolver } from './core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from './core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from './core/workspaces/runtime-registry.ts'
import { createConfiguredProcedureSourceService } from './procedure-sources.ts'
import { createRoutingAdapterFromEnv } from './routing/config.ts'
import { startSessionSweep } from './core/workspaces/session-sweep.ts'

const routing = createRoutingAdapterFromEnv()
const assembly = createWorldApplicationAssembly({ routing })
const worldPlugins = assembly.plugins
const sceneRuntimeResolver = createSceneRuntimeResolver({ plugins: worldPlugins })
// The bundled scenes as every Workspace stores them; the featured list and the screens name these revisions.
const { preparedScenes, featuredDefinitions } = builtinWorldStartup(worldPlugins)

const dataDir = process.env.LEITBILD_DATA_DIR ?? 'data'
const workspaceHostUrl = process.env.WORKSPACE_HOST_URL
if (workspaceHostUrl === undefined) {
  throw new Error('WORKSPACE_HOST_URL is required: World is entered through the Workspace Host')
}
const moduleState = createWorldModuleState({ dataDir })
const compile = (stored: Parameters<typeof compileScene>[0]) => compileScene(stored, worldPlugins, { routing })
const workspaces = createWorldWorkspaceRuntimeRegistry({
  dataDir,
  readGuidePromptEvidence: createGuidePromptEvidenceReader(workspaceHostUrl),
  moduleState,
  sceneRuntimeResolver,
  preparedScenes,
  compileScene: compile,
  runtimeAdapters: assembly.runtimeAdapters,
  workspaceCapabilities: worldPlugins.flatMap(plugin => plugin.workspaceCapabilities ?? []),
  procedureSourceService: createConfiguredProcedureSourceService({ dataDir }),
})

const server = createServer({
  workspaces, featuredDefinitions, workspaceHostUrl,
  sceneStore: createSceneStore({ dataDir, compileScene: compile, form: formGiven(worldPlugins), preparedScenes }),
})
const stopSessionSweep = startSessionSweep({ workspaces })

let shuttingDown = false
const shutdown = (): void => {
  if (shuttingDown) return
  shuttingDown = true
  stopSessionSweep()
  void server.stop().then(() => process.exit(0), error => {
    console.error('World shutdown failed:', error)
    process.exit(1)
  })
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

console.log(`Leitbild running at http://localhost:${server.port}`)
