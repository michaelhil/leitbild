<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte'
  import {
    WORKSPACE_SURFACE_PARAMETER,
    workspaceResourceReferenceSchema,
    type FeaturedDefinitionCatalog,
    type InspectionView,
    type ModuleCapabilityDescriptor,
    type ModuleDefinitionDescriptor,
    type ModuleResourceDescriptor,
    type ResourceSummaryItem,
    type Workspace,
    type ModuleQueryOutcome,
    type WorkspaceResourceReference,
    type WorkspaceSurface,
  } from '@leitbild/contracts'
  import JsonTree from './JsonTree.svelte'
  import WikiLink from './WikiLink.svelte'
  import WorkspaceComposer from './WorkspaceComposer.svelte'
  import { createSceneAssistantOpening, type SceneAssistantResolution } from './scene-assistant-opening.ts'
  import SceneControls from './SceneControls.svelte'
  import AssistantLauncher from './AssistantLauncher.svelte'
  import SceneRoomControls from './SceneRoomControls.svelte'
  import Wordmark from './Wordmark.svelte'
  import Icon from './Icon.svelte'
  import MoreMenu from './MoreMenu.svelte'
  import WorkspaceHeader from './WorkspaceHeader.svelte'
  import ContinueList from './ContinueList.svelte'
  import FeaturedRow from './FeaturedRow.svelte'
  import DefinitionCatalog from './DefinitionCatalog.svelte'
  import WorkspaceSwitcher from './WorkspaceSwitcher.svelte'
  import PeopleControl from './PeopleControl.svelte'
  import PeopleChat from './PeopleChat.svelte'
  import { request, jsonRequest } from './api.ts'
  import { cardCapability } from './card-actions.ts'
  import { roomScopedToScene, roomSelectsScene, roomServesScene, sceneDeclaresRoles, sameResource } from './scene-room-scope.ts'
  import { addressedSceneAndPlanning, keptSelection, planningDemoQuery, planningFrameQuery } from './open-selection.ts'
  import { openSubjectTitle, withUnreadCount, workspacePageTitle } from './page-title.ts'
  import { SCENE_VIEW_SWITCH_NARROW, sceneViewAddress, sceneViewMenuLabel, sceneViewOf, type SceneView } from './scene-view.ts'
  import SceneViewSwitch from './SceneViewSwitch.svelte'
  import { ageText, moduleReadiness, moduleTitle, workspaceLabel } from './launch-workspace.ts'
  import { WORKSPACE_SCREEN_PARAMETER, workspacePath, workspaceUrl } from './launch-destination.ts'
  import { createPeopleSession, type PeopleSession, type PeopleState } from './people-session.ts'
  import { browserPeoplePorts } from './people-browser.ts'
  import { PEOPLE_SYNC_CAPABILITY_ID, type PersonWire } from './people-wire.ts'
  import { browserWorkspaceMemory } from './workspace-memory.ts'
  import { demoKey, demosHref, guideHref } from './modal-url.ts'
  import { createWorkspaceAdmin } from './workspace-admin.ts'
  import { errorDiagnostic, plainError, plainErrorText } from './error-text.ts'
  import { bannerAfterRetract } from './recoverable-error.ts'
  import { createStartRunner, startAnnouncement, type StartState, type StartTarget } from './definition-start.ts'
  import { readFeaturedCatalogue } from './featured-catalogue.ts'
  import { continueItems, featuredStartRevision, openedFromGuide, workspaceDemos, type FeaturedCard } from './workspace-page.ts'
  import ScreenBadge from './screens/ScreenBadge.svelte'
  import ScreensPanel from './screens/ScreensPanel.svelte'
  import { NOT_FOLLOWING_TEXT, screenAddress, screenShows, standbyText, type FollowTrigger, type ScreenShow, type StandbyReason } from './screens/screen-follow.ts'
  import {
    browserScreenStore, createBoundsReporter, definitionKeyOf, offersShowOnScreens, preparedTitle, screenOfAddress, screenStorageChange, showOnScreens, type ScreensScene,
  } from './screens/screen-setup.ts'

  type Page = { readonly kind: 'workspace'; readonly id: string }
  interface InvocationResponse {
    readonly result: unknown
    readonly createdResources?: ReadonlyArray<ModuleResourceDescriptor['ref']>
  }
  type InspectionSubject =
    | { readonly kind: 'definition'; readonly descriptor: ModuleDefinitionDescriptor }
    | { readonly kind: 'resource'; readonly descriptor: ModuleResourceDescriptor }

  // `/workspaces` itself is the landing page (Landing.svelte); this shell serves one Workspace.
  const page = (): Page => {
    const match = location.pathname.match(/^\/workspaces\/([^/]+)$/)
    if (!match) throw new Error('Unknown Workspace route')
    return { kind: 'workspace', id: decodeURIComponent(match[1] ?? '') }
  }

  const currentPage = page()
  // Screens (screens/screen-setup.ts): the screens this browser remembers and the scene they show.
  // A browser that never set one up reads two absent keys and shows nothing of it but "Screens…" in the scene's More menu.
  const screens = browserScreenStore()
  // A `screen=<id>` window decides what it shows before the address is read below, so the composer mounts on that
  // decision. Inside this page's Workspace the stored target selects the scene and this screen's content; it never
  // takes the page to another Workspace on load (screens/screen-follow.ts).
  const screenWindow = screenOfAddress(new URLSearchParams(location.search).get(WORKSPACE_SCREEN_PARAMETER))
  const screenId = screenWindow.id
  const screenShowNow = (id: string, trigger: FollowTrigger): ScreenShow => {
    const address = new URLSearchParams(location.search)
    return screenShows({
      screenId: id, workspaceId: currentPage.id, trigger, target: screens.readTarget(), setup: screens.readSetup(),
      address: { world: address.get('world'), surface: address.get(WORKSPACE_SURFACE_PARAMETER), planning: address.get('planning') },
    })
  }
  const openingShow = screenId === null ? null : screenShowNow(screenId, 'load')
  const openingAddress = screenId === null || openingShow === null ? null
    : screenAddress(openingShow, { workspaceId: currentPage.id, screenId, agents: new URLSearchParams(location.search).get('agents') })
  if (openingAddress !== null) history.replaceState(null, '', openingAddress)
  const initialSelection = new URLSearchParams(location.search)
  const initialAgentsVisible = initialSelection.get('agents') !== null
  const initialOpen = addressedSceneAndPlanning(initialSelection)
  // Planning beside a selected scene shows the scene's plans in place of its simulation (scene-view.ts).
  let selectedPlanningId = $state(initialOpen.planning)
  let selectedDemoQuery = $state(planningDemoQuery(initialSelection))
  let selectedWorldSceneId = $state(initialOpen.world)
  let selectedWorldFocus = $state(initialSelection.get('focus'))
  let selectedWorldElement = $state(initialSelection.get('element'))
  let selectedWorldOption = $state(initialSelection.get('option'))
  // One surface of the scene's page (a unit's overview, its procedures). The string is World's: it is forwarded, never read.
  let selectedWorldSurface = $state(initialSelection.get(WORKSPACE_SURFACE_PARAMETER))
  let selectedAgentsRoomId = $state(initialSelection.get('agents'))
  let agentsVisible = $state(initialAgentsVisible)
  // A conversation the Getting started guide opened links back to it (plan v2 §2).
  const fromGuide = openedFromGuide(initialSelection)
  let workspace = $state<Workspace | null>(null)
  let loading = $state(true)
  let busy = $state(false)
  let error = $state<string | null>(null)
  let inspectionDialog = $state<HTMLDialogElement | null>(null)
  let inspectionSubject = $state<InspectionSubject | null>(null)
  let inspectionView = $state<InspectionView | null>(null)
  let inspectionLoading = $state(false)
  let inspectionError = $state<string | null>(null)
  let inspectionCopied = $state(false)
  let catalogFailures = $state<ReadonlyArray<ModuleQueryOutcome>>([])
  let refreshError = $state<string | null>(null)
  let definitions = $state<ReadonlyArray<ModuleDefinitionDescriptor>>([])
  let resources = $state<ReadonlyArray<ModuleResourceDescriptor>>([])
  let capabilities = $state<ReadonlyArray<ModuleCapabilityDescriptor>>([])
  let summaryClock = $state(Date.now())
  const workspaceTitle = $derived(workspace ? workspaceLabel(workspace, 'header') : 'Workspace')
  const showingComposer = $derived(selectedWorldSceneId !== null || selectedAgentsRoomId !== null || selectedPlanningId !== null)
  const planningAvailable = $derived(capabilities.some(capability => capability.moduleId === 'planning'))
  const continuing = $derived(continueItems(resources))
  const memory = browserWorkspaceMemory()
  const admin = createWorkspaceAdmin()
  let featuredCatalog = $state<FeaturedDefinitionCatalog | null>(null)
  let featuredFailed = $state(false)
  const demos = $derived(workspaceDemos(definitions, featuredCatalog))
  const startRunner = createStartRunner({ fetch: (input, init) => fetch(input, init) })
  let startState = $state<StartState>(startRunner.state())
  startRunner.subscribe(state => { startState = state })
  const selectedWorldResource = $derived(resources.find(resource =>
    resource.ref.type === 'world.scene' && resource.ref.id === selectedWorldSceneId,
  ))
  const selectedAgentsResource = $derived(resources.find(resource =>
    resource.ref.moduleId === 'agents' && resource.ref.id === selectedAgentsRoomId,
  ))
  const selectedPlanningResource = $derived(resources.find(resource =>
    resource.ref.type === 'planning.plan' && resource.ref.id === selectedPlanningId,
  ))
  const planningQuery = $derived(planningFrameQuery({
    planning: selectedPlanningId, demoQuery: selectedDemoQuery, world: selectedWorldSceneId,
    agents: selectedAgentsRoomId !== null && agentsVisible ? selectedAgentsRoomId : null,
  }))
  const planningPath = $derived(workspace && planningQuery !== null
    ? `/workspaces/${encodeURIComponent(workspace.id)}/planning${planningQuery === '' ? '' : `?${planningQuery}`}` : null)
  // The Rooms scoped to the shown scene.
  const applicableSceneRooms = $derived(selectedWorldResource === undefined ? [] : resources.filter(resource =>
    resource.ref.type === 'agents.room' && roomScopedToScene(resource, selectedWorldResource),
  ))
  const focusedSubjects = $derived([
    ...(selectedWorldResource === undefined ? [] : [selectedWorldResource.ref]),
    ...(selectedPlanningResource === undefined ? [] : [selectedPlanningResource.ref]),
  ].slice(0, 4))
  const pageTitle = $derived(workspacePageTitle({
    workspace: workspace ? workspaceTitle : null,
    scene: openSubjectTitle({
      sceneSelected: selectedWorldSceneId !== null, scene: selectedWorldResource?.title ?? null,
      planning: planningPath !== null, plan: selectedPlanningResource?.title ?? null,
    }),
    room: selectedAgentsResource?.title ?? null,
  }))

  const readScreens = () => ({ setup: screens.readSetup(), target: screens.readTarget() })
  let screensStored = $state.raw(readScreens())
  let screensPanelOpen = $state(false)
  let placingSurface = $state.raw<WorkspaceSurface | null>(null)
  const screensScene = $derived<ScreensScene | null>(workspace && selectedWorldResource
    ? { workspaceId: workspace.id, sceneId: selectedWorldResource.ref.id, definition: definitionKeyOf(selectedWorldResource) } : null)
  const showOnScreensOffered = $derived(screensScene !== null && offersShowOnScreens(screensStored.setup, screensStored.target, screensScene))
  const showSceneOnScreens = (): void => {
    if (!screensScene) return
    const written = showOnScreens(screens, screensScene)
    if (!written.ok) error = `The screens were not changed: ${written.reason}`
    screensStored = readScreens()
  }
  const openScreensPanel = (placing: WorkspaceSurface | null): void => {
    if (screenId !== null) { error = 'Screen placement refused: a screen window does not set up screens. Use the main window.'; return }
    if (!screensScene) { error = 'Screen placement refused: this Workspace does not list the scene shown here'; return }
    placingSurface = placing
    screensPanelOpen = true
  }
  // The panel belongs to the open scene: when that closes, so does the panel, and it does not come back with the next scene.
  $effect(() => {
    if (screensScene !== null) return
    screensPanelOpen = false
    placingSurface = null
  })

  // A screen window: Standby instead of the Workspace page, its name, and what it does when another window changes the stored state.
  let screenStandby = $state.raw<StandbyReason | null>(openingShow?.kind === 'standby' ? openingShow.reason : null)
  let screenFollowing = $state(openingShow?.kind !== 'address' || openingShow.following)
  let screenSceneGone = $state(false)
  let screenIdentify = $state(0)
  const shownStandby = $derived<StandbyReason | null>(screenId === null || loading || !workspace ? null
    : screenStandby ?? (showingComposer ? null : { kind: screenSceneGone ? 'scene-gone' : 'no-scene' }))
  const screenName = $derived(screensStored.setup.status === 'ok' ? screensStored.setup.value.screens.find(screen => screen.id === screenId)?.name ?? null : null)
  // Another Workspace is reached only from here, the direct result of a press in another window, and only once that
  // Workspace is known to exist. A newer change overtakes one still being checked.
  let screenFollow = 0
  const followScreens = async (id: string): Promise<void> => {
    const sequence = ++screenFollow
    let show = screenShowNow(id, 'storage')
    screenFollowing = show.kind !== 'address' || show.following
    if (show.kind === 'navigate') {
      const destination = show
      try {
        await request(`/api/workspaces/${encodeURIComponent(destination.workspaceId)}`)
        if (sequence === screenFollow) location.assign(destination.href)
        return
      } catch (cause) {
        if (sequence !== screenFollow) return
        show = { kind: 'standby', reason: { kind: 'elsewhere', href: destination.href, problem: plainErrorText(cause) } }
      }
    }
    if (show.kind === 'select' && workspace) {
      // The scene may have been started after this window last read the Workspace's scenes.
      const sceneId = show.sceneId
      if (!resources.some(resource => resource.ref.type === 'world.scene' && resource.ref.id === sceneId)) {
        await refreshResources(workspace.id).catch(cause => { refreshError = String(cause) })
        if (sequence !== screenFollow) return
      }
    }
    screenStandby = show.kind === 'standby' ? show.reason : null
    const address = screenAddress(show, { workspaceId: currentPage.id, screenId: id, agents: agentsVisible ? selectedAgentsRoomId : null })
    if (address === null || address === `${location.pathname}${location.search}`) return
    // In-page, so a fullscreen screen stays fullscreen.
    history.pushState(null, '', address)
    restoreUrlSelection()
  }
  // Where this screen's window is: on load, resize and leaving, and once it is first shown if it had no size at load.
  const screenBounds = screenId === null ? null : createBoundsReporter(screens, screenId, window)
  const screensStorageChanged = (event: StorageEvent): void => {
    const change = screenStorageChange(event.key)
    if (change === null) return
    const stored = change.kind === 'setup' || change.kind === 'target' || change.kind === 'cleared'
    if (stored) screensStored = readScreens()
    if (screenId === null) return
    if (stored) void followScreens(screenId)
    else if (change.kind === 'identify' && event.newValue !== null) screenIdentify += 1
    else if (change.kind === 'roll-call' && event.newValue !== null) screens.answer(screenId, event.newValue)
  }

  /** The Modules' answers to the last Resource read, so Back and Forward can check a restored selection too. */
  let resourceOutcomes: ReadonlyArray<ModuleQueryOutcome> = []
  const normalizeOpenSelection = (catalog: ReadonlyArray<ModuleResourceDescriptor>, modules: ReadonlyArray<ModuleQueryOutcome>): void => {
    resourceOutcomes = modules
    const requestedDemo = selectedPlanningId === 'demo'
    const kept = keptSelection({ world: selectedWorldSceneId, planning: selectedPlanningId, agents: selectedAgentsRoomId, agentsVisible }, catalog, modules)
    if (screenId !== null && selectedWorldSceneId !== null) screenSceneGone = kept.world === null
    selectedWorldSceneId = kept.world
    selectedAgentsRoomId = kept.agents
    agentsVisible = kept.agentsVisible
    selectedPlanningId = kept.planning ?? null
    const url = new URL(location.href)
    if (selectedPlanningId === 'demo' && selectedDemoQuery === null) {
      selectedPlanningId = null
      error = 'This Planning demo link is incomplete. Open it from the simulation guide.'
    } else if (requestedDemo && selectedPlanningId === null) {
      error = 'Planning is unavailable in this Workspace. Start the simulation from Demos.'
    }
    if (selectedWorldSceneId) url.searchParams.set('world', selectedWorldSceneId)
    else {
      url.searchParams.delete('world')
      url.searchParams.delete('focus')
      url.searchParams.delete('element')
      url.searchParams.delete(WORKSPACE_SURFACE_PARAMETER)
      selectedWorldFocus = null
      selectedWorldElement = null
      selectedWorldSurface = null
    }
    if (selectedPlanningId) url.searchParams.set('planning', selectedPlanningId)
    else url.searchParams.delete('planning')
    if (selectedPlanningId !== 'demo') {
      url.searchParams.delete('definition')
      url.searchParams.delete('scene')
      if (selectedWorldSceneId === null) url.searchParams.delete('option')
    }
    if (selectedAgentsRoomId && agentsVisible) url.searchParams.set('agents', selectedAgentsRoomId)
    else url.searchParams.delete('agents')
    history.replaceState(null, '', url)
  }

  // People and direct chat (Agents' people Capabilities). One session per page,
  // made the first time a scene is open and Agents publishes people; it lives
  // across scene switches, so an open chat stays open. Its failures stay inside
  // the control: they never reach this page's error banner. A screen window
  // has no workspace bar and is nobody in the scene: it never starts a session.
  const peopleAvailable = $derived(capabilities.some(capability => capability.id === PEOPLE_SYNC_CAPABILITY_ID))
  let people = $state.raw<PeopleSession | null>(null)
  let peopleState = $state.raw<PeopleState | null>(null)
  let peopleControl = $state<ReturnType<typeof PeopleControl> | null>(null)
  let worldPane = $state<HTMLElement | null>(null)
  let chatFocusRequest = $state(0)
  const peopleShown = $derived(people !== null && peopleState !== null && peopleAvailable && selectedWorldResource !== undefined)
  const peopleSceneUrl = $derived(workspace && selectedWorldSceneId ? `${location.origin}${workspaceUrl(workspace.id, { world: selectedWorldSceneId })}` : '')
  $effect(() => {
    if (screenId !== null || people !== null || !workspace || !peopleAvailable || !selectedWorldResource) return
    const workspaceId = workspace.id
    untrack(() => {
      const session = createPeopleSession({ workspaceId, ports: browserPeoplePorts() })
      peopleState = session.state()
      session.subscribe(state => { peopleState = state })
      people = session
    })
  })
  $effect(() => {
    const viewing = peopleAvailable ? selectedWorldResource?.ref ?? null : null
    const session = people
    untrack(() => session?.setViewing(viewing))
  })
  onDestroy(() => people?.dispose())
  const openPeopleChat = (person: PersonWire): void => {
    people?.openChat(person)
    chatFocusRequest += 1
  }
  const closePeopleChat = (): void => {
    people?.closeChat()
    peopleControl?.focusTrigger()
  }

  $effect(() => {
    // "(3) PWR 4-loop · Leitbild.ai": unread direct messages lead the title while a scene is open.
    document.title = withUnreadCount(pageTitle, peopleState?.active ? peopleState.unreadTotal : 0)
  })

  let catalogRequest = 0
  let resourceRequest = 0
  const loadWorkspaceCatalog = async (workspaceId: string): Promise<void> => {
    const token = ++catalogRequest
    const resourceToken = ++resourceRequest
    const encoded = encodeURIComponent(workspaceId)
    const [definitionResponse, resourceResponse, capabilityResponse] = await Promise.all([
      request<{ definitions: ReadonlyArray<ModuleDefinitionDescriptor>; modules: ModuleQueryOutcome[] }>(`/api/workspaces/${encoded}/definitions`),
      request<{ resources: ReadonlyArray<ModuleResourceDescriptor>; modules: ModuleQueryOutcome[] }>(`/api/workspaces/${encoded}/resources`),
      request<{ capabilities: ReadonlyArray<ModuleCapabilityDescriptor>; modules: ModuleQueryOutcome[] }>(`/api/workspaces/${encoded}/capabilities`),
    ])
    if (token !== catalogRequest) return // A newer catalog request owns the UI.
    catalogFailures = [...new Map([...definitionResponse.modules, ...resourceResponse.modules, ...capabilityResponse.modules]
      .filter(outcome => outcome.status === 'failed').map(outcome => [outcome.moduleId, outcome])).values()]
    definitions = definitionResponse.definitions
    if (resourceToken === resourceRequest) {
      resources = resourceResponse.resources
      normalizeOpenSelection(resources, resourceResponse.modules)
      refreshError = null
    }
    capabilities = capabilityResponse.capabilities
  }

  const refreshResources = async (workspaceId: string): Promise<void> => {
    const token = ++resourceRequest
    const response = await request<{ resources: ReadonlyArray<ModuleResourceDescriptor>; modules: ModuleQueryOutcome[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/resources`,
    )
    if (token !== resourceRequest) return
    resources = response.resources
    refreshError = response.modules.filter(outcome => outcome.status === 'failed').map(outcome => outcome.failure.message).join('; ') || null
    // An open scene or conversation that no longer exists (deleted here or elsewhere) closes.
    const openScene = selectedWorldSceneId
    normalizeOpenSelection(resources, response.modules)
    if (openScene !== null && selectedWorldSceneId === null) error = 'The simulation you had open was deleted.'
  }

  const load = async (): Promise<void> => {
    loading = true
    error = null
    try {
      const workspaceId = encodeURIComponent(currentPage.id)
      await Promise.all([
        request<{ workspace: Workspace }>(`/api/workspaces/${workspaceId}`).then(response => {
          workspace = response.workspace
          // Opening a Workspace adds it to "Recent in this browser"; it never becomes the default (rule 6).
          memory.visited(response.workspace.id)
        }),
        loadWorkspaceCatalog(currentPage.id),
      ])
    } catch (cause) {
      const plain = plainError(cause)
      console.error(errorDiagnostic(cause))
      // A Workspace that no longer exists stops being a launch default or a Recent entry.
      if (plain.code === 'workspace_not_found') memory.forget(currentPage.id)
      error = plain.text
    } finally {
      loading = false
    }
  }

  const run = async (action: () => Promise<void>): Promise<void> => {
    if (busy) return
    busy = true
    error = null
    try { await action() }
    catch (cause) { error = cause instanceof Error ? cause.message : String(cause) }
    finally { busy = false }
  }

  const retryModule = (moduleId: string): Promise<void> => run(async () => {
    if (!workspace) return
    workspace = (await request<{ workspace: Workspace }>(
      `/api/workspaces/${workspace.id}/modules/${encodeURIComponent(moduleId)}/retry`, { method: 'POST' },
    )).workspace
    await loadWorkspaceCatalog(workspace.id)
  })

  // The featured list needs no Workspace runtime; it is read once, when the home first shows.
  let featuredRequested = false
  $effect(() => {
    if (workspace && !showingComposer && screenId === null && !featuredRequested) {
      featuredRequested = true
      void loadFeatured()
    }
  })
  const loadFeatured = async (): Promise<void> => {
    try {
      featuredCatalog = await readFeaturedCatalogue((input, init) => fetch(input, init))
      featuredFailed = false
    } catch (cause) {
      console.error('Featured Definitions are unavailable', cause)
      featuredFailed = true
    }
  }

  const featuredKey = (card: FeaturedCard): string => `featured:${card.definition.ref.moduleId}:${card.definition.ref.type}:${card.definition.ref.id}`
  const definitionKey = (definition: ModuleDefinitionDescriptor): string => `definition:${definition.ref.moduleId}:${definition.ref.type}:${definition.ref.id}`

  // Start from the Workspace page (plan v2 §5.3 steps 4–7): the runner shows each
  // step; arriving opens what was created and makes this Workspace the default.
  const startFrom = async (target: StartTarget): Promise<void> => {
    if (!workspace) return
    const result = await startRunner.start(target)
    if (result === null) return
    if (result.destination !== null) {
      memory.remember(workspace.id, 'launched')
      location.assign(result.destination)
      return
    }
    startRunner.cancel()
    await run(() => loadWorkspaceCatalog(workspace!.id))
  }
  const startFeatured = (card: FeaturedCard): void => {
    const targetWorkspace = workspace
    if (!targetWorkspace) return
    if (card.featured.requiresModules?.some(id => moduleReadiness(targetWorkspace, id) !== 'ready')) {
      location.assign(demosHref(demoKey(card.featured.definition)))
      return
    }
    void startFrom({ key: featuredKey(card), workspaceId: targetWorkspace.id, definition: card.definition.ref, revisionId: featuredStartRevision(card), featured: true })
  }
  const startDefinition = (definition: ModuleDefinitionDescriptor): void => {
    if (!workspace) return
    void startFrom({ key: definitionKey(definition), workspaceId: workspace.id, definition: definition.ref })
  }
  const retryStart = async (): Promise<void> => {
    const result = await startRunner.retry()
    if (result === null || !workspace) return
    if (result.destination !== null) {
      memory.remember(workspace.id, 'launched')
      location.assign(result.destination)
      return
    }
    startRunner.cancel()
    await run(() => loadWorkspaceCatalog(workspace!.id))
  }
  const reloadAfterStart = (): void => {
    startRunner.dismiss()
    if (workspace) void run(() => loadWorkspaceCatalog(workspace!.id))
  }
  const workspaceDeleted = (): void => {
    if (workspace) memory.forget(workspace.id)
    location.assign('/workspaces')
  }

  const inspect = async (subject: InspectionSubject): Promise<void> => {
    if (!workspace) return
    const capabilityId = subject.descriptor.inspectionCapabilityId
    const capability = capabilityId === undefined ? undefined : capabilityFor(capabilityId)
    const correctlyScoped = capability !== undefined && (
      subject.kind === 'definition'
        ? capability.scope.kind === 'definition' && capability.scope.definitionType === subject.descriptor.ref.type
        : capability.scope.kind === 'resource' && capability.scope.resourceType === subject.descriptor.ref.type
    )
    if (!capability || capability.kind !== 'query' || capability.risk !== 'read' || !correctlyScoped) {
      error = 'This item does not publish a valid read-only Inspection Capability.'
      return
    }
    inspectionSubject = subject
    inspectionView = null
    inspectionError = null
    inspectionCopied = false
    inspectionLoading = true
    inspectionDialog?.showModal()
    try {
      const response = await request<InvocationResponse>(
        `/api/workspaces/${workspace.id}/capabilities/${encodeURIComponent(capability.id)}/invoke`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(subject.kind === 'definition'
              ? { definition: { ...subject.descriptor.ref, revisionId: subject.descriptor.currentRevisionId } }
              : { resource: subject.descriptor.ref }),
            input: {}, actor: { kind: 'human' },
          }),
        },
      )
      inspectionView = response.result as InspectionView
    } catch (cause) {
      inspectionError = cause instanceof Error ? cause.message : String(cause)
    } finally {
      inspectionLoading = false
    }
  }

  const inspectedCapabilities = (): ReadonlyArray<ModuleCapabilityDescriptor> => inspectionSubject === null
    ? []
    : inspectionSubject.descriptor.capabilityIds.flatMap(id => {
      const capability = capabilityFor(id)
      return capability === undefined ? [] : [capability]
    })

  const inspectionExport = (): unknown => inspectionSubject === null ? null : {
    kind: inspectionSubject.kind,
    descriptor: inspectionSubject.descriptor,
    capabilities: inspectedCapabilities(),
    inspection: inspectionView,
  }

  const copyInspection = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(inspectionExport(), null, 2))
      inspectionCopied = true
      setTimeout(() => { inspectionCopied = false }, 1_500)
    } catch (cause) {
      inspectionError = cause instanceof Error ? cause.message : String(cause)
    }
  }

  const switchWorldScene = (sceneId: string, replace = false): void => {
    selectedPlanningId = null
    selectedWorldSceneId = sceneId
    selectedWorldFocus = null
    selectedWorldElement = null
    selectedWorldOption = null
    selectedWorldSurface = null
    const nextScene = resources.find(candidate => candidate.ref.type === 'world.scene' && candidate.ref.id === sceneId)
    if (selectedAgentsResource && nextScene && !roomServesScene(selectedAgentsResource, nextScene)) {
      selectedAgentsRoomId = null
      agentsVisible = false
    }
    const url = new URL(location.href)
    url.searchParams.set('world', sceneId)
    url.searchParams.delete('planning')
    url.searchParams.delete('definition')
    url.searchParams.delete('scene')
    url.searchParams.delete('focus')
    url.searchParams.delete('element')
    url.searchParams.delete('option')
    url.searchParams.delete(WORKSPACE_SURFACE_PARAMETER)
    if (selectedAgentsRoomId) url.searchParams.set('agents', selectedAgentsRoomId)
    else url.searchParams.delete('agents')
    if (replace) history.replaceState(null, '', url)
    else history.pushState(null, '', url)
  }

  // The scene's simulation or its plans (scene-view.ts). Each switch is a history entry, as selecting a scene is, so Back
  // undoes it. Only `planning` changes, so the World frame keeps its document behind the plans.
  const sceneView = $derived<SceneView>(sceneViewOf(selectedPlanningId))
  const showSceneView = (view: SceneView): void => {
    if (selectedWorldSceneId === null || view === sceneView || (view === 'plans' && !planningAvailable)) return
    selectedPlanningId = view === 'plans' ? 'library' : null
    history.pushState(null, '', sceneViewAddress(location.href, view))
  }
  // At phone width the scene's More menu offers the other view, in place of the switch.
  let sceneBarNarrow = $state(typeof matchMedia === 'function' && matchMedia(SCENE_VIEW_SWITCH_NARROW).matches)
  $effect(() => {
    const query = matchMedia(SCENE_VIEW_SWITCH_NARROW)
    const update = (): void => { sceneBarNarrow = query.matches }
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  })

  // The process display window opens a chat display's scene beside the chat only
  // when this Workspace lists it, reading the catalog again on a miss (an agent
  // may just have started the scene), and when the shown room's scope contains it,
  // so opening the scene never closes the chat the display was opened from.
  const sceneRefusal = async (scene: WorkspaceResourceReference): Promise<string | null> => {
    const listed = (): ModuleResourceDescriptor | undefined =>
      resources.find(resource => resource.ref.type === 'world.scene' && sameResource(resource.ref, scene))
    if (listed() === undefined && workspace) await refreshResources(workspace.id)
    const found = listed()
    if (found === undefined) return 'The display\'s scene is not in this Workspace'
    if (selectedAgentsResource && sceneDeclaresRoles(found)) {
      return 'The display\'s scene has roles, so it offers no Assistant beside it; open the scene to see the display'
    }
    if (selectedAgentsResource && !roomSelectsScene(selectedAgentsResource, found)) {
      return 'The display\'s scene is outside this room\'s scope; open the scene to see the display'
    }
    return null
  }

  // The process display window reads the catalog again when a chat display's
  // subject is not listed (an agent may just have created it, as a plan beside
  // a scene), so every reader of the catalog sees it too. A failed read rejects,
  // and the relay reports it.
  const rereadResources = async (): Promise<void> => {
    if (workspace) await refreshResources(workspace.id)
  }

  // The open scene was deleted: its address is replaced, so Back does not return to it.
  const closeWorldScene = (): void => {
    location.replace(workspace ? `/workspaces/${encodeURIComponent(workspace.id)}` : '/workspaces')
  }

  /** The address's selection, applied as it stands; restoreUrlSelection and openAddressInPlace then judge it against the catalogue. */
  const applyUrlSelection = (): void => {
    const selection = new URLSearchParams(location.search)
    const opened = addressedSceneAndPlanning(selection)
    selectedPlanningId = opened.planning
    selectedDemoQuery = planningDemoQuery(selection)
    selectedWorldSceneId = opened.world
    selectedWorldFocus = selection.get('focus')
    selectedWorldElement = selection.get('element')
    selectedWorldOption = selection.get('option')
    selectedWorldSurface = selection.get(WORKSPACE_SURFACE_PARAMETER)
    selectedAgentsRoomId = selection.get('agents')
    agentsVisible = selectedAgentsRoomId !== null
    screenSceneGone = false
  }

  const restoreUrlSelection = (): void => {
    applyUrlSelection()
    // Back to a scene or conversation deleted since is the Workspace page, not a dead view.
    if (!loading) normalizeOpenSelection(resources, resourceOutcomes)
  }

  // The shown Planning page moves to another address of this Workspace (workspace-open-message.ts): one history
  // entry, applied as Back and Forward apply theirs, so the frames beside it keep their documents.
  const openAddressInPlace = (address: string): void => {
    if (address === `${location.pathname}${location.search}`) return
    history.pushState(null, '', address)
    // The page may name what it has just made, such as a new plan, which the catalogue read so far does not list:
    // the selection is judged against a fresh read of it, never against the old one.
    applyUrlSelection()
    if (workspace) void refreshResources(workspace.id).catch(cause => { refreshError = String(cause) })
  }

  const capabilityFor = (id: string): ModuleCapabilityDescriptor | undefined => capabilities.find(item => item.id === id)
  const assistantCapability = $derived(capabilities.find(item => item.id === 'agents.assistance.open' && item.scope.kind === 'workspace'))
  const openAssistant = async (prompt: string): Promise<void> => {
    if (!workspace || !assistantCapability) throw new Error('Leitbild Assistant is unavailable')
    const response = await request<InvocationResponse & { result: { resource: ModuleResourceDescriptor['ref']; uiPath: string; reused: boolean } }>(
      `/api/workspaces/${workspace.id}/capabilities/${encodeURIComponent(assistantCapability.id)}/invoke`,
      jsonRequest('POST', {
        input: {
          prompt,
          focusedSubjects,
        },
        actor: { kind: 'human' },
      }),
    )
    // Asking the Assistant here makes this Workspace the default (rule 6).
    memory.remember(workspace.id, 'asked')
    selectedAgentsRoomId = response.result.resource.id
    selectedWorldSceneId = null
    agentsVisible = true
    const url = new URL(location.href)
    url.searchParams.set('agents', response.result.resource.id)
    url.searchParams.delete('world')
    history.pushState(null, '', url)
    void refreshResources(workspace.id).catch(cause => { refreshError = String(cause) })
  }
  // A scene offers its Assistant where Agents publishes the Assistant and the
  // scene declares no roles; its World page then offers it too.
  const sceneAssistantAvailable = $derived(workspace !== null && selectedWorldResource !== undefined
    && assistantCapability !== undefined && !sceneDeclaresRoles(selectedWorldResource))
  // Shows the shown scene's Assistant room: the room shown when it serves the
  // scene, else one scoped to the scene, else a new one. It never hides the room,
  // so the World page may ask for it as often as it likes.
  // One open at a time, whoever asks (the toolbar launcher or a World page): a second click
  // while the first is still finding or creating the room waits for it, so no second room is made.
  const resolveSceneAssistant = createSceneAssistantOpening({
    current: () => workspace && selectedWorldResource?.ref.workspaceId === workspace.id ? selectedWorldResource.ref : null,
    resolve: (scene, assertCurrent) => openSceneAssistantRoom(scene, assertCurrent),
  })
  const openSceneAssistant = async (signal?: AbortSignal, assertDelivery?: () => void): Promise<SceneAssistantResolution> => {
    signal?.throwIfAborted(); assertDelivery?.()
    const priorRoom = selectedAgentsRoomId
    const resolved = await resolveSceneAssistant()
    signal?.throwIfAborted(); assertDelivery?.()
    if (workspace?.id !== resolved.scene.workspaceId || selectedWorldSceneId !== resolved.scene.id) throw new Error('The scene changed while its Assistant was opening')
    if (selectedAgentsRoomId !== priorRoom && selectedAgentsRoomId !== resolved.room.id) throw new Error('A different Room was selected while this Assistant was opening')
    selectedAgentsRoomId = resolved.room.id
    agentsVisible = true
    const url = new URL(location.href)
    url.searchParams.set('agents', resolved.room.id)
    history.replaceState(null, '', url)
    return resolved
  }
  const openSceneAssistantRoom = async (scene: WorkspaceResourceReference, assertCurrent: () => void): Promise<SceneAssistantResolution> => {
    assertCurrent()
    if (!sceneAssistantAvailable || !workspace || !selectedWorldResource || !assistantCapability) throw new Error('Scene Assistant is unavailable for this scene')
    // Capture the operation's accepted scope before suspension. Later UI selection is never its return value.
    const openedWorkspace = workspace, resource = selectedWorldResource, capability = assistantCapability
    const existing = selectedAgentsResource && roomSelectsScene(selectedAgentsResource, resource) ? selectedAgentsResource : applicableSceneRooms[0]
    let room: WorkspaceResourceReference
    let changed = false
    if (existing) room = existing.ref
    else {
      const response = await request<InvocationResponse & { result: { resource: ModuleResourceDescriptor['ref']; uiPath: string; reused: boolean } }>(
        `/api/workspaces/${openedWorkspace.id}/capabilities/${encodeURIComponent(capability.id)}/invoke`, jsonRequest('POST', {
          input: { scope: { kind: 'resource', resource: scene }, title: resource.title, focusedSubjects: [scene] }, actor: { kind: 'human' },
        }),
      )
      assertCurrent()
      room = workspaceResourceReferenceSchema.parse(response.result.resource)
      changed = true
    }
    assertCurrent()
    if (room.workspaceId !== scene.workspaceId || room.moduleId !== 'agents' || room.type !== 'agents.room') throw new Error('The scene Assistant did not return an Agents Room in this Workspace')
    if (changed) void refreshResources(openedWorkspace.id).catch(cause => { if (workspace?.id === openedWorkspace.id && selectedWorldSceneId === scene.id) refreshError = String(cause) })
    return { scene, room }
  }
  const toggleSceneAssistant = async (): Promise<void> => {
    if (!agentsVisible) { await openSceneAssistant(); return }
    agentsVisible = false
    const url = new URL(location.href)
    url.searchParams.delete('agents')
    history.replaceState(null, '', url)
  }
  const showSceneAssistant = (): void => {
    if (!selectedAgentsRoomId) return
    agentsVisible = true
    const url = new URL(location.href)
    url.searchParams.set('agents', selectedAgentsRoomId)
    history.replaceState(null, '', url)
  }
  const selectSceneRoom = (roomId: string): void => {
    selectedAgentsRoomId = roomId
    agentsVisible = true
    const url = new URL(location.href)
    url.searchParams.set('agents', roomId)
    history.replaceState(null, '', url)
  }
  const refreshAndSelectSceneRoom = async (roomId: string): Promise<void> => {
    if (!workspace) return
    await refreshResources(workspace.id)
    const updatedRoom = resources.find(resource => resource.ref.type === 'agents.room' && resource.ref.id === roomId)
    if (selectedWorldResource && updatedRoom && !roomSelectsScene(updatedRoom, selectedWorldResource)) {
      selectedAgentsRoomId = null
      agentsVisible = false
      const url = new URL(location.href)
      url.searchParams.delete('agents')
      history.replaceState(null, '', url)
      return
    }
    selectSceneRoom(roomId)
  }
  const renameResource = async (resource: ModuleResourceDescriptor, name: string, expectedTitle: string): Promise<void> => {
    if (!workspace) throw new Error('Workspace is unavailable')
    const capability = cardCapability(resource, 'rename', capabilities)
    if (!capability) throw new Error('This Resource cannot be renamed')
    ++resourceRequest
    await request(`/api/workspaces/${workspace.id}/capabilities/${encodeURIComponent(capability.id)}/invoke`,
      jsonRequest('POST', { resource: resource.ref, input: { name: name || null, expectedTitle }, actor: { kind: 'human' } }))
    await refreshResources(workspace.id)
  }
  const summaryValue = (item: ResourceSummaryItem): string =>
    item.kind === 'timestamp' ? ageText(new Date(item.value), new Date(summaryClock)) : String(item.value)
  const refreshInterval = setInterval(() => {
    summaryClock = Date.now()
    if (workspace && !showingComposer && screenId === null) {
      void refreshResources(workspace.id).catch(cause => { refreshError = String(cause) })
    }
  }, 20_000)
  onDestroy(() => clearInterval(refreshInterval))

  onMount(() => {
    window.addEventListener('popstate', restoreUrlSelection)
    void load()
    if (screenWindow.refused !== null) error = screenWindow.refused
    screenBounds?.report()
    return () => window.removeEventListener('popstate', restoreUrlSelection)
  })
</script>

<svelte:window onstorage={screensStorageChanged}
  onresize={() => screenBounds?.report()} onpagehide={() => screenBounds?.report()} onfocus={() => screenBounds?.shown()} />
<svelte:document onvisibilitychange={() => { if (document.visibilityState === 'visible') screenBounds?.shown() }} />

{#if screenId !== null}
  <ScreenBadge id={screenId} name={screenName} identify={screenIdentify} notice={screenFollowing ? null : NOT_FOLLOWING_TEXT}
    standby={shownStandby === null ? null : standbyText(shownStandby, definition => preparedTitle(definition, definitions))} />
{:else if showingComposer && !workspace}
  <header class="workspace-bar"><div class="workspace-identity"><Wordmark href="/workspaces" tone="dark" label="Leitbild.ai home" /></div></header>
{:else if showingComposer && workspace}
  <header class="workspace-bar">
    <div class="workspace-identity"><Wordmark href="/workspaces" tone="dark" compact label="Leitbild.ai home" /><a class="workspace-name" href={workspacePath(workspace.id)} title={workspaceTitle}><span>{workspaceTitle}</span></a>
      {#if peopleShown && people && peopleState && selectedWorldResource}<PeopleControl bind:this={peopleControl} session={people} people={peopleState}
        sceneUrl={peopleSceneUrl} sceneId={selectedWorldResource.ref.id} onOpenChat={openPeopleChat} />{/if}
      {#if fromGuide}<a class="guide-back" href={guideHref('ask')}>← Getting started</a>{/if}</div>
    <div class="workspace-actions">
      <!-- A scene reaches its plans from its own bar; the Workspace's Planning link stays in the other views (decision D4). -->
      {#if planningAvailable && selectedWorldSceneId === null}<a href={workspaceUrl(workspace.id, { planning: 'library' })}>Planning</a>{/if}
      {#if planningAvailable && selectedWorldSceneId !== null}<SceneViewSwitch shown={sceneView} onswitch={showSceneView} />{/if}
      <!-- Beside a scene the plan screen names its plan itself; the bar keeps room for the scene's controls. -->
      {#if selectedPlanningResource && !selectedWorldResource}<span class="planning-title">{selectedPlanningResource.title}</span>{/if}
      {#if selectedWorldResource}
        <SceneControls
          workspaceId={workspace.id}
          resource={selectedWorldResource}
          {capabilities}
          onSwitch={switchWorldScene}
          onClose={closeWorldScene}
          refreshResources={() => refreshResources(workspace!.id)}
          reportError={message => { error = message }}
          retractError={message => { error = bannerAfterRetract(error, message) }}
          moreItems={[
            ...(planningAvailable && sceneBarNarrow
              ? [{ label: sceneViewMenuLabel(sceneView), onselect: () => showSceneView(sceneView === 'plans' ? 'simulation' : 'plans') }] : []),
            { label: 'Screens…', onselect: () => openScreensPanel(null) },
          ]}
        />
        {#if showOnScreensOffered}<button class="screens-chip" type="button" title="Show this scene on every screen of this browser's screen setup" onclick={showSceneOnScreens}><Icon name="screen" size={15} />Show on screens</button>{/if}
        {#if agentsVisible && !sceneDeclaresRoles(selectedWorldResource)}
          <SceneRoomControls
            workspaceId={workspace.id}
            currentScene={selectedWorldResource}
            rooms={applicableSceneRooms}
            activeRoomId={selectedAgentsRoomId}
            activeRoom={selectedAgentsResource}
            {capabilities}
            onRoomSelected={selectSceneRoom}
            onChanged={refreshAndSelectSceneRoom}
          />
        {/if}
      {/if}
      {#if selectedWorldResource}
        {#if !sceneDeclaresRoles(selectedWorldResource)}
          <AssistantLauncher label={agentsVisible ? 'Assistant' : 'Ask'} disabled={assistantCapability === undefined} toggle={toggleSceneAssistant} active={agentsVisible} onError={message => { error = message }} />
        {/if}
      {:else}
        <AssistantLauncher label="Ask" disabled={assistantCapability === undefined} submit={openAssistant} />
      {/if}
      <WikiLink />
    </div>
  </header>
{:else}
  <a class="lb-skip-link" href="#main">Skip to content</a>
  <header class="ws-topbar">
    <Wordmark href="/workspaces" tone="dark" mark label="Leitbild.ai home" />
    <span class="topbar-sep" aria-hidden="true"></span>
    {#if workspace}<WorkspaceSwitcher current={workspace} currentIsPage {memory} />{/if}
    <nav class="ws-nav" aria-label="Main">
      <div class="nav-wide">
        {#if planningAvailable && workspace}<a class="nav-link" href={workspaceUrl(workspace.id, { planning: 'library' })}><Icon name="edit" size={18} /><span>Planning</span></a>{/if}
        <a class="nav-link" href={guideHref('start')}><Icon name="compass" size={18} /><span>Getting started</span></a>
        <a class="nav-link" href={demosHref()}><Icon name="demos" size={18} /><span>Demos</span></a>
        <a class="nav-link" href="/wiki"><Icon name="book" size={18} /><span class="wiki-text">Wiki</span></a>
      </div>
      <div class="nav-narrow">
        <MoreMenu label="Menu" tone="dark" triggerClass="nav-link nav-menu" items={[
          ...(planningAvailable && workspace ? [{ label: 'Planning', icon: 'edit' as const, href: workspaceUrl(workspace.id, { planning: 'library' }) }] : []),
          { label: 'Getting started', icon: 'compass', href: guideHref('start') },
          { label: 'Demos', icon: 'demos', href: demosHref() },
          { label: 'Wiki', icon: 'book', href: '/wiki' },
        ]}>{#snippet trigger()}<Icon name="dots" size={18} /><span>Menu</span>{/snippet}</MoreMenu>
      </div>
      {#if workspace}<AssistantLauncher label="Ask" disabled={assistantCapability === undefined} submit={openAssistant} />{/if}
    </nav>
  </header>
{/if}

<main id="main" tabindex="-1" class:workspace-main={showingComposer || screenId !== null} class:ws-page={!showingComposer && screenId === null} class:screen-window={screenId !== null}>
  {#if loading}
    <section class="notice">Loading Workspace…</section>
  {:else if error && !workspace}
    <section class="notice error"><h1>Workspace unavailable</h1><p>{error}</p><a href="/workspaces">Back to Workspaces</a></section>
  {:else if workspace}
    {#each workspace.modules as moduleState (moduleState.moduleId)}
      {#if moduleState.status !== 'ready'}
        <section class="notice error" role="alert"><p>{moduleTitle(moduleState.moduleId)}: {moduleState.failure?.message ?? moduleState.status}</p>
          {#if moduleState.status === 'provision_failed'}<button disabled={busy} onclick={() => void retryModule(moduleState.moduleId)}>Retry setup</button>{/if}
          {#if moduleState.status === 'remove_failed' || moduleState.status === 'removing'}<span>Deleting this Workspace did not finish. Use ⋯ → Delete Workspace… to try again.</span>{/if}
        </section>
      {/if}
    {/each}
    {#each catalogFailures as outcome (outcome.moduleId)}{#if outcome.status === 'failed'}<p class="notice error" role="alert">{moduleTitle(outcome.moduleId)}: {outcome.failure.message}</p>{/if}{/each}
    {#if refreshError}<p class="notice error" role="alert">Catalog refresh failed: {refreshError}</p>{/if}
    {#if shownStandby !== null}
      <!-- A screen with nothing to show: the badge's Standby fills the window, and no scene is joined. -->
    {:else if showingComposer}
    <WorkspaceComposer workspaceId={workspace.id} worldSceneId={selectedWorldSceneId} worldFocus={selectedWorldFocus} worldElement={selectedWorldElement} worldOption={selectedWorldOption} worldSurface={selectedWorldSurface} {planningPath} planningResource={selectedPlanningResource?.ref ?? null} {resources} {rereadResources}
      onResourceCatalogChange={() => { void refreshResources(workspace!.id).catch(cause => { refreshError = String(cause) }) }}
      {focusedSubjects} agentsRoomId={selectedAgentsRoomId} {agentsVisible} onShowAgents={showSceneAssistant}
      {sceneRefusal} onOpenScene={sceneId => switchWorldScene(sceneId)} onShowSimulation={() => showSceneView('simulation')} onOpenAddress={openAddressInPlace} {sceneAssistantAvailable} onOpenSceneAssistant={openSceneAssistant}
      onPlaceSurface={openScreensPanel} onError={message => { error = message }} bind:worldPane />
    {#if screenId === null && screensScene && selectedWorldResource}<ScreensPanel bind:open={screensPanelOpen} bind:placing={placingSurface} store={screens} scene={screensScene}
      sceneTitle={selectedWorldResource.title} preparedTitle={preparedTitle(screensScene.definition, definitions)} onchange={() => { screensStored = readScreens() }} />{/if}
    {#if peopleShown && people && peopleState?.chat}<PeopleChat session={people} chat={peopleState.chat} notice={peopleState.notice} outboxSaved={peopleState.outboxSaved} anchor={worldPane}
      focusRequest={chatFocusRequest} onClose={closePeopleChat} />{/if}
    {:else}
      <div class="ws-home">
        <WorkspaceHeader {workspace} {admin} onrenamed={updated => { workspace = updated }} ondeleted={workspaceDeleted} />
        {#if error}<p class="notice error" role="alert">{error}</p>{/if}
        <p class="visually-hidden" role="status">{startAnnouncement(startState)}</p>
        <ContinueList items={continuing} workspaceId={workspace.id} {capabilities} {summaryValue} inspecting={inspectionLoading}
          oninspect={resource => void inspect({ kind: 'resource', descriptor: resource })}
          onrename={(resource, name, original) => renameResource(resource, name, original)}
          onremoved={() => refreshResources(workspace!.id).catch(cause => { refreshError = String(cause) })} />
        <FeaturedRow cards={demos.cards} unavailable={featuredFailed || demos.unavailable.length > 0} start={startState} keyOf={featuredKey}
          onstart={startFeatured} onretry={() => void retryStart()} ondismiss={() => startRunner.dismiss()} oncancel={() => startRunner.cancel()} onreload={reloadAfterStart} />
        <DefinitionCatalog definitions={demos.others} listed={featuredCatalog?.listed ?? []} {capabilities} workspaceId={workspace.id} start={startState} keyOf={definitionKey} inspecting={inspectionLoading}
          onstart={startDefinition} onretry={() => void retryStart()} ondismiss={() => startRunner.dismiss()} oncancel={() => startRunner.cancel()} onreload={reloadAfterStart}
          oninspect={definition => void inspect({ kind: 'definition', descriptor: definition })}
          onremoved={() => loadWorkspaceCatalog(workspace!.id).catch(cause => { error = plainErrorText(cause) })} />
        <section class="own-scene" aria-labelledby="own-scene-heading">
          <div><h2 id="own-scene-heading">Make a scene of your own</h2><p>Describe the scene you want to the Assistant.</p></div>
          <AssistantLauncher label="Ask" disabled={assistantCapability === undefined} submit={openAssistant} />
          <p class="copying">Starting a scene gives you a scene of your own. To make another from it, open it and choose “Copy this scene” in its More menu.</p>
        </section>
      </div>
    {/if}

    {#if error && showingComposer}<p class="workspace-error" role="alert">{error}<button type="button" aria-label="Dismiss" onclick={() => { error = null }}>×</button></p>{/if}
    <dialog class="inspection-dialog" bind:this={inspectionDialog}>
      <header>
        <div><p class="eyebrow">{inspectionSubject?.kind === 'definition' ? 'Reusable definition' : 'Live resource'}</p><h2>{inspectionView?.title ?? inspectionSubject?.descriptor.title ?? 'Inspect'}</h2>{#if inspectionView?.description}<p>{inspectionView.description}</p>{/if}</div>
        <button class="dialog-close" type="button" aria-label="Close inspection" onclick={() => inspectionDialog?.close()}>×</button>
      </header>
      <div class="inspection-toolbar"><span>{inspectionSubject?.descriptor.ref.moduleId} · {inspectionSubject?.descriptor.ref.type}</span><button disabled={inspectionLoading || inspectionView === null} onclick={() => void copyInspection()}>{inspectionCopied ? 'Copied' : 'Copy all JSON'}</button></div>
      {#if inspectionLoading}<section class="inspection-message">Loading configuration and live state…</section>
      {:else if inspectionError}<section class="inspection-message error">{inspectionError}</section>
      {:else if inspectionView && inspectionSubject}
        <section class="inspection-section">
          <details open><summary>Catalog metadata</summary><JsonTree value={inspectionSubject.descriptor} /></details>
        </section>
        {#each inspectionView.sections as section, index (section.id)}
          <section class="inspection-section">
            <details open={index < 2}><summary>{section.title}</summary>{#if section.description}<p>{section.description}</p>{/if}<JsonTree value={section.data} /></details>
          </section>
        {/each}
        <section class="inspection-section">
          <details><summary>Available capabilities ({inspectedCapabilities().length})</summary><JsonTree value={inspectedCapabilities()} /></details>
        </section>
      {/if}
    </dialog>
  {/if}
</main>

<style>
  /* Workspace page top bar (plan v2 §2; VISUAL-SPEC §3.2). The scene view keeps its 42 px .workspace-bar. */
  .ws-topbar { position: sticky; top: 0; z-index: 20; min-height: var(--lb-topbar-h); padding: 0 var(--lb-gutter); display: flex; align-items: center; gap: 12px;
    color: var(--lb-on-dark); background: var(--lb-brand-900); border-bottom: 1px solid #0d150f; }
  .topbar-sep { flex: none; width: 1px; height: 24px; background: var(--lb-on-dark-line); }
  .ws-nav { margin-left: auto; display: flex; align-items: center; gap: 4px; }
  .nav-wide { display: flex; align-items: center; gap: 2px; }
  .nav-narrow { display: none; }
  .ws-topbar :global(.nav-link) { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border: 0; border-radius: var(--lb-r-sm);
    color: var(--lb-on-dark); background: transparent; font-size: .875rem; font-weight: 550; text-decoration: none; white-space: nowrap; cursor: pointer; }
  .ws-topbar :global(.nav-link:hover) { background: rgba(255, 255, 255, .08); }
  .ws-topbar :global(.nav-link:focus-visible) { outline: 2px solid var(--lb-focus-on-dark); outline-offset: 2px; }
  .ws-topbar :global(.nav-link .lb-icon) { color: var(--lb-on-dark-2); }
  .ws-topbar :global(.assistant-launch.labelled) { margin-left: 6px; }
  @media (max-width: 1023px) {
    .wiki-text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
  @media (max-width: 699px) {
    .ws-topbar { gap: 8px; min-height: 52px; }
    .topbar-sep { display: none; }
    .nav-wide { display: none; }
    .nav-narrow { display: block; }
  }
  @media (pointer: coarse) { .ws-topbar :global(.nav-link) { min-height: 44px; } }

  /* A crowded scene bar gives way in order, so nothing overlaps: first the Workspace name
     ellipsises down to four letters, never further, as it is the way back to the Workspace
     page; then the scene and Room titles; fixed controls wrap when they exhaust the
     available width. At 760 px and below, the scene's core controls wrap
     in their own strip (SceneControls.svelte). The identity never gets
     narrower than its mark, those letters and the people control (the name's grid column
     has no minimum, so the name adds only its four letters to that), its shrink weight
     makes it give way before the scene's controls; the Room selector can also shrink
     while its scope and action buttons retain their size. */
  .workspace-identity { min-width: auto; flex-shrink: 100; }
  .workspace-name { display: grid; grid-template-columns: minmax(0, auto); min-width: 4ch; }
  .workspace-name > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .workspace-bar { height: auto; min-height: 42px; }
  .planning-title { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--lb-on-dark-2); }
  .workspace-actions { flex-wrap: wrap; }
  .workspace-actions > :global(:not(.scene-controls):not(.scene-room-controls)) { flex-shrink: 0; }
  .workspace-actions > :global(.scene-room-controls) { flex: 0 1 auto; }
  .workspace-actions :global(.scene-room-controls select) { min-width: 4ch; flex: 1 1 auto; }
  .workspace-actions :global(.scene-room-controls > :not(select)) { flex-shrink: 0; }
  .guide-back { flex: none; color: #aebbb0; font-size: .78rem; text-decoration: none; white-space: nowrap; }
  .guide-back:hover { color: white; }
  .guide-back:focus-visible { outline: 2px solid var(--lb-focus-on-dark); outline-offset: 2px; border-radius: 4px; }
  @media (max-width: 760px) {
    .workspace-bar { height: auto; min-height: 44px; flex-wrap: wrap; gap: 2px; padding: 2px 8px; }
    .workspace-identity { flex: 1 0 100%; min-width: 0; }
    .workspace-actions { width: 100%; flex-wrap: wrap; gap: 4px; }
    .planning-title { display: none; }
    .workspace-actions > :global(.scene-controls) { flex: 1 1 auto; }
    .workspace-bar :global(button), .workspace-bar :global(.workspace-actions > a) { min-height: 44px; }
    .workspace-name { max-width: 42vw; }
    .guide-back { overflow: hidden; text-overflow: ellipsis; }
  }

  /* Workspace page body (plan v2 §6): 28 px from the bar, sections 36 px apart. */
  main.ws-page { width: 100%; max-width: calc(1200px + 2 * var(--lb-gutter)); margin: 0 auto; padding: 28px var(--lb-gutter) 64px; }
  main:focus { outline: none; }
  .ws-home { display: grid; gap: 36px; min-width: 0; }
  .ws-home > :global(*) { min-width: 0; }
  .own-scene { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px var(--lb-s4); padding: 16px 20px;
    border: 1px dashed var(--lb-line-strong); border-radius: var(--lb-r-lg); background: rgba(255, 255, 255, .5); }
  .own-scene h2 { margin: 0 0 2px; font-size: .9375rem; font-weight: 700; }
  .own-scene p { margin: 0; color: var(--lb-ink-2); font-size: var(--lb-fs-small); line-height: 1.45; }
  .own-scene .copying { grid-column: 1 / -1; color: var(--lb-ink-3); font-size: var(--lb-fs-micro); }
  @media (max-width: 699px) {
    .ws-home { gap: 28px; }
  }
</style>
