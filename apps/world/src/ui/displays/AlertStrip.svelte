<script lang="ts">
  import type { OperationalObject } from '../../core/model/object.ts'
  import { annunciatorTiles } from '../../features/displays/alerts/annunciator.ts'
  import { alertRows, type AlertRow } from '../../features/displays/alerts/rows.ts'
  import { alertStrip, alertStripSpan, type StripGroup } from '../../features/displays/alerts/strip.ts'
  import AlertList, { type AlertLine } from './AlertList.svelte'
  import { severityStyle } from '../../drawing/severity.ts'
  import { runOnMount } from '../svelte-lifecycle.svelte.ts'

  // The read-only alarm strip above the operational map (plan v3.1 §2.7; lead
  // ruling R14), shown while the scene has active or returned-unacknowledged
  // alerts. One row per group, the cap on rows: a unit's row names its
  // first-out and counts its others, which head the group's opened list; a
  // unit with a process display has "open ›" beside its row, which opens that
  // display with its first-out selected (W2.8). It acknowledges,
  // shelves and suppresses nothing. Whether the viewer keeps it folded is that
  // viewer's own convenience, in browser storage.
  let { objects, categoryOf, openDisplay, theme, belowRoles, railWidth, clear, raised = false, onBounds = () => {}, onClose }: {
    objects: ReadonlyArray<OperationalObject>
    categoryOf: (object: OperationalObject) => string
    /** What opens an object's process display, selecting this element of it; undefined where it has none. */
    openDisplay: (objectId: string) => ((elementId: string | undefined) => void) | undefined
    theme: 'light' | 'dark'
    belowRoles: boolean
    /** The control rail's width, 0 where it is collapsed or absent: the strip lies beside it, never over it. */
    railWidth: number
    /** What the strip keeps clear of: the map covers open surface panels declare on either side, and the briefing card's bottom edge above it. */
    clear: { readonly left: number; readonly right: number; readonly top: number }
    /** An explicitly opened strip can be read over a process display. */
    raised?: boolean
    /** Actual viewport cover, so map inspection controls can stand below the alarm strip. */
    onBounds?: (box: { readonly bottom: number } | null) => void
    onClose?: () => void
  } = $props()
  let stripElement = $state<HTMLElement | null>(null)
  const reportBounds = (): void => onBounds(stripElement === null ? null : { bottom: stripElement.getBoundingClientRect().bottom })
  runOnMount(() => {
    window.addEventListener('resize', reportBounds)
    return () => window.removeEventListener('resize', reportBounds)
  })
  $effect(() => {
    void clear.top; void belowRoles
    const element = stripElement
    if (element === null) { onBounds(null); return }
    const report = (): void => onBounds({ bottom: element.getBoundingClientRect().bottom })
    const observer = new ResizeObserver(report)
    observer.observe(element); report(); queueMicrotask(report)
    return () => { observer.disconnect(); onBounds(null) }
  })

  const foldedKey = 'leitbild.alert-strip.folded'
  const readFolded = (): boolean => { try { return localStorage.getItem(foldedKey) === 'true' } catch { return false } }
  let folded = $state(readFolded())
  const fold = (): void => {
    folded = !folded
    try { localStorage.setItem(foldedKey, String(folded)) } catch { /* the strip works the same unremembered */ }
  }

  let innerHeight = $state(800)
  let innerWidth = $state(1280)
  const span = $derived(alertStripSpan({ paneWidth: innerWidth, railWidth, coverLeft: clear.left, coverRight: clear.right }))
  const palette = $derived(theme === 'dark' ? 'dusk' : 'day')
  const rows = $derived(alertRows(objects, object => ({ label: object.label, categoryId: categoryOf(object) })))
  // The rows the frame's share of the height holds (T17: ≤ 30 % on a desk), less the header; a narrow strip keeps each
  // group to one line. Every unit's first-out keeps its row (plan §2.10: every unit's first-out visible).
  const maxRows = $derived(Math.max(1, Math.floor((innerHeight * 0.3) / 22) - 1))
  const strip = $derived(alertStrip(rows, { maxRows }))
  const unack = $derived(strip.groups.reduce((sum, group) => sum + group.counts.unack, 0))
  /** The group's other first-outs (annunciatorTiles), in the order their groups came in. */
  const otherFirstOuts = (group: StripGroup): ReadonlyArray<AlertRow> => annunciatorTiles(rows, group.key)
    .filter(tile => tile.rank === 1 && tile.rowKey !== group.rows[0]!.key)
    .map(tile => group.rows.find(row => row.key === tile.rowKey)!)
  const lineOf = (group: StripGroup): AlertLine => ({
    row: group.rows[0]!, heading: group.label, firstOut: group.firstOut !== null, moreFirstOuts: otherFirstOuts(group).length,
    detail: `${group.counts.unack} unack${group.counts.standing > 0 ? ` · ${group.counts.standing} standing` : ''}${group.counts.advisory > 0 ? ` · ${group.counts.advisory} advisory` : ''}`,
  })
  const rule = 'Read-only: acknowledge, shelve and suppress where each alarm is raised. The Assistant may acknowledge alarms where a plugin lets it; a row says "acknowledged by Assistant" where its plugin records who acknowledged.'
  const key = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !onClose || event.defaultPrevented) return
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }
</script>

