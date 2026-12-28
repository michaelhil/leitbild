<script lang="ts">
  import type { Answer, Data, Named } from '@leitbild/scenario'
  import { saidBy } from '@leitbild/view'
  import { type Onto, type Sender, type Sending, type Sent, inCalled, sentBy, sentInWords, waysTo } from './pointing.ts'

  /** Over the map while something is chosen that is sent by pointing: how that is done, and once something was pressed, the ways to send it there. */
  const { sender, called, onto, there, time, request, shows, closes }: {
    readonly sender: Sender; readonly called: string; readonly time: number
    /** What was pressed, and what that is called. */
    readonly onto: Onto | undefined; readonly there: string
    readonly request: (action: string, sent: Named<Data>) => Promise<Answer>
    /** Chooses what was pressed instead. Left out: it was a place. */
    readonly shows: (() => void) | undefined; readonly closes: () => void
  } = $props()
  const ways = $derived(onto === undefined ? [] : waysTo(sender, onto))
  let asked = $state(false), said = $state.raw<Answer>(), sent = $state.raw<Sent>()
  /** In short where it goes. A refusal is said whole, and so is an answer that nothing shorter is known for. */
  const says = $derived(said === undefined ? undefined : sent === undefined ? saidBy(said) : sentInWords(sent, time))
  $effect(() => { if (onto !== undefined) said = undefined })
  const send = async (way: Sending): Promise<void> => {
    asked = true
    const from = sender, where = there
    try { const answer = await request(from.pointing.action, way.sent); sent = sentBy(way, from, answer, called, where); said = answer } finally { asked = false }
    closes()
  }
  const takeBack = async (): Promise<void> => {
    const { back } = sender
    if (back === undefined) return
    asked = true
    try { const answer = await request(back.action, {}); sent = sentBy(back, sender, answer, called, ''); said = answer } finally { asked = false }
  }
</script>

<svelte:window onkeydown={press => { if (press.key === 'Escape' && onto !== undefined) closes() }} />

<section aria-label="Send by pointing" aria-live="polite">
  {#if onto === undefined}
    {#if says !== undefined}<p class:wrong={said?.done === false}>{says}</p>{#if said?.done === true && sender.back !== undefined}<button type="button" disabled={asked} onclick={takeBack}>{sender.back.says}</button>{/if}{/if}
    <p class="quiet">{inCalled(sender.pointing.hint, called)}</p>
  {:else}
    {#each ways as way (way.says)}<button type="button" class="send" title={sender.spec.means} disabled={asked} onclick={() => { void send(way) }}>{inCalled(way.says, called, there)}</button>{/each}
    <div>{#if shows !== undefined}<button type="button" disabled={asked} onclick={shows}>Show {there}</button>{/if} <button type="button" disabled={asked} onclick={closes}>Not now</button></div>
  {/if}
</section>

<style>
  section { position: absolute; top: 10px; left: 10px; z-index: 3; display: grid; gap: 8px; box-sizing: border-box; max-width: min(380px, calc(100% - 20px)); padding: 8px 12px; border-radius: 6px; background: var(--panel); box-shadow: 0 1px 6px rgb(0 0 0 / .35); }
  button { min-height: 44px; white-space: normal; text-align: left; } .send { font-weight: 600; } div { display: flex; flex-wrap: wrap; gap: 6px; } p { overflow-wrap: anywhere; }
</style>
