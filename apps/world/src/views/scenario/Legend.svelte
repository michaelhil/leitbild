<script lang="ts">
  import type { Layer } from './layers.ts'
  import type { State } from './states.ts'

  /** What the signs of the marks mean, and the layers whose marks can be hidden here. Each is folded at first where the map is small. */
  const { states, layers = [], hidden = new Set<string>(), hides = () => undefined }: { readonly states: readonly State[]; readonly layers?: readonly Layer[]; /** The layers that are hidden on this page, by name. */ readonly hidden?: ReadonlySet<string>; readonly hides?: (layer: string, is: boolean) => void } = $props()
  const ROOMY = 700
  const opens = (at: HTMLDetailsElement): void => { at.open = (at.closest('.legend')?.parentElement?.clientWidth ?? 0) > ROOMY }
</script>

{#if states.length > 0 || layers.length > 0}
  <div class="legend">
    {#if layers.length > 0}
      <details use:opens><summary>Shown on the map</summary>
        <ul>{#each layers as { name, label, marks, colour } (name)}<li><label><input type="checkbox" checked={!hidden.has(name)} onchange={event => hides(name, !event.currentTarget.checked)} />{#if colour !== undefined}<i style:background={colour} aria-hidden="true"></i>{/if}<span>{label}</span><span class="quiet">{marks}</span></label></li>{/each}</ul>
      </details>
    {/if}
    {#if states.length > 0}
      <details use:opens><summary>Signs on the map</summary>
        <ul>{#each states as { sign, colour, says } (`${sign} ${colour} ${says}`)}<li><b class="sign" style:--state={colour} aria-hidden="true">{sign}</b> {says}</li>{/each}</ul>
      </details>
    {/if}
  </div>
{/if}

<style>
  .legend { position: absolute; top: 10px; right: 10px; z-index: 2; display: grid; justify-items: end; gap: 8px; max-width: 220px; max-height: calc(100% - 130px); overflow: auto; }
  details { max-width: 100%; padding: 6px 10px; border-radius: 6px; background: var(--panel); color: var(--text); font-size: 12px; box-shadow: 0 1px 4px rgb(0 0 0 / .3); }
  ul { display: grid; gap: 4px; list-style: none; } li, label { display: flex; align-items: center; gap: 6px; } label { min-height: 28px; cursor: pointer; } label span { overflow-wrap: anywhere; }
  i { flex: none; width: 10px; height: 10px; border-radius: 50%; }
</style>
