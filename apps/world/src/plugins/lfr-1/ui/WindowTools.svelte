<script lang="ts">
  import { ClipboardList, History, Info, ListChecks, Thermometer, X, Zap } from 'lucide-svelte'
  import type { PluginWindowToolsProps } from '../../../core/plugins/protocol.ts'
  import type { ProcedureId } from '../../../core/model/index.ts'
  import { querySceneCapability } from '../../../ui/scene-client.ts'
  import { lfrOperationsLogId, lfrProjectionOf, toLookAt, unitNowHeading, type LfrEvent } from '../../../engines/lead-plant/laws/model.ts'
  import { procedureToOpen } from '../../../engines/lead-plant/laws/procedures.ts'
  import BetweenDialog from './BetweenDialog.svelte'
  import InstructorDialog from './InstructorDialog.svelte'
  import PlantDialog from './PlantDialog.svelte'
  import { letHappen, type Answer } from './send.ts'
  import UnitNow from './UnitNow.svelte'
  import { OperationsLogDialog, type LogRow } from './window-kit.ts'

  // The unit's tools in the head of its display window: how it stands now, the procedure that fits, the operations log,
  // the page about the plant and, for the scene's controller, the instructor's faults; folded, items of the window's
  // More menu. From a trip on, how the unit stands lies over the picture by itself, where the operator looks.
  let { sceneId, object, controller, runningProcedures, openProcedure, room, menu, covered }: PluginWindowToolsProps = $props()

  const projection = $derived(lfrProjectionOf(object))
  /** From a trip on until a start has ended. */
  const shutDown = $derived(projection?.shutDown === true || projection?.startingUp === true), hoursKept = $derived(shutDown || projection?.hoursKept === true)
  const fits = $derived(projection?.procedure)
  /** What the button opens: whoever has not ended the procedure that leads to the one that fits goes on there. */
  const procedure = $derived.by(() => {
    if (fits === undefined) return undefined
    const id = procedureToOpen(fits.id, runningProcedures)
    return { id, title: id === fits.id ? fits.title : `Go on with ${id}` }
  })
  const left = $derived(projection === null ? 0 : toLookAt(projection))
  const about = $derived(procedure === undefined ? 'No procedure fits now. They are for moisture in the gas over the lead, for the time after a reactor trip and for a start' : procedure.id !== fits?.id ? `${procedure.title}: it has not ended` : `${runningProcedures.includes(procedure.id as ProcedureId) ? 'Go on with' : 'Open'} the procedure "${procedure.title}"`)
  const plant = $derived({ objectId: String(object.id), plantId: String(object.id), label: object.label })

  /**
   * What lies over the picture: from a trip on the first thing to look at, small, so that it covers no alarm line; the whole
   * list only when a person asks for it. The next trip, and the next start, forget what a person chose.
   */
  let chosen = $state<'first' | 'all' | 'none' | null>(null)
  const listed = $derived(chosen ?? (shutDown ? 'first' : 'none'))
  const first = $derived(projection?.first ?? { text: 'All of the list is OK.' })
  /** The alarm lines grow down to where the box stands: then it moves to their left, as the whole list always does. */
  const besideAlarms = $derived(listed === 'all' || object.alerts.length > 8)
  $effect(() => {
    void shutDown
    chosen = null
  })
  let opened = $state<'between' | 'log' | 'plant' | 'instructor' | null>(null)
  let running = $state<string | null>(null)
  let answer = $state.raw<Answer | null>(null)

  const openFitting = (): void => { if (procedure !== undefined) openProcedure(procedure.id as ProcedureId) }
  const readLog = async (): Promise<ReadonlyArray<LogRow>> => {
    const { operations } = await querySceneCapability<{ readonly operations: ReadonlyArray<{ readonly id: string; readonly at: string; readonly by: 'person' | 'ai'; readonly equipment: string; readonly action: string }> }>(sceneId, lfrOperationsLogId, { plantId: object.id })
    return operations.map(({ id, at, by, equipment, action }) => ({ key: id, time: at.slice(11, 19), who: by === 'person' ? 'Person' : 'AI agent', equipment, action, chain: 'direct command', result: 'accepted' }))
  }
  const happen = async (event: LfrEvent): Promise<void> => {
    if (running !== null) return
    opened = null
    running = event.id
    answer = await letHappen(sceneId, object.id, event)
    running = null
    if (answer.refused) return
    const taken = answer
    setTimeout(() => { if (answer === taken) answer = null }, 4_000)
  }

  $effect(() => {
    menu(room === 'folded' ? items : null)
    return () => menu(null)
  })
