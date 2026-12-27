<script lang="ts">
  import type { Messages } from './messages.ts'
  import { rolesIn } from './scenarios.ts'

  /** The roles of a scenario by their names, read once the card is there. */
  const { messages, scenario }: { readonly messages: Messages; readonly scenario: string } = $props()
  let names = $state.raw<readonly string[]>()
  $effect(() => { void rolesIn(messages, scenario).then(roles => { names = roles.map(role => role.name) }) })
</script>

<p class="quiet">{names === undefined ? 'Roles: …' : names.length === 0 ? 'No roles' : `${names.length === 1 ? 'Role' : 'Roles'}: ${names.join(', ')}`}</p>

<style>p { font-size: 13px; overflow-wrap: anywhere; }</style>
