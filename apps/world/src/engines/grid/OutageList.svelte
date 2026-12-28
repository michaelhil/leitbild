<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import { type Outage, doesInWords, loadingInWords, lostInWords } from './outages.ts'

  /** Outages, the worst first: what each loses and does, the line it loads most, and all it overloads when it is opened. */
  const { outages, given, against, opens }: {
    readonly outages: readonly Outage[]; readonly given: PanelGiven
    /** Lets remedies be tried against one of them alone, and one be tried that opens a line. Left out: neither is offered. */
    readonly against?: (outage: Outage) => void; readonly opens?: (line: string) => void
  } = $props()
  const full = (name: string): string => `${given.held.name}/${name}`
</script>

{#snippet toMap(name: string, label: string)}{@const goes = given.toMap?.(full(name))}{#if goes !== undefined}<button type="button" aria-label="Show {label} on the map" onclick={goes}>On the map</button>{/if}{/snippet}

<ol>
  {#each outages as outage (outage.of)}{@const worst = outage.overloaded[0]}
    <li class:bad={outage.overloads > 0 || outage['not served'] > 0}>
      <p><b>{outage.called}</b> <span class="quiet">{lostInWords(outage)}</span></p>
      <p>{doesInWords(outage)}{#if worst !== undefined}. Most: {worst.called}, <b class="wrong">{loadingInWords(worst)}</b>{/if}</p>
      <div class="line">
        <button type="button" onclick={() => given.choose(full(outage.of))}>Its card</button>{@render toMap(outage.of, outage.called)}
        {#if against !== undefined}<button type="button" onclick={() => against(outage)}>Try remedies against it</button>{/if}
      </div>
      {#if outage.overloaded.length > 0}<details><summary>What it overloads</summary><ul>
        {#each outage.overloaded as line (line.line)}<li><p>{line.called}: <b class="wrong">{loadingInWords(line)}</b></p><div class="line"><button type="button" onclick={() => given.choose(full(line.line))}>Its card</button>{@render toMap(line.line, line.called)}{#if opens !== undefined}<button type="button" onclick={() => opens(line.line)}>Try opening it</button>{/if}</div></li>{/each}
      </ul></details>{/if}
    </li>
  {/each}
</ol>

<style>
  ol, ul { display: grid; gap: 10px; list-style: none; } li { display: grid; gap: 4px; min-width: 0; } ol > li { padding-left: 8px; border-left: 4px solid var(--edge); } .bad { border-color: #d92d20; } ul { padding-left: 12px; } p { overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .line { display: flex; flex-wrap: wrap; gap: 4px; } button { min-height: 28px; padding: 2px 8px; font-size: 12px; }
</style>
