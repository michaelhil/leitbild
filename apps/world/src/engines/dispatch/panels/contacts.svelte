<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import Contacts from '../Contacts.svelte'
  import { type Contact, listIn, saidByDispatch } from '../seen.ts'

  /** The card of what a side found of others. */
  const given: PanelGiven = $props()
  const said = $derived(saidByDispatch(given))
</script>

<Contacts contacts={listIn<Contact>(given.held.variables?.contacts)} {said} time={given.time} />
