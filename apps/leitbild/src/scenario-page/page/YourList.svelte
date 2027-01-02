<script lang="ts">
  import { tick } from 'svelte'
  import { writeAddress } from './address.ts'
  import { agoInWords, bytesInWords } from './in-words.ts'
  import { type Became, type Order, type Own, ORDERS, bytesOf, detailsOf, isSession, isTheirs, putsOutInWords, shownOf } from './yours.ts'

  /** Sessions and what was kept, in one list: narrowed and sorted as the person chooses, and several at once laid in the bin. */
  const { all, ofAll = false, now, busy, looks, laysInBin, leavesIt }: {
    readonly all: readonly Own[]
    /** They are of everybody: their names lead nowhere, for whoever looks after the server comes into no session by that. */
    readonly ofAll?: boolean
    /** When it was looked at, in milliseconds since 1970. */
    readonly now: number; readonly busy: boolean
    /** Looks at all of it anew, and says whether that came. */
    readonly looks: () => Promise<boolean>
    readonly laysInBin: (of: readonly Own[]) => Promise<Became>
    /** Takes off the list what somebody else opened to this person. */
    readonly leavesIt?: ((one: Own) => unknown) | undefined
  } = $props()
  let words = $state(''), days = $state<number | null>(null), order = $state<Order>('latest'), ticked = $state.raw<ReadonlySet<string>>(new Set())
  /** Those that somebody else has a role in, with all that go with them: it is asked once before anybody is put out. */
  let asks = $state.raw<readonly Own[]>(), isLooking = false, leave = $state<HTMLButtonElement>(), press = $state<HTMLButtonElement>()
  const shown = $derived(shownOf(all, { words, days, order }, now)), canGo = $derived(shown.filter(isTheirs))
  /** What was ticked and does not show now stays where it is: nothing goes that the person does not see. */
  const chosen = $derived(canGo.filter(({ under }) => ticked.has(under))), unseen = $derived(all.filter(({ under }) => ticked.has(under)).length - chosen.length)

  const ticks = (under: string): void => { ticked = new Set(ticked.has(under) ? [...ticked].filter(each => each !== under) : [...ticked, under]) }
  const goes = async (of: readonly Own[]): Promise<void> => {
    asks = undefined
    const went = new Set((await laysInBin(of)).done.map(({ under }) => under))
    // Ticked still, one that is brought back would go again with the next.
    ticked = new Set([...ticked].filter(under => !went.has(under)))
  }
  /** Who has a role in them is looked for anew: this list may be some minutes old. */
  const presses = async (): Promise<void> => {
    if (isLooking) return
    isLooking = true
    const names = new Set(chosen.map(({ under }) => under)), came = await looks(), of = all.filter(({ under }) => names.has(under))
    isLooking = false
    if (!came || of.length === 0) return
    if (putsOutInWords(of) === undefined) return goes(of)
    asks = of
    await tick()
    leave?.focus()
  }
  const leaves = async (): Promise<void> => { asks = undefined; await tick(); press?.focus() }
</script>

<section aria-labelledby="all">
  <h2 id="all">{ofAll ? 'Sessions and what was kept' : 'Sessions and what you kept'}</h2>
  <div class="choice">
    <label>With these words <input type="search" bind:value={words} /></label>
    <label>Not used for this many days <input type="number" min="0" step="1" placeholder="e.g. 7" bind:value={days} /></label>
    <label>Sorted by <select bind:value={order}>{#each ORDERS as [value, said] (value)}<option {value}>{said}</option>{/each}</select></label>
  </div>
  <p role="status">{shown.length === all.length ? `${all.length} in all` : `${shown.length} of ${all.length}`}, {bytesInWords(bytesOf(shown))}</p>
  <div class="press">
    {#if asks === undefined}
      <button type="button" disabled={busy || canGo.length === chosen.length} onclick={() => { ticked = new Set([...ticked, ...canGo.map(({ under }) => under)]) }}>Tick all shown</button>
      <button type="button" disabled={busy || ticked.size === 0} onclick={() => { ticked = new Set() }}>Untick all</button>
      <button type="button" class="first" bind:this={press} disabled={busy || chosen.length === 0} onclick={presses}>Into the bin{chosen.length === 0 ? '' : `: ${chosen.length}, ${bytesInWords(bytesOf(chosen))}`}</button>
      {#if unseen > 0}<span class="quiet">{unseen} more {unseen === 1 ? 'is' : 'are'} ticked and {unseen === 1 ? 'does' : 'do'} not show: {unseen === 1 ? 'it stays' : 'they stay'}.</span>{/if}
    {:else}{@const those = asks}
      <div role="group" aria-label="Into the bin"><p>{putsOutInWords(those)} Brought back, a session has everybody in the role they had.</p>
        <button type="button" disabled={busy} onclick={() => goes(those)}>Into the bin all the same</button> <button type="button" bind:this={leave} onclick={leaves}>Leave them</button></div>
    {/if}
  </div>
  <ul>
    {#each shown as one (one.under)}
      <li>
        <!-- One that somebody else is in charge of has no tick, and says so. -->
        {#if isTheirs(one)}<label class="tick"><input type="checkbox" checked={ticked.has(one.under)} disabled={busy || asks !== undefined} onchange={() => ticks(one.under)} /><span class="hidden">Tick {one.called}, {one.name}</span></label>{:else}<span class="tick"></span>{/if}
        <div><b>{#if ofAll}{one.called}{:else}<a href={writeAddress(isSession(one) ? { session: one.name } : { scenario: one.name })}>{one.called}</a>{/if}</b> <span class="is" class:running={one.is === 'running'}>{one.is ?? 'kept'}</span>
          <p class="quiet">{detailsOf(one).join(' · ')}</p></div>
        <span class="size">{one.bytes === 0 ? '' : bytesInWords(one.bytes)}</span> <time datetime={one.last}>{isSession(one) ? 'used' : 'kept'} {agoInWords(one.last, now)}</time>
        {#if leavesIt !== undefined && !isSession(one) && one.whose !== undefined && !isTheirs(one)}<button type="button" disabled={busy} onclick={() => leavesIt(one)}>Take off this list<span class="hidden">: {one.called}</span></button>{/if}
      </li>
    {:else}<li>{all.length === 0 ? ofAll ? 'There is nothing now.' : 'There is nothing now. The sessions you start, and what you keep of them, stand here.' : 'None of them fits what you chose above.'}</li>{/each}
  </ul>
</section>

<style>
  section { display: grid; gap: 12px; } .choice { display: flex; flex-wrap: wrap; gap: 12px; } .choice label { display: grid; gap: 4px; flex: 1 1 200px; }
  /* It stays in sight while the list below it is gone through. */
  .press { position: sticky; z-index: 1; top: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 0; background: var(--lb-canvas); } [role=group] p { margin-bottom: 8px; }
  li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; padding: 10px 16px 10px 4px; border: 1px solid var(--lb-line); border-top-width: 0; background: var(--lb-surface); } li:first-child { border-top-width: 1px; border-radius: 12px 12px 0 0; } li:last-child { border-radius: 0 0 12px 12px; } li:only-child { border-radius: 12px; }
  li div { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere; } li p, time { font-size: 13px; } .size { min-width: 5em; text-align: right; } time { min-width: 10em; }
  .tick { display: grid; place-items: center; width: 40px; min-height: 40px; cursor: pointer; } .tick input { width: 20px; height: 20px; min-height: 0; margin: 0; padding: 0; }
  .is { padding: 1px 8px; border-radius: 99px; background: var(--lb-canvas); font-size: 12px; } .running { background: var(--lb-accent-100); color: var(--lb-accent); }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
