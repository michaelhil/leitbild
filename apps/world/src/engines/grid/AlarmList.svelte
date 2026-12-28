<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import Alarms from '../../views/scenario/panels/alarms.svelte'
  import { definitionOf } from '../../views/scenario/shown.ts'
  import { alarmsAlone } from './seen.ts'

  /** The alarms of this grid, in the list that every engine's alarms have. */
  const { given }: { readonly given: PanelGiven } = $props()
  const list = $derived(given.all.get(`${given.held.name}/alarms`)), definition = $derived(definitionOf(list, given.definitions))
</script>

{#if list !== undefined && definition !== undefined}<div><Alarms {...given} all={alarmsAlone(given, list.name)} held={list} {definition} visual={{ code: 'alarms' }} follows={{}} /></div>{/if}

<style>div { display: grid; gap: 8px; min-width: 0; }</style>
