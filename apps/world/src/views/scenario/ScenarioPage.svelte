<script lang="ts">
  import type { Client } from '../client.ts'
  import { type Address, addressOf } from './address.ts'
  import SessionList from './SessionList.svelte'
  import SessionPage from './SessionPage.svelte'

  const { client, map, address }: { readonly client: Client; readonly map: string; readonly address: Address } = $props()
  const goes = (session?: string): void => { location.search = addressOf(session) }
</script>

{#if address.session === undefined}<SessionList {client} scenario={address.scenario} {goes} />
{:else}<SessionPage {client} {map} session={client.session(address.session)} from={address.roles} {goes} />{/if}
