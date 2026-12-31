<script lang="ts">
  import { tick } from 'svelte'
  import type { Said } from './conversations.ts'
  import { type Block, type Its, MOST, QUESTIONS, blocksOf, cardsOf, failedInWords, toAskAgain, underOf } from './asking.ts'

  /** The assistant beside a session: what was said, and a field for the next words. All that was said is drawn as text, and never as HTML. */
  const { its, open, says, ends, closes }: {
    readonly its: Its
    /** Closed it stays on the page, unseen, with what is written in the field. */
    readonly open: boolean
    /** Says words, and whether they were taken. */
    readonly says: (words: string) => Promise<boolean>
    readonly ends: () => Promise<void>; readonly closes: () => void
  } = $props()
  let words = $state(''), ending = $state<string>(), clock = $state(Date.now()), field = $state<HTMLTextAreaElement>(), log = $state<HTMLElement>(), keep = $state<HTMLButtonElement>()
  const waits = $derived(its.does === 'sends' || its.does === 'waits'), can = $derived(its.does === 'nothing'), again = $derived(toAskAgain(its))
  const seconds = $derived(Math.max(0, Math.floor((clock - (its.since ?? clock)) / 1000)))
  const newest = $derived(its.said.at(-1)?.n), isAnswer = $derived(its.said.at(-1)?.by === 'assistant')

  /** The conversation that is to end, while it is asked whether it shall. */
  const isEnding = $derived(ending !== undefined && ending === its.name)
  /** A person's words stand as they were written. */
  const blocksIn = (one: Said): readonly Block[] => (one.by === 'person' ? [{ text: one.words }] : blocksOf(one.words))

  $effect(() => { if (open) field?.focus() })
  $effect(() => {
    if (!waits || !open) return undefined
    clock = Date.now()
    const each = setInterval(() => { clock = Date.now() }, 1000)
    return () => clearInterval(each)
  })
  // Only when something new was said: whoever reads further up is not moved while an answer is waited for.
  $effect(() => {
    if (!open || log === undefined || newest === undefined) return
    const at = log.querySelector<HTMLElement>(`[data-n="${newest}"]`)
    log.scrollTop = isAnswer && at !== null ? at.offsetTop : log.scrollHeight
  })

  const send = async (): Promise<void> => {
    if (!can || words.trim() === '') return
    // The button is not usable meanwhile, and would let the focus go.
    field?.focus()
    if (await says(words.trim())) words = ''
  }
  const sendThis = async (these: string): Promise<void> => {
    field?.focus()
    if (!await says(these) && words === '') words = these
  }
  const pressed = (event: KeyboardEvent): void => {
    // The Enter that chooses a sign of a script with many signs does not send.
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    void send()
  }
  const asksToEnd = async (): Promise<void> => { ending = its.name; await tick(); keep?.focus() }
  const endsNow = async (does: boolean): Promise<void> => { ending = undefined; await tick(); field?.focus(); if (does) await ends() }
</script>

