<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import Call from '../Call.svelte'
  import { callsIn, saidByDispatch, unitsIn } from '../seen.ts'

  /** The panel of one call. */
  const given: PanelGiven = $props()
  const said = $derived(saidByDispatch(given)), call = $derived(callsIn(given, said).find(({ name }) => name === given.held.name)), units = $derived(unitsIn(given))
</script>

{#if call !== undefined}{#key call.name}<Call {call} {units} {said} {given} />{/key}{/if}
