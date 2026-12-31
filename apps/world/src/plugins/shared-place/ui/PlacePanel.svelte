<script lang="ts">
  import { untrack } from 'svelte'
  import { X } from 'lucide-svelte'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { SurfacePanelProps } from '../../../core/plugins/surface-panel.ts'
  import { invokeWorld } from '../../../ui/workspace-capability-client.ts'
  import { placeViewSchema, type PlaceView } from '../../../engines/quarry/laws/model.ts'
  import { clockText, metresBetween, taskText, tonnesText } from '../../../engines/quarry/laws/task.ts'
  import { machineDataOf, readingText, taskDataOf } from '../ui-plugin.ts'

  /** The supervisor's side of a shared place: the task and its result, who drives which machine, what it carries, and the place from the air. */
  const props: SurfacePanelProps = $props()

  const ASKED_EVERY_MS = 3_000
  const GAP_PX = 16
  /** How wide the panel is: the map keeps the machines beside it. */
  let width = $state(0)
  let view = $state<PlaceView | null>(null)
  let fault = $state<string | null>(null)
  const trouble = $derived(fault ?? view?.trouble ?? null)
  const machines = $derived(props.objects.flatMap(object => {
    const data = machineDataOf(object)
    return data === null ? [] : [{ object, data }]
  }))
  /** The task, with how far the machine that brings the stone is from where it goes. */
  const task = $derived.by(() => {
    for (const object of props.objects) {
      const data = taskDataOf(object)
      if (data === null) continue
      const carrier = machines.find(one => one.data.machine === data.carrier)?.object, to = object.spatial.position!.point.coordinates, from = carrier?.spatial.position?.point.coordinates
      const metres = from === undefined ? null : metresBetween([from[0]!, from[1]!], [to[0]!, to[1]!])
      return { object, data, carrier: carrier?.label ?? data.carrier, metres }
    }
    return null
  })
  const timeRuns = $derived(task !== null && task.data.state?.ended === undefined)
  const labelOf = (machine: string): string => machines.find(one => one.data.machine === machine)?.object.label ?? machine
  /** The page's address does not change while the panel is open, so the frame is never loaded again. */
  const page = $derived(view?.page ?? null)
  const opened = (words: Readonly<Record<string, string>>): string => {
    const address = new URL(page!)
    for (const [key, value] of Object.entries(words)) address.searchParams.set(key, value)
    return address.href
  }

  $effect(() => {
    const cover = { top: 0, right: width === 0 ? 0 : width + GAP_PX, bottom: 0, left: 0 }
    untrack(() => props.onMapCover(cover))
  })

  runOnMount(() => {
    let closed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const ask = async (): Promise<void> => {
      try {
        const answer = placeViewSchema.parse(await invokeWorld('world.shared-place.view', {}, { sceneId: props.sceneId }))
        if (closed) return
        view = answer
        fault = null
      } catch (error) {
        if (!closed) fault = error instanceof Error ? error.message : String(error)
      }
      if (!closed) timer = setTimeout(ask, ASKED_EVERY_MS)
    }
    void ask()
    return () => {
      closed = true
      clearTimeout(timer)
    }
  })
</script>

