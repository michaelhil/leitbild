<script lang="ts">
  import type { Client } from '@leitbild/view'
  import { type Address, addressOf, themeHere } from './address.ts'
  import type { AIs } from './ais.ts'
  import type { MapGround } from './ground.ts'
  import SessionList from './SessionList.svelte'
  import SessionPage from './SessionPage.svelte'

  const { client, ais, ground, address }: { readonly client: Client; readonly ais: AIs; readonly ground: MapGround; readonly address: Address } = $props()
  const goes = (session?: string): void => { location.search = addressOf(session, [], themeHere()) }
</script>

{#if address.session === undefined}<SessionList {client} scenario={address.scenario} {goes} />
{:else}<SessionPage {client} {ais} {ground} session={client.session(address.session)} from={address.roles} component={address.component} {goes} />{/if}
