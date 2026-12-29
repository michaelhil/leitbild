<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { type Drawn, type Said, answering, cameOf, cardsIn, drawnOf, earlierOf, fitsNow, isOpen, isOver, markOf, putInWords, stepOf, untilInWords, waitingInWords } from './proposals.ts'

  /**
   * The cards an AI put, each one step that waits for a person's yes. The step stands first, read from what would be requested; what the AI says of it
   * stands below that, as its own words. A card keeps its place and its height while another one waits below it, and what comes is added below.
   */
  const { held, follows, all, definitions, time, date, broken, may, ask, choose }: PanelGiven = $props()
  const cards = $derived(cardsIn(follows.cards)), clock = $derived({ time, date }), seen = $derived({ all, definitions })
  let away = $state.raw<ReadonlySet<string>>(new Set()), said = $state.raw<ReadonlyMap<string, Said>>(new Map()), typed = $state<Record<string, string>>({})
  /** What stood here last, from which each card has its place. */
  const stood: { drawn: readonly Drawn[] } = { drawn: [] }
  const drawn = $derived(stood.drawn = drawnOf(stood.drawn, cards, away)), earlier = $derived(earlierOf(cards, drawn))
  const over = $derived(drawn.filter(isOver)), mayYes = $derived(may(held.name, 'yes')), mayNo = $derived(may(held.name, 'no'))
  const answer = answering((component, action, sent) => ask(component, action, sent), () => held.name, now => { said = now })
  /** The focus goes to the card: its buttons cannot be pressed from here on, and a key that is held down presses nothing again. */
  const press = (event: MouseEvent & { readonly currentTarget: HTMLElement }, one: Drawn, what: Said['what']): void => {
    event.currentTarget.closest('article')?.focus({ preventScroll: true })
    void answer(one, what, typed[markOf(one)])
  }
</script>

{#if cards.length > 0 || drawn.length > 0}
  <div class="proposals">
    <h2>What an AI proposes</h2>
    <!-- Always there, so that nothing below moves when a card ends. -->
    <div class="head"><p role="status">{waitingInWords(drawn.filter(one => isOpen(one, time)).length)}</p><button type="button" disabled={over.length === 0} onclick={() => { away = new Set([...away, ...over.map(({ id }) => id)]) }}>Put away what has ended</button></div>
    {#each drawn as one, at (one.id)}
      {@const { card } = one}{@const step = stepOf(card, seen)}{@const mark = markOf(one)}{@const its = said.get(mark)}{@const open = isOpen(one, time)}{@const locked = broken !== undefined || (its !== undefined && its.is !== 'refused')}
      <article class:open class:holds={drawn.slice(at + 1).some(below => !isOver(below))} aria-label="Proposal: {card.action}, {step.called}" tabindex="-1">
        <h3>{card.action}: {step.called}</h3>
        <p class="where"><span class="quiet">{card.component}</span>{#if step.isSeen}<button type="button" onclick={() => choose(card.component)}>Look at it</button>{/if}</p>
        {#each step.marks as words, i (i)}<p class="marked">{words}</p>{/each}
        {#if step.sent.length > 0}<dl class="rows">{#each step.sent as row (row.name)}<div><dt title={row.means}>{row.name}</dt><dd>{row.says}{#if row.marked !== undefined}<span class="marked">{row.marked}</span>{/if}</dd></div>{/each}</dl>{/if}
        {#if step.means !== undefined}<p>{step.means}</p>{/if}
        {#if step.loses !== undefined}<p class="loses">{step.loses}</p>{/if}
        <details><summary>As it is sent</summary><code>{step.raw}</code></details>
        <div class="words">
          <p class="quiet">In the AI's own words, which nobody has checked:</p>
          <p><b>{card.title}</b></p>
          <p><span class="quiet">Why:</span> {card.why}</p>
          {#if card.watch}<p><span class="quiet">Look at afterwards:</span> {card.watch}</p>{/if}
        </div>
        <p class="quiet">{putInWords(one, clock)}</p>
        <!-- All that is otherwise while a card is read stands in here. -->
        <div class="foot">
          {#if open && (mayYes || mayNo)}
            <div class="answers">
              {#if mayYes}<button type="button" class="yes" disabled={locked} aria-label="Yes: {card.action}, {step.called}" onclick={event => press(event, one, 'yes')}>Yes</button>{/if}
              {#if mayNo}<button type="button" disabled={locked} aria-label="No: {card.action}, {step.called}" onclick={event => press(event, one, 'no')}>No</button>
                <input type="text" disabled={locked} aria-label="Why not, sent with your no" placeholder="Why not, if you like" autocomplete="off" value={typed[mark] ?? ''} oninput={event => { typed[mark] = event.currentTarget.value }} />{/if}
            </div>
            {#if its?.is === 'refused'}<p class="wrong" role="alert">Your {its.what} was not taken. {its.why}</p>
            {:else if its !== undefined}<p role="status">{its.is === 'taken' ? `Your ${its.what} was taken. What came of it will stand here.` : `Your ${its.what} is on its way.`}</p>
            {:else if broken !== undefined}<p class="wrong">Nothing is told here now, so it cannot be answered until the server is reached again.</p>
            {:else}<p class="quiet">{untilInWords(one, clock)}{#if !fitsNow(card, seen)} <b>As that component is now, this would be refused or change nothing.</b>{/if}</p>{/if}
          {:else if open}<p class="quiet">{untilInWords(one, clock)} Your role sees it, and may not answer it.</p>
          {:else}<p role="status">{cameOf(one, clock, its)}</p>{/if}
        </div>
      </article>
    {/each}
    {#if earlier.length > 0}
      <details><summary>Earlier cards <span class="quiet">{earlier.length}</span></summary>
        <ul class="lines">{#each earlier as one (one.id)}<li><b>{one.card.action}: {stepOf(one.card, seen).called}</b> <span class="quiet">{one.card.component}. {putInWords(one, clock)}</span> {cameOf(one, clock, undefined, true)}</li>{/each}</ul>
      </details>
    {/if}
  </div>
{/if}

<style>
  .proposals { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; } h2 { font-size: 16px; } p, h3, dd, code { overflow-wrap: anywhere; }
  .head, .where { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
  article { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 12px; border: 2px solid var(--edge); border-radius: 8px; } .open { border-color: var(--accent); }
  h3 { font-size: 18px; line-height: 1.25; } code { font-size: 12px; } button { white-space: normal; } summary { min-height: 28px; line-height: 28px; }
  .marked { color: var(--wrong); font-weight: 600; } dd .marked { display: block; font-size: 12px; } .loses { font-weight: 600; }
  .words { display: grid; gap: 4px; padding-left: 10px; border-left: 3px solid var(--edge); unicode-bidi: isolate; }
  /* As high whether it is answered or not. While another card waits below, what does not fit is scrolled to; else the card grows. */
  .foot { box-sizing: border-box; display: grid; align-content: start; gap: 6px; min-height: 132px; } .holds .foot { height: 132px; overflow: auto; }
  /* Two rows whatever they say, and room between yes and no. Where a card has just come, or the panel has just been brought in sight, a press was meant for
     what stood there before: the answers come a moment later, into room that is kept for them. */
  .answers { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; padding: 2px; animation: comes .8s; } input { grid-column: 1 / -1; min-width: 0; } .yes { border-color: var(--accent); font-weight: 700; }
  @keyframes comes { from, 99% { visibility: hidden; } }
  @media (pointer: coarse) { button, input, summary { min-height: 44px; } summary { line-height: 44px; } .foot { min-height: 150px; } .holds .foot { height: 150px; } }
</style>
