<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { AWAY_WITH_NONE, type Client, STARTING, mineIn, ofThisProgram, oneStartAtOnce, saidBy, untilAnswered } from '@leitbild/view'

  /** With no session in the address: the sessions of this agent, what it kept, and a scenario to start. */
  const { client, scenario, goes }: { readonly client: Client; readonly scenario: string; readonly goes: (session: string) => void } = $props()
  const LIST_AGAIN = 5_000
  let looked = $state.raw<Answer>(), away = $state(false), refused = $state<string>(), typed = $state<string>(), starting = $state(false)
  const name = $derived(typed ?? scenario), mine = $derived(looked === undefined ? undefined : mineIn(looked))
  $effect(() => {
    let isOver = false
    void untilAnswered(() => client.mine(), { wait: ofThisProgram.wait, away: is => { away = is }, isOver: () => isOver }).then(answer => { looked = answer })
    return () => { isOver = true }
  })
  /** One that runs comes to rest by itself, and no look tells that: so while one runs the list is asked for again, as long as somebody sees it. */
  let isAsked = false
  $effect(() => {
    const every = setInterval(() => {
      if (isAsked || document.hidden || mine?.sessions.some(each => each.is === 'running') !== true) return
      isAsked = true
      // While the server is away the list stays as it was, and is asked for again.
      void client.mine().then(answer => { if (answer.done) looked = answer }).finally(() => { isAsked = false })
    }, LIST_AGAIN)
    return () => clearInterval(every)
  })
  const starts = oneStartAtOnce(underWay => { starting = underWay })
  const start = async (of: string): Promise<void> => {
    if (!starting) refused = undefined
    const answer = await starts.start(() => client.start(of))
    if (answer === undefined) return
    if (answer.done && answer.session !== undefined) goes(answer.session)
    else refused = saidBy(answer)
  }
</script>

<svelte:window onpageshow={starts.shownAgain} />
<main>
  <h2>Your sessions</h2>
  {#if away}<p class="wrong" role="alert">{AWAY_WITH_NONE}</p>
  {:else if looked?.done === false}<p class="wrong">{saidBy(looked)}</p>
  {:else}<ul>{#each mine?.sessions ?? [] as each (each.name)}<li><button type="button" onclick={() => goes(each.name)}>{each.name}</button> <span class="quiet">{each.scenario}, {each.is}</span></li>{:else}<li class="quiet">{mine === undefined ? 'Looking …' : 'None yet.'}</li>{/each}</ul>
    {#if mine?.sessions.some(each => each.is === 'running')}<p class="quiet">One that is running comes to rest by itself soon after nobody looks at it any more. This list then says so. You keep your roles in it.</p>{/if}{/if}
  {#if (mine?.kept.length ?? 0) > 0}
    <h2>Kept</h2>
    <ul>{#each mine!.kept as each (each.name)}<li><button type="button" disabled={starting} onclick={() => start(each.name)}>Start a copy</button> <b>{each.name}</b> <span class="quiet">{each.means}</span></li>{/each}</ul>
  {/if}
  <form onsubmit={event => { event.preventDefault(); void start(name) }}><label>Scenario <input value={name} oninput={event => { typed = event.currentTarget.value }} /></label> <button disabled={starting || name === ''}>Start</button></form>
  {#if starting}<p role="status">{STARTING}</p>{/if}
  {#if refused !== undefined}<p class="wrong" role="alert">{refused}</p>{/if}
</main>

<style>
  main { display: grid; gap: 12px; max-width: 480px; margin: 48px auto; padding: 0 16px; } ul { display: grid; gap: 6px; list-style: none; }
</style>
