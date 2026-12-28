<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { AWAY_WITH_NONE, type Client, mineIn, ofThisProgram, saidBy, untilAnswered } from '@leitbild/view'

  /** With no session in the address: the sessions of this agent, what it kept, and a scenario to start. */
  const { client, scenario, goes }: { readonly client: Client; readonly scenario: string; readonly goes: (session: string) => void } = $props()
  let looked = $state.raw<Answer>(), away = $state(false), refused = $state<string>(), typed = $state<string>()
  const name = $derived(typed ?? scenario), mine = $derived(looked === undefined ? undefined : mineIn(looked))
  $effect(() => {
    let isOver = false
    void untilAnswered(() => client.mine(), { wait: ofThisProgram.wait, away: is => { away = is }, isOver: () => isOver }).then(answer => { looked = answer })
    return () => { isOver = true }
  })
  const start = async (of: string): Promise<void> => {
    const answer = await client.start(of)
    if (answer.done && answer.session !== undefined) goes(answer.session)
    else refused = saidBy(answer)
  }
</script>

<main>
  <h2>Your sessions</h2>
  {#if away}<p class="wrong" role="alert">{AWAY_WITH_NONE}</p>
  {:else if looked?.done === false}<p class="wrong">{saidBy(looked)}</p>
  {:else}<ul>{#each mine?.sessions ?? [] as each (each.name)}<li><button type="button" onclick={() => goes(each.name)}>{each.name}</button> <span class="quiet">{each.scenario}, {each.is}</span></li>{:else}<li class="quiet">{mine === undefined ? 'Looking …' : 'None yet.'}</li>{/each}</ul>{/if}
  {#if (mine?.kept.length ?? 0) > 0}
    <h2>Kept</h2>
    <ul>{#each mine!.kept as each (each.name)}<li><button type="button" onclick={() => start(each.name)}>Start a copy</button> <b>{each.name}</b> <span class="quiet">{each.means}</span></li>{/each}</ul>
  {/if}
  <form onsubmit={event => { event.preventDefault(); void start(name) }}><label>Scenario <input value={name} oninput={event => { typed = event.currentTarget.value }} /></label> <button disabled={name === ''}>Start</button></form>
  {#if refused !== undefined}<p class="wrong" role="alert">{refused}</p>{/if}
</main>

<style>
  main { display: grid; gap: 12px; max-width: 480px; margin: 48px auto; padding: 0 16px; } ul { display: grid; gap: 6px; list-style: none; }
</style>
