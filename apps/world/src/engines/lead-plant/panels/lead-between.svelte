<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { betweenIn, betweenWords, DASH, hoursIn, kwWords, limitsWords, whole } from './lead-between.ts'
  import { NO_READING, partsIn, standsWords, unitOf } from './lead-read.ts'

  /**
   * Hot or frozen, as the plant calls it in its alarms and procedures: how the lead of a shut-down unit stands between its two limits, which comes first if nobody does anything,
   * what heats and cools it now, and a line for each hour since the shutdown. `held` is the plant with the parts; the hours are the
   * log sheet of the unit it is in. It reads what the page holds, so it is as new as the page. While the unit's engine stands it says
   * so and shows no reading; and where a reading it goes by is not set, it says that and reckons nothing from it.
   */
  const { held, visual, all, definitions, time, date, broken }: PanelGiven = $props()
  const unit = $derived(unitOf(held, all)), stands = $derived(standsWords(unit, date, time))
  const read = $derived(betweenIn(partsIn(held, all), definitions)), hours = $derived(hoursIn(unit?.variables?.sheet, time))
  const words = $derived('now' in read ? betweenWords(read.now, hours, time, date) : undefined)
</script>

{#snippet cell(value: number | undefined, text = whole(value))}<td title={text === DASH ? NO_READING : undefined}>{text}</td>{/snippet}

<div class="between">
  {#if stands !== undefined}<p class="wrong" role="alert">{stands}</p>{/if}
  <h2>Hot or frozen</h2>
  <p class="quiet">{limitsWords}</p>
  {#if stands !== undefined}
    <p class="quiet">The hours to a limit are not shown while the unit stands: they would be old.</p>
  {:else if words === undefined}
    <p role="status">The hours to a limit cannot be said: {'missing' in read ? read.missing.length : 0} of the readings they go by are not set, or are not seen from here.</p>
  {:else}
    {#if broken !== undefined}<p class="wrong" role="alert">These values may be old: nothing is told now.</p>{/if}
    <p class="says">{words.says}</p>
    {#if words.limitAt !== ''}<p>{words.limitAt}</p>{/if}
    {#if words.howGood !== ''}<p>{words.howGood}</p>{/if}
    {#if words.springs !== ''}<p>{words.springs}</p>{/if}
    <p>{words.stands}</p>
    <table>
      <caption>What heats and cools the lead now</caption>
      <tbody>{#each words.rows as [name, kw] (name)}<tr><th scope="row">{name}</th><td>{kwWords(kw)}</td></tr>{/each}</tbody>
    </table>
    {#if words.lookBack !== undefined}<p>{words.lookBack}</p>{/if}
    {#if hours.length > 0}
      <!-- Eight columns: they have room where the panel stands across, under the map. -->
      <details open={visual.wide === true}>
        <summary>Hour by hour, the latest first, for five days at most</summary>
        <div class="hours">
          <table>
            <thead>
              <tr><th scope="col" rowspan="2">Hours ago</th><th scope="colgroup" colspan="2">During the hour</th><th scope="colgroup" colspan="5">When it began</th></tr>
              <tr><th scope="col">Coldest °C</th><th scope="col">Hottest outside the hot pool °C</th><th scope="col">Dampers %</th><th scope="col">Decay kW</th><th scope="col">Heaters kW</th><th scope="col">To water kW</th><th scope="col">To air kW</th></tr>
            </thead>
            <tbody>
              {#each hours as line, index (index)}
                <tr>{@render cell(line.hoursAgo, line.hoursAgo === undefined ? DASH : line.hoursAgo.toFixed(1))}{@render cell(line.coldestC)}{@render cell(line.hottestC)}{@render cell(line.damperPercent)}{@render cell(line.decayKw)}{@render cell(line.heaterKw)}{@render cell(line.waterKw)}{@render cell(line.airKw)}</tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    {/if}
  {/if}
</div>

<style>
  .between { display: grid; gap: 8px; min-width: 0; font-size: 13px; line-height: 1.45; }
  h2 { font-size: 16px; } p { margin: 0; overflow-wrap: anywhere; }
  .says { font-size: 15px; font-weight: 650; }
  .hours { max-height: 50vh; overflow: auto; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  caption { padding: 4px 0; text-align: left; font-weight: 650; }
  th { padding: 4px 6px; text-align: left; font-weight: 400; }
  thead th { border-bottom: 1px solid var(--edge); font-weight: 600; font-size: 12px; vertical-align: bottom; }
  thead th, td { text-align: right; }
  td { padding: 4px 6px; border-bottom: 1px solid var(--edge); white-space: nowrap; }
</style>