<svelte:window bind:innerHeight bind:innerWidth />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <section id="scene-alert-strip" bind:this={stripElement} class="alert-strip" class:below={belowRoles} style:left={`${span.left}px`} style:width={`${span.width}px`} style:z-index={raised ? 94 : undefined} style:--clear-top={`${clear.top}px`} aria-label="Alarms" tabindex="-1" onkeydown={key}>
    <header title={rule}>
      <span>Alarms{#if strip.groups.length > 0} · {strip.groups.length} {strip.groups.length === 1 ? 'group' : 'groups'} · {unack} unacknowledged{/if}</span>
      {#if onClose}<button type="button" aria-label="Hide alarm strip" onclick={onClose}>×</button>{/if}
      {#if strip.groups.length > 0}<button type="button" aria-expanded={!folded} onclick={fold}>{folded ? 'Show' : 'Fold'}</button>{/if}
    </header>
    {#if strip.groups.length === 0}
      <p class="empty">No alarms in this view.</p>
    {:else if !folded}
      {#each strip.groups.filter(group => !group.collapsed) as group (group.key)}
        {@const others = otherFirstOuts(group)}
        {@const opens = openDisplay(group.rows[0]!.objectId)}
        {@const firstOut = group.firstOut?.alert.subject !== undefined && 'element' in group.firstOut.alert.subject ? group.firstOut.alert.subject.element : undefined}
        <div class="group">
          <details>
            <summary><AlertList lines={[lineOf(group)]} {palette} /></summary>
            <AlertList lines={[...others, ...group.rows.slice(1).filter(row => !others.includes(row))].map(row => ({ row, firstOut: others.includes(row) }))} {palette} />
            <p class="rule">{rule}</p>
          </details>
          {#if opens !== undefined}
            <button type="button" class="open" title={firstOut === undefined ? `Open the process display of ${group.label}` : `Open the process display of ${group.label}, its first-out selected`} onclick={() => opens(firstOut)}>open ›</button>
          {/if}
        </div>
      {/each}
      {#if strip.collapsed !== null}
        {@const worst = strip.collapsed.worst}
        <details>
          <summary class="more">+{strip.collapsed.groups} {strip.collapsed.groups === 1 ? 'group' : 'groups'} · {worst === null ? 'priority not declared' : severityStyle(worst, 'info')!.word} · {strip.collapsed.unack} unack</summary>
          <AlertList lines={strip.groups.filter(group => group.collapsed).map(lineOf)} {palette} />
        </details>
      {/if}
    {/if}
  </section>

<style>
  /* Beside the rail and clear of declared covers on both sides (alertStripSpan: left and width), below the briefing
     card, but never below half the pane and never past its bottom. */
  .alert-strip { --strip-top: min(max(var(--top-min, 12px), calc(var(--clear-top) + 8px)), 50vh); position: fixed; z-index: 16; top: var(--strip-top); box-sizing: border-box; max-height: min(50vh, calc(100vh - var(--strip-top) - 12px)); overflow-y: auto; container: alert-strip / inline-size; display: flex; flex-direction: column; gap: 2px; padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px; background: color-mix(in srgb, var(--panel) 96%, transparent); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16); color: var(--text); font-size: 12px; }
  .alert-strip.below { --top-min: 52px; }
  .alert-strip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .empty { margin: 3px 0; color: var(--muted); }
  @media (max-width: 599px) { .alert-strip { max-height: min(70vh, calc(100vh - var(--strip-top) - 12px)); } }
  header { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 650; }
  header button { min-height: 24px; padding: 0 8px; border: 1px solid var(--border); border-radius: 4px; background: var(--panel); color: var(--text); font-size: 12px; cursor: pointer; }
  /* A group's row, and beside it what opens its unit's display. */
  .group { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; column-gap: 6px; }
  .open { min-height: 22px; padding: 0 6px; border: 1px solid var(--border); border-radius: 4px; background: var(--panel); color: var(--text); font-size: 12px; white-space: nowrap; cursor: pointer; }
  summary { cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  details[open] > summary { margin-bottom: 2px; }
  details > :global(.alert-list) { margin-left: 12px; }
  .more { color: var(--muted); font-weight: 650; }
  .rule { margin: 4px 0 2px 12px; color: var(--muted); font-size: 12px; }
</style>
