import { workspaceResourceCatalogSchema } from '../packages/contracts/src/index.ts'
import type { StoredScene } from '../apps/world/src/core/scenes/stored.ts'
import { PAGE, VIEWS } from '../apps/leitbild/src/scenario-page/served.ts'
import { sessionOfRecord, SESSIONS_WORKSPACE } from './display-eval/stack-api.ts'

/** Deterministic integration smoke, not a numerical, maps or LLM qualification.
 * Every operation goes through the public proxy and real production services. */
export const smokeLocalStack = async (origin: string, knowledgeRevision: string): Promise<void> => {
  const firstFrame = (path: string): Promise<any> => new Promise((resolve, reject) => {
    const socket = new WebSocket(`${origin.replace('http:', 'ws:')}${path}`)
    const timer = setTimeout(() => finish(new Error('WebSocket readiness timed out')), 5_000)
    const finish = (error?: Error, value?: unknown) => { clearTimeout(timer); socket.close(); error ? reject(error) : resolve(value) }
    socket.addEventListener('error', () => finish(new Error('WebSocket failed')))
    socket.addEventListener('message', event => {
      try { finish(undefined, JSON.parse(String(event.data))) }
      catch (error) { finish(error as Error) }
    }, { once: true })
  })
  const request = async (path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<any> => {
    const response = await fetch(`${origin}${path}`, {
      method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
      signal: AbortSignal.timeout(30_000),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
    return text ? JSON.parse(text) : undefined
  }
  await request('/health')
  const knowledge = await request(`/api/knowledge/read?path=index.md&revision=${encodeURIComponent(knowledgeRevision)}`)
  if (knowledge.revision !== knowledgeRevision || !knowledge.content) throw new Error('Host knowledge does not match the prepared publication')
  // Every session lives in the one Workspace the Host keeps.
  // The Host ensures it in the background while the Modules start: wait up to a minute for all three to be ready.
  const allReady = (found: any): boolean => found.modules.length === 3 && ['world', 'agents', 'planning'].every(id => found.modules.some((module: { moduleId: string; status: string }) => module.moduleId === id && module.status === 'ready'))
  let { workspace } = await request(`/api/workspaces/${SESSIONS_WORKSPACE}`)
  for (const end = performance.now() + 60_000; !allReady(workspace) && performance.now() < end;) {
    await Bun.sleep(500)
    workspace = (await request(`/api/workspaces/${SESSIONS_WORKSPACE}`)).workspace
  }
  const base = `/api/workspaces/${workspace.id}`
  const invoke = (id: string, body: unknown) => request(`${base}/capabilities/${id}/invoke`, body)
  if (!allReady(workspace)) throw new Error('Research Workspace Modules were not provisioned')
  const catalog = await request(`${base}/capabilities`)
  if (!catalog.capabilities.some((capability: { id: string }) => capability.id === 'agents.assistance.open')) throw new Error('Agents discovery unavailable')
  if (!catalog.capabilities.some((capability: { id: string }) => capability.id === 'planning.plan.create')) throw new Error('Planning discovery unavailable')
  const planningUi = await fetch(`${origin}/workspaces/${workspace.id}/planning`)
  if (!planningUi.ok || !(await planningUi.text()).includes('/assets/planning/')) throw new Error('Built Planning UI unavailable through the public proxy')
  // The server of the sessions, the way a visitor comes and the way a release looks at it: the page, let in, one message, and the
  // definitions it has. Nothing is started.
  for (const page of [PAGE, `${VIEWS}scenario/`]) {
    const { ok, status } = await fetch(`${origin}${page}`)
    if (!ok) throw new Error(`GET ${page}: ${status}`)
  }
  const letIn = await fetch(`${origin}/letting-in`, { method: 'POST' }), cookie = letIn.headers.get('set-cookie')?.split(';')[0]
  if (!letIn.ok || cookie === undefined) throw new Error(`The Host lets no visitor in: ${letIn.status}`)
  const tells = async (message: unknown): Promise<any> => {
    const answer = await (await fetch(`${origin}/messages`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(message), signal: AbortSignal.timeout(30_000) })).json()
    if (answer.done !== true) throw new Error(`The server of the sessions refused ${JSON.stringify(message)}: ${JSON.stringify(answer)}`)
    return answer
  }
  await tells({ do: 'look' })
  if (!((await tells({ do: 'look at definitions' })).seen?.length > 0)) throw new Error('The server of the sessions has no definitions')
  // A new scene, sent whole through the public proxy, and a paused session of it.
  const { session } = await sessionOfRecord(origin, { arranged: {
    format: 'scene/1', id: 'local-stack-weather', label: 'Local stack weather', conditions: { date: '2026-01-01T12:00:00Z' },
    parts: { 'local': { is: 'weather-probe', label: 'Local weather', at: { lon: 10.75, lat: 59.91 } } }, opens: { lon: 10.75, lat: 59.91, zoom: 8 },
  }, told: { version: 0 } } as unknown as StoredScene)
  const resource = { workspaceId: workspace.id, moduleId: 'world', type: 'world.scene', id: session }
  const before = (await invoke('world.scene.execution.read', { resource, input: {} })).result
  if (before.playback !== 'paused' || !Number.isFinite(Date.parse(before.currentSimulationTime))) throw new Error('Scene execution unavailable')
  const procedureCatalog = (await invoke('world.procedure.catalog.list', { resource, input: { sourceId: 'leitbild' } })).result
  const entry = procedureCatalog.procedures.find((item: { procedureId: string }) => item.procedureId === 'E-0')
  if (procedureCatalog.source.revision !== knowledgeRevision || entry?.sourcePath !== 'world/plugins/process-plant/procedures/E-0.md') {
    throw new Error('World procedure catalog does not match the prepared PWR publication')
  }
  const procedure = (await invoke('world.procedure.document.read', { resource, input: {
    sourceId: entry.sourceId, procedureId: entry.procedureId, sourcePath: entry.sourcePath, sourceRevision: knowledgeRevision,
  } })).result
  if (procedure.source.revision !== knowledgeRevision || procedure.sourcePath !== entry.sourcePath || !procedure.steps.length) {
    throw new Error('World did not return the exact prepared E-0 procedure')
  }
  const context = (await invoke('world.scene.context', { resource, input: {} })).result
  if (!context) throw new Error('Scene context unavailable')
  const ready = await firstFrame(`${base}/world/ws?scene=${resource.id}`)
  if (ready.type !== 'realtime.ready' || ready.sceneId !== resource.id || ready.workspaceId !== workspace.id) throw new Error('Wrong World WebSocket scope/readiness')
  const { resources } = workspaceResourceCatalogSchema.parse(await request(`${base}/resources`))
  if (!resources.some(item => item.ref.type === 'world.scene' && item.ref.id === resource.id)) throw new Error('The scene was not discoverable')
  const assistance = await invoke('agents.assistance.open', {
    input: { scope: { kind: 'resource', resource }, title: 'Local weather assistant', focusedSubjects: [resource] },
    actor: { kind: 'human', id: 'local-smoke', displayName: 'Local smoke' },
  })
  const roomId = assistance.result.resource.id
  const snapshot = await firstFrame(`${base}/agents/ws?room=${roomId}`)
  if (snapshot.type !== 'snapshot' || snapshot.rooms.length !== 1 || snapshot.rooms[0].id !== roomId || !snapshot.agents.some((agent: { kind: string }) => agent.kind === 'ai')) throw new Error('Assistant did not initialize in its scoped room')
  const copied = await invoke('world.scene.copy', { resource, input: { name: 'Local weather copy' } })
  const copy = { ...resource, id: copied.result.id }
  const after = (await invoke('world.scene.execution.read', { resource: copy, input: {} })).result
  if (after.playback !== 'paused' || after.currentSimulationTime !== before.currentSimulationTime) throw new Error('Copy did not preserve paused time')
  await invoke('world.scene.delete', { resource: copy, input: {} })
  await invoke('world.scene.delete', { resource, input: {} })
  const remaining = workspaceResourceCatalogSchema.parse(await request(`${base}/resources`))
  if (remaining.resources.some(item => item.ref.type === 'world.scene' && [resource.id, copy.id].includes(item.ref.id))) throw new Error('Scene deletion incomplete')
}
