<script lang="ts">
  import { onMount } from 'svelte'
  import type { ModuleCapabilityDescriptor, ModuleResourceDescriptor } from '@leitbild/contracts'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Icon from './Icon.svelte'
  import MoreMenu, { type MoreMenuItem } from './MoreMenu.svelte'
  import { jsonRequest, request } from './api.ts'
  import { catalogDeleteBody, catalogDeleteItem, catalogNoun, createCatalogRemover, type CatalogDeleteItem } from './catalog-delete.ts'
  import { createRecoverableError } from './recoverable-error.ts'
  import { simulationTimeLabel } from './simulation-time.ts'

  interface AccelerationState {
    readonly kind: 'continuous' | 'timed'
    readonly status: 'running' | 'paused' | 'stopped' | 'completed' | 'failed'
    readonly startedSimulationTime: string
    readonly targetSimulationTime?: string
    readonly currentSimulationTime: string
    readonly onComplete: 'pause' | 'play-realtime'
    readonly startedAt: string
    readonly updatedAt: string
    readonly activeWallMs: number
    readonly simulatedMs: number
    readonly measuredSpeed: number
    readonly error?: string
  }
  interface ExecutionState {
    readonly playback: 'playing' | 'paused'
    readonly pace: 'realtime' | 'maximum'
    readonly currentSimulationTime: string
    readonly updatedAt: string
    readonly maximumPace: { readonly available: boolean; readonly reason?: string }
    readonly acceleration: AccelerationState | null
  }
  interface InvocationResponse<T> {
    readonly result: T
    readonly createdResources?: ReadonlyArray<ModuleResourceDescriptor['ref']>
  }

  interface Props {
    readonly workspaceId: string
    readonly resource: ModuleResourceDescriptor
    readonly capabilities: ReadonlyArray<ModuleCapabilityDescriptor>
    /** `replace`: the open scene was deleted, so Back must not return to it. */
    readonly onSwitch: (sceneId: string, replace?: boolean) => void
    readonly onClose: () => void
    readonly refreshResources: () => Promise<void>
    readonly reportError: (message: string) => void
    /** Takes back an error reported here once its cause is gone, where the page still shows it. */
    readonly retractError: (message: string) => void
    /** The page's own entries for the More menu, shown before Delete. */
    readonly moreItems?: ReadonlyArray<MoreMenuItem>
  }

  let { workspaceId, resource, capabilities, onSwitch, onClose, refreshResources, reportError, retractError, moreItems = [] }: Props = $props()
  let execution = $state<ExecutionState | null>(null)
  let actionBusy = $state(false)
  let actionError = $state('')
  /** What the duration dialog offers first: a few minutes, not past a short exercise's end. */
  let minutes = $state(5)
  /** One-tap durations, so a touch screen needs no keyboard. */
  const quickMinutes = [1, 2, 5] as const
  let onComplete = $state<'pause' | 'play-realtime'>('pause')
  let copyName = $state('')
  let wallNow = $state(Date.now())
  let copyDialog = $state<HTMLDialogElement | null>(null)
  let timerDialog = $state<HTMLDialogElement | null>(null)
  let paceDialog = $state<HTMLDialogElement | null>(null)
  let notice = $state('')
  let noticeTimer: ReturnType<typeof setTimeout> | null = null
  let refreshToken = 0
  let deleteTargets = $state<ReadonlyArray<CatalogDeleteItem>>([])
  let confirmingDelete = $state(false)
  let moreMenu = $state<{ focus(): void } | null>(null)
  /** A 404 asked the Workspace's list once whether this scene still exists; a second one is reported. */
  let goneChecked = false
  // The scene's clock is read every second: a failed read is reported while it fails and taken back once a read succeeds.
  const readFailure = createRecoverableError({ report: message => reportError(message), retract: message => retractError(message) })

  const capabilityAvailableFor = (candidate: ModuleResourceDescriptor, id: string): boolean => {
    const capability = capabilities.find(entry => entry.id === id)
    return capability !== undefined && candidate.capabilityIds.includes(capability.id)
  }
  const capabilityAvailable = (id: string): boolean => capabilityAvailableFor(resource, id)
  const invoke = async <T>(target: ModuleResourceDescriptor['ref'], capabilityId: string, input: unknown): Promise<InvocationResponse<T>> =>
    await request(`/api/workspaces/${encodeURIComponent(workspaceId)}/capabilities/${encodeURIComponent(capabilityId)}/invoke`,
      jsonRequest('POST', { resource: target, input, actor: { kind: 'human' } }))
  const refresh = async (): Promise<void> => {
    const token = ++refreshToken
    try {
      const nextExecution = await invoke<ExecutionState>(resource.ref, 'world.scene.execution.read', {})
      if (token !== refreshToken) return
      execution = nextExecution.result
      goneChecked = false
      readFailure.recovered()
    } catch (cause) {
      // While a delete runs, its dialog reports the outcome.
      if (token !== refreshToken || confirmingDelete) return
      // A scene deleted elsewhere answers 404: reading the Workspace's Resources again closes it on this page.
      if ((cause as { status?: unknown }).status === 404 && !goneChecked) {
        goneChecked = true
        void refreshResources().catch(refreshCause => reportError(refreshCause instanceof Error ? refreshCause.message : String(refreshCause)))
        return
      }
      readFailure.failed(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const runAction = async (action: () => Promise<void>): Promise<void> => {
    if (actionBusy) return
    actionBusy = true
    actionError = ''
    try { await action() }
    catch (cause) {
      actionError = cause instanceof Error ? cause.message : String(cause)
      reportError(actionError)
    } finally {
      actionBusy = false
    }
  }
  const showNotice = (message: string): void => {
    if (noticeTimer !== null) clearTimeout(noticeTimer)
    notice = message
    noticeTimer = setTimeout(() => { notice = ''; noticeTimer = null }, 2_000)
  }
  const openCopyDialog = (): void => {
    // A copy is a scene of its own; it starts with the name of the scene it is made from.
    copyName = resource.title
    copyDialog?.showModal()
  }
  const createCopy = (): void => {
    void runAction(async () => {
      const response = await invoke<{ readonly id: string; readonly title: string }>(resource.ref, 'world.scene.copy', copyName.trim() === '' ? {} : { name: copyName.trim() })
      await refreshResources()
      copyDialog?.close()
      onSwitch(response.result.id)
      showNotice(`You are now in ${response.result.title}`)
    })
  }
  const setExecution = (input: { readonly playback?: ExecutionState['playback']; readonly pace?: ExecutionState['pace'] }): void => {
    void runAction(async () => {
      refreshToken += 1
      execution = (await invoke<ExecutionState>(resource.ref, 'world.scene.execution.set', input)).result
    })
  }
  const togglePlayback = (): void => setExecution({ playback: execution?.playback === 'playing' ? 'paused' : 'playing' })
  /**
   * Maximum pace runs the scene as fast as it can until it is switched back,
   * with no end: one stray tap could carry an exercise far past its end. So
   * arming it asks first, and offers a fixed duration instead; switching
   * back to realtime never asks.
   */
  const togglePace = (): void => {
    if (execution?.pace === 'maximum') return setExecution({ pace: 'realtime' })
    paceDialog?.showModal()
  }
  const armMaximumPace = (): void => {
    paceDialog?.close()
    setExecution({ pace: 'maximum' })
  }
  const chooseDuration = (): void => {
    paceDialog?.close()
    timerDialog?.showModal()
  }
  const advanceBy = (duration: number): void => {
    if (!Number.isFinite(duration) || duration <= 0) return
    void runAction(async () => {
      refreshToken += 1
      execution = (await invoke<ExecutionState>(resource.ref, 'world.scene.execution.advance', { minutes: duration, onComplete })).result
      timerDialog?.close()
    })
  }
  const advanceByDuration = (): void => advanceBy(minutes)
  // Each scene is deleted through the delete Capability its own descriptor names.
  const removeScene = $derived(createCatalogRemover(workspaceId))
  const deletableScene = (member: ModuleResourceDescriptor): CatalogDeleteItem | null => catalogDeleteItem(member, capabilities)
  const askDelete = (member: ModuleResourceDescriptor): void => {
    const item = deletableScene(member)
    if (!item) return
    deleteTargets = [item]
    confirmingDelete = true
  }
  /**
   * Deleting the open scene goes back to the Workspace page, in place of the
   * deleted scene's address so Back does not return to it.
   */
  const scenesDeleted = async (removed: ReadonlyArray<CatalogDeleteItem>): Promise<void> => {
    if (removed.length === 0) return
    if (removed.some(item => item.subject.ref.id === resource.ref.id)) return onClose()
    await refreshResources().catch(cause => reportError(cause instanceof Error ? cause.message : String(cause)))
  }
  // A closed confirmation returns to the scene actions.
  const focusAfterDelete = (): void => { moreMenu?.focus() }
  const displayTime = $derived(simulationTimeLabel(execution, wallNow))

  $effect(() => {
    resource.ref.id
    void refresh()
  })
  onMount(() => {
    const clockTicker = setInterval(() => { wallNow = Date.now() }, 250)
    const poll = setInterval(() => { void refresh() }, 1_000)
    return () => {
      clearInterval(clockTicker)
      clearInterval(poll)
      if (noticeTimer !== null) clearTimeout(noticeTimer)
    }
  })
</script>

<div class="scene-controls" aria-label="Simulation controls">
  <span class="scene-title" title={resource.title}>{resource.title}</span>
  <button class="playback" class:active={execution?.playback === 'playing'} type="button" disabled={!execution || actionBusy || !capabilityAvailable('world.scene.execution.set')} onclick={togglePlayback} title={execution?.playback === 'playing' ? 'Playing — click to pause' : 'Paused — click to play'} aria-label={execution?.playback === 'playing' ? 'Pause simulation' : 'Play simulation'}>{#if execution?.playback === 'playing'}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 4 13 8-13 8z"/></svg>{/if}</button>
  <span class:fast={execution?.pace === 'maximum'} class="clock" title={execution?.playback === 'playing' && execution?.pace === 'maximum' ? `Playing at ${execution.acceleration?.measuredSpeed.toFixed(1) ?? '0.0'}× measured` : execution?.pace === 'maximum' ? 'Paused with maximum pace armed' : execution?.playback === 'paused' ? 'Simulation paused' : 'Simulation playing in realtime'}>{displayTime}{#if execution?.pace === 'maximum'}<small>{execution.playback === 'playing' ? `${execution.acceleration?.measuredSpeed.toFixed(1) ?? '0.0'}×` : 'MAX armed'}</small>{/if}</span>
  <button class="advance" class:active={execution?.acceleration?.kind === 'timed' && ['running', 'paused'].includes(execution.acceleration.status)} type="button" disabled={actionBusy || !capabilityAvailable('world.scene.execution.advance') || execution?.maximumPace.available === false} onclick={() => timerDialog?.showModal()} title={execution?.maximumPace.available === false ? execution.maximumPace.reason ?? 'Maximum pace unavailable' : 'Fast-forward for a fixed number of simulated minutes'} aria-label="Advance simulation by a fixed duration">Advance…</button>
  {#snippet moreTrigger()}<span class="more-label">More</span><Icon name="dots" size={16} />{/snippet}
  <div class="scene-more"><MoreMenu bind:this={moreMenu} label="More scene actions" trigger={moreTrigger} tone="dark" triggerClass="scene-more-trigger" items={[
    { label: 'Copy this scene', disabled: actionBusy || !capabilityAvailable('world.scene.copy'), onselect: openCopyDialog },
    { label: execution?.pace === 'maximum' ? 'Switch to realtime pace' : 'Run at maximum pace', title: execution?.pace === 'maximum' ? 'Resume realtime pace' : execution?.maximumPace.available === false ? execution.maximumPace.reason ?? 'Maximum pace unavailable' : 'Run continuously as fast as the simulation allows', disabled: !execution || actionBusy || !capabilityAvailable('world.Run.execution.set') || !execution.maximumPace.available && execution.pace !== 'maximum', onselect: togglePace },
    ...moreItems,
    { label: 'Delete this scene', danger: true, disabled: deletableScene(resource) === null, onselect: () => askDelete(resource) },
  ]} /></div>
</div>
{#if actionError}<div class="control-error" role="alert">{actionError}</div>{/if}
<ConfirmDialog bind:open={confirmingDelete} items={deleteTargets} noun={catalogNoun(deleteTargets)} body={catalogDeleteBody(deleteTargets)}
  remove={removeScene} onfinished={scenesDeleted} returnFocus={focusAfterDelete} />
{#if notice}<div class="switch-notice" role="status">{notice}</div>{/if}

<dialog class="control-dialog" bind:this={copyDialog}>
  <header><div><small>Independent scene</small><h2>Copy {resource.title}</h2></div><button class="close" type="button" onclick={() => copyDialog?.close()} aria-label="Close">×</button></header>
  <label>Copy name <span>(optional)</span><input maxlength="120" bind:value={copyName} /></label>
  <div class="actions"><button class="primary" type="button" disabled={actionBusy} onclick={createCopy}>{actionBusy ? 'Copying…' : 'Create copy'}</button></div>
  <p class="hint">The copy starts paused at the current simulation boundary. It can then run or fast-forward independently.</p>
</dialog>

<dialog class="control-dialog" bind:this={timerDialog}>
  <header><div><small>Simulation time</small><h2>Fast-forward by duration</h2></div><button class="close" type="button" onclick={() => timerDialog?.close()} aria-label="Close">×</button></header>
  {#if execution?.acceleration?.kind === 'timed' && ['running', 'paused'].includes(execution.acceleration.status)}
    <section class="progress"><strong>{execution.acceleration.status === 'running' ? `Maximum pace · ${execution.acceleration.measuredSpeed.toFixed(1)}×` : 'Paused · target retained'}</strong><span>{new Date(execution.acceleration.currentSimulationTime).toLocaleString()} → {execution.acceleration.targetSimulationTime ? new Date(execution.acceleration.targetSimulationTime).toLocaleString() : ''}</span></section>
    <div class="actions"><button class="primary" type="button" disabled={actionBusy} onclick={() => setExecution({ playback: execution?.playback === 'playing' ? 'paused' : 'playing' })}>{execution.acceleration.status === 'running' ? 'Pause' : 'Resume'}</button></div>
  {:else}
    <fieldset><legend>When the target is reached</legend><label class="choice"><input type="radio" value="pause" bind:group={onComplete} /> Pause</label><label class="choice"><input type="radio" value="play-realtime" bind:group={onComplete} /> Play in realtime</label></fieldset>
    <div class="quick" role="group" aria-label="Fast-forward by">
      {#each quickMinutes as quick (quick)}<button type="button" disabled={actionBusy} onclick={() => advanceBy(quick)}>+{quick} min</button>{/each}
    </div>
    <label>Or simulated minutes<input type="number" min="0.01" max="10080" step="1" bind:value={minutes} /></label>
    <div class="actions"><button class="primary" type="button" disabled={actionBusy} onclick={advanceByDuration}>{actionBusy ? 'Starting…' : 'Start fast-forward'}</button></div>
  {/if}
  <p class="hint">Live external feeds cannot invent future observations and will reject fast-forward.</p>
</dialog>

<dialog class="control-dialog" bind:this={paceDialog}>
  <header><div><small>Simulation time</small><h2>Run at maximum pace?</h2></div><button class="close" type="button" onclick={() => paceDialog?.close()} aria-label="Close">×</button></header>
  <p class="hint">Maximum pace runs the simulation as fast as it can, without stopping, until you switch it back to realtime. It does not stop at the end of an exercise, and the scene cannot be wound back. To skip a few minutes, fast-forward by a duration instead.</p>
  <div class="actions"><button type="button" disabled={actionBusy} onclick={armMaximumPace}>Run at maximum pace</button><button class="primary" type="button" onclick={chooseDuration}>Fast-forward by a duration</button></div>
</dialog>

<style>
  .scene-controls { min-width: 0; margin-left: auto; display: flex; align-items: center; gap: .35rem; color: #dfe8dc; }
  .scene-more { display: flex; }
  .scene-more :global(.scene-more-trigger) { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 0 .45rem; color: inherit; background: #243128; border: 1px solid #536157; border-radius: 6px; font: inherit; cursor: pointer; }
  button { min-width: 30px; min-height: 28px; padding: 0 .45rem; border: 1px solid #536157; border-radius: 6px; color: inherit; background: #243128; font: inherit; cursor: pointer; }
  button:hover { border-color: #87958a; background: #314037; } button:disabled { opacity: .45; cursor: wait; } button.active { border-color: #65a9ea; color: #b9dcff; background: #1c4261; }
  button:focus-visible, .scene-more :global(.scene-more-trigger:focus-visible) { outline: 2px solid var(--lb-focus-on-dark); outline-offset: 2px; }
  button svg { width: 16px; height: 16px; display: block; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .clock { min-width: 112px; padding: 0 .25rem; color: #cbd6cc; font: 600 .74rem/1 ui-monospace, SFMono-Regular, Menlo, monospace; text-align: center; white-space: nowrap; } .clock small { margin-left: .28rem; color: #8ec6ff; font-size: .64rem; } .clock.fast { color: #d8ecff; }
  .scene-title { max-width: min(250px, 24vw); overflow: hidden; color: #dfe8dc; font-size: .7rem; text-overflow: ellipsis; white-space: nowrap; }
  /* Beside the Simulation | Plans switch a long scene title would push the bar onto two rows on a 1,024 px screen;
     it shortens instead, with the whole title on hover. */
  @media (max-width: 1100px) { .scene-title { max-width: 140px; } }
  .control-error { position: fixed; z-index: 120; top: 3rem; right: 1rem; max-width: min(440px, calc(100vw - 2rem)); padding: .65rem .8rem; border-radius: 8px; color: #fff; background: #8e302b; box-shadow: 0 8px 24px #0005; font-size: .78rem; }
  .switch-notice { position: fixed; z-index: 140; top: 50%; left: 50%; translate: -50% -50%; max-width: min(520px, calc(100vw - 2rem)); padding: 1.1rem 1.4rem; border: 1px solid #8da596; border-radius: 12px; color: #f5fff6; background: #15241ddb; box-shadow: 0 20px 60px #0007; backdrop-filter: blur(8px); font-size: 1rem; font-weight: 700; text-align: center; pointer-events: none; }
  .control-dialog { width: min(500px, calc(100vw - 2rem)); padding: 0; border: 1px solid #aeb9ad; border-radius: 14px; color: #172019; background: #f6f8f4; box-shadow: 0 24px 70px #0006; } .control-dialog::backdrop { background: #0a100b99; backdrop-filter: blur(2px); }
  .control-dialog > header { padding: 1rem 1.1rem; display: flex; align-items: start; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #d5ddd3; } .control-dialog h2 { margin: .1rem 0 0; font-size: 1.05rem; }
  .control-dialog header small, .hint, .progress span, .control-dialog label span { color: #687269; } .control-dialog > :not(header) { margin-left: 1.1rem; margin-right: 1.1rem; } .control-dialog > :last-child { margin-bottom: 1.1rem; }
  .control-dialog .close { min-width: 32px; min-height: 32px; padding: 0; border-color: #b8c1b6; color: #334139; background: #fff; font-size: 1.2rem; }
  .control-dialog > label { margin-top: 1rem; display: grid; gap: .35rem; color: #4c584e; font-size: .82rem; font-weight: 650; } .control-dialog > label input { width: 100%; min-height: 38px; padding: .55rem .65rem; border: 1px solid #bdc7bb; border-radius: 7px; background: #fff; font: inherit; }
  fieldset { margin-top: 1rem !important; padding: .7rem .8rem; display: flex; gap: 1rem; border: 1px solid #cbd5c9; border-radius: 8px; } fieldset legend { padding: 0 .25rem; color: #4c584e; font-size: .78rem; font-weight: 650; } label.choice { display: flex; align-items: center; gap: .35rem; font-size: .8rem; }
  .progress { margin-top: 1rem; padding: .8rem; display: grid; gap: .25rem; border: 1px solid #65a9ea; border-radius: 8px; background: #fff; box-shadow: inset 3px 0 #3988d1; font-size: .8rem; }
  .actions { margin-top: .85rem; display: flex; justify-content: flex-end; gap: .5rem; } .control-dialog .actions button { min-height: 38px; padding: .5rem .8rem; border-color: #aeb9ad; color: #213026; background: #fff; } .control-dialog .actions button.primary { border-color: #263c2b; color: #f5fff2; background: #263c2b; }
  .quick { margin-top: 1rem; display: flex; gap: .5rem; } .control-dialog .quick button { flex: 1; min-height: 44px; border-color: #263c2b; color: #213026; background: #fff; font-weight: 700; }
  .hint { font-size: .72rem; line-height: 1.4; } @media (max-width: 760px) { .scene-title { display: none; } .clock { min-width: 96px; } }
  /* In a crowded scene bar only the title gives way; the buttons and the clock keep their size. */
  .scene-controls > :not(.scene-title) { flex-shrink: 0; }
  /* The same core controls remain available at narrow widths. Their own row
     wraps with the Host bar rather than hiding stepping in another menu. */
  @media (max-width: 760px) {
    .scene-controls { overflow: visible; margin-left: 0; flex: 1; flex-wrap: wrap; gap: 4px; }
    .playback { min-width: 44px; min-height: 44px; }
    .clock { min-width: 82px; padding: 0; }
    .scene-more :global(.scene-more-trigger) { min-width: 44px; min-height: 44px; padding: 8px; color: inherit; background: transparent; border: 1px solid #536157; border-radius: 6px; }
    .scene-controls > * { flex: none; }
  }
  @media (max-width: 520px) { .more-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }
</style>
