<script lang="ts">
  // The scene page at /?scene=<S> (contract world/scenes-and-sessions.md, "The addresses"): once the page is seen
  // it starts a session of the scene, or joins the one its address names, and shows it with its controls, the
  // people in it, its plans and the Assistant beside it. The Assistant's room is scoped to the session: it may
  // change the session, never the scene. At the edit link it follows the scene: a new version gives a fresh session of
  // it, from the beginning, with the view as it stood. Its logic is scene-page.ts.
  import { onDestroy, onMount, untrack } from 'svelte'
  import {
    RESERVED_WORKSPACE,
    WORKSPACE_SURFACE_PARAMETER,
    workspaceResourceReferenceSchema,
    type ModuleCapabilityDescriptor,
    type ModuleQueryOutcome,
    type ModuleResourceDescriptor,
    type WorkspaceResourceReference,
    type WorkspaceSurface,
  } from '@leitbild/contracts'
  import AssistantLauncher from './AssistantLauncher.svelte'
  import PeopleChat from './PeopleChat.svelte'
  import PeopleControl from './PeopleControl.svelte'
  import SceneControls from './SceneControls.svelte'
  import SceneRoomControls from './SceneRoomControls.svelte'
  import SceneViewSwitch from './SceneViewSwitch.svelte'
  import WikiLink from './WikiLink.svelte'
  import Wordmark from './Wordmark.svelte'
  import WorkspaceComposer from './WorkspaceComposer.svelte'
  import { jsonRequest, request } from './api.ts'
  import { errorDiagnostic, plainErrorText } from './error-text.ts'
  import { pageTitle, withUnreadCount } from './page-title.ts'
  import { browserPeoplePorts } from './people-browser.ts'
  import { createPeopleSession, type PeopleSession, type PeopleState } from './people-session.ts'
  import { PEOPLE_SYNC_CAPABILITY_ID, type PersonWire } from './people-wire.ts'
  import { browserRecentScenes } from './recent-scenes.ts'
  import { createSceneAssistantOpening, type SceneAssistantResolution } from './scene-assistant-opening.ts'
  import {
    followedText, followVersions, keepInScene, openScene, planningFrameQuery, readSceneAddress, sceneHeading, sceneTextPath, sessionAddress,
    sessionTextPath, takeEditToken, whenShown, type SceneAddress, type SessionShown,
  } from './scene-page.ts'
  import { roomSelectsScene, roomServesScene, sceneDeclaresRoles, sameResource } from './scene-room-scope.ts'
  import { SCENE_VIEW_SWITCH_NARROW, sceneViewMenuLabel, sceneViewOf, type SceneView } from './scene-view.ts'

  interface InvocationResponse {
    readonly result: { readonly resource: ModuleResourceDescriptor['ref'] }
  }

  const workspaceId = RESERVED_WORKSPACE.id
  const encodedWorkspace = encodeURIComponent(workspaceId)
  // The page's own address as it arrived: the other site, if it holds the scene, gets the same query and fragment.
  const arrived = { query: location.search, hash: location.hash }
  const arrivedAddress = readSceneAddress(location.search) as SceneAddress
  let address = $state(arrivedAddress)
  const tabStorage = (() => { try { return sessionStorage } catch { return null } })()
  const edit = takeEditToken(arrivedAddress.scene, location.hash, tabStorage)
  // The edit token never stays in the address bar.
  if (edit.hash !== location.hash) history.replaceState(history.state, '', `${location.pathname}${location.search}${edit.hash}`)

  let shown = $state<SessionShown | null>(null)
  let refusal = $state<string | null>(null)
  let error = $state<string | null>(null)
  let resources = $state<ReadonlyArray<ModuleResourceDescriptor>>([])
  let capabilities = $state<ReadonlyArray<ModuleCapabilityDescriptor>>([])
  let failures = $state<ReadonlyArray<ModuleQueryOutcome>>([])
  let kept = $state<string | null>(null)
  let keeping = $state(false)

  // The words the session's view reads; each is kept in the address as it stands.
  const word = (name: string): string | null => address.rest.get(name)
  let planning = $state(word('planning'))
  let definition = $state(word('definition'))
  let focus = $state(word('focus'))
  let element = $state(word('element'))
  let option = $state(word('option'))
  let surface = $state(word(WORKSPACE_SURFACE_PARAMETER))
  let agentsRoomId = $state(word('agents'))
  let agentsVisible = $state(word('agents') !== null)

  const session = $derived(shown?.session ?? null)
  const sessionResource = $derived(resources.find(resource => resource.ref.type === 'world.scene' && resource.ref.id === session))
  const agentsResource = $derived(resources.find(resource => resource.ref.type === 'agents.room' && resource.ref.id === agentsRoomId))
  const planResource = $derived(resources.find(resource => resource.ref.type === 'planning.plan' && resource.ref.id === planning))
  const sessionRooms = $derived(sessionResource === undefined ? [] : resources.filter(resource =>
    resource.ref.type === 'agents.room' && roomSelectsScene(resource, sessionResource)))
  const planningAvailable = $derived(capabilities.some(capability => capability.moduleId === 'planning'))
  const planningQuery = $derived(shown === null ? null : planningFrameQuery({
    scene: shown.scene, session: shown.session, planning, definition, option,
    agents: agentsRoomId !== null && agentsVisible ? agentsRoomId : null,
  }))
  const planningPath = $derived(planningQuery === null ? null : `/workspaces/${encodedWorkspace}/planning?${planningQuery}`)
  const focusedSubjects = $derived([
    ...(sessionResource === undefined ? [] : [sessionResource.ref]),
    ...(planResource === undefined ? [] : [planResource.ref]),
  ])
  const sceneView = $derived<SceneView>(sceneViewOf(planning === 'demo' ? null : planning))

  /** The address as the view stands: the session link with its words. */
  const currentAddress = (): string => {
    if (shown === null) return `${location.pathname}${location.search}`
    const rest = new URLSearchParams(address.rest)
    const set = (name: string, value: string | null): void => { if (value === null) rest.delete(name); else rest.set(name, value) }
    set('planning', planning)
    set('definition', planning === 'demo' ? definition : null)
    set('agents', agentsVisible ? agentsRoomId : null)
    return sessionAddress({ ...address, rest }, shown.session)
  }
  const writeAddress = (push = false): void => {
    const next = currentAddress()
    if (next === `${location.pathname}${location.search}`) return
    if (push) history.pushState(null, '', next)
    else history.replaceState(null, '', next)
  }

  /** Reads the address's words again (Back, Forward, or Planning showing another address in place). */
  const applyAddress = (): void => {
    const read = readSceneAddress(location.search)
    if (read === null || read.scene !== address.scene) return location.reload()
    // Another session of the scene is another page.
    if (shown !== null && read.session !== shown.session) return location.reload()
    address = read
    planning = word('planning')
    definition = word('definition')
    focus = word('focus')
    element = word('element')
    option = word('option')
    surface = word(WORKSPACE_SURFACE_PARAMETER)
    agentsRoomId = word('agents')
    agentsVisible = agentsRoomId !== null
  }

  let resourceRequest = 0
  const refreshResources = async (): Promise<void> => {
    const token = ++resourceRequest
    const answer = await request<{ resources: ReadonlyArray<ModuleResourceDescriptor>; modules: ModuleQueryOutcome[] }>(`/api/workspaces/${encodedWorkspace}/resources`)
    if (token !== resourceRequest) return
    resources = answer.resources
    failures = answer.modules.filter(outcome => outcome.status === 'failed')
    if (agentsRoomId !== null && agentsResource !== undefined && sessionResource !== undefined && !roomServesScene(agentsResource, sessionResource)) {
      agentsRoomId = null
      agentsVisible = false
      writeAddress()
    }
  }

  // The session's clock answered 404: when World no longer lists it, it has lapsed, and its link gives a fresh one, said once.
  const sessionGone = async (): Promise<void> => {
    await refreshResources()
    if (!failures.some(outcome => outcome.moduleId === 'world') && sessionResource === undefined) location.reload()
  }

  const load = async (): Promise<void> => {
    await whenShown(document)
    try {
      const opening = await openScene(address, { fetch: (input, init) => fetch(input, init), query: arrived.query, hash: arrived.hash })
      if (opening.kind === 'elsewhere') return location.replace(opening.href)
      if (opening.kind === 'refused') { refusal = opening.text; return }
      const [listing] = await Promise.all([
        request<{ capabilities: ReadonlyArray<ModuleCapabilityDescriptor> }>(`/api/workspaces/${encodedWorkspace}/capabilities`),
        refreshResources(),
      ])
      capabilities = listing.capabilities
      shown = opening
      browserRecentScenes().opened({ scene: opening.scene, session: opening.session, label: opening.label })
      writeAddress()
    } catch (cause) {
      console.error(errorDiagnostic(cause))
      refusal = plainErrorText(cause)
    }
  }

  const keep = async (): Promise<void> => {
    if (shown === null || edit.token === null || keeping) return
    keeping = true
    try {
      const answer = await keepInScene(shown.scene, shown.session, edit.token, (input, init) => fetch(input, init))
      // The version this page kept is this session: following the scene does not start it again.
      if (answer.kind === 'kept') keptVersion = Math.max(keptVersion, answer.version)
      kept = answer.kind === 'kept' ? `Kept in the scene as version ${answer.version}.` : answer.text
    } catch (cause) {
      console.error(errorDiagnostic(cause))
      kept = plainErrorText(cause)
    } finally { keeping = false }
  }

  // The edit link follows the scene: a newer version than the page shows (or kept) gives a fresh session of the newest
  // version, from the beginning. The page's words (its view, focus and plans) stay; the old session ends as sessions do.
  let keptVersion = 0
  const followNewer = async (): Promise<void> => {
    const opening = await openScene({ ...address, session: null }, { fetch: (input, init) => fetch(input, init), query: arrived.query, hash: arrived.hash })
    if (opening.kind !== 'session') { if (opening.kind === 'refused') error = opening.text; return }
    const assistantShown = agentsVisible
    shown = { ...opening, notice: followedText(opening.version) }
    kept = null
    // The Assistant's room was the old session's.
    agentsRoomId = null
    agentsVisible = false
    browserRecentScenes().opened({ scene: opening.scene, session: opening.session, label: opening.label })
    writeAddress()
    await refreshResources()
    if (assistantShown && sceneAssistantAvailable) await openSceneAssistant()
  }
  $effect(() => {
    if (shown === null || edit.token === null) return
    const scene = shown.scene
    return untrack(() => followVersions({
      scene, fetch: (input, init) => fetch(input, init),
      seen: () => Math.max(shown?.version ?? 0, keptVersion),
      visible: () => document.visibilityState === 'visible',
      newer: async () => { try { await followNewer() } catch (cause) { console.error(errorDiagnostic(cause)); error = plainErrorText(cause) } },
    }))
  })

  // The session's simulation or its plans: each switch is one history entry, and only `planning` changes, so the
  // World frame keeps its document behind the plans.
  const showSceneView = (view: SceneView): void => {
    if (view === sceneView || (view === 'plans' && !planningAvailable)) return
    planning = view === 'plans' ? 'library' : null
    writeAddress(true)
  }
  let barNarrow = $state(typeof matchMedia === 'function' && matchMedia(SCENE_VIEW_SWITCH_NARROW).matches)
  $effect(() => {
    const query = matchMedia(SCENE_VIEW_SWITCH_NARROW)
    const update = (): void => { barNarrow = query.matches }
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  })

  // Planning moved to another address of this scene page (workspace-open-message.ts): one history entry. What it
  // names, such as a new plan, is judged against a fresh read of the resources.
  const openAddressInPlace = (next: string): void => {
    if (next === `${location.pathname}${location.search}`) return
    history.pushState(null, '', next)
    applyAddress()
    void refreshResources().catch(cause => { error = plainErrorText(cause) })
  }

  // A chat display about another session than this one is not opened here.
  const sceneRefusal = async (scene: WorkspaceResourceReference): Promise<string | null> => {
    if (sessionResource === undefined || !sameResource(scene, sessionResource.ref)) return 'The display is about another session; open that session\'s link to see it'
    return null
  }

  // "Open on another screen…": the session's link with that surface, in a window of its own.
  const placeSurface = (placed: WorkspaceSurface): void => {
    if (shown === null) return
    const rest = new URLSearchParams(address.rest)
    rest.set(WORKSPACE_SURFACE_PARAMETER, placed.surface)
    window.open(sessionAddress({ ...address, rest }, shown.session), '_blank', 'noopener')
  }

  // The Assistant beside the session, in a room scoped to the session; a session with roles offers none.
  const assistantCapability = $derived(capabilities.find(item => item.id === 'agents.assistance.open' && item.scope.kind === 'workspace'))
  const sceneAssistantAvailable = $derived(sessionResource !== undefined && assistantCapability !== undefined && !sceneDeclaresRoles(sessionResource))
  const openSessionRoom = async (scene: WorkspaceResourceReference, assertCurrent: () => void): Promise<SceneAssistantResolution> => {
    assertCurrent()
    if (!sceneAssistantAvailable || !sessionResource || !assistantCapability) throw new Error('The Assistant is unavailable for this session')
    const resource = sessionResource, capability = assistantCapability
    const existing = agentsResource && roomSelectsScene(agentsResource, resource) ? agentsResource : sessionRooms[0]
    if (existing) return { scene, room: existing.ref }
    const answer = await request<InvocationResponse>(`/api/workspaces/${encodedWorkspace}/capabilities/${encodeURIComponent(capability.id)}/invoke`, jsonRequest('POST', {
      input: { scope: { kind: 'resource', resource: scene }, title: shown?.label ?? resource.title, focusedSubjects: [scene] }, actor: { kind: 'human' },
    }))
    assertCurrent()
    const room = workspaceResourceReferenceSchema.parse(answer.result.resource)
    void refreshResources().catch(cause => { error = plainErrorText(cause) })
    return { scene, room }
  }
  const resolveSessionAssistant = createSceneAssistantOpening({ current: () => sessionResource?.ref ?? null, resolve: openSessionRoom })
  const openSceneAssistant = async (signal?: AbortSignal, assertDelivery?: () => void): Promise<SceneAssistantResolution> => {
    signal?.throwIfAborted(); assertDelivery?.()
    const resolved = await resolveSessionAssistant()
    signal?.throwIfAborted(); assertDelivery?.()
    agentsRoomId = resolved.room.id
    agentsVisible = true
    writeAddress()
    return resolved
  }
  const toggleSceneAssistant = async (): Promise<void> => {
    if (!agentsVisible) { await openSceneAssistant(); return }
    agentsVisible = false
    writeAddress()
  }
  const selectRoom = (roomId: string): void => {
    agentsRoomId = roomId
    agentsVisible = true
    writeAddress()
  }
  const refreshAndSelectRoom = async (roomId: string): Promise<void> => {
    await refreshResources()
    selectRoom(roomId)
  }

  // People and direct chat (Agents' people Capabilities): one session per page, made once the session shows.
  const peopleAvailable = $derived(capabilities.some(capability => capability.id === PEOPLE_SYNC_CAPABILITY_ID))
  let people = $state.raw<PeopleSession | null>(null)
  let peopleState = $state.raw<PeopleState | null>(null)
  let peopleControl = $state<ReturnType<typeof PeopleControl> | null>(null)
  let worldPane = $state<HTMLElement | null>(null)
  let chatFocusRequest = $state(0)
  const peopleShown = $derived(people !== null && peopleState !== null && peopleAvailable && sessionResource !== undefined)
  $effect(() => {
    if (people !== null || !peopleAvailable || !sessionResource) return
    untrack(() => {
      const created = createPeopleSession({ workspaceId, ports: browserPeoplePorts() })
      peopleState = created.state()
      created.subscribe(state => { peopleState = state })
      people = created
    })
  })
  $effect(() => {
    const viewing = peopleAvailable ? sessionResource?.ref ?? null : null
    const current = people
    untrack(() => current?.setViewing(viewing))
  })
  onDestroy(() => people?.dispose())
  const openPeopleChat = (person: PersonWire): void => { people?.openChat(person); chatFocusRequest += 1 }
  const closePeopleChat = (): void => { people?.closeChat(); peopleControl?.focusTrigger() }

  $effect(() => {
    const title = pageTitle(shown === null ? null : shown.label ?? shown.scene)
    document.title = withUnreadCount(title, peopleState?.active ? peopleState.unreadTotal : 0)
  })

  onMount(() => {
    addEventListener('popstate', applyAddress)
    void load()
    return () => removeEventListener('popstate', applyAddress)
  })
