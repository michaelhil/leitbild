<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { NO_READING, standsWords, unitOf } from './lead-read.ts'
  import { safetyIn } from './lead-safety.ts'

  /**
   * What a shift supervisor looks at first: the mode of the unit, its five safety functions, each with how it stands and the plant's
   * own sentence for it, and what the plant asks for first. `held` is the plant's reactor protection; all that is shown the unit
   * tells in its variables. While the unit's engine stands the panel says so and shows none of it.
   */
  const { held, all, time, date, broken }: PanelGiven = $props()
  const unit = $derived(unitOf(held, all)), stands = $derived(standsWords(unit, date, time)), now = $derived(safetyIn(unit?.variables))
</script>

<div class="safety">
  {#if stands !== undefined}<p class="wrong" role="alert">{stands}</p>{/if}
  <h2>Mode and safety functions</h2>
  {#if stands !== undefined}
    <p class="quiet">They are not shown while the unit stands: they would be old.</p>
  {:else if now === undefined}
    <p role="status">The unit tells nothing of itself now.</p>
  {:else}
    {#if broken !== undefined}<p class="wrong" role="alert">These values may be old: nothing is told now.</p>{/if}
    <p class="mode">{now.mode ?? NO_READING}</p>
    <ul>
      {#each now.functions as { label, status, word, sign, meaning } (label)}
        <li><strong>{label}</strong> <span class="status {status}"><span aria-hidden="true">{sign}</span> {word}</span> <span class="meaning">{meaning}</span></li>
      {:else}<li>The safety functions: {NO_READING}.</li>{/each}
    </ul>
    <h3>First</h3>
    <p>{now.first}</p>
  {/if}
</div>

<style>
  .safety { display: grid; gap: 8px; min-width: 0; font-size: 13px; line-height: 1.45; }
  h2 { font-size: 16px; } h3 { margin: 0; font-size: 13px; } p { margin: 0; overflow-wrap: anywhere; }
  .mode { font-size: 22px; font-weight: 700; line-height: 1.25; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2px 8px; padding: 6px 0; border-top: 1px solid var(--edge); }
  .meaning { grid-column: 1 / -1; color: var(--quiet); overflow-wrap: anywhere; }
  /* Good is quiet, and what asks for attention is loud. */
  .status { padding: 1px 8px; border: 1px solid var(--edge); border-radius: 5px; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .green > span { color: #15803d; }
  .yellow { border-color: #a16207; background: #facc15; color: #1c1917; }
  .orange { border-color: #c2410c; background: #c2410c; color: #fff; }
  .red { border-color: #b91c1c; background: #b91c1c; color: #fff; }
  .unknown { border-color: #64748b; background: #e2e8f0; color: #334155; }
  .not-monitored { border-style: dashed; color: var(--quiet); }
</style>
