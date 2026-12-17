<script lang="ts">
  import {
    scenarioEditorOpenIssueSchema, scenarioEditorSceneSchema, type ScenarioEditorMessage,
  } from '@leitbild/contracts'
  import { untrack } from 'svelte'
  import { scenarioAuthoringCatalogSchema, type ScenarioAuthoringCatalog } from '../../core/scenarios/authoring.ts'
  import { scenarioDefinitionSchema } from '../../core/scenarios/definition.ts'
  import { sceneArrangedSchema, sceneMadeSchema, scenarioPreviewSchema, type ScenarioPreview } from '../../core/scenarios/authoring-preview.ts'
  import { createLatestPreview } from '../latest-preview.ts'
  import { runOnMount } from '../svelte-lifecycle.svelte.ts'
  import AuthoringFields from '../AuthoringFields.svelte'
  import AdvancedConfiguration from '../AdvancedConfiguration.svelte'
  import PackSettingsEditor from '../PackSettingsEditor.svelte'
  import TimelineEditor from '../TimelineEditor.svelte'
  import GuideEditor from '../GuideEditor.svelte'
  import ScenarioBuilderMap from '../ScenarioBuilderMap.svelte'
  import type { MapView } from '../map-view.ts'
  import { parseControlSurfaceRoute } from '../simulation-run-route.ts'
  import {
    createEmptyScenarioDefinition,
    deepCopy,
    itemTypeFor,
    newCollectionRow,
    needsPlacement,
    selectionFor,
    setValueAtPath,
    valueAtPath,
    type AuthoringPack,
    type AuthoringField,
    type AuthoringItemType,
    type ScenarioDraft,
  } from '../scenario-builder-model.ts'

  interface InvocationResponse {
    readonly result: unknown
  }

  /** The scene this document arranges: opened with ?scene=, or made by its first save; `arranged` is the digest its next save names. */
  type Arranging = { readonly scene: import('zod').z.infer<typeof scenarioEditorSceneSchema>; readonly title: string; readonly arranged: string }

  type Selection = { readonly kind: 'scenario' } | { readonly kind: 'pack'; readonly id: string } | { readonly kind: 'item'; readonly id: string }

  const route = parseControlSurfaceRoute(location.pathname)
  if (route.mode !== 'scenario-builder') throw new Error('Scenario Builder route expected')
  const workspaceId = route.workspaceId
  const query = new URLSearchParams(location.search)
  const embedded = query.get('embed') === '1'
  const hosted = embedded && window.parent !== window
  const documentId = crypto.randomUUID()
  const workspaceUrl = `/workspaces/${encodeURIComponent(workspaceId)}`
  const definitionId = query.get('definition')
  const requestedRevisionId = query.get('revision')
  const sceneId = query.get('scene')

  let catalog = $state<ScenarioAuthoringCatalog | null>(null)
  let draft = $state<ScenarioDraft>(createEmptyScenarioDefinition())
  let selection = $state<Selection>({ kind: 'scenario' })
  let placementItemId = $state<string | null>(null)
  let packToAdd = $state('')
  let loading = $state(true)
  let saving = $state(false)
  let pendingOpen = $state<number | null>(null)
  let nextOpenRequest = 0
  let error = $state<string | null>(null)
  let saved = $state.raw<Arranging | null>(null)
  let preview = $state<ScenarioPreview | null>(null)
  let previewError = $state<string | null>(null)
  let systemEndpointKey = $state('')
  let networkEndpointKey = $state('')
  let savedDocument = $state('')
  let editorMapView = $state<MapView | null>(null)
  let guideInvalid = $state(false)
  let guideEditorKey = $state(0)
  const dirty = $derived(!loading && (guideInvalid || savedDocument !== JSON.stringify(draft)))

  const invoke = async <T,>(capabilityId: string, input: unknown, scene?: Arranging['scene']): Promise<T> => {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/capabilities/${encodeURIComponent(capabilityId)}/invoke`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, actor: { kind: 'human' }, ...(scene === undefined ? {} : { resource: scene }) }),
      },
    )
    const body = await response.json().catch(() => undefined) as (T & { error?: { message?: string; code?: string } }) | undefined
    if (!response.ok) {
      throw Object.assign(new Error(body?.error?.message ?? `Request failed: ${response.status}`), {
        status: response.status, code: body?.error?.code,
      })
    }
    if (body === undefined) throw new Error('The request returned an unreadable response.')
    return body
  }

  const notifyHost = (message: ScenarioEditorMessage): void => {
    if (hosted) window.parent.postMessage(message, location.origin)
  }

  const loadEditor = async (): Promise<void> => {
    try {
      const [catalogResponse, definitionResponse, sceneResponse] = await Promise.all([
        invoke<InvocationResponse>('world.scenario-authoring.describe', { detail: 'editor' }),
        definitionId === null || sceneId !== null
          ? Promise.resolve(null)
          : fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/world/scenarios/${encodeURIComponent(definitionId)}`).then(async response => {
              const body = await response.json() as { source?: ScenarioDraft; revisionId?: string; error?: { message?: string } }
              if (!response.ok || !body.source || !body.revisionId) throw new Error(body.error?.message ?? `Request failed: ${response.status}`)
              return body as { source: ScenarioDraft; revisionId: string }
            }),
        sceneId === null
          ? Promise.resolve(null)
          : fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/world/simulation-runs/${encodeURIComponent(sceneId)}/arrangement`).then(async response => {
              const body = await response.json() as { source?: ScenarioDraft; arranged?: string; error?: { message?: string } }
              if (!response.ok || !body.source || !body.arranged) throw new Error(body.error?.message ?? `Request failed: ${response.status}`)
              return body as { source: ScenarioDraft; arranged: string }
            }),
      ])
      const { detail: _detail, ...editorCatalog } = catalogResponse.result as Record<string, unknown>
      const nextCatalog = scenarioAuthoringCatalogSchema.parse(editorCatalog)
      if (definitionResponse) {
        if (requestedRevisionId !== null && requestedRevisionId !== definitionResponse.revisionId) {
          throw new Error('This Scenario has changed. Reopen the editor from the Workspace homepage.')
        }
        const parsed = scenarioDefinitionSchema.parse(definitionResponse.source)
        draft = deepCopy({ ...parsed, timeline: parsed.timeline ?? { cues: [] } }) as ScenarioDraft
        // A prepared scene is read only: saving it makes a scene of one's own.
        draft.id = `scenario-${crypto.randomUUID()}`
      }
      if (sceneResponse && sceneId !== null) {
        const parsed = scenarioDefinitionSchema.parse(sceneResponse.source)
        draft = deepCopy({ ...parsed, timeline: parsed.timeline ?? { cues: [] } }) as ScenarioDraft
        saved = { scene: scenarioEditorSceneSchema.parse({ workspaceId, moduleId: 'world', type: 'world.simulation-run', id: sceneId }), title: parsed.title, arranged: sceneResponse.arranged }
      }
      catalog = nextCatalog
      savedDocument = JSON.stringify(draft)
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      loading = false
    }
  }

  const mapCenter = (): [number, number] => draft.view.map.center
  const mapZoom = (): number => draft.view.map.zoom
  const activePacks = (): ReadonlyArray<AuthoringPack> => catalog?.packs.filter(pack => selectionFor(draft, pack.id) !== undefined) ?? []
  const availablePacks = (): ReadonlyArray<AuthoringPack> => catalog?.packs.filter(pack => selectionFor(draft, pack.id) === undefined) ?? []
  const allItems = () => draft.packs.flatMap(pack => pack.items.map(item => ({ packId: pack.id, item })))
  const electricalEndpoints = () => preview?.assets.flatMap(asset => asset.electricalPorts.map(port => ({
    key: `${asset.id}\u0000${port.id}`,
    objectId: asset.id,
    objectLabel: asset.label,
    packId: asset.packId,
    ...port,
  }))) ?? []
  const systemElectricalEndpoints = () => electricalEndpoints().filter(endpoint => endpoint.role === 'system')
  const networkElectricalEndpoints = () => electricalEndpoints().filter(endpoint => endpoint.role === 'network')
  const selectedEntry = () => {
    const current = selection
    return current.kind === 'item' ? allItems().find(entry => entry.item.id === current.id) : undefined
  }
  const selectedPack = () => {
    const current = selection
    return current.kind === 'pack' ? catalog?.packs.find(pack => pack.id === current.id) : undefined
  }
  const selectedItem = () => selectedEntry()?.item
  const recordingSelectionFor = (packId: string) => selectionFor(draft, packId)?.recording
  const selectedType = (): AuthoringItemType | undefined => {
    const item = selectedItem()
    const entry = selectedEntry()
    return entry && catalog ? itemTypeFor(catalog, entry.packId, entry.item) : undefined
  }

  const placementFor = (itemId: string | null): AuthoringItemType['placement'] | undefined => {
    if (!itemId || !catalog) return undefined
    const entry = allItems().find(candidate => candidate.item.id === itemId)
    return entry ? itemTypeFor(catalog, entry.packId, entry.item)?.placement : undefined
  }

  const mapPoints = (): ReadonlyArray<{ id: string; label: string; coordinates: [number, number] }> => !catalog ? [] : allItems().flatMap(({ packId, item }) => {
    const type = itemTypeFor(catalog!, packId, item)
    if (!type?.placement) return []
    const value = valueAtPath(item, type.placement.path)
    return Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number'
      ? [{ id: item.id, label: item.label, coordinates: [value[0], value[1]] as [number, number] }]
      : []
  })

  const beginPlacement = (itemId: string): void => {
    placementItemId = itemId
  }

  const cancelPlacement = (): void => {
    const entry = allItems().find(entry => entry.item.id === placementItemId)
    const placement = placementFor(placementItemId)
    if (entry && needsPlacement(entry.item, placement)) {
      const pack = selectionFor(draft, entry.packId)!
      pack.items = pack.items.filter(item => item.id !== entry.item.id)
      if (selection.kind === 'item' && selection.id === entry.item.id) selection = { kind: 'pack', id: entry.packId }
    }
    placementItemId = null
  }

  const addPack = (): void => {
    const pack = catalog?.packs.find(candidate => candidate.id === packToAdd)
    if (!pack || selectionFor(draft, pack.id)) return
    draft.packs.push({ id: pack.id, config: deepCopy(pack.configDefaults), items: [] })
    draft = { ...draft }
    selection = { kind: 'pack', id: pack.id }
    packToAdd = ''
  }

  const removePack = (pack: AuthoringPack): void => {
    if (!confirm(`Remove ${pack.title} and all of its items from this scenario?`)) return
    const removedItems = selectionFor(draft, pack.id)?.items ?? []
    draft.packs = draft.packs.filter(selection => selection.id !== pack.id)
    const removedIds = new Set(removedItems.map(item => item.id))
    draft.connections = draft.connections.filter(connection =>
      !removedIds.has(connection.system.objectId) && !removedIds.has(connection.network.objectId))
    draft = { ...draft }
    selection = { kind: 'scenario' }
    if (placementItemId && removedItems.some(item => item.id === placementItemId)) cancelPlacement()
  }

  const setRecordingProfile = (pack: AuthoringPack, profileId: string): void => {
    const selection = selectionFor(draft, pack.id)
    if (!selection) return
    const profile = pack.recordingProfiles.find(candidate => candidate.id === profileId)
    if (profile) selection.recording = { profileId: profile.id, intervalMs: profile.defaultIntervalMs }
    else delete selection.recording
    draft = { ...draft }
  }

  const setRecordingInterval = (pack: AuthoringPack, seconds: number): void => {
    const selection = recordingSelectionFor(pack.id)
    const profile = pack.recordingProfiles.find(candidate => candidate.id === selection?.profileId)
    if (!selection || !profile || !Number.isFinite(seconds)) return
    selection.intervalMs = Math.max(profile.minimumIntervalMs, Math.round(seconds * 1_000))
    draft = { ...draft }
  }

  const addItem = (packDescription: AuthoringPack, type: AuthoringItemType): void => {
    const id = `${type.idPrefix}-${crypto.randomUUID()}`
    const pack = selectionFor(draft, packDescription.id)
    if (!pack) return
    const count = pack.items.filter(item => item.type === type.id).length + 1
    const item = {
      type: type.id,
      id,
      label: `${type.label} ${count}`,
      ...deepCopy(type.defaultItem),
    }
    pack.items.push(item)
    selection = { kind: 'item', id }
    if (type.placement) beginPlacement(id)
    draft = { ...draft }
  }

  const removeItem = (item: ScenarioDraft['packs'][number]['items'][number]): void => {
    const entry = allItems().find(candidate => candidate.item.id === item.id)
    if (!entry) return
    const pack = selectionFor(draft, entry.packId)!
    pack.items = pack.items.filter(candidate => candidate.id !== item.id)
    draft.connections = draft.connections.filter(connection =>
      connection.system.objectId !== item.id && connection.network.objectId !== item.id)
    draft = { ...draft }
    selection = { kind: 'pack', id: entry.packId }
    if (placementItemId === item.id) cancelPlacement()
  }

  const duplicateItem = (): void => {
    const entry = selectedEntry()
    if (!entry) return
    const item = { ...deepCopy(entry.item), id: `${selectedType()!.idPrefix}-${crypto.randomUUID()}`, label: `${entry.item.label} copy` }
    selectionFor(draft, entry.packId)!.items.push(item)
    selection = { kind: 'item', id: item.id }
  }

  const applyAdvanced = async (value: unknown, target: 'scenario' | 'pack' | 'item'): Promise<void> => {
    let candidate = deepCopy(draft)
    if (target === 'scenario') {
      const parsed = scenarioDefinitionSchema.parse(value)
      candidate = { ...parsed, timeline: parsed.timeline ?? { cues: [] } } as ScenarioDraft
      guideInvalid = false
      guideEditorKey += 1
    }
    else if (target === 'pack') selectionFor(candidate, selectedPack()!.id)!.config = value as Record<string, unknown>
    else {
      const entry = selectedEntry()!
      const pack = selectionFor(candidate, entry.packId)!
      const replacement = value as typeof entry.item
      if (replacement.id !== entry.item.id || replacement.type !== entry.item.type) throw new Error('Use Duplicate to create a new identity; item id and type cannot be changed here.')
      pack.items = pack.items.map(item => item.id === entry.item.id ? replacement : item)
    }
    draft = candidate
  }

  const openSaved = (): void => {
    if (!saved || dirty || saving || pendingOpen !== null) return
    const requestId = ++nextOpenRequest
    error = null
    if (hosted) {
      pendingOpen = requestId
      notifyHost({ type: 'leitbild:scene-open', documentId, requestId, subject: saved.scene })
      return
    }
    location.assign(`${workspaceUrl}?world=${encodeURIComponent(saved.scene.id)}`)
  }
  const setMapView = (center: [number, number], zoom: number): void => {
    draft.view.map.center = center
    draft.view.map.zoom = Math.round(zoom * 100) / 100
    draft = { ...draft }
  }

  const placeItem = (coordinates: [number, number]): void => {
    const entry = allItems().find(candidate => candidate.item.id === placementItemId)
    const type = entry && catalog ? itemTypeFor(catalog, entry.packId, entry.item) : undefined
    if (!entry || !type?.placement) return
    setValueAtPath(entry.item, type.placement.path, coordinates)
    if (type.placement.orReference) setValueAtPath(entry.item, type.placement.orReference, undefined)
    draft = { ...draft }
    cancelPlacement()
  }

  const updateField = (field: AuthoringField, value: unknown): void => {
    const target = selectedItem()
    if (!target) return
    setValueAtPath(target, field.path, value)
    const placement = selectedType()?.placement
    if (value && placement?.orReference?.join('.') === field.path.join('.')) {
      setValueAtPath(target, placement.path, undefined)
      placementItemId = null
    }
    draft = { ...draft }
  }

  const addElectricalConnection = (): void => {
    const system = electricalEndpoints().find(endpoint => endpoint.key === systemEndpointKey)
    const network = electricalEndpoints().find(endpoint => endpoint.key === networkEndpointKey)
    if (!system || !network) return
    if (system.objectId === network.objectId) {
      previewError = 'Connect ports on two different assets.'
      return
    }
    if (system.nominalKv !== network.nominalKv) {
      previewError = `Voltage mismatch: ${system.nominalKv} kV and ${network.nominalKv} kV.`
      return
    }
    const endpointAlreadyConnected = draft.connections.some(connection =>
      (connection.system.objectId === system.objectId && connection.system.portId === system.id)
      || (connection.network.objectId === system.objectId && connection.network.portId === system.id)
      || (connection.system.objectId === network.objectId && connection.system.portId === network.id)
      || (connection.network.objectId === network.objectId && connection.network.portId === network.id))
    if (endpointAlreadyConnected) {
      previewError = 'Each electrical port can have only one connection.'
      return
    }
    draft.connections.push({
      id: `electrical-${crypto.randomUUID()}`,
      type: 'electrical',
      system: { objectId: system.objectId, portId: system.id },
      network: { objectId: network.objectId, portId: network.id },
    })
    draft = { ...draft }
    systemEndpointKey = ''
    networkEndpointKey = ''
  }

  const removeConnection = (id: string): void => {
    draft.connections = draft.connections.filter(connection => connection.id !== id)
    draft = { ...draft }
  }


  const validationError = (): string | null => {
    if (guideInvalid) return 'Complete or discard the unvalidated Guide changes in Scenario settings.'
    if (draft.title.trim().length === 0) return 'Give the scenario a title.'
    if (draft.packs.length === 0) return 'Add at least one Pack.'
    if (placementItemId) return 'Place the selected item on the map.'
    if (catalog && allItems().some(({ packId, item }) => {
      const type = catalog ? itemTypeFor(catalog, packId, item) : undefined
      return needsPlacement(item, type?.placement)
    })) return 'Every map item needs a position.'
    return null
  }

  /** The address names the scene this document arranges, so reopening it edits that scene. */
  const nameInAddress = (id: string | null): void => {
    const next = new URLSearchParams(location.search)
    next.delete('definition'); next.delete('revision'); next.delete('scene')
    if (id !== null) next.set('scene', id)
    const search = next.toString()
    history.replaceState(history.state, '', `${location.pathname}${search === '' ? '' : `?${search}`}`)
  }
  // The first save makes a scene of its own, paused at its beginning (world.scenario.create); each later save arranges
  // that scene anew (world.simulation-run.arrange) over what this document last read or saved.
  const save = async (open: boolean): Promise<void> => {
    if (saving || pendingOpen !== null) return
    if (open && saved && !dirty) { openSaved(); return }
    const invalid = validationError()
    if (invalid) { error = invalid; return }
    saving = true
    error = null
    let openAfterSave = false
    try {
      draft.title = draft.title.trim()
      if (draft.description?.trim()) draft.description = draft.description.trim()
      else delete draft.description
      const document = JSON.stringify(draft)
      const source = JSON.parse(document) as ScenarioDraft
      if (saved === null) {
        const acknowledged = sceneMadeSchema.parse((await invoke<InvocationResponse>('world.scenario.create', { source })).result)
        const subject = scenarioEditorSceneSchema.parse(acknowledged.scene)
        if (subject.workspaceId !== workspaceId) throw new Error('The save made a scene in another Workspace.')
        saved = { scene: subject, title: acknowledged.title, arranged: acknowledged.arranged }
        nameInAddress(subject.id)
      } else {
        const scene = saved
        try {
          const arranged = sceneArrangedSchema.parse((await invoke<InvocationResponse>('world.simulation-run.arrange', { source, arranged: scene.arranged }, scene.scene)).result)
          saved = { ...scene, title: source.title, arranged: arranged.arranged }
        } catch (cause) {
          if ((cause as { code?: unknown }).code === 'scene_changed') throw new Error('This scene was changed elsewhere since you opened it, so your edits are not saved. Reload the page to see it as it is now.')
          throw cause
        }
      }
      const subject = saved.scene
      savedDocument = document
      notifyHost({ type: 'leitbild:scenario-saved', documentId, subject, dirty })
      openAfterSave = open && !dirty
      if (open && dirty) error = 'The scene was saved. Save your newer edits before opening it.'
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      saving = false
    }
    if (openAfterSave) openSaved()
  }
  const reset = (): void => {
    draft = createEmptyScenarioDefinition()
    guideInvalid = false
    guideEditorKey += 1
    selection = { kind: 'scenario' }
    placementItemId = null
    saved = null
    error = null
    savedDocument = JSON.stringify(draft)
    nameInAddress(null)
    notifyHost({ type: 'leitbild:scenario-saved', documentId, subject: null, dirty: false })
  }

  const previews = createLatestPreview({
    delayMs: 250,
    run: async (source: ScenarioDraft) => scenarioPreviewSchema.parse((await invoke<InvocationResponse>('world.scenario.preview', { source })).result),
    success: result => { preview = result; previewError = null },
    failure: cause => { preview = null; previewError = cause instanceof Error ? cause.message : String(cause) },
  })
  const structuralKey = $derived(JSON.stringify({ packs: draft.packs, connections: draft.connections, timeline: draft.timeline, world: draft.world, guide: draft.guide }))
  $effect(() => {
    void structuralKey
    if (loading || catalog === null) return
    if (guideInvalid) {
      previews.cancel()
      preview = null
      previewError = 'Guide changes need validation before preview. Complete or discard them in Scenario settings.'
      return
    }
    if (draft.packs.length === 0) {
      previews.cancel()
      preview = null
      previewError = null
      return
    }
    untrack(() => previews.schedule(deepCopy(draft)))
  })

  $effect(() => { notifyHost({ type: 'leitbild:scenario-dirty', documentId, dirty }) })
  runOnMount(() => {
    void loadEditor()
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = '' } }
    const receiveOpenIssue = (event: MessageEvent): void => {
      if (!hosted || event.origin !== location.origin || event.source !== window.parent) return
      const parsed = scenarioEditorOpenIssueSchema.safeParse(event.data)
      if (!parsed.success || parsed.data.documentId !== documentId || parsed.data.requestId !== pendingOpen) return
      pendingOpen = null
      error = parsed.data.message
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('message', receiveOpenIssue)
    return () => {
      previews.dispose()
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('message', receiveOpenIssue)
    }
  })
</script>

<main class:embedded class="scenario-builder" data-scenario-editor-document={documentId}>
  <header class="scenario-builder-header">
    <div><p class="eyebrow">World</p><h1>Build a scenario</h1><p>{saved === null ? 'Choose Packs, place items, then save the result as a scene of its own.' : 'Saving changes this scene. If it has not started yet it starts again with your changes; if it is under way it plays on, and Reset brings them in.'}</p></div>
    {#if !embedded}<a class="command-button" href={`/workspaces/${encodeURIComponent(workspaceId)}`}>Workspace home</a>{/if}
  </header>

  {#if loading}
    <section class="builder-message">Discovering World Packs…</section>
  {:else if !catalog}
    <section class="builder-message error">{error ?? 'Scenario authoring is unavailable.'}</section>
  {:else}
    <section class="builder-toolbar">
      <label>Scenario title <input maxlength="160" disabled={pendingOpen !== null} value={draft.title} oninput={event => { draft.title = event.currentTarget.value; draft = { ...draft } }} /></label>
      <label class="feature-picker">Add Pack <select disabled={pendingOpen !== null} bind:value={packToAdd}><option value="">Choose…</option>{#each availablePacks() as pack (pack.id)}<option value={pack.id}>{pack.title}</option>{/each}</select></label>
      <button disabled={!packToAdd || pendingOpen !== null} onclick={addPack}>Add</button>
      <span class="builder-spacer"></span>
      <button class="primary" disabled={saving || guideInvalid || pendingOpen !== null} onclick={() => void save(false)}>Save</button>
      <button disabled={saving || guideInvalid || pendingOpen !== null} onclick={() => void save(true)}>Save & open</button>
    </section>
    {#if error}<p class="builder-inline-error" role="alert">{error}</p>{/if}
    {#if saved}<p role="status">Saved as a scene: {saved.title}{dirty ? ' · Unsaved changes' : ''}. {pendingOpen === null ? '' : 'Opening the scene…'} <button disabled={saving || dirty || pendingOpen !== null} onclick={openSaved}>Open the scene</button> <button disabled={saving || pendingOpen !== null} onclick={() => { if (!dirty || confirm('Discard unsaved changes?')) reset() }}>Build another</button></p>{/if}
    <section class="builder-workbench" inert={pendingOpen !== null}>
      <aside class="builder-outline">
        <button class:active={selection.kind === 'scenario'} onclick={() => { selection = { kind: 'scenario' }; cancelPlacement() }}><strong>Scenario</strong><small>Starting view</small></button>
        {#each activePacks() as pack (pack.id)}
          <section class="outline-feature">
            <button class:active={selection.kind === 'pack' && selection.id === pack.id} onclick={() => { selection = { kind: 'pack', id: pack.id }; cancelPlacement() }}><strong>{pack.title}</strong><small>{selectionFor(draft, pack.id)?.items.length ?? 0} items</small></button>
            {#each selectionFor(draft, pack.id)?.items ?? [] as item (item.id)}
              <button class:active={selection.kind === 'item' && selection.id === item.id} class="outline-item" onclick={() => { selection = { kind: 'item', id: item.id }; cancelPlacement() }}><span>{item.label}</span><small>{item.type}</small></button>
            {/each}
          </section>
        {/each}
        {#if draft.packs.length === 0}<p class="outline-empty">Add a Pack to begin.</p>{/if}
      </aside>

      <section class="builder-map-panel">
        {#if placementItemId}<div class="placement-banner">Click the map to place {allItems().find(entry => entry.item.id === placementItemId)?.item.label}
          <button onclick={cancelPlacement}>Cancel</button>
        </div>{/if}
        <ScenarioBuilderMap
          center={mapCenter()} zoom={mapZoom()} points={mapPoints()} assets={preview?.assets ?? []}
          selectedId={selection.kind === 'item' ? selection.id : null}
          placementActive={placementItemId !== null} editView={selection.kind === 'scenario'}
          onviewchange={setMapView} onplace={placeItem}
          onmapview={view => editorMapView = view}
          onselect={id => { selection = { kind: 'item', id }; cancelPlacement() }}
        />
        {#if selection.kind === 'scenario'}<span class="map-hint">Pan and zoom to set the starting view</span>{/if}
      </section>

      <aside class="builder-properties">
        {#if selection.kind === 'scenario'}
          <h2>Scenario</h2><p>The map position is the starting frame users will see.</p>
          <AdvancedConfiguration value={draft} onapply={value => applyAdvanced(value, 'scenario')} />
          <TimelineEditor cues={draft.timeline.cues} commands={catalog.commands.filter(command => command.runtimeId === 'world.core' || activePacks().some(pack => command.packId === pack.id && command.runtimeId === (selectionFor(draft, pack.id)?.runtime ?? pack.defaultRuntimeId)))} onchange={cues => { draft.timeline = { cues } }} />
          <label>Objectives <textarea rows="3" placeholder="One objective per line" value={draft.objectives.join('\n')} onchange={event => { draft.objectives = event.currentTarget.value.split('\n').map(line => line.trim()).filter(Boolean) }}></textarea></label>
          <label>Description <textarea rows="4" placeholder="Optional" value={draft.description ?? ''} oninput={event => { draft.description = event.currentTarget.value; draft = { ...draft } }}></textarea></label>
          <dl><div><dt>Center</dt><dd>{mapCenter().map(value => value.toFixed(4)).join(', ')}</dd></div><div><dt>Zoom</dt><dd>{mapZoom().toFixed(1)}</dd></div></dl>
          <h3>Electrical connections</h3>
          {#if systemElectricalEndpoints().length === 0 || networkElectricalEndpoints().length === 0}
            <p>Add both a system asset and a network asset with compatible electrical ports.</p>
          {:else}
            <label>System port
              <select bind:value={systemEndpointKey}>
                <option value="">Choose…</option>
                {#each systemElectricalEndpoints() as endpoint (endpoint.key)}
                  <option value={endpoint.key}>{endpoint.objectLabel} · {endpoint.label} · {endpoint.nominalKv} kV</option>
                {/each}
              </select>
            </label>
            <label>Network port
              <select bind:value={networkEndpointKey}>
                <option value="">Choose…</option>
                {#each networkElectricalEndpoints() as endpoint (endpoint.key)}
                  <option value={endpoint.key}>{endpoint.objectLabel} · {endpoint.label} · {endpoint.nominalKv} kV</option>
                {/each}
              </select>
            </label>
            <button disabled={!systemEndpointKey || !networkEndpointKey} onclick={addElectricalConnection}>Connect ports</button>
          {/if}
          {#if previewError}<p class="connection-error">{previewError}</p>{/if}
          {#if draft.connections.length > 0}
            <div class="connection-list">
              {#each draft.connections as connection (connection.id)}
                {@const system = electricalEndpoints().find(endpoint => endpoint.objectId === connection.system.objectId && endpoint.id === connection.system.portId)}
                {@const network = electricalEndpoints().find(endpoint => endpoint.objectId === connection.network.objectId && endpoint.id === connection.network.portId)}
                <div>
                  <span>{system?.objectLabel ?? connection.system.objectId} ↔ {network?.objectLabel ?? connection.network.objectId}</span>
                  <small>{system?.label ?? connection.system.portId} · {network?.label ?? connection.network.portId}</small>
                  <button aria-label={`Remove ${connection.id}`} title="Remove connection" onclick={() => removeConnection(connection.id)}>×</button>
                </div>
              {/each}
            </div>
          {/if}
        {:else if selection.kind === 'pack'}
          {@const pack = selectedPack()}
          {#if pack}
            {@const packSelection = selectionFor(draft, pack.id)}
            <h2>{pack.title}</h2><p>{pack.description}</p>
            {#if packSelection && pack.runtimes.length > 1}
              <label>Runtime
                <select value={packSelection.runtime ?? pack.defaultRuntimeId} onchange={event => { packSelection.runtime = event.currentTarget.value; draft = { ...draft } }}>
                  {#each pack.runtimes as runtime (runtime.id)}<option value={runtime.id}>{runtime.label} · {runtime.kind}</option>{/each}
                </select>
              </label>
            {/if}
            {#if pack.recordingProfiles.length > 0}
              {@const recording = recordingSelectionFor(pack.id)}
              <label>Recording
                <select value={recording?.profileId ?? ''} onchange={event => setRecordingProfile(pack, event.currentTarget.value)}>
                  <option value="">Off</option>
                  {#each pack.recordingProfiles as profile (profile.id)}<option value={profile.id}>{profile.title}</option>{/each}
                </select>
              </label>
              {#if recording}
                {@const profile = pack.recordingProfiles.find(candidate => candidate.id === recording.profileId)}
                {#if profile}
                  <p>{profile.description}</p>
                  <label>Sample interval (seconds)
                    <input type="number" min={profile.minimumIntervalMs / 1_000} step={profile.minimumIntervalMs / 1_000} value={(recording.intervalMs ?? profile.defaultIntervalMs) / 1_000} onchange={event => setRecordingInterval(pack, event.currentTarget.valueAsNumber)} />
                  </label>
                  {#if preview?.recording}
                    {@const estimate = preview.recording.selections.find(selection => selection.packId === pack.id)}
                    <p>{estimate?.initialSeriesCount ?? 'Unknown'} initial series · {estimate?.samplesPerSimulationSecond?.toFixed(1) ?? 'unknown'} samples/s at full sampling, measured in simulation time.</p>
                    {#if preview.recording.sampleWindowSimulationSeconds !== null}
                      <p>All selected Packs share {preview.recording.sampleBudget.toLocaleString()} samples: approximately {Math.round(preview.recording.sampleWindowSimulationSeconds).toLocaleString()} simulation seconds at full sampling. Unchanged-value suppression may extend this; new assets may shorten it.</p>
                    {/if}
                    <p>History also stops at its byte budget ({Math.round(preview.recording.byteBudget / 1024 / 1024)} MiB); observations expire after at most {Math.round(preview.recording.ageLimitSeconds / 86400)} real days. These are ceilings, not guaranteed retention.</p>
                  {/if}
                {/if}
              {/if}
            {/if}
            {#if packSelection}
              <PackSettingsEditor packId={pack.id} config={packSelection.config} {workspaceId} center={mapCenter()} mapView={editorMapView} onchange={value => { packSelection.config = value; draft = { ...draft } }} />
              <AuthoringFields fields={pack.configFields} targetFor={()=>packSelection.config} onchange={(field,value)=>{setValueAtPath(packSelection.config,field.path,value);draft={...draft}}} />
              <AdvancedConfiguration value={packSelection.config} onapply={value => applyAdvanced(value, 'pack')} />
            {/if}
            {#if pack.itemTypes.length}<h3>Add item</h3><div class="item-type-list">{#each pack.itemTypes as type (type.id)}<button onclick={() => addItem(pack, type)}><strong>{type.label}</strong><small>{type.description}</small></button>{/each}</div>{/if}<button class="danger-text" onclick={() => removePack(pack)}>Remove Pack</button>
          {/if}
        {:else}
          {@const item = selectedItem()}
          {@const type = selectedType()}
          {#if item && type}
            <p class="eyebrow">{catalog.packs.find(pack => pack.id === selectedEntry()?.packId)?.title}</p><h2>{type.label}</h2>
            <label>Name <input value={item.label} oninput={event => { item.label = event.currentTarget.value; draft = { ...draft } }} /></label>
            <AuthoringFields fields={type.fields} targetFor={() => item} items={allItems().filter(entry => entry.item.id !== item.id).map(entry => entry.item)} packConfig={selectionFor(draft, selectedEntry()!.packId)!.config} onchange={updateField} />
            {#each type.collections as collection (collection.path.join('.'))}
              {@const rows = (valueAtPath(item,collection.path) ?? []) as Record<string,unknown>[]}
              <h3>{collection.label}</h3>
              {#each rows as row, index}
                <details class="authoring-record">
                  <summary>{collection.keyframes ? 'Keyframe' : 'Record'} {index + 1}</summary>
                  <AuthoringFields fields={collection.fields} targetFor={() => row} fallbackFor={field => collection.keyframes ? [ ...rows.slice(0,index).reverse(),item ].map(candidate => valueAtPath(candidate,field.path)).find(value => value !== undefined) : undefined} onchange={(field,value)=>{setValueAtPath(row,field.path,value);draft={...draft}}} />
                  <button class="danger-text" onclick={()=>{rows.splice(index,1);setValueAtPath(item,collection.path,rows);draft={...draft}}}>Remove record</button>
                </details>
              {/each}
              <button disabled={rows.length >= collection.maxItems} onclick={()=>{
                setValueAtPath(item,collection.path,[...rows,newCollectionRow(collection, rows)]);draft={...draft}
              }}>Add record</button>
            {/each}
            {#if type.placement}<button onclick={() => beginPlacement(item.id)}>Move on map</button>{/if}
            <button class="danger-text" onclick={() => removeItem(item)}>Remove item</button>
            <button onclick={duplicateItem}>Duplicate item</button>
            <AdvancedConfiguration value={item} onapply={value => applyAdvanced(value, 'item')} />
          {/if}
        {/if}
        {#if guideInvalid && selection.kind !== 'scenario'}<p role="alert">Guide changes need attention. <button onclick={() => { selection = { kind: 'scenario' } }}>Open Scenario settings</button></p>{/if}
        <div hidden={selection.kind !== 'scenario'}>
          {#key guideEditorKey}<GuideEditor guide={draft.guide} objects={allItems().map(entry => ({ id: entry.item.id, label: entry.item.label }))} packIds={draft.packs.map(pack => pack.id)} onchange={guide => { if (guide === undefined) delete draft.guide; else draft.guide = guide; draft = { ...draft } }} oninvalid={invalid => { guideInvalid = invalid }} />{/key}
        </div>
      </aside>
    </section>
  {/if}
</main>
