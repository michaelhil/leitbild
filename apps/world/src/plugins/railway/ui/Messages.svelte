<script lang="ts">
  import type { SceneId } from '../../../core/model/index.ts'
  import type { LogEntry } from '../../../engines/rail/laws/model.ts'
  import { clockAt, orderRailway } from './client.ts'

  const { sceneId, began, messages, from, to, ready, mine }: {
    sceneId: SceneId; began: string; messages: ReadonlyArray<LogEntry>; from: string
    /** Whom one may write to. */
    to: ReadonlyArray<{ readonly id: string; readonly label: string }>
    /** Sentences that are often needed. */
    ready: ReadonlyArray<string>
    mine: boolean
  } = $props()
  let chosen = $state<string>(), text = $state(''), refused = $state<string>()
  const goes = $derived(to.find(one => one.id === chosen)?.id ?? to[0]?.id)
  const send = async (words: string): Promise<void> => {
    if (goes === undefined || words.trim() === '') return
    refused = await orderRailway(sceneId, 'message.send', { from, to: goes, text: words.trim() })
    if (refused === undefined) text = ''
  }
</script>

<section aria-label="Messages">
  <h3>Messages</h3>
  <ol aria-live="polite">
    {#each [...messages].reverse() as m (m.n)}
      <li class:own={m.from === from}><time>{clockAt(began, m.t)}</time> {#if m.from === from}<em>You{to.length > 1 ? ` to ${to.find(one => one.id === m.to)?.label ?? m.to}` : ''}:</em>{:else if m.from !== undefined}<em>{m.who}:</em>{/if} {m.text}</li>
    {:else}<li class="none">None yet</li>{/each}
  </ol>
  {#if mine}
    {#if to.length > 1}<label>To <select value={goes} onchange={event => { chosen = event.currentTarget.value }}>{#each to as one (one.id)}<option value={one.id}>{one.label}</option>{/each}</select></label>{/if}
    <div class="ready">{#each ready as words (words)}<button type="button" onclick={() => send(words)}>{words}</button>{/each}</div>
    <form onsubmit={event => { event.preventDefault(); void send(text) }}><input bind:value={text} maxlength="200" aria-label="Your own words" placeholder="Your own words" /><button type="submit">Send</button></form>
  {/if}
  {#if refused !== undefined}<p role="alert">{refused}</p>{/if}
</section>

<style>
  h3 { margin: 0 0 6px; font-size: 13px; }
  ol { margin: 0 0 8px; padding: 0; list-style: none; max-height: 132px; overflow: auto; }
  li { padding: 3px 0; border-top: 1px solid var(--border); }
  li.own { color: var(--muted); }
  .none, time { color: var(--muted); }
  em { font-style: normal; font-weight: 600; }
  .ready { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  form { display: flex; gap: 6px; }
  form input { flex: 1; min-width: 0; }
  input, button, select { min-height: 30px; padding: 3px 9px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; }
  button { cursor: pointer; }
</style>
