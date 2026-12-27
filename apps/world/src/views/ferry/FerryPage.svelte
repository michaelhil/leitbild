<script lang="ts">
  import type { Client } from '../client.ts'
  import SessionList from './SessionList.svelte'
  import SessionPage from './SessionPage.svelte'

  const { client, map, session, scenario }: { readonly client: Client; readonly map: string; readonly session: string | undefined; readonly scenario: string } = $props()
  const goes = (name?: string): void => { location.search = name === undefined ? '' : `?${new URLSearchParams({ session: name })}` }
</script>

{#if session === undefined}<SessionList {client} {scenario} {goes} />{:else}<SessionPage {client} {map} session={client.session(session)} {goes} />{/if}
