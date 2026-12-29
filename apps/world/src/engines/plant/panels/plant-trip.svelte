<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import ActionForm from '../../../views/scenario/ActionForm.svelte'
  import { calledIn, definitionOf } from '../../../views/scenario/shown.ts'
  import { calledNow, visualOf } from '../../../views/visuals.ts'
  import { tripButtonOf } from './plant-trip.ts'

  /**
   * The trip of the reactor on the card of its unit: the button of the control room, with its own words and its own second press. Several units
   * stand beside each other, so the button says whose reactor it is. Who may not press it has none. Why it was refused the page says.
   */
  const { held, definition, all, definitions, may, request }: PanelGiven = $props()
  const button = $derived(tripButtonOf(held, all)), its = $derived(definitionOf(button, definitions))
  const called = $derived(button === undefined ? undefined : calledNow(visualOf(its, 'text'), button, 'press'))
  let ordered = $state(false)
  const press = async (action: string): Promise<void> => { if (button !== undefined) ordered = (await request(button.name, action)).done }
</script>

{#if button !== undefined && called !== undefined && may(button.name, 'press')}
  <ActionForm action="press" called={`${called} of ${calledIn(held, definition)}`} spec={its?.actions?.press} request={press} />
  {#if ordered}<p role="status">Reactor trip ordered.</p>{/if}
{/if}
