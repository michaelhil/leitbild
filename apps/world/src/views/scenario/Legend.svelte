<script lang="ts">
  import type { State } from './states.ts'

  /** What the signs of the marks mean. It is folded at first where the map is small. */
  const { states }: { readonly states: readonly State[] } = $props()
  const ROOMY = 700
  const opens = (at: HTMLDetailsElement): void => { at.open = (at.parentElement?.clientWidth ?? 0) > ROOMY }
</script>

{#if states.length > 0}
  <details use:opens><summary>Signs on the map</summary>
    <ul>{#each states as { sign, colour, says } (`${sign} ${colour} ${says}`)}<li><b class="sign" style:--state={colour} aria-hidden="true">{sign}</b> {says}</li>{/each}</ul>
  </details>
{/if}

<style>
  details { position: absolute; top: 10px; right: 10px; z-index: 2; max-width: 200px; max-height: calc(100% - 130px); overflow: auto; padding: 6px 10px; border-radius: 6px; background: var(--panel); color: var(--text); font-size: 12px; box-shadow: 0 1px 4px rgb(0 0 0 / .3); }
  ul { display: grid; gap: 4px; list-style: none; } li { display: flex; align-items: center; gap: 6px; }
</style>
