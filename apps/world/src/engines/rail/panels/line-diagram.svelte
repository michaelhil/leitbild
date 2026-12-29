<script lang="ts">
  import TrackDiagram from '../../../plugins/railway/ui/TrackDiagram.svelte'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { namesFrom } from '../../../views/scenario/shown.ts'
  import { lineSeen, sectionIn, signalIn, useInWords } from '../line-seen.ts'
  import Trains from '../Trains.svelte'

  /** The diagram of a line for everybody who sees it: what stands on it and which trains are where. Nothing is requested from it: that is the
   *  dispatcher's. */
  const { held, all, time: now, date, follows }: PanelGiven = $props()
  const line = $derived(namesFrom(held, follows.shown)[0]), seen = $derived(line === undefined ? undefined : lineSeen(line, all))
  let looked = $state<string | null>(null), isAsked = $state(false)
</script>

<div class="line">
  {#if seen === undefined}<p class="quiet">The line is not told yet.</p>
  {:else}
    {#each seen.alarms as alarm (alarm.text)}<p class="alarm" class:critical={alarm.severity === 'critical'} role="alert">{alarm.text}</p>{/each}
    <div class="diagram"><TrackDiagram line={seen.layout} view={seen.view} mine={false} begin={null} section={looked} onSignal={() => { looked = null; isAsked = true }} onSection={id => { isAsked = false; looked = looked === id ? null : id }} /></div>
    <p aria-live="polite">
      {#if looked !== null && seen.sections[looked] !== undefined}<strong>{sectionIn(seen, looked)}</strong> {useInWords(seen.sections[looked]!)}
      {:else if isAsked}Routes are set at the desk of the line: take the role of its dispatcher.
      {:else}Square: stop. Triangle: go. Click a piece of the track to read what holds it.{/if}
    </p>
    <Trains {seen} {now} {date} />
    {#if seen.routes.length > 0}<p>Routes set: {seen.routes.map(route => `${signalIn(seen, route.from)} to ${signalIn(seen, route.to)}`).join(', ')}.</p>{/if}
    <p class="quiet small">Signals are placed by our rule, not as in reality. Trains are invented. {seen.layout.attribution}</p>
  {/if}
</div>

<style>
  /* The names the railway's diagram has for the page's colours. */
  .line { --border: var(--edge); --muted: var(--quiet); --panel-strong: var(--ground); --warning: #e0a100; --critical: var(--wrong); display: grid; gap: 8px; min-width: 0; overflow-x: auto; font-size: 13px; }
  .diagram { overflow-x: auto; padding: 4px; border: 1px solid var(--edge); border-radius: 6px; background: var(--ground); }
  .alarm { padding: 6px 10px; border-left: 5px solid var(--warning); background: var(--ground); font-weight: 600; } .alarm.critical { border-left-color: var(--critical); }
  .small { font-size: 11px; }
</style>
