<script lang="ts">
  import type { Held } from '../../held.ts'
  import type { PanelGiven } from '../../panel.ts'
  import { timeInWords } from '../../visuals.ts'
  import { namesFrom } from '../shown.ts'

  /** The alarms of something: those that stand or ask for attention, the most pressing first, each with why and what to do. */
  const { held, follows, all, date, may, request, choose }: PanelGiven = $props()
  const PRIORITIES = ['notice', 'caution', 'warning', 'alarm', 'emergency']
  const asks = (alarm: Held): boolean => alarm.variables?.acknowledged === false
  const rank = (alarm: Held): number => PRIORITIES.indexOf(String(alarm.parameters?.priority))
  const open = $derived(held.contains.flatMap(name => all.get(name) ?? []).filter(alarm => alarm.variables?.standing === true || asks(alarm))
    .sort((a, b) => Number(asks(b)) - Number(asks(a)) || rank(b) - rank(a) || Number(b.variables?.since) - Number(a.variables?.since)))
</script>

<h2>{follows.label}</h2>
{#if open.length === 0}<p class="quiet">None stands.</p>
{:else}
  <ul>
    {#each open as alarm (alarm.name)}
      {@const about = namesFrom(alarm, alarm.parameters?.about)[0]}
      <li class:asks={asks(alarm)}>
        <span>{timeInWords(Number(alarm.variables?.since), date)}</span> <strong>{alarm.parameters?.label}</strong> <span class="quiet">{alarm.parameters?.priority}{alarm.variables?.standing === true ? '' : ', gone'}</span>
        <p>{alarm.variables?.why}{alarm.parameters?.then ? ` ${String(alarm.parameters.then)}` : ''}</p>
        <div>
          {#if asks(alarm) && may(alarm.name, 'acknowledge')}<button type="button" onclick={() => request(alarm.name, 'acknowledge')}>Acknowledge</button>{/if}
          {#if about !== undefined && all.has(about)}<button type="button" onclick={() => choose(about)}>Show</button>{/if}
        </div>
      </li>
    {/each}
  </ul>
  {#if Number(follows['not acknowledged']) > 1 && may(held.name, 'acknowledge all')}<div><button type="button" onclick={() => request(held.name, 'acknowledge all')}>Acknowledge all {follows['not acknowledged']}</button></div>{/if}
{/if}

<style>
  h2 { font-size: 16px; } p { margin: 0; overflow-wrap: anywhere; } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; } span { font-variant-numeric: tabular-nums; }
  li { padding-left: 8px; border-left: 2px solid transparent; } .asks { border-left-color: currentColor; }
</style>
