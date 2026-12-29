<script lang="ts">
  import type { Lot } from './order.ts'
  import PanelOf from './PanelOf.svelte'
  import type { Reach } from '../panel.ts'
  import type { Panel } from './shown.ts'

  /** Many panels of one sort in one place, with their number. A panel is drawn only while it is open. */
  const { lot, reach, enlarge }: { readonly lot: Lot; readonly reach: (panel: Panel) => Reach; readonly enlarge: (panel: Panel) => (() => void) | undefined } = $props()
  let open = $state<Record<string, boolean>>({})
</script>

<details>
  <summary><b>{lot.title}</b> <span class="quiet">{lot.each.length}</span></summary>
  <ul>
    {#each lot.each as { panel, label } (panel.held.name)}
      <li><details ontoggle={event => { open[panel.held.name] = event.currentTarget.open }}><summary title={panel.held.name}>{label}</summary>{#if open[panel.held.name]}<PanelOf {panel} reach={reach(panel)} enlarge={enlarge(panel)} />{/if}</details></li>
    {/each}
  </ul>
</details>

<style>ul { display: grid; gap: 6px; padding-left: 12px; list-style: none; } li { min-width: 0; overflow-wrap: anywhere; }</style>
