<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { timeInWords } from '../../../views/visuals.ts'
  import { spoken } from '../spoken.ts'

  /**
   * A net: who is on it, what was said, and a field to say something. The visual that names it says with `action` which action says it,
   * and with `shows` who is on it. Whoever may only hear it has no field.
   * What was said is data that others wrote: it stands here as text and as nothing else.
   */
  const { held, visual, follows, lines, time, date, may, request }: PanelGiven = $props()
  const said = $derived(spoken(lines, held.name)), texts = (name: string): readonly string[] => (Array.isArray(follows[name]) ? follows[name].map(String) : [])
  const onIt = $derived(texts('on it')), there = $derived(texts('there')), speaks = $derived(follows['free at'] === undefined ? undefined : String(follows.by ?? ''))
  let words = $state(''), sends = $state(false), list = $state<HTMLElement>()
  const say = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    const sent = words.trim()
    if (sent === '' || sends) return
    sends = true
    try {
      const answer = await request(held.name, String(visual.action), { words: sent })
      // What was refused stays in the field, to be said again.
      if (answer.done && words.trim() === sent) words = ''
    } finally { sends = false }
  }
  $effect(() => { if (said.length > 0 && list !== undefined) list.scrollTop = list.scrollHeight })
</script>

<div class="net">
  <h2>{follows.label}</h2>
  <p class="quiet">On it: {#each onIt as name, i (i)}{i > 0 ? ', ' : ''}<span class:there={there.includes(name)} title={there.includes(name) ? 'somebody is there' : 'nobody is there'}>{name}</span>{:else}nobody{/each}</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <ol bind:this={list} role="log" aria-label="What was said" tabindex="0">
    {#each said as one (one.n)}<li><span class="quiet">{timeInWords(one.time, date, time)}</span> <b>{one.by}</b> {one.words}</li>{:else}<li class="quiet">Nothing was said yet.</li>{/each}
  </ol>
  {#if speaks !== undefined}<p class="quiet">{speaks} is speaking.</p>{/if}
  {#if may(held.name, String(visual.action))}<form onsubmit={say}><input type="text" aria-label="Words to say" autocomplete="off" bind:value={words} /><button disabled={sends || words.trim() === ''}>Say</button></form>{/if}
</div>

<style>
  .net { display: grid; gap: 8px; } h2 { font-size: 16px; } h2, p, ol { margin: 0; padding: 0; }
  ol { display: grid; align-content: start; gap: 4px; max-height: 220px; overflow: auto; list-style: none; } li { overflow-wrap: anywhere; }
  .there { color: var(--text); font-weight: 600; } form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; } input { min-width: 0; }
</style>
