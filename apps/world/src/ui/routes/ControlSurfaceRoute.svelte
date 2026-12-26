<script lang="ts">
  import { pluginDataChangedSchema } from '../../core/plugins/protocol.ts'
  import { MARKS_MOVED, marksMovedSchema, metresApart, WATCH_MS, type MarksMoved, type MarksWatch } from '../../core/plugins/moving-marks.ts'
  import { PEOPLE_FROM_ZOOM } from '../map-runtime/moving-marks-layer.ts'
  import type { MapFocusTarget, MapView } from '../map-view.ts'
  import type { EmbeddedViewListing } from '@leitbild/contracts'
  import { initialSceneViewPreferences, readSceneViewPreferences, sceneViewPreferencesKey, writeSceneViewPreferences, type SceneViewPreferences } from '../scene-view-preferences.ts'
  import SceneViewControls from '../SceneViewControls.svelte'
  import GuidePanel from '../GuidePanel.svelte'
  import { createGuidanceSession, type GuidanceSession, type GuidanceScreen, type PresentationApplication } from '../guidance-session.ts'
  import type { PresentationRequest } from '@leitbild/contracts'
  import { fitObjectsTarget, sceneViewButtons, type SceneViewActionId } from '../scene-view-actions.ts'
  import { alertRows, unacknowledged } from '../../features/displays/alerts/rows.ts'
  import type { Component } from 'svelte'
  import { tick, untrack } from 'svelte'
  import type {
    GeoJsonPoint,
    IsoTimestamp,
    OperationalObject,
    SceneId,
    ObjectId,
    ProcedureDocument,
    ProcedureId,
    ProcedureRunId,
    ProcedureRunScope,
    ProcedureRunState,
    CompiledScene,
    SceneRoles,
    SceneExecutionState,
    SimulationClockState,
  } from '../../core/model/index.ts'
  import { deleteObjectCommandKind, idSchema, objectIdSchema, roleClassForRoleSet, sceneRolesOf, viewerForRoleSet } from '../../core/model/index.ts'
  import { createPluginPresentationComposer } from '../../core/plugins/presentation-composer.ts'
  import type { PluginCreateObjectType, PluginInsideViewProps, PluginMapFeatureQuery, PluginObjectPresentation, PluginObjectPresentationTier, PluginObjectStatusPresentation, PluginPresentationContribution, PluginProcedureContribution, PluginSurfacePanelContribution, PluginTargetContext, PluginTargetPreview } from '../../core/plugins/protocol.ts'
  import type { PluginLiveMapLayerBinding } from '../map-runtime/plugin-live-layer.ts'
  import type { PhysicalLayoutBinding } from '../physical-layout/sources.ts'
  import { physicalExplorerOperationalCapture } from '../physical-layout/explorer-interaction.ts'
  import type { ActivePluginViews } from '../../core/plugins/active-views.ts'
  import {
    joinScene as joinSceneClient,
    joinSceneShared,
    resetScene,
    invokeSceneCapability,
    querySceneCapability,
    fetchSceneExecution,
    fetchScenePresence,
    syncSceneSnapshot as syncSceneSnapshotClient,
    worldApiErrorCode,
    startNamedSession,
    sceneOfSession,
    sessionLink,
  } from '../scene-client.ts'
  import { readExternalScreen } from '../external-screen/screen-address.ts'
  import { createScreenGreeting, onUnusedEscape, screenParentOrigin, type ScreenGreeting } from '../external-screen/greeting.ts'
  import { createPageRest } from '../page-rest.ts'
  import { startRefusal, viewRefusal } from '../external-screen/refusal-text.ts'
  import {
    parseControlSurfaceRoute,
  } from '../scene-route.ts'
  import {
    applySceneEventBatchMessage,
    type SceneEventBatchMessage,
  } from '../scene-events.ts'
  import RoleBar from '../roles/RoleBar.svelte'
  import RoleDialog from '../roles/RoleDialog.svelte'
  import { roleSetText, type RoleCommandsDescriber, type RoleSetChange } from '../roles/role-controller.ts'
  import { hiddenOnceHeld, roleDialogChange, seenRoleIdsFor, type RoleDialogResult } from '../roles/role-dialog.ts'
  import { perspectiveKey, storesForPerspective, type RealtimePerspective } from '../roles/perspective.ts'
  import { configureActiveRoleSet, currentActiveRoleSet, hiddenRolesStorageKey, initialRoleSet, readStoredHiddenRoles, roleSetFromSearch, roleSetStorageKey, sameRoleSet, searchWithRoleSet, writeStoredHiddenRoles, writeStoredRoleSet } from '../roles/role-session.ts'
  import { beginAction, completeAction, commandFeedbackText, emptyCommandFeedback, failAction, noteAction, settleCommand, type CommandFeedback } from '../command-feedback.ts'
  import { createMapFeatureLoader } from '../app/map-feature-loader.ts'
  import { installPlacementGlobalEvents } from '../app/placement-global-events.ts'
  import { createRealtimeConnectionController } from '../app/realtime-connection.ts'
  import { lookForRelease, noteScreenInUse } from '../release/page-release.ts'
  import UpdateNotice from '../release/UpdateNotice.svelte'
  import { browserSharedSceneSocketPorts, browserSharesSceneSockets, createSharedSceneSocket } from '../app/shared-scene-socket.ts'
  import { createSharedPoll } from '../app/shared-scene-poll.ts'
  import { completeControlSurfaceStartupFromSnapshot } from '../app/control-surface-session.ts'
  import { startupSceneSource } from '../app/startup-scene.ts'
  import { loadActivePluginViews } from '../plugin-loader.ts'
  import { groundClicksWanted, mapAloneClicks, previewObjectTarget, routeGroundClick, routeObjectClick, targetPickingWanted, targetPreviewsWanted, type ClosedMapTargetPanel, type MapClickContext, type MapClickRoute, type MapTargetPanel } from '../map-target-routing.ts'
  import { assertMapCover, assertMapPrompt, assertMapTargeting, assertPanelInteraction, cameraPaddingFor, armedPanelStays, mapCameraInteractionFor, openPanelDeclaring, railStartsCollapsed, startingControllerId, surfacePanelIsOpen, surfacePanelPluginId, surfacePanelsOffered, type MapPrompt, type MapTargeting, type SurfacePanelInteraction, type SurfacePanelProps } from '../surface-panel-interaction.ts'
  import type { MapCover } from '../surface-panel-contract.ts'
  import PanelKeyRouter from '../keys/PanelKeyRouter.svelte'
  import type { PanelKey } from '../keys/panel-key.ts'
  import {
    categoryRowsFor,
    placementCursorFor,
    selectedControllerObjectFor,
  } from '../control-surface-selectors.ts'
  import { createPlacementState } from '../placement-state.svelte.ts'
  import { createRailLayoutState } from '../rail-layout-state.svelte.ts'
  import { simulationTimeAt } from '../simulation-clock.ts'
  import { createWorldClockOrder, executionClockReading } from '../world-clock.ts'
  import { runOnMount } from '../svelte-lifecycle.svelte.ts'
  import ControlRail from '../ControlRail.svelte'
  import SceneGuidance from '../SceneGuidance.svelte'
  import WorldStatusLine from '../WorldStatusLine.svelte'
  import { begunAgainToShow, rememberDismissed, type BegunAgain } from '../begun-again.ts'
  import AlertStrip from '../displays/AlertStrip.svelte'
  import AlarmSoundButton from '../alarm-sound/AlarmSoundButton.svelte'
  import type { AlarmSoundView } from '../alarm-sound/alarm-sound.ts'
  import { startPageAlarmSound, type PageAlarmSound } from '../alarm-sound/scene-page.ts'
  import StartupModal from '../StartupModal.svelte'
  import { observedAssetsOf, pluginObserves, type DeckSceneJoin, type DisplayWindowRequest, type DisplayWindowTarget } from '../process-display/display-deck.ts'
  import { displayWindowReadyMessage, readDisplayWindowHostMessage } from '../process-display/display-window-messages.ts'
  import { readSceneAssistantOffer, requestSceneAssistant } from '../scene-assistant-messages.ts'
  import { presentSurface, procedureWindowSurface, readSurfaceRoute, requestSurfacePlace, routeForSurface, surfaceRouteQuery, type SurfaceRoute, type TitledSurface } from '../surface-route.ts'
  import { createProcedureSession, type ProcedureSession } from '../procedures/procedure-session.ts'
  import ProcedureInputRequests from '../procedures/ProcedureInputRequests.svelte'
  import { procedureInputViews, readProcedureInputTarget, resolveProcedureInputFocus, type ProcedureInputFocus, type ProcedureInputView } from '../procedures/procedure-input.ts'
  import {
    procedureAiStartedRunIds,
    procedureAiStartsRead,
    procedureWindowsShowingAiStart,
    type ProcedureSystemWindowEntry,
  } from '../procedures/procedure-follow.ts'
  import {
    procedureRunSummariesForScope,
    type ProcedureRunSummary,
    type ProcedureRunSummaryGroup,
  } from '../procedures/procedure-run-selectors.ts'
  import type { StatusTone } from '../components/StatusDot.svelte'
  import {
    categoryRowsForStartingView,
  } from '../starting-view.ts'
  import { applyTheme, getTheme, initialTheme, themeAfterStorageChange, toggleTheme as toggleThemeMode, type ThemeMode } from '../theme.ts'
  import {
    completeStartupStep,
    createStartupSteps,
    failStartupStep,
    resetStartupStepsAfter,
    setStartupStepDetails,
    startupHasFailed,
    startupIsReady,
    startupModalShouldShow,
    startupStepsAwaited,
    startStartupStep,
    type StartupStep,
    type StartupStepId,
  } from '../startup.ts'
  import { runtimeDiagnosticDetails } from '../map-runtime/map-diagnostics.ts'
  import { mapPerformanceDiagnostics } from '../map-runtime/map-performance-diagnostics.ts'
  import type { MapFocusRequest, MapRuntimeDiagnosticsSnapshot } from '../map-runtime/types.ts'
  import {
    browserDiagnostics,
    clearCapabilityQueryDiagnostics,
    createLongTaskDiagnosticsMonitor,
    installInternalDiagnosticsGlobal,
    capabilityQueryDiagnostics,
    resourceDiagnostics,
    routeDiagnostics,
    sceneDiagnosticsFor,
    type InternalDiagnosticsSnapshot,
    type LongTaskDiagnosticsMonitor,
  } from '../internal-diagnostics.ts'
  import type { CategoryRow, SceneResponse, CreateDraft, ScenePlaybackState } from '../types.ts'

  const appVersion = __LEITBILD_VERSION__
  const emptyStringArray: ReadonlyArray<string> = []
  const emptyMapLayerGroups: NonNullable<PluginPresentationContribution['mapLayerGroups']> = []
  const emptyMapFeatureLayers: NonNullable<PluginPresentationContribution['mapFeatureLayers']> = []
  const emptyReferenceStyles: NonNullable<PluginPresentationContribution['referenceStyles']> = []
  const emptyMapLegends: NonNullable<PluginPresentationContribution['mapLegends']> = []
  const emptyLiveMapLayers: ReadonlyArray<PluginLiveMapLayerBinding> = []
  const emptyProcedureRunSummaries: ProcedureRunSummaryGroup = { active: [], inactive: [] }

  interface ProcedureSystemWindowModel extends ProcedureSystemWindowEntry {
    readonly object: OperationalObject
    readonly plantId: string
    readonly provider: PluginProcedureContribution
    readonly index: number
  }
  let activePlugin = $state<ActivePluginViews | null>(null)
  let sceneId = $state<SceneId | null>(null)
  let objects = $state<OperationalObject[]>([])
  let sceneState = $state<SceneExecutionState | undefined>(undefined)
  let clock = $state<SimulationClockState | undefined>(undefined)
  // Clocks the scene publishes always apply; an execution read's only if none arrived since it was asked for.
  const clockOrder = createWorldClockOrder()
  let sceneDefinition = $state<CompiledScene | null>(null)
  let selectedControllerId = $state<ObjectId | null>(null)
  let status = $state('Starting')
  let mapWarnings = $state('')
  let commandFeedback = $state.raw<CommandFeedback>(emptyCommandFeedback)
  const routeMode = 'scene'
  let seenRevisions = $state(new Map<string, number>())
  let expectedRealtimePreparedId = $state<string | null>(null)
  let realtimeAttached = $state(false)
  /** Said on the status line from a close the screen did not ask for until the reconnected screen has read the scene again. */
  let liveUpdatesProblem = $state<string | null>(null)
  let begunAgain = $state.raw<BegunAgain | null>(null)
  const dismissBegunAgain = (): void => {
    if (begunAgain !== null && sceneId !== null) rememberDismissed(sceneId, begunAgain)
    begunAgain = null
  }
  let routeRevision = $state(0)
  let procedureRevision = $state(0)
  let procedureEvidenceRevision = $state(0)
  let pluginDataRevisions = $state<Record<string, number>>({})
  let pluginPanelSelections = $state<Record<string, string | null>>({})
  // Role scenes only: the role set this screen plays, a switch awaiting its fresh
  // snapshot, the connection's perspective epoch, and the picker shown to a
  // screen that holds no role. A scene without roles leaves all of them empty.
  // Until the scene answers a switch the screen shows, and its requests carry,
  // the held set; it issues no command of its own meanwhile.
  let heldRoleIds = $state<ReadonlyArray<string> | null>(null)
  let pendingRoleIds = $state<ReadonlyArray<string> | null>(null)
  let perspectiveEpoch = $state(0)
  let rolePicker = $state<{ readonly sceneTitle: string; readonly declaration: SceneRoles; readonly holders: Readonly<Record<string, number>> } | null>(null)
  // This tab's unseen roles (the role dialog's See boxes), a display filter no
  // server reads, and whether the role bar opened the dialog.
  let hiddenRoleIds = $state<ReadonlyArray<string>>([])
  let roleDialogOpen = $state(false)
  let panelMapView = $state<MapView | null>(null)
  let startupSteps = $state<ReadonlyArray<StartupStep>>(createStartupSteps())
  let mapReady = $state(false)
  let snapshotReady = $state(false)
  let startupDismissed = $state(false)
  let startupStatusModalOpen = $state(false)
  let settingsModalOpen = $state(false)
  let resettingScene = false
  let executionState = $state<ScenePlaybackState | null>(null)
  // The types of the components loaded on demand: a type query loads nothing.
  type OperationalMapComponent = typeof import('../OperationalMap.svelte').default
  type CreateObjectModalComponent = typeof import('../CreateObjectModal.svelte').default
  type SettingsModalComponent = typeof import('../SettingsModal.svelte').default
  type DisplayWindowComponent = typeof import('../process-display/DisplayWindow.svelte').default
  type ProcedureSystemModalComponent = typeof import('../procedures/ProcedureSystemModal.svelte').default
  let OperationalMap = $state<OperationalMapComponent | null>(null)
  let CreateObjectModal = $state<CreateObjectModalComponent | null>(null)
  let SettingsModal = $state<SettingsModalComponent | null>(null)
  let DisplayWindow = $state<DisplayWindowComponent | null>(null)
  let surfacePanelComponents = $state<Record<string, Component<SurfacePanelProps>>>({})
  let ProcedureSystemModal = $state<ProcedureSystemModalComponent | null>(null)
  // The one process display window. The Host relays the conversation's
  // displays and requests to open one; both are kept here from the start, so
  // nothing is lost while the window's code or the scene is still loading. The
  // window needs only the scene named in the address: a display samples its scene
  // itself, so it shows while this page still opens the scene, or after that
  // failed (the window says why its Plant controls are off), and a display of
  // another scene needs nothing from this one.
  let displayWindowSceneId = $state<SceneId | null>(null)
  let displayWindowOpen = $state(false)
  // Whether the Host offers the scene's Assistant room on this page (`scene-assistant-messages.ts`).
  let sceneAssistantOffered = $state(false)
  let guidanceSession: GuidanceSession | null = $state.raw(null)
  let guidanceScreen: GuidanceScreen = $state.raw({ recipient: null, guide: null, suggestion: null, cue: null, busy: false, error: null, restored: false, explored: false })
  let viewControls: { revealGuide: (focus?: boolean) => Promise<void>; dismiss: () => void } | null = $state(null)
  let presentationObjectIds: ReadonlyArray<string> = $state([])
  let presentationElement: HTMLElement | null = null
  let presentationOwner: string | null = null
  const presentationMapWaiters = new Map<number, (result: PresentationApplication) => void>()
  const presentationDisplayWaiters = new Map<number, (result: PresentationApplication) => void>()
  let displayWindowRequest = $state.raw<DisplayWindowRequest | null>(null)
  let conversationDisplays = $state.raw<ReadonlyArray<EmbeddedViewListing>>([])
  let displayWindowRequestSequence = 0
  let displayWindowReturnFocus: HTMLElement | null = null
  let procedureSystemWindows = $state<ReadonlyArray<ProcedureSystemWindowEntry>>([])
  let floatingWindowSequence = 0
  let procedureSession = $state<ProcedureSession | null>(null)
  let procedureRuns = $state<ReadonlyArray<ProcedureRunState>>([])
  let procedureRunDocuments = $state<ReadonlyMap<string, ProcedureDocument>>(new Map())
  /** Scenes AI agents started or resumed live, awaiting the scene read that holds them. */
  const aiStartedProcedureRunIds = new Set<ProcedureRunId>()
  let theme = $state<ThemeMode>('light')
  let weatherLayerVisible = $state(true)
  let surfaceLoadGeneration = 0
  let operationalMapLoadPromise: Promise<OperationalMapComponent> | null = null
  let displayWindowLoadPromise: Promise<DisplayWindowComponent> | null = null
  const surfacePanelLoadPromises = new Map<string, Promise<Component<SurfacePanelProps>>>()
  let surfacePanelOpen = $state<Record<string, boolean>>({})
  let guidancePreferences = $state<SceneViewPreferences['guidance']>(initialSceneViewPreferences().guidance)
  let timedCardRequested = $state(false)
  // A screen's surface (surface-route.ts): one window of this scene fills the pane. The one switch for all a surface page
  // leaves out: the dock, the guidance briefing, the stored view preferences, the focus and planning-guide openings,
  // and placing on another screen.
  // An external screen (external-screen/screen-address.ts): another site frames this page on one of its screens. Its
  // address names an item and view of the curated list; the view names the surface. It is a surface page, and more:
  // its scene is made ready when missing, it greets the site that frames it, and it leaves out what that site has no use
  // for (the scene Assistant, the deck's navigation and zoom until a person operates the screen).
  const externalScreen = readExternalScreen(location)
  const screenView = externalScreen?.kind === 'screen' ? externalScreen : null
  const surfaceRoute: SurfaceRoute = externalScreen === null ? readSurfaceRoute(location.search)
    : routeForSurface(screenView === null ? '' : screenView.view.surface)
  const surfaceMode = surfaceRoute.kind !== 'scene'
  let screenGreeting: ScreenGreeting | null = null
  /** A person operates the screen (the framing site said `use`). */
  let screenUsing = $state(false)
  /** The screen is out of sight (the framing site said `rate 0`): displays and the clock poll stop, the page draws nothing and its scene's channel rests. */
  let screenPaused = $state(false)
  const screenChromeless = $derived(externalScreen !== null && !screenUsing)
  // The map surface is the scene's map alone. It leaves out the rail and the plugin panels too, waits for the map at
  // startup, and its clicks order and select nothing (`mapAloneClicks`).
  const mapSurface = surfaceRoute.kind === 'surface' && surfaceRoute.surface.kind === 'map'
  // One exception: on an external screen, while a person operates it, a click on a plugin's map feature (a power line,
  // a generator) opens that feature's panel over the map, and the panels go again when the person stops
  // (`surfacePanelsOffered`). Without it the framing site could show such a feature and never operate it.
  const routeFocus = surfaceMode ? null : objectIdSchema.safeParse(new URLSearchParams(location.search).get('focus')).data ?? null
  const routeElement = idSchema.safeParse(new URLSearchParams(location.search).get('element')).data ?? null
  let focusedMapObjectId = $state<ObjectId | null>(null)
  let mapFocusRequested = false
  let planningGuideOpened = false
  const planningDemoHref = $derived.by(() => {
    // The scene page of this session (Leitbild wiki, world/scenes-and-sessions.md): a session's arrangement carries its scene's id.
    const definition = guidanceScreen.guide?.planningDefinitionId
    if (!definition || !sceneId || !sceneDefinition) return null
    const params = new URLSearchParams({ scene: sceneDefinition.id, session: sceneId, planning: 'demo', definition })
    const current = new URLSearchParams(location.search)
    for (const key of ['agents', 'option']) {
      const value = idSchema.safeParse(current.get(key)).data
      if (value !== undefined) params.set(key, value)
    }
    return `/?${params}`
  })
  const structuredGuideVisible = $derived(Boolean(guidanceScreen.guide && !guidanceScreen.explored && (!guidanceScreen.guide.attemptId || guidanceScreen.guide.status === 'active')))
  const guidanceOverlayVisible = $derived(Boolean(sceneState?.guidance && guidancePreferences.mode === 'running' && guidancePreferences.dismissedId !== sceneState.guidance.id && (!structuredGuideVisible || timedCardRequested)))
  const guidanceUnread = $derived(Boolean(sceneState?.guidance && guidancePreferences.presentedId !== sceneState.guidance.id))
  const guideBadge = $derived.by((): 'Start' | 'Resume' | 'Suggestion' | undefined => {
    if (guidanceScreen.suggestion) return 'Suggestion'
    const guide = guidanceScreen.guide
    if (guide?.status === 'paused' || guide?.status === 'active' && guidanceScreen.restored) return 'Resume'
    if (guide && !guide.attemptId && !guidanceScreen.explored) return 'Start'
  })
  let alarmStripVisible = $state(false)
  let layoutControlsVisible = $state(false)
  // The physical layouts' Plan or 3D, as the map's 3D switch last reported it; a reload brings a remembered 3D back.
  let layoutMode = $state<SceneViewPreferences['layoutMode']>('2d')
  let viewPreferencesKey = $state<string | null>(null)
  let appliedSurfacePanelKey = ''
  let procedureSystemModalLoadPromise: Promise<ProcedureSystemModalComponent> | null = null
  let postReadyPreloadStarted = false
  let startupDebugGeneration = 0
  let startupDebugReported = false
  let startupDebugMarks: Array<{ readonly label: string; readonly atMs: number; readonly deltaMs: number }> = []
  let latestMapRuntimeDiagnostics = $state<MapRuntimeDiagnosticsSnapshot | null>(null)
  let mapFocusRequest = $state<MapFocusRequest | null>(null)
  let mapFocusRevision = 0
  let cancelledMapFocusRevision = $state<number | null>(null)
  let longTaskMonitor: LongTaskDiagnosticsMonitor | null = null
  // The screens of one scene that another site frames share one live connection (app/shared-scene-socket.ts); an item that
  // names roles keeps a socket of its own per screen, since a role switch and steering need one.
  const sharesSceneConnection = screenView !== null && screenView.item.roles === undefined && browserSharesSceneSockets()
  const realtimeConnection = createRealtimeConnectionController(sharesSceneConnection
    ? { openSocket: url => createSharedSceneSocket(url, browserSharedSceneSocketPorts()) }
    : {})
  const railLayout = createRailLayoutState()
  $effect(() => { if (physicalOperationalCapture && railLayout.drawer) railLayout.collapse() })
  let surfaceShell = $state<HTMLElement | null>(null)
  $effect(() => {
    const element = surfaceShell
    if (element === null) return
    const measure = (): void => railLayout.setPaneWidth(element.getBoundingClientRect().width)
    const observer = new ResizeObserver(measure)
    observer.observe(element); measure()
    return () => observer.disconnect()
  })
  const placement = createPlacementState({
    pluginId: 'leitbild-control',
    defaultName: (type) => defaultName(type),
  })
  const placementMode = $derived(placement.mode)
  const placementPoints = $derived(placement.points)
  const createDraft = $derived(placement.draft)
  // Targeting acts as the screen's role view, from the role set its connection holds.
  const targetContextFor = (list: ReadonlyArray<OperationalObject>): PluginTargetContext => {
    const declaration = sceneDefinition ? sceneRolesOf(sceneDefinition) : null
    return declaration !== null && heldRoleIds !== null ? { objects: list, viewer: viewerForRoleSet(declaration, heldRoleIds) } : { objects: list }
  }
  const targetContext = $derived(targetContextFor(objects))
  // A panel lending its handlers may change which objects its plugin makes controllers, so the selected controller follows them.
  const selectedControllerObject = $derived.by(() => {
    void panelInteractions
    return activePlugin ? selectedControllerObjectFor(objects, selectedControllerId, activePlugin, targetContext) : null
  })
  const allCategoryRows = $derived<ReadonlyArray<CategoryRow>>(activePlugin ? categoryRowsFor(objects, activePlugin) : [])
  const startingView = $derived(sceneDefinition?.view ?? null)
  const railConfig = $derived(startingView?.rail ?? null)
  const mapConfig = $derived(startingView?.map ?? null)
  const effectiveMapConfig = $derived(mapConfig === null
    ? null
    : {
        ...mapConfig,
        layers: weatherLayerVisible
          ? mapConfig.layers
          : mapConfig.layers.filter(layer => layer !== 'weather'),
      })
  const mapVisible = $derived(mapConfig !== null)
  /** A press on an object's map icon or rail row that orders nothing opens its display where its plugin asks so (`map-target-routing.ts`). */
  const opensDisplay = (object: OperationalObject): boolean => activePlugin?.pluginForObject(object).ui?.displayOnPress === true
  const railVisible = $derived(railConfig !== null && !mapSurface)
  const footerVisible = true
  // The briefing card's bottom edge, as it last measured itself: the alarm strip starts below it while it shows.
  let guidanceBottom = $state(0)
  // Only the eyes this tab switched, restored with the scene view record; every reader shows a category absent here.
  let categoryMapVisibility = $state<Record<string, boolean>>({})
  const surfacePanels = $derived(surfacePanelsOffered(activePlugin?.surfacePanels ?? [], { mapAlone: mapSurface, operatedScreen: screenView !== null && screenUsing }))
  const surfacePanelLaunchers = $derived(surfacePanels.map(panel => ({ id: panel.id, label: panel.label, open: surfacePanelIsOpen(panel, surfacePanelOpen) })))
  // Handlers the mounted panels lend the surface; only panels whose contribution declares a hook connect one.
  let panelInteractions = $state.raw<Readonly<Record<string, SurfacePanelInteraction>>>({})
  let panelKeysActive = $state(true)
  // How far each panel last reported reaching over the map; only open panels' reports pad the camera.
  let panelMapCovers = $state.raw<Readonly<Record<string, MapCover>>>({})
  const isSurfacePanelOpen = (panel: PluginSurfacePanelContribution): boolean => surfacePanelIsOpen(panel, surfacePanelOpen)
  const mapTargetPanelContribution = $derived(openPanelDeclaring(surfacePanels, isSurfacePanelOpen, 'mapTargets'))
  const mapTargetPanel = $derived<MapTargetPanel | null>(mapTargetPanelContribution && activePlugin
    ? {
        label: mapTargetPanelContribution.label,
        pluginId: surfacePanelPluginId(activePlugin.plugins, mapTargetPanelContribution),
        onMapTarget: panelInteractions[mapTargetPanelContribution.id]?.onMapTarget ?? null,
        previewMapTarget: panelInteractions[mapTargetPanelContribution.id]?.previewMapTarget ?? null,
      }
    : null)
  // A click on an object of a plugin whose map-target panel is closed opens that panel (`map-target-routing.ts`).
  const closedMapTargetPanels = $derived.by<ReadonlyArray<ClosedMapTargetPanel>>(() => {
    const plugins = activePlugin?.plugins ?? []
    return surfacePanels.filter(panel => panel.mapTargets === true && !isSurfacePanelOpen(panel)).map(panel => ({ panelId: panel.id, pluginId: surfacePanelPluginId(plugins, panel) }))
  })
  const keymapPanel = $derived(openPanelDeclaring(surfacePanels, isSurfacePanelOpen, 'keymap'))
  const mapCameraPadding = $derived(cameraPaddingFor(surfacePanels.filter(isSurfacePanelOpen).flatMap(panel => panelMapCovers[panel.id] ?? [])))
  // Each panel's latest map prompt; only the open map-target panel's is drawn.
  let panelMapPrompts = $state.raw<Readonly<Record<string, MapPrompt | null>>>({})
  const mapPrompt = $derived(mapTargetPanelContribution ? panelMapPrompts[mapTargetPanelContribution.id] ?? null : null)
  // The operator dismissed the drawn prompt: it goes, and its panel is told. One the panel already replaced is past news.
  const dismissMapPrompt = (prompt: MapPrompt): void => {
    const panel = mapTargetPanelContribution
    if (panel === null || panelMapPrompts[panel.id] !== prompt) return
    panelMapPrompts = { ...panelMapPrompts, [panel.id]: null }
    prompt.onDismiss()
  }
  // Each panel's latest armed order; only the open map-target panel's is drawn.
  let panelMapTargetings = $state.raw<Readonly<Record<string, MapTargeting | null>>>({})
  const mapTargeting = $derived(mapTargetPanelContribution ? panelMapTargetings[mapTargetPanelContribution.id] ?? null : null)
  // A panel lending its handlers may change which objects its plugin lets this screen order, so the muted set follows them.
  const mapMutedObjectIds = $derived.by(() => {
    void panelInteractions
    const mutedOnMap = activePlugin?.targeting?.mutedOnMap
    return mutedOnMap ? objects.filter(object => mutedOnMap(object, targetContext)).map(object => object.id) : emptyStringArray
  })
  const mapCameraInteraction = $derived(mapCameraInteractionFor(activePlugin?.plugins ?? []))
  const mapClickContext = $derived<MapClickContext>(mapSurface
    ? mapAloneClicks({ context: targetContext, opensDisplay })
    : { controller: selectedControllerObject, selectedObjectId: selectedControllerId, targeting: activePlugin?.targeting, context: targetContext, panel: mapTargetPanel, closedMapTargetPanels, opensDisplay })
  // The controller a screen starts with selected, at join and after a role switch; the map alone starts with none.
  const startingSelection = (list: ReadonlyArray<OperationalObject>, context: PluginTargetContext): ObjectId | null =>
    mapSurface || !activePlugin ? null : startingControllerId(list, activePlugin, context, isSurfacePanelOpen)
  const physicalOperationalCapture = $derived(physicalExplorerOperationalCapture({ placement: placementMode !== null, targetPicking: targetPickingWanted(mapClickContext), controllerSelected: selectedControllerId !== null }))
  const mapStartupFailed = $derived(startupSteps.find(step => step.id === 'map')?.status === 'failed')
  const displaySceneJoin = $derived.by<DeckSceneJoin>(() => {
    if (sceneId !== null) return { state: 'joined' }
    const step = startupSteps.find(candidate => candidate.id === 'scene')
    return step?.status === 'failed' ? { state: 'failed', reason: step.error ?? `${step.label} failed` } : { state: 'joining' }
  })
  const richOperationalUiReady = $derived(!mapVisible || mapReady || mapStartupFailed)
  const debugMapInput = $derived(new URLSearchParams(location.search).get('debugMapInput') === '1')
  const debugStartup = new URLSearchParams(location.search).get('debugStartup') === '1'
  const categoryRows = $derived<ReadonlyArray<CategoryRow>>(categoryRowsForStartingView(allCategoryRows, railConfig))
  const objectById = $derived(new Map(objects.map(object => [object.id, object])))
  const focusedMapObject = $derived(focusedMapObjectId === null ? undefined : objectById.get(focusedMapObjectId))
  const focusedMapObjectLabel = $derived(focusedMapObject?.label ?? null)
  const mapHighlightedObjectIds = $derived([...new Set([
    ...presentationObjectIds,
    ...(focusedMapObject ? [focusedMapObject.id] : []),
  ])])
  const hiddenObjectCategoryIds = $derived(
    Object.entries(categoryMapVisibility).flatMap(([categoryId, visible]) => visible ? [] : [categoryId]),
  )
  const placementCursor = $derived(activePlugin ? placementCursorFor(placementMode, activePlugin) : null)
  const systemStatusTone = $derived<StatusTone>(
    startupHasFailed(startupSteps) ? 'error' : startupIsReady(startupSteps) ? 'ready' : 'working',
  )
  // A surface that fills the pane with a window needs nothing from the base map: its startup neither waits for the
  // map nor fails with it. The map still starts underneath and reports where it always does. The map surface shows
  // the map, so it waits for it as the scene page does.
  const startupAwaitsMap = $derived(mapVisible && (!surfaceMode || mapSurface))
  const awaitedStartupSteps = $derived(startupStepsAwaited(startupSteps, { map: !surfaceMode || mapSurface }))
  const startupModalVisible = $derived(rolePicker === null && (startupModalShouldShow({
    routeMode,
    dismissed: startupDismissed,
    steps: awaitedStartupSteps,
  }) || startupStatusModalOpen))
  const sceneRoles = $derived(sceneDefinition ? sceneRolesOf(sceneDefinition) : null)
  // A surface panel plays the screen's role set; a role switch remounts it.
  const panelRoleSet = $derived(sceneRoles !== null && heldRoleIds !== null ? { declaration: sceneRoles, roleIds: heldRoleIds } : null)
  const describeRoleCommands = $derived.by<RoleCommandsDescriber | undefined>(() => {
    const compiled = sceneDefinition
    const views = activePlugin?.plugins.flatMap(view => view.roles ? [{ pluginId: view.descriptor.id, roles: view.roles }] : []) ?? []
    if (!compiled || views.length === 0) return undefined
    return roleId => views.flatMap(({ pluginId, roles }) => roles.commandsLine(roleId, compiled.pluginConfigs[pluginId]) ?? []).join(' · ') || null
  })
  // The roles this screen shows plugins: every declared role but the unseen ones, and always the held ones.
  const seenRoleIds = $derived(sceneRoles !== null && heldRoleIds !== null ? seenRoleIdsFor(sceneRoles, heldRoleIds, hiddenRoleIds) : null)
  // Reset, signal and delete are controller acts in a role scene; open mode offers them to everyone.
  const controllerControls = $derived(sceneRoles === null || (heldRoleIds !== null && roleClassForRoleSet(sceneRoles, heldRoleIds) === 'controller'))
  // Plugin map features belong to one perspective, like every scene store, and are drawn for the roles this tab sees.
  // The map presents objects again when the roles the screen sees change; constant in open mode.
  const mapPresentationKey = $derived(JSON.stringify(seenRoleIds))
  const mapFeatureDataKey = $derived(JSON.stringify([perspectiveEpoch, pluginDataRevisions, seenRoleIds]))
  // Only while an active plugin draws the selected object differently does a selection change redraw plugin map features.
  const mapFeaturesFollowSelection = $derived(activePlugin?.presentation.mapFeaturesFollowSelection === true)
  const mapFeatureRevisionKey = $derived(mapFeaturesFollowSelection ? JSON.stringify([mapFeatureDataKey, selectedControllerId]) : mapFeatureDataKey)

  // The theme this page's address names: an external screen's. A choice made on such a screen is the screens' own (theme.ts).
  const addressTheme = screenView?.theme ?? null
  const toggleTheme = (): void => {
    theme = toggleThemeMode(addressTheme)
  }
  // The choice changed in another frame or tab of this browser (another screen of the same room, say): follow it at once.
  const followStoredTheme = (event: StorageEvent): void => {
    const next = themeAfterStorageChange(event, addressTheme)
    if (next === null) return
    theme = next
    applyTheme(next)
  }

  const setCategoryMapVisibility = (categoryId: string, visible: boolean): void => {
    if ((categoryMapVisibility[categoryId] ?? true) === visible) return
    categoryMapVisibility = {
      ...categoryMapVisibility,
      [categoryId]: visible,
    }
  }

  const toggleCategoryMapVisibility = (categoryId: string): void => {
    setCategoryMapVisibility(categoryId, !(categoryMapVisibility[categoryId] ?? true))
  }

  const setSurfacePanelOpen = (panelId: string, open: boolean): void => {
    surfacePanelOpen = { ...surfacePanelOpen, [panelId]: open }
  }

  const toggleSurfacePanel = (panelId: string): void => {
    const panel = surfacePanels.find(candidate => candidate.id === panelId)
    if (!panel) return
    if (armedPanelStays(panelId, mapTargetPanelContribution, panelMapTargetings)) { status = 'Finish or cancel the armed order before hiding this panel'; return }
    setSurfacePanelOpen(panelId, !surfacePanelIsOpen(panel, surfacePanelOpen))
  }

  const focusMapTarget = (target: MapFocusTarget): void => {
    mapFocusRevision += 1
    mapFocusRequest = { revision: mapFocusRevision, target }
  }

  const focusOnMapObject = (position: GeoJsonPoint['coordinates'], zoom?: number): void => {
    focusMapTarget({ kind: 'view', center: [position[0], position[1]], zoom: zoom ?? Math.max(9, panelMapView?.zoom ?? 9), bearing: panelMapView?.bearing ?? 0 })
  }

  $effect(() => {
    if (routeFocus === null || mapFocusRequested || !startupDismissed || !mapReady || !mapVisible || !activePlugin) return
    const object = objectById.get(routeFocus)
    mapFocusRequested = true
    untrack(() => {
      if (!object?.spatial.position) {
        commandFeedback = noteAction(commandFeedback, 'The requested object is unavailable on this map.')
        return
      }
      setCategoryMapVisibility(presentationFor(object).categoryId, true)
      focusedMapObjectId = object.id
      focusOnMapObject(object.spatial.position.point.coordinates)
      if (routeElement !== null) {
        if (!observedAssetObjects.some(asset => asset.id === object.id)) {
          commandFeedback = noteAction(commandFeedback, 'The requested object has no available equipment display.')
          return
        }
        // An element may be absent from the whole asset's overview. Ask the
        // owner to resolve its default detail and local topology instead of
        // trying to select it on a drawing that does not contain it.
        if (sceneId === null) throw new Error('Equipment focus requires a joined scene')
        requestDisplayWindow({ kind: 'subject', sceneId: sceneId, subject: `${object.id}#${routeElement}` }, false)
      }
    })
  })

  $effect(() => {
    if (surfaceMode || routeFocus !== null || planningGuideOpened || !planningDemoHref || !viewControls || !startupDismissed || foregroundProcedure) return
    planningGuideOpened = true
    void viewControls.revealGuide(false)
  })

  // Plugin-rail layer-group visibility. Active plugin contributes mapLayerGroups
  // (e.g. electric grid: lines, cables, substations); the rail renders
  // toggles and writes here; OperationalMap re-applies on change.
  /** The plugin whose runtime tells marks that move; a scene has one at most. */
  const movingMarksPlugin = $derived(activePlugin?.plugins.find(plugin => plugin.presentation.movingMarks !== undefined))
  let movingMarks = $state.raw<MarksMoved | null>(null)
  const activeMapLayerGroups = $derived.by(() => {
    const own = activePlugin?.presentation.mapLayerGroups ?? emptyMapLayerGroups, marks = movingMarksPlugin?.presentation.movingMarks
    return marks === undefined ? own : [...own, marks.layerGroup]
  })
  /** Where a panel shows the marks from near by; said to their plugin at once and then every few seconds. */
  let marksWatchedAt: readonly [number, number] | null = null
  let marksSaidAt: readonly [number, number] | null = null
  const marksWatcher = crypto.randomUUID()
  // One that is lost is made good by the next.
  const sayWatched = (said: Omit<MarksWatch, 'watcher'>, watcher: string): void => {
    const capabilityId = movingMarksPlugin?.presentation.movingMarks?.watchCapabilityId
    if (capabilityId !== undefined && sceneId !== null) querySceneCapability(sceneId, capabilityId, { ...said, watcher }).catch(() => {})
  }
  const sayMarksWatched = (): void => {
    marksSaidAt = marksWatchedAt
    if (marksWatchedAt !== null) sayWatched({ at: [...marksWatchedAt], ...(movingMarkChosen === null ? {} : { mark: movingMarkChosen }) }, marksWatcher)
  }
  /** m: a ride that has come this far since it was last said is said at once: people are to be there before it. */
  const WATCH_AGAIN_M = 60
  const watchMarks = (at: readonly [number, number] | null): void => {
    marksWatchedAt = at
    if (at !== null && (marksSaidAt === null || metresApart(marksSaidAt, at) > WATCH_AGAIN_M)) sayMarksWatched()
    if (at === null) marksSaidAt = null
  }
  /** What a map that is close in shows, where people are drawn: said once it rests, and then every few seconds. */
  const mapWatched = $derived.by((): Omit<MarksWatch, 'watcher'> | null => {
    if (panelMapView === null || panelMapView.zoom < PEOPLE_FROM_ZOOM) return null
    const [west, south, east, north] = panelMapView.bounds, at: [number, number] = [(west + east) / 2, (south + north) / 2]
    return { at, map: Math.max(50, Math.min(500, metresApart(at, [east, north]))) }
  })
  const sayMapWatched = (): void => { if (mapWatched !== null) sayWatched(mapWatched, `${marksWatcher}:map`) }
  $effect(() => {
    if (mapWatched === null) return
    const rests = window.setTimeout(() => untrack(sayMapWatched), 300)
    return () => window.clearTimeout(rests)
  })
  runOnMount(() => {
    const timer = window.setInterval(() => { sayMarksWatched(); sayMapWatched() }, WATCH_MS)
    return () => window.clearInterval(timer)
  })
  const movingMarkChosen = $derived.by(() => {
    const panelId = movingMarksPlugin?.presentation.movingMarks?.panelId, item = panelId === undefined ? null : pluginPanelSelections[panelId] ?? null
    return item !== null && item.startsWith('mark:') ? item.slice('mark:'.length) : null
  })
  const selectMovingMark = (markId: string): void => {
    const panelId = movingMarksPlugin?.presentation.movingMarks?.panelId
    if (panelId === undefined || !surfacePanels.some(panel => panel.id === panelId)) return
    pluginPanelSelections = { ...pluginPanelSelections, [panelId]: `mark:${markId}` }
    setSurfacePanelOpen(panelId, true)
  }
  const activePluginFeatureLayers = $derived(activePlugin?.presentation.mapFeatureLayers ?? emptyMapFeatureLayers)
  const activePluginFeatureSourcePluginIds = $derived(activePlugin?.mapFeatureSourcePluginIds ?? emptyStringArray)
  const activeReferenceDatasetIds = $derived(activePlugin?.referenceDatasetIds?.map(String) ?? emptyStringArray)
  const activeReferenceStyles = $derived(activePlugin?.referenceStyles ?? emptyReferenceStyles)
  const activeMapLegends = $derived(activePlugin?.presentation.mapLegends ?? emptyMapLegends)
  const activeLiveMapLayers = $derived(activePlugin
    ? activePlugin.plugins.flatMap(plugin => (plugin.presentation.liveMapLayers ?? []).map(layer => ({ pluginId: plugin.descriptor.id, layer })))
    : emptyLiveMapLayers)
  const activePhysicalLayoutBindings = $derived<ReadonlyArray<PhysicalLayoutBinding>>(activePlugin?.plugins.flatMap(plugin => plugin.physicalScenes === undefined ? [] : [{ pluginId: plugin.descriptor.id, contribution: plugin.physicalScenes }]) ?? [])
  let alarmStripBottom = $state(0)
  const setAlarmStripBounds = (box: { readonly bottom: number } | null): void => { alarmStripBottom = box?.bottom ?? 0 }
  const queryLiveMapLayer = async (request: PluginMapFeatureQuery, signal: AbortSignal): Promise<unknown> => {
    const openSceneId = sceneId
    if (!openSceneId) throw new Error('live map layers query a scene, and none is joined')
    return await querySceneCapability(openSceneId, request.capabilityId, request.input, { signal })
  }
  // Only the choices this tab made, restored with the scene view record; every reader gives a group absent here its `defaultVisible`.
  let mapLayerGroupVisibility = $state<Record<string, boolean>>({})
  const toggleMapLayerGroup = (groupId: string): void => {
    mapLayerGroupVisibility = {
      ...mapLayerGroupVisibility,
      [groupId]: !(mapLayerGroupVisibility[groupId] ?? activeMapLayerGroups.find(g => g.id === groupId)?.defaultVisible ?? true),
    }
  }

  const currentPluginTime = (): IsoTimestamp | undefined =>
    simulationTimeAt(clock)

  const requireActivePlugin = (): ActivePluginViews => {
    if (!activePlugin) throw new Error('scene plugins are not loaded')
    return activePlugin
  }

  const presentationComposer = createPluginPresentationComposer({
    getContext: () => {
      const currentTime = currentPluginTime()
      return {
        plugin: activePlugin,
        objects,
        ...(currentTime === undefined ? {} : { currentTime }),
        ...(seenRoleIds === null ? {} : { seenRoleIds }),
      }
    },
  })

  const presentationFor = (
    object: OperationalObject,
    options: { readonly tier?: PluginObjectPresentationTier } = {},
  ): PluginObjectPresentation => {
    return presentationComposer.present(object, options)
  }

  const fitSelectedTarget = $derived(fitObjectsTarget(selectedControllerId === null ? [] : objects.filter(object => object.id === selectedControllerId)))
  // The map's view group (`camera-control.ts`): the switch between light and dark mode and, with a selection on the map, Fit selection.
  const selectionOnMap = $derived(fitSelectedTarget !== null)
  const cameraButtons = $derived(sceneViewButtons({ theme, selectionOnMap }))
  const viewAlarmCount = $derived(alertRows(objects, object => ({ label: object.label, categoryId: presentationFor(object).categoryId })).filter(row => row.priority !== 'none' && unacknowledged(row)).length)
  // The scene's alarm sound (alarm-sound/scene-page.ts), from the alerts of the plugins that annunciate audibly. Its toggle
  // stands in the map's lower-right control stack where the map's corner is in sight, else alone in the screen's
  // lower-right corner: on a display, dashboard or procedure screen, and under a display window that fills the page.
  let alarmSoundView = $state.raw<AlarmSoundView>({ kind: 'quiet' })
  let pageAlarmSound = $state.raw<PageAlarmSound | null>(null)
  let displayWindowFills = $state(false)
  /** The row the Alarms and Guide bar takes at the bottom edge while a display is open (SceneViewControls). */
  let dockRow = $state(0)
  let displayWindowBottom = $state<number | null>(null)
  const audibleObjects = $derived(objects.filter(object => activePlugin?.pluginForObject(object).ui?.audibleAlarms === true))
  const audibleAlertRows = $derived(alertRows(audibleObjects, object => ({ label: object.label, categoryId: presentationFor(object).categoryId })))
  $effect(() => { pageAlarmSound?.update(audibleAlertRows, audibleObjects.length > 0) })
  $effect(() => { pageAlarmSound?.rest(screenPaused) })
  const alarmSoundOnMap = $derived(mapVisible && (!surfaceMode || mapSurface) && !(displayWindowOpen && displayWindowFills))
  const pressAlarmSound = (): void => pageAlarmSound?.press()
  $effect(() => {
    const key = viewPreferencesKey
    if (key === null) return
    try { writeSceneViewPreferences(sessionStorage, key, { guidance: guidancePreferences, alarms: alarmStripVisible, layout: layoutControlsVisible, panels: surfacePanelOpen, layers: mapLayerGroupVisibility, weather: weatherLayerVisible, categories: categoryMapVisibility, layoutMode }) } catch { /* A denied storage getter must not prevent local presentation. */ }
  })
  const actOnCamera = (id: SceneViewActionId): void => {
    if (id === 'theme') { toggleTheme(); return }
    const target = fitSelectedTarget
    if (!target) throw new Error(`Camera action is unavailable: ${id}`)
    guidanceSession?.manualCamera()
    focusMapTarget(target)
  }
  const setGuidanceMode = (mode: SceneViewPreferences['guidance']['mode']): void => {
    guidancePreferences = { ...guidancePreferences, mode, ...(mode === 'running' ? { dismissedId: null } : {}) }
  }
  const markGuidancePresented = (id: string): void => {
    if (sceneState?.guidance?.id === id && guidancePreferences.presentedId !== id) guidancePreferences = { ...guidancePreferences, presentedId: id }
  }

  const clearPresentation = (request: PresentationRequest): void => {
    if (presentationOwner !== request.id) return
    presentationObjectIds = []
    presentationElement?.classList.remove('world-presentation-target')
    presentationElement = null
    presentationOwner = null
  }
  const markPresentation = (request: PresentationRequest, element: HTMLElement): void => {
    presentationElement?.classList.remove('world-presentation-target')
    presentationElement = element
    presentationOwner = request.id
    element.classList.add('world-presentation-target')
  }
  const waitForPresentation = (request: PresentationRequest, signal: AbortSignal, waiters: Map<number, (result: PresentationApplication) => void>, sequence: number): Promise<PresentationApplication> => new Promise(resolve => {
    const finish = (result: PresentationApplication): void => { clearTimeout(timer); signal.removeEventListener('abort', aborted); waiters.delete(sequence); resolve(result) }
    const aborted = (): void => { if (waiters === presentationMapWaiters) cancelledMapFocusRevision = sequence; finish({ status: signal.reason === 'manual-camera' ? 'superseded' : signal.reason === 'expired' ? 'expired' : 'cancelled', reason: 'The owning presentation cue was interrupted' }) }
    const timer = setTimeout(() => finish({ status: 'unavailable', reason: 'The target did not confirm presentation before the request expired' }), Math.max(0, Date.parse(request.expiresAt) - Date.now()))
    waiters.set(sequence, finish)
    signal.addEventListener('abort', aborted, { once: true })
    if (signal.aborted) aborted()
  })
  const applyPresentation = async (request: PresentationRequest, signal: AbortSignal, cameraAllowed: boolean): Promise<PresentationApplication> => {
    const current = (): void => {
      signal.throwIfAborted()
      if (Date.parse(request.expiresAt) <= Date.now()) throw new Error('This presentation request expired before the target became ready')
      const recipient = guidanceScreen.recipient
      const exactSubject = (subject: PresentationRequest['target']['subject']): boolean => subject.workspaceId === request.recipient.subject.workspaceId && subject.moduleId === request.recipient.subject.moduleId && subject.type === request.recipient.subject.type && subject.id === request.recipient.subject.id
      if (!exactSubject(request.target.subject) || !recipient || !exactSubject(recipient.subject) || recipient.leaseId !== request.recipient.leaseId || recipient.documentId !== request.recipient.documentId) throw new Error('This presentation request no longer owns the current World document')
    }
    current()
    const requireWorldControls = (): void => {
      if (foregroundProcedure) throw new Error('Close Procedures to use World controls')
    }
    const target = request.target, action = request.action
    const bounds = surfaceShell?.getBoundingClientRect()
    if (document.hidden || !bounds || bounds.width <= 0 || bounds.height <= 0) throw new Error('The World surface is not visible; reopen it and request Show again')
    if (action.kind === 'explain') {
      requireWorldControls()
      await viewControls?.revealGuide(false)
      await tick()
      current()
      requireWorldControls()
      const cue = document.querySelector<HTMLElement>('[aria-label="Current presentation cue"]')
      if (!cue) throw new Error('The explanation card did not mount')
      cue.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      return { status: 'applied' }
    }
    if (target.type === 'world.control') {
      if (target.id === 'assistant') throw new Error('Use a composer draft to open the exact scene Assistant with acknowledged delivery; this control cannot confirm opening')
      if (target.id === 'dashboard') {
        if (action.kind !== 'reveal') throw new Error('The dashboard control supports reveal; highlight an exact displayed object or element')
        requestDisplayWindow({ kind: 'dashboard' }, false)
        return waitForPresentation(request, signal, presentationDisplayWaiters, displayWindowRequestSequence)
      }
      if (target.id !== 'guide' && target.id !== 'alarms') throw new Error('This World control is unavailable')
      requireWorldControls()
      if (action.kind === 'reveal') {
        if (target.id === 'alarms') alarmStripVisible = true
        else await viewControls?.revealGuide(false)
        current()
      }
      if (action.kind !== 'reveal' && action.kind !== 'highlight') throw new Error('This control supports reveal or highlight')
      await tick()
      current()
      requireWorldControls()
      const controlId = action.kind === 'highlight' ? `scene-${target.id}-trigger`
        : target.id === 'guide' ? 'scene-guide-options' : 'scene-alert-strip'
      const element = document.getElementById(controlId)
      if (!element) throw new Error('The World control is not mounted')
      if (action.kind === 'highlight') markPresentation(request, element)
      return { status: 'applied' }
    }
    if (target.type === 'world.panel') {
      const panel = surfacePanels.find(panel => panel.id === target.id)
      if (!panel || !richOperationalUiReady) throw new Error('This declared plugin panel is unavailable')
      if (action.kind !== 'reveal' && action.kind !== 'highlight') throw new Error('This panel supports reveal or highlight')
      await loadSurfacePanel(panel.id)
      current()
      setSurfacePanelOpen(panel.id, true)
      await tick()
      current()
      const element = document.getElementById(`world-panel-${panel.id}`)?.firstElementChild
      if (!(element instanceof HTMLElement)) throw new Error('The plugin panel did not mount')
      if (action.kind === 'highlight') markPresentation(request, element)
      return { status: 'applied' }
    }
    if (target.type !== 'world.object') throw new Error('This World target is unsupported')
    const object = objects.find(object => object.id === target.id)
    if (!object) throw new Error('The target is not available in this inspection picture')
    if (action.kind === 'reveal' && observedAssetObjects.some(asset => asset.id === object.id) || target.part !== undefined && (action.kind === 'highlight' || action.kind === 'reveal')) {
      if (!observedAssetObjects.some(asset => asset.id === object.id)) throw new Error('This object has no default display in the current scene')
      // The display itself confirms mounting and exact element selection, independently of admission.
      requestDisplayWindow({ kind: 'asset', objectId: object.id, ...(target.part === undefined ? {} : { select: target.part }) }, false)
      return waitForPresentation(request, signal, presentationDisplayWaiters, displayWindowRequestSequence)
    }
    if (target.part !== undefined) throw new Error('An equipment element supports display reveal or highlight; its geometry is owned by the display')
    if (!mapReady || !mapVisible || !object.spatial.position || hiddenObjectCategoryIds.includes(presentationFor(object).categoryId)) throw new Error('The object has no currently visible map position')
    if (action.kind === 'highlight') { presentationOwner = request.id; presentationObjectIds = [object.id]; await tick(); current(); return { status: 'applied' } }
    if (action.kind === 'focus' || action.kind === 'reveal') {
      if (!cameraAllowed) return { status: 'superseded', reason: 'Your map gesture took priority; use Show to request another camera move' }
      if (mapTargeting !== null) throw new Error('Finish or cancel the armed order before a guided camera move')
      if (action.kind === 'reveal') { presentationOwner = request.id; presentationObjectIds = [object.id] }
      const position = object.spatial.position.point.coordinates
      focusOnMapObject(position, action.kind === 'focus' ? action.zoom : undefined)
      return waitForPresentation(request, signal, presentationMapWaiters, mapFocusRevision)
    }
    throw new Error('This object action is unsupported')
  }
  $effect(() => {
    const openSceneId = sceneId, epoch = perspectiveEpoch, roles = JSON.stringify([...(heldRoleIds ?? [])].sort()), ready = richOperationalUiReady && activePlugin !== null && sceneDefinition !== null
    void epoch
    // An external screen has no Leitbild Host above it: no guidance session registers, polls or posts to its parent.
    if (!openSceneId || !ready || externalScreen !== null) return
    const session = untrack(() => createGuidanceSession({
      sceneId: openSceneId, perspective: roles,
      apply: applyPresentation, clear: clearPresentation,
      changed: screen => { guidanceScreen = screen },
      post: message => window.parent.postMessage(message, location.origin),
      storage: { getItem: key => sessionStorage.getItem(key), setItem: (key, value) => sessionStorage.setItem(key, value), removeItem: key => sessionStorage.removeItem(key) },
    }))
    guidanceSession = session
    return () => {
      session.stop()
      for (const settle of presentationMapWaiters.values()) settle({ status: 'unavailable', reason: 'The scene or perspective changed' })
      for (const settle of presentationDisplayWaiters.values()) settle({ status: 'unavailable', reason: 'The scene or perspective changed' })
      guidanceSession = null
      guidanceScreen = { recipient: null, guide: null, suggestion: null, cue: null, busy: false, error: null, restored: false, explored: false }
    }
  })

  let previousPresentationFilter: string | null = null
  $effect(() => {
    const key = JSON.stringify(seenRoleIds)
    if (previousPresentationFilter !== null && previousPresentationFilter !== key) untrack(() => guidanceSession?.invalidateSurface())
    previousPresentationFilter = key
  })

  const detailPresentationFor = async (object: OperationalObject): Promise<PluginObjectPresentation> => {
    const presentation = presentationFor(object, { tier: 'detail' })
    const openSceneId = sceneId
    if (!openSceneId) return presentation
    const requests = activePlugin?.presentation.contextualFieldQueries?.(object) ?? []
    const fields = await Promise.all(requests.map(async request => {
      const result = await invokeSceneCapability(openSceneId, { capabilityId: request.capabilityId, input: request.input })
      return request.toFields(result.result)
    }))
    return { ...presentation, fields: [...presentation.fields, ...fields.flat()] }
  }

  const mapPresentationFor = (object: OperationalObject): PluginObjectPresentation =>
    presentationFor(object, { tier: 'map' })

  const statusPresentationFor = (object: OperationalObject): PluginObjectStatusPresentation =>
    presentationFor(object).status ?? {
      tone: 'idle',
      label: object.operational.status,
      indicator: { shape: 'dot' },
    }

  const mapFeaturesFor = createMapFeatureLoader({
    plugin: () => activePlugin,
    objects: () => objects,
    sceneId: () => sceneId,
    currentTime: currentPluginTime,
    seenRoleIds: () => seenRoleIds,
    selectedObjectId: () => selectedControllerId,
    dataRevision: () => mapFeatureDataKey,
    onWarnings: messages => { mapWarnings = messages.join(' · ') },
  })

  const hasNewInfo = (object: OperationalObject): boolean => {
    if (!activePlugin) return false
    const presentation = presentationFor(object)
    if (presentation.noteworthyUpdates !== true) return false
    return (seenRevisions.get(object.id) ?? object.revision) < object.revision
  }

  const markSeen = (object: OperationalObject): void => {
    if ((seenRevisions.get(object.id) ?? -1) >= object.revision) return
    seenRevisions = new Map([...seenRevisions, [object.id, object.revision]])
  }

  const markStartup = (label: string): void => {
    if (!debugStartup) return
    const atMs = performance.now()
    const first = startupDebugMarks[0]?.atMs ?? atMs
    startupDebugMarks = [...startupDebugMarks, { label, atMs, deltaMs: atMs - first }]
    performance.mark(`leitbild-startup:${startupDebugGeneration}:${label}`)
  }

  const resetStartupDebug = (): void => {
    startupDebugGeneration += 1
    startupDebugReported = false
    startupDebugMarks = []
    markStartup('begin')
  }

  const reportStartupDebug = (): void => {
    if (!debugStartup || startupDebugReported) return
    startupDebugReported = true
    console.table(startupDebugMarks.map(mark => ({
      step: mark.label,
      elapsedMs: Number(mark.deltaMs.toFixed(1)),
    })))
  }

  const currentInternalDiagnostics = (): InternalDiagnosticsSnapshot => {
    const currentMapConfig = mapConfig
    const center = currentMapConfig?.center.coordinates
    return {
      capturedAt: new Date().toISOString(),
      appVersion,
      route: routeDiagnostics(),
      browser: browserDiagnostics(),
      startup: {
        status,
        commandStatus: placement.placementText() || commandFeedbackText(commandFeedback.line),
        dismissed: startupDismissed,
        statusModalOpen: startupStatusModalOpen,
        steps: startupSteps,
        marks: startupDebugMarks,
      },
      scene: {
        id: sceneId,
        expectedPreparedId: expectedRealtimePreparedId,
        snapshotReady,
        realtimeAttached,
        mapReady,
        selectedControllerId,
      },
      compiled: sceneDiagnosticsFor(sceneDefinition, objects),
      presentation: presentationComposer.diagnostics(),
      map: {
        visible: mapVisible,
        ready: mapReady,
        config: {
          center: center ? [center[0], center[1]] : null,
          zoom: currentMapConfig?.zoom ?? null,
          layers: currentMapConfig?.layers ?? [],
        },
        layerGroups: activeMapLayerGroups.map(group => ({
          id: group.id,
          visible: mapLayerGroupVisibility[group.id] ?? group.defaultVisible,
        })),
        referenceDatasetIds: activeReferenceDatasetIds,
        runtime: latestMapRuntimeDiagnostics,
      },
      performance: {
        map: mapPerformanceDiagnostics.snapshot(),
        longTasks: longTaskMonitor?.snapshot() ?? {
          supported: false,
          sampleCount: 0,
          worst: null,
          recent: [],
        },
        resources: resourceDiagnostics(),
        capabilityQueries: capabilityQueryDiagnostics(),
      },
    }
  }

  const clearInternalDiagnostics = (): void => {
    mapPerformanceDiagnostics.clear()
    presentationComposer.reset()
    longTaskMonitor?.clear()
    clearCapabilityQueryDiagnostics()
    performance.clearResourceTimings()
  }

  const runWhenIdle = (task: () => void): void => {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(task, { timeout: 2_000 })
      return
    }
    setTimeout(task, 250)
  }

  const preloadOptionalUiAfterReady = (): void => {
    if (postReadyPreloadStarted) return
    if (mapVisible && !mapReady) return
    if (activePlugin?.plugins.some(plugin => plugin.ui?.displayOnPress === true) !== true) return
    postReadyPreloadStarted = true
    runWhenIdle(() => {
      void (async (): Promise<void> => {
        try {
          markStartup('process-display-preload:start')
          await loadDisplayWindow()
          markStartup('process-display-preload:done')
        } catch (err) {
          if (debugStartup) console.warn(err)
        }
      })()
    })
  }

  const loadOperationalMap = async (): Promise<OperationalMapComponent> => {
    if (OperationalMap) return OperationalMap
    operationalMapLoadPromise ??= (async (): Promise<OperationalMapComponent> => {
      const module = await import('../OperationalMap.svelte')
      return module.default
    })()
    try {
      const component = await operationalMapLoadPromise
      OperationalMap = component
      return component
    } catch (err) {
      operationalMapLoadPromise = null
      throw err
    }
  }

  // A surface other than the map never loads the map: no WebGL context and no map bundle under a display or procedures.
  const surfaceWantsMap = !surfaceMode || mapSurface

  const preloadOperationalMapModule = (): void => {
    if (!surfaceWantsMap || OperationalMap || operationalMapLoadPromise) return
    markStartup('map-module:preload:start')
    void (async (): Promise<void> => {
      try {
        await loadOperationalMap()
        markStartup('map-module:preload:done')
      } catch (err) {
        if (debugStartup) console.warn('Operational map preload failed:', err)
      }
    })()
  }

  // A display or procedures surface opens its window as soon as the scene is joined: its code loads while the page joins.
  const preloadSurfaceWindow = (): void => {
    if (surfaceRoute.kind !== 'surface') return
    const kind = surfaceRoute.surface.kind
    const load = kind === 'display' || kind === 'dashboard' ? loadDisplayWindow : kind === 'procedures' ? loadProcedureSystemModal : null
    if (load === null) return
    markStartup('surface-window-preload:start')
    load().then(() => markStartup('surface-window-preload:done'), (err: unknown) => { if (debugStartup) console.warn('Surface window preload failed:', err) })
  }

  const loadCreateObjectModal = async (): Promise<void> => {
    if (CreateObjectModal) return
    const module = await import('../CreateObjectModal.svelte')
    CreateObjectModal = module.default
  }

  const loadSettingsModal = async (): Promise<void> => {
    if (SettingsModal) return
    const module = await import('../SettingsModal.svelte')
    SettingsModal = module.default
  }

  const loadDisplayWindow = async (): Promise<void> => {
    if (DisplayWindow) return
    displayWindowLoadPromise ??= (async (): Promise<DisplayWindowComponent> => {
      const module = await import('../process-display/DisplayWindow.svelte')
      return module.default
    })()
    try {
      DisplayWindow = await displayWindowLoadPromise
    } catch (err) {
      displayWindowLoadPromise = null
      throw err
    }
  }

  const loadSurfacePanel = async (panelId: string): Promise<void> => {
    if (surfacePanelComponents[panelId]) return
    const panel = surfacePanels.find(candidate => candidate.id === panelId)
    if (!panel) throw new Error(`unknown plugin surface panel: ${panelId}`)
    let loading = surfacePanelLoadPromises.get(panelId)
    if (!loading) {
      loading = panel.load().then(module => module.default)
      surfacePanelLoadPromises.set(panelId, loading)
    }
    try {
      const component = await loading
      surfacePanelComponents = { ...surfacePanelComponents, [panelId]: component }
    } catch (error) {
      surfacePanelLoadPromises.delete(panelId)
      throw error
    }
  }

  const loadProcedureSystemModal = async (): Promise<void> => {
    if (ProcedureSystemModal) return
    procedureSystemModalLoadPromise ??= (async (): Promise<ProcedureSystemModalComponent> => {
      const module = await import('../procedures/ProcedureSystemModal.svelte')
      return module.default
    })()
    try {
      ProcedureSystemModal = await procedureSystemModalLoadPromise
    } catch (err) {
      procedureSystemModalLoadPromise = null
      throw err
    }
  }

  const startStep = (id: StartupStepId): void => {
    markStartup(`${id}:start`)
    startupSteps = startStartupStep(startupSteps, id)
  }

  const completeStep = (id: StartupStepId): void => {
    if (startupSteps.find(step => step.id === id)?.status === 'done') return
    markStartup(`${id}:done`)
    startupSteps = completeStartupStep(startupSteps, id)
  }

  const failStep = (id: StartupStepId, err: unknown): void => {
    const message = err instanceof Error ? err.message : String(err)
    markStartup(`${id}:failed`)
    startupSteps = failStartupStep(startupSteps, id, message)
    status = message
  }

  const mapRuntimeDetails = (snapshot: MapRuntimeDiagnosticsSnapshot) => {
    const phases = snapshot.phases.map(phase => ({
      label: phase.phase,
      value: phase.completedAtMs
        ? `${phase.status} · ${((phase.completedAtMs - phase.startedAtMs) / 1000).toFixed(1)}s`
        : phase.status,
    }))
    const details = runtimeDiagnosticDetails(snapshot).slice(0, 12)
    const performanceDetails = snapshot.performance?.summaryDetails.slice(0, 7).map(detail => ({
      label: `Perf ${detail.label}`,
      value: detail.value,
    })) ?? []
    return [
      ...phases,
      ...performanceDetails,
      ...details,
      ...(snapshot.latestError
        ? [{ label: 'Latest error', value: snapshot.latestError.message }]
        : []),
    ]
  }

  const handleMapDiagnostic = (snapshot: MapRuntimeDiagnosticsSnapshot): void => {
    latestMapRuntimeDiagnostics = snapshot
    startupSteps = setStartupStepDetails(startupSteps, 'map', mapRuntimeDetails(snapshot))
  }

  const completeReadyWhenReady = (): void => {
    if (!snapshotReady || !realtimeAttached) return
    if (startupAwaitsMap && !mapReady) return
    if (startupSteps.find(step => step.id === 'objects')?.status !== 'done' || startupHasFailed(awaitedStartupSteps)) return
    completeStep('ready')
    startupDismissed = true
    reportStartupDebug()
    preloadOptionalUiAfterReady()
  }

  const completeObjectsWhenReady = async (): Promise<void> => {
    if (!snapshotReady) return
    if (startupAwaitsMap && !mapReady) return
    const generation = surfaceLoadGeneration
    startStep('objects')
    await tick()
    if (generation !== surfaceLoadGeneration || !snapshotReady || (startupAwaitsMap && !mapReady)) return
    completeStep('objects')
    completeReadyWhenReady()
  }

  const loadSurfaceForScene = async (preparedId: string): Promise<void> => {
    const generation = ++surfaceLoadGeneration
    if (sceneDefinition?.id !== preparedId) throw new Error(`The scene ${preparedId} is not the one this page has joined`)
    const compiled = sceneDefinition
    if (compiled.view.map && surfaceWantsMap) {
      mapReady = false
      startStep('map')
      markStartup('map-module:start')
      void (async (): Promise<void> => {
        try {
          await loadOperationalMap()
          if (generation !== surfaceLoadGeneration) return
          markStartup('map-module:done')
        } catch (err) {
          if (generation !== surfaceLoadGeneration) return
          failStep('map', err)
        }
      })()
      return
    }
    OperationalMap = null
    mapReady = false
    completeStep('map')
  }

  const closeStartupModal = (): void => {
    startupDismissed = true
    startupStatusModalOpen = false
  }

  const openStatusModal = (): void => {
    startupStatusModalOpen = true
  }

  const openSettings = (): void => {
    settingsModalOpen = true
    void loadSettingsModal()
  }

  const refreshExecution = async (): Promise<void> => {
    if (!sceneId) return
    try {
      const ticket = clockOrder.readAsked()
      applyExecution(await fetchSceneExecution(sceneId), ticket)
    } catch (err) {
      status = err instanceof Error ? err.message : String(err)
    }
  }
  /** An execution read: this page's own, or one another screen of the scene asked for (a read counts from its arrival). */
  const applyExecution = (state: ScenePlaybackState, ticket: ReturnType<typeof clockOrder.readAsked> = clockOrder.readAsked()): void => {
    executionState = state
    const reading = executionClockReading(state)
    if (reading && clockOrder.readApplies(ticket)) clock = reading
  }

  const goToStartPage = (): void => {
    window.location.assign('/')
  }

  const nextFloatingWindowId = (prefix: string, objectId: ObjectId): string => {
    floatingWindowSequence += 1
    return `${prefix}:${objectId}:${floatingWindowSequence}`
  }

  const closeDisplayWindow = (): void => {
    for (const settle of presentationDisplayWaiters.values()) settle({ status: 'unavailable', reason: 'You closed the display before it confirmed presentation' })
    displayWindowOpen = false
    displayWindowRequest = null
    const returnFocus = displayWindowReturnFocus
    displayWindowReturnFocus = null
    if (returnFocus?.isConnected) returnFocus.focus()
  }

  // Opened (or jumped) from the rail, the window takes focus and gives it back
  // on close; opened from chat, it leaves focus with the conversation.
  const requestDisplayWindow = (target: DisplayWindowTarget, focus: boolean): void => {
    if (focus) {
      const active = document.activeElement
      displayWindowReturnFocus = active instanceof HTMLElement ? active : null
    } else if (!displayWindowOpen) {
      displayWindowReturnFocus = null
    }
    displayWindowRequestSequence += 1
    displayWindowRequest = { sequence: displayWindowRequestSequence, target, focus }
    displayWindowOpen = true
    const requestedSequence = displayWindowRequestSequence, requestedEpoch = perspectiveEpoch
    void (async (): Promise<void> => {
      try {
        await loadDisplayWindow()
      } catch (err) {
        if (requestedEpoch !== perspectiveEpoch || displayWindowRequest?.sequence !== requestedSequence) return
        closeDisplayWindow()
        status = `Could not open the process display window: ${err instanceof Error ? err.message : String(err)}`
      }
    })()
  }

  const openProcessDisplay = (object: OperationalObject): void => {
    if (!observedAssetObjects.some(asset => asset.id === object.id)) return
    requestDisplayWindow({ kind: 'asset', objectId: object.id }, true)
  }

  // The scene's Assistant room, which the display window's plugin tools offer where the Host offers it on this page.
  const openSceneAssistant = (): void => {
    if (sceneId === null) throw new Error('the scene\'s Assistant was offered before the scene was joined')
    requestSceneAssistant({ workspaceId: activeWorkspaceId(), sceneId }, { parent: window.parent, origin: location.origin })
  }

  /** An alarm strip group's unit display, its first-out selected (W2.8); undefined where the object has none. */
  const openStripDisplay = (objectId: string): ((elementId: string | undefined) => void) | undefined =>
    observedAssetObjects.some(asset => asset.id === objectId)
      ? elementId => requestDisplayWindow({ kind: 'asset', objectId, ...(elementId === undefined ? {} : { select: elementId }) }, true)
      : undefined

  const procedureUnitContexts = $derived(objects.flatMap(object => {
    const provider = activePlugin?.pluginForObject(object).procedures
    const plantId = provider?.scopeIdForObject(object) ?? null
    return provider === undefined || plantId === null
      ? []
      : [{
          plantId,
          provider,
          targetObjectId: object.id,
          label: object.label,
          status: statusPresentationFor(object),
        }]
  }))

  // The window steps through the defaults of the assets the scene observes (their plugin declares observations), in
  // rail order; those the rail does not list follow.
  const observedAssetObjects = $derived.by<ReadonlyArray<OperationalObject>>(() => {
    const plugin = activePlugin
    if (plugin === null) return []
    return observedAssetsOf(categoryRows.flatMap(row => row.objects), objects, object => pluginObserves(plugin.pluginForObject(object).descriptor))
  })

  // The rail's categories holding several observed assets: the scene's dashboard offers to compare each side by side (R4 B4).
  const dashboardCollections = $derived(categoryRows.flatMap(row => {
    const count = row.objects.filter(object => observedAssetObjects.includes(object)).length
    return count >= 2 ? [{ category: row.category.id, label: row.category.label, count }] : []
  }))

  const procedureSystemWindowModels = $derived<ReadonlyArray<ProcedureSystemWindowModel>>(
    procedureSystemWindows.flatMap((entry, index) => {
      const object = objectById.get(entry.objectId)
      if (object === undefined) return []
      const provider = activePlugin?.pluginForObject(object).procedures
      const plantId = provider?.scopeIdForObject(object) ?? null
      return plantId === null || provider === undefined ? [] : [{ ...entry, object, plantId, provider, index }]
    }),
  )
  const foregroundProcedure = $derived(Boolean(ProcedureSystemModal && sceneId && procedureSession && procedureSystemWindowModels.length))
  const mapGuidanceVisible = $derived(!surfaceMode && guidanceOverlayVisible && !displayWindowOpen && !foregroundProcedure)
  const visibleGuidanceBottom = $derived(mapGuidanceVisible ? guidanceBottom : 0)
  const timelineOutcome = $derived(sceneState?.timeline?.executions?.filter(cue => cue.status !== 'complete')
    .map(cue => `${cue.cueId}: ${cue.status}; ${cue.actions.filter(action => action === 'accepted').length}/${cue.actions.length} accepted`).join(' · ') ?? '')
  let dismissedTimelineOutcome = $state('')
  const dismissGuidance = (): void => {
    const guidance = sceneState?.guidance
    if (!guidance) return
    guidancePreferences = { ...guidancePreferences, dismissedId: guidance.id }
    if (document.activeElement?.closest('.scene-guidance')) document.getElementById('scene-guide-trigger')?.focus({ preventScroll: true })
  }
  const dismissMapNotice = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || foregroundProcedure || displayWindowOpen) return
    if (event.target instanceof Element && event.target.closest('[role="dialog"], dialog, input, textarea, select, [contenteditable="true"]')) return
    if (mapGuidanceVisible) dismissGuidance()
    else if (timelineOutcome && dismissedTimelineOutcome !== timelineOutcome) dismissedTimelineOutcome = timelineOutcome
    else return
    event.preventDefault()
  }

  $effect(() => {
    const liveObjectIds = new Set(objects.map(object => object.id))
    untrack(() => {
      const nextProcedureSystemWindows = procedureSystemWindows.filter(entry => liveObjectIds.has(entry.objectId))
      if (nextProcedureSystemWindows.length !== procedureSystemWindows.length) {
        procedureSystemWindows = nextProcedureSystemWindows
      }
    })
  })

  const procedureScopeForObject = (object: OperationalObject): ProcedureRunScope | null => {
    const plantId = activePlugin?.pluginForObject(object).procedures?.scopeIdForObject(object) ?? null
    return plantId === null
      ? null
      : { plantId, targetObjectId: object.id, label: object.label }
  }

  const procedureSummariesForObject = (object: OperationalObject): ProcedureRunSummaryGroup => {
    const scope = procedureScopeForObject(object)
    return scope
      ? procedureRunSummariesForScope(procedureRuns, scope, procedureRunDocuments)
      : emptyProcedureRunSummaries
  }

  const openProcedureWindowAt = (object: OperationalObject, procedureId?: ProcedureId, inputFocus?: ProcedureInputFocus): void => {
    if (procedureScopeForObject(object) === null) return
    // One procedure window per unit: opening it again raises and focuses the open one.
    const open = procedureSystemWindows.find(entry => entry.objectId === object.id)
    if (open) {
      procedureSystemWindows = [...procedureSystemWindows.filter(entry => entry.id !== open.id), {
        ...open,
        ...(procedureId === undefined ? {} : { initialProcedureId: procedureId }),
        inputFocus,
        focusRequest: (open.focusRequest ?? 0) + 1,
      }]
      return
    }
    procedureSystemWindows = [
      ...procedureSystemWindows,
      {
        id: nextFloatingWindowId('procedure-system', object.id),
        objectId: object.id,
        inputFocus,
        ...(procedureId === undefined ? {} : { initialProcedureId: procedureId }),
      },
    ]
    void loadProcedureSystemModal()
  }

  const insideViewOf = (object: OperationalObject) => {
    const view = activePlugin?.pluginForObject(object).ui?.insideView
    return view?.offers(object) === true ? view : undefined
  }

  // The surface's window opens once the scene is joined, and again after a reset or a role change closed it; a surface
  // this scene cannot show is said in the pane instead (surface-route.ts decides which).
  const surfacePresentation = $derived(surfaceRoute.kind === 'scene' || !startupDismissed || !snapshotReady || activePlugin === null || sceneId === null
    ? null
    : presentSurface(surfaceRoute, objectId => {
        const object = objectById.get(objectId)
        return object === undefined ? null : { label: object.label, hasOverview: observedAssetObjects.some(asset => asset.id === object.id), runsProcedures: procedureScopeForObject(object) !== null, hasInside: insideViewOf(object) !== undefined }
      }, mapVisible))
  const surfaceRefusal = $derived(externalScreen?.kind === 'refused' ? externalScreen.reason : surfacePresentation?.kind === 'refused' ? surfacePresentation.reason : null)
  const surfaceOpens = $derived(surfacePresentation !== null && surfacePresentation.kind !== 'refused')
  let surfaceProcedureWindowId = $state<string | null>(null)
  const insideShown = $derived(surfacePresentation?.kind === 'inside' ? surfacePresentation : null)
  const insideObject = $derived(insideShown === null ? undefined : objectById.get(insideShown.objectId))
  let InsideView = $state<Component<PluginInsideViewProps> | null>(null)
  $effect(() => {
    if (insideShown === null) return
    untrack(() => {
      if (insideObject === undefined) throw new Error('A view from inside was presented for an object the scene does not hold')
      void insideViewOf(insideObject)!.load().then(module => { InsideView = module.default })
    })
  })
  $effect(() => {
    void perspectiveEpoch
    if (!surfaceOpens) return
    untrack(() => {
      const presentation = surfacePresentation
      // The map surface opens no window: the map is already there.
      if (presentation === null || presentation.kind === 'refused' || presentation.kind === 'map') return
      // Nor does a view from inside: it is drawn below, over the whole page.
      if (presentation.kind === 'inside') return
      if (presentation.kind === 'display') {
        requestDisplayWindow(presentation.target, false)
        return
      }
      // The unit shown may have been changed inside the window: it stays the surface's window while it is open.
      if (procedureSystemWindows.some(entry => entry.id === surfaceProcedureWindowId)) return
      const object = objectById.get(presentation.objectId)
      if (object === undefined) throw new Error('A procedures surface was presented for an object the scene does not hold')
      openProcedureWindowAt(object)
      surfaceProcedureWindowId = procedureSystemWindows.find(entry => entry.objectId === object.id)?.id ?? null
    })
  })

  // What an external screen tells the site that frames it (external-screen/greeting.ts): starting until the surface
  // first shows, live, waiting while the live updates reconnect, refused with the sentence the pane shows instead.
  let screenLive = false
  const screenShown = (): void => {
    screenLive = true
    screenGreeting?.status('live')
  }
  const showingOnScreen = (showing: { readonly kind: 'connecting' } | { readonly kind: 'shown' } | { readonly kind: 'problem'; readonly text: string }): void => {
    if (showing.kind === 'shown') screenShown()
    else if (showing.kind === 'problem') screenGreeting?.status('refused', viewRefusal('display'))
  }
  $effect(() => {
    // The site hears a plain sentence: the address's own refusal, or that the view is not in this simulation.
    if (surfaceRefusal !== null) untrack(() => screenGreeting?.status('refused', externalScreen?.kind === 'refused' ? externalScreen.reason : viewRefusal('surface')))
  })
  $effect(() => {
    // The map surface shows once the map is ready, a procedures surface once its window is open. Out of sight
    // (rate 0) nothing draws, so the joined scene with its surface ready to open is live already: the site cuts the
    // screen's hole on live and only then shows the screen, which draws once it is in sight again.
    if (surfaceOpens && (screenPaused || (mapSurface && mapReady) || (surfacePresentation?.kind === 'procedures' && surfaceProcedureWindowId !== null) || InsideView !== null)) untrack(screenShown)
  })
  $effect(() => {
    const failed = startupSteps.find(step => step.status === 'failed')
    if (failed === undefined) return
    untrack(() => {
      // Lost live updates reconnect by themselves; anything else that stops the start is said as it is.
      if (screenLive || failed.id === 'realtime') screenGreeting?.status('waiting')
      else screenGreeting?.status('refused', startRefusal(failed.id))
    })
  })

  const placeOnScreen = (placed: TitledSurface): void => {
    if (displayWindowSceneId === null) throw new Error('A surface was placed before the page knew its scene')
    requestSurfacePlace({ workspaceId: activeWorkspaceId(), sceneId: displayWindowSceneId }, placed, { parent: window.parent, origin: location.origin })
  }

  const procedureInputRequests = $derived(sceneId === null ? [] : procedureInputViews(
    sceneId, procedureRuns, procedureRunDocuments,
    procedureUnitContexts.map(unit => ({ objectId: unit.targetObjectId, label: unit.label, scope: { plantId: unit.plantId, targetObjectId: unit.targetObjectId } })),
  ))

  const openProcedureInputRequest = async (request: ProcedureInputView): Promise<boolean> => {
    const id = sceneId, epoch = perspectiveEpoch, session = procedureSession, object = objectById.get(request.objectId)
    const scope = object ? procedureScopeForObject(object) : null
    if (!id || !session || !object || !scope) { status = 'The unit for this procedure request is no longer available.'; return false }
    const current = () => {
      const unit = objectById.get(request.objectId), latestScope = unit ? procedureScopeForObject(unit) : null
      return sceneId === id && perspectiveEpoch === epoch && procedureSession === session && latestScope ? resolveProcedureInputFocus(session.snapshot().runs, request.focus, latestScope, id) : null
    }
    const unavailable = (): false => { status = 'This procedure input request is no longer current. No step was opened.'; return false }
    if (!current()) return unavailable()
    try {
      const run = await readProcedureInputTarget(session, request.focus, scope, id)
      if (!run || !current()) return unavailable()
      await loadProcedureSystemModal()
      if (!current()) return unavailable()
      openProcedureWindowAt(object, run.procedureId, request.focus)
      return true
    } catch (error) {
      if (perspectiveEpoch === epoch) status = `Could not open the requested procedure step: ${error instanceof Error ? error.message : String(error)}`
      return false
    }
  }

  const openProcedureSystemAt = (object: OperationalObject, summary?: ProcedureRunSummary): void =>
    openProcedureWindowAt(object, summary?.procedureId)

  const openProcedureSystem = (object: OperationalObject): void => {
    openProcedureSystemAt(object)
  }

  const closeProcedureSystem = (windowId: string): void => {
    procedureSystemWindows = procedureSystemWindows.filter(entry => entry.id !== windowId)
  }

  // An AI agent's scene shows in its unit's procedure window, opened if need be, never focused.
  const showAiProcedureRun = (run: ProcedureRunState): void => {
    const object = objects.find(candidate => procedureScopeForObject(candidate)?.plantId === run.scope.plantId)
    if (object === undefined) return
    procedureSystemWindows = procedureWindowsShowingAiStart(procedureSystemWindows, {
      objectId: object.id,
      run,
      newWindowId: () => nextFloatingWindowId('procedure-system', object.id),
    })
    void loadProcedureSystemModal()
  }

  const retargetProcedureSystem = (windowId: string, objectId: ObjectId): void => {
    procedureSystemWindows = procedureSystemWindows.map(entry => entry.id === windowId
      ? { ...entry, objectId }
      : entry)
  }

  const closeSettings = (): void => {
    settingsModalOpen = false
  }

  const prepareSceneStartup = (nextStatus: 'Starting' | 'Resetting'): void => {
    realtimeConnection.disconnect()
    realtimeAttached = false
    liveUpdatesProblem = null
    resetStartupDebug()
    surfaceLoadGeneration += 1
    postReadyPreloadStarted = false
    startupDismissed = false
    latestMapRuntimeDiagnostics = null
    startupSteps = resetStartupStepsAfter(startupSteps, 'scene')
    snapshotReady = false
    mapReady = false
    sceneDefinition = null
    activePlugin = null
    status = nextStatus
    startStep('scene')
  }

  const activeRoute = () => parseControlSurfaceRoute(location.pathname)

  const activeWorkspaceId = () => {
    const route = activeRoute()
    return route.workspaceId
  }

  // A plugin's start-state layout hint applies once per set of active plugins. The key outlives a scene
  // reset, which reinstalls the same plugins, so the operator's own rail choice stays.
  let appliedSurfaceLayoutKey = ''
  const applySurfaceLayoutHint = (plugin: ActivePluginViews): void => {
    const key = plugin.plugins.map(view => view.descriptor.id).join('|')
    if (key === appliedSurfaceLayoutKey) return
    appliedSurfaceLayoutKey = key
    if (railStartsCollapsed(plugin.plugins)) railLayout.collapse()
  }

  const loadSceneDefinitionAndPluginFromDefinition = async (compiled: CompiledScene): Promise<CompiledScene> => {
    markStartup('plugin-load:start')
    const nextPlugin = await loadActivePluginViews(compiled.plugins)
    markStartup('plugin-load:done')
    sceneDefinition = compiled
    activePlugin = nextPlugin
    applySurfaceLayoutHint(nextPlugin)
    return compiled
  }

  const defaultName = (type: PluginCreateObjectType): string => {
    const creation = requireActivePlugin().creation
    if (!creation) throw new Error(`no active plugin can create ${type.id}`)
    return creation.defaultObjectLabel(type.id, { objects })
  }

  const syncSceneSnapshot = async (): Promise<void> => {
    if (!sceneId) return
    const askedAs = perspectiveKey(currentActiveRoleSet())
    const body = await syncSceneSnapshotClient(sceneId)
    if (perspectiveKey(currentActiveRoleSet()) !== askedAs) return
    objects = [...body.snapshot.objects]
    sceneState = body.snapshot.scene
    clock = clockOrder.published(body.snapshot.clock)
  }

  /** A reconnected channel without a perspective missed what happened while it was down: read the scene again, as joining did. */
  const resyncAfterReconnect = async (): Promise<void> => {
    try {
      await syncSceneSnapshot()
    } catch (err) {
      if (realtimeAttached) liveUpdatesProblem = `Live updates are back, but the scene could not be read again: ${err instanceof Error ? err.message : String(err)}`
      return
    }
    routeRevision += 1
    procedureRevision += 1
    if (realtimeAttached) liveUpdatesProblem = null
    await refreshExecution()
  }

  const switchUnderWay = (): boolean => {
    if (pendingRoleIds === null) return false
    commandFeedback = noteAction(commandFeedback, 'Switching roles; issue this again once the switch completes')
    return true
  }

  const sendCommand = async (capabilityId: string, input: unknown, subject: string): Promise<void> => {
    if (!sceneId) return
    if (switchUnderWay()) return
    const issued = beginAction(commandFeedback, subject)
    commandFeedback = issued.feedback
    let body
    try {
      body = await invokeSceneCapability(sceneId, { capabilityId, input })
    } catch (err) {
      commandFeedback = failAction(commandFeedback, issued.actionId, err instanceof Error ? err.message : String(err))
      return
    }
    if (body.kind !== 'command') {
      commandFeedback = failAction(commandFeedback, issued.actionId, `Capability ${capabilityId} is not a command`)
      return
    }
    commandFeedback = settleCommand(commandFeedback, issued.actionId, body.result)
    if (body.result.ok) await syncSceneSnapshot()
  }

  const deleteObject = async (object: OperationalObject): Promise<void> => {
    await sendCommand(deleteObjectCommandKind, { objectId: object.id }, `Deleting ${object.label}`)
  }

  const createObject = async (draft: CreateDraft): Promise<void> => {
    placement.clearDraft()
    const plugin = requireActivePlugin()
    if (!plugin.creation) throw new Error('active plugins do not support object creation')
    const command = plugin.creation.buildCreateObjectCommand(
      draft.objectType.id,
      draft.label.trim() || defaultName(draft.objectType),
      draft.geometry,
      draft.parameters,
    )
    await sendCommand(command.kind, command.payload, `Creating ${draft.objectType.label}`)
  }

  /** One path for map clicks: a map-target panel takes every target click; otherwise the plugin's targeting sends. */
  const followMapClick = (route: MapClickRoute): void => {
    if (route.kind === 'display') {
      // A placement takes the map over; a unit chosen or an open map-target panel never routes a display.
      if (placementMode === null) openDisplayFromPress(route.objectId)
      return
    }
    if (route.kind === 'none') return
    if (route.kind === 'select') {
      selectedControllerId = route.objectId
      if (route.note !== null) commandFeedback = noteAction(commandFeedback, route.note)
      return
    }
    if (route.kind === 'note') {
      commandFeedback = noteAction(commandFeedback, route.text)
      return
    }
    if (route.kind === 'openPanel') {
      setSurfacePanelOpen(route.panelId, true)
      selectObjectById(route.objectId)
      return
    }
    if (route.kind === 'deselect') {
      selectedControllerId = null
      return
    }
    if (route.kind === 'panel') {
      const onMapTarget = mapTargetPanel?.onMapTarget
      if (!onMapTarget) throw new Error('a map target was routed to a panel that has not connected onMapTarget')
      onMapTarget(route.controllerId, route.target)
      return
    }
    void sendCommand(route.command.kind, route.command.payload, route.subject)
  }

  // A press opens the object's display; on close the window gives focus back to where the press came from: the rail
  // row, else the map.
  const openDisplayFromPress = (objectId: ObjectId): void => {
    const object = objectById.get(objectId)
    if (object === undefined) return
    const active = document.activeElement
    if (!(active instanceof HTMLElement && active.closest('.control-rail') !== null)) {
      document.querySelector<HTMLElement>('.surface-main .maplibregl-canvas')?.focus({ preventScroll: true })
    }
    openProcessDisplay(object)
  }

  const selectObject = (object: OperationalObject): void => {
    focusedMapObjectId = null
    markSeen(object)
    requireActivePlugin()
    followMapClick(routeObjectClick(object, mapClickContext))
  }

  const selectGround = (point: GeoJsonPoint): void => {
    followMapClick(routeGroundClick(point, mapClickContext))
  }

  const previewTarget = (object: OperationalObject): PluginTargetPreview | null =>
    previewObjectTarget(object, mapClickContext)

  /** A panel's selection, shared with the map; null clears it. */
  const selectObjectById = (objectId: ObjectId | null): void => {
    if (objectId === null) {
      selectedControllerId = null
      return
    }
    const object = objectById.get(objectId)
    if (!object) throw new Error(`a surface panel selected ${objectId}, which this screen does not hold`)
    markSeen(object)
    selectedControllerId = object.id
  }

  const connectPanelInteraction = (panel: PluginSurfacePanelContribution, interaction: SurfacePanelInteraction): (() => void) => {
    assertPanelInteraction(panel, interaction)
    panelInteractions = { ...panelInteractions, [panel.id]: interaction }
    return () => {
      if (panelInteractions[panel.id] !== interaction) return
      const { [panel.id]: _released, ...rest } = panelInteractions
      panelInteractions = rest
    }
  }

  const deliverPanelKey = (key: PanelKey): boolean => {
    const panel = keymapPanel
    if (!panel) return false
    return panelInteractions[panel.id]?.onKey?.(key) ?? false
  }

  const connectWebSocket = (id: SceneId): void => {
    startStep('realtime')
    realtimeAttached = false
    status = 'Connecting realtime updates'
    realtimeConnection.connect(id, {
      onOpen: () => {
        status = 'Realtime channel open'
      },
      onClose: (retry) => {
        realtimeAttached = false
        liveUpdatesProblem = `Live updates lost · reconnecting${retry.attempt > 1 ? ` (attempt ${retry.attempt})` : ''}`
        if (startupSteps.find(step => step.id === 'realtime')?.status !== 'failed') failStep('realtime', 'Realtime channel disconnected')
        if (pendingRoleIds !== null) failRoleSwitch(pendingRoleIds, 'The realtime channel closed before the scene answered; this screen keeps its roles')
      },
      onError: (message) => {
        status = message
        failStep('realtime', message)
      },
      onInvalidMessage: (message) => {
        status = message
      },
      onReady: (parsed, resumed) => {
        // The connection came back: World may have restarted for a release, so the page reads what its address serves.
        if (resumed) lookForRelease()
        const refuse = (message: string): void => {
          failStep('realtime', message)
          if (resumed) liveUpdatesProblem = message
        }
        if (parsed.sceneId !== id) {
          refuse(`Realtime attached to ${parsed.sceneId}, expected ${id}`)
          return
        }
        if (expectedRealtimePreparedId !== null && parsed.preparedId !== expectedRealtimePreparedId) {
          refuse(`Realtime attached to scene ${parsed.preparedId ?? 'none'}, expected ${expectedRealtimePreparedId}`)
          return
        }
        realtimeAttached = true
        // Batches held out of sight belong to the connection before; a ready that resumes reads the scene afresh.
        heldBatches = []
        heldOverflowed = false
        if (screenLive) screenGreeting?.status('live')
        procedureEvidenceRevision += 1
        if (parsed.clock) clock = clockOrder.published(parsed.clock)
        begunAgain = begunAgainToShow(id, parsed.begunAgain)
        // Said first: a change of role says after it why the private windows closed.
        status = 'Connected'
        if (parsed.perspective) adoptPerspective(parsed.perspective)
        completeStep('realtime')
        completeReadyWhenReady()
        // A role scene's ready carries the perspective's snapshot, and adoptPerspective has already read it in.
        if (resumed) {
          if (parsed.perspective) liveUpdatesProblem = null
          else void resyncAfterReconnect()
        }
      },
      onEvent: (parsed) => {
        if (parsed.sceneId !== id) return
        if (expectedRealtimePreparedId !== null && parsed.preparedId !== expectedRealtimePreparedId) return
        if (!realtimeAttached) return
        // Out of sight the page changes nothing: the batches wait, in order, and apply at once when it is in sight.
        if (screenPaused) { holdWhilePaused(parsed); return }
        applySceneEvents(parsed)
      },
      onRoleRefused: (parsed) => {
        if (pendingRoleIds !== null) failRoleSwitch(pendingRoleIds, parsed.message)
      },
      onRuntimeRealtime: (parsed) => {
        if (parsed.sceneId !== id) return
        if (expectedRealtimePreparedId !== null && parsed.preparedId !== expectedRealtimePreparedId) return
        if (!realtimeAttached) return
        for (const message of parsed.messages) if (message.type === 'plugin.data.changed') {
          const payload = pluginDataChangedSchema.safeParse(message.payload)
          if (payload.success) pluginDataRevisions = { ...pluginDataRevisions, [payload.data.pluginId]: payload.data.revision }
        } else if (message.type === MARKS_MOVED) {
          const payload = marksMovedSchema.safeParse(message.payload)
          if (payload.success) movingMarks = payload.data
        }
      },
    }, currentActiveRoleSet())
  }

  // The event batches an out-of-sight external screen holds; past HELD_BATCHES_MAX it reads the scene afresh instead.
  const HELD_BATCHES_MAX = 600
  let heldBatches: SceneEventBatchMessage[] = []
  let heldOverflowed = false
  const holdWhilePaused = (batch: SceneEventBatchMessage): void => {
    if (heldOverflowed) return
    if (heldBatches.length >= HELD_BATCHES_MAX) { heldBatches = []; heldOverflowed = true; return }
    heldBatches.push(batch)
  }
  $effect(() => {
    if (screenPaused) return
    untrack(() => {
      const batches = heldBatches, overflowed = heldOverflowed
      heldBatches = []
      heldOverflowed = false
      if (overflowed) void resyncAfterReconnect()
      else for (const batch of batches) applySceneEvents(batch)
    })
  })

  const applySceneEvents = (parsed: SceneEventBatchMessage): void => {
    const applied = applySceneEventBatchMessage({ objects, selectedControllerId, sceneState }, parsed)
    if (applied.objectUpdate) {
      objects = [...applied.objectUpdate.objects]
      selectedControllerId = applied.objectUpdate.selectedControllerId
    }
    if (applied.sceneUpdate) {
      sceneState = applied.sceneUpdate
    }
    if (applied.clockUpdate) {
      clock = clockOrder.published(applied.clockUpdate)
    }
    if (applied.routesChanged) {
      routeRevision += 1
    }
    // Some commands update a plugin's I&C state while paused without
    // upserting its object or moving the simulation clock.
    if (parsed.events.some(event => event.type === 'command.result' && event.result?.ok === true)) procedureEvidenceRevision += 1
    if (parsed.events.some(event => event.type.startsWith('procedure.') || event.type === 'object.deleted')) {
      // Only a live batch opens a window: the snapshot and scene reads never do.
      for (const runId of procedureAiStartedRunIds(parsed.events)) aiStartedProcedureRunIds.add(runId)
      procedureRevision += 1
    }
  }

  /** A fresh snapshot of a new perspective replaces every scene-scoped store; the map view and panel sizes stay. */
  const adoptPerspective = (perspective: RealtimePerspective): void => {
    if (heldRoleIds !== null && !sameRoleSet(heldRoleIds, perspective.roleIds)) {
      guidanceSession?.forgetAttemptReference()
      // A same-id public object does not make an earlier role's rich inspection safe to retain.
      displayWindowReturnFocus = null
      closeDisplayWindow()
      conversationDisplays = []
      procedureSystemWindows = []
      procedureSession?.dispose()
      procedureRuns = []
      procedureRunDocuments = new Map()
      aiStartedProcedureRunIds.clear()
      status = 'The exercise role changed. Private windows were closed.'
    }
    const declaration = sceneRolesOf(perspective.compiledScene)
    const perspectiveContext: PluginTargetContext = declaration !== null
      ? { objects: perspective.snapshot.objects, viewer: viewerForRoleSet(declaration, perspective.roleIds) }
      : { objects: perspective.snapshot.objects }
    const startingId = startingSelection(perspective.snapshot.objects, perspectiveContext)
    const stores = storesForPerspective(
      perspective,
      { epoch: perspectiveEpoch, roleIds: heldRoleIds, feedback: commandFeedback },
      object => object.id === startingId,
    )
    // A join or reset still installing the compiled scene and plugins installs
    // this same perspective's Compiled scene itself: no switch can be asked
    // for (or under way) while it runs.
    if (sceneDefinition !== null) sceneDefinition = stores.compiledScene
    objects = [...stores.objects]
    sceneState = stores.sceneState
    clock = clockOrder.published(stores.clock)
    selectedControllerId = stores.selectedControllerId
    seenRevisions = new Map(stores.seenRevisions)
    pluginDataRevisions = { ...stores.pluginDataRevisions }
    movingMarks = null
    pluginPanelSelections = { ...stores.pluginPanelSelections }
    commandFeedback = stores.commandFeedback
    placement.cancel()
    routeRevision += 1
    procedureRevision += 1
    // One switch is outstanding at a time, so a new epoch is its answer.
    if (perspective.epoch !== perspectiveEpoch) pendingRoleIds = null
    perspectiveEpoch = perspective.epoch
    heldRoleIds = perspective.roleIds
    configureActiveRoleSet(perspective.roleIds)
    keepRoleSet(perspective.roleIds)
    // A held role is seen, so holding it, however gained, ticks its See box for good.
    keepHiddenRoles(hiddenOnceHeld(hiddenRoleIds, perspective.roleIds))
  }

  const failRoleSwitch = (roleIds: ReadonlyArray<string>, reason: string): void => {
    pendingRoleIds = null
    const subject = sceneRoles ? `Switching to ${roleSetText(sceneRoles, roleIds)}` : 'Switching roles'
    const issued = beginAction(commandFeedback, subject)
    commandFeedback = failAction(issued.feedback, issued.actionId, reason)
  }

  const roleSetKey = (): string => {
    const route = activeRoute()
    return roleSetStorageKey(route.workspaceId, route.mode === 'scene' ? route.sceneId : '')
  }

  /** This tab's role set lives in the World frame URL and sessionStorage, never in a cookie. */
  const keepRoleSet = (roleIds: ReadonlyArray<string> | null): void => {
    writeStoredRoleSet(sessionStorage, roleSetKey(), roleIds)
    history.replaceState(history.state, '', `${location.pathname}${searchWithRoleSet(location.search, roleIds)}`)
  }

  const hiddenRolesKey = (): string => {
    const route = activeRoute()
    return hiddenRolesStorageKey(route.workspaceId, route.mode === 'scene' ? route.sceneId : '')
  }

  /** This tab's unseen roles live in sessionStorage only: a display filter, never sent to the scene. */
  const keepHiddenRoles = (roleIds: ReadonlyArray<string>): void => {
    const changed = roleIds.length !== hiddenRoleIds.length || roleIds.some(roleId => !hiddenRoleIds.includes(roleId))
    hiddenRoleIds = roleIds
    writeStoredHiddenRoles(sessionStorage, hiddenRolesKey(), roleIds)
    // The map projects its objects again, so what this tab no longer sees leaves it, and what it sees again returns.
    if (changed) routeRevision += 1
  }

  /** The role bar's dialog: keep what this tab sees, and ask the scene for the role set when it changed. */
  const applyRoleDialog = (result: RoleDialogResult): void => {
    if (!heldRoleIds) throw new Error('The role dialog applies to a screen that holds roles')
    roleDialogOpen = false
    keepHiddenRoles(result.hidden)
    requestRoleChange(roleDialogChange(heldRoleIds, result))
  }

  const requestRoleChange = (change: RoleSetChange): void => {
    if (change.kind === 'unchanged') return
    if (resettingScene) return
    if (change.kind === 'refused') {
      commandFeedback = noteAction(commandFeedback, change.reason)
      return
    }
    if (!sceneId || !sceneRoles) throw new Error('A role change needs a joined scene that declares roles')
    if (pendingRoleIds !== null) {
      commandFeedback = noteAction(commandFeedback, 'A role switch is already under way')
      return
    }
    try {
      realtimeConnection.setRoles(sceneId, change.roleIds)
    } catch (err) {
      failRoleSwitch(change.roleIds, err instanceof Error ? err.message : String(err))
      return
    }
    pendingRoleIds = change.roleIds
    commandFeedback = beginAction(commandFeedback, `Switching to ${roleSetText(sceneRoles, change.roleIds)}`).feedback
  }

  /** A role scene refused this screen's role set: show the picker from the public presence. */
  const openRolePicker = async (id: SceneId): Promise<void> => {
    const presence = await fetchScenePresence(id)
    if (!presence.roles) {
      // The scene declares no roles; the URL named some. Play it in open mode.
      keepRoleSet(null)
      configureActiveRoleSet(null)
      commandFeedback = noteAction(commandFeedback, 'This scene declares no roles')
      await joinScene()
      return
    }
    keepRoleSet(null)
    rolePicker = { sceneTitle: presence.title, declaration: presence.roles, holders: presence.roles.holders }
  }

  const loadRoleHolders = async (): Promise<Readonly<Record<string, number>>> => {
    const route = activeRoute()
    if (route.mode !== 'scene') throw new Error('scene route expected')
    const presence = await fetchScenePresence(route.sceneId)
    if (!presence.roles) throw new Error('This scene no longer declares roles')
    return presence.roles.holders
  }

  const joinWithRoles = (result: RoleDialogResult): void => {
    keepRoleSet(result.roleIds)
    keepHiddenRoles(result.hidden)
    rolePicker = null
    void joinScene()
  }

  const sceneIdFromPath = (): SceneId => {
    const route = activeRoute()
    if (route.mode !== 'scene') throw new Error('scene route expected')
    if (location.pathname !== route.canonicalPath) {
      const search = new URLSearchParams({ ...(routeFocus === null ? {} : { focus: routeFocus }), ...surfaceRouteQuery(surfaceRoute) }).toString()
      history.replaceState(null, '', `${route.canonicalPath}${searchWithRoleSet(search, roleSetFromSearch(location.search))}`)
    }
    return route.sceneId
  }

  const completeStartupFromResponse = async (
    response: SceneResponse,
    config: {
      readonly setActiveStartupStep: (id: StartupStepId) => void
    },
  ): Promise<void> => {
    const source = startupSceneSource(response, sceneDefinition)
    const preparedId = source.scene.id
    const pluginScene = source.kind === 'installed' ? source.scene : await loadSceneDefinitionAndPluginFromDefinition(source.scene)
    if (pluginScene.id !== preparedId || !activePlugin) throw new Error(`scene plugins failed to load for ${preparedId}`)
    await completeControlSurfaceStartupFromSnapshot({
      response,
      startStep,
      completeStep,
      setActiveStartupStep: config.setActiveStartupStep,
      setSceneId: id => {
        sceneId = id
      },
      setObjects: nextObjects => {
        objects = nextObjects
      },
      setSceneState: nextState => {
        sceneState = nextState
      },
      setClock: nextClock => {
        clock = clockOrder.published(nextClock)
      },
      setExpectedRealtimePreparedId: preparedId => {
        expectedRealtimePreparedId = preparedId
      },
      setSelectedControllerId: id => {
        selectedControllerId = id
      },
      startingControllerId: list => startingSelection(list, targetContextFor(list)),
      setSeenRevisions: nextSeen => {
        seenRevisions = nextSeen
      },
      setSnapshotReady: ready => {
        snapshotReady = ready
      },
      loadSurfaceForScene,
      completeObjectsWhenReady,
      connectRealtime: connectWebSocket,
    })
  }

  const joinScene = async (): Promise<void> => {
    if (resettingScene) return
    prepareSceneStartup('Starting')
    let activeStartupStep: StartupStepId = 'scene'
    try {
      const id = sceneIdFromPath()
      const route = activeRoute()
      if (route.mode !== 'scene') throw new Error('scene route expected')
      let requestedRoleIds: ReadonlyArray<string> | null
      try {
        requestedRoleIds = initialRoleSet({ search: location.search, storage: sessionStorage, key: roleSetKey() })
      } catch (err) {
        keepRoleSet(null)
        commandFeedback = noteAction(commandFeedback, `Stored roles were unreadable and were cleared: ${err instanceof Error ? err.message : String(err)}`)
        requestedRoleIds = null
      }
      // An external screen plays the role set its item names, and no other.
      if (screenView !== null) requestedRoleIds = screenView.item.roles ?? null
      configureActiveRoleSet(requestedRoleIds)
      heldRoleIds = requestedRoleIds
      try {
        hiddenRoleIds = readStoredHiddenRoles(sessionStorage, hiddenRolesKey())
      } catch (err) {
        keepHiddenRoles([])
        commandFeedback = noteAction(commandFeedback, `Stored See choices were unreadable and were cleared: ${err instanceof Error ? err.message : String(err)}`)
      }
      pendingRoleIds = null
      perspectiveEpoch = 0
      markStartup('join-request:start')
      let body
      // An external screen's session is started first (made under its own name, or found as it stands), then joined, so
      // a new session costs no failed join.
      if (screenView !== null) await startNamedSession(screenView.scene, id)
      try {
        // The screens of one scene that a site frames start together and take one read of it.
        body = await (sharesSceneConnection ? joinSceneShared(id, browserSharedSceneSocketPorts()) : joinSceneClient(id))
      } catch (err) {
        const code = worldApiErrorCode(err)
        // An external screen never shows the role picker: its item names its roles.
        if (externalScreen !== null) throw err
        if (code !== 'role_required' && code !== 'unknown_role') throw err
        await openRolePicker(id)
        return
      }
      markStartup('join-request:done')
      if (heldRoleIds !== null) keepRoleSet(heldRoleIds)
      await completeStartupFromResponse(body, {
        setActiveStartupStep: id => {
          activeStartupStep = id
        },
      })
      void refreshExecution()
    } catch (err) {
      failStep(activeStartupStep, err)
    }
  }

  const resetOpenScene = async (): Promise<void> => {
    if (!sceneId || resettingScene || switchUnderWay()) return
    resettingScene = true
    closeSettings()
    const reset = beginAction(commandFeedback, 'Resetting scene')
    commandFeedback = reset.feedback
    let activeStartupStep: StartupStepId | null = null
    try {
      const body = await resetScene(sceneId)
      activeStartupStep = 'scene'
      prepareSceneStartup('Resetting')
      await completeStartupFromResponse(body, {
        setActiveStartupStep: id => {
          activeStartupStep = id
        },
      })
      commandFeedback = completeAction(commandFeedback, reset.actionId)
    } catch (err) {
      if (activeStartupStep !== null) failStep(activeStartupStep, err)
      commandFeedback = failAction(commandFeedback, reset.actionId, err instanceof Error ? err.message : String(err))
    } finally {
      resettingScene = false
    }
  }

  const handleMapReady = (): void => {
    mapReady = true
    markStartup('map:ready')
    if (startupSteps.find(step => step.id === 'map')?.status !== 'done') completeStep('map')
    void completeObjectsWhenReady()
  }

  const handleMapError = (message: string): void => {
    if (!mapReady) {
      failStep('map', message)
      return
    }
    status = message
  }

  runOnMount(() => {
    longTaskMonitor = createLongTaskDiagnosticsMonitor()
    const cleanupInternalDiagnosticsGlobal = installInternalDiagnosticsGlobal({
      snapshot: currentInternalDiagnostics,
      clear: clearInternalDiagnostics,
    })
    // An external screen's address names its theme; it is applied, never stored as the reader's choice. A choice made
    // on a screen with the map's switch wins over the address (theme.ts).
    const nextTheme = initialTheme(addressTheme)
    theme = nextTheme
    if (getTheme() !== nextTheme) applyTheme(nextTheme)
    railLayout.initialize()
    const removePlacementGlobalEvents = installPlacementGlobalEvents({
      placementMode: () => placementMode,
      cancel: placement.cancel,
      finishPolygon: placement.finishPolygon,
    })
    let route
    try {
      route = activeRoute()
      if (route.mode !== 'scene') throw new Error('control surface route expected')
    } catch (err) {
      failStep('route', err)
      return () => {
        cleanupInternalDiagnosticsGlobal()
        longTaskMonitor?.stop()
        longTaskMonitor = null
        removePlacementGlobalEvents()
        railLayout.stopResize()
      }
    }
    if (window.self === window.top) {
      // Opened on its own, a session shows on its scene page, the session link /?scene=<S>&session=<R> (contract
      // world/scenes-and-sessions.md, "The addresses"). An external screen starts its session first, so the page joins one that exists.
      const session = route.sceneId
      const words: Record<string, string> = routeFocus === null ? {} : { focus: routeFocus }
      if (externalScreen === null || screenView !== null) Object.assign(words, surfaceRouteQuery(surfaceRoute))
      const view = screenView
      const scene = view === null ? sceneOfSession(session) : startNamedSession(view.scene, session).then(() => view.scene)
      void scene.then(
        id => window.location.replace(sessionLink(id, session, words)),
        (err: unknown) => failStep('route', err),
      )
      return () => {
        cleanupInternalDiagnosticsGlobal()
        longTaskMonitor?.stop()
        longTaskMonitor = null
        removePlacementGlobalEvents()
        railLayout.stopResize()
      }
    }
    // Before any awaited startup: the Host may relay displays as soon as this page listens.
    displayWindowSceneId = route.sceneId
    const workspaceId = route.workspaceId
    // A surface page neither reads nor writes them: a window opened from another starts with a copy of its opener's session storage.
    const key = surfaceMode ? null : sceneViewPreferencesKey(workspaceId, route.sceneId)
    let preferences = initialSceneViewPreferences()
    if (key !== null) try { preferences = readSceneViewPreferences(sessionStorage, key) } catch { /* Storage can be denied. */ }
    guidancePreferences = preferences.guidance
    alarmStripVisible = preferences.alarms
    layoutControlsVisible = preferences.layout
    surfacePanelOpen = { ...preferences.panels }
    mapLayerGroupVisibility = { ...preferences.layers }
    weatherLayerVisible = preferences.weather
    categoryMapVisibility = { ...preferences.categories }
    layoutMode = preferences.layoutMode
    dismissedTimelineOutcome = ''
    viewPreferencesKey = key
    const receiveDisplayWindowMessage = (event: MessageEvent): void => {
      const message = readDisplayWindowHostMessage(event, { origin: location.origin, parent: window.parent, workspaceId })
      if (message === null) return
      if (message.kind === 'rejected') {
        status = `Process display window: ${message.reason}`
        return
      }
      if (message.kind === 'views') {
        conversationDisplays = message.views
        // Each refused listing is left out on its own and said; the rest of the list is shown.
        if (message.refused.length > 0) status = `Process display window: ${message.refused.map(refused => refused.reason).join('; ')}`
        return
      }
      if (message.kind === 'subject-open') {
        requestDisplayWindow({ kind: 'subject', sceneId: message.sceneId, subject: message.subject, title: message.title }, false)
        return
      }
      requestDisplayWindow({ kind: 'listing', listing: message.view }, false)
    }
    // The Host answers the ready message below with whether the scene offers its Assistant room.
    const receiveSceneAssistantOffer = (event: MessageEvent): void => {
      const offer = readSceneAssistantOffer(event, { origin: location.origin, parent: window.parent })
      if (offer === null) return
      if (offer.kind === 'rejected') {
        status = `Scene Assistant: ${offer.reason}`
        return
      }
      sceneAssistantOffered = offer.available
    }
    const receivePresentationMessage = (event: MessageEvent): void => guidanceSession?.receive(event)
    window.addEventListener('message', receivePresentationMessage)
    window.addEventListener('message', receiveDisplayWindowMessage)
    window.addEventListener('message', receiveSceneAssistantOffer)
    window.addEventListener('storage', followStoredTheme)
    // Only Leitbild's own shell hears it: framed by another site, a message for Leitbild's origin would only be refused.
    if (externalScreen === null) window.parent.postMessage(displayWindowReadyMessage(), location.origin)
    // An external screen greets the site that frames it, when that site is one the server lets frame it.
    const parentOrigin = externalScreen === null ? null : screenParentOrigin({ framed: window.parent !== window, ownOrigin: location.origin, ancestorOrigins: location.ancestorOrigins, referrer: document.referrer })
    let stopLeaving = (): void => {}
    if (parentOrigin !== null) {
      const viewId = new URLSearchParams(location.search).get('view')
      // Out of sight the page draws nothing: no animation frames, its animations stand (page-rest.ts).
      const pageRest = createPageRest(window)
      const greeting = createScreenGreeting({
        ports: {
          parent: window.parent,
          parentOrigin,
          listen: receive => {
            const listener = (event: MessageEvent): void => receive(event)
            window.addEventListener('message', listener)
            return () => window.removeEventListener('message', listener)
          },
        },
        scene: route.sceneId,
        view: screenView?.view.id ?? (viewId !== null && /^[A-Za-z0-9._:-]{1,64}$/.test(viewId) ? viewId : null),
        onRate: fps => {
          screenPaused = fps === 0
          if (screenPaused) pageRest.rest()
          else pageRest.wake()
          // The scene sends this screen nothing while it is out of sight, and what it missed when it is in sight again.
          realtimeConnection.rest(screenPaused)
        },
        onUse: active => { screenUsing = active; noteScreenInUse(active) },
      })
      screenGreeting = greeting
      greeting.start()
      stopLeaving = onUnusedEscape(window, () => greeting.leave())
    } else if (externalScreen !== null) {
      // No site tells this page a rate: a screen no listed site frames. It is out of sight while its tab is hidden; then
      // it asks the scene nothing, and after ten minutes lets go of it (app/realtime-connection.ts). A visible one counts
      // as watched however long nobody touches it: a wall screen shows the demo to a room with no input.
      const followTab = (): void => {
        screenPaused = document.hidden
        realtimeConnection.rest(document.hidden)
      }
      followTab()
      document.addEventListener('visibilitychange', followTab)
      stopLeaving = () => document.removeEventListener('visibilitychange', followTab)
    }
    completeStep('route')
    completeStep('interface')
    if (externalScreen?.kind === 'refused') {
      // An address that names nothing of the list is said in the pane and to the site; there is no scene to join.
      startupDismissed = true
      screenGreeting?.status('refused', externalScreen.reason)
      return () => {
        viewPreferencesKey = null
        stopLeaving()
        screenGreeting?.stop()
        window.removeEventListener('message', receivePresentationMessage)
        window.removeEventListener('message', receiveDisplayWindowMessage)
        window.removeEventListener('message', receiveSceneAssistantOffer)
        cleanupInternalDiagnosticsGlobal()
        longTaskMonitor?.stop()
        longTaskMonitor = null
        removePlacementGlobalEvents()
        railLayout.stopResize()
      }
    }
    preloadOperationalMapModule()
    preloadSurfaceWindow()
    void joinScene()
    // Out of sight, an external screen asks the scene nothing. The screens of one scene share one read a second.
    const executionPoll = sharesSceneConnection
      ? createSharedPoll({
          name: `${route.workspaceId}:${route.sceneId}:execution`,
          everyMs: 1_000,
          read: () => fetchSceneExecution(route.sceneId),
          apply: applyExecution,
          wanted: () => !screenPaused && sceneId !== null,
          ports: browserSharedSceneSocketPorts(),
        })
      : (() => { const id = window.setInterval(() => { if (!screenPaused) void refreshExecution() }, 1_000); return { stop: () => window.clearInterval(id) } })()
    const alarmSound = startPageAlarmSound({ workspaceId: route.workspaceId, sceneId: route.sceneId, onView: view => { alarmSoundView = view } })
    pageAlarmSound = alarmSound
    return () => {
      viewPreferencesKey = null
      stopLeaving()
      screenGreeting?.stop()
      window.removeEventListener('message', receivePresentationMessage)
      window.removeEventListener('message', receiveDisplayWindowMessage)
      window.removeEventListener('message', receiveSceneAssistantOffer)
      window.removeEventListener('storage', followStoredTheme)
      cleanupInternalDiagnosticsGlobal()
      longTaskMonitor?.stop()
      longTaskMonitor = null
      removePlacementGlobalEvents()
      railLayout.stopResize()
      realtimeConnection.disconnect()
      executionPoll.stop()
      alarmSound.stop()
      pageAlarmSound = null
    }
  })

  $effect(() => {
    if (createDraft) void loadCreateObjectModal()
  })

  $effect(() => {
    const panels = surfacePanels
    const key = panels.map(panel => panel.id).join('|')
    if (key === appliedSurfacePanelKey) return
    untrack(() => {
      // Keep only the choices this tab made for panels that still exist; an untouched panel follows its defaultOpen.
      const ids = new Set(panels.map(panel => panel.id))
      surfacePanelOpen = Object.fromEntries(Object.entries(surfacePanelOpen).filter(([id]) => ids.has(id)))
      appliedSurfacePanelKey = key
    })
  })

  $effect(() => {
    if (!richOperationalUiReady) return
    for (const panel of surfacePanels) {
      if (surfacePanelIsOpen(panel, surfacePanelOpen)) void loadSurfacePanel(panel.id)
    }
  })

  $effect(() => {
    const id = sceneId
    void perspectiveEpoch
    if (!id) return
    const next = createProcedureSession({
      sceneId: id,
      onError: error => { console.warn('Background procedure document load failed; selecting it will retry.', error) },
    })
    untrack(() => {
      aiStartedProcedureRunIds.clear()
      procedureSession = next
      next.subscribe(state => { procedureRuns = state.runs; procedureRunDocuments = state.documents })
    })
    return () => { next.dispose() }
  })

  // An AI agent's live start shows once its scene is read: once per start, so a
  // window the person closes stays closed until an AI agent starts again.
  $effect(() => {
    const runs = procedureRuns
    untrack(() => {
      if (aiStartedProcedureRunIds.size === 0) return
      const read = procedureAiStartsRead(runs, aiStartedProcedureRunIds)
      for (const runId of read.settled) aiStartedProcedureRunIds.delete(runId)
      for (const run of read.show) showAiProcedureRun(run)
    })
  })

  $effect(() => {
    const session = procedureSession
    const revision = procedureRevision
    const hasProcessPlant = sceneDefinition?.plugins.includes('process-plant') === true
    if (!session || !hasProcessPlant) return
    let active = true
    untrack(() => {
      void session.refreshRuns().catch(error => {
        if (active) status = error instanceof Error ? error.message : String(error)
      })
    })
    return () => { active = false }
  })

