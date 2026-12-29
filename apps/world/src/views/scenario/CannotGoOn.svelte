<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { type Client, STARTING, oneStartAtOnce, saidBy } from '@leitbild/view'

  /** A kept session that cannot go on: that it is so, and the one thing to do. `scenario`: what it is of, once that is known. */
  const { client, scenario, goes }: { readonly client: Client; readonly scenario: string | undefined; readonly goes: (session?: string) => void } = $props()
  let said = $state.raw<Answer>(), starting = $state(false)
  const starts = oneStartAtOnce(underWay => { starting = underWay })
  /** As it is prepared now, and not in the edition this session is of: that one is what cannot go on. */
  const again = async (of: string): Promise<void> => {
    const answer = await starts.start(() => client.start(of.split('#')[0]!))
    if (answer === undefined) return
    said = answer
    if (answer.done && answer.session !== undefined) goes(answer.session)
  }
</script>

<svelte:window onpageshow={starts.shownAgain} />
<div class="wrong" role="alert">
  <p><b>This session cannot go on.</b> A part of it would not begin again from what was kept, most likely because Leitbild was changed since then. Other parts may still move.</p>
  {#if scenario !== undefined}<button type="button" disabled={starting} onclick={() => void again(scenario)}>Start the scenario again</button>{/if}
  {#if starting}<p role="status">{STARTING}</p>{/if}
  {#if said?.done === false}<p>{saidBy(said)}</p>{/if}
</div>

<style>
  div { display: grid; justify-items: start; gap: 8px; }
</style>
