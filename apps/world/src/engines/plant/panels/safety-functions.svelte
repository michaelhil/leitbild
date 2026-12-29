<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { togetherWith } from '../../../views/scenario/shown.ts'
  import { openOn } from '../../procedure/open.ts'
  import SafetyStatus from '../../SafetyStatus.svelte'
  import { type Asked, inOneLine, judgedIn } from './safety-functions.ts'

  /**
   * The safety functions of every unit this page has, as one panel: `held` is the logic of the first. What is not good stands in full, what asks
   * for most first, and opens the procedure the plant sends to; what is good is one line.
   */
  const { visual, all, definitions, broken, may, request, choose }: PanelGiven = $props()
  const units = $derived(judgedIn(togetherWith(visual, all, definitions), all, definitions))
  const open = async ({ shelf, offer }: Asked): Promise<void> => { if (shelf !== undefined && offer !== undefined) await openOn(shelf, offer.of, all, request) }
</script>

{#if units.length > 0}<div class="functions">
  <h2>Safety functions</h2>
  {#if broken !== undefined}<p class="wrong" role="alert">These may be old: nothing is told now.</p>{/if}
  {#each units as unit (unit.name)}
    <section aria-label="Safety functions of {unit.label}">
      {#if units.length > 1}<h3>{unit.label}</h3>{/if}
      {#if unit.open.length > 0}<ul>
        {#each unit.open as one (one.name)}
          <li>
            <button type="button" class="label" title="Show its card" onclick={() => choose(one.name)}>{one.label}</button> <SafetyStatus status={one.status} />
            <p>{one.meaning}</p>
            {#if one.notMet.length > 0}<p>Not met: {one.notMet.join(', ')}</p>{/if}
            {#if one.asks !== undefined}{@const { offer, shelf, called, isOpen } = one.asks}
              {#if offer === undefined || shelf === undefined}<p>It asks for {called}, which is not offered from here.</p>
              {:else if isOpen}<p>It asks for {offer.label}, which is open.</p>
              {:else if may(shelf, 'take in')}<div class="wide"><button type="button" onclick={() => one.asks !== undefined && open(one.asks)}>Open {offer.label}</button></div>
              {:else}<p>It asks for {offer.label}.</p>{/if}
            {/if}
            {#if one.why !== undefined}<details class="wide"><summary>Why</summary><p>{one.why}</p></details>{/if}
          </li>
        {/each}
      </ul>{/if}
      {#each [inOneLine('green', unit.green), inOneLine('not-monitored', unit.notJudged)].filter(line => line !== undefined) as line (line)}<p class="quiet">{line}</p>{/each}
    </section>
  {/each}
</div>{/if}

<style>
  .functions, section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; min-width: 0; font-size: 13px; line-height: 1.45; }
  h2 { font-size: 16px; } h3 { margin: 4px 0 0; font-size: 13px; } p { margin: 0; overflow-wrap: anywhere; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 8px; padding: 6px 0; border-top: 1px solid var(--edge); } li > p, .wide { grid-column: 1 / -1; }
  .wide button { white-space: normal; text-align: left; }
  .label { min-height: 24px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 700; text-align: left; white-space: normal; cursor: pointer; }
</style>
