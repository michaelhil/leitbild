<script lang="ts">
  import type { Held } from '@leitbild/view'
  import type { PanelGiven } from '../../panel.ts'
  import { timeInWords } from '../../visuals.ts'
  import { namesFrom, partOfIn, togetherWith } from '../shown.ts'

  /** Every alarm that the page sees, in one list whatever number of units there are: those that stand or ask for attention, the most pressing
   *  first, each with why and what to do, and with the unit where there is more than one. */
  const { visual, all, definitions, date, may, request, choose }: PanelGiven = $props()
  const PRIORITIES = ['notice', 'caution', 'warning', 'alarm', 'emergency']
  const asks = (alarm: Held): boolean => alarm.variables?.acknowledged === false
  const rank = (alarm: Held): number => PRIORITIES.indexOf(String(alarm.parameters?.priority))
  const lists = $derived(togetherWith(visual, all, definitions)), units = $derived(new Map(lists.map(list => [list.name, partOfIn(list, all, definitions)]))), several = $derived(new Set(units.values()).size > 1)
  const open = $derived(lists.flatMap(list => list.contains.flatMap(name => all.get(name) ?? []).map(alarm => ({ alarm, unit: units.get(list.name) ?? '' })))
    .filter(({ alarm }) => alarm.variables?.standing === true || asks(alarm))
    .sort(({ alarm: a }, { alarm: b }) => Number(asks(b)) - Number(asks(a)) || rank(b) - rank(a) || Number(b.variables?.since) - Number(a.variables?.since)))
  const unseen = $derived(open.filter(({ alarm }) => asks(alarm)).length), acknowledgeable = $derived(lists.filter(list => Number(list.variables?.['not acknowledged']) > 0 && may(list.name, 'acknowledge all')))
</script>

<h2>Alarms</h2>
{#if open.length === 0}<p class="quiet">None stands.</p>
{:else}
  <p class="quiet">{open.length} open, {unseen} not acknowledged</p>
  {#if unseen > 1 && acknowledgeable.length > 0}<div><button type="button" onclick={() => { for (const list of acknowledgeable) void request(list.name, 'acknowledge all') }}>Acknowledge all</button></div>{/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <ul tabindex="0" aria-label="Open alarms">
    {#each open as { alarm, unit } (alarm.name)}
      {@const about = namesFrom(alarm, alarm.parameters?.about)[0]}
      <li class:asks={asks(alarm)}>
        <span>{timeInWords(Number(alarm.variables?.since), date)}</span> {#if several}<span>{unit}</span>{/if} <strong>{alarm.parameters?.label}</strong> <span class="quiet">{alarm.parameters?.priority}{alarm.variables?.standing === true ? '' : ', gone'}</span>
        <p>{alarm.variables?.why}{alarm.parameters?.then ? ` ${String(alarm.parameters.then)}` : ''}</p>
        {#if alarm.variables?.['not reset because']}<p class="quiet">Not reset yet: {alarm.variables['not reset because']}</p>{/if}
        <div>
          {#if asks(alarm) && may(alarm.name, 'acknowledge')}<button type="button" onclick={() => request(alarm.name, 'acknowledge')}>Acknowledge</button>{/if}
          {#if alarm.variables?.['can be reset'] === true && may(alarm.name, 'reset')}<button type="button" onclick={() => request(alarm.name, 'reset')}>Reset</button>{/if}
          {#if about !== undefined && all.has(about)}<button type="button" onclick={() => choose(about)}>Show</button>{/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  h2 { font-size: 16px; } p { margin: 0; overflow-wrap: anywhere; } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; max-height: 40vh; overflow: auto; } span { font-variant-numeric: tabular-nums; }
  li { padding-left: 8px; border-left: 2px solid transparent; } .asks { border-left-color: currentColor; }
</style>
