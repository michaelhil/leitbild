<script lang="ts">
  import type { Answer, Data, Named } from '@leitbild/scenario'
  import { type Client, saidBy } from '../client.ts'

  /** With no session in the address: the sessions of this agent, and a scenario to start. */
  const { client, scenario, goes }: { readonly client: Client; readonly scenario: string; readonly goes: (session: string) => void } = $props()
  let mine = $state.raw<Answer>(), refused = $state<string>(), typed = $state<string>()
  const name = $derived(typed ?? scenario)
  const sessions = $derived(mine?.done === true && Array.isArray(mine.seen) ? (mine.seen as readonly Named<Data>[]).filter(each => each.is !== undefined) : [])
  $effect(() => { void client.mine().then(answer => { mine = answer }) })
  const start = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    const answer = await client.start(name)
    if (answer.done && answer.session !== undefined) goes(answer.session)
    else refused = saidBy(answer)
  }
</script>

<main>
  <h2>Your sessions</h2>
  {#if mine?.done === false}<p class="wrong">{saidBy(mine)}</p>
  {:else}<ul>{#each sessions as each (each.name)}<li><button type="button" onclick={() => goes(String(each.name))}>{each.name}</button> <span class="quiet">{each.scenario}, {each.is}</span></li>{:else}<li class="quiet">{mine === undefined ? 'Looking …' : 'None yet.'}</li>{/each}</ul>{/if}
  <form onsubmit={start}><label>Scenario <input value={name} oninput={event => { typed = event.currentTarget.value }} /></label> <button disabled={name === ''}>Start</button></form>
  {#if refused !== undefined}<p class="wrong" role="alert">{refused}</p>{/if}
</main>

<style>
  main { display: grid; gap: 12px; max-width: 480px; margin: 48px auto; padding: 0 16px; } ul { display: grid; gap: 6px; list-style: none; }
</style>
