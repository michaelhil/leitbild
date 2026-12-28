<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import { stagesOf } from './stages.ts'

  /** Load shedding: at which frequency each stage takes how much of the demand off, whether it has acted, and what can be done then. */
  const { given }: { readonly given: PanelGiven } = $props()
  const stages = $derived(stagesOf(given, given.held.name)), several = $derived(new Set(stages.map(({ island }) => island)).size > 1)
  let busy = $state(false)
  const does = async (action: string, sent: Parameters<PanelGiven['request']>[2]): Promise<void> => { busy = true; try { await given.request(`${given.held.name}/islands`, action, sent) } finally { busy = false } }
</script>

<section aria-label="Load shedding">
  <p class="quiet">Where the frequency falls below what a stage says, it takes its part of the demand off by itself. One that has acted is served again when you ask for it, and then made ready to act once more.</p>
  {#if stages.length === 0}<p class="quiet">No part of the grid has a stage.</p>
  {:else}<div class="wide"><table>
    <thead><tr>{#if several}<th scope="col">Island</th>{/if}<th scope="col">Stage</th><th scope="col">Acts below</th><th scope="col">Takes off</th><th scope="col">Off now</th><th scope="col">It is</th><th></th></tr></thead>
    <tbody>{#each stages as { key, island, stage, below, sheds, off, says, isOperated, next } (key)}<tr>{#if several}<td>{island}</td>{/if}<td>{stage}</td><td>{below}</td><td>{sheds}</td><td>{off}</td><td class:wrong={isOperated}>{says}</td><td>{#if next !== undefined}<button type="button" disabled={busy} aria-label="{next.says}: {stage}, {island}" onclick={() => does(next.action, next.sent)}>{next.says}</button>{/if}</td></tr>{/each}</tbody>
  </table></div>{/if}
</section>

<style>
  section { display: grid; gap: 8px; min-width: 0; } .wide { overflow: auto; } table { border-collapse: collapse; font-variant-numeric: tabular-nums; } th { color: var(--quiet); font-weight: 400; text-align: left; } th, td { padding: 3px 16px 3px 0; } button { min-height: 30px; padding: 3px 10px; }
</style>
