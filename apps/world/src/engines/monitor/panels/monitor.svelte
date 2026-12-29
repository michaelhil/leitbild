<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { isLonLat, inWords } from '../../../views/visuals.ts'
  import Report from '../Report.svelte'
  import { byEvent, clockInWords, dayInWords, feedOf, feedsIn, type Found, howRead, isStanding, labelIn, reportsIn, textOf, untilInWords } from '../seen.ts'

  /** What was reported from outside, the newest first and one event together; one report whole; and the feeds it came from. */
  const given: PanelGiven = $props()
  const AT_ONCE = 50, SHORT = 160
  const monitor = $derived(given.held.name), feeds = $derived(feedsIn(given)), reports = $derived(reportsIn(given))
  const stands = $derived(isStanding(given))
  let now = $state(Date.now())
  $effect(() => { const every = setInterval(() => { now = Date.now() }, 1_000); return () => clearInterval(every) })
  let words = $state(''), feed = $state(''), chosen = $state<string>(), many = $state(AT_ONCE), found = $state.raw<{ readonly names: ReadonlySet<string>; readonly said: string }>()
  const shown = $derived(byEvent(found === undefined ? reports : reports.filter(({ name }) => found!.names.has(name)))), report = $derived(reports.find(({ name }) => name === chosen))
  const search = async (event?: SubmitEvent): Promise<void> => {
    event?.preventDefault()
    many = AT_ONCE
    if (words.trim() === '' && feed === '') { found = undefined; return }
    const answer = await given.request(monitor, 'search', { most: 100, ...(words.trim() === '' ? {} : { words: words.trim() }), ...(feed === '' ? {} : { feed }) })
    if (answer.done) found = { names: new Set((answer.tells as unknown as { readonly reports: readonly { readonly name: string }[] }).reports.map(({ name }) => name)), said: answer.told ?? '' }
  }
  /** Its mark stands out on the map, where it says a place and this role may let it. */
  const pick = (one: Found): void => {
    chosen = one.name
    if (given.may(monitor, 'point at')) void given.request(monitor, 'point at', isLonLat(one.is.at) ? { report: one.name } : {})
  }
  const short = (text: string): string => (text.length > SHORT ? `${text.slice(0, SHORT).trimEnd()} …` : text)
</script>

{#snippet line(one: Found)}
  <button type="button" class:chosen={one.name === chosen} aria-pressed={one.name === chosen} onclick={() => pick(one)}>
    <b>{labelIn(one)}</b><span class="quiet">{feedOf(given, one)}, {dayInWords(one.is.time)}, {isLonLat(one.is.at) ? inWords(one.is.at) : 'no place said'}{#if textOf(one.is.severity) !== ''}, <b>severity {textOf(one.is.severity)}</b>{/if}</span>
    {#if textOf(one.is.says) !== ''}<span>{short(textOf(one.is.says))}</span>{/if}
  </button>
{/snippet}

<div class="monitor">
  <section class="now" aria-label="Now">
    <p><b>{clockInWords(now)}</b> <span class="quiet">outside, where you are</span></p>
    {#if stands}<p role="status">The time of the session stands, so nothing new is read. What you see is what was read last. Let the time run, and the feeds are read again.</p>{/if}
    {#if feeds.length > 0}<ul>{#each feeds as one (one.name)}<li><b>{labelIn(one)}</b> <span class:wrong={one.is.does === 'cannot read'}>{howRead(one, now)}</span></li>{/each}</ul>{/if}
  </section>
  <section aria-label="Reports">
    <h3>Reports <span class="quiet">{reports.length}</span></h3>
    {#if given.may(monitor, 'search')}
      <form onsubmit={search}>
        <input type="search" bind:value={words} maxlength="200" placeholder="Words to look for" aria-label="Words to look for" />
        <select bind:value={feed} onchange={() => search()} aria-label="Only from"><option value="">All feeds</option>{#each feeds as one (one.name)}<option value={one.name}>{labelIn(one)}</option>{/each}</select>
        <button type="submit">Search</button>{#if found !== undefined}<button type="button" onclick={() => { words = '', feed = '', found = undefined }}>Show all</button>{/if}
      </form>
    {/if}
    {#if found !== undefined}<p class="quiet" role="status">{found.said}</p>{/if}
    <ol>
      {#each shown.slice(0, many) as [first, ...others] (first.name)}
        <li>{@render line(first)}{#if others.length > 0}<details><summary>{others.length} more of the same event</summary><ol>{#each others as one (one.name)}<li>{@render line(one)}</li>{/each}</ol></details>{/if}</li>
      {:else}<li class="quiet">{found === undefined ? 'Nothing is reported. That does not show that nothing happened.' : 'None of the reports here now.'}</li>{/each}
    </ol>
    {#if shown.length > many}<button type="button" onclick={() => { many += AT_ONCE }}>Show {Math.min(AT_ONCE, shown.length - many)} more of {shown.length - many}</button>{/if}
  </section>
  <section aria-label="The report that was picked">
    {#if report !== undefined}{#key report.name}<Report {report} feed={feedOf(given, report)} said={feeds.find(({ name }) => name === report.is.feed)?.is} goes={given.toMap?.(report.name)} />{/key}
    {:else}<p class="quiet">{chosen === undefined ? 'Pick a report to read it whole and to see its mark stand out on the map.' : 'That report is not here any more: its feed gives it no longer.'}</p>{/if}
  </section>
  <section aria-label="Feeds">
    <h3>Feeds</h3>
    <ul>
      {#each feeds as one (one.name)}
        <li class="feed">
          <b>{labelIn(one)}</b>
          <span class:wrong={one.is.does === 'cannot read'}>{one.is.does}{#if textOf(one.is.why) !== ''}: {textOf(one.is.why)}{/if}</span>
          <span class="quiet">{one.is['read at'] ? `Last read ${dayInWords(one.is['read at'])}` : 'Not read yet'}, reports held: {one.is.holds}{#if one.is['next at'] && one.is.does !== 'is off'}; {stands ? 'read again once the time runs' : `next ${untilInWords(one.is['next at'], now)}`}{/if}</span>
          {#if given.may(one.name, 'read now') && one.is.does !== 'is off'}<button type="button" aria-label="Read {labelIn(one)} now" onclick={() => given.request(one.name, 'read now')}>Read now</button>{/if}
        </li>
      {:else}<li class="quiet">This role sees no feed.</li>{/each}
    </ul>
  </section>
</div>

<style>
  .monitor { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 18px; align-items: start; min-width: 0; font-size: 13px; }
  section { display: grid; gap: 8px; min-width: 0; } h3 { font-size: 14px; } form { display: flex; flex-wrap: wrap; gap: 6px; } input { flex: 1 1 130px; min-width: 0; } select { max-width: 100%; }
  ol, ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; } section > ol { max-height: 420px; overflow: auto; padding: 2px; } details ol { margin-left: 12px; }
  li { min-width: 0; } li button { min-height: 32px; } ol li > button { display: grid; gap: 2px; width: 100%; padding: 6px 8px; text-align: left; white-space: normal; overflow-wrap: anywhere; } .chosen { outline: 2px solid var(--text); outline-offset: -2px; }
  .now { grid-column: 1 / -1; } .now p > b { font-size: 16px; font-variant-numeric: tabular-nums; } .now ul { display: flex; flex-wrap: wrap; gap: 4px 18px; }
  .feed { display: grid; justify-items: start; gap: 2px; overflow-wrap: anywhere; } section > button { justify-self: start; }
</style>
