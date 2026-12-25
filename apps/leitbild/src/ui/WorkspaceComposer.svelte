<script lang="ts">
  import { onDestroy, untrack, tick } from 'svelte'
  import { WORKSPACE_SURFACE_PARAMETER, type EmbeddedViewListing, type ModuleResourceDescriptor, type WorkspaceResourceReference, type WorkspaceSubjectReference, type WorkspaceSurface } from '@leitbild/contracts'
  import { embeddedViewFragment, embeddedViewPath } from '@leitbild/contracts/embedded-view-route'
  import Modal from './Modal.svelte'
  import { closeEmbeddedViewOnEscape } from './embedded-view-keyboard.ts'
  import { createViewRelay, type WorldPane } from './view-relay.ts'
  import { createSceneAssistantBridge } from './scene-assistant-bridge.ts'
  import { createPresentationBridge } from './presentation-bridge.ts'
  import type { SceneAssistantResolution } from './scene-assistant-opening.ts'
  import { workspaceSubjectFocusMessage } from './workspace-focus.ts'
  import { isCurrentResourceCatalogChange } from './resource-catalog-message.ts'
  import { acceptedWorkspaceOpen } from './workspace-open-message.ts'
  import { readSurfacePlace } from './surface-place.ts'

  interface Props {
    readonly workspaceId: string
    /** The scene the page shows: Planning may ask to show another address of it in place. */
    readonly scene: string
    readonly worldSceneId: string | null
    readonly worldFocus?: string | null
    readonly worldElement?: string | null
    readonly worldOption?: string | null
    /** One surface of the scene's page, a string World owns: forwarded into its frame as it is. */
    readonly worldSurface?: string | null
    /** `roles=<set>` from the page's own address: forwarded into World's frame as it is. */
    readonly worldRoles?: string | null
    /** Planning's frame; beside a scene it shows the scene's plans in place of the simulation, whose frame stays loaded behind them. */
    readonly planningPath?: string | null
    readonly planningResource?: WorkspaceResourceReference | null
    /** The Workspace's resource catalogue as last read: the display relay reads which Resources are about the shown scene. */
    readonly resources: ReadonlyArray<ModuleResourceDescriptor>
    /** Reads the catalogue again into `resources`; rejects when it could not be read. */
    readonly rereadResources: () => Promise<void>
    readonly onResourceCatalogChange: () => void
    readonly focusedSubjects: ReadonlyArray<WorkspaceSubjectReference>
    readonly agentsRoomId: string | null
    readonly agentsVisible: boolean
    readonly onShowAgents: () => void
    /** Why a chat display's scene may not be opened beside the chat, or null when it may. */
    readonly sceneRefusal: (scene: WorkspaceResourceReference) => Promise<string | null>
    /** Opens a scene in a World pane beside the chat, as switching scenes does. */
    readonly onOpenScene: (sceneId: string) => void
    /** Shows the scene's simulation in place of its plans, as the scene bar's switch does. */
    readonly onShowSimulation: () => void
    /** Shows another address of this Workspace in place, as one history entry; the shown Planning page asked for it. */
    readonly onOpenAddress: (address: string) => void
    /** Whether the shown scene offers its Assistant, as the Host's own launcher does; its World page may then offer it too. */
    readonly sceneAssistantAvailable: boolean
    /** Shows the shown scene's Assistant room, creating it where none serves the scene; it never hides the room. */
    readonly onOpenSceneAssistant: (signal?: AbortSignal, assertDelivery?: () => void) => Promise<SceneAssistantResolution>
    /** The World page asked to show one of the scene's surfaces on another screen (surface-place.ts). */
    readonly onPlaceSurface: (surface: WorkspaceSurface) => void
    readonly onError: (message: string) => void
    /** The World pane, for overlays anchored to it (the people chat); null without a scene. */
    worldPane?: HTMLElement | null
  }

  type CollapsedPane = 'world' | 'agents' | null

  const initialSplit = 56
  const collapseThreshold = 12
  const minimumOpenShare = 20

  let {
    workspaceId, scene, worldSceneId, worldFocus = null, worldElement = null, worldOption = null, worldSurface = null, worldRoles = null, planningPath = null, planningResource = null, resources, rereadResources, onResourceCatalogChange, focusedSubjects, agentsRoomId, agentsVisible, onShowAgents, sceneRefusal, onOpenScene,
    onShowSimulation, onOpenAddress, sceneAssistantAvailable, onOpenSceneAssistant, onPlaceSurface, onError, worldPane = $bindable(null),
  }: Props = $props()
  let splitPercent = $state(initialSplit)
  let lastOpenSplit = $state(initialSplit)
  let collapsedPane = $state<CollapsedPane>(null)
  let dragging = $state(false)
  let dragLeft = 0
  let dragWidth = 1
  let agentsFrame = $state<HTMLIFrameElement | null>(null)
  let worldFrame = $state<HTMLIFrameElement | null>(null)
  let planningFrame = $state<HTMLIFrameElement | null>(null)
  let ownedView = $state<EmbeddedViewListing | null>(null)
  let ownedViewOpen = $state(false)
  const primaryOpen = $derived(planningPath !== null || worldSceneId !== null)
  const worldQuery = $derived(new URLSearchParams({
    ...(worldFocus === null ? {} : {
      focus: worldFocus,
      ...(worldElement === null ? {} : { element: worldElement }),
      ...(worldOption === null ? {} : { option: worldOption }),
      ...(agentsRoomId === null || !agentsVisible ? {} : { agents: agentsRoomId }),
    }),
    ...(worldSurface === null ? {} : { [WORKSPACE_SURFACE_PARAMETER]: worldSurface }),
    ...(worldRoles === null ? {} : { roles: worldRoles }),
  }).toString())
  // The process display window asked for the whole area and the chat was collapsed for it.
  let windowMaximised = $state(false)

  const publishResourceFocus = (): void => {
    agentsFrame?.contentWindow?.postMessage(
      workspaceSubjectFocusMessage(focusedSubjects),
      location.origin,
    )
  }

  $effect(() => {
    focusedSubjects
    publishResourceFocus()
  })

  const gridColumns = $derived(
    !primaryOpen
      ? 'minmax(0, 1fr)'
      : agentsRoomId === null || !agentsVisible
        ? 'minmax(0, 1fr)'
    : collapsedPane === 'world'
      ? '0 0 minmax(0, 1fr)'
      : collapsedPane === 'agents'
        ? 'minmax(0, 1fr) 0 0'
        : `minmax(0, ${splitPercent}fr) 10px minmax(0, ${100 - splitPercent}fr)`,
  )

  const beginResize = (event: PointerEvent): void => {
    if (!(event.currentTarget instanceof HTMLElement)) return
    const composer = event.currentTarget.parentElement
    if (!(composer instanceof HTMLElement)) return
    const rect = composer.getBoundingClientRect()
    dragLeft = rect.left
    dragWidth = rect.width
    dragging = true
    collapsedPane = null
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  const resize = (event: PointerEvent): void => {
    if (!dragging) return
    splitPercent = Math.max(0, Math.min(100, ((event.clientX - dragLeft) / dragWidth) * 100))
  }

  const finishResize = (event: PointerEvent): void => {
    if (!dragging) return
    dragging = false
    if (event.currentTarget instanceof HTMLElement && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (splitPercent <= collapseThreshold) {
      collapsedPane = 'world'
      return
    }
    if (splitPercent >= 100 - collapseThreshold) {
      collapsedPane = 'agents'
      return
    }
    splitPercent = Math.max(minimumOpenShare, Math.min(100 - minimumOpenShare, splitPercent))
    lastOpenSplit = splitPercent
  }

  const restoreSplit = (): void => {
    collapsedPane = null
    splitPercent = lastOpenSplit
    windowMaximised = false
  }

  // Only a chat shown beside the World pane is collapsed for the window, and
  // restoring undoes only that collapse.
  const maximiseWorld = (maximised: boolean): void => {
    if (maximised) {
      if (planningPath !== null || worldSceneId === null || agentsRoomId === null || !agentsVisible || collapsedPane !== null) return
      collapsedPane = 'agents'
      windowMaximised = true
      return
    }
    if (!windowMaximised) return
    windowMaximised = false
    if (collapsedPane === 'agents') restoreSplit()
  }

  // Relay state stays in the relay's plain closure, never in $state: a Svelte
  // proxy cannot be posted to a frame (see workspace-focus.ts).
  const relay = createViewRelay({
    workspaceId: () => workspaceId,
    worldPane: (): WorldPane => worldSceneId === null ? 'absent' : planningPath !== null ? 'behind-plans' : collapsedPane === 'world' ? 'collapsed' : 'shown',
    shownScene: () => worldSceneId === null ? null : { workspaceId, moduleId: 'world', type: 'world.scene', id: worldSceneId } as WorkspaceResourceReference,
    resources: () => resources,
    refreshResources: () => rereadResources(),
    sceneRefusal: scene => sceneRefusal(scene),
    postToWorld: message => worldFrame?.contentWindow?.postMessage(message, location.origin),
    postToAgents: message => agentsFrame?.contentWindow?.postMessage(message, location.origin),
    showWorld: () => {
      if (planningPath !== null) onShowSimulation()
      if (collapsedPane === 'world') restoreSplit()
    },
    maximiseWorld,
    openScene: sceneId => onOpenScene(sceneId),
    openOwnedView: view => { ownedView = view; ownedViewOpen = view !== null },
    reportError: message => onError(message),
    startTimer: (ms, expire) => {
      const timer = setTimeout(expire, ms)
      return () => clearTimeout(timer)
    },
  })
  onDestroy(() => relay.dispose())

  // The World page asks for the scene's Assistant room; like the relay, the
  // bridge keeps its state in a plain closure.
  const assistantBridge = createSceneAssistantBridge({
    workspaceId: () => workspaceId,
    worldSceneId: () => worldSceneId,
    available: () => sceneAssistantAvailable,
    postToWorld: message => worldFrame?.contentWindow?.postMessage(message, location.origin),
    openAssistant: async () => { await onOpenSceneAssistant() },
    showAgents: () => { if (collapsedPane === 'agents') restoreSplit() },
    reportError: message => onError(message),
  })

  const roomReference = (): WorkspaceResourceReference | null => agentsRoomId === null ? null : { workspaceId, moduleId: 'agents', type: 'agents.room', id: agentsRoomId } as WorkspaceResourceReference
  const presentation = createPresentationBridge({
    subject: () => worldSceneId === null ? null : { workspaceId, moduleId: 'world', type: 'world.scene', id: worldSceneId } as WorkspaceResourceReference,
    room: roomReference,
    openAssistant: async (signal, assertDelivery) => {
      assertDelivery()
      if (!sceneAssistantAvailable) throw new Error('This scene offers no Assistant')
      const expectedScene = worldSceneId, expectedWorkspace = workspaceId
      const resolved = await onOpenSceneAssistant(signal, assertDelivery)
      await tick()
      signal.throwIfAborted()
      assertDelivery()
      if (workspaceId !== expectedWorkspace || worldSceneId !== expectedScene || resolved.scene.workspaceId !== expectedWorkspace || resolved.scene.moduleId !== 'world' || resolved.scene.type !== 'world.scene' || resolved.scene.id !== expectedScene) throw new Error('The scene changed while its Assistant was opening')
      const room = resolved.room
      if (room.workspaceId !== expectedWorkspace || room.moduleId !== 'agents' || room.type !== 'agents.room' || agentsRoomId !== room.id) throw new Error('The resolved scene Assistant Room is no longer the one shown')
      onShowAgents()
      if (collapsedPane === 'agents') restoreSplit()
      return room
    },
    postToWorld: message => worldFrame?.contentWindow?.postMessage(message, location.origin),
    postToAgents: message => agentsFrame?.contentWindow?.postMessage(message, location.origin),
    error: message => onError(message),
    timer: (ms, action) => { const timer = setTimeout(action, ms); return () => clearTimeout(timer) },
  })
  onDestroy(() => presentation.dispose())

  // The World document that last said it listens; a frame that loads another
  // document (a reload, or the World start page) no longer listens.
  let listeningWorldDocument: Document | null = null

  // Only the active Module frames take part in the window's protocol.
  const receiveViewMessage = (event: MessageEvent): void => {
    if (event.origin !== location.origin || event.source === null) return
    if (planningPath !== null && isCurrentResourceCatalogChange(event, {
      origin: location.origin, source: planningFrame?.contentWindow ?? null, resource: planningResource,
    })) onResourceCatalogChange()
    // The shown Planning page moves in place, so the scene's simulation behind it is not loaded again.
    const address = acceptedWorkspaceOpen(event, {
      origin: location.origin, source: planningPath === null ? null : planningFrame?.contentWindow ?? null, scene,
    })
    if (address !== null) onOpenAddress(address)
    const place = readSurfacePlace(event.data, { fromWorld: event.source === worldFrame?.contentWindow, workspaceId, sceneId: worldSceneId })
    if (place.kind === 'refused') onError(place.message)
    else if (place.kind === 'place') onPlaceSurface(place.surface)
    if (event.source === agentsFrame?.contentWindow) { relay.fromAgents(event.data); presentation.fromAgents(event.data) }
    else if (event.source === worldFrame?.contentWindow) {
      if ((event.data as { readonly type?: unknown } | null)?.type === 'leitbild:view-window-ready') listeningWorldDocument = worldFrame?.contentDocument ?? null
      relay.fromWorld(event.data)
      assistantBridge.fromWorld(event.data)
      presentation.fromWorld(event.data)
    }
  }

  // World says it listens as its route mounts, which can be before or after the
  // frame's load event: only a load of a document other than the listening one ends it.
  const worldFrameLoaded = (): void => {
    if (worldFrame?.contentDocument === listeningWorldDocument) return
    listeningWorldDocument = null
    relay.worldFrameUnloaded()
    assistantBridge.worldFrameUnloaded()
    presentation.worldUnloaded()
  }

  // A new scene gives the World frame a new document (or none), which listens only
  // once it says so. World says so as its route mounts, which can be before the
  // frame's load event, so readiness is reset here rather than on load. Showing
  // the scene's plans or its simulation keeps the scene, its frame and its document.
  $effect(() => {
    worldSceneId
    untrack(() => {
      relay.worldFrameUnloaded()
      assistantBridge.worldFrameUnloaded()
    presentation.worldUnloaded()
    })
  })

  // Declared after the scene's effect, so a new scene's availability never reaches the previous scene's document.
  $effect(() => {
    sceneAssistantAvailable
    untrack(() => assistantBridge.availabilityChanged())
  })

  // Another Workspace, Room or a closed chat ends the Agents document that listed the displays.
  $effect(() => {
    workspaceId
    agentsRoomId
    untrack(() => { relay.agentsFrameUnloaded(); presentation.agentsUnloaded() })
  })

  const agentsFrameLoaded = (): void => {
    publishResourceFocus()
    relay.agentsFrameLoaded()
    presentation.agentsLoaded()
  }

  const resizeWithKeyboard = (event: KeyboardEvent): void => {
    if (event.key === 'Home') {
      collapsedPane = 'world'
      event.preventDefault()
      return
    }
    if (event.key === 'End') {
      collapsedPane = 'agents'
      event.preventDefault()
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    collapsedPane = null
    splitPercent = Math.max(
      minimumOpenShare,
      Math.min(100 - minimumOpenShare, splitPercent + (event.key === 'ArrowLeft' ? -5 : 5)),
    )
    lastOpenSplit = splitPercent
    event.preventDefault()
  }
</script>

<svelte:window onmessage={receiveViewMessage} />

<section
  class="workspace-composer"
  class:dragging
  class:window-maximised={windowMaximised}
  style={`grid-template-columns: ${gridColumns}`}
>
  <!-- Beside a scene, Planning shows its plans while the World frame stays loaded behind them, laid out at the pane's
       size but not shown and inert, so switching back neither reloads the simulation nor ends the scene's realtime lease,
       viewers, map, 3D or display windows, and a scene opened straight onto its plans starts them at their real size. -->
  {#if primaryOpen}<section bind:this={worldPane} class="module-pane world-pane" class:collapsed={collapsedPane === 'world'} aria-label={planningPath !== null ? 'Planning' : 'World simulations'}>
    {#if worldSceneId !== null}
    <iframe
      bind:this={worldFrame}
      class="module-frame"
      class:active={planningPath === null}
      class:behind-plans={planningPath !== null}
      inert={planningPath !== null}
      src={`/workspaces/${encodeURIComponent(workspaceId)}/world/scenes/${encodeURIComponent(worldSceneId)}${worldQuery === '' ? '' : `?${worldQuery}`}`}
      title="World simulations"
      allowfullscreen
      onload={worldFrameLoaded}
    ></iframe>
    {/if}
    {#if planningPath !== null}
    <iframe bind:this={planningFrame} class="module-frame active" src={planningPath} title="Planning"></iframe>
    {/if}
  </section>{/if}

  {#if primaryOpen && agentsRoomId !== null && agentsVisible}<button
    class="split-handle"
    class:hidden={collapsedPane !== null}
    type="button"
    aria-label={planningPath !== null ? 'Resize Planning and Agents' : 'Resize World and Agents'}
    onpointerdown={beginResize}
    onpointermove={resize}
    onpointerup={finishResize}
    onpointercancel={finishResize}
    onkeydown={resizeWithKeyboard}
  ><span></span></button>{/if}

  {#if agentsRoomId !== null}<section class="module-pane agents-pane" class:hidden-pane={!agentsVisible} class:collapsed={collapsedPane === 'agents'} aria-label="Agents room">
    <iframe
      bind:this={agentsFrame}
      class="module-frame active"
      src={`/workspaces/${encodeURIComponent(workspaceId)}/agents?room=${encodeURIComponent(agentsRoomId)}&view=focused`}
      title="Agents room"
      allowfullscreen
      onload={agentsFrameLoaded}
    ></iframe>
  </section>{/if}

  {#if collapsedPane === 'world'}
    <button class="reopen-handle left" type="button" aria-label={planningPath !== null ? 'Reopen Planning' : 'Reopen World'} onclick={restoreSplit}>›</button>
  {:else if collapsedPane === 'agents'}
    <button class="reopen-handle right" type="button" aria-label="Reopen Agents" onclick={restoreSplit}>‹</button>
  {/if}
  {#if primaryOpen && agentsRoomId !== null && !agentsVisible}
    <button class="reopen-handle right" type="button" aria-label="Show Agents" onclick={onShowAgents}>‹</button>
  {/if}
</section>

<Modal bind:open={ownedViewOpen} title={ownedView?.envelope.title ?? 'Display'} eyebrow={ownedView?.caption ?? ''}
  width="1100px" height="820px" scrollBody={false} closeLabel="Close display"
  onclose={() => { ownedView = null }}>
  {#if ownedView}
    <iframe class="owned-view-frame" title={ownedView.envelope.title}
      use:closeEmbeddedViewOnEscape={() => { ownedViewOpen = false }}
      src={embeddedViewPath(ownedView.envelope) + embeddedViewFragment(ownedView.envelope)}
      allow="camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'"
      referrerpolicy="same-origin"></iframe>
  {/if}
</Modal>

<style>
  .owned-view-frame { display: block; width: 100%; height: 100%; border: 0; }
</style>