<section class="place" bind:offsetWidth={width} aria-label="Shared place">
  <header>
    <h2>Shared place</h2>
    <button type="button" class="close" title="Close" aria-label="Close" onclick={props.onClose}><X size={17} aria-hidden="true" /></button>
  </header>
  {#if trouble !== null}<p class="trouble" role="alert">The place is not heard: {trouble}</p>{/if}
  {#if task !== null}
    {@const state = task.data.state}
    {@const ended = state?.ended}
    <section class="task" class:ended={ended !== undefined} aria-label="Task">
      <button type="button" class="machine" onclick={() => props.onSelectObject(task.object.id)}>
        <strong>{tonnesText(task.data.tonnes)} of stone to the {task.object.label.toLowerCase()} in {task.data.minutes} minutes</strong>
      </button>
      <p role="status">{taskText(task.data)}.</p>
      {#if ended === undefined && task.metres !== null}
        <p class="by">{task.metres <= task.data.withinM ? `${task.carrier}: it is there, and may tip` : `${task.carrier}: ${Math.round(task.metres)} m from it`}</p>
      {/if}
      {#if state !== undefined && ended !== undefined}
        <table>
          <thead><tr><th scope="col">Machine</th><th scope="col">Driven by</th><th scope="col">Moved</th><th scope="col">Stood still</th><th scope="col">No driver</th></tr></thead>
          <tbody>
            {#each Object.entries(state.work) as [machine, work] (machine)}
              <tr><th scope="row">{labelOf(machine)}</th><td>{work.by.join(', ') || 'Nobody'}</td><td>{clockText(work.movedS)}</td><td>{clockText(work.stoodS)}</td><td>{clockText(work.emptyS)}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#if state !== undefined && (ended !== undefined || state.elsewhereT > 0)}
        <p class="by">{tonnesText(state.loadedT)} loaded, {tonnesText(state.elsewhereT)} tipped or lost elsewhere</p>
      {/if}
    </section>
  {/if}
  <ul>
    {#each machines as { object, data } (object.id)}
      <li>
        <button type="button" class="machine" onclick={() => props.onSelectObject(object.id)}>
          <strong>{object.label}</strong>
          <span class="by">{data.state === undefined ? 'Not heard yet' : data.state.by === undefined ? 'Nobody drives' : `${data.state.by} drives`}</span>
        </button>
        <dl>
          {#each data.state?.readings ?? [] as reading (reading.id)}<div><dt>{reading.label}</dt><dd>{readingText(reading)}</dd></div>{/each}
        </dl>
        {#if page !== null && data.state?.by === undefined}<a href={opened({ as: data.machine })} target="_blank" rel="noreferrer">Drive it</a>{/if}
      </li>
    {/each}
  </ul>
  <div class="view">
    {#if page !== null}<p class="loading" aria-hidden="true">Loading the landscape …</p><iframe src={opened({ as: 'above', name: 'Supervisor' })} title="The place from the air"></iframe>
    {:else if trouble === null}<p role="status">Opening the view from the air …</p>{/if}
  </div>
  {#if view?.paused === true}<p class="aside paused" role="status"><strong>This scene is paused, but the place goes on:</strong> the machines move{timeRuns ? " and the task's time runs" : ''}.</p>
  {:else}<p class="aside">Pausing this scene does not stop the place: the machines move on{timeRuns ? " and the task's time runs" : ''}.</p>{/if}
</section>

<style>
  .place { position: absolute; top: 16px; right: 16px; bottom: 16px; z-index: 15; box-sizing: border-box; width: min(560px, calc(100% - 32px)); display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 10px; background: var(--panel); color: var(--text); box-shadow: 0 10px 30px rgba(16, 24, 40, .22); pointer-events: auto; }
  header { flex: none; display: flex; align-items: center; padding: 0 0 0 12px; }
  h2 { flex: 1; margin: 0; font-size: 13px; font-weight: 650; }
  .close { display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: inherit; cursor: pointer; }
  .task { flex: none; margin: 0 12px 10px; padding: 8px 10px; border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: 8px; font-size: 13px; }
  .task p { margin: 0; padding: 1px 0; font-variant-numeric: tabular-nums; }
  .task.ended p[role='status'] { font-weight: 650; }
  table { width: 100%; margin: 6px 0 4px; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 6px 3px 0; border-top: 1px solid var(--border); text-align: left; font-weight: 400; }
  thead th { border-top: 0; color: var(--muted); }
  ul { flex: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin: 0; padding: 0 12px 10px; list-style: none; }
  li { padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px; }
  .machine { display: flex; width: 100%; justify-content: space-between; gap: 8px; padding: 0 0 6px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .by, dt, .aside { color: var(--muted); }
  dl { margin: 0; }
  dl div { display: flex; justify-content: space-between; gap: 8px; padding: 1px 0; }
  dt, dd { margin: 0; }
  dd { font-variant-numeric: tabular-nums; }
  a { display: inline-block; padding: 8px 0 2px; color: var(--accent); font-weight: 650; }
  .view { flex: 1 1 auto; min-height: 0; position: relative; }
  iframe { position: relative; display: block; width: 100%; height: 100%; border: 0; }
  /* Behind the frame, which shows nothing until its page is there; the page then says itself what it is doing. */
  .loading { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; color: var(--muted); font-size: 13px; }
  .trouble { flex: none; margin: 0; padding: 0 12px 8px; color: var(--critical); font-size: 12px; }
  .aside { flex: none; margin: 0; padding: 6px 12px 8px; font-size: 12px; }
  .paused { color: var(--text); }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
</style>
