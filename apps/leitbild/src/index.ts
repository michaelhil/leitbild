import { resolve } from 'node:path'
import { z } from 'zod'
import {
  moduleRegistrationSchema,
} from '@leitbild/contracts'
import { createWorkspaceHost } from './host.ts'
import { switchedOnBy } from './letting-in/switched-on.ts'
import { createModuleGateway } from './module-gateway.ts'
import { keepReservedWorkspace } from './reserved-workspace.ts'
import { createWorkspaceHostServer } from './server.ts'
import { createWorkspaceStore } from './store.ts'

const parseEnvironmentJson = <T>(key: string, schema: z.ZodType<T>, fallback: T): T => {
  const raw = process.env[key]
  if (raw === undefined) return fallback
  let value: unknown
  try {
    value = JSON.parse(raw) as unknown
  } catch (error) {
    throw new Error(`${key} must be valid JSON`, { cause: error })
  }
  return schema.parse(value)
}

const registrations = parseEnvironmentJson('WORKSPACE_MODULES', z.array(moduleRegistrationSchema), [])

const hostHome = resolve(process.env.WORKSPACE_HOST_HOME ?? './data/workspace-host')
const store = createWorkspaceStore(resolve(hostHome, 'workspaces.sqlite'))
const host = createWorkspaceHost({
  store,
  modules: createModuleGateway({ registrations }),
})
// The new way in, beside all the rest; without its key in the environment it is not there.
const lettingIn = await switchedOnBy(process.env)
const server = createWorkspaceHostServer({
  host,
  port: Number(process.env.PORT) || 3100,
  bindHost: process.env.BIND_HOST ?? '127.0.0.1',
  manualPath: resolve(import.meta.dir, '../manual/llms.txt'),
  ...(lettingIn === undefined ? {} : { lettingIn }),
})

let stopping = false
const shutdown = (): void => {
  stopping = true
  server.stop(true)
  lettingIn?.stop()
  store.close()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)

console.log(`Workspace Host listening on http://${server.hostname}:${server.port}`)
// The Modules may start after the Host: the reserved Workspace is ensured until every one has it.
void keepReservedWorkspace({ host, stopped: () => stopping }).then(workspace => {
  if (workspace !== null) console.log(`Reserved Workspace ready: ${workspace.id}`)
})
console.log(`Sessions of the new server: ${lettingIn === undefined ? 'off' : 'on'}`)
console.log(`Installed Modules: ${registrations.map(registration => registration.moduleId).join(', ') || '(none)'}`)
