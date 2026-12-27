<script lang="ts">
  import type { Data, Line, Named, Visual } from '@leitbild/scenario'
  import { timeInWords } from '../../../views/visuals.ts'
  import { spoken } from '../spoken.ts'

  /**
   * A net: who is on it, what was said, and a field to say something. The visual that names it says with `action` which action says it,
   * and with `shows` who is on it and what was said last. `lines` are what the roles are told, of any component; `request` gives the answer.
   * What was said is data that others wrote: it stands here as text and as nothing else.
   */
  const { held, visual, follows, lines, date, request }: {
    readonly held: { readonly name: string }; readonly visual: Visual; readonly follows: Named<Data>; readonly lines: readonly Line[]; readonly date: string | undefined
    readonly request: (component: string, action: string, sent?: Named<Data>) => Promise<{ readonly done: boolean }>
  } = $props()
  const said = $derived(spoken(lines, held.name)), texts = (name: string): readonly string[] => (Array.isArray(follows[name]) ? follows[name].map(String) : [])
  const onIt = $derived(texts('on it')), there = $derived(texts('there')), speaks = $derived(follows['free at'] === undefined ? undefined : String(follows.by ?? ''))
  /** Its lines are told in a look at the net itself. Seen only as part of a scenario, the net's variables still say what was said last. */
  const last = $derived(follows.words === undefined || said.at(-1)?.words === follows.words ? undefined : { by: String(follows.by ?? ''), words: String(follows.words) })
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
  $effect(() => { if ((said.length > 0 || last !== undefined) && list !== undefined) list.scrollTop = list.scrollHeight })
</script>

<div class="net">
  <h2>{follows.label}</h2>
  <p class="quiet">On it: {#each onIt as name, i (i)}{i > 0 ? ', ' : ''}<span class:there={there.includes(name)} title={there.includes(name) ? 'somebody is there' : 'nobody is there'}>{name}</span>{:else}nobody{/each}</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <ol bind:this={list} role="log" aria-label="What was said" tabindex="0">
    {#each said as one (one.n)}<li><span class="quiet">{timeInWords(one.time, date)}</span> <b>{one.by}</b> {one.words}</li>{:else}{#if last === undefined}<li class="quiet">Nothing was said yet.</li>{/if}{/each}
    {#if last !== undefined}<li><b>{last.by}</b> {last.words}</li>{/if}
  </ol>
  {#if speaks !== undefined}<p class="quiet">{speaks} is speaking.</p>{/if}
  <form onsubmit={say}><input type="text" aria-label="Words to say" autocomplete="off" bind:value={words} /><button disabled={sends || words.trim() === ''}>Say</button></form>
</div>

<style>
  .net { display: grid; gap: 8px; } h2 { font-size: 16px; } h2, p, ol { margin: 0; padding: 0; }
  ol { display: grid; align-content: start; gap: 4px; max-height: 220px; overflow: auto; list-style: none; } li { overflow-wrap: anywhere; }
  .there { color: var(--text); font-weight: 600; } form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; } input { min-width: 0; }
</style>