</script>

{#snippet items(done: () => void)}
  <button type="button" class="display-window-menu-item" title={about} disabled={procedure === undefined} onclick={() => { done(); openFitting() }}><ClipboardList size={16} aria-hidden="true" /><span>{procedure?.title ?? 'Procedure'}</span></button>
  {#if hoursKept}<button type="button" class="display-window-menu-item" onclick={() => { done(); opened = 'between' }}><Thermometer size={16} aria-hidden="true" /><span>Hot or frozen</span></button>{/if}
  <button type="button" class="display-window-menu-item" onclick={() => { done(); opened = 'log' }}><History size={16} aria-hidden="true" /><span>Operations log</span></button>
  <button type="button" class="display-window-menu-item" onclick={() => { done(); opened = 'plant' }}><Info size={16} aria-hidden="true" /><span>About the plant</span></button>
  {#if controller}<button type="button" class="display-window-menu-item" onclick={() => { done(); opened = 'instructor' }}><Zap size={16} aria-hidden="true" /><span>Instructor: faults</span></button>{/if}
{/snippet}

{#if shutDown || left > 0}
  <div class="display-window-plant">
    <button type="button" class="display-window-button" class:called={left > 0} aria-expanded={listed !== 'none' && !covered} disabled={covered} aria-label="The unit now: {left} to look at" title="The unit now: how it stands" onclick={() => { chosen = listed === 'none' ? 'all' : 'none' }}>
      <ListChecks size={17} aria-hidden="true" /><span>{room === 'wide' ? `The unit now: ${left}` : left}</span>
    </button>
  </div>
{/if}
{#if room !== 'folded'}
  <div class="display-window-plant" role="group" aria-label="Unit">
    <button type="button" class="display-window-button" aria-label="Procedure" title={about} disabled={procedure === undefined} onclick={openFitting}><ClipboardList size={17} aria-hidden="true" />{#if room === 'wide'}<span>Procedure</span>{/if}</button>
    {#if hoursKept}<button type="button" class="display-window-button" aria-label="Hot or frozen" title="Hot or frozen: which limit the lead reaches first, and why" onclick={() => { opened = 'between' }}><Thermometer size={17} aria-hidden="true" />{#if room === 'wide'}<span>Hot or frozen</span>{/if}</button>{/if}
    <button type="button" class="display-window-button" aria-label="Operations log" title="Operations log: what people and AI agents did" onclick={() => { opened = 'log' }}><History size={17} aria-hidden="true" />{#if room === 'wide'}<span>Log</span>{/if}</button>
    <button type="button" class="display-window-button" aria-label="About the plant" title="What this plant is, what it does not need, and what is not modelled" onclick={() => { opened = 'plant' }}><Info size={17} aria-hidden="true" />{#if room === 'wide'}<span>Plant</span>{/if}</button>
  </div>
  {#if controller}
    <div class="display-window-instructor">
      <button type="button" class="display-window-button display-window-instructor-button" aria-label="Instructor: faults" title="Let something happen to the unit, for training" onclick={() => { opened = 'instructor' }}><Zap size={17} aria-hidden="true" />{#if room === 'wide'}<span>Instructor</span>{/if}</button>
    </div>
  {/if}
{/if}

{#if listed !== 'none' && projection !== null && (shutDown || left > 0)}
  <section class="unit-now" class:all={listed === 'all'} class:beside={besideAlarms} class:covered aria-label="The unit now">
    <header>
      <strong>{unitNowHeading(projection)}</strong>
      <button type="button" aria-label="Close the unit now" title="Close. The button above opens it again" onclick={() => { chosen = 'none' }}><X size={16} aria-hidden="true" /></button>
    </header>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="text" role="region" aria-label="How it stands" tabindex="0">{#if listed === 'all'}<UnitNow {projection} />{:else}{#if first.title !== undefined}<strong class="urgent">{first.title}.</strong>{' '}{/if}{first.text}{/if}</div>
    <div class="ways">
      <button type="button" onclick={() => { chosen = listed === 'all' ? 'first' : 'all' }}>{listed === 'all' ? 'Only the first' : 'The whole list'}</button>
      {#if procedure !== undefined}<button type="button" class="open-procedure" title={about} onclick={openFitting}>{procedure.title}</button>{/if}
    </div>
  </section>
{/if}
{#if answer !== null}
  <div class="process-display-notice said" class:success={!answer.refused} role="status">
    <span>{answer.text}</span>
    <button type="button" aria-label="Dismiss" onclick={() => { answer = null }}><X size={16} aria-hidden="true" /></button>
  </div>
{/if}
{#if opened === 'log'}
  <OperationsLogDialog {sceneId} {plant} read={readLog} close={() => { opened = null }} />
{:else if opened === 'between'}
  <BetweenDialog {sceneId} plantId={plant.plantId} label={object.label} close={() => { opened = null }} />
{:else if opened === 'plant'}
  <PlantDialog label={object.label} close={() => { opened = null }} />
{:else if opened === 'instructor'}
  <InstructorDialog {sceneId} plantId={plant.plantId} label={object.label} {running} happen={event => { void happen(event) }} close={() => { opened = null }} />
{/if}

<style>
  /* Below the head, over the picture, as the window's own notices stand. */
  .said { top: 50px; right: auto; max-width: calc(100% - 16px); }
  .display-window-plant .called { padding: 0 8px 0 6px; border-color: color-mix(in srgb, var(--accent) 55%, transparent); color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); font-weight: 650; }
  /* At the lower right of the picture, under its alarm lines. Its text scrolls; its heading and its two ways on stay. */
  .unit-now {
    position: absolute; right: 12px; bottom: 28px; z-index: 2; box-sizing: border-box; width: min(308px, calc(100% - 24px)); max-height: 216px;
    display: grid; grid-template-rows: auto minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr); border: 1px solid var(--border); border-radius: 8px; background: var(--panel); color: var(--text);
    font-size: 13px; line-height: 1.35; box-shadow: 0 8px 24px rgba(16, 24, 40, 0.2); user-select: text;
  }
  .unit-now.all { max-height: calc(100% - 96px); }
  .unit-now.beside { right: 23%; }
  /* A 3D window of the display stands where it lies: it gives way, and comes back as it was. */
  .unit-now.covered { visibility: hidden; }
  .unit-now header { display: flex; align-items: center; justify-content: space-between; padding: 4px 4px 4px 12px; border-bottom: 1px solid var(--border); }
  .unit-now .text { overflow: auto; padding: 8px 12px; }
  .unit-now .text:focus-visible, .unit-now button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .unit-now button { display: flex; align-items: center; justify-content: center; gap: 8px; min-width: 44px; min-height: 36px; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
  .urgent { color: var(--critical); }
  .ways { display: flex; border-top: 1px solid var(--border); }
  .unit-now .ways button { flex: 2; min-width: 0; padding: 4px 8px; color: var(--accent); font-weight: 650; white-space: normal; text-align: center; }
  .unit-now .ways .open-procedure { flex: 3; }
</style>