</script>

<header class="workspace-bar">
  <div class="workspace-identity"><Wordmark href="/" tone="dark" compact label="Leitbild.ai home" />
    {#if shown}<span class="scene-heading" title={sceneHeading(shown)}>{sceneHeading(shown)}</span>
      <a class="read" href={sessionTextPath(shown.scene, shown.session)} target="_blank" rel="noopener" title="This session as people read it, as it stands">Read</a>
      {#if edit.token !== null}<a class="read" href={sceneTextPath(shown.scene)} target="_blank" rel="noopener" title="The scene's newest version as people read it">Read the scene</a>{/if}
    {/if}
    {#if peopleShown && people && peopleState && sessionResource && shown}<PeopleControl bind:this={peopleControl} session={people} people={peopleState}
      sceneUrl={`${location.origin}${sessionAddress(address, shown.session)}`} sceneId={sessionResource.ref.id} onOpenChat={openPeopleChat} />{/if}
  </div>
  <div class="workspace-actions">
    {#if shown && edit.token !== null}
      <button class="keep" type="button" disabled={keeping} title="Make this session, as it stands, the scene's next version" onclick={() => void keep()}>{keeping ? 'Keeping…' : 'Keep in the scene'}</button>
    {/if}
    {#if planningAvailable && sessionResource}<SceneViewSwitch shown={sceneView} onswitch={showSceneView} />{/if}
    {#if sessionResource}
      <SceneControls {workspaceId} resource={sessionResource} {capabilities}
        refreshResources={sessionGone}
        reportError={message => { error = message }}
        retractError={message => { if (error === message) error = null }}
        moreItems={planningAvailable && barNarrow ? [{ label: sceneViewMenuLabel(sceneView), onselect: () => showSceneView(sceneView === 'plans' ? 'simulation' : 'plans') }] : []} />
      {#if agentsVisible && !sceneDeclaresRoles(sessionResource)}
        <SceneRoomControls {workspaceId} currentScene={sessionResource} rooms={sessionRooms} activeRoomId={agentsRoomId} {capabilities}
          onRoomSelected={selectRoom} onChanged={refreshAndSelectRoom} />
      {/if}
      {#if !sceneDeclaresRoles(sessionResource)}
        <AssistantLauncher label={agentsVisible ? 'Assistant' : 'Ask'} disabled={assistantCapability === undefined} toggle={toggleSceneAssistant} active={agentsVisible} onError={message => { error = message }} />
      {/if}
    {/if}
    <WikiLink />
  </div>
</header>

<main id="main" tabindex="-1" class="workspace-main">
  {#if refusal}
    <section class="notice error" role="alert"><p>{refusal}</p><a href="/">Leitbild home</a></section>
  {:else if !shown}
    <section class="notice">Opening the scene…</section>
  {:else}
    {#if shown.notice}<p class="notice" role="status">{shown.notice}</p>{/if}
    {#if kept}<p class="notice" role="status">{kept}</p>{/if}
    {#each failures as outcome (outcome.moduleId)}{#if outcome.status === 'failed'}<p class="notice error" role="alert">{outcome.failure.message}</p>{/if}{/each}
    <WorkspaceComposer {workspaceId} scene={shown.scene} worldSceneId={shown.session} worldFocus={focus} worldElement={element} worldOption={option} worldSurface={surface}
      worldRoles={address.roles} {planningPath} planningResource={planResource?.ref ?? null} {resources} rereadResources={refreshResources}
      onResourceCatalogChange={() => { void refreshResources().catch(cause => { error = plainErrorText(cause) }) }}
      {focusedSubjects} {agentsRoomId} {agentsVisible} onShowAgents={() => { agentsVisible = agentsRoomId !== null; writeAddress() }}
      {sceneRefusal} onOpenScene={() => {}} onShowSimulation={() => showSceneView('simulation')} onOpenAddress={openAddressInPlace}
      {sceneAssistantAvailable} onOpenSceneAssistant={openSceneAssistant} onPlaceSurface={placeSurface} onError={message => { error = message }} bind:worldPane />
    {#if peopleShown && people && peopleState?.chat}<PeopleChat session={people} chat={peopleState.chat} notice={peopleState.notice} outboxSaved={peopleState.outboxSaved} anchor={worldPane}
      focusRequest={chatFocusRequest} onClose={closePeopleChat} />{/if}
    {#if error}<p class="workspace-error" role="alert">{error}<button type="button" aria-label="Dismiss" onclick={() => { error = null }}>×</button></p>{/if}
  {/if}
</main>

<style>
  /* The title takes the room the other controls leave and shortens there: its own length (width 0, up to its text)
     never counts towards the bar's, so a long one cannot make the page wider than the window. Whole on hover. */
  .workspace-identity { min-width: auto; flex: 1 1 auto; }
  .scene-heading { width: 0; min-width: 4ch; max-width: max-content; flex: 1 1 0; overflow: hidden; color: #dfe8dc; font-size: .82rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
  .read { flex-shrink: 0; color: #b9d7f5; font-size: .74rem; font-weight: 600; white-space: nowrap; }
  .read:focus-visible { outline: 2px solid var(--lb-focus-on-dark); outline-offset: 2px; }
  .workspace-bar { height: auto; min-height: 42px; }
  .workspace-actions { flex-wrap: wrap; }
  .workspace-actions > :global(:not(.scene-controls):not(.scene-room-controls)) { flex-shrink: 0; }
  .workspace-actions > :global(.scene-room-controls) { flex: 0 1 auto; }
  .workspace-actions :global(.scene-room-controls select) { min-width: 4ch; flex: 1 1 auto; }
  .keep { min-height: 28px; padding: 0 .6rem; border: 1px solid #65a9ea; border-radius: 6px; color: #d8ecff; background: #1c4261; font: inherit; font-size: .74rem; font-weight: 650; cursor: pointer; }
  .keep:disabled { opacity: .6; cursor: wait; }
  .keep:focus-visible { outline: 2px solid var(--lb-focus-on-dark); outline-offset: 2px; }
  @media (max-width: 760px) {
    .workspace-bar { min-height: 44px; flex-wrap: wrap; gap: 2px; padding: 2px 8px; }
    .workspace-identity { flex: 1 0 100%; min-width: 0; }
    .workspace-actions { width: 100%; gap: 4px; }
    .workspace-actions > :global(.scene-controls) { flex: 1 1 auto; }
    .workspace-bar :global(button) { min-height: 44px; }
  }
</style>
