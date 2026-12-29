<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'

  type Message = { readonly time: number; readonly from: string; readonly to: string; readonly text: string }
  /** What was said between the desk of a line and its trains, the newest first, and what may be said to whom. */
  const { messages, own, to, ready, now, date, say }: {
    readonly messages: readonly Message[]
    /** How whoever reads this is called in the messages. */
    readonly own: string
    readonly to: readonly string[]
    /** Sentences that are often needed. */
    readonly ready: readonly string[]
    readonly now: number
    readonly date: string | undefined
    /** Says it, and tells whether it was said. */
    readonly say: (to: string, text: string) => Promise<boolean>
  } = $props()
  let chosen = $state<string>(), text = $state('')
  const goes = $derived(to.find(one => one === chosen) ?? to[0])
  const send = async (words: string): Promise<void> => { if (goes !== undefined && words.trim() !== '' && await say(goes, words.trim())) text = '' }
</script>

<section aria-label="Messages">
  <h3>Messages</h3>
  <ol aria-live="polite">
    {#each messages as one, n (messages.length - n)}
      <li><span class="quiet">{timeInWords(one.time, date, now)}</span> <strong>{one.from === own ? `You${to.length > 1 ? ` to ${one.to}` : ''}` : one.from}:</strong> {one.text}</li>
    {:else}<li class="quiet">None yet.</li>{/each}
  </ol>
  <div class="row">{#each ready as words, at (at)}<button type="button" onclick={() => send(words)}>{words}</button>{/each}</div>
  <form class="row" onsubmit={event => { event.preventDefault(); void send(text) }}>
    {#if to.length > 1}<label>To <select value={goes} onchange={event => { chosen = event.currentTarget.value }}>{#each to as one, at (at)}<option value={one}>{one}</option>{/each}</select></label>{/if}
    <input bind:value={text} maxlength="200" aria-label="Your own words" placeholder="Your own words" /><button type="submit">Send</button>
  </form>
</section>

<style>
  section { display: grid; gap: 6px; align-content: start; min-width: 0; } h3 { font-size: 13px; }
  ol { max-height: 132px; overflow: auto; list-style: none; overflow-wrap: anywhere; } li { padding: 3px 0; border-top: 1px solid var(--edge); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } input { flex: 1; min-width: 8em; }
</style>