<aside aria-labelledby="ask-heading" hidden={!open}>
  <header>
    <h2 id="ask-heading">Ask the assistant</h2>
    <button type="button" onclick={closes}><span class="wide">Close</span><span class="narrow">Back to the session</span></button>
  </header>
  <div class="log" bind:this={log}>
    <p class="quiet">It sees this session from a role of its own, can try out losses on the grid where there is one, and changes nothing by itself. It can be wrong: the numbers on the page decide.</p>
    {#if its.does === 'looks'}<p class="quiet">Looking for what was said here …</p>
    {:else if its.said.length === 0 && !waits}
      <ul class="questions">{#each QUESTIONS as question (question)}<li><button type="button" disabled={!can} onclick={() => sendThis(question)}>{question}</button></li>{/each}</ul>
    {/if}
    <ol>{#each its.said as one (one.n)}
      {@const under = underOf(one)}
      <li class={one.by} data-n={one.n}>
        <p class="who">{one.by === 'person' ? 'You' : 'Assistant'}</p>
        {#each blocksIn(one) as block, i (i)}
          {#if 'items' in block}<ul class="points">{#each block.items as item, j (j)}<li>{item}</li>{/each}</ul>{:else}<p class="words">{block.text}</p>{/if}
        {/each}
        {#if one.failed !== undefined}<p class="wrong">{failedInWords(one.failed)}</p>{/if}
        {#each cardsOf(one) as card, j (j)}<p class="card">{card} <button type="button" class="narrow" onclick={closes}>To the card</button></p>{/each}
        {#snippet lines()}<ul class="did">{#each under.lines as line, j (j)}<li>{line}</li>{/each}</ul>{/snippet}
        {#if under.sum !== undefined}<details><summary>{under.sum}</summary>{@render lines()}</details>{:else if under.lines.length > 0}{@render lines()}{/if}
      </li>
    {/each}</ol>
    {#if waits}<p class="quiet" aria-hidden="true">It looks … {seconds} s</p>{/if}
    {#if its.unanswered}<p>No answer came: the assistant was stopped before it was done.</p>{/if}
    {#if again !== undefined}<p><button type="button" onclick={() => sendThis(again)}>Ask again</button></p>{/if}
  </div>
  <!-- Told once when it begins and once when it is there; the seconds are only seen. -->
  <p class="told" role="status">{waits ? 'It looks …' : again !== undefined ? 'No answer came.' : isAnswer ? 'The answer is there.' : ''}</p>
  <div class="foot">
    {#if its.lost}<p role="status">The connection to the assistant is lost. It is tried again by itself.</p>{/if}
    {#if its.wrong !== undefined}<p class="wrong" role="alert">{its.wrong}</p>{/if}
    {#if isEnding}
      <div role="group" aria-label="Begin anew">
        <p>This conversation is then gone for good, with an answer that is on its way.</p>
        <button type="button" bind:this={keep} onclick={() => endsNow(false)}>Keep it</button> <button type="button" onclick={() => endsNow(true)}>Begin anew, for good</button>
      </div>
    {/if}
    <form onsubmit={event => { event.preventDefault(); void send() }}>
      <label class="told" for="ask-words">Your question</label>
      <textarea id="ask-words" rows="3" maxlength={MOST} placeholder="Enter sends, Shift+Enter makes a line" readonly={waits || its.does === 'ends'} bind:this={field} bind:value={words} onkeydown={pressed}></textarea>
      <div class="row">
        <button class="first" disabled={!can || words.trim() === ''}>Ask</button>
        {#if words.length > MOST - 500}<span class="quiet">{words.length} of {MOST} characters</span>{/if}
        {#if its.name !== undefined && !isEnding}<button type="button" class="anew" disabled={its.does === 'sends' || its.does === 'ends'} onclick={asksToEnd}>Begin anew …</button>{/if}
      </div>
    </form>
  </div>
</aside>

<style>
  aside { position: relative; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; min-width: 0; min-height: 0; border-left: 1px solid var(--lb-line); background: var(--lb-surface); font-size: 14px; } aside[hidden] { display: none; }
  header, .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; } header { padding: 4px 12px; border-bottom: 1px solid var(--lb-line); } h2 { font-size: 15px; }
  button { min-height: 28px; padding: 2px 10px; } .narrow { display: none; }
  /* The place of what was said is measured from here (offsetTop). */
  .log { position: relative; display: grid; align-content: start; gap: 12px; padding: 12px; overflow-y: auto; overflow-wrap: anywhere; } .log > .quiet { font-size: 13px; }
  ol { display: grid; gap: 14px; list-style: none; } ol > li { display: grid; gap: 6px; min-width: 0; } .questions { display: grid; justify-items: start; gap: 6px; } .questions button { text-align: left; }
  .person { margin-left: 28px; padding: 6px 10px; border: 1px solid var(--lb-line); border-radius: 8px; background: var(--lb-canvas); } .assistant { padding-left: 10px; border-left: 3px solid var(--lb-accent); }
  .who { font-size: 12px; font-weight: 600; color: var(--lb-ink-3); } .words, .points li { white-space: pre-wrap; } .points { display: grid; gap: 3px; padding-left: 1.2em; list-style: disc; }
  .card { padding: 6px 10px; border: 1px solid var(--lb-accent); border-radius: 8px; font-weight: 600; }
  .did { display: grid; gap: 2px; } .did, summary { font-size: 12px; color: var(--lb-ink-3); } summary { min-height: 28px; padding: 5px 0; cursor: pointer; }
  .foot { display: grid; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--lb-line); overflow-wrap: anywhere; } [role=group] { display: flex; flex-wrap: wrap; gap: 8px; } [role=group] p { flex: 1 1 100%; }
  form { display: grid; gap: 6px; } textarea { width: 100%; max-height: 40vh; padding: 6px 10px; resize: vertical; } textarea:read-only { opacity: .7; } .anew { margin-left: auto; }
  .told { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (max-width: 1000px) { aside { grid-area: 1 / 1; border-left: 0; } .wide { display: none; } .narrow { display: inline; } }
</style>