</script>

<svelte:window onkeydown={dismissMapNotice} />

{#if !startingView}
  <div class="boot-shell"></div>
{:else}
  <div
    bind:this={surfaceShell}
    class:rail-collapsed={railLayout.collapsed}
    class:rail-drawer={railLayout.drawer}
    class:no-rail={!railVisible}
    class="app-shell"
    style={`--rail-width: ${railVisible ? railLayout.width : 0}px`}
    style:--drawer-width={`${railLayout.panelWidth}px`}
  >
    {#if railVisible && railConfig}
      {#if railLayout.drawer}
        {#if !railLayout.collapsed}<button class="rail-drawer-shade" type="button" aria-label="Close menu drawer" onclick={railLayout.collapse}></button>{/if}
        <button class="rail-drawer-toggle" type="button" aria-expanded={!railLayout.collapsed} onclick={railLayout.toggleDrawer}>{railLayout.collapsed ? 'Menu' : 'Close menu'}</button>
      {/if}
      <ControlRail
        status={mapWarnings || status}
        {systemStatusTone}
        {appVersion}
        {footerVisible}
        collapsed={railLayout.collapsed}
        {categoryRows}
        {railConfig}
        {placementMode}
        {selectedControllerId}
        {categoryMapVisibility}
        deferObjectRows={!richOperationalUiReady}
        {presentationFor}
        {detailPresentationFor}
        {hasNewInfo}
        {markSeen}
        {selectObject}
        deleteObject={controllerControls ? deleteObject : undefined}
        {openProcessDisplay}
        {opensDisplay}
        {openProcedureSystem}
        {openProcedureSystemAt}
        {procedureSummariesForObject}
        beginPlacement={placement.begin}
        cancelPlacement={placement.cancel}
        {openStatusModal}
        {openSettings}
        {toggleCategoryMapVisibility}
        mapLayerGroups={activeMapLayerGroups}
        mapLegends={activeMapLegends}
        {mapLayerGroupVisibility}
        onMapLayerGroupToggle={toggleMapLayerGroup}
        weatherLayerVisible={mapConfig?.layers.includes('weather') ? weatherLayerVisible : undefined}
        onWeatherLayerToggle={visible => { weatherLayerVisible = visible }}
        surfacePanels={surfacePanelLaunchers}
        {toggleSurfacePanel}
        layoutControlsOpen={activePhysicalLayoutBindings.length > 0 ? layoutControlsVisible : undefined}
        toggleLayoutControls={() => { layoutControlsVisible = !layoutControlsVisible }}
      />
      <button
        class="rail-resize-handle"
        class:collapsed={railLayout.collapsed}
        type="button"
        aria-label={railLayout.collapsed ? 'Show control rail' : 'Resize control rail'}
        title={railLayout.collapsed ? 'Show control rail' : 'Drag to resize control rail'}
        onpointerdown={railLayout.startResize}
      ></button>
    {/if}

    <main class="surface-main" class:map-region={mapVisible}>
      {#if effectiveMapConfig && OperationalMap}
        <OperationalMap
          {objects}
          {selectedControllerId}
          controllerHighlighted={selectedControllerObject !== null}
          isController={object => mapClickContext.targeting?.isController(object, targetContext) === true}
          {placementMode}
          {placementCursor}
          {placementPoints}
          {theme}
          mapConfig={effectiveMapConfig}
          {clock}
          {routeRevision}
          {debugMapInput}
          hoverCardTakesEscape={externalScreen === null}
          highlightedObjectIds={mapHighlightedObjectIds}
          mutedObjectIds={mapMutedObjectIds}
          prompt={mapPrompt}
          onPromptDismissed={dismissMapPrompt}
          targeting={mapTargeting}
          {hiddenObjectCategoryIds}
          {hasNewInfo}
          presentationFor={mapPresentationFor}
          presentationKey={mapPresentationKey}
          {mapFeaturesFor}
          onObjectSelected={selectObject}
          onPlacementPoint={placement.placePoint}
          onObjectSeen={markSeen}
          onMapReady={handleMapReady}
          onMapView={view => panelMapView = view}
          onFocusResult={(revision, status) => presentationMapWaiters.get(revision)?.({ status, ...(status === 'superseded' ? { reason: 'Your camera interaction took priority' } : {}) })}
          onCameraGesture={() => { focusedMapObjectId = null; guidanceSession?.manualCamera() }}
          onMapError={handleMapError}
          onMapDiagnostic={handleMapDiagnostic}
          {sceneId}
          pluginDataRevisionKey={mapFeatureRevisionKey}
          paused={screenPaused}
          {perspectiveEpoch}
          onPluginFeatureSelected={selection => { if (surfacePanels.some(panel => panel.id === selection.panelId)) { pluginPanelSelections = { ...pluginPanelSelections, [selection.panelId]: selection.itemId }; setSurfacePanelOpen(selection.panelId, true) } }}
          mapLayerGroups={activeMapLayerGroups}
          {mapLayerGroupVisibility}
          {movingMarks}
          movingMarksGroupId={movingMarksPlugin?.presentation.movingMarks?.layerGroup.id ?? null}
          {movingMarkChosen}
          onMovingMarkSelected={selectMovingMark}
          referenceStyles={activeReferenceStyles}
          liveMapLayers={activeLiveMapLayers}
          physicalLayoutBindings={activePhysicalLayoutBindings}
          bind:physicalLayoutControlsOpen={layoutControlsVisible}
          physicalLayoutMode={layoutMode}
          onPhysicalLayoutMode={mode => { layoutMode = mode }}
          layoutClearTop={Math.max(alarmStripVisible ? alarmStripBottom : 0, visibleGuidanceBottom)}
          onPhysicalDisplay={listing => requestDisplayWindow({ kind: 'listing', listing }, true)}
          physicalLayoutSuspended={physicalOperationalCapture}
          {queryLiveMapLayer}
          pluginSelections={pluginPanelSelections}
          pluginFeatureLayers={activePluginFeatureLayers}
          pluginFeatureSourcePluginIds={activePluginFeatureSourcePluginIds}
          focusRequest={mapFocusRequest}
          cancelFocusRevision={cancelledMapFocusRevision}
          cameraInteraction={mapCameraInteraction}
          cameraPadding={mapCameraPadding}
          {cameraButtons}
          onCameraAction={actOnCamera}
          alarmSound={alarmSoundOnMap ? { view: alarmSoundView, press: pressAlarmSound } : undefined}
          targetPicking={targetPickingWanted(mapClickContext)}
          onGroundSelected={groundClicksWanted(mapClickContext) ? selectGround : undefined}
          targetPreviewFor={targetPreviewsWanted(mapClickContext) ? previewTarget : undefined}
          takesDiskClicks={object => opensDisplay(object) || closedMapTargetPanels.some(panel => panel.pluginId === object.pluginId)}
        />
      {:else if mapVisible}
        <div class="map-loading">Starting map...</div>
      {:else}
        <div class="surface-empty"></div>
      {/if}
      {#if activePlugin && alarmStripVisible && !foregroundProcedure}
        <AlertStrip onClose={() => { alarmStripVisible = false; document.getElementById('scene-alarms-trigger')?.focus({ preventScroll: true }) }} {objects} categoryOf={object => presentationFor(object).categoryId} openDisplay={openStripDisplay} {theme} raised={displayWindowOpen} onBounds={setAlarmStripBounds} belowRoles={Boolean(sceneRoles && heldRoleIds)} railWidth={railVisible ? railLayout.width : 0} clear={{ left: mapCameraPadding.left, right: mapCameraPadding.right, top: visibleGuidanceBottom }} />
      {/if}
      {#if !surfaceMode}
      <SceneViewControls bind:this={viewControls} alarms={viewAlarmCount} alarmsVisible={alarmStripVisible} showAlarms={visible => alarmStripVisible = visible}
        guidance={{ available: Boolean(sceneState?.guidance), visible: mapGuidanceVisible, unread: guidanceUnread, instruction: sceneState?.guidance ?? null }} setGuidance={mode => { timedCardRequested = mode === 'running'; setGuidanceMode(mode) }}
        clear={mapCameraPadding} ready={mapReady} raised={displayWindowOpen} displayBottom={displayWindowOpen ? displayWindowBottom : null} onRow={height => { dockRow = height }} onReadUpdate={markGuidancePresented}
        hasGuide={Boolean(guidanceScreen.guide)} {guideBadge} {foregroundProcedure}>
        {#snippet guideContent()}
          <GuidePanel screen={guidanceScreen} session={guidanceSession} {planningDemoHref} explore={() => { guidanceSession?.explore(); viewControls?.dismiss() }} />
        {/snippet}
      </SceneViewControls>
      {/if}
      {#if timelineOutcome && dismissedTimelineOutcome !== timelineOutcome && !foregroundProcedure && !displayWindowOpen}
        <div class="timeline-outcome">
          <span role="status">Scene cue actions are incomplete or uncertain. {timelineOutcome}</span>
          <button type="button" aria-label="Dismiss scene cue notice" onclick={() => { dismissedTimelineOutcome = timelineOutcome }}>×</button>
        </div>
      {/if}
      <WorldStatusLine {clock} paused={screenPaused} execution={executionState} feedback={commandFeedback.line} placementHint={placement.placementText()} connectionProblem={liveUpdatesProblem} begunAgain={begunAgain?.reason ?? null} {dismissBegunAgain} mapFocusLabel={focusedMapObjectLabel} planningDemoHref={routeFocus === null || displayWindowOpen ? null : planningDemoHref} />
      {#if sceneRoles && heldRoleIds}
        <RoleBar declaration={sceneRoles} held={heldRoleIds} switchingTo={pendingRoleIds} request={requestRoleChange} openDialog={() => { roleDialogOpen = true }} />
      {/if}
      {#if keymapPanel}
        <!-- RoleBar listens in the capture phase, so a key it consumes (P, then a digit) arrives here defaultPrevented and never reaches the panel. -->
        <PanelKeyRouter placementActive={() => placementMode !== null} deliver={deliverPanelKey} onActiveChange={(active: boolean) => { panelKeysActive = active }} />
      {/if}
      {#if richOperationalUiReady && sceneId}
        <!-- A panel's own scene stores belong to one perspective: a role switch remounts it. -->
        {#key perspectiveEpoch}
        {#each surfacePanels as panel (panel.id)}
          {@const Panel = surfacePanelComponents[panel.id]}
          {#if surfacePanelIsOpen(panel, surfacePanelOpen) && Panel}
            <div id={`world-panel-${panel.id}`} class="presentation-panel-host" style:--panel-clear-right={`${mapCameraPadding.right}px`}><Panel {sceneId} {objects} {seenRoleIds} mapView={panelMapView} dataRevision={pluginDataRevisions[panel.id.split('.')[0]! ] ?? 0} {movingMarks} onWatchMarks={watchMarks} selectedItemId={pluginPanelSelections[panel.id] ?? null} onSelectItem={(itemId: string | null) => { pluginPanelSelections = { ...pluginPanelSelections, [panel.id]: itemId } }} onClose={() => setSurfacePanelOpen(panel.id, false)} onFocusMap={focusMapTarget} currentTime={currentPluginTime} selectedObjectId={selectedControllerId} onSelectObject={selectObjectById} connectInteraction={(interaction: SurfacePanelInteraction) => connectPanelInteraction(panel, interaction)} keysActive={panelKeysActive} roleSet={panelRoleSet} onMapCover={(cover: MapCover) => { panelMapCovers = { ...panelMapCovers, [panel.id]: assertMapCover(panel.id, cover) } }} onMapPrompt={(prompt: MapPrompt | null) => { panelMapPrompts = { ...panelMapPrompts, [panel.id]: prompt === null ? null : assertMapPrompt(panel.id, prompt) } }} onMapTargeting={(targeting: MapTargeting | null) => { panelMapTargetings = { ...panelMapTargetings, [panel.id]: targeting === null ? null : assertMapTargeting(panel.id, targeting) } }} /></div>
          {/if}
        {/each}
        {/key}
      {/if}
    </main>

    {#if mapGuidanceVisible && sceneState?.guidance}
    {#key sceneState.guidance.id}
    <SceneGuidance
      bind:bottom={guidanceBottom}
      guidance={sceneState.guidance}
      presented={markGuidancePresented}
      close={dismissGuidance}
    />
    {/key}
    {/if}
  </div>
{/if}

{#if surfaceRefusal !== null}
  <div class="surface-refusal" role="alert"><p>{surfaceRefusal}</p></div>
{/if}

{#if InsideView && insideShown !== null && insideObject !== undefined && sceneId !== null}
  <div class="surface-inside"><InsideView {sceneId} object={insideObject} as={insideShown.as} dataRevision={pluginDataRevisions[insideObject.pluginId] ?? 0} /></div>
{/if}

{#if DisplayWindow && displayWindowSceneId && displayWindowOpen && displayWindowRequest}
  <DisplayWindow
    sceneId={displayWindowSceneId}
    sceneJoin={displaySceneJoin}
    assetObjects={observedAssetObjects}
    collections={dashboardCollections}
    statusOf={statusPresentationFor}
    listings={conversationDisplays}
    request={displayWindowRequest}
    onPresentation={(sequence, applied, reason) => presentationDisplayWaiters.get(sequence)?.({ status: applied ? 'applied' : 'unavailable', ...(reason ? { reason } : {}) })}
    runsProcedures={object => procedureScopeForObject(object) !== null}
    procedureSummariesFor={procedureSummariesForObject}
    {openProcedureWindowAt}
    controller={controllerControls}
    openAssistant={sceneAssistantOffered && sceneId !== null && externalScreen === null ? openSceneAssistant : null}
    focusMap={focusMapTarget}
    close={closeDisplayWindow}
    planningDemoHref={routeFocus === null ? null : planningDemoHref}
    asSurface={surfaceRoute.kind === 'surface' && (surfaceRoute.surface.kind === 'display' || surfaceRoute.surface.kind === 'dashboard')}
    foot={surfaceMode ? 0 : dockRow}
    onBottom={bottom => { displayWindowBottom = bottom }}
    placeOnScreen={surfaceMode ? null : placeOnScreen}
    chromeless={screenChromeless}
    paused={screenPaused}
    onEscape={() => screenGreeting?.leave()}
    onShowing={showingOnScreen}
    onFills={fills => { displayWindowFills = fills }}
  />
{/if}

{#if !alarmSoundOnMap}
  <AlarmSoundButton view={alarmSoundView} onPress={pressAlarmSound} />
  <!-- Where windows fill the pane the status line is under them: the update notice stands beside this toggle. -->
  <UpdateNotice placement="corner" />
{/if}

<ProcedureInputRequests
  clearBelow={alarmSoundView.kind !== 'quiet'}
  requests={procedureInputRequests}
  open={openProcedureInputRequest}
  openChat={sceneAssistantOffered && sceneId !== null && externalScreen === null ? openSceneAssistant : undefined}
/>

{#if ProcedureSystemModal && sceneId && procedureSession}
  {#each procedureSystemWindowModels as windowEntry (windowEntry.id)}
    <ProcedureSystemModal
      {sceneId}
      plantId={windowEntry.plantId}
      provider={windowEntry.provider}
      unitName={windowEntry.object.label}
      unitStatus={statusPresentationFor(windowEntry.object)}
      unitContexts={procedureUnitContexts}
      session={procedureSession}
      {clock}
      {realtimeAttached}
      checkPerspective={perspectiveEpoch}
      checkEvidenceRevision={`${procedureEvidenceRevision}:${pluginDataRevisions[windowEntry.object.pluginId] ?? 0}`}
      checkEvidenceObject={windowEntry.object}
      initialProcedureId={windowEntry.initialProcedureId}
      windowOffsetIndex={windowEntry.index}
      focusRequest={windowEntry.focusRequest ?? 0}
      aiStart={windowEntry.aiStart}
      inputFocus={windowEntry.inputFocus}
      selectUnit={(objectId: ObjectId) => retargetProcedureSystem(windowEntry.id, objectId)}
      openDisplay={(listing) => requestDisplayWindow({ kind: 'listing', listing }, true)}
      asSurface={windowEntry.id === surfaceProcedureWindowId}
      placeOnScreen={surfaceMode ? undefined : () => placeOnScreen(procedureWindowSurface({ objectId: windowEntry.object.id, label: windowEntry.object.label }))}
      paused={screenPaused}
      close={() => closeProcedureSystem(windowEntry.id)}
    />
  {/each}
{/if}

{#if rolePicker}
  <RoleDialog
    mode="join"
    sceneTitle={rolePicker.sceneTitle}
    declaration={rolePicker.declaration}
    held={[]}
    hidden={hiddenRoleIds}
    initialHolders={rolePicker.holders}
    loadHolders={loadRoleHolders}
    describeCommands={undefined}
    apply={joinWithRoles}
    cancel={undefined}
  />
{/if}

{#if roleDialogOpen && sceneRoles && heldRoleIds}
  <RoleDialog
    mode="switch"
    sceneTitle={sceneDefinition?.title ?? ''}
    declaration={sceneRoles}
    held={heldRoleIds}
    hidden={hiddenRoleIds}
    initialHolders={null}
    loadHolders={loadRoleHolders}
    describeCommands={describeRoleCommands}
    apply={applyRoleDialog}
    cancel={() => { roleDialogOpen = false }}
  />
{/if}

{#if startupModalVisible}
  <StartupModal
    steps={startupSteps}
    tone={systemStatusTone}
    retry={joinScene}
    close={closeStartupModal}
    closeWhenReadyOnly={!startupStatusModalOpen}
  />
{/if}

{#if createDraft && CreateObjectModal}
  <CreateObjectModal {createDraft} {createObject} cancelCreate={placement.cancel} />
{/if}

{#if settingsModalOpen && SettingsModal}
  <SettingsModal
    {theme}
    close={closeSettings}
    {goToStartPage}
    {toggleTheme}
    resetScene={controllerControls ? resetOpenScene : null}
  />
{/if}

<style>
  .timeline-outcome { position: absolute; inset: 8px 12px auto auto; z-index: 21; display: flex; align-items: start; gap: 8px; max-width: min(440px, 80%); padding: 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); font-size: 12px; pointer-events: none; }
  .timeline-outcome button { pointer-events: auto; }
  /* Plugin panels measure their immediate surface. Keep its real geometry while lending pointer input only to the panel. */
  .presentation-panel-host { position: absolute; inset: 0; pointer-events: none; }
  :global(:where(.presentation-panel-host) > :where(*)) { pointer-events: auto; }
  :global(.world-presentation-target) { outline: 3px solid var(--accent) !important; outline-offset: 3px; }
  /* A surface this scene cannot show, said over the whole pane: above the map and its chrome, below the dialogs and windows. */
  .surface-inside { position: fixed; inset: 0; z-index: 39; background: var(--panel); color: var(--text); }
  .surface-refusal { position: fixed; inset: 0; z-index: 39; display: grid; place-items: center; padding: 24px; background: var(--panel); color: var(--text); }
  .surface-refusal p { max-width: 56ch; margin: 0; font-size: 18px; line-height: 1.45; text-align: center; overflow-wrap: anywhere; }

</style>
